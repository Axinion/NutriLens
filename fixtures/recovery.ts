// Isolated test records built from actual USDA sources. Never bundled by src/public.
import foods from './usda/foods.json' with { type: 'json' };
import { coachEntry, coachProfile } from './coach';
import { defaultPreferences } from '../src/lib/preferences';
import type { Food, Nutrients, NutrientId } from '../src/data/models';
import type { BackupRecords } from '../src/data/backup-models';
export function recoveryFixture(): BackupRecords {
  const food = foods.find((f) => f.id === 'usda:173944') as Food;
  const entry = coachEntry(food);
  const now = entry.createdAt,
    recipeId = crypto.randomUUID(),
    revisionId = crypto.randomUUID();
  const recipe = {
    id: revisionId,
    recipeId,
    number: 1,
    calculationVersion: 1 as const,
    name: 'Banana preparation',
    notes: 'Measured test yield using a verified USDA banana snapshot.',
    ingredients: [
      {
        id: crypto.randomUUID(),
        name: food.name,
        grams: 100,
        foodSnapshot: food,
      },
    ],
    finalYieldGrams: 200,
    servingCount: 2,
    createdAt: now,
  };
  const amounts = Object.fromEntries(
    Object.entries(food.nutrients).map(([id, value]) => [
      id,
      value === null ? null : value * 0.25,
    ]),
  ) as Nutrients;
  const recipeEntry = {
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    schemaVersion: 2 as const,
    localDate: entry.localDate,
    meal: 'dinner' as const,
    originalTimezone: entry.originalTimezone,
    foodId: `recipe:${recipeId}`,
    foodSnapshot: null,
    recipeId,
    recipeSnapshot: recipe,
    displayNameSnapshot: recipe.name,
    grams: 50,
    portionSnapshot: null,
    nutrientSnapshot: amounts,
    knownSubtotalSnapshot: amounts,
    coverageSnapshot: Object.fromEntries(
      Object.entries(food.nutrients).map(([id, value]) => [
        id,
        value === null ? 0 : 1,
      ]),
    ) as Record<NutrientId, number>,
    sourceVersion: recipe.id,
    createdAt: now,
    updatedAt: now,
  };
  return {
    preferences: [
      {
        id: 'user',
        value: {
          ...defaultPreferences,
          onboarded: true,
          theme: 'light',
          targetsEnabled: true,
        },
        updatedAt: now,
      },
    ],
    customFoods: [],
    foodUsage: [
      { foodId: food.id, favorite: true, lastViewedAt: null, usualGrams: 100 },
    ],
    entrySnapshots: [],
    diaryEntries: [entry, recipeEntry],
    dayStatuses: [
      { localDate: entry.localDate, status: 'complete', updatedAt: now },
    ],
    goalProfiles: [coachProfile()],
    recipes: [
      {
        id: recipeId,
        revision: crypto.randomUUID(),
        name: recipe.name,
        currentRevisionId: recipe.id,
        createdAt: now,
        updatedAt: now,
      },
    ],
    recipeRevisions: [recipe],
    mealTemplates: [
      {
        id: crypto.randomUUID(),
        revision: crypto.randomUUID(),
        name: 'Banana meal',
        entries: [entry, recipeEntry],
        createdAt: now,
        updatedAt: now,
      },
    ],
    coachSettings: [],
    foodReviews: [],
    recommendationFeedback: [],
  };
}
