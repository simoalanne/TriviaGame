import type { ReactNode } from "react";

import type { Player } from "../../shared/game/state.ts";

export const seatColor = (seat: number) => `var(--color-seat-${seat})`;

export const initial = (name: string) => name.charAt(0).toUpperCase();

export function Pawn({
  player,
  children,
}: {
  player: Pick<Player, "name" | "seat">;
  children?: ReactNode;
}) {
  return (
    <span
      className="relative grid size-7.5 flex-none place-items-center rounded-full font-display text-[13px] font-extrabold text-table-deep shadow-[inset_0_-3px_0_rgb(0_0_0/18%)]"
      style={{ background: seatColor(player.seat) }}
    >
      {initial(player.name)}
      {children}
    </span>
  );
}
