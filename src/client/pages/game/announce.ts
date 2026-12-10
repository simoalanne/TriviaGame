import type { GameView } from "../../../shared/game/view.ts";
import type { Messages } from "../../messages.ts";

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

export function announce(before: GameView | null, after: GameView | null, me: string, t: Messages) {
  if (!before || !after) return "";
  const said: string[] = [];
  const dealt = after.card && after.phase === "playing" && after.roundNumber !== before.roundNumber;
  if (dealt || (before.phase === "lobby" && after.card)) {
    said.push(fill(t.announce.card, { prompt: after.card?.prompt ?? "" }));
  } else if (after.card && before.card) {
    after.card.tokens.forEach((token, index) => {
      const was = before.players.find((p) => p.id === token.by);
      if (before.card?.tokens[index]?.result || !was || !token.result) return;
      const values = { name: was.name, answer: token.answer ?? "", chips: was.points };
      if (token.result === "right") said.push(fill(t.announce.right, values));
      if (token.result === "wrong") said.push(fill(t.announce.wrong, values));
      if (token.result === "wrong" && was.points) said.push(fill(t.announce.lost, values));
    });
    for (const p of after.players) {
      const was = before.players.find((b) => b.id === p.id);
      if (was && !was.out && p.out)
        said.push(fill(t.announce.out, { name: p.name, chips: was.points }));
    }
  }
  if (after.phase === "playing" && after.turn === me && before.turn !== me) {
    said.push(t.announce.yourTurn);
  }
  return said.join(" ");
}
