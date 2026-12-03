import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const pkg = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version?: string };

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version ?? "0.0.0"),
  },
  server: {
    port: 5174,
    proxy: {
      "/ws": { target: "ws://localhost:3030", ws: true },
      "/api": { target: "http://localhost:3030" },
    },
  },
});
