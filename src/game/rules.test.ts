import { describe, expect, test } from "bun:test";

import type { CardInput } from "../schemas.ts";
import {
  answer,
  anyCard,
  bank,
  toRound,
  deckOptions,
  inDeck,
  createGame,
  expire,
  join,
  leave,
  nextRound,
  open,
  pause,
  Rejected,
  setDeck,
  setReady,
  setSettings,
  start,
  view,
  type Deal,
  type Game,
  type Rejection,
  type Round,
} from "./rules.ts";

const round = (id = 1, size = 3): Round => ({
  cardId: id,
  prompt: "Capitals",
  choices: null,
  removeUsed: false,
  tokens: Array.from({ length: size }, (_, i) => ({
    text: `Q${i}`,
    answer: `A${i}`,
    result: null,
    by: null,
  })),
});

const deal = (round: Round | null, queue = [1, 2, 3]): Deal => ({ queue, round });

function playing(names = ["Ann", "Ben"], size = 3) {
  const { game, playerId } = createGame("ABCDEF", names[0] ?? "Ann", 1);
  const ids = [playerId, ...names.slice(1).map((name) => join(game, name))];
  for (const id of ids) setReady(game, id, true);
  start(game, playerId, deal(round(1, size)), 0);
  return { game, ids: ids as [string, string, ...string[]] };
}

const rejects = (fn: () => unknown, reason: Rejection) => {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(Rejected);
    expect((error as Rejected).reason).toBe(reason);
    return;
  }
  throw new Error(`Expected ${reason}`);
};

const turnName = (game: Game) => game.players.find((p) => p.id === game.turn)?.name;

describe("lobby", () => {
  test("names are unique and games hold four players", () => {
    const { game } = createGame("ABCDEF", "Ann", 1);
    rejects(() => join(game, "ann"), "NAME_TAKEN");
    join(game, "Ben");
    join(game, "Cid");
    join(game, "Dee");
    rejects(() => join(game, "Eve"), "GAME_FULL");
    expect(game.players.map((p) => p.seat)).toEqual([0, 1, 2, 3]);
  });

  test("only the host starts, once everyone is ready", () => {
    const { game, playerId } = createGame("ABCDEF", "Ann", 1);
    const ben = join(game, "Ben");
    setReady(game, playerId, true);
    rejects(() => start(game, ben, deal(round()), 0), "HOST_ONLY");
    rejects(() => start(game, playerId, deal(round()), 0), "NOT_READY");
    setReady(game, ben, true);
    rejects(() => start(game, playerId, deal(null, []), 0), "NO_CARDS");
    start(game, playerId, deal(round()), 0);
    expect(game.phase).toBe("playing");
    expect(game.turn).toBe(playerId);
  });

  test("a player joining mid-round waits for the next card", () => {
    const { game } = playing();
    const cid = join(game, "Cid");
    expect(game.players.find((p) => p.id === cid)?.out).toBe(true);
  });
});

