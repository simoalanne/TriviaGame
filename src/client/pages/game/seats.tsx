import { CheckIcon, CrownIcon, UserXIcon } from "lucide-react";
import type { CSSProperties, Ref } from "react";

import { standings, type GameView } from "../../../shared/game/view.ts";
import { Pawn, seatColor } from "../../components/pawn.tsx";
import { useMessages } from "../../messages.ts";
import { Countdown } from "./countdown.tsx";
import { Stake } from "./stake.tsx";

import styles from "./seats.module.css";

const pillClass =
  "flex items-center gap-2 rounded-full border border-line bg-table-deep/60 py-1 pr-3 pl-1 text-sm font-semibold transition-[border-color] duration-300 group-data-active:border-(--seat) max-[720px]:pr-2.5";

export function Seats({
  game,
  me,
  offset,
  potRef,
  onKick,
}: {
  game: GameView;
  me: string;
  offset: number;
  potRef: (id: string) => Ref<HTMLSpanElement>;
  onKick: (id: string) => void;
}) {
  const t = useMessages();
  const hosting = game.host === me;
  const lobby = game.phase === "lobby";
  const turn = game.phase === "playing" ? game.turn : null;
  const clock = game.phase === "playing" ? game.clock : null;
  const ring = clock ? (
    <Countdown
      className={styles.ring}
      total={clock.endsAt - clock.startedAt}
      endsAt={clock.endsAt}
      offset={offset}
      hurry
    />
  ) : (
    <span className={styles.ring} />
  );
  return (
    <div className="flex flex-wrap justify-center gap-x-6.5 gap-y-3.5 px-4 max-[720px]:gap-3">
      {standings(game).map((p) => {
        const pill = (
          <>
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
            <span className="max-[720px]:hidden">{p.name}</span>
            {!lobby && (
              <span
                className={`${styles.total} flex items-center gap-1 font-extrabold text-token tabular-nums`}
              >
                {p.total}
              </span>
            )}
          </>
        );
        return (
          <div
            key={p.id}
            className={`${styles.seat} group grid justify-items-center gap-2.5`}
            data-active={p.id === turn || undefined}
            data-out={(turn !== null && p.out) || undefined}
            style={{ "--seat": seatColor(p.seat) } as CSSProperties}
          >
            {!lobby && (
              <span className={styles.pot} ref={potRef(p.id)}>
                {p.id === turn && ring}
                {Array.from({ length: Math.min(p.points, 10) }, (_, i) => (
                  <Stake key={i} className={styles.stacked} style={{ "--n": i } as CSSProperties} />
                ))}
              </span>
            )}
            {hosting && p.id !== me ? (
              <>
                <button
                  type="button"
                  popoverTarget={`kick-${p.id}`}
                  aria-label={p.name}
                  className={`${pillClass} cursor-pointer hover:border-ink/40`}
                  style={{ anchorName: `--kick-${p.id}` } as CSSProperties}
                >
                  {pill}
                </button>
                <div
                  id={`kick-${p.id}`}
                  popover="auto"
                  className="inset-auto m-0 mt-2 rounded-2xl bg-board p-1 text-ink shadow-lg [position-area:bottom]"
                  style={{ positionAnchor: `--kick-${p.id}` } as CSSProperties}
                >
                  <button
                    type="button"
                    popoverTarget={`kick-${p.id}`}
                    popoverTargetAction="hide"
                    onClick={() => onKick(p.id)}
                    className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-wrong hover:bg-ink/10 focus-visible:bg-ink/10"
                  >
                    <UserXIcon size={16} />
                    {t.kick}
                  </button>
                </div>
              </>
            ) : (
              <span className={pillClass}>{pill}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
