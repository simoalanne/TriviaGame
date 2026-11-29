import { routeError } from "@rest-rpc/server";
import { and, count, eq, inArray, lt, notInArray, sql } from "drizzle-orm";
import { Client } from "pg";
import * as z from "zod";

import { db, type Db } from "../db/index.ts";
import { cards, games } from "../db/schema.ts";
import type { Deck } from "../schemas.ts";
import { anyCard, createGame, Rejected, toRound, type Game } from "./rules.ts";

export const GameNotFound = routeError("GAME_NOT_FOUND", { status: 404 });
export const NotInGame = routeError("NOT_IN_GAME", { status: 403 });
export const ActionRejected = routeError("ACTION_REJECTED", {
  status: 409,
  data: z.object({ reason: z.string() }),
});

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const CHANNEL = "games";
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const inDeck = (deck: Deck) => [
  deck.tags.length
    ? sql`${cards.card}->'tags' ?| array[${sql.join(
        deck.tags.map((tag) => sql`${tag}`),
        sql`, `,
      )}]::text[]`
    : undefined,
  deck.difficulties.length
    ? inArray(sql`${cards.card}->>'difficulty'`, deck.difficulties)
    : undefined,
];

export async function drawRound(tx: Db | Tx, played: number[], deck: Deck) {
  const [row] = await tx
    .select()
    .from(cards)
    .where(and(...inDeck(deck), played.length ? notInArray(cards.id, played) : undefined))
    .orderBy(sql`random()`)
    .limit(1);
  return row ? toRound(row.id, row.card) : null;
}

export async function deal(tx: Db | Tx, deck: Deck) {
  const [counted] = await tx
    .select({ matching: count() })
    .from(cards)
    .where(and(...inDeck(deck)));
  return { round: await drawRound(tx, [], deck), matching: counted?.matching ?? 0 };
}

export async function topics(limit = 12) {
  const rows = await db.select({ tags: sql<string[]>`${cards.card}->'tags'` }).from(cards);
  const counts = new Map<string, number>();
  for (const tag of rows.flatMap((row) => row.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n > 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag]) => tag);
}

const newCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
  ).join("");

export async function create(hostName: string) {
  await db.delete(games).where(lt(games.updatedAt, new Date(Date.now() - STALE_AFTER_MS)));
  const { round, matching } = await deal(db, anyCard);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { game, playerId } = createGame(newCode(), hostName, round, matching);
    const inserted = await db
      .insert(games)
      .values({ code: game.code, state: game })
      .onConflictDoNothing()
      .returning();
    if (inserted.length) return { code: game.code, playerId };
  }
  throw new Error("Could not find a free game code");
}

export async function load(code: string) {
  const [row] = await db.select().from(games).where(eq(games.code, code));
  return row ?? null;
}

/**
 * Runs `fn` on the locked game row and saves the result. A change notifies
 * every stream of the game; an emptied game is deleted. Returns `fn`'s value
 * and the version that includes the change.
 */
export async function act<T>(
  code: string,
  fn: (game: Game, now: number, tx: Tx) => T | Promise<T>,
) {
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select().from(games).where(eq(games.code, code)).for("update");
      if (!row) throw new GameNotFound();
      const before = JSON.stringify(row.state);
      const value = await fn(row.state, Date.now(), tx);
      if (JSON.stringify(row.state) === before) return { value, version: row.version };
      if (row.state.players.length === 0) {
        await tx.delete(games).where(eq(games.code, code));
      } else {
        await tx
          .update(games)
          .set({ state: row.state, version: row.version + 1, updatedAt: new Date() })
          .where(eq(games.code, code));
      }
      await tx.execute(sql`select pg_notify(${CHANNEL}, ${code})`);
      return { value, version: row.version + 1 };
    });
  } catch (error) {
    if (error instanceof Rejected) throw new ActionRejected({ data: { reason: error.reason } });
    throw error;
  }
}

export function requirePlayer(game: Game, playerId: string) {
  if (!game.players.some((p) => p.id === playerId)) throw new NotInGame();
  return playerId;
}

const listeners = new Map<string, Set<() => void>>();
let listener: Promise<Client> | null = null;

const wakeAll = () => {
  for (const set of listeners.values()) for (const wake of set) wake();
};

function listen() {
  listener ??= (async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    client.on("notification", ({ payload }) => {
      for (const wake of listeners.get(payload ?? "") ?? []) wake();
    });
    client.on("error", () => {
      listener = null;
      void client.end().catch(() => {});
      wakeAll();
    });
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
    return client;
  })().catch((error: unknown) => {
    listener = null;
    throw error;
  });
  return listener;
}

/** Calls `wake` whenever the game changes, on any server instance. */
export async function subscribe(code: string, wake: () => void) {
  await listen();
  const set = listeners.get(code) ?? new Set();
  set.add(wake);
  listeners.set(code, set);
  return () => {
    set.delete(wake);
    if (set.size === 0) listeners.delete(code);
  };
}
