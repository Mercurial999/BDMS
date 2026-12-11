import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.integration.ts"],
    setupFiles: ["./tests/integration.setup.ts"],
    clearMocks: true,
    testTimeout: 15000,
    hookTimeout: 15000,
  },
});
