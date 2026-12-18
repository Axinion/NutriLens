import type { Table } from 'dexie';
import { db, type NutriLensDB } from './database';
import { PREFERENCES_KEY } from '@/lib/preferences';
import { finishLegacyCleanup } from './maintenance';
import {
  canonicalJson,
  encodeJson,
  parseBackup,
  payloadSchema,
  recordKey,
  recordNames,
  sha256,
  validateRecords,
} from './backup-models';
import type { BackupRecords } from './backup-models';

export type RawRecords = Record<keyof BackupRecords, unknown[]>;
function isPersonalFood(row: { provider?: string; id?: string }) {
  // A damaged custom record must remain in the emergency archive even if its
  // provider field was corrupted to USDA. Only USDA identities are cache.
  return row.provider !== 'usda' || !/^usda:\d+$/.test(row.id ?? '');
}
function userTable(database: NutriLensDB, name: keyof BackupRecords): Table {
  return database[name === 'customFoods' ? 'foods' : name];
}
function userTables(database: NutriLensDB) {
  return recordNames.map((name) => userTable(database, name));
}
function allTables(database: NutriLensDB) {
  return [...userTables(database), database.catalogs, database.maintenance];
}
async function readRaw(database: NutriLensDB) {
  const entries = await Promise.all(
    recordNames.map(async (name) => {
      const rows: unknown[] = await userTable(database, name).toArray();
      return [
        name,
        rows
          .filter(
            (row) =>
              name !== 'customFoods' ||
              isPersonalFood(row as { provider?: string; id?: string }),
          )
          .sort((a, b) => recordKey(name, a).localeCompare(recordKey(name, b))),
      ] as const;
    }),
  );
  return {
    records: Object.fromEntries(entries) as RawRecords,
    catalogReferences: await database.catalogs.toArray(),
    maintenance: (await database.maintenance.get('state')) ?? null,
  };
}
export async function readRecoveryState(database: NutriLensDB = db) {
  return database.transaction('r', allTables(database), () =>
    readRaw(database),
  );
}
function legacyStamp() {
  return localStorage.getItem(PREFERENCES_KEY);
}
export async function exportBackup(database: NutriLensDB = db) {
  const raw = await readRecoveryState(database);
  if (raw.maintenance?.pendingLegacyCleanup)
    throw new Error('Finish recovery cleanup before exporting a new backup.');
  if (legacyStamp() !== null)
    throw new Error(
      'Legacy settings still exist. Reload to migrate them, or save an emergency copy before recovery.',
    );
  const payload = payloadSchema.parse({
    format: 'nutrilens-backup',
    formatVersion: 1,
    dataSchemaVersion: 6,
    appVersion: '0.9.0',
    exportedAt: new Date().toISOString(),
    catalogReferences: raw.catalogReferences,
    records: validateRecords(raw.records),
  });
  return encodeJson({ ...payload, sha256: await sha256(payload) });
}
export async function exportEmergencyCopy(database: NutriLensDB = db) {
  const raw = await readRecoveryState(database);
  let legacy: string | null;
  try {
    legacy = legacyStamp();
  } catch {
    throw new Error(
      'Legacy browser storage cannot be read. Allow browser storage before creating a complete emergency copy.',
    );
  }
  return encodeJson({
    format: 'nutrilens-recovery',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    warning:
      'Unvalidated emergency copy. Not importable as a backup. Inspect and repair a COPY; preserve this original.',
    records: raw.records,
    catalogReferences: raw.catalogReferences,
    legacyPreferences: legacy,
  });
}
export type ImportMode = 'merge' | 'replace';
export type Preview = {
  kind: ImportMode | 'delete';
  exportedAt: string | null;
  incoming: Record<string, number>;
  current: Record<string, number>;
  result: Record<string, number>;
  duplicates: number;
  conflicts: number;
  reopenedDays: number;
  keepCatalogs: boolean;
};
type Plan = {
  database: NutriLensDB;
  stamp: string;
  legacy: string | null;
  records: BackupRecords | null;
  previewStamp: string;
};
const plans = new WeakMap<Preview, Plan>();
function counts(records: RawRecords) {
  return Object.fromEntries(
    recordNames.map((name) => [name, records[name].length]),
  );
}
function mergeRecords(local: BackupRecords, incoming: BackupRecords) {
  const result = structuredClone(local);
  let duplicates = 0,
    conflicts = 0;
  // A library recipe and ALL its stored revisions merge as one group.
  const blockedRecipes = new Set<string>();
  for (const header of incoming.recipes) {
    const old = local.recipes.find((r) => r.id === header.id);
    const versions = incoming.recipeRevisions.filter(
      (r) => r.recipeId === header.id,
    );
    if (
      (old && canonicalJson(old) !== canonicalJson(header)) ||
      versions.some((r) =>
        local.recipeRevisions.some(
          (v) =>
            (v.id === r.id ||
              (v.recipeId === r.recipeId && v.number === r.number)) &&
            canonicalJson(v) !== canonicalJson(r),
        ),
      )
    )
      blockedRecipes.add(header.id);
  }
  const addedDates = new Set<string>();
  const conflictDates = new Set<string>();
  for (const name of recordNames) {
    if (name === 'dayStatuses') continue;
    const existing = new Map(
      local[name].map((row) => [recordKey(name, row), row]),
    );
    for (const row of incoming[name]) {
      const previous = existing.get(recordKey(name, row));
      const same =
        previous !== undefined &&
        canonicalJson(previous) === canonicalJson(row);
      const blocked =
        (name === 'goalProfiles' && local.goalProfiles.length > 0) ||
        (name === 'recipes' &&
          blockedRecipes.has((row as BackupRecords['recipes'][number]).id)) ||
        (name === 'recipeRevisions' &&
          blockedRecipes.has(
            (row as BackupRecords['recipeRevisions'][number]).recipeId,
          ));
      if (same) duplicates++;
      else if (previous !== undefined || blocked) {
        conflicts++;
        if (name === 'diaryEntries')
          conflictDates.add(
            (row as BackupRecords['diaryEntries'][number]).localDate,
          );
      } else {
        (result[name] as unknown[]).push(structuredClone(row));
        if (name === 'diaryEntries')
          addedDates.add(
            (row as BackupRecords['diaryEntries'][number]).localDate,
          );
      }
    }
  }
  let reopenedDays = 0;
  const dates = new Set([
    ...local.dayStatuses.map((d) => d.localDate),
    ...incoming.dayStatuses.map((d) => d.localDate),
    ...addedDates,
  ]);
  result.dayStatuses = [...dates].sort().map((date) => {
    const old = local.dayStatuses.find((d) => d.localDate === date);
    const next = incoming.dayStatuses.find((d) => d.localDate === date);
    if (old && next) {
      if (canonicalJson(old) === canonicalJson(next)) duplicates++;
      else conflicts++;
    }
    const localHasEntries = local.diaryEntries.some(
      (e) => e.localDate === date,
    );
    if (addedDates.has(date) && (localHasEntries || conflictDates.has(date))) {
      if (old?.status === 'complete') reopenedDays++;
      return {
        localDate: date,
        status: 'partial' as const,
        updatedAt: new Date().toISOString(),
      };
    }
    if (old) return old;
    if (next && !conflictDates.has(date)) return next;
    return {
      localDate: date,
      status: 'partial' as const,
      updatedAt: new Date().toISOString(),
    };
  });
  return {
    records: validateRecords(result),
    duplicates,
    conflicts,
    reopenedDays,
  };
}
export async function previewImport(
  text: string,
  mode: ImportMode,
  database: NutriLensDB = db,
): Promise<Preview> {
  const backup = await parseBackup(text);
  const raw = await readRecoveryState(database);
  if (raw.maintenance?.pendingLegacyCleanup)
    throw new Error('Finish recovery cleanup first.');
  const merged =
    mode === 'merge'
      ? mergeRecords(validateRecords(raw.records), backup.records)
      : {
          records: backup.records,
          duplicates: 0,
          conflicts: 0,
          reopenedDays: 0,
        };
  const preview: Preview = {
    kind: mode,
    exportedAt: backup.exportedAt,
    incoming: counts(backup.records),
    current: counts(raw.records),
    result: counts(merged.records),
    duplicates: merged.duplicates,
    conflicts: merged.conflicts,
    reopenedDays: merged.reopenedDays,
    keepCatalogs: true,
  };
  plans.set(preview, {
    database,
    stamp: canonicalJson(raw),
    legacy: legacyStamp(),
    records: structuredClone(merged.records),
    previewStamp: canonicalJson(preview),
  });
  return preview;
}
export async function previewDeletion(
  keepCatalogs: boolean,
  database: NutriLensDB = db,
): Promise<Preview> {
  const raw = await readRecoveryState(database);
  const preview: Preview = {
    kind: 'delete',
    exportedAt: null,
    incoming: {},
    current: counts(raw.records),
    result: Object.fromEntries(recordNames.map((n) => [n, 0])),
    duplicates: 0,
    conflicts: 0,
    reopenedDays: 0,
    keepCatalogs,
  };
  plans.set(preview, {
    database,
    stamp: canonicalJson(raw),
    legacy: legacyStamp(),
    records: null,
    previewStamp: canonicalJson(preview),
  });
  return preview;
}
export async function applyRecovery(
  preview: Preview,
  confirmation: string,
  database: NutriLensDB = db,
): Promise<{ cleanupPending: boolean }> {
  const plan = plans.get(preview);
  const expected =
    preview.kind === 'delete'
      ? 'DELETE MY DATA'
      : preview.kind === 'replace'
        ? 'REPLACE MY DATA'
        : 'MERGE BACKUP';
  if (
    !plan ||
    plan.database !== database ||
    confirmation !== expected ||
    canonicalJson(preview) !== plan.previewStamp
  )
    throw new Error('Review a fresh preview and type the exact confirmation.');
  if (legacyStamp() !== plan.legacy)
    throw new Error('Local settings changed. Create a fresh preview.');
  const generation = crypto.randomUUID();
  await database.transaction('rw', allTables(database), async () => {
    if (legacyStamp() !== plan.legacy)
      throw new Error('Local settings changed. Create a fresh preview.');
    if (canonicalJson(await readRaw(database)) !== plan.stamp)
      throw new Error(
        'Local data changed after this preview. Nothing was imported or deleted. Create a fresh preview.',
      );
    for (const name of recordNames) {
      const table = userTable(database, name);
      if (name === 'customFoods') {
        if (preview.kind === 'delete' && !preview.keepCatalogs)
          await table.clear();
        else await table.filter(isPersonalFood).delete();
      } else await table.clear();
      if (plan.records && plan.records[name].length)
        await table.bulkPut(plan.records[name]);
    }
    if (preview.kind === 'delete' && !preview.keepCatalogs)
      await database.catalogs.clear();
    await database.maintenance.put({
      id: 'state',
      generation,
      operation: preview.kind,
      pendingLegacyCleanup: true,
    });
  });
  plans.delete(preview);
  try {
    await finishLegacyCleanup(database);
    return { cleanupPending: false };
  } catch {
    return { cleanupPending: true };
  }
}
