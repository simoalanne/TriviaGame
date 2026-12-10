import { sseEvent } from "@better-rest/server";

import {
  absentees,
  expire,
  nextDeadline,
  nextRound,
  removeAbsent,
  wantsCard,
} from "../../shared/game/rules.ts";
import { view } from "../../shared/game/view.ts";
import { db } from "../db.ts";
import { dealFrom } from "./deck.ts";
import { act, load, subscribe, touch } from "./store.ts";

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

const tick = (code: string) =>
  act(code, async (g, now) =>
    wantsCard(g, now)
      ? nextRound(g, await dealFrom(db, g.queue, g.roundNumber), now)
      : expire(g, now),
  );

const HEARTBEAT_MS = 10_000;

export async function* stream(code: string, me: string, signal: AbortSignal) {
  let wake = () => {};
  const unsubscribe = await subscribe(code, () => wake());
  try {
    let version = -1;
    let touched = 0;
    while (!signal.aborted) {
      const changed = new Promise<void>((resolve) => (wake = resolve));
      if (Date.now() - touched >= HEARTBEAT_MS) {
        await touch(code, me);
        touched = Date.now();
      }
      const row = await load(code);
      if (!row || !row.state.players.some((p) => p.id === me)) {
        yield sseEvent({ game: null, me, now: Date.now(), version: Number.MAX_SAFE_INTEGER });
        return;
      }
      if (absentees(row.state, row.seen, Date.now()).length) {
        await act(code, (g, now, seen) => removeAbsent(g, seen, now));
        continue;
      }
      const deadline = nextDeadline(row.state);
      if (deadline !== null && deadline <= Date.now()) {
        await tick(code);
        continue;
      }
      if (row.version !== version) {
        version = row.version;
        yield sseEvent(
          { game: view(row.state), me, now: Date.now(), version },
          { id: String(version) },
        );
      }
      const heartbeat = touched + HEARTBEAT_MS - Date.now();
      const wait = deadline === null ? heartbeat : Math.min(heartbeat, deadline - Date.now() + 50);
      await Promise.race([changed, sleep(Math.max(50, wait), signal)]);
    }
  } finally {
    unsubscribe();
  }
}
