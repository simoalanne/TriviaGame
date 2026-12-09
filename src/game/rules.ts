import { locales } from "../i18n/locale.ts";
import {
  cardKinds,
  mediaKinds,
  type CardInput,
  type Deck,
  type Media,
  type Settings,
} from "../schemas.ts";

const MAX_PLAYERS = 4;
export const anyCard: Deck = {
  tags: [],
  difficulties: [],
  languages: [],
  kinds: [],
  media: [],
  collections: [],
  rounds: null,
};

const cardMedia = (card: CardInput) => [
  ...new Set(card.entries.map((entry) => entry.media?.kind ?? "TEXT")),
];

const allowed = <T>(picked: readonly T[], value: T) => !picked.length || picked.includes(value);

export const inDeck = (card: CardInput, deck: Deck, collectionId: number | null = null) =>
  (!deck.collections.length ||
    (collectionId !== null && deck.collections.includes(collectionId))) &&
  (!deck.tags.length || card.tags.some((tag) => deck.tags.includes(tag))) &&
  allowed(deck.difficulties, card.difficulty) &&
  allowed(deck.languages, card.language) &&
  allowed(deck.kinds, card.kind) &&
  (!deck.media.length || cardMedia(card).every((kind) => deck.media.includes(kind)));

export function deckOptions(pool: CardInput[]) {
  const present = <T>(order: readonly T[], values: T[]) =>
    order.filter((value) => values.includes(value));
  const topics = [...new Set(pool.flatMap((card) => card.tags.slice(0, 1)))];
  return {
    topics: topics.sort((a, b) => a.localeCompare(b)),
    languages: present(
      locales,
      pool.map((card) => card.language),
    ),
    kinds: present(
      cardKinds,
      pool.map((card) => card.kind),
    ),
    media: present(mediaKinds, pool.flatMap(cardMedia)),
  };
}

export type DeckOptions = ReturnType<typeof deckOptions> & {
  collections: { id: number; name: string; cards: number }[];
};

export type Player = {
  id: string;
  name: string;
  seat: number;
  host: boolean;
  ready: boolean;
  total: number;
  points: number;
  out: boolean;
};

type Token = {
  text?: string;
  media?: Media;
  answer: string;
  note?: string;
  result: "right" | "wrong" | "missed" | null;
  by: string | null;
};

export type Round = {
  cardId: number;
  prompt: string;
  choices: string[] | null;
  removeUsed: boolean;
  tokens: Token[];
};

type Phase = "lobby" | "playing" | "roundOver" | "finished";

export type Game = {
  code: string;
  phase: Phase;
  players: Player[];
  round: Round | null;
  roundNumber: number;
  queue: number[];
  turn: string | null;
  opened: number | null;
  turnSeconds: number;
  targetScore: number;
  revealSeconds: number;
  openPlay: Settings["openPlay"];
  pending: Partial<Settings>;
  deadline: number | null;
  pausedLeft: number | null;
  deck: Deck;
  matching: number;
};

export type Rejection =
  | "GAME_FULL"
  | "NAME_TAKEN"
  | "GAME_FINISHED"
  | "HOST_ONLY"
  | "NOT_IN_LOBBY"
  | "NOT_READY"
  | "NO_CARDS"
  | "NOT_YOUR_TURN"
  | "TOKEN_TAKEN"
  | "PAUSED";

export class Rejected extends Error {
  constructor(readonly reason: Rejection) {
    super(reason);
  }
}

const shuffle = <T>(items: T[]) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
};

const roundChoices = (card: CardInput, openPlay: Settings["openPlay"]) => {
  if (card.kind === "ORDER") return card.entries.map((_, index) => String(index + 1));
  const { compare } = new Intl.Collator(card.language, { numeric: true });
  if (card.kind === "CHOICES") return [...card.choices].sort(compare);
  return openPlay === "MATCH"
    ? [...new Set(card.entries.map((e) => e.answer))].sort(compare)
    : null;
};

