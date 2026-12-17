import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

const root = 'public/catalog';
const registry = JSON.parse(
  readFileSync('src/data/nutrient-registry.json', 'utf8'),
);
const index = JSON.parse(readFileSync(path.join(root, 'index.json'), 'utf8'));
const digest = (value) => createHash('sha256').update(value).digest('hex');
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
assert(
  JSON.stringify(index) ===
    JSON.stringify(
      JSON.parse(readFileSync('src/data/catalog-index.json', 'utf8')),
    ),
  'Application-pinned catalog index differs from public packs',
);
const ids = new Set();
let total = 0;
for (const entry of index.packs) {
  const bytes = readFileSync(path.join(root, entry.path));
  assert(digest(bytes) === entry.sha256, 'Manifest hash mismatch');
  const manifest = JSON.parse(bytes);
  assert(
    manifest.schemaVersion === 1 && manifest.license === 'CC0-1.0',
    'Unsupported catalog',
  );
  assert(
    manifest.count === entry.count &&
      manifest.compressedBytes === entry.compressedBytes,
    'Catalog index metadata mismatch',
  );
  assert(
    JSON.stringify(Object.keys(manifest.nutrientSchema).sort()) ===
      JSON.stringify(Object.keys(registry).sort()),
    'Registry key mismatch',
  );
  for (const [key, value] of Object.entries(registry))
    assert(
      JSON.stringify(Object.entries(value).sort()) ===
        JSON.stringify(Object.entries(manifest.nutrientSchema[key]).sort()),
      'Registry units or identity mismatch',
    );
  let count = 0,
    compressedBytes = 0,
    rawBytes = 0;
  for (const chunk of manifest.chunks) {
    assert(/^[a-z0-9-]+\.json\.gz$/.test(chunk.path), 'Unsafe catalog path');
    const compressed = readFileSync(path.join(root, chunk.path));
    assert(
      compressed.length === chunk.bytes && digest(compressed) === chunk.sha256,
      'Compressed chunk mismatch',
    );
    const raw = gunzipSync(compressed, { maxOutputLength: 4 * 1024 * 1024 });
    assert(
      raw.length === chunk.rawBytes && digest(raw) === chunk.rawSha256,
      'Decoded chunk mismatch',
    );
    const foods = JSON.parse(raw);
    assert(foods.length === chunk.count, 'Chunk count mismatch');
    for (const food of foods) {
      assert(
        food.provider === 'usda' &&
          food.id === `usda:${food.sourceId}` &&
          !ids.has(food.id),
        'Invalid or duplicate food identity',
      );
      ids.add(food.id);
      assert(
        food.basis === 'per100g' &&
          !/\(\s*0\s*%\s*moisture\s*\)|dry matter basis/i.test(food.name),
        'Unsupported nutrition basis',
      );
      const source = manifest.sources.find(
        (source) => source.sha256 === food.provenance.archiveSha256,
      );
      assert(
        source &&
          source.release === food.release &&
          source.url === food.provenance.url,
        'Food provenance mismatch',
      );
      assert(
        Object.keys(food.nutrients).length === Object.keys(registry).length,
        'Incomplete nutrient vector',
      );
      for (const [key, spec] of Object.entries(registry)) {
        const value = food.nutrients[key];
        assert(
          value === null ||
            (typeof value === 'number' &&
              Number.isFinite(value) &&
              value >= 0 &&
              value <= spec.max),
          `Invalid nutrient ${food.id}/${key}`,
        );
      }
      for (const portion of food.portions)
        assert(
          portion.label && Number.isFinite(portion.grams) && portion.grams > 0,
          'Invalid gram-equivalent portion',
        );
    }
    count += foods.length;
    compressedBytes += compressed.length;
    rawBytes += raw.length;
  }
  assert(
    count === manifest.count &&
      compressedBytes === manifest.compressedBytes &&
      rawBytes === manifest.rawBytes,
    'Pack totals mismatch',
  );
  assert(
    compressedBytes <= 10 * 1024 * 1024,
    'Pack exceeds compressed size budget',
  );
  if (entry.id === 'usda-starter')
    assert(
      count >= 5000 && count <= 15000,
      'Starter outside defined coverage target',
    );
  total += count;
  console.log(
    `${entry.id}: ${count.toLocaleString()} records, ${compressedBytes.toLocaleString()} compressed bytes, hashes/basis/provenance verified.`,
  );
}
console.log(
  `${total.toLocaleString()} unique real USDA foods verified; no external calls.`,
);