describe("turns", () => {
  test("a right answer scores, a wrong one wipes the round points", () => {
    const { game, ids } = playing(["Ann", "Ben"], 6);
    const [ann, ben] = ids;
    expect(answer(game, ann, 0, " a0 ", 1).isCorrect).toBe(true);
    answer(game, ben, 1, "nope", 2);
    answer(game, ann, 2, "A2", 3);
    expect(game.players[0]?.points).toBe(2);
    answer(game, ben, 3, "A3", 4);
    answer(game, ann, 4, "wrong", 5);
    expect(game.players[0]?.points).toBe(0);
    rejects(() => answer(game, ben, 0, "A0", 6), "TOKEN_TAKEN");
  });

  test("answers match ignoring case, spacing, punctuation and accents, but not spelling", () => {
    const judge = (expected: string, given: string) => {
      const { game, ids } = playing();
      const token = game.round?.tokens[0];
      if (token) token.answer = expected;
      return answer(game, ids[0], 0, given, 1).isCorrect;
    };
    expect(judge("Jean-Paul Sartre", "  jean paul sartre!")).toBe(true);
    expect(judge("St. Petersburg", "st petersburg")).toBe(true);
    expect(judge("Rock 'n' Roll", "rock-n-roll")).toBe(true);
    expect(judge("Hämeenlinna", "HÄMEENLINNA")).toBe(true);
    expect(judge("Hämeenlinna", "Hameenlinna")).toBe(true);
    expect(judge("Dvořák", "dvorak")).toBe(true);
    expect(judge("1984", "1984.")).toBe(true);
    expect(judge("Sartre", "Satre")).toBe(false);
    expect(judge("New York", "Newyork")).toBe(false);
  });

  test("one extra word before or after the answer still counts, but not an extra number", () => {
    const judge = (expected: string, given: string) => {
      const { game, ids } = playing();
      const token = game.round?.tokens[0];
      if (token) token.answer = expected;
      return answer(game, ids[0], 0, given, 1).isCorrect;
    };
    expect(judge("Neymar", "Neymar Jr.")).toBe(true);
    expect(judge("Inter", "inter milan")).toBe(true);
    expect(judge("Doe", "John Doe")).toBe(true);
    expect(judge("St. Petersburg", "Saint St Petersburg")).toBe(true);
    expect(judge("Doe", "John Q Doe")).toBe(false);
    expect(judge("Doe", "John Doe Jr")).toBe(false);
    expect(judge("1917", "1917 1918")).toBe(false);
    expect(judge("Neymar", "Neymarjr")).toBe(false);
  });

  test("only the current player acts, and banked players are skipped", () => {
    const { game, ids } = playing(["Ann", "Ben", "Cid"], 6);
    const [ann, ben] = ids;
    rejects(() => open(game, ben, 0), "NOT_YOUR_TURN");
    bank(game, ann, 1);
    expect(turnName(game)).toBe("Ben");
    answer(game, ben, 0, "A0", 2);
    expect(turnName(game)).toBe("Cid");
    answer(game, ids[2] as string, 1, "A1", 3);
    expect(turnName(game)).toBe("Ben");
  });

  test("the round ends when every token is answered, adding points to totals", () => {
    const { game, ids } = playing(["Ann", "Ben"], 2);
    answer(game, ids[0], 0, "A0", 1);
    answer(game, ids[1], 1, "A1", 2);
    expect(game.phase).toBe("roundOver");
    expect(game.players.map((p) => p.total)).toEqual([1, 1]);
    expect(game.deadline).toBe(2 + game.revealSeconds * 1000);
  });

  test("the round ends when everyone banks, revealing the rest as missed", () => {
    const { game, ids } = playing();
    bank(game, ids[0], 1);
    bank(game, ids[1], 2);
    expect(game.round?.tokens.every((t) => t.result === "missed")).toBe(true);
  });
});

