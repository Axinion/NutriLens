# Privacy and local storage

NutriLens runs on this computer at `http://localhost:5173`. The current Phase 4 application has no accounts, telemetry, cloud sync, paid API, external fonts, remote images or AI calls. Preferences and custom/source foods now persist in IndexedDB; the old localStorage format is retained only for migration. Diary entries, recipes, templates, day status and target revisions persist locally. Dietary notes and exclusions are optional and may be sensitive. They are not allergy checks or medical advice.

Use the same origin and browser profile. Browser clearing, storage eviction, private browsing, or a different profile can erase or separate saved settings. A storage error is shown visibly; the current tab can continue with session-only settings. Changing theme or saving preferences does not send data anywhere.

The localhost server must remain running even when internet is disconnected. No service worker or installable PWA exists. Package installation and repository research require network access during setup only. The bundled verified catalog is installed explicitly from localhost assets; rebuilding it from USDA requires a separate explicit download.

Recovery/export of complete user data is a Phase 7 requirement and is not available yet. Browser clearing can erase diary data without recovery. Settings can explicitly reset only preferences after confirmation; this preserves diary records, goal history, custom foods and installed catalogs.

## Phase 2 changes

Preferences, installed catalog foods, user-created label foods, favorites and recently viewed IDs now persist in IndexedDB (`nutrilens-local`). Only supported legacy preferences migrate from localStorage; malformed/future copies are preserved. Custom-food information can be sensitive, and is never sent to a service. A public code push contains source code, USDA public data and labeled test fixtures, not browser records.

Search runs in a same-origin local web worker. The content policy permits that worker while still preventing remote runtime connections. Installing bundled packs reads only `/catalog/` assets from the running localhost server. Optional persistent-storage permission can reduce eviction risk but cannot prevent explicit browser data clearing.

Browser clearing, eviction and private mode can erase custom foods and preferences. Keep original labels. Full backup/restore and diary exports are still scheduled for Phase 7; this phase makes no recovery guarantee. There is no cloud copy, account, remote lookup or auto-upload. Food quantity previews do not create diary entries; Phase 3 adds separate explicit confirmation controls. Removing a source pack preserves custom foods and the future historical snapshot table.

## Planned Phase 8 Grok exception (not implemented)

The user has chosen optional Grok API explanations instead of a local Ollama model. At that phase, an explicit opt-in request will send only selected, previewed structured context to xAI; the integration may incur API charges. Review the provider's then-current data policies and show the disclosure before enabling it. No automatic diary/profile upload, cloud sync or background inference is planned. API credentials will stay in a server-side local secret, outside browser storage, Git, logs and backups. The default deterministic coach and core remain usable offline without a key. No request, key collection or remote integration is introduced by this plan update.

## Phase 3 diary and target history

Confirmed entries store measured quantities, full source food/portion/nutrient snapshots, explicit local day and meal, original timezone, UUID/revision, and UTC creation/update times in IndexedDB. Dates do not silently change across travel. Copies create new entries on the explicitly selected date with new timestamps/timezone; the food/nutrient snapshots remain unchanged. Favorites, recently logged IDs and usual gram amounts stay local. A tab's selected display date is remembered in sessionStorage; it is not an intake record.

Entry writes, copies and undo are transactional. Stale revisions are rejected to avoid overwriting another tab. Failed writes preserve the previous diary; they are not represented as saved session-only diary entries. Undo retains the last change in tab memory, is replaced by a later diary mutation, and is lost on reload. Day completion is explicit and changes reopen affected days. Preferences can hide calories or all target comparisons without deleting intake/history.

Target profiles retain effective dates and immutable revisions. Optional bundled DRI context records only the chosen general-adult age band and life stage; no weight, sex or birth date is required for the two supported references. Selecting a reference is optional and does not establish clinical suitability. No diary/profile/context is sent to a provider in Phase 3. Backup/recovery remains a later phase; retain source labels and avoid clearing this browser's data.

## Phase 4 recipe and template history

Recipe names, preparation notes, ingredient weights/source snapshots, cooked yields, serving counts and saved revisions stay in the same browser database. Templates retain full snapshots of their selected foods and recipes. These may reveal personal habits. No recipe, template, search or log action sends them off-device. Creating or editing a library item does not record intake.

Deleting a recipe or template removes that library item after confirmation. Diary entries and other templates deliberately retain independent source snapshots, including deleted recipe ingredients/notes, to preserve historical math. This is not an erase-all-data action. A recipe's saved library revisions disappear with the library item; their embedded diary/template copies remain. Full user-data deletion/export/recovery is Phase 7. Preference reset preserves recipes/templates just as it preserves diary entries. Source publishing and retained test screenshots use isolated test contexts, actual USDA foods or clearly labeled synthetic test inputs, never the user's browser records.

## Nutrition insights

Insights are calculated locally from saved diary snapshots, day-completion marks and target history in a readonly transaction. No diary, target, chart or summary is transmitted to a remote service. There is no telemetry or background model request. Week-start preference is saved in the existing browser database; date range, nutrient and partial-day controls are temporary view state. Browser clearing/eviction can erase the underlying data. Snapshot/source deletion semantics and future Phase 7 backup limitations remain unchanged.

## Deterministic Coach

Coach reads local diary snapshots, targets, favorites/recent records and explicit food reviews. Rankings, weekly patterns and explanations stay on this device. Helpful/dismissed feedback is saved locally and is not model training or telemetry. No automatic impression/history upload, model request or provider fallback occurs. Food-evidence notes may contain sensitive dietary/allergen information; source URLs/notes are treated as text, never fetched automatically. Reviews preserve the source snapshot and may remain inactive after a source is removed. Removing a review does not alter historical diary nutrition.

Previews do not write intake. A confirmed addition/swap is revalidated inside an atomic local transaction and reopens day completion; last-change Undo remains tab-memory only. Existing browser clearing/private-mode/eviction risks apply to filters, reviews and feedback too. Full backup/recovery is Phase 7 and is not available yet. Optional user-authorized Grok remains Phase 8; Coach requires no API key or remote endpoint.
