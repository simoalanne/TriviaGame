import { sseEvent, type InferServerRequest } from "@better-rest/server";
import * as z from "zod";

import {
  act,
  ActionRejected,
  countCards,
  dealFrom,
  GameNotFound,
  load,
  NotInGame,
  pickCards,
  requirePlayer,
  subscribe,
} from "../game/rooms.ts";
import * as rules from "../game/rules.ts";
import { deck, gameCode, settings } from "../schemas.ts";
import { base } from "./base.ts";

const PLAYER_COOKIE = "player";
const cookieOptions = { path: "/", httpOnly: true, sameSite: "lax", secure: true } as const;

export function readPlayer(cookie: string | undefined) {
  const [code, id] = (new Bun.CookieMap(cookie ?? "").get(PLAYER_COOKIE) ?? "").split(".");
  return code && id ? { code, id } : null;
}

export const playerCookie = (code: string, id: string) =>
  new Bun.Cookie(PLAYER_COOKIE, `${code}.${id}`, { ...cookieOptions, maxAge: 86_400 }).serialize();

export const clearedPlayerCookie = new Bun.Cookie(PLAYER_COOKIE, "", {
  ...cookieOptions,
  maxAge: 0,
}).serialize();

const game = base
  .meta({ access: "public" })
  .prefix("/games/:code")
  .params(z.object({ code: gameCode }))
  .headers(z.object({ cookie: z.string().optional() }))
  .error(GameNotFound)
  .error(NotInGame)
  .error(ActionRejected)
  .use(({ params, headers, next }) => {
    const player = readPlayer(headers.cookie);
    if (player?.code !== params.code) throw new NotInGame();
    return next({ context: { player: player.id } });
  });

type Input = Pick<InferServerRequest<typeof game>, "params" | "context">;

// TODO: Actions return only the committed version, so a player sees the result of their own
// action only after the stream delivers it (commit, notify, reload, SSE). Optimistic updates hide
// this for ready, settings, open and pause, but answer, bank and start wait for the full trip.
// Consider returning `{ game: view(state), version }` here and writing it to the cache in
// `onSuccess`, leaving the stream for other players' changes.

const play = <T>({ params, context }: Input, fn: (g: rules.Game, me: string, now: number) => T) =>
  act(params.code, (g, now) => fn(g, requirePlayer(g, context.player), now));

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

async function tick(code: string) {
  await act(code, async (g, now, tx) => {
    if (rules.expire(g, now) === "deal")
      rules.nextRound(g, await dealFrom(tx, g.queue, g.roundNumber, g.openPlay), now);
  });
}

async function* stream(code: string, me: string, signal: AbortSignal) {
  let wake = () => {};
  const unsubscribe = await subscribe(code, () => wake());
  try {
    let version = -1;
    while (!signal.aborted) {
      const changed = new Promise<void>((resolve) => (wake = resolve));
      const row = await load(code);
      if (!row || !row.state.players.some((p) => p.id === me)) {
        yield sseEvent({ game: null, now: Date.now(), version: Number.MAX_SAFE_INTEGER });
        return;
      }
      const { deadline, pausedLeft } = row.state;
      if (deadline !== null && pausedLeft === null && deadline <= Date.now()) {
        await tick(code);
        continue;
      }
      if (row.version !== version) {
        version = row.version;
        yield sseEvent(
          { game: rules.view(row.state), now: Date.now(), version },
          { id: String(version) },
        );
      }
      const wait = deadline !== null && pausedLeft === null ? deadline - Date.now() + 50 : 60_000;
      await Promise.race([changed, sleep(Math.max(50, wait), signal)]);
    }
  } finally {
    unsubscribe();
    await act(code, (g) => rules.disconnect(g, me)).catch(() => {});
  }
}

export const gameRoutes = {
  events: game
    .get("/events")
    .openAPI({
      summary: "Stream the game as players see it: a snapshot now and after every change",
    })
    .handler(async ({ params, context, signal }) => {
      const first = await load(params.code);
      if (!first) throw new GameNotFound();
      return stream(params.code, requirePlayer(first.state, context.player), signal);
    }),
  ready: game
    .post("/ready")
    .body(z.object({ ready: z.boolean() }))
    .handler((input) => play(input, (g, me) => rules.setReady(g, me, input.body.ready))),
  settings: game
    .post("/settings")
    .body(settings.partial())
    .handler((input) => play(input, (g, me) => rules.setSettings(g, me, input.body))),
  deck: game
    .post("/deck")
    .body(deck)
    .handler(({ params, context, body }) =>
      act(params.code, async (g, _, tx) => {
        const me = requirePlayer(g, context.player);
        rules.setDeck(g, me, body, await countCards(tx, body));
      }),
    ),
  start: game.post("/start").handler(({ params, context }) =>
    act(params.code, async (g, now, tx) => {
      const me = requirePlayer(g, context.player);
      rules.start(g, me, await dealFrom(tx, await pickCards(tx, g.deck), 0, g.openPlay), now);
    }),
  ),
  open: game
    .post("/open")
    .body(z.object({ index: z.int().nullable() }))
    .handler((input) => play(input, (g, me) => rules.open(g, me, input.body.index))),
  answer: game
    .post("/answer")
    .body(z.object({ index: z.int(), answer: z.string().trim().min(1).max(60) }))
    .handler((input) =>
      play(input, (g, me, now) => rules.answer(g, me, input.body.index, input.body.answer, now)),
    ),
  bank: game.post("/bank").handler((input) => play(input, (g, me, now) => rules.bank(g, me, now))),
  pause: game
    .post("/pause")
    .body(z.object({ paused: z.boolean() }))
    .handler((input) => play(input, (g, me, now) => rules.pause(g, me, input.body.paused, now))),
};
