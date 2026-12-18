import { describe, expect, it } from 'vitest';
import { createEntry, createRecipeEntry } from '@/data/diary-repository';
import { buildCustomFood } from '@/data/food-repository';
import type { GoalProfile, NutrientGoal } from '@/data/diary-models';
import {
  buildInsightDays,
  classifyIntake,
  goalBounds,
  macroDistribution,
  periodRange,
  rangeDates,
  shiftRange,
  summarizeInsightNutrient,
  weekRange,
} from './insights';

const goal = (min = 70): NutrientGoal => ({
  kind: 'minimum',
  min,
  max: null,
  upperLimit: null,
  source: 'manual',
  referenceVersion: null,
  referenceUrl: null,
});
const profile = (
  min = 70,
  effectiveFrom = '2026-03-01',
  sequence = 1,
): GoalProfile => ({
  id: crypto.randomUUID(),
  sequence,
  effectiveFrom,
  createdAt: '2026-03-01T00:00:00Z',
  goals: { '1003': goal(min) },
  referenceContext: null,
});
const food = (protein: string | null = '20') =>
  buildCustomFood({
    name: 'Synthetic insights arithmetic — tests only',
    brand: '',
    category: '',
    basis: 'per100g',
    basisGrams: 100,
    values: {
      '1003': { value: protein ?? '', unit: 'g' },
      '1093': { value: '0', unit: 'mg' },
    },
  });
const entry = (date: string, protein: string | null) =>
  createEntry(food(protein), { localDate: date, meal: 'lunch', grams: 100 });
const complete = (localDate: string) => ({
  localDate,
  status: 'complete' as const,
  updatedAt: '2026-03-01T00:00:00Z',
});
const range = { start: '2026-03-02', end: '2026-03-08' };

