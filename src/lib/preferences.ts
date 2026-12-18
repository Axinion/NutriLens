import { z } from 'zod';

export const PREFERENCES_KEY = 'nutrilens.preferences.v1';
const optionalTarget = z.number().finite().positive().max(100_000).nullable();
export const preferencesSchema = z.object({
  schemaVersion: z.literal(1),
  onboarded: z.boolean(),
  theme: z.enum(['light', 'dark', 'system']),
  units: z.enum(['metric', 'imperial']),
  weekStart: z.enum(['monday', 'sunday']).default('monday'),
  showCalories: z.boolean(),
  diet: z.enum(['no-preference', 'vegetarian', 'vegan']),
  exclusions: z.string().max(500),
  targetsEnabled: z.boolean(),
  targets: z.object({
    protein: optionalTarget,
    carbs: optionalTarget,
    fat: optionalTarget,
    fiber: optionalTarget,
    energy: optionalTarget,
  }),
});

export type Preferences = z.infer<typeof preferencesSchema>;
export type Theme = Preferences['theme'];
export const defaultPreferences: Preferences = {
  schemaVersion: 1,
  onboarded: false,
  theme: 'system',
  units: 'metric',
  weekStart: 'monday',
  showCalories: false,
  diet: 'no-preference',
  exclusions: '',
  targetsEnabled: false,
  targets: { protein: null, carbs: null, fat: null, fiber: null, energy: null },
};

export type StorageState = {
  preferences: Preferences;
  issue: string | null;
  canWrite: boolean;
};

export function readPreferences(): StorageState {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw)
      return {
        preferences: structuredClone(defaultPreferences),
        issue: null,
        canWrite: true,
      };
    if (raw.length > 16_384) throw new Error('oversized');
    const result = preferencesSchema.safeParse(JSON.parse(raw));
    if (!result.success) throw new Error('unsupported');
    return { preferences: result.data, issue: null, canWrite: true };
  } catch {
    return {
      preferences: structuredClone(defaultPreferences),
      issue:
        'Saved settings could not be read. Your stored copy has been preserved. Changes will stay in this tab until you reset preferences in Settings.',
      canWrite: false,
    };
  }
}

export function savePreferences(preferences: Preferences): boolean {
  try {
    localStorage.setItem(
      PREFERENCES_KEY,
      JSON.stringify(preferencesSchema.parse(preferences)),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearPreferences(): boolean {
  try {
    localStorage.removeItem(PREFERENCES_KEY);
    return true;
  } catch {
    return false;
  }
}
