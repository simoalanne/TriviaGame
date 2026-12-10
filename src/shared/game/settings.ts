import * as z from "zod";

import {
  cardKinds,
  difficulty,
  mediaKinds,
  text,
  type CardKind,
  type MediaKind,
} from "../cards.ts";
import { locales, type Locale } from "../locales.ts";

const openPlays = ["MATCH", "TYPE"] as const;

export const settings = z.object({
  turnSeconds: z.int().min(0).max(120),
  targetScore: z.int().min(0).max(100),
  revealSeconds: z.int().min(2).max(60),
  openPlay: z.enum(openPlays),
});

export type Settings = z.infer<typeof settings>;

export const deck = z.object({
  tags: z.array(text(30)).max(20),
  difficulties: z.array(difficulty),
  languages: z.array(z.enum(locales)),
  kinds: z.array(z.enum(cardKinds)),
  media: z.array(z.enum(mediaKinds)),
  collections: z.array(z.int()),
  rounds: z.int().min(1).max(1000).nullable(),
});

export type Deck = z.infer<typeof deck>;

export const anyCard: Deck = {
  tags: [],
  difficulties: [],
  languages: [],
  kinds: [],
  media: [],
  collections: [],
  rounds: null,
};

export type DeckOptions = {
  topics: string[];
  languages: Locale[];
  kinds: CardKind[];
  media: MediaKind[];
  collections: { id: number; name: string; cards: number }[];
};
