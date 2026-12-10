import { routeError } from "@better-rest/server";
import { eq, sql } from "drizzle-orm";
import { Client } from "pg";
import * as z from "zod";

import { Rejected, rejections } from "../../shared/game/rejections.ts";
import { anyCard } from "../../shared/game/settings.ts";
import type { Game } from "../../shared/game/state.ts";
import { ABSENT_AFTER_MS, createGame, removeAbsent } from "../../shared/game/transitions.ts";
import { db, games } from "../db.ts";
import { countCards, type Tx } from "./dealing.ts";

export const GameNotFound = routeError("GAME_NOT_FOUND", { status: 404 });
export const NotInGame = routeError("NOT_IN_GAME", { status: 403 });
export const ActionRejected = routeError("ACTION_REJECTED", {
  status: 409,
  data: z.object({ reason: z.enum(rejections) }),
});

const CHANNEL = "games";

const newCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
  ).join("");

export async function create(hostName: string) {
  const matching = await countCards(db, anyCard);
  const host = { id: crypto.randomUUID(), name: hostName };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const game = createGame(newCode(), host, matching);
    const inserted = await db
      .insert(games)
      .values({ code: game.code, state: game, seen: { [host.id]: Date.now() } })
      .onConflictDoNothing()
      .returning();
    if (inserted.length) return { code: game.code, playerId: host.id };
  }
  throw new Error("Could not find a free game code");
}

export async function load(code: string) {
  const [row] = await db.select().from(games).where(eq(games.code, code));
  return row ?? null;
}

/**
 * Runs `fn` on the locked game row and saves the state it returns; null deletes
 * the game. A change notifies every stream of the game. Returns the version that
 * includes the change.
 */
export async function act(
  code: string,
  fn: (
    game: Game,
    now: number,
    tx: Tx,
    seen: Record<string, number>,
  ) => Game | null | Promise<Game | null>,
) {
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select().from(games).where(eq(games.code, code)).for("update");
      if (!row) throw new GameNotFound();
      const next = await fn(row.state, Date.now(), tx, row.seen);
      if (JSON.stringify(next) === JSON.stringify(row.state)) return { version: row.version };
      if (next === null) {
        await tx.delete(games).where(eq(games.code, code));
      } else {
        await tx
          .update(games)
          .set({ state: next, version: row.version + 1, updatedAt: new Date() })
          .where(eq(games.code, code));
      }
      await tx.execute(sql`select pg_notify(${CHANNEL}, ${code})`);
      return { version: row.version + 1 };
    });
  } catch (error) {
    if (error instanceof Rejected) throw new ActionRejected({ data: { reason: error.reason } });
    throw error;
  }
}

/** Records that a player is connected, without changing the game or notifying anyone. */
export async function touch(code: string, playerId: string) {
  await db
    .update(games)
    .set({
      seen: sql`${games.seen} || jsonb_build_object(${playerId}::text, ${Date.now()}::bigint)`,
    })
    .where(eq(games.code, code));
}

let swept = 0;

/** Removes absent players from games nobody has been seen in, at most once a minute. */
export async function sweepAbandoned() {
  const now = Date.now();
  if (now - swept < 60_000) return;
  swept = now;
  const cutoff = now - ABSENT_AFTER_MS;
  const abandoned = await db
    .select({ code: games.code })
    .from(games)
    .where(
      sql`not exists (select from jsonb_each_text(${games.seen}) s where s.value::bigint >= ${cutoff})`,
    )
    .limit(100);
  for (const { code } of abandoned) {
    await act(code, (g, at, _, seen) => removeAbsent(g, seen, at)).catch(() => {});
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
