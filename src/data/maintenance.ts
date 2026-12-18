import { db, type NutriLensDB } from './database';
import { PREFERENCES_KEY } from '@/lib/preferences';

export async function finishLegacyCleanup(database: NutriLensDB = db) {
  const state = await database.maintenance.get('state');
  if (!state?.pendingLegacyCleanup) return;
  // This step is outside IndexedDB: a durable marker prevents old preference
  // migration if browser storage fails AFTER the database operation committed.
  localStorage.removeItem(PREFERENCES_KEY);
  sessionStorage.removeItem('nutrilens.selected-date');
  await database.transaction('rw', database.maintenance, async () => {
    const current = await database.maintenance.get('state');
    if (current?.generation === state.generation)
      await database.maintenance.put({
        ...current,
        pendingLegacyCleanup: false,
      });
  });
}
export async function prepareSession(database: NutriLensDB = db) {
  await finishLegacyCleanup(database);
  const generation =
    (await database.maintenance.get('state'))?.generation ?? 'initial';
  try {
    if (
      generation !== 'initial' &&
      sessionStorage.getItem('nutrilens.data-generation') !== generation
    )
      sessionStorage.removeItem('nutrilens.selected-date');
    sessionStorage.setItem('nutrilens.data-generation', generation);
  } catch {
    /* Session-only date state is optional. */
  }
  database.sessionGeneration ??=
    (await database.maintenance.get('state'))?.generation ?? 'initial';
}
