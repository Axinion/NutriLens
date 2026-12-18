import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Database,
  Filter,
  Plus,
  Search,
  Star,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { db } from '@/data/database';
import { recordView, usageMap } from '@/data/food-repository';
import type { Food, StoredFood, FoodUsage } from '@/data/models';
import { defaultSearch } from '@/data/search';
import type { SearchParams } from '@/data/search';
import { usePreferences } from '@/app/preferences-context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { displayNutrient } from '@/domain/nutrients';
import { CatalogManager } from './catalog-manager';
import { useFoodSearch } from './use-food-search';
import { FoodDetail } from './food-detail';
import { CustomFoodForm } from './custom-food-form';

const EMPTY_FOODS: StoredFood[] = [];
const EMPTY_USAGE: FoodUsage[] = [];
export function FoodSearchPage() {
  const records = useLiveQuery(() => db.foods.toArray(), [], EMPTY_FOODS);
  const useRecords = useLiveQuery(
    () => db.foodUsage.toArray(),
    [],
    EMPTY_USAGE,
  );
  const installed = useLiveQuery(() => db.catalogs.toArray(), [], []);
  const foods = records ?? EMPTY_FOODS;
  const usage = useMemo(() => usageMap(useRecords ?? []), [useRecords]);
  const [params, setParams] = useState<SearchParams>({ ...defaultSearch });
  const [selected, setSelected] = useState<string | null>(() =>
      new URLSearchParams(window.location.search).get('food'),
    ),
    [editor, setEditor] = useState<Food | 'new' | null>(null);
  const [notice, setNotice] = useState('');
  const { preferences } = usePreferences();
  const trigger = useRef<HTMLElement | null>(null),
    searchRef = useRef<HTMLInputElement>(null);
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
  const search = useFoodSearch(documents, params, usage);
  const byId = useMemo(
    () => new Map(foods.map((food) => [food.id, food])),
    [foods],
  );
  const categories = useMemo(
    () => [...new Set(foods.map((food) => food.category))].sort(),
    [foods],
  );
  const update = (patch: Partial<SearchParams>) =>
    setParams((old) => ({ ...old, ...patch, page: 1 }));
  async function open(id: string) {
    trigger.current = document.activeElement as HTMLElement;
    setSelected(id);
    try {
      await recordView(id);
    } catch {
      setNotice(
        'Food details opened, but recently viewed status could not be saved.',
      );
    }
  }
  function saved(food: Food) {
    setEditor(null);
    setSelected(food.id);
    setNotice('Custom food saved on this device.');
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">KNOW WHAT’S IN YOUR FOOD</span>
          <h1>Food Search</h1>
          <p>Verified sources. Clear portions. All kept local.</p>
        </div>
        <Button
          onClick={() => {
            trigger.current = document.activeElement as HTMLElement;
            setEditor('new');
          }}
        >
          <Plus size={17} aria-hidden="true" />
          Create custom food
        </Button>
      </div>
      {!installed.length && <CatalogManager />}
      <section
        className="card food-search-panel"
        aria-label="Local food search"
        data-search-ms={search.milliseconds}
        data-index-ms={search.indexMilliseconds}
        data-result-query={search.completedQuery}
        data-searching={String(search.loading)}
      >
        <div className="search-toolbar">
          <label className="search-field">
            <Search size={20} aria-hidden="true" />
            <span className="sr-only">Search local foods</span>
            <input
              ref={searchRef}
              type="search"
              maxLength={200}
              value={params.query}
              onChange={(event) => update({ query: event.target.value })}
              placeholder="Try chickpeas, cooked rice, or an ingredient…"
            />
          </label>
          <Button variant="ghost" asChild>
            <Link to="/settings">
              <Database size={16} aria-hidden="true" />
              Catalog packs
            </Link>
          </Button>
        </div>
        <div className="search-filters">
          <label className="field">
            <span>Source</span>
            <select
              aria-label="Source"
              value={params.dataset}
              onChange={(event) => update({ dataset: event.target.value })}
            >
              <option value="">All installed sources</option>
              <option value="foundation">USDA Foundation</option>
              <option value="sr-legacy">USDA SR Legacy</option>
              <option value="fndds">USDA FNDDS</option>
              <option value="custom">My custom foods</option>
            </select>
          </label>
          <label className="field">
            <span>Category</span>
            <select
              aria-label="Category"
              value={params.category}
              onChange={(event) => update({ category: event.target.value })}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Brand</span>
            <input
              value={params.brand}
              maxLength={100}
              placeholder="Any brand"
              onChange={(event) => update({ brand: event.target.value })}
            />
          </label>
          <label className="check-row favorite-filter">
            <input
              type="checkbox"
              checked={params.favoritesOnly}
              onChange={(event) =>
                update({ favoritesOnly: event.target.checked })
              }
            />
            <span>Favorites only</span>
          </label>
          <Button
            variant="ghost"
            aria-label="Clear food filters"
            onClick={() => setParams({ ...defaultSearch })}
          >
            <Filter size={16} aria-hidden="true" />
            Reset
          </Button>
        </div>
        <div className="search-results-heading">
          <p role="status" aria-live="polite">
            {search.error
              ? 'Search needs attention.'
              : search.loading
                ? 'Searching your local catalog…'
                : `${search.total.toLocaleString()} foods found · ${foods.length.toLocaleString()} available on this device`}
          </p>
          <span className="field-hint">
            Per 100 g · unknown stays unavailable
          </span>
        </div>
        {search.error && (
          <p role="alert" className="error-notice">
            {search.error}{' '}
            <Button variant="outline" onClick={() => window.location.reload()}>
              Reload search
            </Button>
          </p>
        )}
        {!search.loading && !search.error && search.ids.length === 0 && (
          <div className="search-empty">
            <Search size={29} aria-hidden="true" />
            <h2>
              {foods.length
                ? 'No matching foods here yet.'
                : 'Start with a local catalog or your label.'}
            </h2>
            <p>
              {foods.length
                ? 'Try fewer words, check raw versus cooked, or reset your filters. The catalog has defined coverage, not every food worldwide.'
                : 'Install a USDA pack above, or create a custom food with known nutrition. No internet food lookup is used.'}
            </p>
            <Button
              variant="outline"
              onClick={() => setParams({ ...defaultSearch })}
            >
              Reset search
            </Button>
          </div>
        )}
        <ul className="food-results" aria-label="Food search results">
          {search.ids.map((id) => {
            const food = byId.get(id);
            return food ? (
              <li key={id}>
                <button className="food-result" onClick={() => void open(id)}>
                  <span className="food-result-icon">
                    <Database size={19} aria-hidden="true" />
                  </span>
                  <span className="food-result-text">
                    <strong>{food.name}</strong>
                    <small>
                      {food.brand ? `${food.brand} · ` : ''}
                      {food.provider === 'usda'
                        ? `USDA ${food.dataset}`
                        : 'Your label'}{' '}
                      · {food.category}
                    </small>
                    <span className="food-result-nutrients">
                      Protein {displayNutrient('1003', food.nutrients['1003'])}{' '}
                      · Fiber {displayNutrient('1079', food.nutrients['1079'])}
                      {preferences.showCalories
                        ? ` · Energy ${displayNutrient('1008', food.nutrients['1008'])}`
                        : ''}
                    </span>
                  </span>
                  {usage[id]?.favorite && (
                    <Star
                      size={16}
                      className="favorite-star"
                      aria-label="Favorite"
                      fill="currentColor"
                    />
                  )}
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ) : null;
          })}
        </ul>
        {search.total > params.pageSize && (
          <div className="search-pagination">
            <Button
              variant="outline"
              disabled={params.page <= 1 || search.loading}
              onClick={() =>
                setParams((old) => ({ ...old, page: old.page - 1 }))
              }
            >
              <ChevronLeft size={16} aria-hidden="true" />
              Previous
            </Button>
            <span>
              Page {params.page} of {Math.ceil(search.total / params.pageSize)}
            </span>
            <Button
              variant="outline"
              disabled={
                params.page * params.pageSize >= search.total || search.loading
              }
              onClick={() =>
                setParams((old) => ({ ...old, page: old.page + 1 }))
              }
            >
              Next
              <ChevronRight size={16} aria-hidden="true" />
            </Button>
          </div>
        )}
      </section>
      <p className="search-footnote">
        Favorites and recently viewed foods influence ranking. Dietary
        exclusions are saved preferences; allergy and diet filtering are not
        implemented in this phase. Always verify labels independently.
      </p>
      {notice && (
        <p role="status" className="catalog-status">
          {notice}
        </p>
      )}
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          className="food-detail-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (trigger.current?.isConnected) trigger.current.focus();
            else searchRef.current?.focus();
          }}
        >
          {selected && (
            <FoodDetail
              key={selected}
              id={selected}
              onEdit={setEditor}
              onDeleted={() => {
                setSelected(null);
                setNotice(
                  'Custom food deleted. Historical snapshots are preserved.',
                );
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
      >
        <DialogContent className="custom-food-dialog">
          <DialogTitle>
            {editor === 'new'
              ? 'Create a custom food'
              : 'Edit your custom food'}
          </DialogTitle>
          <DialogDescription>
            Use real label information and its stated basis. No nutrient values
            are guessed.
          </DialogDescription>
          {editor && (
            <CustomFoodForm
              {...(editor === 'new' ? {} : { food: editor })}
              onSaved={saved}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
