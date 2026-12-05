import type { CSSProperties, ReactNode } from "react";

import type { GameView } from "../game/rules.ts";
import { useMessages } from "../i18n/use-messages.ts";
import { InfoIcon, SoundIcon } from "../page/icons.tsx";

type Card = NonNullable<GameView["card"]>;
export type TokenView = Card["tokens"][number];
type Seated = Pick<GameView["players"][number], "name" | "seat">;

export const seatColor = (seat: number) => `var(--color-seat-${seat})`;

export const initial = (name: string) => name.charAt(0).toUpperCase();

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

function ring(count: number, index: number) {
  const angle = ((-90 + (360 / count) * index) * Math.PI) / 180;
  const x = Math.cos(angle) * 37;
  const y = Math.sin(angle) * 37;
  return { x, y, corner: (y > 1 ? "b" : "t") + (x < -1 ? "l" : "r") };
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
  count,
  by,
  open,
  disabled,
  pop,
  onClick,
}: {
  token: TokenView;
  index: number;
  count: number;
  by?: Seated | null;
  open?: boolean;
  disabled?: boolean;
  pop?: string;
  onClick?: () => void;
}) {
  const t = useMessages();
  const { x, y, corner } = ring(count, index);
  const { media } = token;
  const source = media && commonsPage(media.url);
  const label = token.text ?? media?.alt ?? (media ? `${t.media[media.kind]} ${index + 1}` : "");
  const style = {
    "--x": x,
    "--y": y,
    "--i": index,
    "--seat": by ? seatColor(by.seat) : "transparent",
  } as CSSProperties;
  const className = ["token", token.result && `revealed ${token.result}`, open && "open"]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className} data-corner={corner} style={style}>
      <div className="inner">
        <button
          type="button"
          className="face front"
          ref={fitText}
          inert={Boolean(token.result)}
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
            <SoundIcon />
          ) : (
            token.text
          )}
        </button>
        <button
          type="button"
          className="face back"
          ref={fitText}
          inert={!token.result}
          disabled={media?.kind !== "AUDIO"}
          onClick={() => media && playClip(media.url)}
        >
          {media?.kind === "IMAGE" ? (
            <img className="photo" src={media.url} alt="" draggable={false} />
          ) : (
            media && <SoundIcon />
          )}
          {token.text && <small>{token.text}</small>}
          <b>{token.answer}</b>
        </button>
      </div>
      {by && (open || token.result) && <span className="badge">{initial(by.name)}</span>}
      {pop && <span className="pop">{pop}</span>}
      {source && (
        <button
          type="button"
          className="credit"
          aria-label={t.source}
          onClick={() => window.open(source, "_blank", "noopener,noreferrer")}
        >
          <InfoIcon />
        </button>
      )}
    </div>
  );
}

export function Board({
  className = "",
  centre,
  timer,
  children,
}: {
  className?: string;
  centre: ReactNode;
  timer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`board ${className}`}>
      <div className="centre">
        {timer}
        <div className="disc" ref={fitText}>
          {centre}
        </div>
      </div>
      <div className="tokens">{children}</div>
    </div>
  );
}

const demoResults = [
  ["right", 1],
  ["right", 2],
  ["wrong", 3],
  ["right", 1],
  ["missed", null],
  ["right", 2],
] as const;

const demoPlayers = ["Aino", "Mateo", "Priya"];

export function DemoBoard() {
  const t = useMessages();
  const players = [t.demo.you, ...demoPlayers].map((name, seat) => ({ name, seat }));
  return (
    <Board className="demo" centre={<p className="prompt">{t.demo.prompt}</p>}>
      {t.demo.tokens.map(([text = "", answer = ""], index) => {
        const [result, seat] = demoResults[index] ?? ["missed", null];
        return (
          <Token
            key={text}
            token={{ text, media: null, answer, result, by: null }}
            index={index}
            count={t.demo.tokens.length}
            by={seat === null ? null : players[seat]}
            disabled
          />
        );
      })}
    </Board>
  );
}