describe('calendar ranges and deterministic insights', () => {
  it('uses 3 completed days, never 7 calendar days, for 60/80/70 → 70', () => {
    const entries = [
      entry('2026-03-02', '60'),
      entry('2026-03-03', '80'),
      entry('2026-03-04', '70'),
    ];
    const days = buildInsightDays(
      range,
      entries,
      entries.map((item) => complete(item.localDate)),
      [profile()],
    );
    const summary = summarizeInsightNutrient(days, '1003', true);
    expect(days.filter((day) => day.status === 'unlogged')).toHaveLength(4);
    expect(summary).toMatchObject({
      n: 3,
      average: 70,
      knownSum: 210,
      fullDays: 3,
      lower: 70,
      lowerDifference: 0,
      complete: true,
    });
    expect(summary.comparisons.map((item) => item.label)).toEqual([
      'Below selected target',
      'Within selected range',
      'Within selected range',
    ]);
    expect(
      summarizeInsightNutrient(
        buildInsightDays(range, [...entries].reverse(), [], []),
        '1003',
        false,
      ).n,
    ).toBe(0);
  });
  it('excludes partial days and complete markers with no entries', () => {
    const days = buildInsightDays(
      range,
      [entry('2026-03-02', '60'), entry('2026-03-03', '90')],
      [complete('2026-03-02'), complete('2026-03-04')],
      [],
    );
    expect(days.map((day) => day.status).slice(0, 3)).toEqual([
      'complete',
      'partial',
      'unlogged',
    ]);
    expect(summarizeInsightNutrient(days, '1003', false)).toMatchObject({
      n: 1,
      average: 60,
    });
  });
  it('does not exclude an unknown-nutrient day from the nutrient denominator', () => {
    const days = buildInsightDays(
      range,
      [entry('2026-03-02', '60'), entry('2026-03-03', null)],
      [complete('2026-03-02'), complete('2026-03-03')],
      [profile()],
    );
    expect(summarizeInsightNutrient(days, '1003', true)).toMatchObject({
      n: 2,
      knownDays: 1,
      knownSum: 60,
      average: null,
      complete: false,
      coverage: 0.5,
      lowerDifference: null,
    });
    expect(summarizeInsightNutrient(days, '1087', true)).toMatchObject({
      knownSum: null,
      average: null,
      fullDays: 0,
    });
    expect(summarizeInsightNutrient(days, '1093', true)).toMatchObject({
      average: 0,
      coverage: 1,
      complete: true,
    });
  });
  it('keeps known subtotals, weighted mass coverage and insufficient calcium information', () => {
    const a = entry('2026-03-02', '60'),
      b = entry('2026-03-02', null);
    const days = buildInsightDays(
      range,
      [a, b],
      [complete(a.localDate)],
      [profile()],
    );
    const summary = summarizeInsightNutrient(days, '1003', true);
    expect(summary).toMatchObject({
      average: 60,
      coverage: 0.5,
      complete: false,
      lowerDifference: null,
    });
    expect(summary.comparisons[0]!.label).toBe('Insufficient information');
    expect(
      classifyIntake(days[0]!.summary.known['1087'], 0, true, goal(), true)
        .label,
    ).toBe('Insufficient information');
  });
  it('projects recipe input coverage onto cooked logged mass without inventing totals', () => {
    const base = entry('2026-03-02', '20');
    const source = food('20');
    const recipe = createRecipeEntry(
      {
        id: crypto.randomUUID(),
        recipeId: crypto.randomUUID(),
        number: 1,
        name: 'Synthetic coverage recipe — tests only',
        notes: '',
        finalYieldGrams: 200,
        servingCount: null,
        createdAt: '2026-03-01T00:00:00Z',
        calculationVersion: 1,
        ingredients: [
          {
            id: crypto.randomUUID(),
            name: source.name,
            grams: 100,
            foodSnapshot: source,
          },
          {
            id: crypto.randomUUID(),
            name: 'Unmatched ingredient — tests only',
            grams: 300,
            foodSnapshot: null,
          },
        ],
      },
      { localDate: base.localDate, meal: 'lunch', grams: 200 },
    );
    const days = buildInsightDays(
      range,
      [base, recipe],
      [complete(base.localDate)],
      [],
    );
    expect(days[0]!.summary.coverage['1003']).toBe(0.5); // (100 + 200 × .25) / 300
    expect(summarizeInsightNutrient(days, '1003', true).average).toBe(40);
  });
  it('uses effective-dated goal revisions and does not apply today’s goal retroactively', () => {
    const entries = [entry('2026-03-02', '60'), entry('2026-03-03', '80')];
    const profiles = [
      profile(50),
      profile(90, '2026-03-03', 2),
      profile(100, '2026-12-17', 3),
    ];
    const days = buildInsightDays(
      range,
      entries,
      entries.map((item) => complete(item.localDate)),
      profiles,
    );
    const result = summarizeInsightNutrient(days, '1003', true);
    expect(result).toMatchObject({
      average: 70,
      lower: 70,
      lowerDifference: 0,
    });
    expect(result.comparisons.map((item) => item.label)).toEqual([
      'Within selected range',
      'Below selected target',
    ]);
    const revised = buildInsightDays(
      range,
      entries,
      entries.map((item) => complete(item.localDate)),
      [...profiles, profile(75, '2026-03-03', 4)],
    );
    expect(revised[1]!.goal!.sequence).toBe(4);
  });
  it('suppresses averages vs targets if any included day has no effective goal or goals are disabled', () => {
    const e = [entry('2026-03-02', '60'), entry('2026-03-03', '80')];
    const days = buildInsightDays(
      range,
      e,
      e.map((item) => complete(item.localDate)),
      [profile(70, '2026-03-03')],
    );
    expect(summarizeInsightNutrient(days, '1003', true)).toMatchObject({
      allTargets: false,
      lower: null,
      lowerDifference: null,
    });
    expect(
      summarizeInsightNutrient(days, '1003', false).comparisons.every(
        (item) => item.label === 'Insufficient information',
      ),
    ).toBe(true);
  });
  it('keeps empty ranges unavailable with no fake zeros or macro percentages', () => {
    const days = buildInsightDays(range, [], [], []);
    expect(summarizeInsightNutrient(days, '1003', true)).toMatchObject({
      n: 0,
      average: null,
      knownSum: null,
      complete: false,
    });
    expect(macroDistribution(days)).toBeNull();
  });
  it.each([
    [50, 1, true, goal(), true, 'Below selected target'],
    [70, 1, true, goal(), true, 'Within selected range'],
    [
      80,
      1,
      true,
      { ...goal(), upperLimit: 75 },
      true,
      'Above selected upper target',
    ],
    [
      0,
      1,
      true,
      { ...goal(), kind: 'maximum' as const, min: null, max: 50 },
      true,
      'Within selected range',
    ],
    [
      51,
      1,
      true,
      { ...goal(), kind: 'maximum' as const, min: null, max: 50 },
      true,
      'Above selected upper target',
    ],
    [
      50,
      1,
      true,
      { ...goal(), kind: 'range' as const, min: 50, max: 80 },
      true,
      'Within selected range',
    ],
    [
      80,
      1,
      true,
      { ...goal(), kind: 'range' as const, min: 50, max: 80 },
      true,
      'Within selected range',
    ],
    [
      81,
      1,
      true,
      { ...goal(), kind: 'range' as const, min: 50, max: 80 },
      true,
      'Above selected upper target',
    ],
    [null, 1, true, goal(), true, 'Insufficient information'],
    [50, 0.99, true, goal(), true, 'Insufficient information'],
    [50, 1, false, goal(), true, 'Insufficient information'],
    [50, 1, true, null, true, 'Insufficient information'],
    [50, 1, true, goal(), false, 'Insufficient information'],
  ] as const)(
    'classifies %s at coverage %s without clinical claims',
    (amount, coverage, complete, target, enabled, expected) => {
      expect(
        classifyIntake(amount, coverage, complete, target, enabled).label,
      ).toBe(expected);
    },
  );
  it('uses the applicable upper bound and retains full precision', () => {
    expect(
      goalBounds({
        ...goal(),
        kind: 'range',
        min: 50,
        max: 80,
        upperLimit: 100,
      }),
    ).toEqual({ lower: 50, upper: 80 });
    const e = [
      entry('2026-03-02', '1.111111'),
      entry('2026-03-03', '2.222222'),
    ];
    const days = buildInsightDays(
      range,
      e,
      e.map((item) => complete(item.localDate)),
      [],
    );
    expect(summarizeInsightNutrient(days, '1003', false).average).toBe(
      (1.111111 + 2.222222) / 2,
    );
  });
  it('calculates explicitly approximate macro energy shares and rejects unknown or all-zero macros', () => {
    const source = food('20');
    source.nutrients['1005'] = 30;
    source.nutrients['1004'] = 10;
    const e = createEntry(source, {
      localDate: range.start,
      meal: 'lunch',
      grams: 100,
    });
    const days = buildInsightDays(range, [e], [complete(e.localDate)], []);
    expect(macroDistribution(days)!.map((item) => item.percent)).toEqual([
      (80 / 290) * 100,
      (120 / 290) * 100,
      (90 / 290) * 100,
    ]);
    source.nutrients['1004'] = null;
    expect(
      macroDistribution(
        buildInsightDays(
          range,
          [
            createEntry(source, {
              localDate: range.start,
              meal: 'lunch',
              grams: 100,
            }),
          ],
          [complete(range.start)],
          [],
        ),
      ),
    ).toBeNull();
    source.nutrients['1003'] = 0;
    source.nutrients['1004'] = 0;
    source.nutrients['1005'] = 0;
    expect(
      macroDistribution(
        buildInsightDays(
          range,
          [
            createEntry(source, {
              localDate: range.start,
              meal: 'lunch',
              grams: 100,
            }),
          ],
          [complete(range.start)],
          [],
        ),
      ),
    ).toBeNull();
  });
  it('handles Monday/Sunday starts and spring/fall DST without a 24-hour assumption', () => {
    expect(weekRange('2026-03-08', 'monday')).toEqual({
      start: '2026-03-02',
      end: '2026-03-08',
    });
    expect(weekRange('2026-03-08', 'sunday')).toEqual({
      start: '2026-03-08',
      end: '2026-03-14',
    });
    expect(weekRange('2026-11-01', 'monday')).toEqual({
      start: '2026-10-26',
      end: '2026-11-01',
    });
    expect(rangeDates(periodRange('2026-03-09', '7'))).toHaveLength(7);
    expect(shiftRange({ start: '2026-03-02', end: '2026-03-08' }, 1)).toEqual({
      start: '2026-03-09',
      end: '2026-03-15',
    });
    expect(periodRange('2026-03-09', '30').start).toBe('2026-02-08');
    expect(periodRange('2100-12-31', 'daily')).toEqual({
      start: '2100-12-31',
      end: '2100-12-31',
    });
    expect(rangeDates({ start: '2024-01-01', end: '2024-12-31' })).toHaveLength(
      366,
    );
  });
  it.each([
    { start: '2026-03-09', end: '2026-03-08' },
    { start: '2026-02-30', end: '2026-03-08' },
    { start: '1899-12-31', end: '1900-01-01' },
    { start: '2024-01-01', end: '2025-01-01' },
  ])('rejects invalid or excessive range %j', (range) =>
    expect(() => rangeDates(range)).toThrow(),
  );
});
