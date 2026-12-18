import { db } from './database';
import type { NutriLensDB } from './database';
import { dateSchema, diaryEntrySchema, mealSchema } from './diary-models';
import type { DiaryEntry, Meal } from './diary-models';
import { foodSchema } from './models';
import type { Food } from './models';
import { recipeRevisionSchema } from './recipe-models';
import type { RecipeRevision } from './recipe-models';
import { calculateRecipe, scaleRecipeAmounts } from '@/domain/recipes';
import { scaleNutrients } from '@/domain/nutrients';

export type DiaryChange = {
  before: DiaryEntry[];
  after: DiaryEntry[];
  label: string;
};
export type EntryDestination = {
  localDate: string;
  meal: Meal;
  grams: number;
  portionSnapshot?: DiaryEntry['portionSnapshot'];
};
export function createEntry(
  food: Food,
  destination: EntryDestination,
): DiaryEntry {
  const source = foodSchema.parse(food),
    now = new Date().toISOString();
  return diaryEntrySchema.parse({
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    schemaVersion: 1,
    ...destination,
    portionSnapshot: destination.portionSnapshot ?? null,
    originalTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    foodId: source.id,
    displayNameSnapshot: source.name,
    foodSnapshot: source,
    nutrientSnapshot: scaleNutrients(source.nutrients, destination.grams),
    sourceVersion: source.release,
    createdAt: now,
    updatedAt: now,
  });
}
export function createRecipeEntry(
  recipe: RecipeRevision,
  destination: EntryDestination,
): DiaryEntry {
  const source = recipeRevisionSchema.parse(recipe),
    math = calculateRecipe(source),
    now = new Date().toISOString();
  return diaryEntrySchema.parse({
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    schemaVersion: 2,
    ...destination,
    portionSnapshot: destination.portionSnapshot ?? null,
    originalTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    foodId: `recipe:${source.recipeId}`,
    foodSnapshot: null,
    recipeId: source.recipeId,
    recipeSnapshot: source,
    displayNameSnapshot: source.name,
    nutrientSnapshot: scaleRecipeAmounts(
      math.total,
      destination.grams,
      source.finalYieldGrams,
    ),
    knownSubtotalSnapshot: scaleRecipeAmounts(
      math.knownTotals,
      destination.grams,
      source.finalYieldGrams,
    ),
    coverageSnapshot: math.coverage,
    sourceVersion: source.id,
    createdAt: now,
    updatedAt: now,
  });
}
export function rescaleEntry(
  entry: DiaryEntry,
  destination: EntryDestination,
): DiaryEntry {
  const valid = diaryEntrySchema.parse(entry);
  const next =
    valid.schemaVersion === 1
      ? createEntry(valid.foodSnapshot, destination)
      : createRecipeEntry(valid.recipeSnapshot, destination);
  return diaryEntrySchema.parse({
    ...next,
    id: valid.id,
    createdAt: valid.createdAt,
    originalTimezone: valid.originalTimezone,
  });
}
async function reopenDays(dates: string[], database: NutriLensDB) {
  for (const date of new Set(dates)) {
    const count = await database.diaryEntries
      .where('localDate')
      .equals(date)
      .count();
    await database.dayStatuses.put({
      localDate: date,
      status: count ? 'partial' : 'unlogged',
      updatedAt: new Date().toISOString(),
    });
  }
}
async function mutate(
  change: DiaryChange,
  database: NutriLensDB,
): Promise<DiaryChange> {
  const before = change.before.map((entry) => diaryEntrySchema.parse(entry)),
    after = change.after.map((entry) => diaryEntrySchema.parse(entry));
  if (
    new Set(before.map((e) => e.id)).size !== before.length ||
    new Set(after.map((e) => e.id)).size !== after.length
  )
    throw new Error('Duplicate diary entry IDs.');
  await database.transaction(
    'rw',
    database.diaryEntries,
    database.dayStatuses,
    database.foodUsage,
    async () => {
      const expected = new Map(before.map((entry) => [entry.id, entry]));
      for (const id of new Set(
        [...before, ...after].map((entry) => entry.id),
      )) {
        const current = await database.diaryEntries.get(id),
          previous = expected.get(id);
        if (
          (previous && current?.revision !== previous.revision) ||
          (!previous && current)
        )
          throw new Error(
            'This entry changed in another tab. Reopen the day before trying again.',
          );
      }
      await database.diaryEntries.bulkDelete(before.map((entry) => entry.id));
      await database.diaryEntries.bulkAdd(after);
      for (const entry of after) {
        const usage = await database.foodUsage.get(entry.foodId);
        await database.foodUsage.put({
          foodId: entry.foodId,
          favorite: false,
          lastViewedAt: null,
          ...usage,
          lastLoggedAt: Date.now(),
          usualGrams: entry.grams,
        });
      }
      await reopenDays(
        [...before, ...after].map((entry) => entry.localDate),
        database,
      );
    },
  );
  return { ...change, before, after };
}
export const diaryRepository = {
  async swap(
    entry: DiaryEntry,
    food: Food,
    destination: Pick<EntryDestination, 'grams' | 'portionSnapshot'>,
    database: NutriLensDB = db,
  ) {
    const replacement = createEntry(food, {
      localDate: entry.localDate,
      meal: entry.meal,
      ...destination,
    });
    return mutate(
      {
        before: [entry],
        after: [
          {
            ...replacement,
            id: entry.id,
            createdAt: entry.createdAt,
            originalTimezone: entry.originalTimezone,
          },
        ],
        label: 'Food swapped',
      },
      database,
    );
  },
  async addRecipe(
    recipe: RecipeRevision,
    destination: EntryDestination,
    database: NutriLensDB = db,
  ) {
    return mutate(
      {
        before: [],
        after: [createRecipeEntry(recipe, destination)],
        label: 'Recipe portion added',
      },
      database,
    );
  },
  async add(
    food: Food,
    destination: EntryDestination,
    database: NutriLensDB = db,
  ) {
    return mutate(
      {
        before: [],
        after: [createEntry(food, destination)],
        label: 'Food added',
      },
      database,
    );
  },
  async edit(
    entry: DiaryEntry,
    destination: EntryDestination,
    database: NutriLensDB = db,
  ) {
    const next = rescaleEntry(entry, destination);
    return mutate(
      { before: [entry], after: [next], label: 'Entry updated' },
      database,
    );
  },
  async remove(entry: DiaryEntry, database: NutriLensDB = db) {
    return mutate(
      { before: [entry], after: [], label: 'Entry deleted' },
      database,
    );
  },
  async copy(
    source: DiaryEntry[],
    destination: { localDate: string; meal?: Meal },
    database: NutriLensDB = db,
  ) {
    dateSchema.parse(destination.localDate);
    if (destination.meal) mealSchema.parse(destination.meal);
    if (!source.length || source.length > 1000)
      throw new Error('Choose between 1 and 1,000 entries to copy.');
    // Copies deliberately retain the historical food/nutrient/portion snapshots.
    const now = new Date().toISOString();
    const after = source.map((entry) => ({
      ...diaryEntrySchema.parse(entry),
      originalTimezone:
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      localDate: destination.localDate,
      meal: destination.meal ?? entry.meal,
      id: crypto.randomUUID(),
      revision: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    }));
    return mutate(
      {
        before: [],
        after,
        label: `${after.length} ${after.length === 1 ? 'entry' : 'entries'} copied`,
      },
      database,
    );
  },
  async undo(change: DiaryChange, database: NutriLensDB = db) {
    const restored = change.before.map((entry) => ({
      ...entry,
      revision: crypto.randomUUID(),
      updatedAt: new Date().toISOString(),
    }));
    return mutate(
      { before: change.after, after: restored, label: 'Change undone' },
      database,
    );
  },
  async complete(date: string, complete: boolean, database: NutriLensDB = db) {
    dateSchema.parse(date);
    await database.transaction(
      'rw',
      database.diaryEntries,
      database.dayStatuses,
      async () => {
        const count = await database.diaryEntries
          .where('localDate')
          .equals(date)
          .count();
        if (complete && !count)
          throw new Error(
            'Record food before marking this day complete. An empty diary is not zero intake.',
          );
        await database.dayStatuses.put({
          localDate: date,
          status: count ? (complete ? 'complete' : 'partial') : 'unlogged',
          updatedAt: new Date().toISOString(),
        });
      },
    );
  },
};
