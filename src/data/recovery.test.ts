import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NutriLensDB } from './database';
import {
  exportBackup,
  exportEmergencyCopy,
  previewImport,
  applyRecovery,
  previewDeletion,
  readRecoveryState,
} from './recovery-repository';
import {
  parseBackup,
  sha256,
  encodeJson,
  MAX_BACKUP_BYTES,
  boundJson,
} from './backup-models';
import { exportDiaryCsv, csvCell } from './diary-csv';
import {
  coachEntry,
  coachFood,
  coachProfile,
  coachReview,
} from '../../fixtures/coach';
import { defaultPreferences, PREFERENCES_KEY } from '@/lib/preferences';
import { resetPreferences } from './preferences-repository';
import { prepareSession, finishLegacyCleanup } from './maintenance';
import { foodsRepository } from './food-repository';
import { diaryRepository, createRecipeEntry } from './diary-repository';
import { saveRecipe } from './recipe-repository';
import { saveMealTemplate } from './template-repository';
import { defaultCoachSettings } from './coach-models';
import { summarizeEntries } from '@/domain/diary';
import type { Backup } from './backup-models';
let database: NutriLensDB;
beforeEach(() => {
  database = new NutriLensDB(`recovery-${crypto.randomUUID()}`);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await database.delete();
});
async function seed() {
  const food = coachFood('roundtrip', { '1093': 0, '1087': null });
  const entry = coachEntry(food);
  await database.foods.put({ ...food, packId: null });
  await database.diaryEntries.put(entry);
  await database.foodUsage.put({
    foodId: food.id,
    favorite: true,
    lastViewedAt: 123,
    usualGrams: 100,
    lastLoggedAt: 456,
  });
  await database.dayStatuses.put({
    localDate: entry.localDate,
    status: 'complete',
    updatedAt: entry.updatedAt,
  });
  await database.preferences.put({
    id: 'user',
    value: { ...defaultPreferences, onboarded: true, targetsEnabled: true },
    updatedAt: entry.updatedAt,
  });
  await database.goalProfiles.put(coachProfile());
  await database.coachSettings.put({
    ...defaultCoachSettings,
    revision: crypto.randomUUID(),
  });
  await database.foodReviews.put(coachReview(food));
  await database.recommendationFeedback.put({
    id: `${entry.localDate}:addition:${food.id}`,
    localDate: entry.localDate,
    mode: 'addition',
    foodId: food.id,
    value: 'helpful',
    updatedAt: entry.updatedAt,
  });
  await database.entrySnapshots.put({
    id: 'preserved-legacy-id',
    localDate: entry.localDate,
    meal: entry.meal,
    foodId: food.id,
    displayNameSnapshot: food.name,
    grams: 100,
    nutrientSnapshot: food.nutrients,
    sourceVersion: food.release,
  });
  return { food, entry };
}
async function rehash(file: Backup) {
  const { sha256: _old, ...payload } = file;
  void _old;
  return encodeJson({ ...payload, sha256: await sha256(payload) });
}
async function reloadSession() {
  database.sessionGeneration = undefined;
  await prepareSession(database);
}
describe('versioned local backup and recovery', () => {
  it.each(['0.7.0', '0.8.0'] as const)(
    'exports release 0.9 and restores supported %s files without schema changes',
    async (version) => {
      await seed();
      const current = await parseBackup(await exportBackup(database));
      expect(current.appVersion).toBe('0.9.0');
      const previous = { ...current, appVersion: version };
      const preview = await previewImport(
        await rehash(previous),
        'replace',
        database,
      );
      await applyRecovery(preview, 'REPLACE MY DATA', database);
      await reloadSession();
      expect((await parseBackup(await exportBackup(database))).records).toEqual(
        current.records,
      );
    },
  );
  it('roundtrips every personal store, immutable recipe revisions and totals exactly', async () => {
    const { food, entry } = await seed();
    const recipe = await saveRecipe(
      {
        name: 'Synthetic recipe — tests only',
        notes: 'Test',
        ingredients: [
          {
            id: crypto.randomUUID(),
            name: food.name,
            grams: 100,
            foodSnapshot: food,
          },
        ],
        finalYieldGrams: 100,
        servingCount: 1,
      },
      null,
      database,
    );
    await saveRecipe(
      {
        name: 'Synthetic revised recipe — tests only',
        notes: recipe.revision.notes,
        ingredients: recipe.revision.ingredients,
        finalYieldGrams: recipe.revision.finalYieldGrams,
        servingCount: recipe.revision.servingCount,
      },
      recipe.header,
      database,
    );
    const recipeEntry = createRecipeEntry(recipe.revision, {
      localDate: entry.localDate,
      meal: 'dinner',
      grams: 50,
    });
    await database.diaryEntries.put(recipeEntry);
    await saveMealTemplate(
      { name: 'Synthetic saved meal', entries: [entry, recipeEntry] },
      null,
      database,
    );
    const before = (await readRecoveryState(database)).records;
    const totals = summarizeEntries(await database.diaryEntries.toArray());
    const text = await exportBackup(database);
    const file = await parseBackup(text);
    expect(file.records.recipeRevisions).toHaveLength(2);
    expect(file.records.diaryEntries[0]!.nutrientSnapshot['1093']).toBe(0);
    const other = coachEntry(food, '2026-03-09');
    await database.diaryEntries.put(other);
    const preview = await previewImport(text, 'replace', database);
    expect(
      (await readRecoveryState(database)).records.diaryEntries,
    ).toHaveLength(3);
    await applyRecovery(preview, 'REPLACE MY DATA', database);
    expect((await readRecoveryState(database)).records).toEqual(before);
    expect(summarizeEntries(await database.diaryEntries.toArray())).toEqual(
      totals,
    );
    await reloadSession();
    expect((await parseBackup(await exportBackup(database))).records).toEqual(
      file.records,
    );
  });
  it('merges duplicates once and preserves local conflicts and entire goal history', async () => {
    await seed();
    const text = await exportBackup(database);
    const file = await parseBackup(text);
    const identical = await previewImport(text, 'merge', database);
    expect(identical.duplicates).toBe(
      Object.values(file.records).reduce(
        (total, rows) => total + rows.length,
        0,
      ),
    );
    file.records.goalProfiles.push({ ...coachProfile(), sequence: 2 });
    file.records.preferences[0]!.value.theme = 'dark';
    const preview = await previewImport(await rehash(file), 'merge', database);
    expect(preview.duplicates).toBeGreaterThan(0);
    expect(preview.conflicts).toBe(2);
    await applyRecovery(preview, 'MERGE BACKUP', database);
    expect(await database.goalProfiles.count()).toBe(1);
    expect((await database.preferences.get('user'))!.value.theme).toBe(
      'system',
    );
    expect(await database.diaryEntries.count()).toBe(1);
  });
  it('reopens completed days when merged logs are added and never invents completed days', async () => {
    const { food } = await seed();
    const file = await parseBackup(await exportBackup(database));
    file.records.diaryEntries.push(coachEntry(food));
    const preview = await previewImport(await rehash(file), 'merge', database);
    expect(preview.reopenedDays).toBe(1);
    await applyRecovery(preview, 'MERGE BACKUP', database);
    expect((await database.dayStatuses.get('2026-03-08'))!.status).toBe(
      'partial',
    );
    expect(await database.diaryEntries.count()).toBe(2);
  });
  it('keeps a conflicting recipe library together while preserving embedded diary history', async () => {
    const { food, entry } = await seed();
    const first = await saveRecipe(
      {
        name: 'Synthetic first',
        notes: '',
        ingredients: [
          {
            id: crypto.randomUUID(),
            name: food.name,
            grams: 100,
            foodSnapshot: food,
          },
        ],
        finalYieldGrams: 100,
        servingCount: 1,
      },
      null,
      database,
    );
    const text = await exportBackup(database);
    await saveRecipe(
      {
        name: 'Synthetic local revision',
        notes: first.revision.notes,
        ingredients: first.revision.ingredients,
        finalYieldGrams: first.revision.finalYieldGrams,
        servingCount: first.revision.servingCount,
      },
      first.header,
      database,
    );
    const preview = await previewImport(text, 'merge', database);
    expect(preview.conflicts).toBe(1);
    await applyRecovery(preview, 'MERGE BACKUP', database);
    expect((await database.recipes.get(first.header.id))!.name).toBe(
      'Synthetic local revision',
    );
    expect(await database.recipeRevisions.count()).toBe(2);
    expect(await database.diaryEntries.get(entry.id)).toEqual(entry);
  });
  it('rejects stale preview after concurrent local change and does not clear anything', async () => {
    const { food } = await seed();
    const text = await exportBackup(database);
    const preview = await previewImport(text, 'replace', database);
    await database.diaryEntries.put(coachEntry(food, '2026-03-09'));
    await expect(
      applyRecovery(preview, 'REPLACE MY DATA', database),
    ).rejects.toThrow(/changed after/);
    expect(await database.diaryEntries.count()).toBe(2);
  });
  it('rejects missing, incorrect and altered preview confirmations', async () => {
    await seed();
    const p = await previewDeletion(true, database);
    await expect(applyRecovery(p, 'delete', database)).rejects.toThrow(
      /confirmation/,
    );
    p.keepCatalogs = false;
    await expect(applyRecovery(p, 'DELETE MY DATA', database)).rejects.toThrow(
      /confirmation/,
    );
    expect(await database.diaryEntries.count()).toBe(1);
  });
  it('rolls back all clears and puts on an injected quota failure', async () => {
    const { entry } = await seed();
    const text = await exportBackup(database);
    const p = await previewImport(text, 'replace', database);
    const before = await readRecoveryState(database);
    vi.spyOn(database.diaryEntries, 'bulkPut').mockRejectedValueOnce(
      new DOMException('Quota exhausted', 'QuotaExceededError'),
    );
    await expect(applyRecovery(p, 'REPLACE MY DATA', database)).rejects.toThrow(
      /Quota/,
    );
    expect(await readRecoveryState(database)).toEqual(before);
    expect(await database.diaryEntries.get(entry.id)).toEqual(entry);
  });
  it('blocks old open forms and diary Undo after deletion until a fresh session', async () => {
    const { food, entry } = await seed();
    await prepareSession(database);
    const oldTab = new NutriLensDB(database.name);
    await prepareSession(oldTab);
    const undo = await diaryRepository.remove(entry, database);
    await applyRecovery(
      await previewDeletion(true, database),
      'DELETE MY DATA',
      database,
    );
    await expect(foodsRepository.saveCustom(food, oldTab)).rejects.toThrow(
      /Reload/,
    );
    await expect(diaryRepository.undo(undo, database)).rejects.toThrow(
      /Reload/,
    );
    expect(await database.foods.count()).toBe(0);
    expect(await database.diaryEntries.count()).toBe(0);
    oldTab.close();
    await reloadSession();
    await foodsRepository.saveCustom(food, database);
    expect(await database.foods.count()).toBe(1);
  });
  it('deletes all personal stores and legacy copies but preserves USDA foods by default', async () => {
    await seed();
    const usda = {
      ...coachFood('not a production fixture'),
      id: 'usda:999',
      provider: 'usda' as const,
      packId: 'test',
    };
    await database.foods.put(usda);
    localStorage.setItem(PREFERENCES_KEY, 'old copy');
    sessionStorage.setItem('nutrilens.selected-date', '2026-03-08');
    await applyRecovery(
      await previewDeletion(true, database),
      'DELETE MY DATA',
      database,
    );
    for (const rows of Object.values(
      (await readRecoveryState(database)).records,
    ))
      expect(rows).toHaveLength(0);
    expect(await database.foods.count()).toBe(1);
    expect(localStorage.getItem(PREFERENCES_KEY)).toBeNull();
    expect(sessionStorage.getItem('nutrilens.selected-date')).toBeNull();
    await reloadSession();
    await applyRecovery(
      await previewDeletion(false, database),
      'DELETE MY DATA',
      database,
    );
    expect(await database.foods.count()).toBe(0);
  });
  it('records committed-but-pending cleanup, blocks writes, and resumes cleanup on startup', async () => {
    await seed();
    await prepareSession(database);
    localStorage.setItem(PREFERENCES_KEY, 'legacy');
    const p = await previewDeletion(true, database);
    const remove = vi
      .spyOn(Storage.prototype, 'removeItem')
      .mockImplementation(() => {
        throw new Error('Storage blocked');
      });
    expect(await applyRecovery(p, 'DELETE MY DATA', database)).toEqual({
      cleanupPending: true,
    });
    expect(await database.diaryEntries.count()).toBe(0);
    expect(
      (await database.maintenance.get('state'))!.pendingLegacyCleanup,
    ).toBe(true);
    await expect(
      foodsRepository.saveCustom(coachFood('blocked'), database),
    ).rejects.toThrow(/Reload/);
    remove.mockRestore();
    await finishLegacyCleanup(database);
    await reloadSession();
    expect(localStorage.getItem(PREFERENCES_KEY)).toBeNull();
    expect(
      (await database.maintenance.get('state'))!.pendingLegacyCleanup,
    ).toBe(false);
  });
  it('preserves malformed local records for emergency export and permits explicit replacement', async () => {
    await seed();
    const text = await exportBackup(database);
    await database.goalProfiles.put({
      id: crypto.randomUUID(),
      sequence: 2,
    } as never);
    await expect(exportBackup(database)).rejects.toThrow();
    const raw = JSON.parse(await exportEmergencyCopy(database));
    expect(raw.format).toBe('nutrilens-recovery');
    expect(raw.records.goalProfiles).toHaveLength(2);
    await expect(
      previewImport(encodeJson(raw), 'replace', database),
    ).rejects.toThrow();
    await expect(previewImport(text, 'merge', database)).rejects.toThrow();
    await applyRecovery(
      await previewImport(text, 'replace', database),
      'REPLACE MY DATA',
      database,
    );
    expect(await database.goalProfiles.count()).toBe(1);
  });
  it('upgrades schema v5 without rewriting records', async () => {
    const old = new Dexie(database.name);
    old
      .version(5)
      .stores({ preferences: 'id', diaryEntries: 'id', coachSettings: 'id' });
    const entry = coachEntry(coachFood('migration'));
    await old.table('diaryEntries').put(entry);
    old.close();
    await database.open();
    expect(database.verno).toBe(6);
    expect(await database.diaryEntries.get(entry.id)).toEqual(entry);
    expect(await database.maintenance.count()).toBe(0);
  });
  it('rejects damaged, future, duplicate, invalid math and oversized files before any writes', async () => {
    await seed();
    const text = await exportBackup(database);
    const baseline = await readRecoveryState(database);
    await expect(parseBackup('{bad')).rejects.toThrow();
    await expect(parseBackup(' '.repeat(MAX_BACKUP_BYTES + 1))).rejects.toThrow(
      /25 MiB/,
    );
    const damaged = JSON.parse(text);
    damaged.records.preferences[0].value.theme = 'dark';
    await expect(parseBackup(JSON.stringify(damaged))).rejects.toThrow(
      /checksum/,
    );
    const future = JSON.parse(text);
    future.formatVersion = 2;
    await expect(parseBackup(JSON.stringify(future))).rejects.toThrow();
    for (const mutate of [
      (f: Backup) => f.records.diaryEntries.push(f.records.diaryEntries[0]!),
      (f: Backup) => {
        f.records.diaryEntries[0]!.grams = 123;
      },
      (f: Backup) =>
        f.records.goalProfiles.push({
          ...f.records.goalProfiles[0]!,
          id: crypto.randomUUID(),
        }),
      (f: Backup) =>
        f.records.dayStatuses.push({
          localDate: '2026-03-09',
          status: 'complete',
          updatedAt: '2026-03-01T00:00:00Z',
        }),
    ]) {
      const file = await parseBackup(text);
      mutate(file);
      await expect(parseBackup(await rehash(file))).rejects.toThrow();
    }
    expect(await readRecoveryState(database)).toEqual(baseline);
  });
  it('bounds nested objects and rejects dangerous keys', () => {
    let deep: unknown = null;
    for (let i = 0; i < 42; i++) deep = { next: deep };
    expect(() => boundJson(deep)).toThrow(/nesting/);
    expect(() => boundJson(JSON.parse('{"__proto__":{}}'))).toThrow(
      /object key/,
    );
    expect(() => boundJson({ x: Infinity })).toThrow();
    expect(() => boundJson(new Date())).toThrow(/non-JSON/);
    expect(() => boundJson(new Map())).toThrow(/non-JSON/);
  });
});
it('emergency export includes a damaged custom provider and deletion removes it', async () => {
  const { food } = await seed();
  await database.foods.update(food.id, { provider: 'usda' });
  await expect(exportBackup(database)).rejects.toThrow();
  const raw = JSON.parse(await exportEmergencyCopy(database));
  expect(raw.records.customFoods).toHaveLength(1);
  expect(raw.records.customFoods[0].id).toBe(food.id);
  await applyRecovery(
    await previewDeletion(true, database),
    'DELETE MY DATA',
    database,
  );
  expect(await database.foods.count()).toBe(0);
});

