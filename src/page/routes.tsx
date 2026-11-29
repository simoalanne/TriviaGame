import { route } from "@rest-rpc/server";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import * as z from "zod";

import { root } from "../api/base.ts";
import { clearedPlayerCookie, playerCookie, readPlayer } from "../api/games.ts";
import { act, ActionRejected, create, GameNotFound, load, topics } from "../game/rooms.ts";
import { join, leave, view } from "../game/rules.ts";
import {
  isLocale,
  localeCookieHeader,
  locales,
  messages,
  requestLocale,
  type Locale,
} from "../i18n/locale.ts";
import { gameCode, playerName } from "../schemas.ts";
import type { Assets } from "./assets.ts";
import { appName, Document } from "./document.tsx";
import { GameRoot } from "./game.tsx";
import { Landing } from "./landing.tsx";
import llms from "./llms.txt" with { type: "text" };
import robots from "./robots.txt" with { type: "text" };

const cacheForever = { "cache-control": "public, max-age=31536000, immutable" };

const text = (body: string, type = "text/plain") =>
  new Response(body, {
    headers: { "content-type": `${type}; charset=utf-8`, "cache-control": "public, max-age=3600" },
  });

const html = async (locale: Locale, node: ReactNode, cookie?: string) => {
  const headers = new Headers({ "content-type": "text/html; charset=utf-8" });
  headers.append("set-cookie", localeCookieHeader(locale));
  if (cookie) headers.append("set-cookie", cookie);
  return new Response(await renderToReadableStream(node), { headers });
};

async function seated(cookie: string | undefined) {
  const player = readPlayer(cookie);
  const row = player && (await load(player.code));
  return row && player && row.state.players.some((p) => p.id === player.id)
    ? { row, me: player.id }
    : null;
}

const redirect = (location: string, cookie?: string) =>
  new Response(null, {
    status: 303,
    headers: { location, ...(cookie && { "set-cookie": cookie }) },
  });

const byPreference = (headers: { cookie?: string; "accept-language"?: string }, path = "") =>
  new Response(null, {
    status: 302,
    headers: {
      location: `/${requestLocale(headers.cookie, headers["accept-language"])}${path}`,
      vary: "accept-language, cookie",
    },
  });

const back = (locale: Locale, error: string, fields: Record<string, string>, invite: boolean) => {
  const query = new URLSearchParams({ error, ...fields });
  return redirect(
    invite && fields.code ? `/${locale}/g/${fields.code}?${query}` : `/${locale}?${query}`,
  );
};

export function pageRoutes(assets: Assets) {
  const page = root.meta({ access: "public" });
  const cookieHeader = z.object({ cookie: z.string().optional() });
  const preferenceHeaders = cookieHeader.extend({ "accept-language": z.string().optional() });
  const localeParams = z.object({ locale: z.enum(locales) });
  const form = z.instanceof(URLSearchParams);
  const formHeaders = cookieHeader.extend({
    "content-type": z.literal("application/x-www-form-urlencoded"),
  });
  const landingQuery = z.object({
    error: z.string().optional(),
    name: z.string().optional(),
    code: z.string().optional(),
  });

  return {
    robots: page.get("/robots.txt").handler(() => text(robots)),
    llms: page.get("/llms.txt").handler(() => text(llms, "text/markdown")),
    home: page
      .get("/")
      .headers(preferenceHeaders)
      .handler(({ headers }) => byPreference(headers)),
    landing: page
      .get("/:locale")
      .params(z.object({ locale: z.string() }))
      .query(landingQuery)
      .headers(preferenceHeaders)
      .handler(async ({ params, query, headers }) => {
        const { locale } = params;
        if (!isLocale(locale)) return byPreference(headers);
        const seat = await seated(headers.cookie);
        if (seat) {
          const props = {
            code: seat.row.code,
            me: seat.me,
            topics: await topics(),
            snapshot: { game: view(seat.row.state), now: Date.now(), version: seat.row.version },
          };
          return html(
            locale,
            <Document
              assets={assets}
              locale={locale}
              title={`${seat.row.code} · ${appName}`}
              island={props}
            >
              <GameRoot {...props} />
            </Document>,
          );
        }
        return html(
          locale,
          <Document assets={assets} locale={locale}>
            <Landing {...query} />
          </Document>,
          readPlayer(headers.cookie) ? clearedPlayerCookie : undefined,
        );
      }),
    invite: page
      .get("/g/:code")
      .params(z.object({ code: z.string() }))
      .headers(preferenceHeaders)
      .handler(({ params, headers }) => byPreference(headers, `/g/${params.code}`)),
    join: page
      .get("/:locale/g/:code")
      .params(z.object({ locale: z.string(), code: z.string() }))
      .query(landingQuery)
      .headers(preferenceHeaders)
      .handler(async ({ params, query, headers }) => {
        const { locale } = params;
        if (!isLocale(locale)) return byPreference(headers, `/g/${params.code}`);
        if (await seated(headers.cookie)) return redirect(`/${locale}`);
        const code = gameCode.safeParse(params.code);
        const row = code.success ? await load(code.data) : null;
        if (!row) return redirect(`/${locale}?error=GAME_NOT_FOUND`);
        if (row.code !== params.code) return redirect(`/${locale}/g/${row.code}`);
        return html(
          locale,
          <Document
            assets={assets}
            locale={locale}
            title={`${messages[locale].join} ${row.code} · ${appName}`}
          >
            <Landing {...query} invite={row.code} />
          </Document>,
        );
      }),
    host: page
      .post("/:locale/play/new")
      .params(localeParams)
      .headers(formHeaders)
      .body(form)
      .handler(async ({ params: { locale }, headers, body }) => {
        if (await seated(headers.cookie)) return redirect(`/${locale}`);
        const name = playerName.safeParse(body.get("name"));
        if (!name.success) return back(locale, "NAME", {}, false);
        const { code, playerId } = await create(name.data);
        return redirect(`/${locale}`, playerCookie(code, playerId));
      }),
    joinForm: page
      .post("/:locale/play/join")
      .params(localeParams)
      .headers(formHeaders)
      .body(form)
      .handler(async ({ params: { locale }, headers, body }) => {
        if (await seated(headers.cookie)) return redirect(`/${locale}`);
        const invite = body.get("invite") === "1";
        const rawName = body.get("name") ?? "";
        const name = playerName.safeParse(rawName);
        const code = gameCode.safeParse(body.get("code"));
        const fields = { name: rawName, code: code.data ?? body.get("code") ?? "" };
        if (!name.success) return back(locale, "NAME", fields, invite);
        if (!code.success) return back(locale, "CODE", fields, invite);
        try {
          const { value: id } = await act(code.data, (game) => join(game, name.data));
          return redirect(`/${locale}`, playerCookie(code.data, id));
        } catch (error) {
          if (error instanceof ActionRejected)
            return back(locale, error.data.reason, fields, invite);
          if (error instanceof GameNotFound) return back(locale, "GAME_NOT_FOUND", fields, invite);
          throw error;
        }
      }),
    leave: page
      .post("/:locale/play/leave")
      .params(localeParams)
      .headers(cookieHeader)
      .handler(async ({ params: { locale }, headers }) => {
        const player = readPlayer(headers.cookie);
        if (player) {
          await act(player.code, (game, now) => leave(game, player.id, now)).catch(() => {});
        }
        return redirect(`/${locale}`, clearedPlayerCookie);
      }),
    assets: Object.fromEntries(
      assets.paths.map((path) => [
        path,
        route
          .get(path)
          .handler(() => new Response(Bun.file(`public${path}`), { headers: cacheForever })),
      ]),
    ),
  };
}
