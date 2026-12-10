import { routeError } from "@better-rest/server";
import { eq } from "drizzle-orm";
import { DatabaseError } from "pg";
import * as z from "zod";

import { db } from "../db/index.ts";
import { READER_SCHEMA, readCards } from "../db/reader.ts";
import { cards, collections, fromColumns, toColumns } from "../db/schema.ts";
import { cardBody, type CardInput } from "../schemas.ts";
import { base } from "./base.ts";
import { CollectionNotFound } from "./collections.ts";
import { probe } from "./media.ts";

const NotFound = routeError("NOT_FOUND", { status: 404 });

const QueryFailed = routeError("QUERY_FAILED", {
  status: 400,
  data: z.object({ message: z.string() }),
});

const id = z.object({ id: z.coerce.number<number>().int() });

const toCard = (row: typeof cards.$inferSelect) => ({
  id: row.id,
  source: row.source,
  collectionId: row.collectionId,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  ...fromColumns(row),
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
  return { ...toColumns(card), collectionId: collectionId ?? null };
}

const owner = base
  .meta({ access: "owner" })
  .error(NotFound)
  .error(BadMedia)
  .error(CollectionNotFound);

export const cardRoutes = {
  query: base
    .get("/cards/query")
    .meta({ access: "owner" })
    .query(z.object({ sql: z.string().min(1).describe("One SELECT statement") }))
    .error(QueryFailed)
    .openAPI({
      summary: `Run one read-only SQL query over the cards and collections, to search them or answer questions about the whole set. ${READER_SCHEMA}`,
    })
    .handler(async ({ query }) => {
      try {
        return await readCards(query.sql);
      } catch (error) {
        if (error instanceof DatabaseError)
          throw new QueryFailed({ data: { message: error.message } });
        throw error;
      }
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
