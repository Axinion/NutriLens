import { z } from 'zod';
import { isLocalDate } from '@/domain/dates';
import { foodSchema, nutrientIds } from './models';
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
export const diaryEntrySchema = z
  .object({
    id: z.uuid(),
    revision: z.uuid(),
    schemaVersion: z.literal(1),
    localDate: dateSchema,
    meal: mealSchema,
    originalTimezone: z.string().min(1).max(100),
    foodId: z.string().min(1).max(100),
    displayNameSnapshot: z.string().min(1).max(500),
    foodSnapshot: foodSchema,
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
    sourceVersion: z.string().min(1).max(100),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    const same = (a: number, b: number) =>
      Math.abs(a - b) <= Math.max(1, Math.abs(b)) * 1e-10;
    if (
      entry.foodId !== entry.foodSnapshot.id ||
      entry.sourceVersion !== entry.foodSnapshot.release ||
      entry.displayNameSnapshot !== entry.foodSnapshot.name
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Snapshot source identity mismatch.',
      });
    for (const id of nutrientIds) {
      const source = entry.foodSnapshot.nutrients[id],
        actual = entry.nutrientSnapshot[id];
      if (
        source === null
          ? actual !== null
          : actual === null || !same(actual, (source * entry.grams) / 100)
      )
        ctx.addIssue({
          code: 'custom',
          message: 'Saved nutrient amount differs from its source snapshot.',
        });
    }
    const portion = entry.portionSnapshot;
    if (portion) {
      const source = entry.foodSnapshot.portions.find(
        (item) => item.id === portion.id,
      );
      if (
        !source ||
        source.grams === null ||
        source.label !== portion.label ||
        source.grams !== portion.grams ||
        !same(entry.grams, portion.grams * portion.quantity)
      )
        ctx.addIssue({
          code: 'custom',
          message: 'Portion must match its saved gram equivalent.',
        });
    }
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: entry.originalTimezone });
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Invalid original timezone.' });
    }
  });
export type DiaryEntry = z.infer<typeof diaryEntrySchema>;
export type DayStatus = {
  localDate: string;
  status: 'unlogged' | 'partial' | 'complete';
  updatedAt: string;
};
export const goalSchema = z
  .object({
    kind: z.enum(['minimum', 'maximum', 'range']),
    min: z.number().finite().positive().max(100_000).nullable(),
    max: z.number().finite().positive().max(100_000).nullable(),
    upperLimit: z.number().finite().positive().max(100_000).nullable(),
    source: z.enum(['manual', 'legacy-preferences', 'nih-dri']),
    referenceVersion: z.string().max(200).nullable(),
    referenceUrl: z.url().nullable(),
  })
  .strict()
  .superRefine((goal, ctx) => {
    if (
      (goal.kind === 'minimum' && (goal.min === null || goal.max !== null)) ||
      (goal.kind === 'maximum' && (goal.max === null || goal.min !== null)) ||
      (goal.kind === 'range' &&
        (goal.min === null || goal.max === null || goal.min > goal.max)) ||
      (goal.upperLimit !== null &&
        (goal.max ?? goal.min ?? 0) > goal.upperLimit)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Provide valid positive bounds; lower cannot exceed upper.',
      });
  });
export type NutrientGoal = z.infer<typeof goalSchema>;
export const goalProfileSchema = z
  .object({
    id: z.uuid(),
    sequence: z.number().int().positive(),
    effectiveFrom: dateSchema,
    createdAt: z.iso.datetime(),
    goals: z.partialRecord(z.enum(nutrientIds), goalSchema),
    referenceContext: z
      .object({
        ageBand: z.literal('19-50'),
        lifeStage: z.literal('general-adult'),
      })
      .strict()
      .nullable(),
  })
  .strict()
  .superRefine((profile, ctx) => {
    if (
      Object.values(profile.goals).some((goal) => goal.source === 'nih-dri') &&
      profile.referenceContext === null
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Reference goals require the supported adult context.',
      });
  });
export type GoalProfile = z.infer<typeof goalProfileSchema>;
export type GoalMap = GoalProfile['goals'];
