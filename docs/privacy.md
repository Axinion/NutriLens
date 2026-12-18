# Privacy and local storage

NutriLens runs on this computer at `http://localhost:5173`. Core NutriLens has no accounts, telemetry, cloud sync, required paid API, external fonts or remote images. Phase 8 adds only explicitly approved optional Grok requests; no background AI calls. Preferences and custom/source foods now persist in IndexedDB; the old localStorage format is retained only for migration. Diary entries, recipes, templates, day status and target revisions persist locally. Dietary notes and exclusions are optional and may be sensitive. They are not allergy checks or medical advice.

Use the same origin and browser profile. Browser clearing, storage eviction, private browsing, or a different profile can erase or separate saved settings. A storage error is shown visibly; the current tab can continue with session-only settings. Changing theme or saving preferences does not send data anywhere.

The localhost server must remain running even when internet is disconnected. No service worker or installable PWA exists. Package installation and repository research require network access during setup only. The bundled verified catalog is installed explicitly from localhost assets; rebuilding it from USDA requires a separate explicit download.

Phase 7 provides complete personal JSON backups, diary CSV, validated preview/restore, emergency copies and explicit deletion in Settings → Backup & recovery. Exports are sensitive and unencrypted; no data is uploaded. See [recovery instructions](recovery.md). Browser clearing can erase diary data without recovery. Settings can explicitly reset only preferences after confirmation; this preserves diary records, goal history, custom foods and installed catalogs.

## Phase 2 changes

Preferences, installed catalog foods, user-created label foods, favorites and recently viewed IDs now persist in IndexedDB (`nutrilens-local`). Only supported legacy preferences migrate from localStorage; malformed/future copies are preserved. Custom-food information can be sensitive, and is never sent to a service. A public code push contains source code, USDA public data and labeled test fixtures, not browser records.

Search runs in a same-origin local web worker. The content policy permits that worker while still preventing remote runtime connections. Installing bundled packs reads only `/catalog/` assets from the running localhost server. Optional persistent-storage permission can reduce eviction risk but cannot prevent explicit browser data clearing.

Browser clearing, eviction and private mode can erase custom foods and preferences. Keep original labels. Phase 7 adds JSON backup/restore and diary CSV; keep a downloaded copy because no browser storage guarantee prevents explicit clearing. There is no cloud copy, account, remote lookup or auto-upload. Food quantity previews do not create diary entries; Phase 3 adds separate explicit confirmation controls. Removing a source pack preserves custom foods and historical snapshots.

## Optional Phase 8 Grok exception

Deterministic coaching stays local. Coach's optional dialog checks only the local adapter, then requires explicit USDA comparison selection, an outgoing preview and per-request consent before sending to xAI / SpaceXSI. Selected candidate facts include source identity, grams and recorded-day nutrient comparisons; selected targets are added only when the optional summary is checked. Dates, raw entries, profile/history, allergy reviews, notes and custom labels are excluded. Context can still be sensitive and charges can apply. Nothing is uploaded on page load or in the background; no provider fallback or automatic retry.

A private `.env.grok.local` file is read only by the localhost server, outside browser storage, Git, bundles, logs and backups. Default configuration is disabled; the key is never entered in the app. Same-origin middleware preserves the existing CSP and rejects non-loopback connections and incorrect Host/Origin. Consent/results/capability are tab memory only. Optional usage accounting on disk holds only UTC request timestamps, counts and reserved USD; recovery/deletion of browser data does not clear this technical cost guard or the private key file. Users manage those private files separately.

Grok can select existing fact IDs only; original local templates render the result. Unsupported responses are discarded without raw provider text. Closing/navigating or changed context cancels/discards the request; this cannot retract data already transmitted or charges already incurred. Provider conversation storage is explicitly disabled, but published retention has legal/safety exceptions and is not zero retention. Review current account terms/data controls. See [provider review, exact payload, setup and limits](grok.md). No live provider request or credential is used in automated validation.

## Phase 3 diary and target history

Confirmed entries store measured quantities, full source food/portion/nutrient snapshots, explicit local day and meal, original timezone, UUID/revision, and UTC creation/update times in IndexedDB. Dates do not silently change across travel. Copies create new entries on the explicitly selected date with new timestamps/timezone; the food/nutrient snapshots remain unchanged. Favorites, recently logged IDs and usual gram amounts stay local. A tab's selected display date is remembered in sessionStorage; it is not an intake record.

