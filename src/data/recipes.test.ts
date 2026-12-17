import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import realFoods from '../../fixtures/usda/foods.json';
import { NutriLensDB } from './database';
import { buildCustomFood, foodsRepository } from './food-repository';
import { foodSchema } from './models';
import { recipeInputSchema, recipeRevisionSchema } from './recipe-models';
import type { RecipeInput } from './recipe-models';
import { saveRecipe, duplicateRecipe, deleteRecipe } from './recipe-repository';
import {
  saveMealTemplate,
  deleteMealTemplate,
  logMealTemplate,
} from './template-repository';
import { mealTemplateInputSchema } from './template-models';
import {
  diaryRepository,
  createEntry,
  createRecipeEntry,
  rescaleEntry,
} from './diary-repository';
import { diaryEntrySchema } from './diary-models';
import { calculateRecipe } from '@/domain/recipes';
import { summarizeEntries } from '@/domain/diary';
import { defaultPreferences } from '@/lib/preferences';

let database: NutriLensDB;
const label = () =>
  buildCustomFood({
    name: 'Synthetic recipe arithmetic label — tests only',
    brand: '',
    category: '',
    basis: 'per100g',
    basisGrams: 100,
    values: {
      '1003': { value: '20', unit: 'g' },
      '1093': { value: '0', unit: 'mg' },
    },
  });
