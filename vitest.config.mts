import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only-leer.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Tests mit Datenbank laufen nacheinander (sie teilen sich eine Datenbank)
    fileParallelism: false,
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules/**", ".next/**", "entwurf/**", "e2e/**"],
  },
});
