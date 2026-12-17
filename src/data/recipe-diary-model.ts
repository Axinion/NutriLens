import { z } from 'zod';
import { amountSchema, dateSchema, mealSchema } from './entry-values';
import { recipeRevisionSchema } from './recipe-models';
import { nutrientIds } from './models';
import type { NutrientId } from './models';
import { calculateRecipe, scaleRecipeAmounts } from '@/domain/recipes';

export const coverageSchema = z
  .object(
    Object.fromEntries(
      nutrientIds.map((id) => [id, z.number().finite().min(0).max(1)]),
    ) as Record<NutrientId, z.ZodNumber>,
  )
  .strict();
export const recipeDiaryEntrySchema = z
  .object({
    id: z.uuid(),
    revision: z.uuid(),
    schemaVersion: z.literal(2),
    localDate: dateSchema,
    meal: mealSchema,
    originalTimezone: z.string().min(1).max(100),
    foodId: z.string().max(100),
    foodSnapshot: z.null(),
    recipeId: z.uuid(),
    recipeSnapshot: recipeRevisionSchema,
    displayNameSnapshot: z.string().min(1).max(500),
    grams: z.number().finite().positive().max(100_000),
    portionSnapshot: z
      .object({
        id: z.string().max(100),
        label: z.string().max(500),
        grams: z.number().finite().positive().max(100_000),
        quantity: z.number().finite().positive().max(100_000),
      })
      .strict()
      .nullable(),
    nutrientSnapshot: amountSchema,
    knownSubtotalSnapshot: amountSchema,
    coverageSnapshot: coverageSchema,
    sourceVersion: z.string().min(1).max(100),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    const recipe = entry.recipeSnapshot;
    let math: ReturnType<typeof calculateRecipe>;
    try {
      math = calculateRecipe(recipe);
      if (
        !Number.isFinite(entry.grams) ||
        entry.grams <= 0 ||
        entry.grams > 100_000
      )
        throw new Error('Invalid saved recipe portion.');
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: 'Invalid saved recipe math or portion.',
      });
      return;
    }
    const same = (a: number, b: number) =>
      Math.abs(a - b) <= Math.max(1, Math.abs(b)) * 1e-10;
    if (
      entry.foodId !== `recipe:${recipe.recipeId}` ||
      entry.recipeId !== recipe.recipeId ||
      entry.sourceVersion !== recipe.id ||
      entry.displayNameSnapshot !== recipe.name
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Recipe snapshot identity mismatch.',
      });
    const complete = scaleRecipeAmounts(
        math.total,
        entry.grams,
        recipe.finalYieldGrams,
      ),
      known = scaleRecipeAmounts(
        math.knownTotals,
        entry.grams,
        recipe.finalYieldGrams,
      );
    for (const id of nutrientIds) {
      for (const [actual, expected] of [
        [entry.nutrientSnapshot[id], complete[id]],
        [entry.knownSubtotalSnapshot[id], known[id]],
      ] as const)
        if (
          expected === null
            ? actual !== null
            : actual === null || !same(actual, expected)
        )
          ctx.addIssue({
            code: 'custom',
            message:
              'Recipe nutrient snapshot differs from its saved ingredients.',
          });
      if (!same(entry.coverageSnapshot[id], math.coverage[id]))
        ctx.addIssue({ code: 'custom', message: 'Recipe coverage mismatch.' });
    }
    const portion = entry.portionSnapshot;
    if (
      portion &&
      (math.servingGrams === null ||
        portion.id !== `recipe-serving:${recipe.id}` ||
        portion.label !== '1 recipe serving' ||
        !same(portion.grams, math.servingGrams) ||
        !same(entry.grams, portion.grams * portion.quantity))
    )
      ctx.addIssue({
        code: 'custom',
        message:
          'Recipe serving must match the saved measured yield and serving count.',
      });
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: entry.originalTimezone });
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Invalid original timezone.' });
    }
  });
export type RecipeDiaryEntry = z.infer<typeof recipeDiaryEntrySchema>;