it('stale preference reset cannot remove or resurrect legacy data after recovery', async () => {
  await seed();
  await prepareSession(database);
  const other = new NutriLensDB(database.name);
  await prepareSession(other);
  await applyRecovery(
    await previewDeletion(true, database),
    'DELETE MY DATA',
    database,
  );
  localStorage.setItem(PREFERENCES_KEY, 'new browser-local copy');
  await expect(resetPreferences(other)).rejects.toThrow(/Reload/);
  expect(localStorage.getItem(PREFERENCES_KEY)).toBe('new browser-local copy');
  expect(await database.preferences.count()).toBe(0);
  other.close();
});

describe('spreadsheet export', () => {
  it.each([
    '=1+2',
    '+SUM(A1)',
    '-1+2',
    '@cmd',
    '\tvalue',
    '\rvalue',
    '\nvalue',
    '  =1',
    '\u200b＝1',
    '＠SUM(A1)',
  ])('quotes and prefixes formula-like input %j', (text) => {
    expect(csvCell(text)).toBe(`"'${text.replaceAll('"', '""')}"`);
  });
  it('quotes separators, quotes, newline, unknowns and measured zero', () => {
    expect(csvCell('food,"label"\nline')).toBe('"food,""label""\nline"');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(0)).toBe('"0"');
  });
  it('exports actual full-precision amounts, snapshots, nullable values, and inclusive date ranges', async () => {
    const { food, entry } = await seed();
    await database.diaryEntries.put(coachEntry(food, '2026-03-09', 33.333));
    const csv = await exportDiaryCsv('2026-03-08', '2026-03-08', database);
    expect(csv).toContain(entry.id);
    expect(csv).not.toContain('2026-03-09');
    expect(csv).toContain('1093_mg_complete');
    expect(csv).toContain('"0"');
    expect(await exportDiaryCsv('2026-03-09', undefined, database)).toContain(
      String((33.333 * 10) / 100),
    );
    await expect(
      exportDiaryCsv('2026-03-09', '2026-03-08', database),
    ).rejects.toThrow(/date range/);
    await expect(
      exportDiaryCsv('invalid', undefined, database),
    ).rejects.toThrow(/date range/);
  });
});
