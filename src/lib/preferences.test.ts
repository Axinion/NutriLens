import { describe, expect, it, vi } from 'vitest';
import {
  clearPreferences,
  defaultPreferences,
  PREFERENCES_KEY,
  preferencesSchema,
  readPreferences,
  savePreferences,
} from './preferences';

describe('validated, optional local preferences', () => {
  it('starts without prescribed targets or calories', () => {
    const { preferences, canWrite } = readPreferences();
    expect(preferences.targetsEnabled).toBe(false);
    expect(preferences.showCalories).toBe(false);
    expect(Object.values(preferences.targets)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(canWrite).toBe(true);
  });
  it('roundtrips real user settings', () => {
    const settings = {
      ...defaultPreferences,
      onboarded: true,
      theme: 'dark' as const,
      targetsEnabled: true,
      targets: { ...defaultPreferences.targets, protein: 70 },
    };
    expect(savePreferences(settings)).toBe(true);
    expect(readPreferences().preferences).toEqual(settings);
  });
  it.each([
    '{broken',
    JSON.stringify({ schemaVersion: 99 }),
    'x'.repeat(17_000),
  ])('preserves unreadable or unsupported storage', (value) => {
    localStorage.setItem(PREFERENCES_KEY, value);
    expect(readPreferences()).toMatchObject({
      canWrite: false,
      issue: expect.any(String),
    });
    expect(localStorage.getItem(PREFERENCES_KEY)).toBe(value);
  });
  it.each([0, -1, Infinity, NaN, 100_001])(
    'rejects invalid target %s',
    (value) => {
      expect(
        preferencesSchema.safeParse({
          ...defaultPreferences,
          targets: { ...defaultPreferences.targets, protein: value },
        }).success,
      ).toBe(false);
    },
  );
  it('reports browser quota failure instead of claiming a save', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    expect(savePreferences(defaultPreferences)).toBe(false);
  });
  it('handles denied reads and clear failures', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Denied');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Denied');
    });
    expect(readPreferences().canWrite).toBe(false);
    expect(clearPreferences()).toBe(false);
  });
  it('clears only its own preferences key', () => {
    savePreferences(defaultPreferences);
    localStorage.setItem('unrelated', 'preserve');
    expect(clearPreferences()).toBe(true);
    expect(localStorage.getItem(PREFERENCES_KEY)).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('preserve');
  });
});
