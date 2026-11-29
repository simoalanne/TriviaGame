import { db } from "../src/db/index.ts";
import { cards } from "../src/db/schema.ts";
import { cardInput } from "../src/schemas.ts";
import seed from "./seed.json";

const rows = seed.map(({ difficulty, tags, data }) => ({
  card: cardInput.parse({ language: "fi", difficulty, tags, ...data }),
  source: "seed" as const,
}));

await db.delete(cards);
await db.insert(cards).values(rows);
console.log(`Seeded ${rows.length} cards`);
process.exit(0);
