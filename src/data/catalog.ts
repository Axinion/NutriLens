import { z } from 'zod';
import trustedIndex from './catalog-index.json';
import { db } from './database';
import type { NutriLensDB } from './database';
import { foodSchema, manifestSchema } from './models';
import type { CatalogManifest, Food } from './models';

export const availablePacks = trustedIndex.packs;
export type ImportProgress = {
  stage: 'validating' | 'reading' | 'saving' | 'complete';
  processed: number;
  total: number;
};
export const sha256 = async (bytes: Uint8Array) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
    ),
  )
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');

export async function boundedBytes(
  stream: ReadableStream<Uint8Array> | null,
  limit: number,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!stream) throw new Error('Empty catalog file.');
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.length;
      if (length > limit) {
        await reader.cancel();
        throw new Error('Catalog file exceeds its size limit.');
      }
      parts.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

export async function loadManifest(
  id: string,
  files?: Map<string, File>,
): Promise<CatalogManifest> {
  const entry = availablePacks.find((pack) => pack.id === id);
  if (!entry) throw new Error('This catalog is not a bundled USDA pack.');
  const bytes = files
    ? await boundedBytes(
        files.get(entry.path)?.stream() as ReadableStream<Uint8Array> | null,
        100_000,
      )
    : await localFile(entry.path, 100_000);
  if ((await sha256(bytes)) !== entry.sha256)
    throw new Error(
      'Catalog manifest checksum failed. Use the matching bundled manifest.',
    );
  return manifestSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
}

async function localFile(path: string, limit: number) {
  const response = await fetch(`/catalog/${path}`, { credentials: 'omit' });
  if (!response.ok)
    throw new Error(
      'Catalog files could not be read. Keep the local server running and retry.',
    );
  return boundedBytes(response.body, limit);
}

export async function readPack(
  manifest: CatalogManifest,
  onProgress: (progress: ImportProgress) => void,
  files?: Map<string, File>,
): Promise<Food[]> {
  const valid = manifestSchema.parse(manifest);
  const foods: Food[] = [],
    ids = new Set<string>();
  const sourceHashes = new Set(valid.sources.map((source) => source.sha256));
  for (const chunk of valid.chunks) {
    onProgress({
      stage: 'reading',
      processed: foods.length,
      total: valid.count,
    });
    let raw: Uint8Array<ArrayBuffer> = new Uint8Array();
    let compressed: Uint8Array<ArrayBuffer> | null = null;
    if (files) {
      compressed = await boundedBytes(
        files.get(chunk.path)?.stream() as ReadableStream<Uint8Array> | null,
        chunk.bytes,
      );
    } else {
      const response = await fetch(`/catalog/${chunk.path}`, {
        credentials: 'omit',
      });
      if (!response.ok)
        throw new Error(
          'Catalog files could not be read. Keep the local server running and retry.',
        );
      if (
        response.headers.get('Content-Encoding')?.toLowerCase().includes('gzip')
      ) {
        // Fetch transparently decodes HTTP gzip. Verify the pinned raw bytes instead.
        const length = response.headers.get('Content-Length');
        if (length && Number(length) !== chunk.bytes)
          throw new Error('Catalog transport size mismatch.');
        raw = await boundedBytes(response.body, chunk.rawBytes);
      } else compressed = await boundedBytes(response.body, chunk.bytes);
    }
    if (compressed) {
      if (
        compressed.length !== chunk.bytes ||
        (await sha256(compressed)) !== chunk.sha256
      )
        throw new Error(
          'Catalog chunk checksum or size failed. Nothing was installed.',
        );
      if (typeof DecompressionStream === 'undefined')
        throw new Error(
          'This browser needs gzip DecompressionStream support. Use a current desktop browser.',
        );
      raw = await boundedBytes(
        new Blob([compressed])
          .stream()
          .pipeThrough(new DecompressionStream('gzip')),
        chunk.rawBytes,
      );
    }

    if (
      raw.length !== chunk.rawBytes ||
      (await sha256(raw)) !== chunk.rawSha256
    )
      throw new Error('Expanded catalog checksum or size failed.');
    const parsed = z
      .array(foodSchema)
      .max(1000)
      .parse(JSON.parse(new TextDecoder().decode(raw)));
    if (parsed.length !== chunk.count)
      throw new Error('Catalog record count mismatch.');
    for (const food of parsed) {
      if (
        food.provider !== 'usda' ||
        !sourceHashes.has(food.provenance.archiveSha256 ?? '') ||
        ids.has(food.id)
      )
        throw new Error('Invalid provenance or duplicate catalog food ID.');
      const source = valid.sources.find(
        (source) => source.sha256 === food.provenance.archiveSha256,
      );
      if (
        !source ||
        source.release !== food.release ||
        source.url !== food.provenance.url
      )
        throw new Error('Food source does not match its manifest.');
      ids.add(food.id);
      foods.push(food);
    }
  }
  if (foods.length !== valid.count)
    throw new Error('Catalog total count mismatch.');
  return foods;
}

export async function installValidated(
  manifest: CatalogManifest,
  foods: Food[],
  database: NutriLensDB = db,
) {
  const valid = manifestSchema.parse(manifest);
  if (
    foods.length !== valid.count ||
    new Set(foods.map((food) => food.id)).size !== foods.length
  )
    throw new Error('Invalid catalog counts or duplicate IDs.');
  const validated = foods.map((food) => foodSchema.parse(food));
  if (
    validated.some(
      (food) =>
        food.provider !== 'usda' ||
        !valid.sources.some(
          (source) =>
            source.sha256 === food.provenance.archiveSha256 &&
            source.url === food.provenance.url &&
            source.release === food.release,
        ),
    )
  )
    throw new Error('Catalog contains invalid source provenance.');
  await database.transaction(
    'rw',
    database.foods,
    database.catalogs,
    async () => {
      for (const food of validated) {
        const previous = await database.foods.get(food.id);
        if (previous && previous.packId !== valid.id)
          throw new Error('Catalog conflicts with an existing food.');
      }
      await database.foods.where('packId').equals(valid.id).delete();
      await database.foods.bulkPut(
        validated.map((food) => ({ ...food, packId: valid.id })),
      );
      await database.catalogs.put({
        id: valid.id,
        version: valid.version,
        count: validated.length,
        installedAt: new Date().toISOString(),
        manifest: valid,
      });
    },
  );
}

export async function installPack(
  id: string,
  onProgress: (progress: ImportProgress) => void,
  files?: Map<string, File>,
) {
  const started = performance.now();
  onProgress({ stage: 'validating', processed: 0, total: 0 });
  const manifest = await loadManifest(id, files);
  const foods = await readPack(manifest, onProgress, files);
  onProgress({ stage: 'saving', processed: foods.length, total: foods.length });
  await installValidated(manifest, foods);
  try {
    performance.measure(`nutrilens:catalog-import:${id}`, {
      start: started,
      end: performance.now(),
    });
  } catch {
    /* Optional local diagnostics never change import success. */
  }
  onProgress({
    stage: 'complete',
    processed: foods.length,
    total: foods.length,
  });
}

export async function removePack(id: string, database: NutriLensDB = db) {
  await database.transaction(
    'rw',
    database.foods,
    database.catalogs,
    async () => {
      await database.foods.where('packId').equals(id).delete();
      await database.catalogs.delete(id);
    },
  );
}
