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
import { Landing, NotFound } from "./landing.tsx";

const cacheForever = { "cache-control": "public, max-age=31536000, immutable" };

const html = async (locale: Locale, node: ReactNode, status = 200) =>
  new Response(await renderToReadableStream(node), {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "set-cookie": localeCookieHeader(locale),
    },
  });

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
  const formHeaders = z.object({ "content-type": z.literal("application/x-www-form-urlencoded") });
  const landingQuery = z.object({
    error: z.string().optional(),
    name: z.string().optional(),
    code: z.string().optional(),
  });

  return {
    home: page
      .get("/")
      .headers(preferenceHeaders)
      .handler(({ headers }) => byPreference(headers)),
    landing: page
      .get("/:locale")
      .params(z.object({ locale: z.string() }))
      .query(landingQuery)
      .headers(preferenceHeaders)
      .handler(({ params, query, headers }) => {
        const { locale } = params;
        if (!isLocale(locale)) return byPreference(headers);
        return html(
          locale,
          <Document assets={assets} locale={locale}>
            <Landing {...query} />
          </Document>,
        );
      }),
    invite: page
      .get("/g/:code")
      .params(z.object({ code: z.string() }))
      .headers(preferenceHeaders)
      .handler(({ params, headers }) => byPreference(headers, `/g/${params.code}`)),
    game: page
      .get("/:locale/g/:code")
      .params(z.object({ locale: z.string(), code: z.string() }))
      .query(landingQuery)
      .headers(preferenceHeaders)
      .handler(async ({ params, query, headers }) => {
        const { locale } = params;
        if (!isLocale(locale)) return byPreference(headers, `/g/${params.code}`);
        const t = messages[locale];
        const code = gameCode.safeParse(params.code);
        const row = code.success ? await load(code.data) : null;
        if (!row) {
          return html(
            locale,
            <Document assets={assets} locale={locale} title={`${t.noGame} · ${appName}`}>
              <NotFound />
            </Document>,
            404,
          );
        }
        if (code.data !== params.code) return redirect(`/${locale}/g/${code.data}`);
        const player = readPlayer(headers.cookie);
        const me = player?.code === row.code ? player.id : null;
        if (!me || !row.state.players.some((p) => p.id === me)) {
          return html(
            locale,
            <Document assets={assets} locale={locale} title={`${t.join} ${row.code} · ${appName}`}>
              <Landing {...query} invite={row.code} />
            </Document>,
          );
        }
        const props = {
          code: row.code,
          me,
          topics: await topics(),
          snapshot: { game: view(row.state), now: Date.now(), version: row.version },
        };
        return html(
          locale,
          <Document
            assets={assets}
            locale={locale}
            title={`${row.code} · ${appName}`}
            island={props}
          >
            <GameRoot {...props} />
          </Document>,
        );
      }),
    host: page
      .post("/:locale/play/new")
      .params(localeParams)
      .headers(formHeaders)
      .body(form)
      .handler(async ({ params: { locale }, body }) => {
        const name = playerName.safeParse(body.get("name"));
        if (!name.success) return back(locale, "NAME", {}, false);
        const { code, playerId } = await create(name.data);
        return redirect(`/${locale}/g/${code}`, playerCookie(code, playerId));
      }),
    join: page
      .post("/:locale/play/join")
      .params(localeParams)
      .headers(formHeaders)
      .body(form)
      .handler(async ({ params: { locale }, body }) => {
        const invite = body.get("invite") === "1";
        const rawName = body.get("name") ?? "";
        const name = playerName.safeParse(rawName);
        const code = gameCode.safeParse(body.get("code"));
        const fields = { name: rawName, code: code.data ?? body.get("code") ?? "" };
        if (!name.success) return back(locale, "NAME", fields, invite);
        if (!code.success) return back(locale, "CODE", fields, invite);
        try {
          const { value: id } = await act(code.data, (game) => join(game, name.data));
          return redirect(`/${locale}/g/${code.data}`, playerCookie(code.data, id));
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
