import { useState } from 'react';
import type { FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/database';
import type { Food } from '@/data/models';
import { foodReviewSchema, type FoodReview } from '@/data/coach-models';
import { removeFoodReview, saveFoodReview } from '@/data/coach-repository';
import { sameFood } from '@/domain/recommendations';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';

export const splitTerms = (value: string) => [
  ...new Set(
    value
      .split(/[,;\n]/)
      .map((term) => term.trim())
      .filter(Boolean),
  ),
];
export function FoodReviewEditor({
  food,
  onClose,
}: {
  food: Food;
  onClose: () => void;
}) {
  const record = useLiveQuery(async () => {
    try {
      const stored = await db.foodReviews.get(food.id);
      return {
        value: stored ? foodReviewSchema.parse(stored) : null,
        error: '',
      };
    } catch {
      return {
        value: null,
        error:
          'Your food review could not be read. The stored copy is preserved. Close this dialog and retry; unsupported records need recovery before editing.',
      };
    }
  }, [food.id]);
  if (record === undefined)
    return (
      <>
        <DialogTitle>Food evidence</DialogTitle>
        <DialogDescription>Reading your local review…</DialogDescription>
      </>
    );
  if (record.error)
    return (
      <>
        <DialogTitle>Food evidence unavailable</DialogTitle>
        <DialogDescription>
          Existing food and review records are preserved.
        </DialogDescription>
        <p className="error-notice" role="alert">
          {record.error}
        </p>
        <Button variant="outline" onClick={onClose}>
          Close evidence review
        </Button>
      </>
    );
  return (
    <ReviewForm
      key={record.value?.revision ?? food.id}
      food={food}
      previous={record.value}
      onClose={onClose}
    />
  );
}
function ReviewForm({
  food,
  previous,
  onClose,
}: {
  food: Food;
  previous: FoodReview | null;
  onClose: () => void;
}) {
  const fresh =
    previous && sameFood(previous.foodSnapshot, food) ? previous : null;
  const [diet, setDiet] = useState<FoodReview['diet']>(
    fresh?.diet ?? 'unknown',
  );
  const [allergensKnown, setAllergensKnown] = useState(
      fresh?.allergensKnown ?? false,
    ),
    [ingredientsKnown, setIngredientsKnown] = useState(
      fresh?.ingredientsKnown ?? false,
    );
  const [allergens, setAllergens] = useState(fresh?.allergens.join(', ') ?? ''),
    [ingredients, setIngredients] = useState(
      fresh?.ingredients.join(', ') ?? '',
    ),
    [source, setSource] = useState(fresh?.source ?? '');
  const [portionLabel, setPortionLabel] = useState(fresh?.portion?.label ?? ''),
    [portionGrams, setPortionGrams] = useState(
      fresh?.portion?.grams.toString() ?? '',
    );
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const value = foodReviewSchema.parse({
        foodId: food.id,
        revision: previous?.revision ?? crypto.randomUUID(),
        foodSnapshot: food,
        diet,
        allergensKnown,
        allergens: allergensKnown ? splitTerms(allergens) : [],
        ingredientsKnown,
        ingredients: ingredientsKnown ? splitTerms(ingredients) : [],
        portion:
          portionLabel || portionGrams
            ? { label: portionLabel, grams: Number(portionGrams) }
            : null,
        source,
        updatedAt: new Date().toISOString(),
      });
      await saveFoodReview(value, previous?.revision ?? null);
      onClose();
    } catch (failure) {
      setError(
        failure instanceof Error && !('issues' in failure)
          ? failure.message
          : 'Record your reviewed source, valid evidence lists and a measured portion between 0.1 and 500 g, or leave both portion fields blank.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <DialogTitle>Review food evidence</DialogTitle>
      <DialogDescription>
        {food.name}. These are your source-backed notes, kept separately from
        USDA nutrition. Never infer suitability from a name.
      </DialogDescription>
      {previous && !fresh && (
        <p className="error-notice">
          The source changed. Old evidence is inactive; review the current food
          before saving new evidence.
        </p>
      )}
      <form onSubmit={submit} className="coach-form">
        <label className="field">
          <span>Reviewed dietary suitability</span>
          <select
            value={diet}
            onChange={(event) =>
              setDiet(event.target.value as FoodReview['diet'])
            }
          >
            <option value="unknown">Unknown</option>
            <option value="vegan">Vegan, supported by reviewed evidence</option>
            <option value="vegetarian">
              Vegetarian, supported by reviewed evidence
            </option>
            <option value="nonvegetarian">Not vegetarian</option>
          </select>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={allergensKnown}
            onChange={(event) => setAllergensKnown(event.target.checked)}
          />
          <span>
            <strong>I reviewed the declared allergen information</strong>
            <small>
              An empty list means none declared in that source, not allergy
              safety or absence of cross-contact.
            </small>
          </span>
        </label>
        {allergensKnown && (
          <label className="field">
            <span>Declared allergens (comma-separated)</span>
            <textarea
              value={allergens}
              maxLength={4000}
              rows={2}
              onChange={(event) => setAllergens(event.target.value)}
            />
          </label>
        )}
        <label className="check-row">
          <input
            type="checkbox"
            checked={ingredientsKnown}
            onChange={(event) => setIngredientsKnown(event.target.checked)}
          />
          <span>
            <strong>I reviewed the complete ingredient information</strong>
            <small>
              Record ingredients and relevant aliases from the actual
              label/source. No recipe ingredients are guessed.
            </small>
          </span>
        </label>
        {ingredientsKnown && (
          <label className="field">
            <span>Reviewed ingredients (comma-separated)</span>
            <textarea
              value={ingredients}
              maxLength={4000}
              rows={3}
              onChange={(event) => setIngredients(event.target.value)}
            />
          </label>
        )}
        <div className="form-grid">
          <label className="field">
            <span>Measured portion label (optional)</span>
            <input
              value={portionLabel}
              maxLength={120}
              onChange={(event) => setPortionLabel(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Measured portion grams (optional)</span>
            <input
              type="number"
              min="0.1"
              max="500"
              step="any"
              value={portionGrams}
              onChange={(event) => setPortionGrams(event.target.value)}
            />
          </label>
        </div>
        <label className="field">
          <span>Reviewed evidence source / notes</span>
          <textarea
            value={source}
            maxLength={1000}
            rows={3}
            onChange={(event) => setSource(event.target.value)}
            placeholder="Label edition, manufacturer statement, or source you actually reviewed"
          />
        </label>
        <p className="field-hint">
          Required whenever you mark evidence known or record a portion. No
          external page is fetched. Reviews expire for ranking when the food
          snapshot changes. Independently check labels and cross-contact; this
          tool cannot establish allergy safety.
        </p>
        {error && (
          <p className="error-notice" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel review
          </Button>
          {previous && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await removeFoodReview(previous);
                  onClose();
                } catch (failure) {
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : 'Review could not be removed.',
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              Remove local review
            </Button>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save food evidence'}
          </Button>
        </div>
      </form>
    </>
  );
}
