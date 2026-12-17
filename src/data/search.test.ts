import { describe, expect, it } from 'vitest';
import realFoods from '../../fixtures/usda/foods.json';
import { foodSchema } from './models';
import { defaultSearch, FoodSearchIndex } from './search';

const foods = realFoods.map((food) => foodSchema.parse(food)),
  engine = new FoodSearchIndex(foods);
describe('deterministic local catalog search', () => {
  it('ranks an exact name first and supports prefix and fuzzy search', () => {
    expect(
      engine.query({ ...defaultSearch, query: 'Bananas, raw' }).ids[0],
    ).toBe('usda:173944');
    expect(engine.query({ ...defaultSearch, query: 'bana' }).ids).toContain(
      'usda:173944',
    );
    expect(engine.query({ ...defaultSearch, query: 'bananna' }).ids).toContain(
      'usda:173944',
    );
  });
  it('finds evidence-backed aliases without confusing raw and cooked', () => {
    expect(engine.query({ ...defaultSearch, query: 'chana raw' }).ids).toEqual([
      'usda:173756',
    ]);
    expect(
      engine.query({ ...defaultSearch, query: 'chana cooked' }).ids,
    ).toEqual(['usda:173757']);
    expect(engine.query({ ...defaultSearch, query: 'brinjal' }).ids).toContain(
      'usda:169228',
    );
  });
  it('applies source, category, brand and favorites filters and paginates stably', () => {
    expect(engine.query({ ...defaultSearch, dataset: 'fndds' }).ids).toEqual([
      'usda:2705384',
    ]);
    expect(
      engine.query({ ...defaultSearch, category: 'Fruits and Fruit Juices' })
        .ids,
    ).toEqual(['usda:173944']);
    expect(
      engine.query({ ...defaultSearch, brand: 'a brand not present' }).ids,
    ).toEqual([]);
    const usage = {
      'usda:173944': {
        foodId: 'usda:173944',
        favorite: true,
        lastViewedAt: null,
        usualGrams: null,
      },
    };
    expect(
      engine.query({ ...defaultSearch, favoritesOnly: true }, usage).ids,
    ).toEqual(['usda:173944']);
    const first = engine.query({ ...defaultSearch, pageSize: 2 }),
      second = engine.query({ ...defaultSearch, pageSize: 2, page: 2 });
    expect(first.total).toBe(foods.length);
    expect(first.ids.some((id) => second.ids.includes(id))).toBe(false);
    expect(engine.query({ ...defaultSearch, pageSize: 2 })).toMatchObject({
      ids: first.ids,
      total: first.total,
    });
  });
});
