import { nutrientIds, registry, unknownNutrients } from '@/data/models';
import type { NutrientId, Nutrients } from '@/data/models';

export function scaleNutrients(nutrients: Nutrients, grams: number): Nutrients {
  if (!Number.isFinite(grams) || grams <= 0 || grams > 100_000)
    throw new Error('Enter a positive weight up to 100,000 g.');
  const result = unknownNutrients();
  for (const id of nutrientIds)
    result[id] = nutrients[id] === null ? null : (nutrients[id] * grams) / 100;
  return result;
}

export function convertNutrientUnit(
  value: number,
  from: string,
  to: string,
): number {
  if (!Number.isFinite(value) || value < 0)
    throw new Error('Nutrient values must be finite and nonnegative.');
  if (from === to) return value;
  if (from === 'kJ' && to === 'kcal') return value / 4.184;
  const factors: Record<string, number> = { g: 1, mg: 0.001, mcg: 0.000001 };
  if (factors[from] !== undefined && factors[to] !== undefined)
    return (value * factors[from]) / factors[to];
  throw new Error('Unsupported nutrient unit conversion.');
}

export function displayNutrient(id: NutrientId, value: number | null) {
  return value === null
    ? 'Unavailable'
    : `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)} ${registry[id].unit}`;
}
