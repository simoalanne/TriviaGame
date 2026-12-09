import { routeError } from "@better-rest/server";
import { desc, eq, sql } from "drizzle-orm";
import * as z from "zod";

import { db } from "../db/index.ts";
import { cards, collections } from "../db/schema.ts";
import { locales } from "../i18n/locale.ts";
import { cardBody, type CardInput } from "../schemas.ts";
import { base } from "./base.ts";
import { CollectionNotFound } from "./collections.ts";
import { probe } from "./media.ts";

const NotFound = routeError("NOT_FOUND", { status: 404 });

const id = z.object({ id: z.coerce.number<number>().int() });

const toCard = (row: typeof cards.$inferSelect) => ({
  id: row.id,
  source: row.source,
  collectionId: row.collectionId,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  ...row.card,
});

const found = (row: typeof cards.$inferSelect | undefined) => {
  if (!row) throw new NotFound();
  return toCard(row);
};

const BadMedia = routeError("BAD_MEDIA", {
  status: 422,
  data: z.object({
    entries: z.array(z.object({ index: z.int(), url: z.string(), problem: z.string() })),
  }),
});

async function checkMedia(card: CardInput) {
  const entries = [];
  for (const [index, { media }] of card.entries.entries()) {
    const problem = media && (await probe(media));
    if (problem) entries.push({ index, url: media.url, problem });
  }
  if (entries.length) throw new BadMedia({ data: { entries } });
}

async function prepare({ collectionId, ...card }: z.infer<typeof cardBody>) {
  if (collectionId !== undefined) {
    const [collection] = await db
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.id, collectionId));
    if (!collection) throw new CollectionNotFound();
  }
  await checkMedia(card);
  return { card, collectionId: collectionId ?? null };
}

const owner = base
  .meta({ access: "owner" })
  .error(NotFound)
  .error(BadMedia)
  .error(CollectionNotFound);

export const cardRoutes = {
  list: base
    .get("/cards")
    .meta({ access: "public" })
    .query(
      z.object({
        q: z.string().optional().describe("Words to find in prompts, entries, answers and tags"),
        tag: z.string().optional().describe("Only cards with this tag"),
        language: z.enum(locales).optional().describe("Only cards in this language"),
        collectionId: z.coerce
          .number<number>()
          .int()
          .optional()
          .describe("Only cards in this collection"),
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
              query.collectionId === undefined
                ? undefined
                : eq(cards.collectionId, query.collectionId),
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
    .body(cardBody)
    .openAPI({
      summary:
        "Create a question card: a prompt and exactly 10 entries, each with an answer. An entry is text, or an image or sound from a public CDN, found with the Commons and Wikidata tools. Pick the kind from what the question asks: ORDER ranks the entries 1 to 10, CHOICES when the question itself gives a few options, OPEN for anything else.",
    })
    .handler(async ({ body, context }) =>
      found(
        (
          await db
            .insert(cards)
            .values({ ...(await prepare(body)), source: context.via })
            .returning()
        )[0],
      ),
    ),
  update: owner
    .put("/cards/:id")
    .params(id)
    .body(cardBody)
    .openAPI({ summary: "Replace a question card, including which collection it is in" })
    .handler(async ({ params, body }) =>
      found(
        (
          await db
            .update(cards)
            .set(await prepare(body))
            .where(eq(cards.id, params.id))
            .returning()
        )[0],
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
