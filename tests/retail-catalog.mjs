import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import products from "../src/data/products.json" with { type: "json" };
import edits from "../src/data/collections.json" with { type: "json" };

test("archive pieces have unique routes, matching measurements and valid references", () => {
  const images = new Set();
  for (const key of ["slug", "skuCode", "id"])
    assert.equal(
      new Set(products.map((p) => p[key])).size,
      products.length,
      key,
    );
  for (const p of products) {
    assert.equal(p.stockCount, 1, p.id);
    assert.deepEqual(
      Object.keys(p.measurementsIn).sort(),
      Object.keys(p.measurementsCm).sort(),
    );
    for (const id of p.stylingPairings)
      assert.ok(
        products.some(
          (other) => other.id === id && other.active && id !== p.id,
        ),
        id,
      );
    for (const slug of p.collectionSlugs)
      assert.ok(
        edits.collections.some((c) => c.slug === slug),
        slug,
      );
    images.add(p.heroImage);
    for (const src of p.galleryImages) images.add(src);
  }
  for (const slide of edits.heroSlides) images.add(slide.image);
  for (const c of edits.collections) {
    images.add(c.coverImage);
    assert.ok(
      products.some((p) => p.collectionSlugs.includes(c.slug)),
      c.slug,
    );
  }
  for (const src of images) assert.ok(existsSync("public" + src), src);
});
