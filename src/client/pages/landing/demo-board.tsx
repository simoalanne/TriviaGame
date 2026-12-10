import { Board, Token } from "../../components/board.tsx";
import { useMessages } from "../../messages.ts";

import "./demo-board.css";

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
    <Board className="demo" centre={<p className="prompt text-[17px]">{t.demo.prompt}</p>}>
      {t.demo.tokens.map(([text = "", answer = ""], index) => {
        const [result, seat] = demoResults[index] ?? ["missed", null];
        return (
          <Token
            key={text}
            token={{
              text,
              media: null,
              answer,
              note: null,
              outcome: result === "missed" ? { result } : { result, by: String(seat) },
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
