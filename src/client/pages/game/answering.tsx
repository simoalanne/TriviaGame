import { ArrowRightIcon } from "lucide-react";
import { useEffect, useRef, type FormEvent, type KeyboardEvent, type Ref } from "react";

import type { GameView, Standing } from "../../../shared/game/view.ts";
import { useMessages } from "../../messages.ts";
import type { GameActions } from "./actions.ts";
import { finePointer, fromKeyboard } from "./input-mode.ts";

import styles from "./answering.module.css";

export function AnswerControls({
  game,
  me,
  myTurn,
  actions,
  onCancel,
  ref,
}: {
  ref?: Ref<HTMLDivElement>;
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
  const typed = !card?.choices;
  const first = useRef<HTMLButtonElement & HTMLInputElement>(null);

  useEffect(() => {
    if (!armed) return;
    if (fromKeyboard()) first.current?.focus();
    else if (finePointer() && typed) first.current?.focus({ preventScroll: true });
  }, [armed, opened, typed]);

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
    <div
      className="mx-auto grid min-h-23 w-(--board-width) grid-cols-[minmax(92px,1fr)_auto_minmax(92px,1fr)] items-center gap-x-4.5 gap-y-3 max-[560px]:grid-cols-1"
      ref={ref}
    >
      {showAnswers && card.choices && (
        <div className="col-start-2 flex flex-wrap justify-center gap-2 max-[560px]:col-start-1">
          {card.choices.map((choice, index) => (
            <button
              key={choice}
              ref={index === 0 ? first : undefined}
              type="button"
              className="min-h-12 min-w-13 rounded-xl bg-board px-4 font-display text-[17px] leading-[normal] font-[650] text-ink shadow-[0_4px_0_var(--color-board-edge)] [transition:translate_0.15s,opacity_0.15s] enabled:hover:-translate-y-0.5 disabled:opacity-40"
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
        <form
          className="col-start-2 flex w-[460px] max-w-full gap-2 max-[560px]:col-start-1"
          onSubmit={onText}
          key={opened ?? "none"}
        >
          <input
            name="answer"
            ref={first}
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
          className={`${styles.bank} col-start-3 justify-self-end max-[560px]:col-start-1`}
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
