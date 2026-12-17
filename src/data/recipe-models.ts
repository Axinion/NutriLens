import { z } from 'zod';
import { foodSchema } from './models';
import { calculateRecipe } from '@/domain/recipes';

export const recipeIngredientSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(500),
    grams: z.number().finite().positive().max(100_000),
    foodSnapshot: foodSchema.nullable(),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.foodSnapshot && item.name !== item.foodSnapshot.name)
      ctx.addIssue({
        code: 'custom',
        message: 'Ingredient name must match its saved food source.',
      });
  });
export const recipeInputSchema = z
  .object({
    name: z.string().trim().min(1).max(500),
    notes: z.string().max(4000),
    ingredients: z.array(recipeIngredientSchema).min(1).max(100),
    finalYieldGrams: z.number().finite().positive().max(100_000),
    servingCount: z.number().finite().positive().max(1000).nullable(),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (
      new Set(input.ingredients.map((item) => item.id)).size !==
      input.ingredients.length
    )
      ctx.addIssue({ code: 'custom', message: 'Duplicate ingredient IDs.' });
    try {
      calculateRecipe(input);
    } catch (failure) {
      ctx.addIssue({
        code: 'custom',
        message:
          failure instanceof Error
            ? failure.message
            : 'Invalid recipe calculation.',
      });
    }
  });
export type RecipeInput = z.infer<typeof recipeInputSchema>;
export type RecipeIngredient = z.infer<typeof recipeIngredientSchema>;
export const recipeRevisionSchema = recipeInputSchema.safeExtend({
  id: z.uuid(),
  recipeId: z.uuid(),
  number: z.number().int().positive().max(100000),
  createdAt: z.iso.datetime(),
  calculationVersion: z.literal(1),
});
export type RecipeRevision = z.infer<typeof recipeRevisionSchema>;
export const recipeHeaderSchema = z
  .object({
    id: z.uuid(),
    revision: z.uuid(),
    name: z.string().trim().min(1).max(500),
    currentRevisionId: z.uuid(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();
export type RecipeHeader = z.infer<typeof recipeHeaderSchema>;
