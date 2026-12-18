import { useEffect, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { db, type MaintenanceState } from '@/data/database';
import { finishLegacyCleanup, prepareSession } from '@/data/maintenance';
import { Button } from '@/components/ui/button';

export function RecoveryBarrier({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<MaintenanceState | undefined>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const subscription = liveQuery(() => db.maintenance.get('state')).subscribe(
      {
        next(value) {
          if (active) setState(value);
        },
        error() {
          /* Preparation reports open failures. */
        },
      },
    );
    void prepareSession()
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => {
        if (active)
          setError(
            'Local storage could not open or finish recovery cleanup. Allow storage for http://localhost:5173 and retry.',
          );
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  const changed = ready && state && state.generation !== db.sessionGeneration;
  if (changed || state?.pendingLegacyCleanup || error)
    return (
      <main className="fatal-error">
        <span className="eyebrow">LOCAL RECOVERY</span>
        <h1>{state ? 'Local data updated' : 'Storage needs attention'}</h1>
        <p>
          {state
            ? `The ${state.operation} operation committed. Older forms and Undo are closed. Reload to use the current data.`
            : error}
        </p>
        {state?.pendingLegacyCleanup && (
          <>
            <p>
              Legacy settings cleanup is pending. Saving stays paused so old
              preferences cannot return.
            </p>
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await finishLegacyCleanup();
                  window.location.reload();
                } catch {
                  setError(
                    'Cleanup is still blocked. Allow local browser storage and retry.',
                  );
                }
              }}
            >
              Retry cleanup
            </Button>
          </>
        )}
        <p role="status">{state && error}</p>
        <Button onClick={() => window.location.reload()}>
          Reload current data
        </Button>
      </main>
    );
  if (!ready)
    return (
      <div className="route-loading" role="status">
        Opening local recovery safeguards…
      </div>
    );
  return children;
}
