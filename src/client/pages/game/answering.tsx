import { ArrowRightIcon, PauseIcon, PlayIcon } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";

import type { Round } from "../../../shared/game/state.ts";
import type { GameView, Standing, VisibleToken } from "../../../shared/game/view.ts";
import { useMessages } from "../../messages.ts";
import type { GameActions } from "./actions.ts";

import "./answering.css";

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

export function AnswerControls({
  game,
  me,
  myTurn,
  actions,
  onCancel,
}: {
  game: GameView;
  me: Standing | undefined;
  myTurn: boolean;
  actions: GameActions;
  onCancel: (index: number) => void;
}) {
  const t = useMessages();
  const live = game.phase === "playing" || game.phase === "roundOver";
  const card = live ? game.round : null;
  const opened = game.phase === "playing" ? game.opened : null;
  const paused = game.phase === "playing" && game.clock !== null && "pausedLeft" in game.clock;
  const armed = myTurn && opened !== null;
  const showAnswers = card && !paused;

  const submit = (given: string) => {
    if (opened === null || !given.trim()) return;
    actions.answer(opened, given);
  };

  const onText = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const given = new FormData(event.currentTarget).get("answer");
    if (typeof given === "string") submit(given);
  };

  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !armed || opened === null) return;
    event.preventDefault();
    onCancel(opened);
    actions.open(null);
  };

  return (
    <div className="actions" data-actions>
      {showAnswers && card.choices && (
        <div className="flex flex-wrap justify-center gap-2">
          {card.choices.map((choice) => (
            <button
              key={choice}
              type="button"
              className="min-h-12 min-w-13 rounded-xl bg-board px-4 font-display text-[17px] leading-[normal] font-[650] text-ink shadow-[0_4px_0_var(--color-board-edge)] [transition:translate_0.15s,opacity_0.15s] enabled:hover:-translate-y-0.5 disabled:opacity-40"
              data-answer
              disabled={!armed}
              onClick={() => submit(choice)}
              onKeyDown={onKey}
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      {showAnswers && !card.choices && (
        <form className="flex w-[460px] max-w-full gap-2" onSubmit={onText} key={opened ?? "none"}>
          <input
            name="answer"
            data-answer
            size={1}
            enterKeyHint="send"
            className="input min-w-0 flex-1 rounded-full"
            autoComplete="off"
            aria-label={t.answer}
            maxLength={60}
            disabled={!armed}
            onKeyDown={onKey}
          />
          <button
            className="grid place-items-center rounded-full bg-board px-4 text-ink disabled:opacity-40"
            aria-label={t.answer}
            disabled={!armed}
          >
            <ArrowRightIcon size={16} strokeWidth={2.5} />
          </button>
        </form>
      )}
      {live && me && (
        <button
          type="button"
          className="bank"
          disabled={!myTurn || actions.banking}
          onClick={actions.bank}
        >
          <span>
            <small>{me.points ? t.bank : t.pass}</small>
            {me.points > 0 && <b>{me.points}</b>}
          </span>
        </button>
      )}
    </div>
  );
}
