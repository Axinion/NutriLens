import { describe, expect, it } from 'vitest';
import realFoods from '../../fixtures/usda/foods.json';
import { foodSchema, registry, unknownNutrients } from '@/data/models';
import {
  convertNutrientUnit,
  displayNutrient,
  scaleNutrients,
} from './nutrients';
import { buildCustomFood } from '@/data/food-repository';

const banana = foodSchema.parse(realFoods[0]);
describe('verified food quantities and honest unknowns', () => {
  it('cross-checks USDA banana source and 100g/50g/150g scaling', () => {
    expect(banana.id).toBe('usda:173944');
    expect(banana.nutrients['1008']).toBe(89);
    expect(banana.nutrients['1003']).toBe(1.09);
    expect(scaleNutrients(banana.nutrients, 100)['1003']).toBe(1.09);
    expect(scaleNutrients(banana.nutrients, 50)['1003']).toBe(0.545);
    expect(scaleNutrients(banana.nutrients, 150)['1003']).toBeCloseTo(1.635);
  });
  it('keeps a source zero different from missing values', () => {
    const values = unknownNutrients();
    values['1093'] = 0;
    const scaled = scaleNutrients(values, 50);
    expect(displayNutrient('1093', scaled['1093'])).toBe('0 mg');
    expect(displayNutrient('1079', scaled['1079'])).toBe('Unavailable');
    expect(scaled['1008']).toBeNull();
  });
  it.each([0, -1, Infinity, NaN, 100001])(
    'rejects invalid gram quantity %s',
    (grams) => expect(() => scaleNutrients(banana.nutrients, grams)).toThrow(),
  );
  it('converts energy and label units without IU or salt guessing', () => {
    expect(convertNutrientUnit(418.4, 'kJ', 'kcal')).toBeCloseTo(100);
    expect(convertNutrientUnit(1, 'g', 'mg')).toBe(1000);
    expect(() => convertNutrientUnit(1, 'IU', 'mcg')).toThrow();
    expect(registry['1093'].label).toBe('Sodium');
  });
});

describe('custom label food normalization', () => {
  const input = {
    name: 'User test label',
    brand: 'Test brand',
    category: '',
    basis: 'perServing' as const,
    basisGrams: 50,
    values: {
      '1003': { value: '10', unit: 'g' },
      '1093': { value: '0', unit: 'mg' },
    },
  };
  it('normalizes stated serving mass, preserves original label and unknown fields', () => {
    const food = buildCustomFood(input);
    expect(food.nutrients['1003']).toBe(20);
    expect(food.nutrients['1093']).toBe(0);
    expect(food.nutrients['1079']).toBeNull();
    expect(food.originalLabel?.nutrients['1003']).toBe(10);
    expect(food.evidence.allergens).toBe('unknown');
  });
  it('permits a large serving while validating its per100g basis', () => {
    const food = buildCustomFood({
      ...input,
      basisGrams: 200,
      values: { '1005': { value: '150', unit: 'g' } },
    });
    expect(food.nutrients['1005']).toBe(75);
  });
  it('converts a per100ml label only when gram equivalence is explicit', () => {
    expect(() =>
      buildCustomFood({ ...input, basis: 'per100ml', basisGrams: NaN }),
    ).toThrow(/documented gram/);
    expect(
      buildCustomFood({ ...input, basis: 'per100ml', basisGrams: 125 })
        .nutrients['1003'],
    ).toBe(8);
  });
  it('rejects invented missing nutrition, negative fields, and impossible canonical amounts', () => {
    expect(() => buildCustomFood({ ...input, values: {} })).toThrow(
      /at least one/,
    );
    expect(() =>
      buildCustomFood({
        ...input,
        values: { '1003': { value: '-1', unit: 'g' } },
      }),
    ).toThrow();
    expect(() =>
      buildCustomFood({
        ...input,
        values: { '1003': { value: '100', unit: 'g' } },
      }),
    ).toThrow();
  });
});
