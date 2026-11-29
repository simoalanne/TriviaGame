import { useRef, useState, type ReactNode } from "react";

import type { GameView } from "../game/rules.ts";
import { useMessages } from "../i18n/use-messages.ts";
import { CloseIcon } from "./icons.tsx";

type Deck = GameView["deck"];

const flip = <T,>(items: T[], item: T) =>
  items.includes(item) ? items.filter((i) => i !== item) : [...items, item];

type SheetProps = {
  label: string;
  note: string;
  trigger: ReactNode;
  className: string;
  readOnly: boolean;
  children: ReactNode;
};

function Sheet({ label, note, trigger, className, readOnly, children }: SheetProps) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        onClick={() => ref.current?.showModal()}
      >
        {trigger}
      </button>
      <dialog ref={ref} className="sheet" aria-label={label} closedby="any">
        <div className="grid gap-6 p-5">
          <form method="dialog" className="flex items-start justify-between gap-4">
            <div className="grid gap-1">
              <h2 className="font-display text-lg font-bold">{label}</h2>
              <p className="text-sm text-muted">{note}</p>
            </div>
            <button className="pill size-9 justify-center p-0" aria-label={t.close}>
              <CloseIcon />
            </button>
          </form>
          <fieldset disabled={readOnly} className="grid gap-6">
            {children}
          </fieldset>
        </div>
      </dialog>
    </>
  );
}

type SliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format: (value: number) => string;
  suggested: { value: number; label: string; pressed: boolean }[];
  onCommit: (value: number) => void;
};

function Slider({ label, value, min, max, step = 1, format, suggested, onCommit }: SliderProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <fieldset className="grid gap-2.5">
      <legend className="contents">
        <span className="flex items-baseline justify-between text-sm font-semibold">
          {label}
          <output className="text-muted tabular-nums">{format(shown)}</output>
        </span>
      </legend>
      <input
        type="range"
        className="w-full accent-token"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={shown}
        disabled={max <= min}
        onChange={(event) => setDraft(Number(event.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <div className="seg justify-self-start">
        {suggested.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={option.pressed}
            disabled={option.value > max}
            onClick={() => onCommit(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

type SettingsProps = {
  game: GameView;
  topics: string[];
  readOnly: boolean;
  note: string;
  className: string;
  children: ReactNode;
  onSettings: (
    change: Partial<Pick<GameView, "turnSeconds" | "targetScore" | "revealSeconds">>,
  ) => void;
  onDeck: (deck: Deck) => void;
};

export function Settings({
  game,
  topics,
  readOnly,
  note,
  className,
  children,
  onSettings,
  onDeck,
}: SettingsProps) {
  const t = useMessages();
  const { deck, matching } = game;
  const setDeck = (change: Partial<Deck>) => onDeck({ ...deck, ...change });
  const seconds = (value: number) => (value ? `${value}s` : t.off);
  const points = (value: number) => (value ? String(value) : t.off);

  return (
    <Sheet
      label={t.settings}
      note={note}
      trigger={children}
      className={className}
      readOnly={readOnly}
    >
      <Slider
        label={t.turnTimer}
        value={game.turnSeconds}
        min={0}
        max={120}
        step={5}
        format={seconds}
        suggested={[0, 20, 40, 60].map((value) => ({
          value,
          label: seconds(value),
          pressed: game.turnSeconds === value,
        }))}
        onCommit={(turnSeconds) => onSettings({ turnSeconds })}
      />
      <Slider
        label={t.revealSeconds}
        value={game.revealSeconds}
        min={2}
        max={60}
        format={(value) => `${value}s`}
        suggested={[4, 10, 20, 30].map((value) => ({
          value,
          label: `${value}s`,
          pressed: game.revealSeconds === value,
        }))}
        onCommit={(revealSeconds) => onSettings({ revealSeconds })}
      />
      <Slider
        label={t.targetScore}
        value={game.targetScore}
        min={0}
        max={100}
        step={5}
        format={points}
        suggested={[0, 10, 20, 30].map((value) => ({
          value,
          label: points(value),
          pressed: game.targetScore === value,
        }))}
        onCommit={(targetScore) => onSettings({ targetScore })}
      />
      <Slider
        label={t.rounds}
        value={Math.min(deck.rounds ?? matching, matching)}
        min={1}
        max={matching}
        format={(value) => (value >= matching ? `${t.all} ${matching}` : String(value))}
        suggested={[
          ...[5, 10, 20].map((value) => ({
            value,
            label: String(value),
            pressed: deck.rounds === value,
          })),
          { value: matching, label: t.all, pressed: deck.rounds === null },
        ]}
        onCommit={(value) => setDeck({ rounds: value >= matching ? null : value })}
      />
      <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 text-sm font-semibold">{t.difficulty}</legend>
        <div className="seg justify-self-start">
          {(["EASY", "MEDIUM", "HARD"] as const).map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={deck.difficulties.includes(level)}
              onClick={() => setDeck({ difficulties: flip(deck.difficulties, level) })}
            >
              {t.difficulties[level]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2.5 text-sm font-semibold">{t.topics}</legend>
        <div className="flex flex-wrap gap-1.5">
          {topics.map((tag) => (
            <button
              key={tag}
              type="button"
              className="chip"
              aria-pressed={deck.tags.includes(tag)}
              onClick={() => setDeck({ tags: flip(deck.tags, tag) })}
            >
              {tag}
            </button>
          ))}
        </div>
      </fieldset>
    </Sheet>
  );
}
