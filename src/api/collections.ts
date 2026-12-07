import { routeError } from "@better-rest/server";
import { asc, count, eq } from "drizzle-orm";
import * as z from "zod";

import { db } from "../db/index.ts";
import { cards, collections } from "../db/schema.ts";
import { base } from "./base.ts";

export const CollectionNotFound = routeError("COLLECTION_NOT_FOUND", { status: 404 });
const NameTaken = routeError("NAME_TAKEN", { status: 409 });

const id = z.object({ id: z.coerce.number<number>().int() });

const owner = base.meta({ access: "owner" }).error(CollectionNotFound);

export const collectionRoutes = {
  list: base
    .get("/collections")
    .meta({ access: "public" })
    .openAPI({ summary: "List card collections with how many cards each has" })
    .handler(async () => {
      const rows = await db
        .select({
          id: collections.id,
          name: collections.name,
          createdAt: collections.createdAt,
          cards: count(cards.id),
        })
        .from(collections)
        .leftJoin(cards, eq(cards.collectionId, collections.id))
        .groupBy(collections.id)
        .orderBy(asc(collections.name));
      return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
    }),
  create: owner
    .post("/collections")
    .body(z.object({ name: z.string().trim().min(1).max(60) }))
    .error(NameTaken)
    .openAPI({
      summary:
        "Create a collection to group cards written together, like one session with an agent. Create cards into it with its id.",
    })
    .handler(async ({ body }) => {
      const [row] = await db.insert(collections).values(body).onConflictDoNothing().returning();
      if (!row) throw new NameTaken();
      return { ...row, createdAt: row.createdAt.toISOString() };
    }),
  delete: owner
    .delete("/collections/:id")
    .params(id)
    .openAPI({
      summary:
        "Delete a collection and every card in it. Use this only when the user has asked to delete the collection itself; to remove some of its cards, delete them one by one with cards_delete.",
    })
    .handler(({ params }) =>
      db.transaction(async (tx) => {
        const [collection] = await tx
          .select()
          .from(collections)
          .where(eq(collections.id, params.id));
        if (!collection) throw new CollectionNotFound();
        const [counted] = await tx
          .select({ cards: count() })
          .from(cards)
          .where(eq(cards.collectionId, params.id));
        const deletedCards = counted?.cards ?? 0;
        await tx.delete(collections).where(eq(collections.id, params.id));
        return {
          id: collection.id,
          name: collection.name,
          deletedCards,
          notice: `Deleted the collection "${collection.name}" and its ${deletedCards} cards. Tell the user how many cards were deleted.`,
        };
      }),
    ),
};
