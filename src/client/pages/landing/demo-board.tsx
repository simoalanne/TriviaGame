import { useEffect, useState } from "react";

import { Board, Token } from "../../components/board.tsx";
import { useMessages } from "../../messages.ts";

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
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1400);
    return () => clearInterval(timer);
  }, []);
  return (
    <Board size="compact" centre={<p className="prompt text-[17px]">{t.demo.prompt}</p>}>
      {t.demo.tokens.map(([text = "", answer = ""], index) => {
        const [result, seat] = demoResults[index] ?? ["missed", null];
        const turn = (tick - index + 10) % 10;
        const shown = turn >= 1 && turn <= 6;
        return (
          <Token
            key={text}
            token={{
              text,
              media: null,
              answer,
              note: null,
              outcome: !shown
                ? null
                : result === "missed"
                  ? { result }
                  : { result, by: String(seat) },
            }}
            index={index}
            by={seat === null ? null : players[seat]}
            disabled
          />
        );
      })}
    </Board>
  );
}
