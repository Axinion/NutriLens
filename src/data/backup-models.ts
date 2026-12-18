import { z } from 'zod';
import { preferencesSchema } from '@/lib/preferences';
import { foodSchema, manifestSchema } from './models';
import { amountSchema, dateSchema, mealSchema } from './entry-values';
import { diaryEntrySchema, goalProfileSchema } from './diary-models';
import { recipeHeaderSchema, recipeRevisionSchema } from './recipe-models';
import { mealTemplateSchema } from './template-models';
import {
  coachSettingsSchema,
  foodReviewSchema,
  feedbackSchema,
} from './coach-models';

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const text = z.string().min(1).max(1000);
export const recordsSchema = z
  .object({
    preferences: z
      .array(
        z
          .object({
            id: z.literal('user'),
            value: preferencesSchema
              .extend({ targets: preferencesSchema.shape.targets.strict() })
              .strict(),
            updatedAt: z.iso.datetime(),
          })
          .strict(),
      )
      .max(1),
    customFoods: z.array(
      foodSchema.safeExtend({
        provider: z.literal('custom'),
        dataset: z.literal('custom'),
        packId: z.null(),
      }),
    ),
    foodUsage: z.array(
      z
        .object({
          foodId: text,
          favorite: z.boolean(),
          lastViewedAt: z.number().finite().nonnegative().nullable(),
          usualGrams: z.number().finite().positive().max(100000).nullable(),
          lastLoggedAt: z.number().finite().nonnegative().optional(),
        })
        .strict(),
    ),
    entrySnapshots: z.array(
      z
        .object({
          id: text,
          localDate: dateSchema,
          meal: mealSchema,
          foodId: text,
          displayNameSnapshot: text,
          grams: z.number().finite().positive().max(100000),
          nutrientSnapshot: amountSchema,
          sourceVersion: text,
        })
        .strict(),
    ),
    diaryEntries: z.array(diaryEntrySchema),
    dayStatuses: z.array(
      z
        .object({
          localDate: dateSchema,
          status: z.enum(['unlogged', 'partial', 'complete']),
          updatedAt: z.iso.datetime(),
        })
        .strict(),
    ),
    goalProfiles: z.array(goalProfileSchema),
    recipes: z.array(recipeHeaderSchema),
    recipeRevisions: z.array(recipeRevisionSchema),
    mealTemplates: z.array(mealTemplateSchema),
    coachSettings: z.array(coachSettingsSchema).max(1),
    foodReviews: z.array(foodReviewSchema),
    recommendationFeedback: z.array(feedbackSchema),
  })
  .strict();
export type BackupRecords = z.infer<typeof recordsSchema>;
export const recordNames = Object.keys(
  recordsSchema.shape,
) as (keyof BackupRecords)[];
export function recordKey(name: keyof BackupRecords, row: unknown): string {
  const field =
    name === 'foodUsage' || name === 'foodReviews'
      ? 'foodId'
      : name === 'dayStatuses'
        ? 'localDate'
        : 'id';
  return String((row as Record<string, unknown>)[field]);
}
const catalogSchema = z
  .object({
    id: text,
    version: text,
    installedAt: z.iso.datetime(),
    count: z.number().int().positive(),
    manifest: manifestSchema,
  })
  .strict()
  .refine(
    (c) =>
      c.id === c.manifest.id &&
      c.version === c.manifest.version &&
      c.count === c.manifest.count,
    'Catalog identity mismatch.',
  );
export const payloadSchema = z
  .object({
    format: z.literal('nutrilens-backup'),
    formatVersion: z.literal(1),
    dataSchemaVersion: z.literal(6),
    appVersion: z.enum(['0.7.0', '0.8.0', '0.9.0']),
    exportedAt: z.iso.datetime(),
    catalogReferences: z.array(catalogSchema).max(10),
    records: recordsSchema,
  })
  .strict();