export function toRound(id: number, card: CardInput, openPlay: Settings["openPlay"]): Round {
  return {
    cardId: id,
    prompt: card.prompt,
    choices: roundChoices(card, openPlay),
    removeUsed: card.kind === "ORDER",
    tokens: shuffle(card.entries).map(({ text, media, answer, note }) => ({
      text,
      media,
      answer,
      note,
      result: null,
      by: null,
    })),
  };
}

const player = (game: Game, id: string) => {
  const found = game.players.find((p) => p.id === id);
  if (!found) throw new Rejected("NOT_YOUR_TURN");
  return found;
};

const requireHost = (game: Game, id: string) => {
  if (!player(game, id).host) throw new Rejected("HOST_ONLY");
};

const requireTurn = (game: Game, id: string) => {
  if (game.phase !== "playing" || game.turn !== id) throw new Rejected("NOT_YOUR_TURN");
  if (game.pausedLeft !== null) throw new Rejected("PAUSED");
};

const freeSeat = (game: Game) =>
  [0, 1, 2, 3].find((seat) => !game.players.some((p) => p.seat === seat)) ?? 0;

const newPlayer = (game: Game, name: string, host: boolean): Player => ({
  id: crypto.randomUUID(),
  name,
  seat: freeSeat(game),
  host,
  ready: false,
  total: 0,
  points: 0,
  out: false,
});

export function createGame(code: string, hostName: string, matching: number) {
  const game: Game = {
    code,
    phase: "lobby",
    players: [],
    round: null,
    roundNumber: 1,
    queue: [],
    turn: null,
    opened: null,
    turnSeconds: 20,
    targetScore: 0,
    revealSeconds: 4,
    openPlay: "MATCH",
    pending: {},
    deadline: null,
    pausedLeft: null,
    deck: anyCard,
    matching,
  };
  const host = newPlayer(game, hostName, true);
  game.players.push(host);
  return { game, playerId: host.id };
}

export function join(game: Game, name: string) {
  if (game.phase === "finished") throw new Rejected("GAME_FINISHED");
  if (game.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new Rejected("NAME_TAKEN");
  }
  if (game.players.length >= MAX_PLAYERS) throw new Rejected("GAME_FULL");
  const joined = newPlayer(game, name, false);
  if (game.phase !== "lobby") Object.assign(joined, { ready: true, out: true });
  game.players.push(joined);
  return joined.id;
}

export function setReady(game: Game, id: string, ready: boolean) {
  if (game.phase !== "lobby") throw new Rejected("NOT_IN_LOBBY");
  player(game, id).ready = ready;
}

export function setSettings(game: Game, id: string, change: Partial<Settings>) {
  requireHost(game, id);
  if (game.phase === "finished") throw new Rejected("GAME_FINISHED");
  if (game.phase === "lobby") Object.assign(game, change);
  else game.pending = { ...game.pending, ...change };
}

export function setDeck(game: Game, id: string, deck: Deck, matching: number) {
  requireHost(game, id);
  if (game.phase !== "lobby") throw new Rejected("NOT_IN_LOBBY");
  Object.assign(game, { deck, matching });
}

const armTurn = (game: Game, now: number) => {
  game.opened = null;
  game.pausedLeft = null;
  game.deadline = game.turnSeconds ? now + game.turnSeconds * 1000 : null;
};

export type Deal = { queue: number[]; round: Round | null };

export function start(game: Game, id: string, deal: Deal, now: number) {
  requireHost(game, id);
  if (game.phase !== "lobby") throw new Rejected("NOT_IN_LOBBY");
  if (!game.players.every((p) => p.ready)) throw new Rejected("NOT_READY");
  if (!deal.round) throw new Rejected("NO_CARDS");
  game.queue = deal.queue;
  game.round = deal.round;
  game.phase = "playing";
  game.turn = game.players[0]?.id ?? null;
  armTurn(game, now);
}

export function open(game: Game, id: string, index: number | null) {
  requireTurn(game, id);
  if (index !== null && game.round?.tokens[index]?.result !== null)
    throw new Rejected("TOKEN_TAKEN");
  game.opened = index;
}

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

const hasLetter = (word = "") => /\p{L}/u.test(word);

