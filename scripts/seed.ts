import { eq } from "drizzle-orm";

import { db } from "../src/db/index.ts";
import { cards } from "../src/db/schema.ts";
import { cardInput } from "../src/schemas.ts";
import seed from "./seed.json";

const rows = seed.map((card) => ({ card: cardInput.parse(card), source: "seed" as const }));

await db.delete(cards).where(eq(cards.source, "seed"));
await db.insert(cards).values(rows);
console.log(`Seeded ${rows.length} cards`);
process.exit(0);
