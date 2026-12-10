import { CheckIcon, CrownIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { standings, type GameView } from "../../../shared/game/view.ts";
import { initial, seatColor } from "../../components/seat.ts";
import { useMessages } from "../../messages.ts";

import "./seats.css";

export function Seats({ game }: { game: GameView }) {
  const t = useMessages();
  const lobby = game.phase === "lobby";
  const turn = game.phase === "playing" ? game.turn : null;
  return (
    <div className="seats">
      {standings(game).map((p) => (
        <div
          key={p.id}
          className="seat"
          data-active={p.id === turn || undefined}
          data-out={(turn !== null && p.out) || undefined}
          style={{ "--seat": seatColor(p.seat) } as CSSProperties}
        >
          {!lobby && (
            <span className="pot" data-pot={p.id}>
              {Array.from({ length: Math.min(p.points, 10) }, (_, i) => (
                <i key={i} className="stake" style={{ "--n": i } as CSSProperties} />
              ))}
            </span>
          )}
          <span className="plate">
            <span className="pawn">
              {initial(p.name)}
              {p.host && (
                <span
                  className="absolute -top-1 -left-1 grid size-3.75 place-items-center rounded-full bg-token text-token-ink shadow-[0_0_0_2px_var(--color-table-deep)]"
                  title={t.host}
                >
                  <CrownIcon size={9} fill="currentColor" />
                </span>
              )}
              {lobby && p.ready && (
                <span className="absolute -right-1 -bottom-1 grid size-3.75 place-items-center rounded-full bg-right text-white shadow-[0_0_0_2px_var(--color-table-deep)]">
                  <CheckIcon size={9} strokeWidth={4} />
                </span>
              )}
            </span>
            <span className="name">{p.name}</span>
            {!lobby && <span className="total">{p.total}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
