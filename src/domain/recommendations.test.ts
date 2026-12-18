import { describe, expect, it } from 'vitest';
import {
  coachEntry,
  coachFood,
  coachProfile,
  coachReview,
  maximum,
  minimum,
} from '../../fixtures/coach';
import {
  defaultCoachSettings,
  coachSettingsSchema,
  foodReviewSchema,
} from '@/data/coach-models';
import { buildInsightDays } from './insights';
import {
  comparablePortions,
  eligibleFood,
  nutrientDistance,
  practicalPortions,
  rankRecommendations,
  recurringPatterns,
  type RankContext,
  type RankingSelection,
} from './recommendations';
const old = coachFood('source'),
  candidate = coachFood('higher fiber', { '1003': 20, '1079': 6, '1093': 0 });
function context(overrides: Partial<RankContext> = {}): RankContext {
  return {
    date: '2026-03-08',
    entries: [coachEntry(old)],
    complete: true,
    goal: coachProfile(),
    enabled: true,
    diet: 'no-preference',
    exclusionNotes: '',
    foods: [candidate],
    usage: [],
    reviews: [],
    feedback: [],
    recentCounts: {},
    settings: structuredClone(defaultCoachSettings),
    ...overrides,
  };
}
const selection: RankingSelection = {
  mode: 'addition',
  entryId: '',
  foodId: '',
  grams: 100,
  anchorId: '',
  objectives: ['1003', '1079'],
};
const rank = (c = context(), s = selection) => rankRecommendations(c, s);
describe('deterministic, shared-known nutrient comparisons', () => {
  it('explains protein/fiber gains, measured zero and unchanged source energy', () => {
    const item = rank().items[0]!;
    expect(item.portion.grams).toBe(100);
    expect(item.differences.find((item) => item.id === '1003')).toMatchObject({
      before: 10,
      after: 30,
      candidate: 20,
      difference: 20,
    });
    expect(item.differences.find((item) => item.id === '1093')).toMatchObject({
      candidate: 0,
      after: 100,
    });
    expect(item.food.nutrients['1008']).toBe(100);
    expect(item.goalIds).not.toContain('1008');
    expect(item.gain).toBeCloseTo(20 / 70 + 6 / 30);
  });
  it('caps credit at the remaining gap and never ranks a non-improving favorite', () => {
    const smallGoal = coachProfile({ '1003': minimum(15) });
    const huge = coachFood('huge contribution', { '1003': 90 });
    expect(
      rank(context({ goal: smallGoal, foods: [huge] }), {
        ...selection,
        objectives: ['1003'],
      }).items[0]!.gain,
    ).toBeCloseTo(5 / 15);
    const useless = coachFood('no protein', { '1003': 0 });
    expect(
      rank(
        context({
          foods: [useless],
          usage: [
            {
              foodId: useless.id,
              favorite: true,
              lastViewedAt: null,
              usualGrams: 100,
            },
          ],
        }),
        { ...selection, objectives: ['1003'] },
      ).items,
    ).toHaveLength(0);
  });
  it('penalizes increases against every selected upper bound, including unchecked guards', () => {
    const salty = coachFood('salty tradeoff', {
      '1003': 30,
      '1079': 6,
      '1093': 2000,
    });
    expect(rank(context({ foods: [salty] })).items).toHaveLength(0);
    const moderate = coachFood('moderate sodium', {
      '1003': 30,
      '1079': 6,
      '1093': 50,
    });
    const result = rank(context({ foods: [moderate] })).items[0]!;
    expect(result.terms.tradeoff).toBeCloseTo((2 * 50) / 2300);
    expect(
      result.differences.find((item) => item.id === '1093')!.objective,
    ).toBe(false);
  });
  it('supports an explicit sodium-lowering swap without rewarding protein loss', () => {
    const source = coachFood('salty source', { '1093': 3000, '1003': 20 });
    const c = context({
      entries: [coachEntry(source)],
      foods: [candidate],
      goal: coachProfile({ '1093': maximum(2300), '1003': minimum(20) }),
    });
    const result = rank(c, {
      ...selection,
      mode: 'swap',
      entryId: c.entries[0]!.id,
      anchorId: source.portions[0]!.id,
      objectives: ['1093', '1003'],
    }).items[0]!;
    expect(result.differences.find((item) => item.id === '1093')).toMatchObject(
      { before: 3000, after: 0, difference: -3000 },
    );
    expect(result.gain).toBeGreaterThan(0);
  });
  it.each(['1003', '1079', '1093'] as const)(
    'excludes candidates missing required field %s instead of dropping that field',
    (id) => {
      expect(
        rank(context({ foods: [coachFood('missing field', { [id]: null })] }))
          .items,
      ).toHaveLength(0);
    },
  );
  it('suppresses a partial-known baseline, rather than treating unknown as zero', () => {
    const unknown = coachFood('unknown sodium', { '1093': null });
    expect(
      rank(context({ entries: [coachEntry(old), coachEntry(unknown)] })).reason,
    ).toContain('Insufficient nutrient coverage');
  });
  it.each([
    { complete: false },
    { enabled: false },
    { goal: null },
    { entries: [] },
  ])('returns neutral browse guidance for %j', (value) =>
    expect(rank(context(value)).items).toHaveLength(0),
  );
  it('skips unset and energy-only objectives, while allowing no zero denominator', () => {
    expect(
      rank(context(), { ...selection, objectives: [] }).items,
    ).toHaveLength(0);
    expect(
      rank(context({ goal: coachProfile({ '1008': minimum(2000) }) }), {
        ...selection,
        objectives: ['1008'],
      }).items,
    ).toHaveLength(0);
    expect(nutrientDistance(50, { ...minimum(0), min: 0 })).toBe(0);
  });
  it('handles minimum, maximum, range, inclusive bounds and UL separately', () => {
    expect(nutrientDistance(60, minimum(70))).toBeCloseTo(10 / 70);
    expect(nutrientDistance(120, maximum(100))).toBeCloseTo(0.2);
    expect(
      nutrientDistance(60, { ...minimum(50), kind: 'range', max: 70 }),
    ).toBe(0);
    expect(
      nutrientDistance(80, { ...minimum(50), upperLimit: 70 }),
    ).toBeCloseTo(10 / 70);
  });
  it('bounds upper-target improvement so one extreme field cannot create unlimited credit', () => {
    const source = coachFood('extreme sodium source', { '1093': 10000 });
    const c = context({
      entries: [coachEntry(source)],
      goal: coachProfile({ '1093': maximum(100) }),
    });
    const result = rank(c, {
      ...selection,
      mode: 'swap',
      entryId: c.entries[0]!.id,
      anchorId: source.portions[0]!.id,
      objectives: ['1093'],
    }).items[0]!;
    expect(result.terms.improvement).toBe(1);
    expect(result.differences[0]!.distanceBefore).toBe(99);
  });
  it('uses versioned configurable weights without hidden calorie minimization', () => {
    const c = context();
    c.settings.weights['1003'] = 2;
    expect(rank(c).items[0]!.gain).toBeCloseTo(40 / 70 + 6 / 30);
    expect(rank(c).items[0]!.version).toBe('1.0.0');
    expect(
      coachSettingsSchema.safeParse({ ...c.settings, weights: { '1008': 1 } })
        .success,
    ).toBe(false);
    expect(
      coachSettingsSchema.safeParse({
        ...c.settings,
        tradeoffPenalty: Infinity,
      }).success,
    ).toBe(false);
  });
});
describe('hard suitability evidence and practical comparisons', () => {
  it('excludes unknown allergy evidence, including favorites', () => {
    const c = context();
    c.settings.allergySensitive = true;
    expect(rank(c).items).toHaveLength(0);
    c.reviews = [coachReview(candidate, { allergensKnown: true })];
    expect(rank(c).items).toHaveLength(1);
  });
  it('requires dietary evidence and honors the stricter saved or coach diet', () => {
    const c = context({ diet: 'vegan' });
    expect(rank(c).items).toHaveLength(0);
    c.reviews = [coachReview(candidate, { diet: 'vegetarian' })];
    expect(rank(c).items).toHaveLength(0);
    c.reviews = [coachReview(candidate, { diet: 'vegan' })];
    expect(rank(c).items).toHaveLength(1);
    c.diet = 'no-preference';
    c.settings.diet = 'vegetarian';
    expect(rank(c).items).toHaveLength(1);
  });
  it('does not infer vegan or allergen suitability from food names', () => {
    const c = context({
      foods: [
        coachFood('vegan peanut-free plant food', {
          '1003': 20,
          '1079': 6,
          '1093': 0,
        }),
      ],
      diet: 'vegan',
    });
    expect(rank(c).items).toHaveLength(0);
  });
  it('requires reviewed ingredients and allergens for exclusions and matches conservative declared text', () => {
    const c = context();
    c.settings.excludedTerms = ['Milk'];
    expect(rank(c).items).toHaveLength(0);
    c.reviews = [
      coachReview(candidate, {
        ingredientsKnown: true,
        ingredients: ['Skimmed milk powder'],
        allergensKnown: true,
        allergens: ['milk'],
      }),
    ];
    expect(rank(c).items).toHaveLength(0);
    c.reviews = [
      coachReview(candidate, {
        ingredientsKnown: true,
        ingredients: ['oats'],
        allergensKnown: true,
        allergens: [],
      }),
    ];
    expect(rank(c).items).toHaveLength(1);
  });
  it('blocks unreviewed saved free-text notes and reblocks after notes change', () => {
    const c = context({ exclusionNotes: 'Peanuts and soy' });
    expect(rank(c).reason).toContain('saved exclusion notes');
    c.settings.acknowledgedNotes = c.exclusionNotes;
    expect(rank(c).items).toHaveLength(0);
    c.settings.excludedTerms = ['peanuts', 'soy'];
    c.reviews = [
      coachReview(candidate, {
        ingredientsKnown: true,
        ingredients: ['oats'],
        allergensKnown: true,
      }),
    ];
    expect(rank(c).items).toHaveLength(1);
    c.exclusionNotes = 'New allergy note';
    expect(rank(c).items).toHaveLength(0);
  });
  it('invalidates a review after any source edit and cannot edit nutrition through review fields', () => {
    const c = context({
      diet: 'vegan',
      reviews: [coachReview(candidate, { diet: 'vegan' })],
    });
    const changed = structuredClone(candidate);
    changed.nutrients['1003'] = 21;
    c.foods = [changed];
    expect(rank(c).items).toHaveLength(0);
    expect(
      foodReviewSchema.safeParse({
        ...coachReview(candidate, { diet: 'vegan' }),
        source: '',
      }).success,
    ).toBe(false);
  });
  it('uses source portions, actual logged portions or explicit measured portions; never arbitrary 100g', () => {
    const bare = { ...candidate, portions: [] };
    expect(practicalPortions(bare, undefined, null)).toHaveLength(0);
    expect(
      practicalPortions(
        bare,
        { foodId: bare.id, favorite: true, lastViewedAt: 1, usualGrams: 100 },
        null,
      ),
    ).toHaveLength(0);
    expect(
      practicalPortions(
        bare,
        {
          foodId: bare.id,
          favorite: false,
          lastViewedAt: null,
          usualGrams: 75,
          lastLoggedAt: 1,
        },
        null,
      )[0]!.grams,
    ).toBe(75);
    expect(
      practicalPortions(
        bare,
        undefined,
        coachReview(bare, {
          portion: { label: 'My measured bowl', grams: 180 },
        }),
      )[0]!.grams,
    ).toBe(180);
  });
  it('keeps portion-only evidence distinct from diet/allergen knowledge in structured explanations', () => {
    const c = context({
      reviews: [
        coachReview(candidate, {
          portion: { label: 'My measured cup', grams: 100 },
        }),
      ],
    });
    expect(rank(c).items[0]!.evidence).toEqual({
      diet: 'unknown',
      allergensKnown: false,
      ingredientsKnown: false,
    });
    expect(rank(c).items[0]!.coverage).toMatchObject({
      baseline: 1,
      candidate: 1,
    });
  });
  it('compares the same documented measure, not arbitrary equal grams', () => {
    const largerCup = {
      ...candidate,
      portions: [{ ...candidate.portions[0]!, grams: 200 }],
    };
    const result = comparablePortions(
      old,
      50,
      old.portions[0]!.id,
      largerCup,
    )[0]!;
    expect(result).toMatchObject({
      grams: 100,
      quantity: 0.5,
      sourceGrams: 200,
    });
    expect(comparablePortions(old, 100, 'missing', candidate)).toHaveLength(0);
    expect(
      comparablePortions(old, 100, old.portions[0]!.id, {
        ...candidate,
        preparation: ['raw'],
      }),
    ).toHaveLength(0);
    expect(
      comparablePortions(old, 100, old.portions[0]!.id, {
        ...candidate,
        category: 'Different purpose',
      }),
    ).toHaveLength(0);
    expect(
      comparablePortions(old, 100, old.portions[0]!.id, {
        ...candidate,
        portions: [{ ...candidate.portions[0]!, label: '1 tablespoon' }],
      }),
    ).toHaveLength(0);
    const generic = {
      ...old,
      portions: [{ ...old.portions[0]!, label: '1 serving' }],
    };
    expect(
      comparablePortions(generic, 100, generic.portions[0]!.id, generic),
    ).toHaveLength(0);
  });
  it('keeps food-detail alternatives hypothetical and read-only', () => {
    const c = context({ foods: [old, candidate] });
    const item = rank(c, {
      ...selection,
      mode: 'compare',
      foodId: old.id,
      anchorId: old.portions[0]!.id,
    }).items[0]!;
    expect(item.mode).toBe('compare');
    expect(item.entry).toBeNull();
    expect(item.differences.find((item) => item.id === '1003')).toMatchObject({
      before: 20,
      after: 30,
      difference: 10,
    });
    expect(c.entries).toHaveLength(1);
  });
});
describe('stable familiarity, repeat and diversity rules', () => {
  it('sorts ties by food ID regardless of catalog order, with one portion per food', () => {
    const a = coachFood('equal a', candidate.nutrients),
      b = coachFood('equal b', candidate.nutrients);
    const first = rank(context({ foods: [a, b] })).items.map((item) => item.id);
    expect(
      rank(context({ foods: [b, a] })).items.map((item) => item.id),
    ).toEqual(first);
    expect(first).toHaveLength(2);
  });
  it('can restrict to preferred foods and gives only a bounded familiarity bonus', () => {
    const c = context();
    c.settings.preferredOnly = true;
    expect(rank(c).items).toHaveLength(0);
    c.usage = [
      {
        foodId: candidate.id,
        favorite: true,
        lastViewedAt: null,
        usualGrams: null,
      },
    ];
    expect(rank(c).items[0]!.terms.familiarity).toBe(0.01);
    expect(eligibleFood(candidate, c)).toBe(true);
  });
  it('dismisses per day/mode and penalizes actual recent repeats', () => {
    const c = context();
    c.recentCounts[candidate.id] = 2;
    expect(rank(c).items[0]!.terms.repeat).toBe(0.08);
    c.feedback = [
      {
        id: `${c.date}:addition:${candidate.id}`,
        localDate: c.date,
        mode: 'addition',
        foodId: candidate.id,
        value: 'dismissed',
        updatedAt: '2026-03-01T00:00:00Z',
      },
    ];
    expect(rank(c).items).toHaveLength(0);
    c.feedback[0]!.mode = 'swap';
    expect(rank(c).items).toHaveLength(1);
  });
  it('applies transparent category diversity after meaningful improvement', () => {
    const a = coachFood('a', candidate.nutrients),
      b = coachFood('b', candidate.nutrients),
      d = {
        ...coachFood('different', candidate.nutrients),
        category: 'Different supported category',
      };
    const c = context({ foods: [a, b, d] });
    c.settings.diversityPenalty = 0.1;
    const result = rank(c).items;
    expect(result[0]!.food.category).not.toBe(result[1]!.food.category);
    expect(result.some((item) => item.terms.diversity === 0.1)).toBe(true);
  });
  it('requires three comparable completed days for recurring counts with historical targets', () => {
    const dates = ['2026-03-02', '2026-03-03', '2026-03-04'];
    const entries = dates.map((date) => coachEntry(old, date));
    const days = buildInsightDays(
      { start: dates[0]!, end: '2026-03-08' },
      entries,
      dates.map((localDate) => ({
        localDate,
        status: 'complete',
        updatedAt: '2026-03-01T00:00:00Z',
      })),
      [
        coachProfile({ '1003': minimum(70) }),
        coachProfile({ '1003': minimum(5) }, dates[2]!, 2),
      ],
    );
    expect(recurringPatterns(days, ['1003'])[0]).toMatchObject({
      comparable: 3,
      complete: 3,
      calendar: 7,
      below: 2,
      recurring: true,
    });
    expect(recurringPatterns(days, ['1087'])[0]!.recurring).toBe(false);
  });
});
