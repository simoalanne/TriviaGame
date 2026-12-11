import { LogOutIcon } from "lucide-react";

import { useMessages } from "../../messages.ts";
import { useBriefly } from "./use-briefly.ts";

/** Leaves the game on a second click; the first only asks, and the question fades. */
export function LeaveButton({ leaving, onLeave }: { leaving: boolean; onLeave: () => void }) {
  const t = useMessages();
  const [confirming, askToConfirm] = useBriefly<true>(2500);
  return (
    <button
      type="button"
      className="group pill data-confirm:border-wrong data-confirm:text-[#f1c4b9]"
      data-confirm={confirming || undefined}
      aria-label={t.leaveGame}
      disabled={leaving}
      onClick={() => (confirming ? onLeave() : askToConfirm(true))}
    >
      <LogOutIcon />
      <span className="max-w-0 overflow-hidden [transition:max-width_0.25s] group-data-confirm:max-w-20">
        {t.leave}
      </span>
    </button>
  );
}
