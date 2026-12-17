import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Food, NutrientId } from '@/data/models';
import { nutrientIds, registry } from '@/data/models';
import { buildCustomFood, foodsRepository } from '@/data/food-repository';
import { Button } from '@/components/ui/button';

export function CustomFoodForm({
  food,
  onSaved,
}: {
  food?: Food;
  onSaved: (food: Food) => void;
}) {
  const [basis, setBasis] = useState<'per100g' | 'perServing' | 'per100ml'>(
    food?.originalLabel?.basis ?? 'per100g',
  );
  const [error, setError] = useState(''),
    [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const form = new FormData(event.currentTarget);
      const values: Record<string, { value: string; unit: string }> = {};
      for (const id of nutrientIds)
        values[id] = {
          value: String(form.get(`nutrient-${id}`) ?? ''),
          unit: String(form.get(`unit-${id}`) ?? registry[id].unit),
        };
      const saved = buildCustomFood({
        ...(food ? { id: food.id } : {}),
        name: String(form.get('name')),
        brand: String(form.get('brand') ?? ''),
        category: String(form.get('category') ?? ''),
        basis,
        basisGrams: Number(form.get('basisGrams') ?? 100),
        values,
      });
      await foodsRepository.saveCustom(saved);
      onSaved(saved);
    } catch (failure) {
      setError(
        failure instanceof Error && !failure.message.startsWith('[')
          ? failure.message
          : 'Check the name, basis, and nutrient values. Values must fit the canonical per-100g units; blanks stay unknown.',
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="custom-food-form" onSubmit={submit}>
      <p className="field-hint">
        Use the nutrition label you have. This is user-entered data, separate
        from verified USDA records. Leave unknown nutrients blank; enter 0 only
        for a known zero.
      </p>
      <label className="field">
        <span>Food name</span>
        <input name="name" required maxLength={500} defaultValue={food?.name} />
      </label>
      <div className="form-grid">
        <label className="field">
          <span>Brand (optional)</span>
          <input
            name="brand"
            maxLength={200}
            defaultValue={food?.brand ?? ''}
          />
        </label>
        <label className="field">
          <span>Category (optional)</span>
          <input
            name="category"
            maxLength={200}
            defaultValue={
              food?.category === 'Custom foods' ? '' : food?.category
            }
          />
        </label>
      </div>
      <label className="field">
        <span>Nutrition label basis</span>
        <select
          aria-label="Nutrition label basis"
          value={basis}
          onChange={(event) => setBasis(event.target.value as typeof basis)}
        >
          <option value="per100g">Per 100 g</option>
          <option value="perServing">Per serving with known gram weight</option>
          <option value="per100ml">
            Per 100 mL with documented gram weight
          </option>
        </select>
      </label>
      {basis !== 'per100g' && (
        <label className="field">
          <span>
            {basis === 'per100ml'
              ? 'Documented weight of 100 mL (g)'
              : 'Weight of one label serving (g)'}
          </span>
          <input
            aria-label={
              basis === 'per100ml'
                ? 'Documented weight of 100 mL (g)'
                : 'Weight of one label serving (g)'
            }
            name="basisGrams"
            required
            type="number"
            min="0.001"
            max="100000"
            step="any"
            defaultValue={food?.originalLabel?.basisGrams}
          />
          <small className="field-hint">
            No density is assumed. Without a documented gram equivalent, use a
            mass-based label instead.
          </small>
        </label>
      )}
      <h3>Nutrition on that label basis</h3>
      <div className="manual-nutrients">
        {nutrientIds.map((id: NutrientId) => (
          <div className="manual-nutrient" key={id}>
            <label className="field">
              <span>{registry[id].label}</span>
              <input
                name={`nutrient-${id}`}
                type="number"
                min="0"
                max="100000000"
                step="any"
                inputMode="decimal"
                defaultValue={food?.originalLabel?.nutrients[id] ?? ''}
              />
            </label>
            <label className="field nutrient-unit">
              <span className="sr-only">{registry[id].label} unit</span>
              <select name={`unit-${id}`} defaultValue={registry[id].unit}>
                {(id === '1008' ? ['kcal', 'kJ'] : ['g', 'mg', 'mcg']).map(
                  (unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
        ))}
      </div>
      <p className="field-hint">
        Total sugars and added sugars are separate. Enter sodium, not salt.
        Custom food notes cannot establish dietary or allergy safety.
      </p>
      {error && (
        <p role="alert" className="error-notice">
          {error}
        </p>
      )}
      <Button type="submit" disabled={saving}>
        {saving ? 'Saving…' : food ? 'Save food changes' : 'Save custom food'}
      </Button>
    </form>
  );
}
