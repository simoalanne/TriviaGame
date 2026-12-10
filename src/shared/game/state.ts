import * as z from "zod";

import type { CardKind, Media, MediaKind } from "../cards.ts";
import type { Locale } from "../locales.ts";
import type { Deck, Settings } from "./settings.ts";

export const MAX_PLAYERS = 4;

export const playerName = z.string().trim().min(1).max(20);

export const gameCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);

export type DeckOptions = {
  topics: string[];
  languages: Locale[];
  kinds: CardKind[];
  media: MediaKind[];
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
