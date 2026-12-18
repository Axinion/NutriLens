# Local backup and recovery

Open **Settings → Backup & recovery**, or `http://localhost:5173/recovery`. Keep the same browser profile and exact localhost origin. The server must run even when internet is disconnected. No account, telemetry, upload, cloud copy or paid service is involved.

## Save and check your copy

Choose **Download JSON backup**. Check that the file exists in your Downloads folder and keep a private copy outside browser storage. Files are unencrypted and contain sensitive diary entries, food/ingredient notes, goals and preferences. NutriLens requests a download; the browser controls where and whether it is saved. Export again after important changes. Browser eviction, clearing, private-mode closure or a lost computer can erase records. Persistent-storage permission does not protect against explicit clearing.

JSON includes all personal IndexedDB entities: preferences, custom foods and original labels, favorites/recent/usual portions, legacy snapshots, diary snapshots (including embedded deleted-source recipes), day statuses, complete goal history, recipe headers and all stored revisions, meal templates, coach filters, evidence reviews (including inactive reviews), and feedback. It preserves IDs, revisions, source versions, original timezone, timestamps, amounts, known subtotals, coverage, measured zero and unknown/null values. Session view state and Undo are not backed up.

Installed USDA packs have validated manifest references in the file, rather than duplicated food rows. Restore does not claim those packs are installed and does not fetch or execute anything from a file. Reinstall missing packs explicitly in Settings from the bundled local assets. Historical embedded snapshots remain readable without the catalog. Downloaded files and unrelated browser data are never removed by recovery.

## Preview and restore

Select a JSON backup of at most **25 MiB** and choose Merge or Replace. Preview validates before any write: strict supported schemas, full saved nutrition/recipe arithmetic, recipe relationships, duplicate IDs and historical sequences, completion consistency, bounded nesting/complexity, and a SHA-256 checksum. Invalid, unknown/future versions or damaged files are rejected. A checksum detects accidental changes; it is not a signature or proof that an imported nutrition label is correct. Import only files you trust.

- **Merge** keeps existing local conflicts, skips identical records and adds new IDs. Distinct entry IDs represent distinct logs even when names and amounts match. Existing local goal history is kept as a whole: incoming profiles are not spliced in or renumbered. Recipe libraries merge as whole header/revision groups. Added entries on already logged days reopen completion; an incompletely imported day is not silently marked complete. Counts show duplicates, conflicts/protected-history records and reopened completed days.
- **Replace** removes personal records absent from the file and restores its validated records exactly. Installed USDA packs remain. Download a current backup first if you may need to return to it. A successful restore is not a session Undo action; restore the previous file explicitly to return to previous records.

Review the before/file/after table, tick the acknowledgment, and type `MERGE BACKUP` or `REPLACE MY DATA`. Cancel makes no changes. A concurrent local change invalidates the preview; create a fresh one. The repository retains an internal immutable plan rather than accepting edited preview contents. All clear/insert operations and the recovery generation commit in **one IndexedDB transaction**. A quota, constraint or write failure aborts everything. Free disk/browser space, retain the original file and preview again; do not clear browser data as a first response.

After success, reload. Other open tabs stop editing and close old forms and Undo. Every normal application write checks the generation in its own transaction, so queued stale drafts cannot resurrect removed data. A durable cleanup marker blocks writes and legacy-preference migration if browser local/session storage cleanup fails after the database commit. The screen accurately says the operation committed; allow local storage, choose Retry cleanup, then reload. Startup retries this cleanup before preferences can migrate.

## CSV for analysis

CSV optionally filters inclusive local dates (1900–2100); blank bounds export all entries. Each actual diary entry has source identity/version, original timezone, measured grams, portion details, recipe revision, timestamps and 16 nutrient complete amounts, known subtotals and coverage. Unknown amounts are blank, known zero is `0`. Coverage is a fraction (0–1), not a diagnosis. CSV is not accepted for restore.

Every field is double-quoted, embedded quotes are doubled and rows use CRLF. Formula-like text prefixes (including whitespace/control and full-width forms) receive a literal apostrophe. This changes such CSV text; JSON preserves exact text. Spreadsheet programs differ and may remove escaping when saving/reopening: keep the original export and import text columns as text. There is no universal spreadsheet sanitization guarantee. Reviewed [OWASP CSV injection guidance](https://owasp.org/www-community/attacks/CSV_Injection); no source code copied.

## Damaged records or a fresh start

If the validated backup cannot be created, choose **Download emergency copy**. This is a separate `nutrilens-recovery` format containing unvalidated personal rows and any legacy preference copy. It is **not importable**. Preserve the original; inspect/repair a separate copy using the documented schemas and checksum, or restore an earlier validated backup with Replace. Merge requires valid local records. The page error boundary links directly to Recovery so damaged goals/recipes need not prevent access. If IndexedDB itself cannot open or storage access is denied, allow local storage and retry; export cannot read inaccessible browser storage. Non-JSON/cyclic or excessive emergency data is rejected visibly rather than silently omitted.

**Review deletion** shows every personal store. Keep installed USDA packs is checked by default; uncheck to remove their cached rows/manifests too. Deletion requires acknowledgment and the exact phrase `DELETE MY DATA`. It removes all NutriLens personal stores, the legacy preference key and the selected-date session key atomically where IndexedDB permits, with the durable cleanup behavior above for other storage. A technical generation marker remains to protect open tabs. No hidden personal checkpoint is retained. Normal setup may resume only after reload. Export files already downloaded remain on disk.

## File contract

Backup format `nutrilens-backup`, `formatVersion: 1`, `dataSchemaVersion: 6`, `appVersion: 0.9.0` (also accepts 0.7.0 and 0.8.0 files), UTC `exportedAt`, `catalogReferences`, `records`, and lowercase hex `sha256`. The checksum covers the canonical JSON of all root fields except `sha256`: object keys in ordinal sorted order, arrays in existing order, standard JSON number/string encodings, no extra whitespace. Export sorts entity arrays by primary key. At most 50,000 top-level personal records, nesting depth 40 and 500,000 visited JSON values; 25 MiB is measured in UTF-8 bytes. These limits also bound normal/emergency export; very large histories may require ranged CSV for analysis and a manually repaired smaller backup. No compressed archives, external URLs to load, scripts, credentials or arbitrary store names are processed.

Database v5→v6 adds only the technical `maintenance` store; existing records are unchanged. SHA calculation and file reads happen outside write transactions. See the [Dexie transaction guidance](<https://dexie.org/docs/Dexie/Dexie.transaction()>) on non-IndexedDB async work and automatic commit. No third-party recovery implementation was copied; existing pinned libraries are reused. Schema/test implementations are `src/data/backup-models.ts`, `recovery-repository.ts`, `diary-csv.ts`, `maintenance.ts` and `recovery.test.ts`.

Phase 8 does not add online consent, provider keys, payloads or responses to backups. Private server configuration and the technical usage ledger are separate files, never cleared by browser-data deletion or restored by JSON import.
