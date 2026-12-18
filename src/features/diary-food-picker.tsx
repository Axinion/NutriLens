import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '@/data/database';
import { stripStorage, usageMap } from '@/data/food-repository';
import type { Food } from '@/data/models';
import { defaultSearch } from '@/data/search';
import { useFoodSearch } from './use-food-search';
import { Button } from '@/components/ui/button';

export function DiaryFoodPicker({
  onPick,
  onLeave,
  purpose = 'diary',
  catalogLink = true,
}: {
  onPick: (food: Food, grams: number) => void;
  onLeave: () => void;
  purpose?: 'diary' | 'ingredient' | 'coach';
  catalogLink?: boolean;
}) {
  const records = useLiveQuery(() => db.foods.toArray(), []),
    uses = useLiveQuery(() => db.foodUsage.toArray(), []);
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('all');
  const usage = useMemo(() => usageMap(uses ?? []), [uses]);
  const foods = useMemo(
    () =>
      (records ?? []).filter((food) =>
        filter === 'favorites'
          ? usage[food.id]?.favorite
          : filter === 'recent'
            ? usage[food.id]?.lastLoggedAt
            : true,
      ),
    [records, filter, usage],
  );
  const documents = useMemo(
    () =>
      foods.map(
        ({ id, name, aliases, brand, category, dataset, preparation }) => ({
          id,
          name,
          aliases,
          brand,
          category,
          dataset,
          preparation,
        }),
      ),
    [foods],
  );
  const params = useMemo(() => ({ ...defaultSearch, query }), [query]);
  const result = useFoodSearch(documents, params, usage),
    byId = useMemo(
      () => new Map(foods.map((food) => [food.id, food])),
      [foods],
    );
  return (
    <div className="diary-food-picker">
      <label className="field">
        <span>
          {purpose === 'coach'
            ? 'Find food for review or comparison'
            : purpose === 'ingredient'
              ? 'Find recipe ingredient'
              : 'Find food to log'}
        </span>
        <input
          type="search"
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
          aria-label={
            purpose === 'coach'
              ? 'Find food for review or comparison'
              : purpose === 'ingredient'
                ? 'Find recipe ingredient'
                : 'Find food to log'
          }
          value={query}
          maxLength={200}
          placeholder="Search your local foods…"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Choose food list</span>
        <select
          aria-label="Choose food list"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All local foods</option>
          <option value="favorites">Favorites</option>
          <option value="recent">Recently logged</option>
        </select>
      </label>
      <p role="status" className="field-hint">
        {records === undefined || result.loading
          ? 'Searching local foods…'
          : `${result.total.toLocaleString()} matching foods · first 20 shown`}
      </p>
      {result.error && <p role="alert">{result.error}</p>}
      <ul className="picker-results" aria-label="Foods to log">
        {result.ids.map((id) => {
          const food = byId.get(id);
          return food ? (
            <li key={id}>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  onPick(stripStorage(food), usage[id]?.usualGrams ?? 100)
                }
              >
                <span>
                  <strong>{food.name}</strong>
                  <small>
                    {food.provider === 'usda'
                      ? `USDA ${food.dataset}`
                      : 'Your label'}{' '}
                    · {food.category}
                  </small>
                </span>
                <span aria-hidden="true">＋</span>
              </Button>
            </li>
          ) : null;
        })}
      </ul>
      {!result.loading && result.total === 0 && (
        <p className="field-hint">
          No matching local food. Install a verified pack or create a food from
          your real label in Food Search.
        </p>
      )}
      {catalogLink && (
        <Button asChild variant="outline">
          <Link to="/search" onClick={onLeave}>
            Open food catalog
          </Link>
        </Button>
      )}
    </div>
  );
}
