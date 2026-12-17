import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import rawFoods from '../../fixtures/usda/foods.json';
import { NutriLensDB } from './database';
import { diaryRepository, createEntry } from './diary-repository';
import {
  diaryEntrySchema,
  goalProfileSchema,
  goalSchema,
} from './diary-models';
import { foodSchema } from './models';
import { buildCustomFood, foodsRepository } from './food-repository';
import { removePack } from './catalog';
import { appendGoalProfile, initializeGoalHistory } from './goals-repository';
import { resetPreferences, writePreferences } from './preferences-repository';
import { defaultPreferences } from '@/lib/preferences';
import {
  applicableGoals,
  goalProgress,
  summarizeEntries,
} from '@/domain/diary';
import { localDate } from '@/domain/dates';
import { adultReferenceGoals } from '@/domain/reference-goals';

let database: NutriLensDB;
const banana = foodSchema.parse(
  rawFoods.find((food) => food.id === 'usda:173944'),
);
const destination = {
  localDate: '2026-03-08',
  meal: 'breakfast' as const,
  grams: 100,
};
const manual = (value: number) =>
  goalSchema.parse({
    kind: 'minimum',
    min: value,
    max: null,
    upperLimit: null,
    source: 'manual',
    referenceVersion: null,
    referenceUrl: null,
  });
const custom = () =>
  buildCustomFood({
    name: 'Synthetic arithmetic label — tests only',
    brand: '',
    category: '',
    basis: 'per100g',
    basisGrams: 100,
    values: {
      '1003': { value: '20', unit: 'g' },
      '1093': { value: '0', unit: 'mg' },
    },
  });