function recipeInput(): RecipeInput {
  const food = label();
  return {
    name: 'Synthetic recipe — tests only',
    notes: 'Measured test fixture, never a production preset.',
    ingredients: [
      {
        id: crypto.randomUUID(),
        name: food.name,
        grams: 100,
        foodSnapshot: food,
      },
      {
        id: crypto.randomUUID(),
        name: food.name,
        grams: 100,
        foodSnapshot: food,
      },
    ],
    finalYieldGrams: 400,
    servingCount: 4,
  };
}
const dest = {
  localDate: '2026-03-08',
  meal: 'breakfast' as const,
  grams: 100,
};
beforeEach(() => {
  database = new NutriLensDB(`recipe-test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await database.delete();
});

describe('measured recipe math and source integrity', () => {
  it('calculates 40g protein in 400g yield as 10g per100g and per serving', () => {
    const math = calculateRecipe(recipeInput());
    expect(math.total['1003']).toBe(40);
    expect(math.per100g['1003']).toBe(10);
    expect(math.perServing?.['1003']).toBe(10);
    expect(math.servingGrams).toBe(100);
    expect(math.coverage['1003']).toBe(1);
  });
  it('preserves partial known subtotals, measured zero, and completely unknown nutrients', () => {
    const input = recipeInput();
    input.ingredients[1] = {
      id: crypto.randomUUID(),
      name: 'Unmatched test ingredient',
      grams: 100,
      foodSnapshot: null,
    };
    const math = calculateRecipe(input);
    expect(math.total['1003']).toBeNull();
    expect(math.knownTotals['1003']).toBe(20);
    expect(math.knownPer100g['1003']).toBe(5);
    expect(math.coverage['1003']).toBe(0.5);
    expect(math.total['1093']).toBeNull();
    expect(math.knownTotals['1093']).toBe(0);
    expect(math.per100g['1087']).toBeNull();
    expect(math.knownTotals['1087']).toBeNull();
    expect(math.coverage['1087']).toBe(0);
  });
  it('cross-checks real USDA source energy without a macro estimate', () => {
    const banana = foodSchema.parse(
        realFoods.find((food) => food.id === 'usda:173944'),
      ),
      chickpeas = foodSchema.parse(
        realFoods.find((food) => food.id === 'usda:173757'),
      );
    const input = {
      ...recipeInput(),
      ingredients: [
        {
          id: crypto.randomUUID(),
          name: banana.name,
          grams: 150,
          foodSnapshot: banana,
        },
        {
          id: crypto.randomUUID(),
          name: chickpeas.name,
          grams: 100,
          foodSnapshot: chickpeas,
        },
      ],
    };
    expect(calculateRecipe(input).total['1008']).toBe(297.5);
    expect(calculateRecipe(recipeInput()).total['1008']).toBeNull();
  });
  it('rejects missing/invalid yield, ingredients, gram weights and serving counts', () => {
    const input = recipeInput();
    for (const finalYieldGrams of [0, -1, NaN, Infinity, 100001])
      expect(() => calculateRecipe({ ...input, finalYieldGrams })).toThrow();
    for (const servingCount of [0, -1, NaN, Infinity, 1001])
      expect(() => calculateRecipe({ ...input, servingCount })).toThrow();
    expect(() => calculateRecipe({ ...input, ingredients: [] })).toThrow();
    expect(() =>
      calculateRecipe({
        ...input,
        ingredients: [{ ...input.ingredients[0]!, grams: 0 }],
      }),
    ).toThrow();
    expect(() => calculateRecipe({ ...input, finalYieldGrams: 1 })).toThrow(
      /concentration/,
    );
    expect(() => calculateRecipe({ ...input, servingCount: 0.00001 })).toThrow(
      /serving/,
    );
    expect(
      recipeInputSchema.safeParse({
        ...input,
        ingredients: [input.ingredients[0]!, input.ingredients[0]!],
      }).success,
    ).toBe(false);
    expect(
      recipeInputSchema.safeParse({
        ...input,
        ingredients: [{ ...input.ingredients[0]!, name: 'Mislabeled source' }],
      }).success,
    ).toBe(false);
  });
  it('supports unset servings and entirely unmatched recipes without inventing zero totals', () => {
    const input = {
      ...recipeInput(),
      servingCount: null,
      ingredients: [
        {
          id: crypto.randomUUID(),
          name: 'Unknown label — synthetic test',
          grams: 100,
          foodSnapshot: null,
        },
      ],
    };
    const math = calculateRecipe(input);
    expect(math.servingGrams).toBeNull();
    expect(math.perServing).toBeNull();
    expect(
      Object.values(math.knownTotals).every((value) => value === null),
    ).toBe(true);
    expect(recipeInputSchema.safeParse(input).success).toBe(true);
  });
});

describe('versioned recipe library and diary integration', () => {
  it('migrates v3 diary/preferences into v4 without modifying their bytes', async () => {
    const old = new Dexie(database.name);
    old.version(3).stores({
      preferences: 'id',
      foods:
        'id, packId, provider, &[provider+sourceId], dataset, category, brand',
      catalogs: 'id, version, installedAt',
      foodUsage: 'foodId, lastViewedAt',
      entrySnapshots: 'id, localDate, [localDate+meal]',
      diaryEntries: 'id, localDate, [localDate+meal], foodId, createdAt',
      dayStatuses: 'localDate, status',
      goalProfiles: 'id, effectiveFrom, &sequence',
    });
    const entry = createEntry(label(), dest),
      prefs = {
        id: 'user',
        value: defaultPreferences,
        updatedAt: new Date().toISOString(),
      };
    await old.table('diaryEntries').add(entry);
    await old.table('preferences').put(prefs);
    old.close();
    await database.open();
    expect(await database.diaryEntries.get(entry.id)).toEqual(entry);
    expect(await database.preferences.get('user')).toEqual(prefs);
    expect(await database.recipeRevisions.count()).toBe(0);
    expect(await database.mealTemplates.count()).toBe(0);
  });
  it('appends immutable recipe versions and duplicates into a separate recipe', async () => {
    const input = recipeInput(),
      first = await saveRecipe(input, null, database),
      second = await saveRecipe(
        { ...input, finalYieldGrams: 200 },
        first.header,
        database,
      );
    expect(second.revision.number).toBe(2);
    expect(await database.recipeRevisions.get(first.revision.id)).toEqual(
      first.revision,
    );
    expect(second.header.id).toBe(first.header.id);
    const copy = await duplicateRecipe(second.revision, database);
    expect(copy.header.id).not.toBe(first.header.id);
    expect(copy.revision.number).toBe(1);
    expect(copy.revision.name).toContain('(copy)');
    expect(calculateRecipe(copy.revision).per100g['1003']).toBe(20);
  });
  it('rejects stale recipe edits/deletes instead of overwriting a newer version', async () => {
    const input = recipeInput(),
      first = await saveRecipe(input, null, database),
      second = await saveRecipe(
        { ...input, name: 'Newer recipe name' },
        first.header,
        database,
      );
    await expect(saveRecipe(input, first.header, database)).rejects.toThrow(
      /another tab/,
    );
    await expect(deleteRecipe(first.header, database)).rejects.toThrow(
      /changed/,
    );
    expect(await database.recipes.get(first.header.id)).toEqual(second.header);
  });
  it('rolls back a revision if updating the library header fails', async () => {
    const input = recipeInput(),
      first = await saveRecipe(input, null, database);
    vi.spyOn(database.recipes, 'put').mockRejectedValue(
      new DOMException('Quota', 'QuotaExceededError'),
    );
    await expect(
      saveRecipe({ ...input, finalYieldGrams: 200 }, first.header, database),
    ).rejects.toThrow(/Quota/);
    expect(await database.recipeRevisions.count()).toBe(1);
    expect(await database.recipes.get(first.header.id)).toEqual(first.header);
  });
  it('logs grams and defined servings with independent recipe snapshots', async () => {
    const saved = await saveRecipe(recipeInput(), null, database);
    await diaryRepository.addRecipe(saved.revision, dest, database);
    await diaryRepository.addRecipe(
      saved.revision,
      {
        ...dest,
        grams: 50,
        portionSnapshot: {
          id: `recipe-serving:${saved.revision.id}`,
          label: '1 recipe serving',
          grams: 100,
          quantity: 0.5,
        },
      },
      database,
    );
    const entries = await database.diaryEntries.toArray();
    expect(summarizeEntries(entries).known['1003']).toBe(15);
    expect(entries.every((entry) => entry.schemaVersion === 2)).toBe(true);
    expect((await database.dayStatuses.get(dest.localDate))?.status).toBe(
      'partial',
    );
    database.close();
    await database.open();
    expect(await database.diaryEntries.toArray()).toEqual(entries);
  });
  it('preserves logged nutrition after ingredient, recipe and library deletion, and edits the old snapshot', async () => {
    const input = recipeInput(),
      saved = await saveRecipe(input, null, database),
      logged = (await diaryRepository.addRecipe(saved.revision, dest, database))
        .after[0]!;
    const food = input.ingredients[0]!.foodSnapshot!;
    await foodsRepository.saveCustom(food, database);
    await foodsRepository.saveCustom(
      { ...food, nutrients: { ...food.nutrients, '1003': 40 } },
      database,
    );
    await foodsRepository.removeCustom(food.id, database);
    const newer = await saveRecipe(
      { ...input, finalYieldGrams: 200 },
      saved.header,
      database,
    );
    await deleteRecipe(newer.header, database);
    expect(await database.recipeRevisions.count()).toBe(0);
    expect(await database.diaryEntries.get(logged.id)).toEqual(logged);
    const edited = (
      await diaryRepository.edit(logged, { ...dest, grams: 150 }, database)
    ).after[0]!;
    expect(edited.nutrientSnapshot['1003']).toBe(15);
    expect(edited.sourceVersion).toBe(saved.revision.id);
  });
  it('carries partial recipe totals/coverage into mixed meals and suppresses false complete amounts', async () => {
    const input = recipeInput();
    input.ingredients[1] = {
      id: crypto.randomUUID(),
      name: 'Unknown test ingredient',
      grams: 100,
      foodSnapshot: null,
    };
    const saved = await saveRecipe(input, null, database),
      entry = createRecipeEntry(saved.revision, dest);
    expect(entry.schemaVersion).toBe(2);
    if (entry.schemaVersion !== 2) throw new Error('Expected recipe');
    expect(entry.nutrientSnapshot['1003']).toBeNull();
    expect(entry.knownSubtotalSnapshot['1003']).toBe(5);
    expect(entry.coverageSnapshot['1003']).toBe(0.5);
    const summary = summarizeEntries([
      entry,
      createEntry(label(), { ...dest, grams: 50 }),
    ]);
    expect(summary.known['1003']).toBe(15);
    expect(summary.coverage['1003']).toBeCloseTo(2 / 3);
    expect(
      diaryEntrySchema.safeParse({
        ...entry,
        nutrientSnapshot: { ...entry.nutrientSnapshot, '1003': 0 },
      }).success,
    ).toBe(false);
    expect(
      diaryEntrySchema.safeParse({
        ...entry,
        knownSubtotalSnapshot: { ...entry.knownSubtotalSnapshot, '1003': 20 },
      }).success,
    ).toBe(false);
  });
  it('rejects fabricated serving equivalence and mismatched recipe identity', async () => {
    const saved = await saveRecipe(
      { ...recipeInput(), servingCount: null },
      null,
      database,
    );
    expect(() =>
      createRecipeEntry(saved.revision, {
        ...dest,
        portionSnapshot: {
          id: `recipe-serving:${saved.revision.id}`,
          label: '1 recipe serving',
          grams: 100,
          quantity: 1,
        },
      }),
    ).toThrow();
    const entry = createRecipeEntry(saved.revision, dest);
    expect(
      diaryEntrySchema.safeParse({
        ...entry,
        sourceVersion: crypto.randomUUID(),
      }).success,
    ).toBe(false);
    expect(
      recipeRevisionSchema.safeParse({
        ...saved.revision,
        calculationVersion: 99,
      }).success,
    ).toBe(false);
  });
  it('safely rejects invalid embedded recipe math without throwing from safeParse', async () => {
    const saved = await saveRecipe(recipeInput(), null, database);
    const entry = createRecipeEntry(saved.revision, dest);
    for (const grams of [0, -1, Infinity, 100_001])
      expect(diaryEntrySchema.safeParse({ ...entry, grams }).success).toBe(
        false,
      );
    for (const invalid of [
      { ...saved.revision, finalYieldGrams: 0 },
      { ...saved.revision, servingCount: -1 },
      { ...saved.revision, ingredients: [] },
    ]) {
      expect(
        diaryEntrySchema.safeParse({ ...entry, recipeSnapshot: invalid })
          .success,
      ).toBe(false);
    }
  });
  it('supports copy, edit, delete and revision-safe undo for recipe entries', async () => {
    const saved = await saveRecipe(recipeInput(), null, database),
      added = await diaryRepository.addRecipe(saved.revision, dest, database),
      entry = added.after[0]!;
    await diaryRepository.complete(dest.localDate, true, database);
    const edited = await diaryRepository.edit(
      entry,
      { ...dest, grams: 200 },
      database,
    );
    expect((await database.dayStatuses.get(dest.localDate))?.status).toBe(
      'partial',
    );
    await expect(diaryRepository.undo(added, database)).rejects.toThrow(
      /another tab/,
    );
    const restored = (await diaryRepository.undo(edited, database)).after[0]!;
    const copy = await diaryRepository.copy(
      [restored],
      { localDate: '2026-03-09', meal: 'dinner' },
      database,
    );
    expect(copy.after[0]!.nutrientSnapshot['1003']).toBe(10);
    await diaryRepository.undo(copy, database);
    const deleted = await diaryRepository.remove(restored, database);
    await diaryRepository.undo(deleted, database);
    expect(await database.diaryEntries.count()).toBe(1);
  });
});

describe('reusable meal template snapshots and atomic logs', () => {
  it('saves a food/recipe mix without diary writes, then logs to explicit date/meal with fresh IDs', async () => {
    const recipe = await saveRecipe(recipeInput(), null, database),
      entries = [
        createEntry(label(), dest),
        createRecipeEntry(recipe.revision, { ...dest, grams: 50 }),
      ];
    const template = await saveMealTemplate(
      { name: 'Synthetic mixed meal template', entries },
      null,
      database,
    );
    expect(await database.diaryEntries.count()).toBe(0);
    const change = await logMealTemplate(
      template,
      { localDate: '2026-03-09', meal: 'lunch' },
      database,
    );
    expect(change.after).toHaveLength(2);
    expect(
      change.after.every(
        (entry) => entry.localDate === '2026-03-09' && entry.meal === 'lunch',
      ),
    ).toBe(true);
    expect(
      change.after.every(
        (entry) => !entries.some((original) => original.id === entry.id),
      ),
    ).toBe(true);
    expect(summarizeEntries(change.after).known['1003']).toBe(25);
  });
  it('scales template snapshots and keeps prior logs unchanged through edits/deletion', async () => {
    const entry = createEntry(label(), dest),
      template = await saveMealTemplate(
        { name: 'Synthetic template', entries: [entry] },
        null,
        database,
      );
    const logged = await logMealTemplate(
      template,
      { localDate: dest.localDate },
      database,
    );
    const updated = await saveMealTemplate(
      {
        name: 'Changed template',
        entries: [rescaleEntry(entry, { ...dest, grams: 50 })],
      },
      template,
      database,
    );
    expect(await database.diaryEntries.get(logged.after[0]!.id)).toEqual(
      logged.after[0],
    );
    await deleteMealTemplate(updated, database);
    expect(await database.mealTemplates.count()).toBe(0);
    expect(
      summarizeEntries(await database.diaryEntries.toArray()).known['1003'],
    ).toBe(20);
  });
  it('logs retained recipe snapshots even when their source library item is gone', async () => {
    const recipe = await saveRecipe(recipeInput(), null, database),
      template = await saveMealTemplate(
        {
          name: 'Synthetic recipe template',
          entries: [createRecipeEntry(recipe.revision, dest)],
        },
        null,
        database,
      );
    await deleteRecipe(recipe.header, database);
    const change = await logMealTemplate(
      template,
      { localDate: '2026-03-09' },
      database,
    );
    expect(change.after[0]!.nutrientSnapshot['1003']).toBe(10);
  });
  it('rejects stale template edits/deletes and preserves existing template on quota failure', async () => {
    const entries = [createEntry(label(), dest)],
      first = await saveMealTemplate(
        { name: 'Original', entries },
        null,
        database,
      ),
      second = await saveMealTemplate(
        { name: 'Newer', entries },
        first,
        database,
      );
    await expect(
      saveMealTemplate({ name: 'Stale', entries }, first, database),
    ).rejects.toThrow(/another tab/);
    await expect(deleteMealTemplate(first, database)).rejects.toThrow(
      /changed/,
    );
    vi.spyOn(database.mealTemplates, 'put').mockRejectedValue(
      new DOMException('Quota', 'QuotaExceededError'),
    );
    await expect(
      saveMealTemplate({ name: 'Quota test', entries }, second, database),
    ).rejects.toThrow();
    expect(await database.mealTemplates.get(second.id)).toEqual(second);
  });
  it('rolls back every template log entry when usage writes fail', async () => {
    const template = await saveMealTemplate(
      {
        name: 'Atomic template',
        entries: [
          createEntry(label(), dest),
          createEntry(label(), { ...dest, grams: 50 }),
        ],
      },
      null,
      database,
    );
    vi.spyOn(database.foodUsage, 'put').mockRejectedValue(
      new DOMException('Quota', 'QuotaExceededError'),
    );
    await expect(
      logMealTemplate(template, { localDate: dest.localDate }, database),
    ).rejects.toThrow(/Quota/);
    expect(await database.diaryEntries.count()).toBe(0);
    expect(await database.dayStatuses.count()).toBe(0);
  });
  it('rejects empty templates and duplicate item IDs instead of creating nonfunctional templates', () => {
    const entry = createEntry(label(), dest);
    expect(
      mealTemplateInputSchema.safeParse({ name: 'Empty', entries: [] }).success,
    ).toBe(false);
    expect(
      mealTemplateInputSchema.safeParse({
        name: 'Duplicate',
        entries: [entry, entry],
      }).success,
    ).toBe(false);
  });
});
