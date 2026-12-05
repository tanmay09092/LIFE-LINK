// Build a single HTML file for phones, direct file opening and GitHub Pages.
// Ordinary Vite builds keep the Flask API and lazy-loaded 3D code.
import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const root = process.cwd();
const result = await build({
  define: { "import.meta.env.VITE_TRAINING_EDITION": JSON.stringify("1") },
  plugins: [
    {
      name: "training-api",
      enforce: "pre",
      resolveId(id, importer) {
        if (importer?.startsWith(root) && /^\.\.?\/api(?:\.js)?$/.test(id))
          return resolve(root, "src/trainingApi.js");
      },
    },
  ],
  build: {
    write: false,
    copyPublicDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: Infinity,
    rollupOptions: {
      input: "src/main.jsx",
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
});
const out = result.output;
let js = out.find((x) => x.type === "chunk").code;
let css = String(out.find((x) => x.fileName.endsWith(".css")).source);
for (const [file, mime] of [
  ["/maps/world.svg", "image/svg+xml"],
  ["/maps/world.png", "image/png"],
  ["/images/rescue-flight.webp", "image/webp"],
]) {
  const data =
    "data:" +
    mime +
    ";base64," +
    (await readFile("public" + file)).toString("base64");
  js = js.replaceAll(file, data);
  css = css.replaceAll(file, data);
}
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LIFE-LINK | Offline training</title><style>' +
  css +
  '</style></head><body><div id="root"></div><script>' +
  js.replace(/<\/script/gi, "<\\/script") +
  "</script></body></html>";
await writeFile("docs/index.html", html);
console.log(
  "Created docs/index.html (" +
    Math.ceil(Buffer.byteLength(html) / 1024) +
    " KiB)",
);
