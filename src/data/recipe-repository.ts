import { db } from './database';
import type { NutriLensDB } from './database';
import {
  recipeInputSchema,
  recipeRevisionSchema,
  recipeHeaderSchema,
} from './recipe-models';
import type { RecipeInput, RecipeHeader } from './recipe-models';

export async function saveRecipe(
  input: RecipeInput,
  expected: RecipeHeader | null,
  database: NutriLensDB = db,
) {
  const valid = recipeInputSchema.parse(input);
  return database.transaction(
    'rw',
    database.recipes,
    database.recipeRevisions,
    async () => {
      const previous = expected
        ? await database.recipes.get(expected.id)
        : null;
      if (expected && (!previous || previous.revision !== expected.revision))
        throw new Error(
          'This recipe changed in another tab. Close and reopen the current version before saving.',
        );
      const last = previous
        ? await database.recipeRevisions.get(previous.currentRevisionId)
        : null;
      if (previous && !last)
        throw new Error(
          'The current recipe revision is missing. Stored data is preserved.',
        );
      const now = new Date().toISOString(),
        id = previous?.id ?? crypto.randomUUID();
      const revision = recipeRevisionSchema.parse({
        ...valid,
        id: crypto.randomUUID(),
        recipeId: id,
        number: (last?.number ?? 0) + 1,
        createdAt: now,
        calculationVersion: 1,
      });
      const header = recipeHeaderSchema.parse({
        id,
        revision: crypto.randomUUID(),
        name: valid.name,
        currentRevisionId: revision.id,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      });
      await database.recipeRevisions.add(revision);
      await database.recipes.put(header);
      return { header, revision };
    },
  );
}
export async function duplicateRecipe(
  input: RecipeInput,
  database: NutriLensDB = db,
) {
  return saveRecipe(
    {
      notes: input.notes,
      ingredients: input.ingredients,
      finalYieldGrams: input.finalYieldGrams,
      servingCount: input.servingCount,
      name: `${input.name.slice(0, 490)} (copy)`,
    },
    null,
    database,
  );
}
export async function deleteRecipe(
  expected: RecipeHeader,
  database: NutriLensDB = db,
) {
  await database.transaction(
    'rw',
    database.recipes,
    database.recipeRevisions,
    async () => {
      const current = await database.recipes.get(expected.id);
      if (!current || current.revision !== expected.revision)
        throw new Error('This recipe changed. Reopen it before deleting.');
      await database.recipeRevisions
        .where('recipeId')
        .equals(expected.id)
        .delete();
      await database.recipes.delete(expected.id);
    },
  );
}
export async function recipeLibrary(database: NutriLensDB = db) {
  return database.transaction(
    'r',
    database.recipes,
    database.recipeRevisions,
    async () => {
      const headers = (await database.recipes.toArray()).map((header) =>
        recipeHeaderSchema.parse(header),
      );
      return Promise.all(
        headers
          .sort(
            (a, b) =>
              b.updatedAt.localeCompare(a.updatedAt) ||
              a.id.localeCompare(b.id),
          )
          .map(async (header) => {
            const revision = recipeRevisionSchema.parse(
              await database.recipeRevisions.get(header.currentRevisionId),
            );
            if (revision.recipeId !== header.id)
              throw new Error('Recipe revision identity mismatch.');
            return { header, revision };
          }),
      );
    },
  );
}
