import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    // Tests share one database, so run files one after another.
    fileParallelism: false,
  },
});
