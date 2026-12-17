import { createContext, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { isLocalDate, localDate } from '@/domain/dates';
import { diaryRepository } from '@/data/diary-repository';
import type { DiaryChange } from '@/data/diary-repository';
import { Button } from '@/components/ui/button';

type DiaryContextValue = {
  date: string;
  setDate: (date: string) => void;
  busy: boolean;
  run: (action: () => Promise<DiaryChange>) => Promise<boolean>;
  report: (message: string, error?: boolean) => void;
};
const Context = createContext<DiaryContextValue | null>(null);
export function DiaryProvider({ children }: { children: ReactNode }) {
  const [date, setSelected] = useState(() => {
    try {
      const saved = sessionStorage.getItem('nutrilens.selected-date');
      return saved && isLocalDate(saved) ? saved : localDate();
    } catch {
      return localDate();
    }
  });
  const [change, setChange] = useState<DiaryChange | null>(null),
    [notice, setNotice] = useState(''),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const report = (message: string, failure = false) => {
    setNotice(message);
    setError(failure);
  };
  const setDate = (next: string) => {
    if (!isLocalDate(next)) return;
    setSelected(next);
    try {
      sessionStorage.setItem('nutrilens.selected-date', next);
    } catch {
      /* UI date can remain session-only. */
    }
  };
  async function run(action: () => Promise<DiaryChange>) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      const result = await action();
      setChange(result);
      report(
        `${result.label}. Saved locally. Changed days are partial until you mark them complete.`,
      );
      return true;
    } catch (failure) {
      report(
        failure instanceof Error
          ? failure.message
          : 'The diary change could not be saved. Previous records are preserved.',
        true,
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Context.Provider value={{ date, setDate, busy, run, report }}>
      {children}
      {notice && (
        <div
          className={`diary-toast${error ? ' diary-toast-error' : ''}`}
          role={error ? 'alert' : 'status'}
        >
          <p>{notice}</p>
          {change && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={async () => {
                const pending = change;
                if (await run(() => diaryRepository.undo(pending))) {
                  setChange(null);
                  report(
                    'Change undone. Affected days remain open for review.',
                  );
                }
              }}
            >
              Undo last diary change
            </Button>
          )}
          <Button
            variant="ghost"
            aria-label="Dismiss diary notice"
            onClick={() => setNotice('')}
          >
            Dismiss
          </Button>
        </div>
      )}
    </Context.Provider>
  );
}
export function useDiary() {
  const value = useContext(Context);
  if (!value) throw new Error('DiaryProvider is required.');
  return value;
}
