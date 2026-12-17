import { usePreferences } from '@/app/preferences-context';
import { nutrientIds, registry } from '@/data/models';
import { displayNutrient } from '@/domain/nutrients';
import type { calculateRecipe } from '@/domain/recipes';
export function RecipeNutrition({
  math,
}: {
  math: ReturnType<typeof calculateRecipe>;
}) {
  const { preferences } = usePreferences();
  return (
    <div className="recipe-nutrition">
      <p className="field-hint">
        Known ingredient contributions only. Missing values are not zero.
        Cooking retention is approximate; no retention factors or macro energy
        estimates are invented.
      </p>
      <div
        className="nutrient-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Recipe nutrition, scroll for all columns"
      >
        <table className="nutrient-table">
          <caption>Calculated recipe nutrition</caption>
          <thead>
            <tr>
              <th scope="col">Nutrient</th>
              <th scope="col">Whole recipe</th>
              <th scope="col">Per 100 g</th>
              <th scope="col">Per serving</th>
              <th scope="col">Known ingredient mass</th>
            </tr>
          </thead>
          <tbody>
            {nutrientIds
              .filter((id) => preferences.showCalories || id !== '1008')
              .map((id) => (
                <tr key={id}>
                  <th scope="row">{registry[id].label}</th>
                  <td>
                    {displayNutrient(id, math.knownTotals[id])}
                    {math.knownTotals[id] !== null &&
                    math.coverage[id] < 0.999999
                      ? ' (known subtotal)'
                      : ''}
                  </td>
                  <td>
                    {displayNutrient(id, math.knownPer100g[id])}
                    {math.knownPer100g[id] !== null &&
                    math.coverage[id] < 0.999999
                      ? ' (known subtotal)'
                      : ''}
                  </td>
                  <td>
                    {math.knownPerServing === null
                      ? 'Set a serving count'
                      : displayNutrient(id, math.knownPerServing[id])}
                    {math.knownPerServing !== null &&
                    math.knownPerServing[id] !== null &&
                    math.coverage[id] < 0.999999
                      ? ' (known subtotal)'
                      : ''}
                  </td>
                  <td>{Math.round(math.coverage[id] * 100)}%</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="field-hint">
        Coverage is the share of input ingredient mass with known data, not
        clinical confidence. It does not measure nutrient retention.{' '}
        {math.servingGrams === null
          ? 'Serving size is unset.'
          : `One serving is ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(math.servingGrams)} g of measured cooked yield.`}
      </p>
    </div>
  );
}
