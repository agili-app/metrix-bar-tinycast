import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: {
    plugins: ["react", "promise", "import", "vitest"],
    categories: { correctness: "error" },
    rules: {
      "import/no-cycle": "error",
      "typescript/return-await": ["error", "in-try-catch"],
    },
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
      reportUnusedDisableDirectives: "error",
    },
    ignorePatterns: ["dist/**", "raycast-env.d.ts"],
  },
  fmt: {
    printWidth: 120,
    sortImports: {},
    ignorePatterns: ["dist/**", "raycast-env.d.ts", "pnpm-lock.yaml"],
  },
  test: { include: ["test/**/*.test.ts"] },
});
