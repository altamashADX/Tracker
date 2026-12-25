import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@tracker/domain": path.resolve(__dirname, "packages/domain/src/index.ts"),
      "@tracker/contracts": path.resolve(__dirname, "packages/contracts/src/index.ts"),
      "@tracker/repositories": path.resolve(__dirname, "packages/repositories/src/index.ts"),
      "@tracker/database": path.resolve(__dirname, "packages/database/src/index.ts"),
      "@tracker/priority-engine": path.resolve(__dirname, "packages/priority-engine/src/index.ts"),
      "@tracker/task-engine": path.resolve(__dirname, "packages/task-engine/src/index.ts"),
      "@tracker/scheduling-engine": path.resolve(__dirname, "packages/scheduling-engine/src/index.ts"),
      "@tracker/sync-engine": path.resolve(__dirname, "packages/sync-engine/src/index.ts"),
      "@tracker/event-engine": path.resolve(__dirname, "packages/event-engine/src/index.ts"),
      "@tracker/application": path.resolve(__dirname, "packages/application/src/index.ts"),
    },
  },
  test: {
    include: ["packages/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
    globals: false,
  },
});
