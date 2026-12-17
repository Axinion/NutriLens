import { useState } from 'react';
import type { FormEvent } from 'react';
import { useDiary } from '@/app/diary-context';
import { usePreferences } from '@/app/preferences-context';
import { diaryRepository } from '@/data/diary-repository';
import { meals } from '@/data/diary-models';
import type { DiaryEntry, Meal } from '@/data/diary-models';
import type { Food, Nutrients } from '@/data/models';
import { nutrientIds, registry } from '@/data/models';
import { displayNutrient, scaleNutrients } from '@/domain/nutrients';
import { Button } from '@/components/ui/button';

export function DiaryEntryForm({
  food,
  entry,
  meal = 'breakfast',
  initialGrams = 100,
  onSaved,
}: {
  food: Food;
  entry?: DiaryEntry;
  meal?: Meal;
  initialGrams?: number;
  onSaved: () => void;
}) {
  const { date, setDate, busy, run } = useDiary(),
    { preferences } = usePreferences();
  const [selectedDate, setSelectedDate] = useState(entry?.localDate ?? date),
    [selectedMeal, setMeal] = useState<Meal>(entry?.meal ?? meal);
  const [mode, setMode] = useState(entry?.portionSnapshot?.id ?? 'grams'),
    [quantity, setQuantity] = useState(
      String(entry?.portionSnapshot?.quantity ?? entry?.grams ?? initialGrams),
    ),
    [error, setError] = useState('');
  const portion = food.portions.find((item) => item.id === mode);
  const grams =
    Number(quantity) * (mode === 'grams' ? 1 : (portion?.grams ?? NaN));
  let preview: Nutrients | null = null;
  try {
    preview = scaleNutrients(food.nutrients, grams);
  } catch {
    /* Invalid quantities cannot be saved. */
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!preview) {
      setError('Enter a positive documented weight up to 100,000 g.');
      return;
    }
    const destination = {
      localDate: selectedDate,
      meal: selectedMeal,
      grams,
      portionSnapshot: portion?.grams
        ? {
            id: portion.id,
            label: portion.label,
            grams: portion.grams,
            quantity: Number(quantity),
          }
        : null,
    };
    const saved = await run(() =>
      entry
        ? diaryRepository.edit(entry, destination)
        : diaryRepository.add(food, destination),
    );
    if (saved) {
      setDate(selectedDate);
      onSaved();
    } else
      setError(
        'Entry was not saved. See the diary storage notice; close and reopen if another tab changed it.',
      );
  }
  return (
    <form onSubmit={submit} className="diary-entry-form">
      <p className="field-hint">
        {food.provider === 'usda' ? `USDA ${food.dataset}` : 'Your label'} ·{' '}
        {food.id} · release {food.release.slice(0, 10)}
        {entry ? ' · Editing the saved food snapshot' : ''}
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
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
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
                {value[0]!.toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Diary portion unit</span>
          <select
            aria-label="Diary portion unit"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setQuantity(e.target.value === 'grams' ? '100' : '1');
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
          <span>
            {mode === 'grams' ? 'Diary weight (g)' : 'Diary number of portions'}
          </span>
          <input
            aria-label={
              mode === 'grams' ? 'Diary weight (g)' : 'Diary number of portions'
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
          ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(grams)} g · nutrients saved as a snapshot`
          : 'Enter a valid positive quantity.'}
      </p>
      {preview && (
        <details className="entry-preview">
          <summary>Preview all recorded nutrients</summary>
          <dl>
            {nutrientIds
              .filter((id) => preferences.showCalories || id !== '1008')
              .map((id) => (
                <div key={id}>
                  <dt>{registry[id].label}</dt>
                  <dd>{displayNutrient(id, preview[id])}</dd>
                </div>
              ))}
          </dl>
        </details>
      )}
      <p className="field-hint">
        Unknown nutrients stay unavailable. An edit reopens a completed day.
        Quantities are saved only when you confirm below.
      </p>
      {error && (
        <p role="alert" className="error-notice">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || !preview}>
        {busy
          ? 'Saving…'
          : entry
            ? 'Save entry changes'
            : 'Confirm add to diary'}
      </Button>
    </form>
  );
}
