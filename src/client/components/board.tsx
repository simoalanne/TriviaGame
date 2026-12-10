import { CheckIcon, XIcon, InfoIcon, Volume2Icon } from "lucide-react";
import {
  Children,
  type CSSProperties,
  type KeyboardEventHandler,
  type ReactNode,
  type Ref,
} from "react";

import type { Player } from "../../shared/game/state.ts";
import type { VisibleToken } from "../../shared/game/view.ts";
import { useMessages } from "../messages.ts";
import { playClip } from "./audio-clip.ts";
import { initial, seatColor } from "./pawn.tsx";

import styles from "./board.module.css";

type Seated = Pick<Player, "name" | "seat">;

const longestWord = (text: string) => Math.max(...text.split(/\s+/).map((word) => word.length));

const fit = (text: string, capacity: number, width: number) =>
  Math.max(0.5, Math.min(1, Math.sqrt(capacity / text.length), width / longestWord(text)));

function commonsPage(url: string) {
  const file = url.match(
    /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/|transcoded\/)?\w\/\w\w\/([^/]+)/,
  )?.[1];
  return file && `https://commons.wikimedia.org/wiki/File:${file}`;
}

export function Token({
  token,
  index,
  by,
  open,
  tabIndex,
  disabled,
  onClick,
  ref,
}: {
  ref?: Ref<HTMLButtonElement>;
  token: VisibleToken;
  index: number;
  by?: Seated | null;
  open?: boolean;
  tabIndex?: number;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const t = useMessages();
  const { media } = token;
  const source = media && commonsPage(media.url);
  const label = token.text ?? media?.alt ?? (media ? `${t.media[media.kind]} ${index + 1}` : "");
  const style = { "--i": index, "--seat": by ? seatColor(by.seat) : undefined } as CSSProperties;
  const back = [token.answer ?? "", token.text ?? "", token.note ?? ""].join(" ");
  const fronted = { "--fit": fit(token.text ?? "", 40, 11) } as CSSProperties;
  const backed = {
    "--fit": Math.min(fit(back, 36, 12), fit(token.answer ?? "", 16, 8)),
  } as CSSProperties;
  const result = token.outcome?.result ?? null;
  return (
    <div
      className={styles.token}
      style={style}
      data-result={result ?? undefined}
      data-open={open || undefined}
    >
      <div className={styles.inner}>
        <button
          type="button"
          className={`${styles.face} ${styles.front}`}
          style={fronted}
          ref={ref}
          inert={Boolean(result)}
          tabIndex={tabIndex}
          disabled={disabled}
          onClick={onClick}
          aria-label={label}
        >
          {media?.kind === "IMAGE" ? (
            <>
              <img className={styles.backdrop} src={media.url} alt="" draggable={false} />
              <img className={styles.photo} src={media.url} alt="" draggable={false} />
            </>
          ) : media ? (
            <Volume2Icon />
          ) : (
            token.text
          )}
        </button>
        <button
          type="button"
          className={`${styles.face} ${styles.back}`}
          inert={!result}
          disabled={media?.kind !== "AUDIO"}
          onClick={() => media && playClip(media.url)}
        >
          <span className={styles.reveal} style={backed}>
            {media?.kind === "IMAGE" ? (
              <img className={styles.photo} src={media.url} alt="" draggable={false} />
            ) : (
              media && <Volume2Icon />
            )}
            {token.text && <small>{token.text}</small>}
            <b>{token.answer}</b>
            {token.note && <small>{token.note}</small>}
          </span>
          {by && (
            <span className={styles.band}>
              {initial(by.name)}
              {result === "right" ? <CheckIcon /> : result === "wrong" && <XIcon />}
            </span>
          )}
        </button>
      </div>
      {source && (
        <a
          href={source}
          target="_blank"
          rel="noreferrer"
          className="absolute -top-2 -right-2 z-2 grid size-5.5 place-items-center rounded-full bg-board text-ink shadow-[0_3px_8px_rgb(0_0_0/30%)]"
          aria-label={t.source}
        >
          <InfoIcon size={14} />
        </a>
      )}
    </div>
  );
}

export function Board({
  size,
  phase,
  turn,
  paused,
  centre,
  seats,
  promptRef,
  handRef,
  onKeyDown,
  children,
}: {
  size?: "compact";
  phase?: "lobby" | "playing" | "roundOver" | "finished";
  turn?: "mine" | "idle";
  paused?: boolean;
  centre: ReactNode;
  seats?: ReactNode;
  promptRef?: Ref<HTMLDivElement>;
  handRef?: Ref<HTMLDivElement>;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  children: ReactNode;
}) {
  const t = useMessages();
  return (
    <div
      className={styles.board}
      data-size={size}
      data-phase={phase}
      data-turn={turn}
      data-paused={paused || undefined}
    >
      <div className={styles.promptCard} ref={promptRef}>
        {centre}
      </div>
      <div
        className={styles.hand}
        ref={handRef}
        role="toolbar"
        aria-label={t.cards}
        tabIndex={-1}
        style={{ "--n": Children.count(children) } as CSSProperties}
        onKeyDown={onKeyDown}
      >
        {children}
      </div>
      {seats}
    </div>
  );
}
