import { db } from './database';
import type { NutriLensDB } from './database';
import { goalProfileSchema } from './diary-models';
import type { GoalMap, GoalProfile } from './diary-models';
import type { Preferences } from '@/lib/preferences';
import { localDate } from '@/domain/dates';
import { applicableGoals } from '@/domain/diary';

export const preferenceNutrients = {
  protein: '1003',
  carbs: '1005',
  fat: '1004',
  fiber: '1079',
  energy: '1008',
} as const;
export async function appendGoalProfile(
  input: Pick<GoalProfile, 'goals' | 'effectiveFrom' | 'referenceContext'>,
  database: NutriLensDB = db,
) {
  return database.transaction('rw', database.goalProfiles, async () => {
    const last = await database.goalProfiles.orderBy('sequence').last();
    const profile = goalProfileSchema.parse({
      ...input,
      id: crypto.randomUUID(),
      sequence: (last?.sequence ?? 0) + 1,
      createdAt: new Date().toISOString(),
    });
    await database.goalProfiles.add(profile);
    return profile;
  });
}
export async function syncPreferenceGoals(
  preferences: Preferences,
  previous: Preferences | undefined,
  database: NutriLensDB,
) {
  const profiles = await database.goalProfiles.toArray();
  if (
    previous &&
    JSON.stringify(previous.targets) === JSON.stringify(preferences.targets) &&
    profiles.length
  )
    return;
  if (
    !profiles.length &&
    Object.values(preferences.targets).every((value) => value === null)
  )
    return;
  if (!previous && profiles.length) return;
  const effectiveFrom = localDate(),
    current = applicableGoals(profiles, effectiveFrom);
  const goals: GoalMap = { ...current?.goals };
  for (const [key, id] of Object.entries(preferenceNutrients) as [
    keyof Preferences['targets'],
    (typeof preferenceNutrients)[keyof typeof preferenceNutrients],
  ][]) {
    if (previous && previous.targets[key] === preferences.targets[key])
      continue;
    const value = preferences.targets[key];
    if (value === null) delete goals[id];
    else
      goals[id] = {
        kind: 'minimum',
        min: value,
        max: null,
        upperLimit: null,
        source: previous ? 'manual' : 'legacy-preferences',
        referenceVersion: null,
        referenceUrl: null,
      };
  }
  await appendGoalProfile(
    {
      effectiveFrom,
      goals,
      referenceContext: current?.referenceContext ?? null,
    },
    database,
  );
}
export async function initializeGoalHistory(
  preferences: Preferences,
  database: NutriLensDB,
) {
  return database.transaction('rw', database.goalProfiles, () =>
    syncPreferenceGoals(preferences, undefined, database),
  );
}
