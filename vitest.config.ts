import { defineConfig } from "vitest/config";
import dotenv from "dotenv";
import path from "path";

// Load test environment variables
dotenv.config({ path: ".env.test" });

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    globals: true,
    setupFiles: ["./src/__tests__/setup.ts"],
    testTimeout: 30000, // 30 seconds timeout for LLM API calls
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "json-summary", "lcov"],
      exclude: [
        "coverage/**",
        "dist/**",
        "**/node_modules/**",
        "**/[.]**",
        "packages/*/test?(s)/**",
        "**/*.d.ts",
        "**/virtual:*",
        "**/__x00__*",
        "**/\x00*",
        "cypress/**",
        "test?(s)/**",
        "test?(-*).?(c|m)[jt]s?(x)",
        "**/*{.,-}{test,spec}.?(c|m)[jt]s?(x)",
        "**/__tests__/**",
        "**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,tsup,build}.config.*",
        "**/.{eslint,mocha,prettier}rc.{?(c|m)js,yml}",
        "**/next.config.*",
        "**/tailwind.config.*",
        "**/postcss.config.*",
        "**/playwright.config.*",
        "**/*.stories.*",
        "**/.next/**",
        "**/out/**",
        "**/build/**",
        "**/public/**",
        "**/.vscode/**",
        "**/.cursor/**",
        "**/README.md",
        "**/aws/**",
        "**/supabase/**",
      ],
      include: ["src/**/*.{ts,tsx,js,jsx}"],
      all: true,
      thresholds: {
        lines: 60,
        functions: 60,
        branches: 60,
        statements: 60,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
