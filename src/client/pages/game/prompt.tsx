import { PauseIcon, PlayIcon } from "lucide-react";

import type { Round } from "../../../shared/game/state.ts";
import type { Standing, VisibleToken } from "../../../shared/game/view.ts";
import { useMessages } from "../../messages.ts";
import type { GameActions } from "./actions.ts";

export function CardPrompt({
  card,
  canPause,
  actions,
}: {
  card: Round<VisibleToken>;
  canPause: boolean;
  actions: GameActions;
}) {
  const t = useMessages();
  return (
    <>
      <p className="prompt">{card.prompt}</p>
      {canPause && (
        <button
          type="button"
          className="absolute top-2 right-2 grid size-7 place-items-center rounded-full text-ink/55 hover:bg-ink/8 hover:text-ink"
          aria-label={t.pauseTimer}
          onClick={() => actions.pause(true)}
        >
          <PauseIcon size={14} />
        </button>
      )}
    </>
  );
}

export function PausedNotice({
  host,
  isHost,
  actions,
}: {
  host: Standing | undefined;
  isHost: boolean;
  actions: GameActions;
}) {
  const t = useMessages();
  if (isHost) {
    return (
      <button
        type="button"
        className="grid size-14 place-items-center rounded-full bg-ink text-board [&_svg]:size-5.5"
        aria-label={t.resumeTimer}
        onClick={() => actions.pause(false)}
      >
        <PlayIcon />
      </button>
    );
  }
  return (
    <>
      <span className="grid size-14 place-items-center rounded-full bg-ink text-board [&_svg]:size-5.5">
        <PauseIcon />
      </span>
      {host && (
        <p className="hint">
          {host.name} {t.pausedTheGame}
        </p>
      )}
    </>
  );
}
