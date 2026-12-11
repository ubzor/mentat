import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema-client.ts",
  out: "./drizzle",
  dialect: "sqlite",
});
