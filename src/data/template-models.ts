import { z } from 'zod';
import { diaryEntrySchema } from './diary-models';
export const mealTemplateInputSchema = z
  .object({
    name: z.string().trim().min(1).max(500),
    entries: z.array(diaryEntrySchema).min(1).max(100),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (
      new Set(input.entries.map((entry) => entry.id)).size !==
      input.entries.length
    )
      ctx.addIssue({ code: 'custom', message: 'Duplicate template item IDs.' });
  });
export const mealTemplateSchema = mealTemplateInputSchema.safeExtend({
  id: z.uuid(),
  revision: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MealTemplateInput = z.infer<typeof mealTemplateInputSchema>;
export type MealTemplate = z.infer<typeof mealTemplateSchema>;
