import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { Food } from '@/data/models';
import { recipeInputSchema } from '@/data/recipe-models';
import type { RecipeHeader, RecipeRevision } from '@/data/recipe-models';
import { saveRecipe } from '@/data/recipe-repository';
import { calculateRecipe } from '@/domain/recipes';
import { DiaryFoodPicker } from './diary-food-picker';
import { RecipeNutrition } from './recipe-nutrition';

type IngredientDraft = {
  id: string;
  name: string;
  grams: string;
  foodSnapshot: Food | null;
};
export function RecipeEditorDialog({
  source,
  onClose,
  onSaved,
  restoreFocus,
}: {
  source: { header: RecipeHeader; revision: RecipeRevision } | null;
  onClose: () => void;
  onSaved: () => void;
  restoreFocus: (event: Event) => void;
}) {
  const [name, setName] = useState(source?.revision.name ?? ''),
    [notes, setNotes] = useState(source?.revision.notes ?? ''),
    [yieldGrams, setYield] = useState(
      String(source?.revision.finalYieldGrams ?? ''),
    ),
    [servings, setServings] = useState(
      source?.revision.servingCount === null || !source
        ? ''
        : String(source.revision.servingCount),
    ),
    [ingredients, setIngredients] = useState<IngredientDraft[]>(
      () =>
        source?.revision.ingredients.map((item) => ({
          ...item,
          grams: String(item.grams),
        })) ?? [],
    );
  const [picker, setPicker] = useState(false),
    [unknownName, setUnknownName] = useState(''),
    [unknownWeight, setUnknownWeight] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [discard, setDiscard] = useState(false);
  const initial = useRef(
    JSON.stringify({ name, notes, yieldGrams, servings, ingredients }),
  );
  const changed =
    unknownName !== '' ||
    unknownWeight !== '' ||
    initial.current !==
      JSON.stringify({ name, notes, yieldGrams, servings, ingredients });
  const values = {
    name,
    notes,
    ingredients: ingredients.map((item) => ({
      ...item,
      grams: Number(item.grams),
    })),
    finalYieldGrams: Number(yieldGrams),
    servingCount: servings.trim() === '' ? null : Number(servings),
  };
  let math: ReturnType<typeof calculateRecipe> | null = null,
    previewError = '';
  try {
    math = calculateRecipe(values);
  } catch (failure) {
    previewError =
      failure instanceof Error
        ? failure.message
        : 'Check ingredients and yield.';
  }
  function close() {
    if (busy) return;
    if (changed) setDiscard(true);
    else onClose();
  }
  function add(food: Food, grams: number) {
    if (ingredients.length >= 100) {
      setError('A recipe supports up to 100 ingredients.');
      return;
    }
    setIngredients([
      ...ingredients,
      {
        id: crypto.randomUUID(),
        name: food.name,
        grams: String(grams),
        foodSnapshot: food,
      },
    ]);
    setPicker(false);
    setError('');
  }
  function addUnknown() {
    if (
      !unknownName.trim() ||
      !Number.isFinite(Number(unknownWeight)) ||
      Number(unknownWeight) <= 0 ||
      Number(unknownWeight) > 100000 ||
      ingredients.length >= 100
    ) {
      setError(
        'An unmatched ingredient needs a name and positive measured grams; maximum 100 ingredients.',
      );
      return;
    }
    setIngredients([
      ...ingredients,
      {
        id: crypto.randomUUID(),
        name: unknownName.trim(),
        grams: unknownWeight,
        foodSnapshot: null,
      },
    ]);
    setUnknownName('');
    setUnknownWeight('');
    setError('');
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const valid = recipeInputSchema.safeParse(values);
    if (!valid.success) {
      setError(
        previewError ||
          'Check recipe name, ingredients, measured yield and serving count.',
      );
      return;
    }
    setBusy(true);
    try {
      await saveRecipe(valid.data, source?.header ?? null);
      onSaved();
    } catch (failure) {
      setError(
        failure instanceof Error && !failure.message.startsWith('[')
          ? failure.message
          : 'Recipe could not be saved. Previous data is preserved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="recipe-editor-dialog"
        onCloseAutoFocus={restoreFocus}
      >
        <DialogTitle>
          {source ? 'Edit current recipe' : 'Create a recipe'}
        </DialogTitle>
        <DialogDescription>
          Use your actual ingredients and measured final cooked weight. Every
          saved edit creates a new version; previous logs keep their original
          nutrition.
        </DialogDescription>
        <form onSubmit={submit} className="recipe-editor-layout">
          <div className="stack">
            <div className="form-grid">
              <label className="field">
                <span>Recipe name</span>
                <input
                  aria-label="Recipe name"
                  required
                  maxLength={500}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Final cooked yield (g)</span>
                <input
                  aria-label="Final cooked yield (g)"
                  type="number"
                  required
                  min="0.001"
                  max="100000"
                  step="any"
                  value={yieldGrams}
                  onChange={(e) => setYield(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Number of recipe servings (optional)</span>
                <input
                  aria-label="Number of recipe servings (optional)"
                  type="number"
                  min="0.001"
                  max="1000"
                  step="any"
                  value={servings}
                  onChange={(e) => setServings(e.target.value)}
                />
              </label>
            </div>
            <div className="recipe-section-title">
              <h3>Your measured ingredients</h3>
              <Button
                type="button"
                variant="outline"
                disabled={busy || ingredients.length >= 100}
                onClick={() => setPicker(!picker)}
              >
                {picker ? 'Close ingredient search' : 'Add local ingredient'}
              </Button>
            </div>
            {picker && (
              <div className="ingredient-picker">
                <DiaryFoodPicker
                  purpose="ingredient"
                  catalogLink={false}
                  onPick={add}
                  onLeave={() => setPicker(false)}
                />
                <p className="field-hint">
                  Need a missing label food or pack? Save or close this recipe
                  before using Food Search. No external lookup is used.
                </p>
              </div>
            )}
            <ol
              className="recipe-ingredient-list"
              aria-label="Recipe ingredients"
            >
              {ingredients.map((item, index) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <p className="field-hint">
                      {item.foodSnapshot
                        ? `${item.foodSnapshot.id} · ${item.foodSnapshot.release} · saved ${item.foodSnapshot.provider === 'usda' ? 'USDA source' : 'label'} data`
                        : 'Unmatched ingredient · all nutrition unavailable'}
                    </p>
                  </div>
                  <label className="field">
                    <span>Ingredient {index + 1} grams</span>
                    <input
                      aria-label={`Ingredient ${index + 1} grams`}
                      type="number"
                      required
                      min="0.001"
                      max="100000"
                      step="any"
                      value={item.grams}
                      onChange={(e) =>
                        setIngredients(
                          ingredients.map((current) =>
                            current.id === item.id
                              ? { ...current, grams: e.target.value }
                              : current,
                          ),
                        )
                      }
                    />
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Remove ingredient ${index + 1}`}
                    disabled={busy}
                    onClick={() =>
                      setIngredients(
                        ingredients.filter((current) => current.id !== item.id),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
            {!ingredients.length && (
              <p className="inline-recipe-empty">
                No ingredients added. Choose a verified local food or explicitly
                record an ingredient with unknown nutrition.
              </p>
            )}
            <details className="unknown-ingredient">
              <summary>Ingredient without nutrition data</summary>
              <p className="field-hint">
                Record its name and measured weight honestly. No nutrient values
                are guessed; this makes recipe totals partial.
              </p>
              <label className="field">
                <span>Unmatched ingredient name</span>
                <input
                  aria-label="Unmatched ingredient name"
                  maxLength={500}
                  value={unknownName}
                  onChange={(e) => setUnknownName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Unmatched ingredient grams</span>
                <input
                  aria-label="Unmatched ingredient grams"
                  type="number"
                  min="0.001"
                  max="100000"
                  step="any"
                  value={unknownWeight}
                  onChange={(e) => setUnknownWeight(e.target.value)}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={addUnknown}
              >
                Add ingredient with unknown nutrition
              </Button>
            </details>
            <label className="field">
              <span>Preparation notes (optional)</span>
              <textarea
                aria-label="Preparation notes (optional)"
                rows={3}
                maxLength={4000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            {source && (
              <p className="field-hint">
                Editing revision {source.revision.number}. Existing ingredient
                snapshots stay fixed; to use updated source data, remove and
                select that ingredient again.
              </p>
            )}
          </div>
          <aside className="recipe-preview-panel">
            <h3>Nutrition preview</h3>
            {math ? (
              <RecipeNutrition math={math} />
            ) : (
              <p role="status" className="field-hint">
                {previewError}
              </p>
            )}
          </aside>
          <div className="recipe-editor-footer">
            {error && (
              <p role="alert" className="error-notice">
                {error}
              </p>
            )}
            <p className="field-hint">
              No preset dish values or cooking-loss estimates. Yield accounts
              for the measured final weight. Saving a recipe does not log
              intake.
            </p>
            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={close}
              >
                Cancel recipe edit
              </Button>
              <Button type="submit" disabled={busy}>
                {busy
                  ? 'Saving…'
                  : source
                    ? 'Save recipe revision'
                    : 'Save recipe'}
              </Button>
            </div>
          </div>
        </form>
        <Dialog open={discard} onOpenChange={setDiscard}>
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              document
                .querySelector<HTMLInputElement>('.recipe-editor-dialog input')
                ?.focus();
            }}
          >
            <DialogTitle>Discard recipe changes?</DialogTitle>
            <DialogDescription>
              Your saved recipe and diary remain unchanged. Unsaved ingredients
              and weights will be discarded.
            </DialogDescription>
            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDiscard(false)}
              >
                Keep editing recipe
              </Button>
              <Button type="button" onClick={onClose}>
                Discard recipe changes
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
