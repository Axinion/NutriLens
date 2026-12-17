import {
  foodSchema,
  nutrientIds,
  nutrientsSchema,
  unknownNutrients,
} from '@/data/models';
import type { Food, NutrientId, Nutrients } from '@/data/models';

export type RecipeMathInput = {
  ingredients: { name: string; grams: number; foodSnapshot: Food | null }[];
  finalYieldGrams: number;
  servingCount: number | null;
};
export function calculateRecipe(input: RecipeMathInput) {
  if (
    !Number.isFinite(input.finalYieldGrams) ||
    input.finalYieldGrams <= 0 ||
    input.finalYieldGrams > 100_000
  )
    throw new Error(
      'Enter a measured final cooked yield greater than zero, up to 100,000 g.',
    );
  if (!input.ingredients.length || input.ingredients.length > 100)
    throw new Error('A recipe needs 1–100 measured ingredients.');
  if (
    input.servingCount !== null &&
    (!Number.isFinite(input.servingCount) ||
      input.servingCount <= 0 ||
      input.servingCount > 1000)
  )
    throw new Error(
      'Enter a positive serving count up to 1,000, or leave it blank.',
    );
  if (
    input.servingCount !== null &&
    input.finalYieldGrams / input.servingCount > 100_000
  )
    throw new Error(
      'A serving cannot exceed 100,000 g. Check yield and serving count.',
    );
  const ingredients = input.ingredients.map((ingredient) => {
    if (
      !ingredient.name.trim() ||
      ingredient.name.length > 500 ||
      !Number.isFinite(ingredient.grams) ||
      ingredient.grams <= 0 ||
      ingredient.grams > 100_000
    )
      throw new Error(
        'Every ingredient needs a name and positive measured grams.',
      );
    return {
      ...ingredient,
      foodSnapshot:
        ingredient.foodSnapshot === null
          ? null
          : foodSchema.parse(ingredient.foodSnapshot),
    };
  });
  const inputMass = ingredients.reduce((sum, item) => sum + item.grams, 0);
  if (inputMass > 100_000)
    throw new Error('Total ingredient weight must not exceed 100,000 g.');
  const total = unknownNutrients(),
    knownTotals = unknownNutrients(),
    per100g = unknownNutrients(),
    knownPer100g = unknownNutrients(),
    perServing = unknownNutrients(),
    knownPerServing = unknownNutrients(),
    coverage = {} as Record<NutrientId, number>;
  for (const id of nutrientIds) {
    let sum = 0,
      knownMass = 0,
      complete = true;
    for (const item of ingredients) {
      const value = item.foodSnapshot?.nutrients[id] ?? null;
      if (value === null) {
        complete = false;
        continue;
      }
      sum += (value * item.grams) / 100;
      knownMass += item.grams;
    }
    coverage[id] = knownMass / inputMass;
    knownTotals[id] = knownMass > 0 ? sum : null;
    total[id] = complete ? sum : null;
    per100g[id] = complete ? (sum / input.finalYieldGrams) * 100 : null;
    knownPer100g[id] =
      knownMass > 0 ? (sum / input.finalYieldGrams) * 100 : null;
    perServing[id] =
      complete && input.servingCount !== null ? sum / input.servingCount : null;
    knownPerServing[id] =
      knownMass > 0 && input.servingCount !== null
        ? sum / input.servingCount
        : null;
  }
  if (!nutrientsSchema.safeParse(knownPer100g).success)
    throw new Error(
      'The final yield creates an implausible nutrient concentration. Check ingredient weights and cooked yield.',
    );
  return {
    total,
    knownTotals,
    per100g,
    knownPer100g,
    perServing: input.servingCount === null ? null : perServing,
    knownPerServing: input.servingCount === null ? null : knownPerServing,
    coverage,
    inputMass,
    servingGrams:
      input.servingCount === null
        ? null
        : input.finalYieldGrams / input.servingCount,
  };
}
export function scaleRecipeAmounts(
  values: Nutrients,
  grams: number,
  yieldGrams: number,
): Nutrients {
  if (!Number.isFinite(grams) || grams <= 0 || grams > 100_000)
    throw new Error('Enter a positive recipe portion up to 100,000 g.');
  return Object.fromEntries(
    nutrientIds.map((id) => [
      id,
      values[id] === null ? null : (values[id] * grams) / yieldGrams,
    ]),
  ) as Nutrients;
}
