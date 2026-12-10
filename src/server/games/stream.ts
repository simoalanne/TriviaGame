import { sseEvent } from "@better-rest/server";

import {
  disconnect,
  expire,
  nextDeadline,
  nextRound,
  wantsCard,
} from "../../shared/game/transitions.ts";
import { view } from "../../shared/game/view.ts";
import { dealFrom } from "./dealing.ts";
import { act, load, subscribe } from "./store.ts";

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

const tick = (code: string) =>
  act(code, async (g, now, tx) =>
    wantsCard(g, now)
      ? nextRound(g, await dealFrom(tx, g.queue, g.roundNumber), now)
      : expire(g, now),
  );

export async function* stream(code: string, me: string, signal: AbortSignal) {
  let wake = () => {};
  const unsubscribe = await subscribe(code, () => wake());
  try {
    let version = -1;
    while (!signal.aborted) {
      const changed = new Promise<void>((resolve) => (wake = resolve));
      const row = await load(code);
      if (!row || !row.state.players.some((p) => p.id === me)) {
        yield sseEvent({ game: null, me, now: Date.now(), version: Number.MAX_SAFE_INTEGER });
        return;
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
      const wait = deadline === null ? 60_000 : deadline - Date.now() + 50;
      await Promise.race([changed, sleep(Math.max(50, wait), signal)]);
    }
  } finally {
    unsubscribe();
    await act(code, (g) => disconnect(g, me)).catch(() => {});
  }
}
