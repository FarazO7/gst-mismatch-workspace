// Opt-in live evaluation: calls the real model. Not part of `npm test`.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("./", import.meta.url));

export default defineConfig({
  resolve: { alias: { "@/": root, "server-only": `${root}tests/server-only-stub.ts` } },
  test: { include: ["evals/**/*.eval.ts"], environment: "node", testTimeout: 70_000, fileParallelism: false, silent: false },
});
