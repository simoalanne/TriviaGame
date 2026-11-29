import { integer, jsonb, serial, snakeCase, text, timestamp } from "drizzle-orm/pg-core";

import type { Game } from "../game/rules.ts";
import type { CardInput } from "../schemas.ts";

export const cards = snakeCase.table("cards", {
  id: serial().primaryKey(),
  card: jsonb().$type<CardInput>().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const games = snakeCase.table("games", {
  code: text().primaryKey(),
  state: jsonb().$type<Game>().notNull(),
  version: integer().notNull().default(0),
  updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
