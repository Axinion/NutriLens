// Synthetic arithmetic data for isolated tests only. Never imported by src/public.
import registry from '../src/data/nutrient-registry.json' with { type: 'json' };
import type { Food, NutrientId, Nutrients } from '../src/data/models';
import type {
  DiaryEntry,
  GoalMap,
  GoalProfile,
  NutrientGoal,
} from '../src/data/diary-models';
import type { FoodReview } from '../src/data/coach-models';
const ids = Object.keys(registry) as NutrientId[];
export function coachFood(
  name: string,
  values: Partial<Nutrients> = {},
  grams = 100,
): Food {
  const sourceId = crypto.randomUUID();
  const nutrients = {
    ...Object.fromEntries(ids.map((id) => [id, null])),
    '1003': 10,
    '1079': 2,
    '1093': 100,
    '1008': 100,
    ...values,
  } as Nutrients;
  return {
    id: `custom:${sourceId}`,
    sourceId,
    name: `Synthetic ${name} — tests only`,
    provider: 'custom',
    dataset: 'custom',
    release: 'test-only-v1',
    aliases: [],
    brand: null,
    category: 'Synthetic cooked cereals — tests only',
    preparation: ['cooked'],
    basis: 'per100g',
    nutrients,
    portions: [
      {
        id: `test-cup:${sourceId}`,
        label: '1 cup',
        grams,
        source: 'Synthetic measured cup fixture — tests only',
      },
    ],
    originalLabel: { basis: 'per100g', basisGrams: 100, nutrients },
    evidence: { diet: 'unknown', allergens: 'unknown' },
    provenance: {
      publisher: 'Isolated test fixture',
      url: '',
      archiveSha256: null,
      retrievedAt: '2026-03-01T00:00:00Z',
      publicationDate: 'test-only',
      sourceNutrientIds: {},
      notes: ['Synthetic arithmetic input, not a production food'],
    },
  };
}
export function coachEntry(
  food: Food,
  date = '2026-03-08',
  grams = 100,
): DiaryEntry {
  return {
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    schemaVersion: 1,
    localDate: date,
    meal: 'lunch',
    originalTimezone: 'America/Chicago',
    foodId: food.id,
    foodSnapshot: food,
    displayNameSnapshot: food.name,
    grams,
    portionSnapshot: null,
    nutrientSnapshot: Object.fromEntries(
      ids.map((id) => [
        id,
        food.nutrients[id] === null
          ? null
          : (food.nutrients[id]! * grams) / 100,
      ]),
    ) as Nutrients,
    sourceVersion: food.release,
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  };
}
export const minimum = (min: number): NutrientGoal => ({
  kind: 'minimum',
  min,
  max: null,
  upperLimit: null,
  source: 'manual',
  referenceVersion: null,
  referenceUrl: null,
});
export const maximum = (max: number): NutrientGoal => ({
  ...minimum(1),
  kind: 'maximum',
  min: null,
  max,
});
export function coachProfile(
  goals: GoalMap = {
    '1003': minimum(70),
    '1079': minimum(30),
    '1093': maximum(2300),
  },
  effectiveFrom = '2026-03-01',
  sequence = 1,
): GoalProfile {
  return {
    id: crypto.randomUUID(),
    sequence,
    effectiveFrom,
    createdAt: '2026-03-01T00:00:00Z',
    referenceContext: null,
    goals,
  };
}
export function coachReview(
  food: Food,
  overrides: Partial<FoodReview> = {},
): FoodReview {
  return {
    foodId: food.id,
    revision: crypto.randomUUID(),
    foodSnapshot: food,
    diet: 'unknown',
    allergensKnown: false,
    allergens: [],
    ingredientsKnown: false,
    ingredients: [],
    portion: null,
    source: 'Synthetic reviewed label — tests only',
    updatedAt: '2026-03-01T00:00:00Z',
    ...overrides,
  };
}
