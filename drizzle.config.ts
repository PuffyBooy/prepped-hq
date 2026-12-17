import { defineConfig } from "drizzle-kit";

// `npm run db:generate` braucht keine Datenbank. Die Migrationen wendet scripts/migrate.ts an (`npm run db:migrate`).
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
