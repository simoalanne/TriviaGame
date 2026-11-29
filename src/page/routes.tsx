import { route } from "@rest-rpc/server";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import * as z from "zod";

import { root } from "../api/base.ts";
import { clearedPlayerCookie, playerCookie, readPlayer } from "../api/games.ts";
import { act, ActionRejected, create, GameNotFound, load } from "../game/rooms.ts";
import { join, leave, view } from "../game/rules.ts";
import { gameCode, playerName } from "../schemas.ts";
import type { Assets } from "./assets.ts";
import { Document } from "./document.tsx";
import { GameRoot } from "./game.tsx";
import { Landing, NotFound } from "./landing.tsx";

const cacheForever = { "cache-control": "public, max-age=31536000, immutable" };

const html = async (node: ReactNode, status = 200) =>
  new Response(await renderToReadableStream(node), {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });

const redirect = (location: string, cookie?: string) =>
  new Response(null, {
    status: 303,
    headers: { location, ...(cookie && { "set-cookie": cookie }) },
  });

const back = (error: string, fields: Record<string, string>, invite: boolean) => {
  const query = new URLSearchParams({ error, ...fields });
  return redirect(invite && fields.code ? `/g/${fields.code}?${query}` : `/?${query}`);
};

export function pageRoutes(assets: Assets) {
  const page = root.meta({ access: "public" });
  const cookieHeader = z.object({ cookie: z.string().optional() });
  const form = z.instanceof(URLSearchParams);
  const formHeaders = z.object({ "content-type": z.literal("application/x-www-form-urlencoded") });
  const landingQuery = z.object({
    error: z.string().optional(),
    name: z.string().optional(),
    code: z.string().optional(),
  });

  return {
    landing: page
      .get("/")
      .query(landingQuery)
      .handler(({ query }) =>
        html(
          <Document assets={assets}>
            <Landing {...query} />
          </Document>,
        ),
      ),
    game: page
      .get("/g/:code")
      .params(z.object({ code: z.string() }))
      .query(landingQuery)
      .headers(cookieHeader)
      .handler(async ({ params, query, headers }) => {
        const code = gameCode.safeParse(params.code);
        const row = code.success ? await load(code.data) : null;
        if (!row) {
          return html(
            <Document assets={assets} title="No game · Ringside">
              <NotFound />
            </Document>,
            404,
          );
        }
        if (code.data !== params.code) return redirect(`/g/${code.data}`);
        const player = readPlayer(headers.cookie);
        const me = player?.code === row.code ? player.id : null;
        if (!me || !row.state.players.some((p) => p.id === me)) {
          return html(
            <Document assets={assets} title={`Join ${row.code} · Ringside`}>
              <Landing {...query} invite={row.code} />
            </Document>,
          );
        }
        const props = {
          code: row.code,
          me,
          snapshot: { game: view(row.state), now: Date.now(), version: row.version },
        };
        return html(
          <Document assets={assets} title={`${row.code} · Ringside`} island={props}>
            <GameRoot {...props} />
          </Document>,
        );
      }),
    host: page
      .post("/play/new")
      .headers(formHeaders)
      .body(form)
      .handler(async ({ body }) => {
        const name = playerName.safeParse(body.get("name"));
        if (!name.success) return back("NAME", {}, false);
        const { code, playerId } = await create(name.data);
        return redirect(`/g/${code}`, playerCookie(code, playerId));
      }),
    join: page
      .post("/play/join")
      .headers(formHeaders)
      .body(form)
      .handler(async ({ body }) => {
        const invite = body.get("invite") === "1";
        const rawName = body.get("name") ?? "";
        const name = playerName.safeParse(rawName);
        const code = gameCode.safeParse(body.get("code"));
        const fields = { name: rawName, code: code.data ?? body.get("code") ?? "" };
        if (!name.success) return back("NAME", fields, invite);
        if (!code.success) return back("CODE", fields, invite);
        try {
          const { value: id } = await act(code.data, (game) => join(game, name.data));
          return redirect(`/g/${code.data}`, playerCookie(code.data, id));
        } catch (error) {
          if (error instanceof ActionRejected) return back(error.data.reason, fields, invite);
          if (error instanceof GameNotFound) return back("GAME_NOT_FOUND", fields, invite);
          throw error;
        }
      }),
    leave: page
      .post("/play/leave")
      .headers(cookieHeader)
      .handler(async ({ headers }) => {
        const player = readPlayer(headers.cookie);
        if (player) {
          await act(player.code, (game, now) => leave(game, player.id, now)).catch(() => {});
        }
        return redirect("/", clearedPlayerCookie);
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