beforeEach(() => {
  database = new NutriLensDB(`diary-test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await database.delete();
});

describe('diary transactions and snapshots', () => {
  it('upgrades v2 without changing catalog, custom foods, legacy snapshots or preferences', async () => {
    const old = new Dexie(database.name);
    old.version(2).stores({
      preferences: 'id',
      foods:
        'id, packId, provider, &[provider+sourceId], dataset, category, brand',
      catalogs: 'id, version, installedAt',
      foodUsage: 'foodId, lastViewedAt',
      entrySnapshots: 'id, localDate, [localDate+meal]',
    });
    await old.table('foods').put({ ...banana, packId: 'usda-starter' });
    await old.table('preferences').put({
      id: 'user',
      value: defaultPreferences,
      updatedAt: '2026-12-17T00:00:00Z',
    });
    await old.table('entrySnapshots').put({
      id: 'legacy-test-only',
      localDate: '2026-03-08',
      meal: 'breakfast',
    });
    old.close();
    await database.open();
    expect(await database.foods.get(banana.id)).toEqual({
      ...banana,
      packId: 'usda-starter',
    });
    expect(await database.entrySnapshots.count()).toBe(1);
    expect(await database.diaryEntries.count()).toBe(0);
    expect((await database.preferences.get('user'))?.value).toEqual(
      defaultPreferences,
    );
  });
  it('adds real USDA food, reloads and preserves the selected local day and timezone', async () => {
    const result = await diaryRepository.add(banana, destination, database),
      entry = result.after[0]!;
    expect(entry.nutrientSnapshot['1008']).toBe(89);
    expect(entry.originalTimezone).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    expect(entry.createdAt.endsWith('Z')).toBe(true);
    database.close();
    await database.open();
    expect(await database.diaryEntries.get(entry.id)).toEqual(entry);
    expect(
      (await database.dayStatuses.get(destination.localDate))?.status,
    ).toBe('partial');
  });
  it('sums 100g + 50g to 30g protein without rounding or turning unknown into zero', async () => {
    const food = custom();
    await diaryRepository.add(food, destination, database);
    await diaryRepository.add(food, { ...destination, grams: 50 }, database);
    const summary = summarizeEntries(await database.diaryEntries.toArray());
    expect(summary.known['1003']).toBe(30);
    expect(summary.known['1093']).toBe(0);
    expect(summary.known['1087']).toBeNull();
    expect(summary.coverage['1087']).toBe(0);
  });
  it('uses the original food values after a source edit/deletion and reopens completed days', async () => {
    const food = custom();
    await foodsRepository.saveCustom(food, database);
    const entry = (await diaryRepository.add(food, destination, database))
      .after[0]!;
    await diaryRepository.complete(destination.localDate, true, database);
    await foodsRepository.saveCustom(
      { ...food, nutrients: { ...food.nutrients, '1003': 40 } },
      database,
    );
    await foodsRepository.removeCustom(food.id, database);
    expect(await database.diaryEntries.get(entry.id)).toEqual(entry);
    const next = (
      await diaryRepository.edit(
        entry,
        { ...destination, grams: 150, meal: 'lunch' },
        database,
      )
    ).after[0]!;
    expect(next.nutrientSnapshot['1003']).toBe(30);
    expect(next.originalTimezone).toBe(entry.originalTimezone);
    expect(
      (await database.dayStatuses.get(destination.localDate))?.status,
    ).toBe('partial');
  });
  it('preserves actual USDA diary entries through pack removal', async () => {
    await database.foods.put({ ...banana, packId: 'usda-starter' });
    const entry = (await diaryRepository.add(banana, destination, database))
      .after[0]!;
    await removePack('usda-starter', database);
    expect(await database.foods.count()).toBe(0);
    expect(await database.diaryEntries.get(entry.id)).toEqual(entry);
  });
  it('edits, deletes and undoes atomically, with immutable revision checks', async () => {
    const added = await diaryRepository.add(banana, destination, database),
      entry = added.after[0]!;
    const edited = await diaryRepository.edit(
      entry,
      { ...destination, grams: 50 },
      database,
    );
    await expect(
      diaryRepository.edit(entry, destination, database),
    ).rejects.toThrow(/another tab/);
    await expect(diaryRepository.undo(added, database)).rejects.toThrow(
      /another tab/,
    );
    const restored = (await diaryRepository.undo(edited, database)).after[0]!;
    expect(restored.grams).toBe(100);
    const removed = await diaryRepository.remove(restored, database);
    expect(await database.diaryEntries.count()).toBe(0);
    expect(
      (await database.dayStatuses.get(destination.localDate))?.status,
    ).toBe('unlogged');
    await diaryRepository.undo(removed, database);
    expect(await database.diaryEntries.count()).toBe(1);
    await expect(diaryRepository.undo(removed, database)).rejects.toThrow(
      /another tab/,
    );
  });
  it('copies a day or meal to an explicit destination, retaining nutrition and existing entries', async () => {
    const first = (await diaryRepository.add(banana, destination, database))
      .after[0]!;
    const second = (
      await diaryRepository.add(
        banana,
        { ...destination, meal: 'dinner', grams: 50 },
        database,
      )
    ).after[0]!;
    const copied = await diaryRepository.copy(
      [first, second],
      { localDate: '2026-03-09' },
      database,
    );
    expect(copied.after.map((e) => e.meal)).toEqual(['breakfast', 'dinner']);
    expect(copied.after[1]!.nutrientSnapshot).toEqual(second.nutrientSnapshot);
    expect(await database.diaryEntries.count()).toBe(4);
    await diaryRepository.undo(copied, database);
    expect(await database.diaryEntries.count()).toBe(2);
    await diaryRepository.copy(
      [first],
      { localDate: destination.localDate, meal: 'snacks' },
      database,
    );
    expect(
      await database.diaryEntries
        .where('[localDate+meal]')
        .equals([destination.localDate, 'snacks'])
        .count(),
    ).toBe(1);
    await expect(
      diaryRepository.copy([first], { localDate: '2026-02-30' }, database),
    ).rejects.toThrow();
  });
  it('moves an entry across the DST boundary without deriving its day from UTC', async () => {
    const entry = (await diaryRepository.add(banana, destination, database))
      .after[0]!;
    await diaryRepository.complete(destination.localDate, true, database);
    await diaryRepository.edit(
      entry,
      { ...destination, localDate: '2026-03-09' },
      database,
    );
    expect((await database.dayStatuses.get('2026-03-08'))?.status).toBe(
      'unlogged',
    );
    expect((await database.dayStatuses.get('2026-03-09'))?.status).toBe(
      'partial',
    );
    expect((await database.diaryEntries.get(entry.id))?.originalTimezone).toBe(
      entry.originalTimezone,
    );
  });
  it('rolls back entry/status/usage changes on quota failure', async () => {
    vi.spyOn(database.foodUsage, 'put').mockRejectedValue(
      new DOMException('Quota', 'QuotaExceededError'),
    );
    await expect(
      diaryRepository.add(banana, destination, database),
    ).rejects.toThrow(/Quota/);
    expect(await database.diaryEntries.count()).toBe(0);
    expect(await database.dayStatuses.count()).toBe(0);
    expect(await database.foodUsage.count()).toBe(0);
  });
  it('rejects invalid quantities, dates, source math and undocumented portions', async () => {
    for (const grams of [0, -1, NaN, Infinity, 100001])
      expect(() => createEntry(banana, { ...destination, grams })).toThrow();
    expect(() =>
      createEntry(banana, { ...destination, localDate: '2026-02-30' }),
    ).toThrow();
    const entry = createEntry(banana, destination);
    expect(
      diaryEntrySchema.safeParse({
        ...entry,
        nutrientSnapshot: { ...entry.nutrientSnapshot, '1003': 999 },
      }).success,
    ).toBe(false);
    expect(() =>
      createEntry(banana, {
        ...destination,
        portionSnapshot: {
          id: 'made-up',
          label: 'a cup',
          grams: 100,
          quantity: 1,
        },
      }),
    ).toThrow();
    expect(
      diaryEntrySchema.safeParse({ ...entry, originalTimezone: 'made-up' })
        .success,
    ).toBe(false);
  });
  it('does not mark empty days complete or interpret them as zero intake', async () => {
    await expect(
      diaryRepository.complete(destination.localDate, true, database),
    ).rejects.toThrow(/empty diary/);
    const summary = summarizeEntries([]);
    expect(summary.count).toBe(0);
    expect(Object.values(summary.known).every((v) => v === null)).toBe(true);
  });
});

describe('effective-dated goals and coverage', () => {
  it('shows known subtotals and mass coverage for partially missing nutrients', () => {
    const first = createEntry(custom(), destination),
      second = createEntry(banana, { ...destination, grams: 50 });
    const summary = summarizeEntries([first, second]);
    expect(summary.known['1079']).toBe(1.3);
    expect(summary.coverage['1079']).toBeCloseTo(1 / 3);
    expect(
      goalProgress(
        manual(30),
        summary.known['1079'],
        summary.coverage['1079'],
        true,
      ).percent,
    ).toBeNull();
  });
  it('uses historical effective dates and retains same-date revisions with stable sequence', async () => {
    const first = await appendGoalProfile(
      {
        effectiveFrom: '2026-03-01',
        goals: { '1003': manual(60) },
        referenceContext: null,
      },
      database,
    );
    await appendGoalProfile(
      {
        effectiveFrom: '2026-04-01',
        goals: { '1003': manual(80) },
        referenceContext: null,
      },
      database,
    );
    const revision = await appendGoalProfile(
      {
        effectiveFrom: '2026-03-01',
        goals: { '1003': manual(70) },
        referenceContext: null,
      },
      database,
    );
    const profiles = await database.goalProfiles.toArray();
    expect(applicableGoals(profiles, '2026-02-28')).toBeNull();
    expect(applicableGoals(profiles, '2026-03-08')?.id).toBe(revision.id);
    expect(applicableGoals(profiles, '2026-04-01')?.goals['1003']?.min).toBe(
      80,
    );
    expect(await database.goalProfiles.get(first.id)).toEqual(first);
  });
  it('migrates old targets from today only, once, and theme/reset changes preserve history', async () => {
    const prefs = {
      ...defaultPreferences,
      targetsEnabled: true,
      targets: { ...defaultPreferences.targets, protein: 70 },
    };
    await initializeGoalHistory(prefs, database);
    await initializeGoalHistory(prefs, database);
    expect(await database.goalProfiles.count()).toBe(1);
    expect((await database.goalProfiles.toArray())[0]!.effectiveFrom).toBe(
      localDate(),
    );
    await database.preferences.put({
      id: 'user',
      value: prefs,
      updatedAt: new Date().toISOString(),
    });
    await writePreferences({ ...prefs, theme: 'dark' }, database);
    expect(await database.goalProfiles.count()).toBe(1);
    await resetPreferences(database);
    expect(await database.goalProfiles.count()).toBe(1);
    expect((await database.preferences.get('user'))?.value.targetsEnabled).toBe(
      false,
    );
  });
  it('atomically saves new simple targets and retains micros/future profiles', async () => {
    await appendGoalProfile(
      {
        effectiveFrom: '1900-01-01',
        goals: { '1087': manual(1000) },
        referenceContext: null,
      },
      database,
    );
    const future = await appendGoalProfile(
      {
        effectiveFrom: '2100-01-01',
        goals: { '1003': manual(90) },
        referenceContext: null,
      },
      database,
    );
    await database.preferences.put({
      id: 'user',
      value: defaultPreferences,
      updatedAt: new Date().toISOString(),
    });
    const prefs = {
      ...defaultPreferences,
      targets: { ...defaultPreferences.targets, protein: 70 },
    };
    await writePreferences(prefs, database);
    let profiles = await database.goalProfiles.toArray();
    expect(applicableGoals(profiles, localDate())?.goals['1087']?.min).toBe(
      1000,
    );
    expect(applicableGoals(profiles, localDate())?.goals['1003']?.min).toBe(70);
    expect(await database.goalProfiles.get(future.id)).toEqual(future);
    const count = profiles.length;
    vi.spyOn(database.preferences, 'put').mockRejectedValue(new Error('Quota'));
    await expect(
      writePreferences(
        { ...prefs, targets: { ...prefs.targets, protein: 80 } },
        database,
      ),
    ).rejects.toThrow();
    profiles = await database.goalProfiles.toArray();
    expect(profiles).toHaveLength(count);
  });
  it('checks lower/range/upper semantics, caps progress, and suppresses partial comparisons', () => {
    const maximum = goalSchema.parse({
      ...manual(50),
      kind: 'maximum',
      min: null,
      max: 50,
    });
    expect(goalProgress(maximum, 60, 1, true)).toEqual({
      percent: 100,
      label: 'Above selected upper limit.',
    });
    expect(goalProgress(maximum, 30, 1, true).label).toBe(
      'Within selected upper limit.',
    );
    expect(goalProgress(manual(70), 80, 1, true).percent).toBe(100);
    expect(goalProgress(manual(70), 40, 1, false).label).toContain(
      'Partial day',
    );
    expect(
      goalSchema.safeParse({ ...manual(10), kind: 'range', max: 5 }).success,
    ).toBe(false);
    expect(
      goalSchema.safeParse({
        ...manual(10),
        kind: 'range',
        max: 100,
        upperLimit: 50,
      }).success,
    ).toBe(false);
  });
  it('uses reviewed calcium/vitamin D RDA and UL only after explicit supported context', () => {
    expect(() => adultReferenceGoals('', '')).toThrow();
    expect(() => adultReferenceGoals('19-50', 'pregnant')).toThrow();
    expect(() => adultReferenceGoals('51-70', 'general-adult')).toThrow();
    const goals = adultReferenceGoals('19-50', 'general-adult');
    expect(goals['1087']?.min).toBe(1000);
    expect(goals['1087']?.upperLimit).toBe(2500);
    expect(goals['1114']?.min).toBe(15);
    expect(goals['1114']?.upperLimit).toBe(100);
    expect(goalProgress(goals['1114']!, 101, 1, true).label).toContain(
      'Above selected upper limit',
    );
    expect(
      goalProfileSchema.safeParse({
        id: crypto.randomUUID(),
        sequence: 1,
        effectiveFrom: '2026-03-01',
        createdAt: new Date().toISOString(),
        goals,
        referenceContext: null,
      }).success,
    ).toBe(false);
  });
});
