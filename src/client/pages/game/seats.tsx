import { CheckIcon, CrownIcon } from "lucide-react";
import type { CSSProperties, Ref } from "react";

import { standings, type GameView } from "../../../shared/game/view.ts";
import { Pawn, seatColor } from "../../components/pawn.tsx";
import { useMessages } from "../../messages.ts";
import { Countdown } from "./countdown.tsx";

import "./seats.css";

export function Seats({
  game,
  offset,
  potRef,
}: {
  game: GameView;
  offset: number;
  potRef: (id: string) => Ref<HTMLSpanElement>;
}) {
  const t = useMessages();
  const lobby = game.phase === "lobby";
  const turn = game.phase === "playing" ? game.turn : null;
  const clock = game.phase === "playing" ? game.clock : null;
  const ring = clock ? (
    <Countdown
      className="ring"
      total={game.settings.turnSeconds * 1000}
      endsAt={"endsAt" in clock ? clock.endsAt : null}
      pausedLeft={"pausedLeft" in clock ? clock.pausedLeft : null}
      offset={offset}
      hurry
    />
  ) : (
    <span className="ring" />
  );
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
            <span className="pot" ref={potRef(p.id)}>
              {p.id === turn && ring}
              {Array.from({ length: Math.min(p.points, 10) }, (_, i) => (
                <i key={i} className="stake" style={{ "--n": i } as CSSProperties} />
              ))}
            </span>
          )}
          <span className="plate">
            <Pawn player={p}>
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
            </Pawn>
            <span className="name">{p.name}</span>
            {!lobby && <span className="total">{p.total}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
