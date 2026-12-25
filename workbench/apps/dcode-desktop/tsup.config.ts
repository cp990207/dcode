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
  // The desktop package consumes workspace TypeScript sources. Bundle them into
  // main.cjs so packaged apps never resolve @zcode/* source files at runtime.
  noExternal: [/^@zcode\//],
  clean: true,
  sourcemap: false,
  splitting: false,
  outExtension: () => ({ js: ".cjs" }),
});
