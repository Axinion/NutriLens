import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { db } from '@/data/database';
import { recipeRevisionSchema } from '@/data/recipe-models';
import type { RecipeRevision } from '@/data/recipe-models';
import { calculateRecipe } from '@/domain/recipes';
import { RecipeNutrition } from './recipe-nutrition';
import { RecipeLogButton } from './recipe-log';

export function RecipeDetailDialog({
  initial,
  onClose,
  restoreFocus,
}: {
  initial: RecipeRevision;
  onClose: () => void;
  restoreFocus: (event: Event) => void;
}) {
  const versions = useLiveQuery(
    async () =>
      (
        await db.recipeRevisions
          .where('recipeId')
          .equals(initial.recipeId)
          .toArray()
      )
        .map((value) => recipeRevisionSchema.parse(value))
        .sort((a, b) => b.number - a.number),
    [initial.recipeId],
  );
  const [selected, setSelected] = useState(initial.id),
    recipe = versions?.find((item) => item.id === selected) ?? initial,
    math = calculateRecipe(recipe);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="recipe-detail-dialog"
        onCloseAutoFocus={restoreFocus}
      >
        <DialogTitle>{recipe.name}</DialogTitle>
        <DialogDescription>
          Saved recipe revision {recipe.number}. Nutrition uses these ingredient
          snapshots and your measured cooked yield.
        </DialogDescription>
        <label className="field">
          <span>Recipe version</span>
          <select
            aria-label="Recipe version"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            {(versions?.length ? versions : [initial]).map((item) => (
              <option key={item.id} value={item.id}>
                Revision {item.number} · {item.createdAt.slice(0, 10)}
              </option>
            ))}
          </select>
        </label>
        <div className="recipe-detail-stats">
          <span>{recipe.ingredients.length} ingredients</span>
          <span>{recipe.finalYieldGrams} g cooked yield</span>
          <span>
            {recipe.servingCount === null
              ? 'Serving count unset'
              : `${recipe.servingCount} servings`}
          </span>
        </div>
        <RecipeLogButton recipe={recipe} />
        <RecipeNutrition math={math} />
        <details className="source-details">
          <summary>Ingredients, notes & saved sources</summary>
          <ul className="recipe-source-list">
            {recipe.ingredients.map((item) => (
              <li key={item.id}>
                <strong>
                  {item.name} · {item.grams} g
                </strong>
                <p className="field-hint">
                  {item.foodSnapshot
                    ? `${item.foodSnapshot.id} · ${item.foodSnapshot.provenance.publisher} · release ${item.foodSnapshot.release}`
                    : 'Unmatched ingredient. No nutrition assigned.'}
                </p>
              </li>
            ))}
          </ul>
          {recipe.notes && <p className="recipe-notes">{recipe.notes}</p>}
          <p className="field-hint">
            Recipe ID {recipe.recipeId} · revision ID {recipe.id} · calculation
            version {recipe.calculationVersion}. Dietary/allergen suitability is
            not inferred from ingredients or names.
          </p>
        </details>
      </DialogContent>
    </Dialog>
  );
}