describe("deadlines", () => {
  test("a timed-out player sits out the round", () => {
    const { game } = playing();
    const deadline = game.deadline ?? 0;
    expect(expire(game, deadline - 1)).toBeNull();
    expect(expire(game, deadline)).toBe("changed");
    expect(game.players[0]?.out).toBe(true);
    expect(turnName(game)).toBe("Ben");
  });

  test("pausing freezes the clock", () => {
    const { game, ids } = playing();
    const deadline = game.deadline ?? 0;
    pause(game, ids[0], true, deadline - 1000);
    expect(expire(game, deadline + 10_000)).toBeNull();
    rejects(() => answer(game, ids[0], 0, "A0", deadline), "PAUSED");
    pause(game, ids[0], false, deadline + 10_000);
    expect(game.deadline).toBe(deadline + 11_000);
  });

  test("after the round pause the next card is dealt, or the game finishes", () => {
    const { game, ids } = playing();
    bank(game, ids[0], 1);
    bank(game, ids[1], 2);
    expect(expire(game, 2 + game.revealSeconds * 1000)).toBe("deal");
    nextRound(game, deal(round(2)), 5000);
    expect(game.phase).toBe("playing");
    expect(game.players.every((p) => !p.out)).toBe(true);
    expect(turnName(game)).toBe("Ben");
    bank(game, ids[1], 6000);
    bank(game, ids[0], 7000);
    nextRound(game, deal(null), 9000);
    expect(game.phase).toBe("finished");
    expect(game.round?.cardId).toBe(2);
  });

  test("the game finishes after the host's number of rounds", () => {
    const { game, playerId } = createGame("ABCDEF", "Ann", 30);
    const ben = join(game, "Ben");
    rejects(() => setDeck(game, ben, { ...anyCard, rounds: 5 }, 9), "HOST_ONLY");
    setDeck(game, playerId, { ...anyCard, tags: ["Art"], difficulties: ["HARD"], rounds: 5 }, 9);
    for (const id of [playerId, ben]) setReady(game, id, true);
    start(game, playerId, deal(round(7), [7, 8, 9, 10, 11]), 0);
    expect(view(game).rounds).toBe(5);
    game.roundNumber = 5;
    bank(game, playerId, 1);
    bank(game, ben, 2);
    expect(expire(game, 2 + game.revealSeconds * 1000)).toBe("changed");
    expect(game.phase).toBe("finished");
  });

  test("reaching the target score ends the game once the round is over", () => {
    const { game, ids } = playing();
    game.targetScore = 2;
    answer(game, ids[0], 0, "A0", 1);
    answer(game, ids[1], 1, "A1", 2);
    answer(game, ids[0], 2, "A2", 3);
    expect(game.phase).toBe("roundOver");
    expect(expire(game, 3 + game.revealSeconds * 1000)).toBe("changed");
    expect(game.phase).toBe("finished");
  });

  test("points not yet banked do not reach the target", () => {
    const { game, ids } = playing(["Ann", "Ben"], 4);
    game.targetScore = 2;
    answer(game, ids[0], 0, "A0", 1);
    answer(game, ids[1], 1, "A1", 2);
    answer(game, ids[0], 2, "A2", 3);
    expect(game.phase).toBe("playing");
    expect(expire(game, 4)).toBeNull();
  });

  test("settings changed mid-game apply once the round's reveal is over", () => {
    const { game, ids } = playing();
    rejects(() => setSettings(game, ids[1], { turnSeconds: 60 }), "HOST_ONLY");
    setSettings(game, ids[0], { turnSeconds: 60, revealSeconds: 10 });
    expect(game.turnSeconds).toBe(20);
    bank(game, ids[0], 1);
    bank(game, ids[1], 2);
    expect(game.deadline).toBe(2 + 4000);
    setSettings(game, ids[0], { openPlay: "TYPE" });
    expect(expire(game, 2 + 4000)).toBe("deal");
    expect(game).toMatchObject({ turnSeconds: 60, revealSeconds: 10, openPlay: "TYPE" });
    expect(game.pending).toEqual({});
    nextRound(game, deal(round(2)), 5000);
    expect(game.deadline).toBe(5000 + 60_000);
  });

  test("the first turn gets the same time as every other turn", () => {
    const { game } = playing();
    expect(game.deadline).toBe(game.turnSeconds * 1000);
  });

  test("no timer means no deadline", () => {
    const { game, playerId } = createGame("ABCDEF", "Ann", 1);
    game.turnSeconds = 0;
    setReady(game, playerId, true);
    start(game, playerId, deal(round()), 0);
    expect(game.deadline).toBeNull();
  });
});

describe("leaving", () => {
  test("leaving on your turn passes it on and hands over the host", () => {
    const { game, ids } = playing(["Ann", "Ben", "Cid"]);
    leave(game, ids[0], 1);
    expect(turnName(game)).toBe("Ben");
    expect(game.players[0]?.host).toBe(true);
  });

  test("the last player to leave empties the game", () => {
    const { game, ids } = playing(["Ann"]);
    leave(game, ids[0], 1);
    expect(game.players).toHaveLength(0);
  });
});

test("the view hides unanswered answers until the round is over", () => {
  const { game, ids } = playing();
  answer(game, ids[0], 0, "A0", 1);
  expect(view(game).card?.tokens.map((t) => t.answer)).toEqual(["A0", null, null]);
  bank(game, ids[1], 2);
  bank(game, ids[0], 3);
  expect(view(game).card?.tokens.map((t) => t.answer)).toEqual(["A0", "A1", "A2"]);
});

