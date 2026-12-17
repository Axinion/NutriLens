import { db } from './database';
import type { NutriLensDB } from './database';
import {
  foodSchema,
  nutrientsSchema,
  nutrientIds,
  registry,
  unknownNutrients,
} from './models';
import type { Food, FoodUsage, Nutrients, StoredFood } from './models';
import { convertNutrientUnit } from '@/domain/nutrients';

export const foodsRepository = {
  async get(id: string, database: NutriLensDB = db) {
    return database.foods.get(id);
  },
  async all(database: NutriLensDB = db) {
    return database.foods.toArray();
  },
  async removeCustom(id: string, database: NutriLensDB = db) {
    await database.transaction(
      'rw',
      database.foods,
      database.foodUsage,
      async () => {
        const food = await database.foods.get(id);
        if (!food || food.provider !== 'custom')
          throw new Error('Only your custom foods can be deleted.');
        await database.foods.delete(id);
        await database.foodUsage.delete(id);
      },
    );
  },
  async saveCustom(food: Food, database: NutriLensDB = db) {
    const valid = foodSchema.parse(food);
    if (valid.provider !== 'custom')
      throw new Error('USDA foods cannot be edited.');
    await database.transaction('rw', database.foods, async () => {
      const previous = await database.foods.get(valid.id);
      if (previous && previous.provider !== 'custom')
        throw new Error('Cannot overwrite source foods.');
      await database.foods.put({ ...valid, packId: null });
    });
    return valid;
  },
};

export async function recordView(foodId: string, database: NutriLensDB = db) {
  await database.transaction('rw', database.foodUsage, async () => {
    const existing = await database.foodUsage.get(foodId);
    await database.foodUsage.put({
      foodId,
      favorite: false,
      usualGrams: null,
      ...existing,
      lastViewedAt: Date.now(),
    });
  });
}

export async function toggleFavorite(
  foodId: string,
  database: NutriLensDB = db,
) {
  await database.transaction('rw', database.foodUsage, async () => {
    const existing = await database.foodUsage.get(foodId);
    await database.foodUsage.put({
      foodId,
      lastViewedAt: null,
      usualGrams: null,
      ...existing,
      favorite: !existing?.favorite,
    });
  });
}

export type CustomFoodInput = {
  id?: string;
  name: string;
  brand: string;
  category: string;
  basis: 'per100g' | 'perServing' | 'per100ml';
  basisGrams: number;
  values: Record<string, { value: string; unit: string }>;
};

export function buildCustomFood(input: CustomFoodInput): Food {
  const grams = input.basis === 'per100g' ? 100 : input.basisGrams;
  if (!Number.isFinite(grams) || grams <= 0 || grams > 100_000)
    throw new Error(
      'A positive, documented gram weight is required. Volume cannot be converted without it.',
    );
  const label = unknownNutrients(),
    normalized = unknownNutrients();
  for (const id of nutrientIds) {
    const entry = input.values[id];
    if (!entry || entry.value.trim() === '') continue;
    const value = Number(entry.value);
    label[id] = convertNutrientUnit(value, entry.unit, registry[id].unit);
    normalized[id] = (label[id] * 100) / grams;
  }
  if (!Object.values(normalized).some((value) => value !== null))
    throw new Error(
      'Enter at least one nutrient from your label. Leave unknown values blank.',
    );
  nutrientsSchema.parse(normalized);
  const sourceId = input.id?.replace(/^custom:/, '') ?? crypto.randomUUID();
  const now = new Date().toISOString();
  return foodSchema.parse({
    id: `custom:${sourceId}`,
    provider: 'custom',
    sourceId,
    dataset: 'custom',
    release: now,
    name: input.name.trim(),
    aliases: [],
    brand: input.brand.trim() || null,
    category: input.category.trim() || 'Custom foods',
    preparation: [],
    basis: 'per100g',
    nutrients: normalized,
    portions:
      input.basis === 'per100g'
        ? []
        : [
            {
              id: `custom-portion:${sourceId}`,
              label:
                input.basis === 'perServing'
                  ? '1 label serving'
                  : '100 mL (documented weight)',
              grams,
              source: 'User-entered label weight',
            },
          ],
    provenance: {
      publisher: 'User-entered nutrition label',
      url: '',
      archiveSha256: null,
      retrievedAt: now,
      sourceNutrientIds: {},
      notes: [
        'Manually entered; not independently verified by USDA.',
        ...(input.basis === 'per100ml'
          ? ['Volume converted only using your documented gram weight.']
          : []),
      ],
      publicationDate: now.slice(0, 10),
    },
    evidence: { diet: 'unknown', allergens: 'unknown' },
    originalLabel: { basis: input.basis, basisGrams: grams, nutrients: label },
  });
}

export function usageMap(usage: FoodUsage[]): Record<string, FoodUsage> {
  return Object.fromEntries(usage.map((item) => [item.foodId, item]));
}
export function stripStorage(food: StoredFood): Food {
  return foodSchema.parse(
    Object.fromEntries(
      Object.entries(food).filter(([key]) => key !== 'packId'),
    ),
  );
}
export type { Nutrients };
