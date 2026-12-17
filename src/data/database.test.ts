import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import realFoods from '../../fixtures/usda/foods.json';
import originalManifest from '../../public/catalog/usda-starter.manifest.json';
import { NutriLensDB } from './database';
import { foodSchema, manifestSchema } from './models';
import {
  installValidated,
  removePack,
  loadManifest,
  sha256,
  boundedBytes,
} from './catalog';
import {
  initializePreferences,
  writePreferences,
} from './preferences-repository';
import { buildCustomFood, foodsRepository } from './food-repository';
import { defaultPreferences, PREFERENCES_KEY } from '@/lib/preferences';

let database: NutriLensDB;
const foods = realFoods.slice(0, 2).map((food) => foodSchema.parse(food));
const manifest = manifestSchema.parse({
  ...originalManifest,
  count: 2,
  compressedBytes: 1,
  rawBytes: 1,
  chunks: [{ ...originalManifest.chunks[0], count: 2, bytes: 1, rawBytes: 1 }],
});
beforeEach(() => {
  database = new NutriLensDB(`test-${crypto.randomUUID()}`);
});
afterEach(async () => {
  await database.delete();
});

describe('versioned transactional persistence', () => {
  it('upgrades a v1 database without losing preferences', async () => {
    const old = new Dexie(database.name);
    old.version(1).stores({ preferences: 'id' });
    await old.table('preferences').put({
      id: 'user',
      value: { ...defaultPreferences, onboarded: true },
      updatedAt: '2026-12-17T00:00:00Z',
    });
    old.close();
    await database.open();
    expect((await database.preferences.get('user'))?.value.onboarded).toBe(
      true,
    );
    expect(database.tables.map((table) => table.name)).toContain(
      'entrySnapshots',
    );
  });
  it('migrates validated legacy settings and removes the old key only after commit', async () => {
    const settings = {
      ...defaultPreferences,
      onboarded: true,
      theme: 'dark' as const,
    };
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(settings));
    const result = await initializePreferences(database);
    expect(result.preferences).toEqual(settings);
    expect((await database.preferences.get('user'))?.value).toEqual(settings);
    expect(localStorage.getItem(PREFERENCES_KEY)).toBeNull();
  });
  it('preserves corrupt legacy settings and unsupported database records', async () => {
    localStorage.setItem(PREFERENCES_KEY, '{broken');
    expect((await initializePreferences(database)).canWrite).toBe(false);
    expect(await database.preferences.count()).toBe(0);
    expect(localStorage.getItem(PREFERENCES_KEY)).toBe('{broken');
    await database.preferences.put({
      id: 'user',
      value: {
        ...defaultPreferences,
        schemaVersion: 99,
      } as unknown as typeof defaultPreferences,
      updatedAt: 'test',
    });
    expect((await initializePreferences(database)).canWrite).toBe(false);
    expect((await database.preferences.get('user'))?.value.schemaVersion).toBe(
      99,
    );
  });
  it('keeps legacy data if migration writes fail', async () => {
    const value = JSON.stringify({ ...defaultPreferences, onboarded: true });
    localStorage.setItem(PREFERENCES_KEY, value);
    vi.spyOn(database.preferences, 'add').mockRejectedValue(
      new DOMException('Quota', 'QuotaExceededError'),
    );
    expect((await initializePreferences(database)).issue).not.toBeNull();
    expect(localStorage.getItem(PREFERENCES_KEY)).toBe(value);
    expect(await database.preferences.count()).toBe(0);
  });
  it('roundtrips preferences through a closed and reopened database', async () => {
    await writePreferences(
      { ...defaultPreferences, units: 'imperial' },
      database,
    );
    database.close();
    await database.open();
    expect((await initializePreferences(database)).preferences.units).toBe(
      'imperial',
    );
  });
  it('installs atomically, removes only source foods, and preserves custom foods and snapshots', async () => {
    await installValidated(manifest, foods, database);
    const custom = buildCustomFood({
      name: 'Synthetic storage label',
      brand: '',
      category: '',
      basis: 'per100g',
      basisGrams: 100,
      values: { '1003': { value: '10', unit: 'g' } },
    });
    await foodsRepository.saveCustom(custom, database);
    // Synthetic historical snapshot tests the storage contract; no diary UI is implemented.
    const snapshot = {
      id: 'synthetic-history',
      localDate: '2026-12-17',
      meal: 'lunch',
      foodId: foods[0]!.id,
      displayNameSnapshot: foods[0]!.name,
      grams: 100,
      nutrientSnapshot: foods[0]!.nutrients,
      sourceVersion: 'test-only',
    };
    await database.entrySnapshots.add(snapshot);
    await removePack('usda-starter', database);
    expect(await database.foods.count()).toBe(1);
    expect((await database.foods.get(custom.id))?.nutrients['1003']).toBe(10);
    expect(await database.entrySnapshots.get(snapshot.id)).toEqual(snapshot);
  });
  it('rolls back a failed catalog replacement', async () => {
    await installValidated(manifest, foods, database);
    const previous = await database.foods.toArray();
    vi.spyOn(database.foods, 'bulkPut').mockRejectedValue(
      new DOMException('Quota', 'QuotaExceededError'),
    );
    await expect(installValidated(manifest, foods, database)).rejects.toThrow();
    expect(await database.foods.toArray()).toEqual(previous);
    expect((await database.catalogs.get(manifest.id))?.count).toBe(2);
  });
  it('rejects duplicate IDs and conflicts with another installed source pack', async () => {
    await expect(
      installValidated(manifest, [foods[0]!, foods[0]!], database),
    ).rejects.toThrow(/duplicate/);
    await database.foods.put({ ...foods[0]!, packId: 'different-pack' });
    await expect(installValidated(manifest, foods, database)).rejects.toThrow(
      /conflicts/,
    );
    expect(await database.foods.count()).toBe(1);
  });
  it('preserves snapshots through custom food edits and deletion', async () => {
    const input = {
      name: 'Synthetic label history',
      brand: '',
      category: '',
      basis: 'per100g' as const,
      basisGrams: 100,
      values: { '1003': { value: '10', unit: 'g' } },
    };
    const first = buildCustomFood(input);
    await foodsRepository.saveCustom(first, database);
    await database.entrySnapshots.add({
      id: 'synthetic-history',
      localDate: '2026-12-17',
      meal: 'lunch',
      foodId: first.id,
      displayNameSnapshot: first.name,
      grams: 100,
      nutrientSnapshot: first.nutrients,
      sourceVersion: first.release,
    });
    await foodsRepository.saveCustom(
      buildCustomFood({
        ...input,
        id: first.id,
        values: { '1003': { value: '20', unit: 'g' } },
      }),
      database,
    );
    await foodsRepository.removeCustom(first.id, database);
    expect(
      (await database.entrySnapshots.get('synthetic-history'))
        ?.nutrientSnapshot['1003'],
    ).toBe(10);
  });
});

describe('catalog trust and input bounds', () => {
  it('rejects altered manifests before database mutation', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ...originalManifest, count: 1 })),
        ),
    );
    await expect(loadManifest('usda-starter')).rejects.toThrow(/checksum/);
    expect(await database.foods.count()).toBe(0);
    vi.unstubAllGlobals();
  });
  it('rejects invalid manifest paths, counts, units and schemas', () => {
    expect(
      manifestSchema.safeParse({
        ...originalManifest,
        chunks: [{ ...originalManifest.chunks[0], path: '../escape.json.gz' }],
      }).success,
    ).toBe(false);
    expect(
      manifestSchema.safeParse({ ...originalManifest, schemaVersion: 99 })
        .success,
    ).toBe(false);
    expect(
      manifestSchema.safeParse({ ...originalManifest, nutrientSchema: {} })
        .success,
    ).toBe(false);
  });
  it('bounds expanded streams and verifies standard hashes', async () => {
    await expect(
      boundedBytes(new Blob(['too large']).stream(), 3),
    ).rejects.toThrow(/size limit/);
    expect(await sha256(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
