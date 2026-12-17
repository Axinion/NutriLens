import { db } from './database';
import type { NutriLensDB } from './database';
import { mealTemplateInputSchema, mealTemplateSchema } from './template-models';
import type { MealTemplateInput, MealTemplate } from './template-models';
import { diaryRepository } from './diary-repository';
import type { Meal } from './entry-values';

export async function saveMealTemplate(
  input: MealTemplateInput,
  expected: MealTemplate | null,
  database: NutriLensDB = db,
) {
  const valid = mealTemplateInputSchema.parse(input);
  return database.transaction('rw', database.mealTemplates, async () => {
    const current = expected
      ? await database.mealTemplates.get(expected.id)
      : null;
    if (expected && (!current || current.revision !== expected.revision))
      throw new Error(
        'This template changed in another tab. Close and reopen it before saving.',
      );
    const now = new Date().toISOString();
    const saved = mealTemplateSchema.parse({
      ...valid,
      id: current?.id ?? crypto.randomUUID(),
      revision: crypto.randomUUID(),
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    });
    await database.mealTemplates.put(saved);
    return saved;
  });
}
export async function deleteMealTemplate(
  expected: MealTemplate,
  database: NutriLensDB = db,
) {
  return database.transaction('rw', database.mealTemplates, async () => {
    const current = await database.mealTemplates.get(expected.id);
    if (!current || current.revision !== expected.revision)
      throw new Error('This template changed. Reopen it before deleting.');
    await database.mealTemplates.delete(expected.id);
  });
}
export async function logMealTemplate(
  template: MealTemplate,
  destination: { localDate: string; meal?: Meal },
  database: NutriLensDB = db,
) {
  const valid = mealTemplateSchema.parse(template);
  return diaryRepository.copy(valid.entries, destination, database);
}
