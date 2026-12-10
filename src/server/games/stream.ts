import { sseEvent } from "@better-rest/server";

import * as rules from "../../shared/game/transitions.ts";
import { view } from "../../shared/game/view.ts";
import { dealFrom } from "./dealing.ts";
import { act, load, subscribe } from "./store.ts";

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
      const { deadline, pausedLeft } = row.state;
      if (deadline !== null && pausedLeft === null && deadline <= Date.now()) {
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
      const wait = deadline !== null && pausedLeft === null ? deadline - Date.now() + 50 : 60_000;
      await Promise.race([changed, sleep(Math.max(50, wait), signal)]);
    }
  } finally {
    unsubscribe();
    await act(code, (g) => rules.disconnect(g, me)).catch(() => {});
  }
}
