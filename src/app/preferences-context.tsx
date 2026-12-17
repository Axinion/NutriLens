import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  clearPreferences,
  defaultPreferences,
  readPreferences,
  savePreferences,
} from '@/lib/preferences';
import type { Preferences, StorageState } from '@/lib/preferences';

type PreferencesContextValue = StorageState & {
  update: (next: Preferences) => boolean;
  reset: () => boolean;
  retry: () => boolean;
};
const Context = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(readPreferences);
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
    const receive = (event: StorageEvent) => {
      if (event.key === 'nutrilens.preferences.v1' || event.key === null)
        setState(readPreferences());
    };
    window.addEventListener('storage', receive);
    return () => window.removeEventListener('storage', receive);
  }, []);

  function update(next: Preferences) {
    const saved = state.canWrite && savePreferences(next);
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
  function reset() {
    if (!clearPreferences()) {
      setState((old) => ({
        ...old,
        issue: 'Your browser could not reset preferences. Nothing was removed.',
      }));
      return false;
    }
    setState({
      preferences: structuredClone(defaultPreferences),
      issue: null,
      canWrite: true,
    });
    return true;
  }
  function retry() {
    if (!state.canWrite) return false;
    return update(state.preferences);
  }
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
