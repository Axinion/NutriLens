import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import rawFoods from '../../fixtures/usda/foods.json';
import { NutriLensDB } from './database';
import { foodSchema } from './models';
import { createEntry, diaryRepository } from './diary-repository';
import { readInsightDays } from './insights-repository';
import {
  initializePreferences,
  writePreferences,
} from './preferences-repository';
import { defaultPreferences } from '@/lib/preferences';

let database: NutriLensDB;
const food = foodSchema.parse(
  rawFoods.find((food) => food.id === 'usda:173944'),
);
const range = { start: '2026-03-02', end: '2026-03-08' };
beforeEach(() => {
  database = new NutriLensDB(`insights-test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await database.delete();
});

it('reads real USDA snapshots inclusively and never writes, including after catalog removal', async () => {
  const before = createEntry(food, {
    localDate: '2026-03-01',
    meal: 'lunch',
    grams: 100,
  });
  const first = createEntry(food, {
    localDate: range.start,
    meal: 'lunch',
    grams: 100,
  });
  const last = createEntry(food, {
    localDate: range.end,
    meal: 'lunch',
    grams: 50,
  });
  await database.diaryEntries.bulkPut([before, first, last]);
  await database.dayStatuses.put({
    localDate: first.localDate,
    status: 'complete',
    updatedAt: first.createdAt,
  });
  const saved = await Promise.all(
    database.tables.map((table) => table.toArray()),
  );
  const days = await readInsightDays(range, database);
  expect(days[0]).toMatchObject({
    status: 'complete',
    summary: { known: { '1008': 89 }, count: 1 },
  });
  expect(days[6]).toMatchObject({
    status: 'partial',
    summary: { known: { '1008': 44.5 }, count: 1 },
  });
  expect(
    await Promise.all(database.tables.map((table) => table.toArray())),
  ).toEqual(saved);
});
it('reacts to completed-day edits by excluding the reopened day', async () => {
  const result = await diaryRepository.add(
    food,
    { localDate: range.start, meal: 'lunch', grams: 100 },
    database,
  );
  await database.dayStatuses.put({
    localDate: range.start,
    status: 'complete',
    updatedAt: new Date().toISOString(),
  });
  expect((await readInsightDays(range, database))[0]!.status).toBe('complete');
  await diaryRepository.edit(
    result.after[0]!,
    { localDate: range.start, meal: 'lunch', grams: 50 },
    database,
  );
  expect((await readInsightDays(range, database))[0]!).toMatchObject({
    status: 'partial',
    summary: { known: { '1008': 44.5 } },
  });
});
it('rejects corrupt records and read failures without erasing stored copies', async () => {
  const invalid = {
    ...createEntry(food, { localDate: range.start, meal: 'lunch', grams: 100 }),
    nutrientSnapshot: {},
  };
  await database.diaryEntries.put(invalid as never);
  await expect(readInsightDays(range, database)).rejects.toThrow();
  expect(await database.diaryEntries.get(invalid.id)).toEqual(invalid);
  await database.diaryEntries.clear();
  vi.spyOn(database.goalProfiles, 'toArray').mockRejectedValueOnce(
    new Error('Read denied — tests only'),
  );
  await expect(readInsightDays(range, database)).rejects.toThrow('Read denied');
  expect(await database.diaryEntries.count()).toBe(0);
});
it('reads legacy preferences with Monday default and persists Sunday without changing goal history', async () => {
  const legacy = { ...defaultPreferences } as Partial<
    typeof defaultPreferences
  >;
  delete legacy.weekStart;
  await database.preferences.put({
    id: 'user',
    value: legacy as typeof defaultPreferences,
    updatedAt: '2026-03-01T00:00:00Z',
  });
  const initialized = await initializePreferences(database);
  expect(initialized.preferences.weekStart).toBe('monday');
  const goals = await database.goalProfiles.toArray();
  await writePreferences(
    { ...initialized.preferences, weekStart: 'sunday' },
    database,
  );
  database.close();
  await database.open();
  expect((await initializePreferences(database)).preferences.weekStart).toBe(
    'sunday',
  );
  expect(await database.goalProfiles.toArray()).toEqual(goals);
});
