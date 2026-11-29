import type { CSSProperties, ReactNode } from "react";

import type { GameView } from "../game/rules.ts";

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
  const { x, y, corner } = ring(count, index);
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
    <button
      type="button"
      className={className}
      data-corner={corner}
      style={style}
      disabled={disabled}
      onClick={onClick}
      aria-label={token.answer ? `${token.text}: ${token.answer}` : token.text}
    >
      <span className="inner">
        <span className="face front" ref={fitText}>
          {token.text}
        </span>
        <span className="face back" ref={fitText}>
          <small>{token.text}</small>
          <b>{token.answer}</b>
        </span>
      </span>
      {by && (open || token.result) && <span className="badge">{initial(by.name)}</span>}
      {pop && <span className="pop">{pop}</span>}
    </button>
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

const demo = {
  prompt: "Name the capital",
  tokens: [
    ["Finland", "Helsinki", "right", 1],
    ["Japan", "Tokyo", "right", 2],
    ["Kenya", "Nairobi", "wrong", 3],
    ["Canada", "Ottawa", "right", 1],
    ["Peru", "Lima", "missed", null],
    ["Brazil", "Brasília", "right", 2],
  ] as const,
};

const demoPlayers = ["You", "Aino", "Mateo", "Priya"].map((name, seat) => ({ name, seat }));

export function DemoBoard() {
  return (
    <Board className="demo" centre={<p className="prompt">{demo.prompt}</p>}>
      {demo.tokens.map(([text, answer, result, seat], index) => (
        <Token
          key={text}
          token={{ text, answer, result, by: null }}
          index={index}
          count={demo.tokens.length}
          by={seat === null ? null : demoPlayers[seat]}
          disabled
        />
      ))}
    </Board>
  );
}
