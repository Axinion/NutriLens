import { z } from 'zod';
import { foodSchema, nutrientIds } from './models';
import { dateSchema } from './entry-values';

const terms = z.array(z.string().trim().min(1).max(100)).max(100);
export const coachSettingsSchema = z
  .object({
    id: z.literal('user'),
    revision: z.uuid().nullable(),
    diet: z.enum(['all', 'vegetarian', 'vegan']),
    allergySensitive: z.boolean(),
    excludedTerms: terms,
    acknowledgedNotes: z.string().max(500),
    preferredOnly: z.boolean(),
    familiar: z.boolean(),
    weights: z.partialRecord(
      z.enum(nutrientIds),
      z.number().finite().min(0.25).max(4),
    ),
    tradeoffPenalty: z.number().finite().min(1).max(5),
    diversityPenalty: z.number().finite().min(0).max(0.1),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.weights['1008'] !== undefined)
      ctx.addIssue({
        code: 'custom',
        message: 'Energy is not a ranking objective.',
      });
  });
export type CoachSettings = z.infer<typeof coachSettingsSchema>;
export const defaultCoachSettings: CoachSettings = {
  id: 'user',
  revision: null,
  diet: 'all',
  allergySensitive: false,
  excludedTerms: [],
  acknowledgedNotes: '',
  preferredOnly: false,
  familiar: true,
  weights: {},
  tradeoffPenalty: 2,
  diversityPenalty: 0.02,
};

export const foodReviewSchema = z
  .object({
    foodId: z.string().min(1).max(100),
    revision: z.uuid(),
    foodSnapshot: foodSchema,
    diet: z.enum(['unknown', 'vegan', 'vegetarian', 'nonvegetarian']),
    allergensKnown: z.boolean(),
    allergens: terms,
    ingredientsKnown: z.boolean(),
    ingredients: terms,
    portion: z
      .object({
        label: z.string().trim().min(1).max(120),
        grams: z.number().finite().min(0.1).max(500),
      })
      .strict()
      .nullable(),
    source: z.string().trim().max(1000),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.foodId !== value.foodSnapshot.id ||
      (!value.allergensKnown && value.allergens.length) ||
      (!value.ingredientsKnown && value.ingredients.length)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Review identity or evidence status is inconsistent.',
      });
    if (
      (value.diet !== 'unknown' ||
        value.allergensKnown ||
        value.ingredientsKnown ||
        value.portion) &&
      !value.source
    )
      ctx.addIssue({
        code: 'custom',
        message:
          'Record the label, manufacturer or other evidence you reviewed.',
      });
  });
export type FoodReview = z.infer<typeof foodReviewSchema>;
export const feedbackSchema = z
  .object({
    id: z.string().min(1).max(250),
    localDate: dateSchema,
    mode: z.enum(['addition', 'swap', 'compare']),
    foodId: z.string().min(1).max(100),
    value: z.enum(['helpful', 'dismissed']),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.id !== `${value.localDate}:${value.mode}:${value.foodId}`)
      ctx.addIssue({ code: 'custom', message: 'Feedback identity mismatch.' });
  });
export type RecommendationFeedback = z.infer<typeof feedbackSchema>;
