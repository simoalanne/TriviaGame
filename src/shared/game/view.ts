import type { Game } from "./state.ts";

export type GameView = ReturnType<typeof view>;

export function view(game: Game) {
  const revealAll = game.phase === "roundOver" || game.phase === "finished";
  const { round } = game;
  const taken = new Set(
    round?.removeUsed ? round.tokens.filter((t) => t.result).map((t) => t.answer) : [],
  );
  return {
    code: game.code,
    phase: game.phase,
    roundNumber: game.roundNumber,
    rounds: game.queue.length,
    turn: game.turn,
    opened: game.opened,
    turnSeconds: game.turnSeconds,
    targetScore: game.targetScore,
    revealSeconds: game.revealSeconds,
    openPlay: game.openPlay,
    pending: game.pending,
    deadline: game.deadline,
    pausedLeft: game.pausedLeft,
    deck: game.deck,
    matching: game.matching,
    players: game.players.map(({ id, name, seat, host, ready, total, points, out }) => ({
      id,
      name,
      seat,
      host,
      ready,
      total,
      points,
      out,
    })),
    card: round && {
      prompt: round.prompt,
      choices: round.choices?.filter((choice) => !taken.has(choice)) ?? null,
      tokens: round.tokens.map((t) => {
        const shown = Boolean(t.result || revealAll);
        return {
          text: t.text ?? null,
          media: t.media
            ? {
                kind: t.media.kind,
                url: t.media.url,
                alt: shown ? t.media.alt : null,
              }
            : null,
          answer: shown ? t.answer : null,
          note: shown ? (t.note ?? null) : null,
          result: t.result,
          by: t.by,
        };
      }),
    },
  };
}
