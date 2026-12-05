import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";

import { clearedPlayerCookie, playerCookie, readPlayer } from "../api/games.ts";
import { act, ActionRejected, create, GameNotFound, load, options } from "../game/rooms.ts";
import { join, leave, view } from "../game/rules.ts";
import {
  isLocale,
  localeCookieHeader,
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

const cookies = (request: Request) => request.headers.get("cookie") ?? undefined;

const preference = (request: Request, path = "") =>
  byPreference(
    {
      cookie: cookies(request),
      "accept-language": request.headers.get("accept-language") ?? undefined,
    },
    path,
  );

const landingQuery = (request: Request) => {
  const query = new URL(request.url).searchParams;
  const field = (key: string) => query.get(key) ?? undefined;
  return { error: field("error"), name: field("name"), code: field("code") };
};

const form = async (request: Request) => new URLSearchParams(await request.text());

export function pageRoutes(assets: Assets) {
  return {
    "/robots.txt": () => text(robots),
    "/llms.txt": () => text(llms, "text/markdown"),
    "/": (request: Request) => preference(request),
    "/:locale": async (request: Bun.BunRequest<"/:locale">) => {
      const { locale } = request.params;
      if (!isLocale(locale)) return preference(request);
      const seat = await seated(cookies(request));
      if (seat) {
        const props = {
          code: seat.row.code,
          me: seat.me,
          options: await options(),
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
          <Landing {...landingQuery(request)} />
        </Document>,
        readPlayer(cookies(request)) ? clearedPlayerCookie : undefined,
      );
    },
    "/g/:code": (request: Bun.BunRequest<"/g/:code">) =>
      preference(request, `/g/${request.params.code}`),
    "/:locale/g/:code": async (request: Bun.BunRequest<"/:locale/g/:code">) => {
      const { locale, code: rawCode } = request.params;
      if (!isLocale(locale)) return preference(request, `/g/${rawCode}`);
      if (await seated(cookies(request))) return redirect(`/${locale}`);
      const code = gameCode.safeParse(rawCode);
      const row = code.success ? await load(code.data) : null;
      if (!row) return redirect(`/${locale}?error=GAME_NOT_FOUND`);
      if (row.code !== rawCode) return redirect(`/${locale}/g/${row.code}`);
      return html(
        locale,
        <Document
          assets={assets}
          locale={locale}
          title={`${messages[locale].join} ${row.code} · ${appName}`}
        >
          <Landing {...landingQuery(request)} invite={row.code} />
        </Document>,
      );
    },
    "/:locale/play/new": {
      POST: async (request: Bun.BunRequest<"/:locale/play/new">) => {
        const { locale } = request.params;
        if (!isLocale(locale)) return preference(request);
        if (await seated(cookies(request))) return redirect(`/${locale}`);
        const name = playerName.safeParse((await form(request)).get("name"));
        if (!name.success) return back(locale, "NAME", {}, false);
        const { code, playerId } = await create(name.data);
        return redirect(`/${locale}`, playerCookie(code, playerId));
      },
    },
    "/:locale/play/join": {
      POST: async (request: Bun.BunRequest<"/:locale/play/join">) => {
        const { locale } = request.params;
        if (!isLocale(locale)) return preference(request);
        if (await seated(cookies(request))) return redirect(`/${locale}`);
        const body = await form(request);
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
      },
    },
    "/:locale/play/leave": {
      POST: async (request: Bun.BunRequest<"/:locale/play/leave">) => {
        const { locale } = request.params;
        if (!isLocale(locale)) return preference(request);
        const player = readPlayer(cookies(request));
        if (player) {
          await act(player.code, (game, now) => leave(game, player.id, now)).catch(() => {});
        }
        return redirect(`/${locale}`, clearedPlayerCookie);
      },
    },
    ...Object.fromEntries(
      assets.paths.map((path) => [
        path,
        () => new Response(Bun.file(`public${path}`), { headers: cacheForever }),
      ]),
    ),
  };
}
