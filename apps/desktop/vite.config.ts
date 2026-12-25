import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@tracker/domain": path.resolve(__dirname, "../../packages/domain/src/index.ts"),
      "@tracker/contracts": path.resolve(__dirname, "../../packages/contracts/src/index.ts"),
      "@tracker/repositories": path.resolve(__dirname, "../../packages/repositories/src/index.ts"),
      "@tracker/database": path.resolve(__dirname, "../../packages/database/src/index.ts"),
      "@tracker/priority-engine": path.resolve(__dirname, "../../packages/priority-engine/src/index.ts"),
      "@tracker/task-engine": path.resolve(__dirname, "../../packages/task-engine/src/index.ts"),
      "@tracker/scheduling-engine": path.resolve(__dirname, "../../packages/scheduling-engine/src/index.ts"),
      "@tracker/sync-engine/supabase": path.resolve(__dirname, "../../packages/sync-engine/src/supabase-adapter.ts"),
      "@tracker/sync-engine": path.resolve(__dirname, "../../packages/sync-engine/src/index.ts"),
      "@tracker/event-engine": path.resolve(__dirname, "../../packages/event-engine/src/index.ts"),
      "@tracker/application": path.resolve(__dirname, "../../packages/application/src/index.ts"),
      "@tracker/design-tokens/css": path.resolve(__dirname, "../../packages/design-tokens/src/tokens.css"),
      "@tracker/design-tokens": path.resolve(__dirname, "../../packages/design-tokens/src/index.ts"),
      "@tracker/shared-ui": path.resolve(__dirname, "../../packages/shared-ui/src/index.tsx"),
    },
  },
  server: {
    port: 5173,
    host: "0.0.0.0",
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@supabase")) return "vendor-supabase";
          if (id.includes("react-dom") || id.includes("/react/")) return "vendor-react";
          if (id.includes("lucide-react")) return "vendor-icons";
          if (id.includes("zod")) return "vendor-zod";
          return "vendor";
        },
      },
    },
  },
});
