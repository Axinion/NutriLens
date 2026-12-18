import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Check,
  Database,
  Download,
  FileUp,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { db } from '@/data/database';
import { availablePacks, installPack, removePack } from '@/data/catalog';
import type { ImportProgress } from '@/data/catalog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

export function CatalogManager({ compact = false }: { compact?: boolean }) {
  const installed = useLiveQuery(() => db.catalogs.toArray(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState(''),
    [status, setStatus] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const [persistent, setPersistent] = useState<string | null>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  async function install(id: string, files?: Map<string, File>) {
    setBusy(id);
    setError('');
    setStatus('');
    setProgress(null);
    const started = performance.now();
    try {
      await installPack(id, setProgress, files);
      setStatus(
        `Catalog installed on this device in ${((performance.now() - started) / 1000).toFixed(2)} seconds.`,
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Catalog installation failed. Your previous data is unchanged.',
      );
    } finally {
      setBusy(null);
    }
  }
  async function importFiles(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list);
    if (
      files.length > 50 ||
      files.reduce((sum, file) => sum + file.size, 0) > 20 * 1024 * 1024 ||
      new Set(files.map((file) => file.name)).size !== files.length
    ) {
      setError(
        'Choose one manifest and its matching chunks, up to 20 MB total, without duplicate names.',
      );
      return;
    }
    const manifests = availablePacks.filter((pack) =>
      files.some((file) => file.name === pack.path),
    );
    if (manifests.length !== 1) {
      setError(
        'Choose exactly one bundled USDA manifest and all of its .json.gz chunks. Arbitrary custom packs are not supported.',
      );
      return;
    }
    await install(
      manifests[0]!.id,
      new Map(files.map((file) => [file.name, file])),
    );
  }
  if (!installed)
    return (
      <section className="card catalog-manager" aria-label="Catalog packs">
        <p role="status">Reading installed catalogs…</p>
      </section>
    );
  return (
    <section
      className={`card catalog-manager${compact ? ' compact-catalog' : ''}`}
      aria-label="Catalog packs"
    >
      <div className="card-heading">
        <div>
          <span className="eyebrow">REAL SOURCES. NO LIVE LOOKUPS.</span>
          <h2>Food data, on your device</h2>
          <p>
            Install once from the local files. Search without internet
            afterward.
          </p>
        </div>
        <span className="feature-icon">
          <Database size={23} aria-hidden="true" />
        </span>
      </div>
      <div className="catalog-packs">
        {availablePacks.map((pack) => {
          const current = installed.find((catalog) => catalog.id === pack.id);
          return (
            <div className="catalog-pack" key={pack.id}>
              <span className={`pack-symbol${current ? ' installed' : ''}`}>
                {current ? (
                  <Check size={20} aria-hidden="true" />
                ) : (
                  <Database size={20} aria-hidden="true" />
                )}
              </span>
              <div className="pack-description">
                <h3>{pack.title}</h3>
                <p>
                  {pack.count.toLocaleString()} foods ·{' '}
                  {(pack.compressedBytes / 1_000_000).toFixed(2)} MB compressed
                  · CC0
                </p>
                <span className="field-hint">
                  {current
                    ? `${current.count.toLocaleString()} installed · version ${current.version.slice(0, 8)}`
                    : pack.id === 'usda-starter'
                      ? 'Foundation + SR Legacy · start here'
                      : 'Optional prepared foods and survey portions'}
                </span>
              </div>
              <div className="pack-actions">
                {current ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${pack.title}`}
                    disabled={busy !== null}
                    onClick={() => setRemoving(pack.id)}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void install(pack.id)}
                  >
                    <Download size={16} aria-hidden="true" />
                    {busy === pack.id ? 'Installing…' : 'Install pack'}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {progress && busy && (
        <div className="import-progress" role="status">
          <p>
            {progress.stage === 'saving'
              ? 'Saving atomically to your local database…'
              : 'Validating and reading local catalog files…'}{' '}
            {progress.processed.toLocaleString()} /{' '}
            {progress.total.toLocaleString()} foods
          </p>
          <progress
            aria-label="Catalog import progress"
            value={progress.processed}
            max={progress.total || 1}
          />
        </div>
      )}
      {error && (
        <p className="error-notice" role="alert">
          {error}
        </p>
      )}
      {status && (
        <p className="catalog-status" role="status">
          {status}
        </p>
      )}
      <div className="catalog-footer">
        <input
          ref={filesRef}
          type="file"
          multiple
          accept=".json,.gz"
          className="sr-only"
          aria-label="Select local USDA manifest and chunks"
          onChange={(event) => {
            void importFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <Button
          variant="ghost"
          disabled={busy !== null}
          onClick={() => filesRef.current?.click()}
        >
          <FileUp size={16} aria-hidden="true" />
          Import matching local files
        </Button>
        <p className="field-hint">
          Use a bundled manifest plus all matching chunks from public/catalog.
          Checksums and schema are verified before any database change.
        </p>
      </div>
      {!compact && (
        <div className="storage-details">
          <ShieldCheck size={18} aria-hidden="true" />
          <div>
            <h3>Keep your local data in mind</h3>
            <p>
              Browser clearing, private mode, and eviction can remove saved
              foods and preferences. Keep original labels; save a JSON backup in
              Settings → Backup & recovery.
            </p>
            {typeof navigator.storage?.persist === 'function' && (
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    const granted = await navigator.storage.persist();
                    setPersistent(
                      granted
                        ? 'Persistent storage granted. Clearing browser data can still erase it.'
                        : 'The browser did not grant persistent storage. Your data is still local, but may be evicted.',
                    );
                  } catch {
                    setPersistent(
                      'This browser could not request persistent storage.',
                    );
                  }
                }}
              >
                Request persistent storage
              </Button>
            )}
            {persistent && <p role="status">{persistent}</p>}
          </div>
        </div>
      )}
      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Remove this catalog pack?</DialogTitle>
          <DialogDescription>
            The source foods in this pack will be removed from search. Your
            custom foods, preferences, and any historical nutrient snapshots are
            preserved. You can reinstall the local pack.
          </DialogDescription>
          <div className="dialog-actions">
            <DialogClose asChild>
              <Button variant="outline">Keep pack</Button>
            </DialogClose>
            <Button
              disabled={busy !== null}
              onClick={async () => {
                if (!removing) return;
                setBusy(removing);
                try {
                  await removePack(removing);
                  setStatus(
                    'Catalog removed. Custom foods and snapshots are preserved.',
                  );
                  setRemoving(null);
                } catch {
                  setError(
                    'The pack could not be removed. The transaction was rolled back.',
                  );
                } finally {
                  setBusy(null);
                }
              }}
            >
              Remove pack
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
