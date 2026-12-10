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
import { initial, seatColor } from "./pawn.tsx";

import "./board.css";

type Seated = Pick<Player, "name" | "seat">;

function fitText(element: HTMLElement | null) {
  if (!element) return;
  const overflows = () =>
    element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth;
  const fit = () => {
    let scale = 1;
    element.style.setProperty("--fit", "1");
    while (scale > 0.5 && overflows()) {
      scale -= 0.05;
      element.style.setProperty("--fit", String(scale));
    }
  };
  const resized = new ResizeObserver(fit);
  const changed = new MutationObserver(fit);
  resized.observe(element);
  changed.observe(element, { subtree: true, childList: true, characterData: true });
  return () => {
    resized.disconnect();
    changed.disconnect();
  };
}

function commonsPage(url: string) {
  const file = url.match(
    /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/|transcoded\/)?\w\/\w\w\/([^/]+)/,
  )?.[1];
  return file && `https://commons.wikimedia.org/wiki/File:${file}`;
}

let clip: { audio: HTMLAudioElement; timer: ReturnType<typeof setTimeout> } | null = null;

export function stopClip() {
  if (!clip) return;
  clip.audio.pause();
  clearTimeout(clip.timer);
  clip = null;
}

export function playClip(url: string) {
  stopClip();
  const audio = new Audio(url);
  audio.volume = 0.4;
  audio.play().catch(() => {});
  clip = { audio, timer: setTimeout(() => audio.pause(), 5000) };
}

export function Token({
  token,
  index,
  by,
  open,
  tabIndex,
  disabled,
  onClick,
}: {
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
  const result = token.outcome?.result ?? null;
  return (
    <div
      className="token"
      style={style}
      data-token={index}
      data-result={result ?? undefined}
      data-open={open || undefined}
    >
      <div className="inner">
        <button
          type="button"
          className={`face front`}
          data-face
          data-front
          ref={fitText}
          inert={Boolean(result)}
          tabIndex={tabIndex}
          disabled={disabled}
          onClick={onClick}
          aria-label={label}
        >
          {media?.kind === "IMAGE" ? (
            <>
              <img className="backdrop" src={media.url} alt="" draggable={false} />
              <img className="photo" src={media.url} alt="" draggable={false} />
            </>
          ) : media ? (
            <Volume2Icon />
          ) : (
            token.text
          )}
        </button>
        <button
          type="button"
          className={`face back`}
          data-face
          inert={!result}
          disabled={media?.kind !== "AUDIO"}
          onClick={() => media && playClip(media.url)}
        >
          <span className="reveal" data-reveal ref={fitText}>
            {media?.kind === "IMAGE" ? (
              <img className="photo" src={media.url} alt="" draggable={false} />
            ) : (
              media && <Volume2Icon />
            )}
            {token.text && <small>{token.text}</small>}
            <b>{token.answer}</b>
            {token.note && <small>{token.note}</small>}
          </span>
          {by && (
            <span className="band" data-band>
              {initial(by.name)}
              {result === "right" ? <CheckIcon /> : result === "wrong" && <XIcon />}
            </span>
          )}
        </button>
      </div>
      {source && (
        <button
          type="button"
          className="absolute -top-2 -right-2 z-2 grid size-5.5 place-items-center rounded-full bg-board text-ink shadow-[0_3px_8px_rgb(0_0_0/30%)]"
          aria-label={t.source}
          onClick={() => window.open(source, "_blank", "noopener,noreferrer")}
        >
          <InfoIcon size={14} />
        </button>
      )}
    </div>
  );
}

export function Board({
  className = "",
  phase,
  turn,
  paused,
  centre,
  seats,
  ref,
  onKeyDown,
  children,
}: {
  className?: string;
  phase?: "lobby" | "playing" | "between" | "finished";
  turn?: "mine" | "idle";
  paused?: boolean;
  centre: ReactNode;
  seats?: ReactNode;
  ref?: Ref<HTMLDivElement>;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  children: ReactNode;
}) {
  const t = useMessages();
  return (
    <div
      className={`board ${className}`}
      data-phase={phase}
      data-turn={turn}
      data-paused={paused || undefined}
      ref={ref}
    >
      <div className="prompt-card" data-prompt-card ref={fitText}>
        {centre}
      </div>
      <div
        className="hand"
        data-hand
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
