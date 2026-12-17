import MiniSearch from 'minisearch';
import type { FoodUsage, StoredFood } from './models';

export type SearchDocument = Pick<
  StoredFood,
  'id' | 'name' | 'aliases' | 'brand' | 'category' | 'dataset' | 'preparation'
>;
export type SearchParams = {
  query: string;
  dataset: string;
  category: string;
  brand: string;
  favoritesOnly: boolean;
  page: number;
  pageSize: number;
};
export const defaultSearch: SearchParams = {
  query: '',
  dataset: '',
  category: '',
  brand: '',
  favoritesOnly: false,
  page: 1,
  pageSize: 20,
};
export type SearchResponse = {
  ids: string[];
  total: number;
  milliseconds: number;
};
const fold = (value: string) =>
  value
    .toLocaleLowerCase('en-US')
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export class FoodSearchIndex {
  private search: MiniSearch;
  private documents: Map<string, SearchDocument>;
  constructor(foods: SearchDocument[]) {
    this.documents = new Map(foods.map((food) => [food.id, food]));
    this.search = new MiniSearch({
      fields: ['name', 'aliases', 'brand', 'category', 'preparation'],
      processTerm: fold,
      searchOptions: {
        prefix: true,
        fuzzy: (term) => (term.length >= 5 ? 0.3 : false),
        combineWith: 'AND',
        boost: { name: 5, aliases: 4, preparation: 3, brand: 2, category: 1 },
      },
    });
    this.search.addAll(
      foods.map((food) => ({
        ...food,
        aliases: food.aliases.join(' '),
        preparation: food.preparation.join(' '),
        brand: food.brand ?? '',
      })),
    );
  }
  query(
    params: SearchParams,
    usage: Record<string, FoodUsage> = {},
  ): SearchResponse {
    const start = performance.now();
    const query = params.query.trim().slice(0, 200),
      normalized = fold(query);
    const strictMatches = query
      ? this.search.search(query, { fuzzy: false })
      : [];
    const matches =
      query && strictMatches.length === 0
        ? this.search.search(query)
        : strictMatches;
    const candidates = query
      ? matches.map((result) => ({
          food: this.documents.get(String(result.id))!,
          score: result.score,
        }))
      : Array.from(this.documents.values()).map((food) => ({ food, score: 0 }));
    const filtered = candidates.filter(
      ({ food }) =>
        food &&
        (!params.dataset || food.dataset === params.dataset) &&
        (!params.category || food.category === params.category) &&
        (!params.brand.trim() ||
          fold(food.brand ?? '').includes(fold(params.brand))) &&
        (!params.favoritesOnly || usage[food.id]?.favorite),
    );
    const score = ({ food, score }: { food: SearchDocument; score: number }) =>
      score +
      (normalized && fold(food.name) === normalized ? 100 : 0) +
      (normalized && fold(food.name).startsWith(normalized) ? 10 : 0) +
      (usage[food.id]?.favorite ? 3 : 0) +
      (usage[food.id]?.lastViewedAt ? 0.25 : 0) +
      (usage[food.id]?.lastLoggedAt ? 0.5 : 0);
    filtered.sort(
      (a, b) =>
        score(b) - score(a) ||
        a.food.name.localeCompare(b.food.name, 'en') ||
        a.food.id.localeCompare(b.food.id),
    );
    const size = Math.min(100, Math.max(1, params.pageSize)),
      page = Math.max(1, params.page);
    return {
      ids: filtered
        .slice((page - 1) * size, page * size)
        .map(({ food }) => food.id),
      total: filtered.length,
      milliseconds: performance.now() - start,
    };
  }
}
