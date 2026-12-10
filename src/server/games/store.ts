import { routeError } from "@better-rest/server";
import { RedisClient } from "bun";
import * as z from "zod";

import { Rejected, rejections } from "../../shared/game/rejections.ts";
import { ABSENT_AFTER_MS, createGame } from "../../shared/game/rules.ts";
import { anyCard } from "../../shared/game/settings.ts";
import type { Game } from "../../shared/game/state.ts";
import { db } from "../db.ts";
import { countCards } from "./deck.ts";

export const GameNotFound = routeError("GAME_NOT_FOUND", { status: 404 });
export const NotInGame = routeError("NOT_IN_GAME", { status: 403 });
export const ActionRejected = routeError("ACTION_REJECTED", {
  status: 409,
  data: z.object({ reason: z.enum(rejections) }),
});

const CHANNEL = "games";
// Long enough to outlast a missed heartbeat or two; a game nobody touches for this long is abandoned.
const TTL_SECONDS = (2 * ABSENT_AFTER_MS) / 1000;

const redis = new RedisClient(process.env.REDIS_URL);

const gameKey = (code: string) => `game:${code}`;
const seenKey = (code: string) => `game:${code}:seen`;

// Runs atomically inside Redis: writes only if the version is still the one read, so concurrent
// actions can't overwrite each other. Expected version -1 means the game must not exist yet.
const SAVE = `
local current = redis.call('HGET', KEYS[1], 'version') or '-1'
if current ~= ARGV[1] then return 0 end
if ARGV[2] == '' then
  redis.call('DEL', KEYS[1], KEYS[2])
else
  redis.call('HSET', KEYS[1], 'state', ARGV[2], 'version', ARGV[1] + 1)
  redis.call('EXPIRE', KEYS[1], ARGV[3])
  redis.call('EXPIRE', KEYS[2], ARGV[3])
end
redis.call('PUBLISH', ARGV[4], ARGV[5])
return 1`;

const save = async (code: string, expected: number, next: Game | null) =>
  (await redis.send("EVAL", [
    SAVE,
    "2",
    gameKey(code),
    seenKey(code),
    String(expected),
    next ? JSON.stringify(next) : "",
    String(TTL_SECONDS),
    CHANNEL,
    code,
  ])) === 1;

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
    if (await save(game.code, -1, game)) {
      await touch(game.code, host.id);
      return { code: game.code, playerId: host.id };
    }
  }
  throw new Error("Could not find a free game code");
}

export async function load(code: string) {
  const [row, seen] = await Promise.all([
    redis.hgetall(gameKey(code)),
    redis.hgetall(seenKey(code)),
  ]);
  if (!row.state) return null;
  return {
    code,
    state: JSON.parse(row.state) as Game,
    version: Number(row.version),
    seen: Object.fromEntries(Object.entries(seen).map(([id, at]) => [id, Number(at)])),
  };
}

/**
 * Runs `fn` on the current game and saves the state it returns; null deletes the
 * game. If the game changed meanwhile, runs `fn` again on the new state. A change
 * notifies every stream of the game. Returns the version that includes the change.
 */
export async function act(
  code: string,
  fn: (game: Game, now: number, seen: Record<string, number>) => Game | null | Promise<Game | null>,
) {
  try {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const row = await load(code);
      if (!row) throw new GameNotFound();
      const next = await fn(row.state, Date.now(), row.seen);
      if (JSON.stringify(next) === JSON.stringify(row.state)) return { version: row.version };
      if (await save(code, row.version, next)) return { version: row.version + 1 };
    }
    throw new Error(`Game ${code} kept changing during an action`);
  } catch (error) {
    if (error instanceof Rejected) throw new ActionRejected({ data: { reason: error.reason } });
    throw error;
  }
}

/** Records that a player is connected and keeps the game alive, without changing it or notifying anyone. */
export async function touch(code: string, playerId: string) {
  await redis.hset(seenKey(code), { [playerId]: Date.now() });
  await Promise.all([
    redis.expire(seenKey(code), TTL_SECONDS),
    redis.expire(gameKey(code), TTL_SECONDS),
  ]);
}

export function requirePlayer(game: Game, playerId: string) {
  if (!game.players.some((p) => p.id === playerId)) throw new NotInGame();
  return playerId;
}

const listeners = new Map<string, Set<() => void>>();
// A subscribed client can't run other commands, so pub/sub gets its own connection.
let subscriber: Promise<RedisClient> | null = null;

const wakeAll = () => {
  for (const set of listeners.values()) for (const wake of set) wake();
};

function listen() {
  subscriber ??= (async () => {
    const client = await redis.duplicate();
    const notify = (code: string) => {
      for (const wake of listeners.get(code) ?? []) wake();
    };
    let subscribed = false;
    // Bun reconnects on its own but doesn't renew the subscription, and changes published while
    // it was down are lost: subscribe again (dropping the old listener so it isn't called twice)
    // and have every stream reload.
    client.onconnect = () => {
      if (!subscribed) return;
      void client
        .unsubscribe(CHANNEL)
        .then(() => client.subscribe(CHANNEL, notify))
        .catch(() => {})
        .finally(wakeAll);
    };
    client.onclose = () => {
      subscriber = null;
      wakeAll();
      if (listeners.size) void listen().catch(() => {});
    };
    await client.subscribe(CHANNEL, notify);
    subscribed = true;
    return client;
  })().catch((error: unknown) => {
    subscriber = null;
    throw error;
  });
  return subscriber;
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