describe("decks", () => {
  const card = (overrides: Partial<CardInput>): CardInput =>
    ({
      prompt: "Prompt",
      language: "fi",
      difficulty: "EASY",
      tags: ["Taide", "Maalaukset"],
      kind: "OPEN",
      entries: [],
      ...overrides,
    }) as CardInput;
  const open = card({ tags: ["Historia"] });
  const statements = card({ kind: "CHOICES", choices: ["Kyllä", "Ei"] });
  const ordering = card({ kind: "ORDER" });
  const english = card({ language: "en" });
  const sounds = card({
    entries: [
      { text: "Entry", answer: "a" },
      { media: { kind: "AUDIO", url: "https://example.com/a.mp3", alt: "A" }, answer: "b" },
    ],
  });

  test("keeps cards that match every picked filter, and empty filters keep all", () => {
    const pool = [open, statements, ordering, english, sounds];
    const keep = (change: Partial<typeof anyCard>) =>
      pool.filter((c) => inDeck(c, { ...anyCard, ...change }));
    expect(keep({})).toHaveLength(5);
    expect(keep({ tags: ["Maalaukset"] })).toHaveLength(4);
    expect(keep({ kinds: ["OPEN", "ORDER"] })).toEqual([open, ordering, english, sounds]);
    expect(keep({ languages: ["en"] })).toEqual([english]);
    expect(keep({ media: ["TEXT"] })).not.toContain(sounds);
    expect(keep({ media: ["TEXT", "AUDIO"] })).toContain(sounds);
    expect(keep({ kinds: ["CHOICES"], media: ["TEXT"] })).toEqual([statements]);
    expect(inDeck(open, { ...anyCard, collections: [4] }, 4)).toBe(true);
    expect(inDeck(open, { ...anyCard, collections: [4] }, 5)).toBe(false);
    expect(inDeck(open, { ...anyCard, collections: [4] })).toBe(false);
  });

  test("offers main topics and only the kinds the pool has", () => {
    expect(deckOptions([open, statements, english, sounds])).toEqual({
      topics: ["Historia", "Taide"],
      languages: ["en", "fi"],
      kinds: ["CHOICES", "OPEN"],
      media: ["TEXT", "AUDIO"],
    });
  });
});

describe("rounds", () => {
  const entries = (answers: string[]) =>
    answers.map((answer, index) => ({ text: `Entry ${index}`, answer }));
  const base = {
    prompt: "Prompt",
    language: "fi",
    difficulty: "EASY",
    tags: [] as string[],
  } as const;

  test("open cards show their answers once each to pick from, or none to type", () => {
    const card: CardInput = {
      ...base,
      kind: "OPEN",
      entries: entries(["Ruotsi", "Ruotsi", "Suomi"]),
    };
    expect(toRound(1, card, "MATCH").choices?.toSorted()).toEqual(["Ruotsi", "Suomi"]);
    expect(toRound(1, card, "TYPE").choices).toBeNull();
  });

  test("choices cards always show their choices", () => {
    const card: CardInput = {
      ...base,
      kind: "CHOICES",
      choices: ["Kyllä", "Ei"],
      entries: entries(["Kyllä", "Ei", "Kyllä", "Ei"]),
    };
    expect(toRound(1, card, "TYPE").choices).toEqual(["Kyllä", "Ei"]);
  });

  test("order cards drop each rank once its entry is settled", () => {
    const card: CardInput = { ...base, kind: "ORDER", entries: entries(["2", "1", "3"]) };
    const { game, playerId } = createGame("ABCDEF", "Ann", 1);
    setReady(game, playerId, true);
    start(game, playerId, deal(toRound(1, card, "MATCH")), 0);
    expect(view(game).card?.choices).toEqual(["1", "2", "3"]);
    const index = game.round?.tokens.findIndex((t) => t.answer === "2") ?? -1;
    answer(game, playerId, index, "3", 1);
    expect(view(game).card?.choices).toEqual(["1", "3"]);
  });
});
