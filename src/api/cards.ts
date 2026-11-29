import { routeError } from "@rest-rpc/server";
import { desc, eq, sql } from "drizzle-orm";
import * as z from "zod";

import { db } from "../db/index.ts";
import { cards } from "../db/schema.ts";
import { locales } from "../i18n/locale.ts";
import { cardInput } from "../schemas.ts";
import { base } from "./base.ts";

const NotFound = routeError("NOT_FOUND", { status: 404 });

const id = z.object({ id: z.coerce.number<number>().int() });

const toCard = (row: typeof cards.$inferSelect) => ({
  id: row.id,
  source: row.source,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  ...row.card,
});

const found = (row: typeof cards.$inferSelect | undefined) => {
  if (!row) throw new NotFound();
  return toCard(row);
};

const owner = base.meta({ access: "owner" }).error(NotFound);

export const cardRoutes = {
  list: base
    .get("/cards")
    .meta({ access: "public" })
    .query(
      z.object({
        q: z.string().optional().describe("Words to find in prompts, entries, answers and tags"),
        tag: z.string().optional().describe("Only cards with this tag"),
        language: z.enum(locales).optional().describe("Only cards in this language"),
        collection: z.string().optional().describe("Only cards in this collection"),
        source: z
          .enum(["seed", "api", "mcp"])
          .optional()
          .describe("Only cards written by the seed script, the API, or an agent over MCP"),
      }),
    )
    .openAPI({ summary: "List or search question cards, most recently updated first" })
    .handler(async ({ query }) => {
      const rows = await db
        .select()
        .from(cards)
        .where(
          sql.join(
            [
              sql`true`,
              query.q ? sql`${cards.card}::text ilike ${`%${query.q}%`}` : undefined,
              query.tag ? sql`${cards.card}->'tags' ? ${query.tag}` : undefined,
              query.language ? sql`${cards.card}->>'language' = ${query.language}` : undefined,
              query.collection
                ? sql`${cards.card}->>'collection' = ${query.collection}`
                : undefined,
              query.source ? eq(cards.source, query.source) : undefined,
            ].filter((part) => part !== undefined),
            sql` and `,
          ),
        )
        .orderBy(desc(cards.updatedAt));
      return rows.map(toCard);
    }),
  get: base
    .get("/cards/:id")
    .meta({ access: "public" })
    .params(id)
    .error(NotFound)
    .openAPI({ summary: "Get a question card" })
    .handler(async ({ params }) =>
      found((await db.select().from(cards).where(eq(cards.id, params.id)))[0]),
    ),
  create: owner
    .post("/cards")
    .body(cardInput)
    .openAPI({
      summary:
        "Create a question card: a prompt and 6–10 entries, each with an answer. CHOICES cards also list the choices players pick from.",
    })
    .handler(async ({ body, context }) =>
      found((await db.insert(cards).values({ card: body, source: context.via }).returning())[0]),
    ),
  update: owner
    .put("/cards/:id")
    .params(id)
    .body(cardInput)
    .openAPI({ summary: "Replace a question card" })
    .handler(async ({ params, body }) =>
      found(
        (await db.update(cards).set({ card: body }).where(eq(cards.id, params.id)).returning())[0],
      ),
    ),
  delete: owner
    .delete("/cards/:id")
    .params(id)
    .openAPI({ summary: "Delete a question card" })
    .handler(async ({ params }) =>
      found((await db.delete(cards).where(eq(cards.id, params.id)).returning())[0]),
    ),
};
