import { eq } from "drizzle-orm";

import { cards, db, toColumns } from "../src/server/db.ts";
import { cardInput } from "../src/shared/cards.ts";
import seed from "./seed.json";

const rows = seed.map((card) => ({
  ...toColumns(cardInput.parse(card)),
  source: "seed" as const,
}));

await db.delete(cards).where(eq(cards.source, "seed"));
await db.insert(cards).values(rows);
console.log(`Seeded ${rows.length} cards`);
process.exit(0);
