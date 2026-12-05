import { defineConfig } from "vite";
import { readFile } from "node:fs/promises";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

const proxy = { "/api": "http://127.0.0.1:5050" };
export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    {
      name: "include-downloadable-demo",
      apply: "build",
      async generateBundle(options) {
        if (options.format === "iife") return;
        this.emitFile({
          type: "asset",
          fileName: "docs/index.html",
          source: await readFile(new URL("./docs/index.html", import.meta.url)),
        });
      },
    },
  ],
  server: { host: "0.0.0.0", port: 3000, proxy, allowedHosts: true },
  preview: { host: "0.0.0.0", port: 3000, proxy, allowedHosts: true },
});
