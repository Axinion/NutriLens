import { z } from 'zod';
import { isLocalDate } from '@/domain/dates';
import { nutrientIds } from './models';
import type { NutrientId } from './models';

export const dateSchema = z
  .string()
  .refine(isLocalDate, 'Choose a valid local date.');
export const meals = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
export const mealSchema = z.enum(meals);
export type Meal = z.infer<typeof mealSchema>;
export const amountSchema = z
  .object(
    Object.fromEntries(
      nutrientIds.map((id) => [
        id,
        z.number().finite().nonnegative().max(1_000_000_000).nullable(),
      ]),
    ) as Record<NutrientId, z.ZodNullable<z.ZodNumber>>,
  )
  .strict();
