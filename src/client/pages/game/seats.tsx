import type { CSSProperties } from "react";

import type { GameView } from "../../../shared/game/view.ts";
import { CheckIcon, CrownIcon } from "../../components/icons.tsx";
import { initial, seatColor } from "../../components/seat.ts";
import { useMessages } from "../../messages.ts";

const cls = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

export function Seats({ game }: { game: GameView }) {
  const t = useMessages();
  const lobby = game.phase === "lobby";
  const playing = game.phase === "playing";
  return (
    <div className="seats">
      {game.players.map((p) => (
        <div
          key={p.id}
          className={cls(
            "seat",
            playing && p.id === game.turn && "turn",
            playing && p.out && "out",
          )}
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
                <span className="host" title={t.host}>
                  <CrownIcon />
                </span>
              )}
              {lobby && p.ready && (
                <span className="ready">
                  <CheckIcon size={9} />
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
