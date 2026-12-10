import { and, arrayOverlaps, asc, count, eq, inArray, sql } from "drizzle-orm";

import { cardKinds, mediaKinds } from "../../shared/cards.ts";
import type { Deck, Settings } from "../../shared/game/settings.ts";
import type { DeckOptions } from "../../shared/game/state.ts";
import { toRound, type Deal } from "../../shared/game/transitions.ts";
import { locales } from "../../shared/locales.ts";
import { cards, collections, db, type Db } from "../db.ts";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const entryKinds = sql`select distinct coalesce(e->'media'->>'kind', 'TEXT') as kind from jsonb_array_elements(${cards.content}->'entries') e`;

const inDeck = (deck: Deck) =>
  and(
    deck.collections.length ? inArray(cards.collectionId, deck.collections) : undefined,
    deck.tags.length ? arrayOverlaps(cards.tags, deck.tags) : undefined,
    deck.difficulties.length ? inArray(cards.difficulty, deck.difficulties) : undefined,
    deck.languages.length ? inArray(cards.language, deck.languages) : undefined,
    deck.kinds.length ? inArray(cards.kind, deck.kinds) : undefined,
    deck.media.length
      ? sql`not exists (select from (${entryKinds}) k where k.kind not in ${deck.media})`
      : undefined,
  );

export async function pickCards(tx: Db | Tx, deck: Deck) {
  const query = tx
    .select({ id: cards.id })
    .from(cards)
    .where(inDeck(deck))
    .orderBy(sql`random()`)
    .$dynamic();
  const rows = await (deck.rounds === null ? query : query.limit(deck.rounds));
  return rows.map((row) => row.id);
}

export async function dealFrom(
  tx: Db | Tx,
  queue: number[],
  from: number,
  openPlay: Settings["openPlay"],
): Promise<Deal> {
  const ahead = queue.slice(from);
  const rows = ahead.length
    ? await tx
        .select({ id: cards.id, content: cards.content })
        .from(cards)
        .where(inArray(cards.id, ahead))
    : [];
  const found = new Map(rows.map((row) => [row.id, row.content]));
  const kept = [...queue.slice(0, from), ...ahead.filter((id) => found.has(id))];
  const next = kept[from];
  const card = next === undefined ? undefined : found.get(next);
  return {
    queue: kept,
    round: next !== undefined && card ? toRound(next, card, openPlay) : null,
  };
}

export const countCards = (tx: Db | Tx, deck: Deck) => tx.$count(cards, inDeck(deck));

const present = <T>(order: readonly T[], values: unknown[]) =>
  order.filter((value) => values.includes(value));

export async function options(): Promise<DeckOptions> {
  const [topics, languages, kinds, media, named] = await Promise.all([
    db.selectDistinct({ topic: sql<string | null>`${cards.tags}[1]` }).from(cards),
    db.selectDistinct({ language: cards.language }).from(cards),
    db.selectDistinct({ kind: cards.kind }).from(cards),
    db.execute<{ kind: string }>(
      sql`select distinct k.kind from ${cards}, lateral (${entryKinds}) k`,
    ),
    db
      .select({ id: collections.id, name: collections.name, cards: count(cards.id) })
      .from(collections)
      .innerJoin(cards, eq(cards.collectionId, collections.id))
      .groupBy(collections.id)
      .orderBy(asc(collections.name)),
  ]);
  return {
    topics: topics
      .flatMap((row) => (row.topic ? [row.topic] : []))
      .sort((a, b) => a.localeCompare(b)),
    languages: present(
      locales,
      languages.map((row) => row.language),
    ),
    kinds: present(
      cardKinds,
      kinds.map((row) => row.kind),
    ),
    media: present(
      mediaKinds,
      media.rows.map((row) => row.kind),
    ),
    collections: named,
  };
}