export type BackupPayload = z.infer<typeof payloadSchema>;
export const backupSchema = payloadSchema.extend({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Backup = z.infer<typeof backupSchema>;

// Bounded walk before schemas, recursion, or hashing. JSON primitives only.
export function boundJson(value: unknown) {
  let nodes = 0;
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  while (stack.length) {
    const item = stack.pop()!;
    if (++nodes > 500000 || item.depth > 40)
      throw new Error(
        'Backup nesting or record complexity exceeds the safety limit.',
      );
    if (item.value && typeof item.value === 'object') {
      if (
        !Array.isArray(item.value) &&
        Object.prototype.toString.call(item.value) !== '[object Object]'
      )
        throw new Error('Recovery data contains a non-JSON object.');
      for (const [key, child] of Object.entries(item.value)) {
        if (['__proto__', 'constructor', 'prototype'].includes(key))
          throw new Error('Unsupported object key in backup.');
        stack.push({ value: child, depth: item.depth + 1 });
      }
    } else if (
      !['string', 'number', 'boolean'].includes(typeof item.value) &&
      item.value !== null
    )
      throw new Error('Recovery data contains a non-JSON value.');
    else if (typeof item.value === 'number' && !Number.isFinite(item.value))
      throw new Error('Non-finite number in backup.');
  }
}
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
export async function sha256(value: unknown) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonicalJson(value)),
  );
  return [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
export function validateRecords(raw: unknown): BackupRecords {
  const records = recordsSchema.parse(raw);
  if (recordNames.reduce((n, name) => n + records[name].length, 0) > 50000)
    throw new Error('Backup exceeds 50,000 records.');
  for (const name of recordNames) {
    const keys = records[name].map((row) => recordKey(name, row));
    if (new Set<string | number>(keys).size !== keys.length)
      throw new Error(`Duplicate identity in ${name}.`);
  }
  for (const keys of [
    records.goalProfiles.map((p) => p.sequence),
    records.recipeRevisions.map((r) => `${r.recipeId}:${r.number}`),
  ])
    if (new Set<string | number>(keys).size !== keys.length)
      throw new Error('Duplicate historical sequence.');
  const headers = new Map(records.recipes.map((h) => [h.id, h]));
  const revisions = new Map(records.recipeRevisions.map((r) => [r.id, r]));
  for (const h of records.recipes) {
    const r = revisions.get(h.currentRevisionId);
    if (!r || r.recipeId !== h.id || r.name !== h.name)
      throw new Error('Recipe is missing its current revision.');
  }
  for (const r of records.recipeRevisions)
    if (!headers.has(r.recipeId)) throw new Error('Orphan recipe revision.');
  const days = new Set(records.diaryEntries.map((e) => e.localDate));
  for (const d of records.dayStatuses)
    if (d.status === 'complete' && !days.has(d.localDate))
      throw new Error('An empty diary day cannot be complete.');
  if (
    !records.goalProfiles.length &&
    records.preferences.some((p) =>
      Object.values(p.value.targets).some((t) => t !== null),
    )
  )
    throw new Error(
      'Target preferences are missing their historical goal profile.',
    );
  return records;
}
export function encodeJson(value: unknown) {
  boundJson(value);
  const text = JSON.stringify(value, null, 2);
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES)
    throw new Error(
      'Backup exceeds the 25 MiB file limit. Export diary CSV ranges or use a smaller repaired backup.',
    );
  return text;
}
export async function parseBackup(text: string): Promise<Backup> {
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES)
    throw new Error('File exceeds 25 MiB.');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Choose a valid NutriLens JSON backup.');
  }
  boundJson(raw);
  const parsed = backupSchema.parse(raw);
  const { sha256: checksum, ...payload } = raw as Backup;
  if ((await sha256(payload)) !== checksum)
    throw new Error(
      'Backup checksum does not match. The file may be damaged or edited.',
    );
  validateRecords(parsed.records);
  const ids = parsed.catalogReferences.map((c) => c.id);
  if (new Set(ids).size !== ids.length)
    throw new Error('Duplicate catalog reference.');
  return parsed;
}
