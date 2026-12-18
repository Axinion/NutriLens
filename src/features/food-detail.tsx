import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Star, Trash2 } from 'lucide-react';
import { db } from '@/data/database';
import { nutrientIds, registry } from '@/data/models';
import {
  foodsRepository,
  stripStorage,
  toggleFavorite,
} from '@/data/food-repository';
import type { Food } from '@/data/models';
import { displayNutrient, scaleNutrients } from '@/domain/nutrients';
import { usePreferences } from '@/app/preferences-context';
import { AddFoodButton } from '@/components/add-food';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

export function FoodDetail({
  id,
  onEdit,
  onDeleted,
}: {
  id: string;
  onEdit: (food: Food) => void;
  onDeleted: () => void;
}) {
  const food = useLiveQuery(() => db.foods.get(id), [id]);
  const usage = useLiveQuery(() => db.foodUsage.get(id), [id]);
  const { preferences } = usePreferences();
  const [mode, setMode] = useState('grams'),
    [quantity, setQuantity] = useState('100');
  const [error, setError] = useState(''),
    [deleting, setDeleting] = useState(false);
  if (!food)
    return (
      <>
        <DialogTitle>Food details</DialogTitle>
        <DialogDescription>
          This food is loading or has been removed from the local catalog. Close
          this dialog to refresh your search.
        </DialogDescription>
      </>
    );
  const portion = food.portions.find((item) => item.id === mode);
  const grams =
    Number(quantity) * (mode === 'grams' ? 1 : (portion?.grams ?? NaN));
  let preview = null;
  try {
    preview = scaleNutrients(food.nutrients, grams);
  } catch {
    /* Validation is shown instead of a misleading preview. */
  }
  const fields = nutrientIds.filter(
    (key) => preferences.showCalories || key !== '1008',
  );
  return (
    <>
      <div className="food-detail-kicker">
        <span className="status-tag">
          {food.provider === 'usda'
            ? `USDA · ${food.dataset}`
            : 'User-entered label'}
        </span>
        <span className="field-hint">{food.release.slice(0, 10)}</span>
      </div>
      <DialogTitle>{food.name}</DialogTitle>
      <DialogDescription>
        {food.category}
        {food.brand ? ` · ${food.brand}` : ''}. Values are per 100 g edible
        portion. Quantities below are a preview, not a diary entry.
      </DialogDescription>
      <div className="detail-actions">
        <Button
          variant="outline"
          aria-pressed={usage?.favorite ?? false}
          onClick={async () => {
            try {
              await toggleFavorite(id);
            } catch {
              setError('Your favorite could not be saved.');
            }
          }}
        >
          <Star
            size={16}
            fill={usage?.favorite ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          {usage?.favorite ? 'Favorited' : 'Favorite food'}
        </Button>
        {food.provider === 'custom' && (
          <>
            <Button variant="ghost" onClick={() => onEdit(stripStorage(food))}>
              <Pencil size={16} aria-hidden="true" />
              Edit custom food
            </Button>
            <Button variant="ghost" onClick={() => setDeleting(true)}>
              <Trash2 size={16} aria-hidden="true" />
              Delete custom food
            </Button>
          </>
        )}
      </div>
      <div className="coach-detail-links">
        <Button variant="outline" asChild>
          <Link to={`/coach?review=${encodeURIComponent(food.id)}`}>
            Review diet & allergen evidence
          </Link>
        </Button>
        {preview && (
          <Button variant="outline" asChild>
            <Link
              to={`/coach?compare=${encodeURIComponent(food.id)}&grams=${grams}&anchor=${encodeURIComponent(mode === 'grams' ? '' : mode)}`}
            >
              Compare food alternatives
            </Link>
          </Button>
        )}
      </div>
      <div className="portion-selector">
        <label className="field">
          <span>Portion unit</span>
          <select
            aria-label="Portion unit"
            value={mode}
            onChange={(event) => {
              setMode(event.target.value);
              setQuantity(event.target.value === 'grams' ? '100' : '1');
            }}
          >
            <option value="grams">Grams</option>
            {food.portions
              .filter((item) => item.grams !== null)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label} ({item.grams} g)
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>{mode === 'grams' ? 'Weight (g)' : 'Number of portions'}</span>
          <input
            type="number"
            min="0.001"
            max="100000"
            step="any"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
      </div>
      <p className="field-hint">
        {preview
          ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(grams)} g preview · ${Object.values(food.nutrients).filter((value) => value !== null).length} of ${nutrientIds.length} tracked nutrients known.`
          : 'Enter a positive, finite quantity up to 100,000 g.'}{' '}
        Only portions with documented gram weights are selectable.
      </p>
      {preview && (
        <div
          className="nutrient-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Nutrition table, scroll for all columns"
        >
          <table className="nutrient-table">
            <caption>Known nutrition and missing fields</caption>
            <thead>
              <tr>
                <th scope="col">Nutrient</th>
                <th scope="col">Per 100 g</th>
                <th scope="col">Your portion</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((key) => (
                <tr key={key}>
                  <th scope="row">{registry[key].label}</th>
                  <td>{displayNutrient(key, food.nutrients[key])}</td>
                  <td>{displayNutrient(key, preview[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="field-hint">
        Unavailable is different from a measured zero. No macro-based energy
        estimate is substituted.
      </p>
      <AddFoodButton
        food={stripStorage(food)}
        initialGrams={preview ? grams : 100}
        label="Log this food"
      />
      <details className="source-details">
        <summary>Source, basis & provenance</summary>
        <dl>
          <dt>Source ID</dt>
          <dd>{food.id}</dd>
          <dt>Source release</dt>
          <dd>{food.release}</dd>
          <dt>Publisher</dt>
          <dd>{food.provenance.publisher}</dd>
          <dt>Retrieved / entered</dt>
          <dd>{food.provenance.retrievedAt}</dd>
          {food.provenance.archiveSha256 && (
            <>
              <dt>Archive SHA-256</dt>
              <dd>{food.provenance.archiveSha256}</dd>
            </>
          )}
          {food.provenance.url && (
            <>
              <dt>Official archive URL</dt>
              <dd>{food.provenance.url}</dd>
            </>
          )}
          {food.originalLabel && (
            <>
              <dt>Original label basis</dt>
              <dd>
                {food.originalLabel.basis} · {food.originalLabel.basisGrams} g
              </dd>
            </>
          )}
        </dl>
        {food.provenance.notes.map((note) => (
          <p className="field-hint" key={note}>
            {note}
          </p>
        ))}
        <p className="field-hint">
          Catalog dietary and allergen evidence: unknown. Coach keeps any
          source-backed local review separately. A food name does not verify
          suitability or cross-contact safety.
        </p>
      </details>
      {error && (
        <p className="error-notice" role="alert">
          {error}
        </p>
      )}
      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent>
          <DialogTitle>Delete this custom food?</DialogTitle>
          <DialogDescription>
            This removes it from your local search and favorites. Existing
            nutrient snapshots are preserved.
          </DialogDescription>
          <div className="dialog-actions">
            <DialogClose asChild>
              <Button variant="outline">Keep food</Button>
            </DialogClose>
            <Button
              onClick={async () => {
                try {
                  await foodsRepository.removeCustom(id);
                  setDeleting(false);
                  onDeleted();
                } catch {
                  setError(
                    'This food could not be deleted. Your stored record is preserved.',
                  );
                  setDeleting(false);
                }
              }}
            >
              Delete food
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
