import { routeError } from "@better-rest/server";
import { asc, eq, inArray, lt, sql } from "drizzle-orm";
import { Client } from "pg";
import * as z from "zod";

import { db, type Db } from "../db/index.ts";
import { cards, collections, games } from "../db/schema.ts";
import type { Deck, Settings } from "../schemas.ts";
import {
  anyCard,
  createGame,
  deckOptions,
  inDeck,
  Rejected,
  toRound,
  type Deal,
  type DeckOptions,
  type Game,
} from "./rules.ts";

export const GameNotFound = routeError("GAME_NOT_FOUND", { status: 404 });
export const NotInGame = routeError("NOT_IN_GAME", { status: 403 });
export const ActionRejected = routeError("ACTION_REJECTED", {
  status: 409,
  data: z.object({ reason: z.string() }),
});

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const CHANNEL = "games";
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const deckCards = async (tx: Db | Tx, deck: Deck) =>
  (
    await tx
      .select({ id: cards.id, card: cards.card, collectionId: cards.collectionId })
      .from(cards)
  ).filter((row) => inDeck(row.card, deck, row.collectionId));

export async function pickCards(tx: Db | Tx, deck: Deck) {
  const ids = (await deckCards(tx, deck)).map((row) => row.id);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j] as number, ids[i] as number];
  }
  return ids.slice(0, deck.rounds ?? ids.length);
}

export async function dealFrom(
  tx: Db | Tx,
  queue: number[],
  from: number,
  openPlay: Settings["openPlay"],
): Promise<Deal> {
  const ahead = queue.slice(from);
  const rows = ahead.length
    ? await tx
        .select({ id: cards.id, card: cards.card })
        .from(cards)
        .where(inArray(cards.id, ahead))
    : [];
  const found = new Map(rows.map((row) => [row.id, row.card]));
  const kept = [...queue.slice(0, from), ...ahead.filter((id) => found.has(id))];
  const next = kept[from];
  const card = next === undefined ? undefined : found.get(next);
  return {
    queue: kept,
    round: next !== undefined && card ? toRound(next, card, openPlay) : null,
  };
}

export async function countCards(tx: Db | Tx, deck: Deck) {
  return (await deckCards(tx, deck)).length;
}

export async function options(): Promise<DeckOptions> {
  const rows = await db.select({ card: cards.card, collectionId: cards.collectionId }).from(cards);
  const named = await db.select().from(collections).orderBy(asc(collections.name));
  return {
    ...deckOptions(rows.map((row) => row.card)),
    collections: named
      .map(({ id, name }) => ({
        id,
        name,
        cards: rows.filter((row) => row.collectionId === id).length,
      }))
      .filter((collection) => collection.cards > 0),
  };
}

const newCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
  ).join("");

export async function create(hostName: string) {
  await db.delete(games).where(lt(games.updatedAt, new Date(Date.now() - STALE_AFTER_MS)));
  const matching = await countCards(db, anyCard);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { game, playerId } = createGame(newCode(), hostName, matching);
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
