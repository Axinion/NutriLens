import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { db } from '@/data/database';
import {
  initializePreferences,
  resetPreferences,
  writePreferences,
} from '@/data/preferences-repository';
import {
  defaultPreferences,
  preferencesSchema,
  readPreferences,
} from '@/lib/preferences';
import type { Preferences, StorageState } from '@/lib/preferences';

type PreferencesContextValue = StorageState & {
  update: (next: Preferences) => Promise<boolean>;
  reset: () => Promise<boolean>;
  retry: () => Promise<boolean>;
};
const Context = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(readPreferences);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void initializePreferences().then((result) => {
      if (active) {
        setState(result);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark =
        state.preferences.theme === 'dark' ||
        (state.preferences.theme === 'system' && query.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [state.preferences.theme]);
  useEffect(() => {
    if (loading) return;
    const subscription = liveQuery(() => db.preferences.get('user')).subscribe({
      next(record) {
        if (record) {
          const valid = preferencesSchema.safeParse(record.value);
          if (valid.success)
            setState({ preferences: valid.data, issue: null, canWrite: true });
        }
      },
      error() {
        /* Initializer and explicit saves report storage failures visibly. */
      },
    });
    return () => subscription.unsubscribe();
  }, [loading]);

  async function update(next: Preferences) {
    let saved = false;
    if (state.canWrite) {
      try {
        await writePreferences(next);
        saved = true;
      } catch {
        /* Session fallback below. */
      }
    }
    setState({
      preferences: next,
      canWrite: state.canWrite,
      issue: saved
        ? null
        : (state.issue ??
          'Your browser could not save settings. Changes are available in this tab only. You can retry saving in Settings.'),
    });
    return saved;
  }
  async function reset() {
    try {
      await resetPreferences();
      setState({
        preferences: structuredClone(defaultPreferences),
        issue: null,
        canWrite: true,
      });
      return true;
    } catch {
      setState((old) => ({
        ...old,
        issue:
          'Your browser could not reset preferences. The database was not cleared.',
      }));
      return false;
    }
  }
  async function retry() {
    return state.canWrite ? update(state.preferences) : false;
  }
  if (loading)
    return (
      <div className="route-loading" role="status">
        Opening your local database…
      </div>
    );
  return (
    <Context.Provider value={{ ...state, update, reset, retry }}>
      {children}
    </Context.Provider>
  );
}

export function usePreferences() {
  const value = useContext(Context);
  if (!value) throw new Error('PreferencesProvider is required.');
  return value;
}
