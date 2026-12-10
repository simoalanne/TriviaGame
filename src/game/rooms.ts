import { routeError } from "@better-rest/server";
import { and, arrayOverlaps, asc, count, eq, inArray, lt, sql } from "drizzle-orm";
import { Client } from "pg";
import * as z from "zod";

import { db, type Db } from "../db/index.ts";
import { cards, collections, games } from "../db/schema.ts";
import { locales } from "../i18n/locale.ts";
import { cardKinds, mediaKinds, type Deck, type Settings } from "../schemas.ts";
import {
  anyCard,
  createGame,
  Rejected,
  rejections,
  toRound,
  type Deal,
  type DeckOptions,
  type Game,
} from "./rules.ts";

export const GameNotFound = routeError("GAME_NOT_FOUND", { status: 404 });
export const NotInGame = routeError("NOT_IN_GAME", { status: 403 });
export const ActionRejected = routeError("ACTION_REJECTED", {
  status: 409,
  data: z.object({ reason: z.enum(rejections) }),
});

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const CHANNEL = "games";
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const entryKinds = sql`select distinct coalesce(e->'media'->>'kind', 'TEXT') as kind from jsonb_array_elements(${cards.content}->'entries') e`;

const inDeck = (deck: Deck) =>
  and(
    deck.collections.length ? inArray(cards.collectionId, deck.collections) : undefined,
    deck.tags.length ? arrayOverlaps(cards.tags, deck.tags) : undefined,
    deck.difficulties.length ? inArray(cards.difficulty, deck.difficulties) : undefined,
    deck.languages.length ? inArray(cards.language, deck.languages) : undefined,
    deck.kinds.length ? inArray(cards.kind, deck.kinds) : undefined,
    deck.media.length
      ? sql`not exists (select from (${entryKinds}) k where k.kind not in ${deck.media})`
      : undefined,
  );

export async function pickCards(tx: Db | Tx, deck: Deck) {
  const query = tx
    .select({ id: cards.id })
    .from(cards)
    .where(inDeck(deck))
    .orderBy(sql`random()`)
    .$dynamic();
  const rows = await (deck.rounds === null ? query : query.limit(deck.rounds));
  return rows.map((row) => row.id);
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
        .select({ id: cards.id, content: cards.content })
        .from(cards)
        .where(inArray(cards.id, ahead))
    : [];
  const found = new Map(rows.map((row) => [row.id, row.content]));
  const kept = [...queue.slice(0, from), ...ahead.filter((id) => found.has(id))];
  const next = kept[from];
  const card = next === undefined ? undefined : found.get(next);
  return {
    queue: kept,
    round: next !== undefined && card ? toRound(next, card, openPlay) : null,
  };
}

export const countCards = (tx: Db | Tx, deck: Deck) => tx.$count(cards, inDeck(deck));

const present = <T>(order: readonly T[], values: unknown[]) =>
  order.filter((value) => values.includes(value));

export async function options(): Promise<DeckOptions> {
  const [topics, languages, kinds, media, named] = await Promise.all([
    db.selectDistinct({ topic: sql<string | null>`${cards.tags}[1]` }).from(cards),
    db.selectDistinct({ language: cards.language }).from(cards),
    db.selectDistinct({ kind: cards.kind }).from(cards),
    db.execute<{ kind: string }>(
      sql`select distinct k.kind from ${cards}, lateral (${entryKinds}) k`,
    ),
    db
      .select({ id: collections.id, name: collections.name, cards: count(cards.id) })
      .from(collections)
      .innerJoin(cards, eq(cards.collectionId, collections.id))
      .groupBy(collections.id)
      .orderBy(asc(collections.name)),
  ]);
  return {
    topics: topics
      .flatMap((row) => (row.topic ? [row.topic] : []))
      .sort((a, b) => a.localeCompare(b)),
    languages: present(
      locales,
      languages.map((row) => row.language),
    ),
    kinds: present(
      cardKinds,
      kinds.map((row) => row.kind),
    ),
    media: present(
      mediaKinds,
      media.rows.map((row) => row.kind),
    ),
    collections: named,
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
