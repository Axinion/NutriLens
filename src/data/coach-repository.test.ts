import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  coachEntry,
  coachFood,
  coachProfile,
  coachReview,
} from '../../fixtures/coach';
import rawFoods from '../../fixtures/usda/foods.json';
import { NutriLensDB } from './database';
import { foodSchema } from './models';
import { defaultCoachSettings } from './coach-models';
import { defaultPreferences } from '@/lib/preferences';
import {
  applyRecommendation,
  readCoachState,
  recommendationStamp,
  removeFoodReview,
  restoreDismissed,
  saveCoachSettings,
  saveFeedback,
  saveFoodReview,
} from './coach-repository';
import { diaryRepository } from './diary-repository';
import {
  rankRecommendations,
  type RankingSelection,
} from '@/domain/recommendations';

let database: NutriLensDB;
const date = '2026-03-08';
const source = coachFood('source'),
  alternative = coachFood('alternative', { '1003': 20, '1079': 6, '1093': 0 });
const selection: RankingSelection = {
  mode: 'addition',
  objectives: ['1003', '1079'],
  foodId: '',
  entryId: '',
  anchorId: '',
  grams: 100,
};
beforeEach(async () => {
  database = new NutriLensDB(`coach-${crypto.randomUUID()}`);
  await database.preferences.put({
    id: 'user',
    value: { ...defaultPreferences, onboarded: true, targetsEnabled: true },
    updatedAt: '2026-03-01T00:00:00Z',
  });
  await database.foods.put({ ...alternative, packId: null });
  await database.diaryEntries.put(coachEntry(source));
  await database.goalProfiles.put(coachProfile());
  await database.dayStatuses.put({
    localDate: date,
    status: 'complete',
    updatedAt: '2026-03-01T00:00:00Z',
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await database.delete();
});
async function decision(mode: 'addition' | 'swap' = 'addition') {
  const state = await readCoachState(date, database);
  const chosen = {
    ...selection,
    mode,
    entryId: state.context.entries[0]!.id,
    anchorId: source.portions[0]!.id,
  };
  const item = rankRecommendations(state.context, chosen).items[0]!;
  expect(item).toBeDefined();
  return { state, chosen, item, stamp: recommendationStamp(state, item) };
}
describe('transactional coach application and persistent evidence', () => {
  it('reads recommendations without writing intake or completion', async () => {
    const before = await Promise.all(
      database.tables.map((table) => table.toArray()),
    );
    await decision();
    expect(
      await Promise.all(database.tables.map((table) => table.toArray())),
    ).toEqual(before);
  });
  it('confirms additions with explicit destination and reopens completion; Undo restores snapshots', async () => {
    const d = await decision();
    const change = await applyRecommendation(
      d.item,
      d.chosen,
      d.stamp,
      'dinner',
      database,
    );
    expect(change.before).toHaveLength(0);
    expect(change.after[0]).toMatchObject({
      meal: 'dinner',
      localDate: date,
      foodId: alternative.id,
      grams: 100,
    });
    expect((await database.dayStatuses.get(date))!.status).toBe('partial');
    await diaryRepository.undo(change, database);
    expect(await database.diaryEntries.count()).toBe(1);
  });
  it('atomically swaps only the intended food, preserving identity/timezone and supporting Undo', async () => {
    const d = await decision('swap'),
      original = d.state.context.entries[0]!;
    const change = await applyRecommendation(
      d.item,
      d.chosen,
      d.stamp,
      'snacks',
      database,
    );
    expect(await database.diaryEntries.count()).toBe(1);
    expect(change.after[0]).toMatchObject({
      id: original.id,
      originalTimezone: original.originalTimezone,
      createdAt: original.createdAt,
      foodId: alternative.id,
      meal: original.meal,
    });
    expect(change.after[0]!.portionSnapshot?.label).toBe('1 cup');
    await diaryRepository.undo(change, database);
    expect(await database.diaryEntries.get(original.id)).toMatchObject({
      id: original.id,
      foodSnapshot: original.foodSnapshot,
      nutrientSnapshot: original.nutrientSnapshot,
      createdAt: original.createdAt,
      originalTimezone: original.originalTimezone,
    });
    expect((await database.diaryEntries.get(original.id))!.revision).not.toBe(
      original.revision,
    );
  });
  it.each([
    'entry',
    'status',
    'goal',
    'source',
    'filters',
    'review',
    'preferences',
    'feedback',
  ] as const)(
    'rejects a stale %s before changing diary records',
    async (field) => {
      const d = await decision();
      if (field === 'entry')
        await database.diaryEntries.update(d.state.context.entries[0]!.id, {
          revision: crypto.randomUUID(),
        });
      if (field === 'status')
        await database.dayStatuses.update(date, { status: 'partial' });
      if (field === 'goal')
        await database.goalProfiles.put({ ...coachProfile(), sequence: 2 });
      if (field === 'source')
        await database.foods.update(alternative.id, {
          release: 'source-changed-test-only',
        });
      if (field === 'filters')
        await saveCoachSettings(
          { ...defaultCoachSettings, preferredOnly: true },
          database,
        );
      if (field === 'review')
        await saveFoodReview(
          coachReview(alternative, { diet: 'vegan' }),
          null,
          database,
        );
      if (field === 'preferences')
        await database.preferences.update('user', {
          value: { ...d.state.preferences, targetsEnabled: false },
        });
      if (field === 'feedback')
        await saveFeedback(
          date,
          'addition',
          alternative.id,
          'dismissed',
          database,
        );
      const before = await database.diaryEntries.toArray();
      await expect(
        applyRecommendation(d.item, d.chosen, d.stamp, 'lunch', database),
      ).rejects.toThrow(/changed|fresh/);
      expect(await database.diaryEntries.toArray()).toEqual(before);
    },
  );
  it('rolls back failed addition/swap writes, preserving status and usage', async () => {
    const d = await decision('swap');
    const before = await Promise.all([
      database.diaryEntries.toArray(),
      database.dayStatuses.toArray(),
      database.foodUsage.toArray(),
    ]);
    vi.spyOn(database.foodUsage, 'put').mockRejectedValueOnce(
      new DOMException('Synthetic quota test', 'QuotaExceededError'),
    );
    await expect(
      applyRecommendation(d.item, d.chosen, d.stamp, 'lunch', database),
    ).rejects.toThrow();
    expect(
      await Promise.all([
        database.diaryEntries.toArray(),
        database.dayStatuses.toArray(),
        database.foodUsage.toArray(),
      ]),
    ).toEqual(before);
  });
  it('saves source-specific reviews and filters with stale-write protection, never rewriting source nutrients', async () => {
    const before = await database.foods.get(alternative.id);
    const review = await saveFoodReview(
      coachReview(alternative, { diet: 'vegan' }),
      null,
      database,
    );
    await expect(saveFoodReview(review, null, database)).rejects.toThrow(
      'another tab',
    );
    expect(await database.foods.get(alternative.id)).toEqual(before);
    const settings = await saveCoachSettings(
      { ...defaultCoachSettings, diet: 'vegan' },
      database,
    );
    await expect(
      saveCoachSettings(defaultCoachSettings, database),
    ).rejects.toThrow('another tab');
    database.close();
    await database.open();
    expect(
      (await readCoachState(date, database)).context.settings.revision,
    ).toBe(settings.revision);
    await removeFoodReview(review, database);
    expect(await database.foodReviews.count()).toBe(0);
  });
  it('preserves review and filter records after quota errors, and invalidates changed-source evidence', async () => {
    vi.spyOn(database.foodReviews, 'put').mockRejectedValueOnce(
      new DOMException('Quota', 'QuotaExceededError'),
    );
    await expect(
      saveFoodReview(
        coachReview(alternative, { diet: 'vegan' }),
        null,
        database,
      ),
    ).rejects.toThrow();
    expect(await database.foodReviews.count()).toBe(0);
    await database.foods.update(alternative.id, {
      release: 'changed-test-only',
    });
    await expect(
      saveFoodReview(
        coachReview(alternative, { diet: 'vegan' }),
        null,
        database,
      ),
    ).rejects.toThrow('source changed');
  });
  it('persists helpful/dismissed feedback per day/mode and restores only requested dismissals', async () => {
    await saveFeedback(date, 'addition', alternative.id, 'dismissed', database);
    await saveFeedback(date, 'swap', alternative.id, 'dismissed', database);
    expect(
      rankRecommendations(
        (await readCoachState(date, database)).context,
        selection,
      ).items,
    ).toHaveLength(0);
    await restoreDismissed(date, 'addition', database);
    expect(
      rankRecommendations(
        (await readCoachState(date, database)).context,
        selection,
      ).items,
    ).toHaveLength(1);
    expect(await database.recommendationFeedback.count()).toBe(1);
    await saveFeedback(date, 'addition', alternative.id, 'helpful', database);
    expect(await database.recommendationFeedback.count()).toBe(2);
  });
  it('upgrades a real version 4 diary without rewriting any existing data', async () => {
    const oldName = `coach-upgrade-${crypto.randomUUID()}`,
      old = new Dexie(oldName);
    const real = foodSchema.parse(
        rawFoods.find((food) => food.id === 'usda:173944'),
      ),
      entry = coachEntry(real);
    old.version(4).stores({
      preferences: 'id',
      foods:
        'id, packId, provider, &[provider+sourceId], dataset, category, brand',
      catalogs: 'id, version, installedAt',
      foodUsage: 'foodId, lastViewedAt',
      entrySnapshots: 'id, localDate, [localDate+meal]',
      diaryEntries:
        'id, localDate, [localDate+meal], foodId, createdAt, recipeId',
      dayStatuses: 'localDate, status',
      goalProfiles: 'id, effectiveFrom, &sequence',
      recipes: 'id, updatedAt',
      recipeRevisions: 'id, recipeId, &[recipeId+number]',
      mealTemplates: 'id, updatedAt',
    });
    await old.table('diaryEntries').put(entry);
    await old.table('foods').put({ ...real, packId: 'usda-starter' });
    old.close();
    const current = new NutriLensDB(oldName);
    try {
      await current.open();
      expect(current.verno).toBe(5);
      expect(await current.diaryEntries.get(entry.id)).toEqual(entry);
      expect(await current.coachSettings.count()).toBe(0);
      expect(await current.foodReviews.count()).toBe(0);
      expect(await current.recommendationFeedback.count()).toBe(0);
    } finally {
      await current.delete();
    }
  });
  it('rejects corrupt source or feedback records without modifying diary history', async () => {
    await database.recommendationFeedback.put({
      id: 'bad-test-record',
      localDate: date,
    } as never);
    await expect(readCoachState(date, database)).rejects.toThrow();
    expect(await database.diaryEntries.count()).toBe(1);
  });
});
