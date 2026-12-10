import type { CSSProperties } from "react";

import { standings, type GameView } from "../../../shared/game/view.ts";
import { initial, seatColor } from "../../components/seat.ts";
import { useMessages } from "../../messages.ts";
import type { GameActions } from "./actions.ts";

export function Winner({ game, actions }: { game: GameView; actions: GameActions }) {
  const t = useMessages();
  const seated = standings(game);
  const best = Math.max(...seated.map((p) => p.total));
  const winners = seated.filter((p) => p.total === best);
  return (
    <>
      <p className="text-[12px] font-bold tracking-[0.16em] uppercase opacity-60">
        {winners.length > 1 ? t.tie : t.winner}
      </p>
      <p className="flex flex-wrap justify-center gap-1.5">
        {winners.map((p) => (
          <span
            key={p.id}
            className="pawn"
            style={{ "--seat": seatColor(p.seat) } as CSSProperties}
          >
            {initial(p.name)}
          </span>
        ))}
      </p>
      <p className="-mt-1 font-display text-[clamp(36px,18cqw,64px)] leading-[0.9] font-extrabold tabular-nums">
        {best}
      </p>
      <button
        type="button"
        className="btn mt-2 bg-ink text-board"
        disabled={actions.leaving}
        onClick={actions.leave}
      >
        {t.backToStart}
      </button>
    </>
  );
}
