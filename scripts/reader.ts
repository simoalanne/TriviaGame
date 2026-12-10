import { sql } from "drizzle-orm";

import { READER_ROLE, readerUrl } from "../src/server/cards/reader.ts";
import { db } from "../src/server/db.ts";

const name = READER_ROLE;
const role = sql.identifier(name);
const password = sql.raw(`'${decodeURIComponent(readerUrl().password).replaceAll("'", "''")}'`);

await db.transaction(async (tx) => {
  const { rows } = await tx.execute<{ exists: number }>(
    sql`select 1 as exists from pg_roles where rolname = ${name}`,
  );
  await tx.execute(
    rows.length
      ? sql`alter role ${role} login password ${password}`
      : sql`create role ${role} login password ${password}`,
  );
  await tx.execute(sql`alter role ${role} set default_transaction_read_only = on`);
  await tx.execute(sql`alter role ${role} set statement_timeout = '5s'`);
  await tx.execute(sql`revoke all on all tables in schema public from ${role}`);
  await tx.execute(sql`grant usage on schema public to ${role}`);
  await tx.execute(sql`grant select on cards, collections to ${role}`);
});
console.log(`${name} can read cards and collections`);
process.exit(0);
