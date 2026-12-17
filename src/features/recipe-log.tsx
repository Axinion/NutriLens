import { useState } from 'react';
import type { FormEvent } from 'react';
import { useDiary } from '@/app/diary-context';
import { usePreferences } from '@/app/preferences-context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';
import { diaryRepository } from '@/data/diary-repository';
import type { RecipeRevision } from '@/data/recipe-models';
import type { RecipeDiaryEntry } from '@/data/recipe-diary-model';
import { meals } from '@/data/entry-values';
import type { Meal } from '@/data/entry-values';
import { calculateRecipe, scaleRecipeAmounts } from '@/domain/recipes';
import type { Nutrients } from '@/data/models';
import { nutrientIds, registry } from '@/data/models';
import { displayNutrient } from '@/domain/nutrients';

export function RecipeLogForm({
  recipe,
  entry,
  initialGrams,
  meal = 'breakfast',
  onSaved,
}: {
  recipe: RecipeRevision;
  entry?: RecipeDiaryEntry;
  initialGrams?: number;
  meal?: Meal;
  onSaved: () => void;
}) {
  const { date, setDate, busy, run } = useDiary(),
    { preferences } = usePreferences(),
    math = calculateRecipe(recipe);
  const initialServing = entry
    ? entry.portionSnapshot !== null
    : initialGrams === undefined && math.servingGrams !== null;
  const [mode, setMode] = useState(initialServing ? 'servings' : 'grams'),
    [quantity, setQuantity] = useState(
      String(
        entry?.portionSnapshot?.quantity ??
          entry?.grams ??
          (initialServing ? 1 : (initialGrams ?? 100)),
      ),
    ),
    [day, setDay] = useState(entry?.localDate ?? date),
    [selectedMeal, setMeal] = useState<Meal>(entry?.meal ?? meal),
    [error, setError] = useState('');
  const grams =
    Number(quantity) * (mode === 'servings' ? (math.servingGrams ?? NaN) : 1);
  let preview: Nutrients | null = null;
  try {
    preview = scaleRecipeAmounts(
      math.knownTotals,
      grams,
      recipe.finalYieldGrams,
    );
  } catch {
    /* Invalid quantities cannot be confirmed. */
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!preview) return;
    const destination = {
      localDate: day,
      meal: selectedMeal,
      grams,
      portionSnapshot:
        mode === 'servings' && math.servingGrams !== null
          ? {
              id: `recipe-serving:${recipe.id}`,
              label: '1 recipe serving',
              grams: math.servingGrams,
              quantity: Number(quantity),
            }
          : null,
    };
    if (
      await run(() =>
        entry
          ? diaryRepository.edit(entry, destination)
          : diaryRepository.addRecipe(recipe, destination),
      )
    ) {
      setDate(day);
      onSaved();
    } else
      setError(
        'Recipe portion was not saved. Check the diary notice; close and reopen if another tab changed it.',
      );
  }
  return (
    <form className="diary-entry-form" onSubmit={submit}>
      <p className="field-hint">
        Recipe revision {recipe.number} · {recipe.id}. Logging uses these saved
        ingredients and measured yield, even if the recipe is later changed or
        deleted.
      </p>
      <div className="form-grid">
        <label className="field">
          <span>Entry date</span>
          <input
            aria-label="Entry date"
            type="date"
            required
            min="1900-01-01"
            max="2100-12-31"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Meal</span>
          <select
            aria-label="Meal"
            value={selectedMeal}
            onChange={(e) => setMeal(e.target.value as Meal)}
          >
            {meals.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Recipe portion unit</span>
          <select
            aria-label="Recipe portion unit"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setQuantity(e.target.value === 'grams' ? '100' : '1');
            }}
          >
            <option value="grams">Grams</option>
            {math.servingGrams !== null && (
              <option value="servings">
                Recipe servings (
                {new Intl.NumberFormat('en-US', {
                  maximumFractionDigits: 2,
                }).format(math.servingGrams)}{' '}
                g each)
              </option>
            )}
          </select>
        </label>
        <label className="field">
          <span>
            {mode === 'grams'
              ? 'Recipe weight (g)'
              : 'Number of recipe servings'}
          </span>
          <input
            aria-label={
              mode === 'grams'
                ? 'Recipe weight (g)'
                : 'Number of recipe servings'
            }
            type="number"
            required
            min="0.001"
            max="100000"
            step="any"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>
      </div>
      <p className="field-hint">
        {preview
          ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(grams)} g portion`
          : 'Enter a positive portion up to 100,000 g.'}{' '}
        Unknown ingredient nutrients stay unknown. Known subtotals remain
        labeled in the diary.
      </p>
      {preview && (
        <details className="entry-preview">
          <summary>Preview recorded recipe nutrients</summary>
          <dl>
            {nutrientIds
              .filter((id) => preferences.showCalories || id !== '1008')
              .map((id) => (
                <div key={id}>
                  <dt>{registry[id].label}</dt>
                  <dd>
                    {displayNutrient(id, preview[id])}
                    {preview[id] !== null && math.coverage[id] < 0.999999
                      ? ' (known subtotal)'
                      : ''}
                  </dd>
                </div>
              ))}
          </dl>
        </details>
      )}
      {error && (
        <p role="alert" className="error-notice">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || !preview}>
        {busy ? 'Saving…' : entry ? 'Save entry changes' : 'Confirm recipe log'}
      </Button>
    </form>
  );
}
export function RecipeLogButton({
  recipe,
  initialGrams,
  meal,
  label = 'Log recipe portion',
}: {
  recipe: RecipeRevision;
  initialGrams?: number;
  meal?: Meal;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button">{label}</Button>
      </DialogTrigger>
      <DialogContent className="diary-log-dialog">
        <DialogTitle>Log {recipe.name}</DialogTitle>
        <DialogDescription>
          Confirm a measured portion, date and meal. This appends a saved recipe
          snapshot to your diary.
        </DialogDescription>
        <RecipeLogForm
          recipe={recipe}
          {...(initialGrams === undefined ? {} : { initialGrams })}
          {...(meal === undefined ? {} : { meal })}
          onSaved={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
