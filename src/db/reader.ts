import { Pool } from "pg";

const MAX_ROWS = 200;
const MAX_CELL = 2000;

export const READER_SCHEMA = `Tables: cards(id, collection_id, source 'seed'|'api'|'mcp', kind 'ORDER'|'CHOICES'|'OPEN', language 'en'|'fi', difficulty 'EASY'|'MEDIUM'|'HARD', prompt, tags text[] where tags[1] is the main topic, content jsonb, created_at, updated_at) and collections(id, name, created_at). content holds { kind, language, prompt, choices?, entries } as cards_create takes them; reach into entries with jsonb_array_elements(content->'entries'), each { text?, media?: { kind, url, alt }, answer, note? }. Returns at most ${MAX_ROWS} rows.`;

export const READER_ROLE = "card_reader";

export function readerPassword() {
  const password = process.env.CARDS_READER_PASSWORD;
  if (!password) throw new Error(`Set CARDS_READER_PASSWORD to the password of ${READER_ROLE}`);
  return password;
}

function readerUrl() {
  const url = new URL(process.env.DATABASE_URL);
  url.username = READER_ROLE;
  url.password = readerPassword();
  return url.href;
}

let pool: Pool | null = null;

const reader = () => (pool ??= new Pool({ connectionString: readerUrl(), max: 2 }));

const cap = (value: unknown) =>
  typeof value === "string" && value.length > MAX_CELL ? `${value.slice(0, MAX_CELL)}…` : value;

export async function readCards(query: string) {
  const client = await reader().connect();
  try {
    await client.query("begin read only");
    await client.query("set local statement_timeout = '5s'");
    const config = {
      text: `select * from (${query.trim().replace(/;$/, "")}\n) q limit ${MAX_ROWS + 1}`,
      rowMode: "array" as const,
      queryMode: "extended",
    };
    const result = await client.query<unknown[]>(config);
    return {
      columns: result.fields.map((field) => field.name),
      rows: result.rows.slice(0, MAX_ROWS).map((row) => row.map(cap)),
      truncated: result.rows.length > MAX_ROWS,
    };
  } finally {
    await client.query("rollback").catch(() => {});
    client.release();
  }
}
