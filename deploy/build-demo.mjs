import { createRequire } from "node:module";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { INITIAL_BALE_CATALOG } from "../src/lib/catalog.ts";
const require = createRequire(import.meta.url);
const { buildSync } = createRequire(require.resolve("wrangler"))("esbuild");
const seed = require("../commerce/src/seed/preview-bales.json");
assert.deepEqual(
  seed,
  INITIAL_BALE_CATALOG.map((p) => ({
    sku: p.skuCode,
    slug: p.slug,
    title: p.title,
    weightKg: p.weightKg,
    minPcs: p.pieceCountMin,
    maxPcs: p.pieceCountMax,
    grade: p.grade,
    baseUsdCents: p.exFactoryUsd * 100,
    stock: p.stockCount,
  })),
);
const bundle = buildSync({
  entryPoints: ["src/preview/store.tsx"],
  minify: true,
  bundle: true,
  jsx: "automatic",
  write: false,
  outfile: "shop.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
const files = Object.fromEntries(
  bundle.outputFiles.map((f) => ["/" + f.path.split("/").pop(), f.text]),
);
files["/sample.mp4"] = readFileSync("deploy/sample.mp4").toString("base64");
mkdirSync(".wrangler/demo", { recursive: true });
writeFileSync(
  ".wrangler/demo/worker.mjs",
  "const files=" +
    JSON.stringify(files) +
    ";\n" +
    readFileSync("deploy/demo.mjs", "utf8"),
);