Entry writes, copies and undo are transactional. Stale revisions are rejected to avoid overwriting another tab. Failed writes preserve the previous diary; they are not represented as saved session-only diary entries. Undo retains the last change in tab memory, is replaced by a later diary mutation, and is lost on reload. Day completion is explicit and changes reopen affected days. Preferences can hide calories or all target comparisons without deleting intake/history.

Target profiles retain effective dates and immutable revisions. Optional bundled DRI context records only the chosen general-adult age band and life stage; no weight, sex or birth date is required for the two supported references. Selecting a reference is optional and does not establish clinical suitability. No diary/profile/context is sent to a provider in Phase 3. Use Backup & recovery, retain source labels and avoid clearing this browser's data before exporting.

## Phase 4 recipe and template history

Recipe names, preparation notes, ingredient weights/source snapshots, cooked yields, serving counts and saved revisions stay in the same browser database. Templates retain full snapshots of their selected foods and recipes. These may reveal personal habits. No recipe, template, search or log action sends them off-device. Creating or editing a library item does not record intake.

Deleting a recipe or template removes that library item after confirmation. Diary entries and other templates deliberately retain independent source snapshots, including deleted recipe ingredients/notes, to preserve historical math. This is not an erase-all-data action. A recipe's saved library revisions disappear with the library item; their embedded diary/template copies remain. Full user-data deletion/export/recovery is available separately in Backup & recovery. Preference reset preserves recipes/templates just as it preserves diary entries. Source publishing and retained test screenshots use isolated test contexts, actual USDA foods or clearly labeled synthetic test inputs, never the user's browser records.

## Nutrition insights

Insights are calculated locally from saved diary snapshots, day-completion marks and target history in a readonly transaction. Insights itself makes no remote request. Only a separately selected and previewed Coach summary can be sent through optional Grok. There is no telemetry or background model request. Week-start preference is saved in the existing browser database; date range, nutrient and partial-day controls are temporary view state. Browser clearing/eviction can erase the underlying data. Snapshot/source deletion semantics remain unchanged; Phase 7 backups include these underlying records.

## Deterministic Coach

Coach reads local diary snapshots, targets, favorites/recent records and explicit food reviews. Rankings, weekly patterns and explanations stay on this device. Helpful/dismissed feedback is saved locally and is not model training or telemetry. No automatic impression/history upload, model request or provider fallback occurs. Food-evidence notes may contain sensitive dietary/allergen information; source URLs/notes are treated as text, never fetched automatically. Reviews preserve the source snapshot and may remain inactive after a source is removed. Removing a review does not alter historical diary nutrition.

Previews do not write intake. A confirmed addition/swap is revalidated inside an atomic local transaction and reopens day completion; last-change Undo remains tab-memory only. Existing browser clearing/private-mode/eviction risks apply to filters, reviews and feedback too. Full backup/recovery is available in Settings and includes these coach records. Optional user-authorized Grok is available through the Phase 8 preview flow; default Coach requires no key or remote endpoint.

## Phase 7 exports, restore and deletion

JSON/emergency exports include diary/ingredient notes, preferences, goals and coach evidence/feedback. Browser downloads are user-controlled unencrypted files; the app cannot confirm durable disk storage. No export contents or file names are sent to an external endpoint or logged. USDA pack metadata is referenced; source snapshots are embedded. Checksums detect corruption, not authenticity. CSV applies formula-prefix mitigation with documented spreadsheet re-saving limits.

Replace and deletion require a preview, acknowledgment and exact typed confirmation. Successful changes close old forms/Undo and require reload. Transaction failures roll back. Legacy preference cleanup outside IndexedDB is durably marked and retried before migration; the UI distinguishes an already committed operation from a rollback. Personal data has no hidden checkpoint after deletion. Downloaded files remain on disk; users control their retention. Technical generation metadata contains no diary/food/goal records. See `recovery.md` for limits and recovery steps. No key collection, Grok adapter, cloud sync or telemetry is added in Phase 7. Earlier phase descriptions explain when the underlying entities were introduced.

## Phase 9 release validation

Release QA adds no runtime telemetry or storage entity. Anonymous performance reports and screenshots use isolated disposable browser contexts with real public USDA foods, not this user's browser data. The source-copy setup script excludes ignored secrets, server accounting, browser profiles and raw archives, and removes its own temporary directory. Optional Grok and all existing backup/storage limits remain unchanged.
