import { z } from 'zod';
import registry from './nutrient-registry.json';

export { registry };
export type NutrientId = keyof typeof registry;
export const nutrientIds = Object.keys(registry) as NutrientId[];
const nutrientFields = Object.fromEntries(
  nutrientIds.map((id) => [
    id,
    z.number().finite().nonnegative().max(registry[id].max).nullable(),
  ]),
) as { [K in NutrientId]: z.ZodNullable<z.ZodNumber> };
export const nutrientsSchema = z.object(nutrientFields).strict();
export type Nutrients = z.infer<typeof nutrientsSchema>;
export const unknownNutrients = (): Nutrients =>
  Object.fromEntries(nutrientIds.map((id) => [id, null])) as Nutrients;
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const boundedText = z.string().trim().min(1).max(1000);
export const portionSchema = z
  .object({
    id: boundedText,
    label: z.string().min(1).max(500),
    grams: z.number().finite().positive().max(100_000).nullable(),
    source: boundedText,
  })
  .strict();
export const foodSchema = z
  .object({
    id: z.string().max(100),
    provider: z.enum(['usda', 'custom']),
    sourceId: z.string().min(1).max(100),
    dataset: z.enum(['foundation', 'sr-legacy', 'fndds', 'custom']),
    release: z.string().min(1).max(100),
    name: z.string().trim().min(1).max(500),
    aliases: z.array(z.string().max(500)).max(30),
    brand: z.string().max(200).nullable(),
    category: z.string().min(1).max(200),
    preparation: z.array(z.string().max(100)).max(30),
    basis: z.literal('per100g'),
    nutrients: nutrientsSchema,
    portions: z.array(portionSchema).max(100),
    provenance: z
      .object({
        publisher: boundedText,
        url: z.string().max(2000),
        archiveSha256: hash.nullable(),
        retrievedAt: z.iso.datetime({ offset: true }),
        sourceNutrientIds: z.record(z.string(), z.string().max(100)),
        notes: z.array(z.string().max(1000)).max(100),
        publicationDate: z.string().max(100),
      })
      .strict(),
    evidence: z
      .object({ diet: z.literal('unknown'), allergens: z.literal('unknown') })
      .strict(),
    originalLabel: z
      .object({
        basis: z.enum(['per100g', 'perServing', 'per100ml']),
        basisGrams: z.number().finite().positive().max(100_000),
        nutrients: z
          .object(
            Object.fromEntries(
              nutrientIds.map((id) => [
                id,
                z.number().finite().nonnegative().max(100_000_000).nullable(),
              ]),
            ) as { [K in NutrientId]: z.ZodNullable<z.ZodNumber> },
          )
          .strict(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((food, context) => {
    if (
      food.provider === 'usda' &&
      (!/^\d+$/.test(food.sourceId) ||
        food.id !== `usda:${food.sourceId}` ||
        food.dataset === 'custom' ||
        !food.provenance.archiveSha256)
    )
      context.addIssue({
        code: 'custom',
        message: 'Invalid USDA identity or provenance',
      });
    if (
      food.provider === 'custom' &&
      (food.id !== `custom:${food.sourceId}` ||
        food.dataset !== 'custom' ||
        !z.uuid().safeParse(food.sourceId).success ||
        !food.originalLabel)
    )
      context.addIssue({
        code: 'custom',
        message: 'Custom food needs its original label basis',
      });
    if (
      new Set(food.portions.map((portion) => portion.id)).size !==
      food.portions.length
    )
      context.addIssue({ code: 'custom', message: 'Duplicate portion IDs' });
  });
export type Food = z.infer<typeof foodSchema>;
export type StoredFood = Food & { packId: string | null };
export type FoodUsage = {
  foodId: string;
  favorite: boolean;
  lastViewedAt: number | null;
  usualGrams: number | null;
  lastLoggedAt?: number;
};
export type EntrySnapshot = {
  id: string;
  localDate: string;
  meal: string;
  foodId: string;
  displayNameSnapshot: string;
  grams: number;
  nutrientSnapshot: Nutrients;
  sourceVersion: string;
};

export const sourceSchema = z
  .object({
    id: boundedText,
    release: boundedText,
    url: z.url().refine((url) => new URL(url).hostname === 'fdc.nal.usda.gov'),
    archive: z.string().max(200),
    bytes: z
      .number()
      .int()
      .positive()
      .max(300 * 1024 * 1024),
    sha256: hash,
    retrievedAt: z.iso.datetime({ offset: true }),
    publisher: boundedText,
    license: z.literal('CC0-1.0'),
    downloadPage: z.url(),
  })
  .strict();
export const chunkSchema = z
  .object({
    path: z.string().regex(/^[a-z0-9-]+\.json\.gz$/),
    bytes: z
      .number()
      .int()
      .positive()
      .max(10 * 1024 * 1024),
    rawBytes: z
      .number()
      .int()
      .positive()
      .max(4 * 1024 * 1024),
    sha256: hash,
    rawSha256: hash,
    count: z.number().int().positive().max(1000),
  })
  .strict();
export const manifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.enum(['usda-starter', 'usda-fndds']),
    title: z.string().min(1).max(200),
    version: z.string().regex(/^[a-f0-9]{16}$/),
    license: z.literal('CC0-1.0'),
    publisher: boundedText,
    basis: z.literal('per100g'),
    count: z.number().int().positive().max(20_000),
    compressedBytes: z
      .number()
      .int()
      .positive()
      .max(10 * 1024 * 1024),
    rawBytes: z
      .number()
      .int()
      .positive()
      .max(50 * 1024 * 1024),
    nutrientSchema: z.unknown(),
    sources: z.array(sourceSchema).min(1).max(5),
    chunks: z.array(chunkSchema).min(1).max(40),
  })
  .strict()
  .superRefine((manifest, context) => {
    for (const [key, chunkKey] of [
      ['count', 'count'],
      ['compressedBytes', 'bytes'],
      ['rawBytes', 'rawBytes'],
    ] as const)
      if (
        manifest[key] !==
        manifest.chunks.reduce((sum, chunk) => sum + chunk[chunkKey], 0)
      )
        context.addIssue({
          code: 'custom',
          message: `Manifest ${key} does not match chunks`,
        });
    if (
      new Set(manifest.chunks.map((chunk) => chunk.path)).size !==
      manifest.chunks.length
    )
      context.addIssue({ code: 'custom', message: 'Duplicate chunk paths' });
    const actual = manifest.nutrientSchema;
    if (
      !actual ||
      typeof actual !== 'object' ||
      Array.isArray(actual) ||
      Object.keys(actual).length !== nutrientIds.length ||
      nutrientIds.some((id) => {
        const entry = (actual as Record<string, unknown>)[id];
        return (
          !entry ||
          typeof entry !== 'object' ||
          JSON.stringify(Object.entries(entry).sort()) !==
            JSON.stringify(Object.entries(registry[id]).sort())
        );
      })
    )
      context.addIssue({
        code: 'custom',
        message: 'Unsupported nutrient registry',
      });
  });
export type CatalogManifest = z.infer<typeof manifestSchema>;
export type InstalledCatalog = {
  id: string;
  version: string;
  installedAt: string;
  count: number;
  manifest: CatalogManifest;
};
