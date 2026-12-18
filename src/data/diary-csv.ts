import { db, type NutriLensDB } from './database';
import { diaryEntrySchema } from './diary-models';
import { dateSchema } from './entry-values';
import { nutrientIds, registry } from './models';

// RFC 4180 quoting plus a literal apostrophe on formula-like text. Detect
// whitespace/control/format and full-width prefixes too. JSON is lossless.
export function csvCell(value: string | number | null): string {
  let text = value === null ? '' : String(value);
  if (
    typeof value === 'string' &&
    (/^[\t\r\n]/.test(text) ||
      /^[=+\-@]/.test(
        text.normalize('NFKC').replace(/^[\s\p{Cc}\p{Cf}]+/u, ''),
      ))
  )
    text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export async function exportDiaryCsv(
  from?: string,
  to?: string,
  database: NutriLensDB = db,
) {
  if (
    (from && !dateSchema.safeParse(from).success) ||
    (to && !dateSchema.safeParse(to).success) ||
    (from && to && from > to)
  )
    throw new Error('Choose a valid, ordered date range.');
  const entries = (await database.diaryEntries.toArray())
    .map((e) => diaryEntrySchema.parse(e))
    .filter((e) => (!from || e.localDate >= from) && (!to || e.localDate <= to))
    .sort(
      (a, b) =>
        a.localDate.localeCompare(b.localDate) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
  const headers = [
    'entry_id',
    'local_date',
    'meal',
    'name',
    'food_id',
    'source_version',
    'schema_version',
    'original_timezone',
    'grams',
    'portion_label',
    'portion_quantity',
    'recipe_id',
    'recipe_revision',
    'created_at',
    'updated_at',
    ...nutrientIds.flatMap((id) => [
      `${id}_${registry[id].unit}_complete`,
      `${id}_${registry[id].unit}_known_subtotal`,
      `${id}_coverage`,
    ]),
  ];
  const rows = entries.map((e) => [
    e.id,
    e.localDate,
    e.meal,
    e.displayNameSnapshot,
    e.foodId,
    e.sourceVersion,
    e.schemaVersion,
    e.originalTimezone,
    e.grams,
    e.portionSnapshot?.label ?? '',
    e.portionSnapshot?.quantity ?? null,
    e.schemaVersion === 2 ? e.recipeId : '',
    e.schemaVersion === 2 ? e.recipeSnapshot.id : '',
    e.createdAt,
    e.updatedAt,
    ...nutrientIds.flatMap((id) => [
      e.nutrientSnapshot[id],
      e.schemaVersion === 2
        ? e.knownSubtotalSnapshot[id]
        : e.nutrientSnapshot[id],
      e.schemaVersion === 2
        ? e.coverageSnapshot[id]
        : e.nutrientSnapshot[id] === null
          ? 0
          : 1,
    ]),
  ]);
  return (
    [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') +
    '\r\n'
  );
}
