import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // RLS tests talk to a real Supabase project; keep them sequential.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
