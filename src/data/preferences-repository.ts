import { initializeGoalHistory, syncPreferenceGoals } from './goals-repository';
import {
  defaultPreferences,
  PREFERENCES_KEY,
  preferencesSchema,
  readPreferences,
} from '@/lib/preferences';
import type { StorageState, Preferences } from '@/lib/preferences';
import { db } from './database';
import type { NutriLensDB } from './database';

export async function initializePreferences(
  database: NutriLensDB = db,
): Promise<StorageState> {
  try {
    const existing = await database.preferences.get('user');
    if (existing) {
      const parsed = preferencesSchema.safeParse(existing.value);
      if (!parsed.success)
        return {
          preferences: structuredClone(defaultPreferences),
          canWrite: false,
          issue:
            'Saved database settings are from an unsupported version. They have been preserved. Reset preferences in Settings to use this version.',
        };
      await initializeGoalHistory(parsed.data, database);
      return { preferences: parsed.data, canWrite: true, issue: null };
    }
    const legacy = readPreferences();
    if (!legacy.canWrite) return legacy;
    let raw: string | null;
    try {
      raw = localStorage.getItem(PREFERENCES_KEY);
    } catch {
      return legacy;
    }
    if (raw !== null) {
      await database.write(database.preferences, async () => {
        if (!(await database.preferences.get('user')))
          await database.preferences.add({
            id: 'user',
            value: legacy.preferences,
            updatedAt: new Date().toISOString(),
          });
        const migrated = await database.preferences.get('user');
        if (
          !migrated ||
          JSON.stringify(migrated.value) !== JSON.stringify(legacy.preferences)
        )
          throw new Error('Migration read-back failed');
      });
      try {
        if (localStorage.getItem(PREFERENCES_KEY) === raw)
          localStorage.removeItem(PREFERENCES_KEY);
      } catch {
        /* Keep the legacy copy if its removal is blocked. */
      }
    }
    await initializeGoalHistory(legacy.preferences, database);
    return legacy;
  } catch {
    const legacy = readPreferences();
    return {
      ...legacy,
      issue:
        'The local database could not open. Your stored data has been preserved. Changes stay in this tab until saving succeeds.',
      canWrite: legacy.canWrite,
    };
  }
}

export async function writePreferences(
  value: Preferences,
  database: NutriLensDB = db,
  syncTargets = true,
) {
  const valid = preferencesSchema.parse(value);
  await database.write(
    database.preferences,
    database.goalProfiles,
    async () => {
      const previous = await database.preferences.get('user');
      if (syncTargets)
        await syncPreferenceGoals(valid, previous?.value, database);
      await database.preferences.put({
        id: 'user',
        value: valid,
        updatedAt: new Date().toISOString(),
      });
    },
  );
}

export async function resetPreferences(database: NutriLensDB = db) {
  // Reject stale sessions before touching the nontransactional legacy copy.
  await database.write(database.preferences, () => undefined);
  let original: string | null;
  try {
    original = localStorage.getItem(PREFERENCES_KEY);
    localStorage.removeItem(PREFERENCES_KEY);
  } catch {
    throw new Error(
      'Your browser could not remove the legacy preference copy.',
    );
  }
  try {
    await writePreferences(
      structuredClone(defaultPreferences),
      database,
      false,
    );
  } catch (error) {
    const maintenance = await database.maintenance
      .get('state')
      .catch(() => undefined);
    const sameGeneration =
      (maintenance?.generation ?? 'initial') === database.sessionGeneration;
    if (
      original !== null &&
      sameGeneration &&
      !maintenance?.pendingLegacyCleanup
    ) {
      try {
        localStorage.setItem(PREFERENCES_KEY, original);
      } catch {
        /* Browser storage is unavailable. */
      }
    }
    throw error;
  }
}
