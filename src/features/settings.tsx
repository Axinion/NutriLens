import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import { usePreferences } from '@/app/preferences-context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { PreferencesForm } from './preferences-form';
import { GoalSettings } from './goal-settings';
import { CatalogManager } from './catalog-manager';

export function SettingsPage() {
  const { preferences, issue, canWrite, reset, retry } = usePreferences();
  const [resetOpen, setResetOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR SPACE, YOUR CHOICES</span>
          <h1>Settings</h1>
          <p>A little personalization. Your settings stay here.</p>
        </div>
      </div>
      <div className="settings-layout">
        <div className="stack">
          <div className="card">
            <PreferencesForm key={revision} />
          </div>
          <GoalSettings />
        </div>
        <aside className="stack">
          <section className="card info-card">
            <span className="feature-icon">
              <ShieldCheck aria-hidden="true" size={22} />
            </span>
            <h2>Private by design</h2>
            <p>
              Your preferences stay in this browser on this computer. No
              account, cloud sync, or analytics.
            </p>
            <p className="field-hint">
              Browser clearing, eviction, or private mode can erase settings.
              Keep the same browser profile and localhost origin.
            </p>
          </section>
          <section className="card info-card">
            <h2>Backup & recovery</h2>
            <p>
              Export a private copy, preview a restore, or recover local
              records.
            </p>
            <Button asChild variant="outline">
              <Link to="/recovery">Open backup & recovery</Link>
            </Button>
          </section>
          <CatalogManager />
          <section className="card info-card">
            <h2>Optional Grok explanations</h2>
            <p>
              Local deterministic coaching is the default. You can review a
              limited, optional internet request from Coach. Grok may incur API
              charges; your key stays in a private server file.
            </p>
            <Button asChild variant="outline">
              <Link to="/coach">Review coach options</Link>
            </Button>
          </section>
          <section className="card info-card">
            <h2>Preference storage</h2>
            <p>
              {issue
                ? 'Settings need your attention.'
                : 'Preferences are stored locally.'}
            </p>
            {issue && canWrite && (
              <Button
                variant="outline"
                onClick={async () =>
                  setStatus(
                    (await retry())
                      ? 'Settings saved successfully.'
                      : 'Saving is still unavailable. Changes remain in this tab.',
                  )
                }
              >
                Retry saving
              </Button>
            )}
            <Dialog open={resetOpen} onOpenChange={setResetOpen}>
              <DialogTrigger asChild>
                <Button variant="ghost">
                  <RotateCcw size={16} aria-hidden="true" />
                  Reset preferences
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>Reset your preferences?</DialogTitle>
                <DialogDescription>
                  This removes only NutriLens appearance, units, food notes,
                  current target display settings, and setup preferences. Your
                  diary, custom foods, installed catalogs and historical target
                  revisions are preserved.
                </DialogDescription>
                <div className="dialog-actions">
                  <DialogClose asChild>
                    <Button variant="outline">Keep preferences</Button>
                  </DialogClose>
                  <Button
                    onClick={async () => {
                      if (await reset()) {
                        setRevision((v) => v + 1);
                        setResetOpen(false);
                        setStatus('Preferences reset.');
                      }
                    }}
                  >
                    Reset preferences
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <p role="status" className="save-status">
              {status}
            </p>
            <p className="field-hint">
              Theme: {preferences.theme}. Units: {preferences.units}.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
