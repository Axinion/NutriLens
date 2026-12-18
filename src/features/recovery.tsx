import { useRef, useState } from 'react';
import { Download, FileUp, ShieldCheck, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { MAX_BACKUP_BYTES } from '@/data/backup-models';
import {
  applyRecovery,
  exportBackup,
  exportEmergencyCopy,
  previewDeletion,
  previewImport,
  type ImportMode,
  type Preview,
} from '@/data/recovery-repository';
import { exportDiaryCsv } from '@/data/diary-csv';

const labels: Record<string, string> = {
  preferences: 'Preferences',
  customFoods: 'Custom foods',
  foodUsage: 'Favorites & food usage',
  entrySnapshots: 'Legacy snapshots',
  diaryEntries: 'Diary entries',
  dayStatuses: 'Day statuses',
  goalProfiles: 'Historical goal profiles',
  recipes: 'Recipes',
  recipeRevisions: 'Recipe revisions',
  mealTemplates: 'Meal templates',
  coachSettings: 'Coach settings',
  foodReviews: 'Food evidence reviews',
  recommendationFeedback: 'Coach feedback',
};
export function downloadText(
  text: string,
  kind: 'backup' | 'csv' | 'recovery',
) {
  const url = URL.createObjectURL(
    new Blob([text], {
      type: kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `nutrilens-${kind}-${new Date().toISOString().replaceAll(':', '-')}.${kind === 'csv' ? 'csv' : 'json'}`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function RecoveryPage() {
  const importTrigger = useRef<HTMLButtonElement>(null);
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(''),
    [error, setError] = useState('');
  const [file, setFile] = useState<File | null>(null),
    [mode, setMode] = useState<ImportMode>('merge');
  const [preview, setPreview] = useState<Preview | null>(null),
    [phrase, setPhrase] = useState(''),
    [ack, setAck] = useState(false);
  const [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [keepCatalogs, setKeepCatalogs] = useState(true);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error && !failure.name.includes('Zod')
          ? failure.message
          : 'The file or stored records do not match the supported backup schema. No import or deletion was committed. Keep the original file; use an emergency copy if local records need repair.',
      );
    } finally {
      setBusy(false);
    }
  }
  const expected =
    preview?.kind === 'delete'
      ? 'DELETE MY DATA'
      : preview?.kind === 'replace'
        ? 'REPLACE MY DATA'
        : 'MERGE BACKUP';
  function openPreview(p: Preview) {
    returnFocus.current =
      p.kind === 'delete' ? deleteTrigger.current : importTrigger.current;
    setPreview(p);
    setPhrase('');
    setAck(false);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR DATA, WITH YOU</span>
          <h1>Backup & recovery</h1>
          <p>Keep a copy. Restore with a clear view of what changes.</p>
        </div>
        <Button asChild variant="outline">
          <Link to="/settings">Back to Settings</Link>
        </Button>
      </div>
      <section className="recovery-notice">
        <ShieldCheck size={24} aria-hidden="true" />
        <div>
          <h2>Private here. Sensitive in a file.</h2>
          <p>
            Exports contain your diary, food notes, preferences and goals. Files
            are unencrypted. Store them somewhere private; nothing is uploaded.
            Browser clearing or eviction can erase local data.
          </p>
          <p className="field-hint">
            Keep the same browser profile and <code>http://localhost:5173</code>
            . Keep the local server running when internet is disconnected. No
            account, telemetry or cloud sync.
          </p>
        </div>
      </section>
      <div className="recovery-grid">
        <section className="card stack">
          <span className="feature-icon">
            <Download aria-hidden="true" />
          </span>
          <h2>Save a full backup</h2>
          <p>
            A versioned JSON file preserves original amounts, unknown nutrients,
            diary snapshots, custom foods, recipe revisions, meal templates,
            goals and coach records.
          </p>
          <p className="field-hint">
            USDA packs are referenced, not copied. Reinstall missing packs from
            Settings using the bundled local files. Snapshots remain readable
            without them. Checksum detects damage; it does not certify imported
            nutrition.
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                downloadText(await exportBackup(), 'backup');
                setStatus(
                  'Backup download requested. Check your Downloads folder and keep the file before changing data.',
                );
              })
            }
          >
            Download JSON backup
          </Button>
        </section>
        <section className="card stack">
          <h2>Export diary CSV</h2>
          <p>
            One row per logged entry. Blank nutrient amounts mean unknown;
            measured zero stays zero. Recipe known subtotals and coverage have
            separate columns.
          </p>
          <div className="recovery-dates">
            <label>
              From date
              <input
                type="date"
                value={from}
                min="1900-01-01"
                max="2100-12-31"
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label>
              To date
              <input
                type="date"
                value={to}
                min="1900-01-01"
                max="2100-12-31"
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </div>
          <p className="field-hint">
            Leave dates blank for all entries. Formula-like text is prefixed
            with a literal apostrophe. Spreadsheet re-saving can remove that
            protection. CSV is for analysis; use JSON for restoration.
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                downloadText(
                  await exportDiaryCsv(from || undefined, to || undefined),
                  'csv',
                );
                setStatus(
                  'CSV download requested. Check your Downloads folder.',
                );
              })
            }
          >
            Download diary CSV
          </Button>
        </section>
        <section className="card stack">
          <span className="feature-icon">
            <FileUp aria-hidden="true" />
          </span>
          <h2>Restore a backup</h2>
          <p>
            Select a NutriLens JSON backup, up to 25 MiB. Previewing validates
            the entire file without changing your data.
          </p>
          <label>
            JSON backup file
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setError('');
              }}
            />
          </label>
          <label>
            Restore method
            <select
              value={mode}
              disabled={busy}
              onChange={(e) => {
                setMode(e.target.value as ImportMode);
                setPreview(null);
              }}
            >
              <option value="merge">Merge — keep local conflicts</option>
              <option value="replace">Replace personal data</option>
            </select>
          </label>
          <p className="field-hint">
            Merge skips identical IDs, keeps local conflicting records and
            existing goal history, and reopens completed days when new entries
            are added. Recipe libraries merge as whole revision groups.
            Different entry IDs count as separate logs. Replace restores the
            file exactly and removes personal records absent from it. Both keep
            installed USDA packs.
          </p>
          <Button
            ref={importTrigger}
            disabled={busy || !file}
            onClick={() =>
              void run(async () => {
                if (!file) return;
                if (file.size > MAX_BACKUP_BYTES)
                  throw new Error('File exceeds 25 MiB.');
                openPreview(await previewImport(await file.text(), mode));
              })
            }
          >
            Preview import
          </Button>
        </section>
        <section className="card stack">
          <h2>Recover or start fresh</h2>
          <p>
            If validation fails on damaged or unsupported local records,
            download an unvalidated emergency copy before replacing or deleting
            anything. This copy needs manual inspection and repair; it cannot be
            imported directly.
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                downloadText(await exportEmergencyCopy(), 'recovery');
                setStatus(
                  'Emergency copy download requested. Preserve this original; repair a separate copy.',
                );
              })
            }
          >
            Download emergency copy
          </Button>
          <hr />
          <div className="inline-icon">
            <Trash2 size={18} aria-hidden="true" />
            <h3>Delete local personal data</h3>
          </div>
          <p>
            Removes all NutriLens personal records, including preferences,
            snapshots, goals, recipes, reviews and feedback. Downloaded files
            are outside the app and remain on disk. There is no automatic undo.
          </p>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={keepCatalogs}
              onChange={(e) => setKeepCatalogs(e.target.checked)}
              disabled={busy}
            />
            Keep installed USDA packs
          </label>
          <Button
            ref={deleteTrigger}
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () =>
                openPreview(await previewDeletion(keepCatalogs)),
              )
            }
          >
            Review deletion
          </Button>
        </section>
      </div>
      <div className="recovery-feedback">
        <p role="status">{busy ? 'Working locally…' : status}</p>
        {error && (
          <p role="alert" className="storage-notice">
            {error}
          </p>
        )}
      </div>
      <Dialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPreview(null);
        }}
      >
        <DialogContent
          className="recovery-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus.current?.focus();
          }}
        >
          <DialogTitle>
            {preview?.kind === 'delete'
              ? 'Review local deletion'
              : 'Review backup import'}
          </DialogTitle>
          <DialogDescription>
            {preview?.kind === 'delete'
              ? 'All personal records shown below will be removed. Save a backup first. This cannot be undone.'
              : `${preview?.kind === 'merge' ? 'Merge with local conflicts kept' : 'Replace all personal records'}. Backup exported ${preview?.exportedAt}. No changes have been made yet.`}
          </DialogDescription>
          {preview && (
            <>
              <div className="table-scroll">
                <table>
                  <caption>Personal record counts</caption>
                  <thead>
                    <tr>
                      <th scope="col">Record type</th>
                      <th scope="col">Local</th>
                      {preview.kind !== 'delete' && <th scope="col">File</th>}
                      <th scope="col">After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(preview.current).map(([name, count]) => (
                      <tr key={name}>
                        <th scope="row">{labels[name]}</th>
                        <td>{count}</td>
                        {preview.kind !== 'delete' && (
                          <td>{preview.incoming[name]}</td>
                        )}
                        <td>{preview.result[name]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {preview.kind === 'merge' && (
                <p>
                  {preview.duplicates} identical records skipped.{' '}
                  {preview.conflicts} conflicting or protected-history records
                  kept local. {preview.reopenedDays} completed days reopened.
                </p>
              )}
              <p>
                {preview.keepCatalogs
                  ? 'Installed USDA packs stay in place.'
                  : 'Installed USDA packs will also be removed.'}{' '}
                A failed database transaction rolls back every change. A
                successful operation requires reload and closes older drafts and
                Undo.
              </p>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                  disabled={busy}
                />
                I reviewed these changes and saved any backup I need.
              </label>
              <label>
                Type {expected}
                <input
                  autoComplete="off"
                  value={phrase}
                  onChange={(e) => setPhrase(e.target.value)}
                  disabled={busy}
                />
              </label>
              {error && (
                <p role="alert" className="storage-notice">
                  {error}
                </p>
              )}
              <div className="dialog-actions">
                <DialogClose asChild>
                  <Button variant="outline" disabled={busy}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  disabled={busy || !ack || phrase !== expected}
                  onClick={() =>
                    void run(async () => {
                      const result = await applyRecovery(preview, phrase);
                      setStatus(
                        result.cleanupPending
                          ? 'Operation committed. Finish legacy cleanup before reloading.'
                          : 'Operation committed. Reload to use your current data.',
                      );
                      setPreview(null);
                    })
                  }
                >
                  {preview.kind === 'delete'
                    ? 'Confirm deletion'
                    : 'Confirm import'}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
