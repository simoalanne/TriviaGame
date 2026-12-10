import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db.ts",
  dbCredentials: { url: process.env.DATABASE_URL },
  tablesFilter: ["cards", "collections", "games"],
});