const matches = (expected: string, given: string) => {
  const want = slug(expected);
  const words = slug(given).split("-");
  return (
    words.join("-") === want ||
    (words.slice(1).join("-") === want && hasLetter(words[0])) ||
    (words.slice(0, -1).join("-") === want && hasLetter(words.at(-1)))
  );
};

export function answer(game: Game, id: string, index: number, given: string, now: number) {
  requireTurn(game, id);
  const token = game.round?.tokens[index];
  if (!token || token.result !== null) throw new Rejected("TOKEN_TAKEN");
  const answerer = player(game, id);
  const isCorrect = matches(token.answer, given);
  token.result = isCorrect ? "right" : "wrong";
  token.by = id;
  answerer.points = isCorrect ? answerer.points + 1 : 0;
  advance(game, now);
  return { isCorrect, correctAnswer: token.answer };
}

export function bank(game: Game, id: string, now: number) {
  requireTurn(game, id);
  player(game, id).out = true;
  advance(game, now);
}

export function pause(game: Game, id: string, paused: boolean, now: number) {
  requireHost(game, id);
  if (game.phase !== "playing" || !game.turnSeconds || game.deadline === null) return;
  if (paused && game.pausedLeft === null) {
    game.pausedLeft = Math.max(0, game.deadline - now);
  } else if (!paused && game.pausedLeft !== null) {
    game.deadline = now + game.pausedLeft;
    game.pausedLeft = null;
  }
}

export function leave(game: Game, id: string, now: number) {
  const index = game.players.findIndex((p) => p.id === id);
  const [left] = index === -1 ? [] : game.players.splice(index, 1);
  if (!left) return;
  if (left.host && game.players[0]) game.players[0].host = true;
  if (game.phase === "playing" && game.turn === id && game.players.length > 0) {
    advance(game, now, index - 1);
  }
}

export function disconnect(game: Game, id: string) {
  if (game.turn === id) game.opened = null;
}

function advance(
  game: Game,
  now: number,
  from = game.players.findIndex((p) => p.id === game.turn),
) {
  const tokens = game.round?.tokens ?? [];
  const active = game.players.filter((p) => !p.out);
  if (tokens.every((t) => t.result !== null) || active.length === 0) return endRound(game, now);
  for (let step = 1; step <= game.players.length; step += 1) {
    const next = game.players[(from + step) % game.players.length];
    if (next && !next.out) {
      game.turn = next.id;
      break;
    }
  }
  armTurn(game, now);
}

function endRound(game: Game, now: number) {
  for (const p of game.players) {
    p.total += p.points;
    p.points = 0;
  }
  for (const t of game.round?.tokens ?? []) if (t.result === null) t.result = "missed";
  game.phase = "roundOver";
  game.turn = null;
  game.opened = null;
  game.pausedLeft = null;
  game.deadline = now + game.revealSeconds * 1000;
}

const finish = (game: Game) =>
  Object.assign(game, { phase: "finished", turn: null, deadline: null });

export function nextRound(game: Game, { queue, round }: Deal, now: number) {
  game.queue = queue;
  if (!round) {
    finish(game);
    return;
  }
  game.round = round;
  game.roundNumber += 1;
  game.phase = "playing";
  for (const p of game.players) p.out = false;
  game.turn = game.players[(game.roundNumber - 1) % game.players.length]?.id ?? null;
  armTurn(game, now);
}

/** Applies a passed deadline. Returns "deal" when the next card is needed. */
export function expire(game: Game, now: number): "changed" | "deal" | null {
  if (game.deadline === null || game.pausedLeft !== null || now < game.deadline) return null;
  if (game.phase === "roundOver") {
    Object.assign(game, game.pending);
    game.pending = {};
    const reached = game.targetScore && game.players.some((p) => p.total >= game.targetScore);
    if (game.roundNumber < game.queue.length && !reached) return "deal";
    finish(game);
    return "changed";
  }
  if (game.phase !== "playing" || !game.turn) return null;
  player(game, game.turn).out = true;
  advance(game, now);
  return "changed";
}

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
