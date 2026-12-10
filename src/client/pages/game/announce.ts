import { standings, type GameView } from "../../../shared/game/view.ts";
import type { Messages } from "../../messages.ts";

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

const roundOf = (game: GameView) => (game.phase === "lobby" ? null : game.round);

const roundNumberOf = (game: GameView) => (game.phase === "lobby" ? 0 : game.roundNumber);

const turnOf = (game: GameView) => (game.phase === "playing" ? game.turn : null);

export function announce(before: GameView | null, after: GameView | null, me: string, t: Messages) {
  if (!before || !after) return "";
  const said: string[] = [];
  const round = roundOf(after);
  const previous = roundOf(before);
  const was = standings(before);
  const dealt =
    round && after.phase === "playing" && roundNumberOf(after) !== roundNumberOf(before);
  if (dealt || (before.phase === "lobby" && round)) {
    said.push(fill(t.announce.card, { prompt: round?.prompt ?? "" }));
  } else if (round && previous) {
    round.tokens.forEach((token, index) => {
      const { outcome } = token;
      if (!outcome || outcome.result === "missed" || previous.tokens[index]?.outcome) return;
      const by = was.find((p) => p.id === outcome.by);
      if (!by) return;
      const values = { name: by.name, answer: token.answer ?? "", chips: by.points };
      if (outcome.result === "right") said.push(fill(t.announce.right, values));
      if (outcome.result === "wrong") said.push(fill(t.announce.wrong, values));
      if (outcome.result === "wrong" && by.points) said.push(fill(t.announce.lost, values));
    });
    for (const p of standings(after)) {
      const then = was.find((b) => b.id === p.id);
      if (then && !then.out && p.out)
        said.push(fill(t.announce.out, { name: p.name, chips: then.points }));
    }
  }
  if (turnOf(after) === me && turnOf(before) !== me) said.push(t.announce.yourTurn);
  return said.join(" ");
}
