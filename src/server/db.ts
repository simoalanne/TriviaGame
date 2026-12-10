import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { integer, jsonb, serial, snakeCase, text, timestamp } from "drizzle-orm/pg-core";

import { cardKinds, difficulties, type CardContent, type CardInput } from "../shared/cards.ts";
import type { Game } from "../shared/game/state.ts";
import type { Locale } from "../shared/locales.ts";

export const db = drizzle(process.env.DATABASE_URL);

export type Db = typeof db;

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export const collections = snakeCase.table("collections", {
  id: serial().primaryKey(),
  name: text().notNull().unique(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

export const cards = snakeCase.table("cards", {
  id: serial().primaryKey(),
  content: jsonb().$type<CardContent>().notNull(),
  kind: text({ enum: cardKinds })
    .generatedAlwaysAs(sql`content->>'kind'`)
    .notNull(),
  language: text()
    .$type<Locale>()
    .generatedAlwaysAs(sql`content->>'language'`)
    .notNull(),
  prompt: text()
    .generatedAlwaysAs(sql`content->>'prompt'`)
    .notNull(),
  difficulty: text({ enum: difficulties }).notNull(),
  tags: text().array().notNull(),
  collectionId: integer().references(() => collections.id, { onDelete: "cascade" }),
  source: text({ enum: ["seed", "api", "mcp"] }).notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const toColumns = ({ difficulty, tags, ...content }: CardInput) => ({
  content,
  difficulty,
  tags,
});

export const fromColumns = (row: typeof cards.$inferSelect): CardInput => ({
  ...row.content,
  difficulty: row.difficulty,
  tags: row.tags,
});

export const games = snakeCase.table("games", {
  code: text().primaryKey(),
  state: jsonb().$type<Game>().notNull(),
  version: integer().notNull().default(0),
  seen: jsonb().$type<Record<string, number>>().notNull().default({}),
  updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
