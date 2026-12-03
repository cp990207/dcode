import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    main: "src/main.ts",
    preload: "src/preload.ts",
  },
  outDir: "dist",
  format: ["cjs"],
  platform: "node",
  target: "node24",
  external: ["electron"],
  clean: true,
  sourcemap: false,
  splitting: false,
  outExtension: () => ({ js: ".cjs" }),
});
