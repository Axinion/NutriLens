# Release notes

## 0.9.0 — Phase 9 QA and local release

Final local-release validation adds a clean-source setup command (`npm run test:setup`) and a real USDA UI journey from empty onboarding through catalog installation, diary updates, deterministic Coach and exact backup restoration with external internet blocked. Test-only reports measure bundles, catalog import/search/storage and click-to-render diary updates on stated hardware. Light/dark keyboard, labels, automated contrast and primary touch targets are checked at three emulated widths.

No dependency, data-source or database migration. JSON backups now identify 0.9.0 while accepting validated 0.7.0 and 0.8.0 files. All core features work without credentials while the localhost server runs. Optional Grok remains explicitly opt-in, disabled without private setup, and tested with mocks without paid calls. See [actual release checks and limitations](local-release.md). Stop before Phase 10; no Phase 10 is defined in the supplied plan and no deployment is authorized.

## 0.8.0 — Optional Grok fact explanations

Deterministic coaching remains default. Coach now lets you select verified USDA comparisons, preview the exact outgoing request and explicitly opt in to Grok fact highlights. The model selects existing local fact IDs; no generated nutrition values, new foods, ranking changes or diary writes. Optional target summary is off by default; no raw history, notes, profile or custom labels are uploaded.

The optional server-only adapter uses the existing loopback origin with exact Host/Origin checks, private configuration, strict bounds/timeouts, no retries and durable conservative usage reservations. It is disabled without private setup; no API key or internet is needed for core use. Reviewed model/terms/pricing/data handling, setup, cost estimates, failure fallback and known limits are documented in `grok.md`. No dependency, local model weights or database migration. JSON backups now identify 0.8.0 and still accept supported 0.7.0 files. No live billable provider test; no Phase 9 work.

# 0.7.0 — Phase 7 local backup and recovery

Added complete versioned personal JSON backups, ranged diary CSV, bounded validated import previews, conservative duplicate/conflict-aware merge, exact replacement, and explicit erase-all confirmation. Backups preserve immutable source snapshots, recipe revisions, goal history, custom labels, templates and coach data. USDA packs remain locally reinstallable derived cache.

One IndexedDB transaction rolls back failed recovery. A preserving schema v6 migration and generation guard prevent older open forms and Undo from restoring stale records. Durable cleanup handles legacy preference-storage failure after commit. Emergency copies preserve unvalidated rows for manual repair. Exports contain sensitive unencrypted data; nothing is uploaded. See [recovery instructions](recovery.md) and actual checks in `phase-status.md`.

No new dependency, dataset, remote service, credentials or Phase 8 implementation. Optional Grok remains deferred pending authorization.

# 0.6.0 — Phase 6 deterministic food recommendations

- Offline Coach with separate additions, actual diary swaps and hypothetical food-detail alternatives. Versioned pure TypeScript scoring compares the same known nutrient fields, caps credit, checks selected upper bounds, and explains full-precision arithmetic, portions and tradeoffs. No calorie minimization or remote AI.
- Practical USDA/measured/usual portions and conservative same-category/preparation/documented-measure swaps. Unknown baseline/candidate fields, incomplete days and unset/disabled targets suppress rankings. No arbitrary 100g meal equivalence or invented cooking conversion.
- Local source-backed dietary/allergen/ingredient reviews, strict evidence filters, saved exclusion-note review, favorite-only choices, bounded familiarity/variety, helpful feedback and day/type-specific dismissal/restoration. Source changes invalidate reviews. Unknown is never a safety claim.
- Explicit before/after confirmation, fresh-context checks, atomic addition/swap, completion reopening and Undo. Source/diary/goal/filter changes or quota failure cannot leave a partial mutation.
- Completed-day weekly recurring comparisons with historical goals and visible denominators; no deficiency inference or compensatory prompts. Responsive light/dark Coach, filter and confirmation dialogs, keyboard and automated accessibility coverage.
- Database version 5 adds review/filter/feedback stores while preserving prior data. No new dependency, paid service, external runtime asset, API key or fabricated production food.

Phase 7 has not started. Backup/recovery, grocery lists and optional Grok remain deferred under the execution plan. Native source portions are not medical serving prescriptions; independently verify actual preparation, suitability, labels and cross-contact. See `phase-status.md` for actual checks, performance measurements and browser/storage limitations.

# 0.5.0 — Phase 5 nutrition insights

- Local daily, rolling 7-day, rolling 30-day and custom-range nutrition insights, with explicit dates, period navigation and a selected diary-week shortcut. Monday/Sunday week start is saved in Settings; older settings safely default to Monday.
- Averages use logged days marked complete, never missing calendar days or partial days. The denominator, sum/divisor, known-subtotal status, nutrient coverage and full-data sample counts remain visible. Unknown-nutrient days are never silently removed from the denominator.
- Neutral daily comparisons use the target revision effective on that date. Minimum, upper and range bounds are distinct; insufficient coverage, missing goals, incomplete days and disabled comparisons suppress classifications. Historical target averages and differences accompany individual day results.
- Accessible SVG charts with matching daily/coverage tables, keyboard-scrollable chart/table regions, explicit partial/known-subtotal marks and light/dark layouts. Partial-day visibility never changes the average.
- Approximate macro-derived energy shares use 4/4/9 only with complete macro coverage and enabled calorie visibility; source energy is unchanged. All reads use a consistent readonly transaction, including recipe snapshots, and react to diary edits in another tab.

No new dependency or database version, remote request, clinical diagnosis or food recommendation engine. No fabricated production food values; retained screenshots use verified USDA foods. Phase 6 is not started. Full backup/recovery remains Phase 7; optional Grok remains Phase 8. See `phase-status.md` for actual check results and storage/browser limitations.

# 0.4.0 — Phase 4 recipes and meal templates

- Local recipe library with actual ingredient search, measured weights/cooked yield, optional servings, notes and transparent whole/per100g/per-serving nutrition. Explicit unmatched ingredients remain unknown; known subtotals and coverage retain measured zero.
- Save, view older versions, edit, duplicate and confirm deletion. Edits append immutable revisions; historical diary/template snapshots survive recipe/source changes and library deletion.
- Log measured recipe grams or defined servings, edit portions using saved values, copy/re-log and undo through the existing transactional diary. No library save silently creates intake.
- Reusable mixed food/recipe meal templates with creation, editing, duplication, deletion and confirmed scaled logging. Capture recorded meals or days; reuse actual recent meals with explicit destination previews.
- Version 4 migration preserves existing preferences, food catalog, diary and goals. Atomic writes, quota rollback and optimistic stale-edit checks protect saved records.
- Responsive light/dark library, editors and source/nutrition details; keyboard focus restoration, automated accessibility, native database migration and external-internet-blocked browser coverage.

No new dependency, remote service, API key or fabricated production food. Phase 5 has not started. Insights, recommendations, full recovery and optional Grok remain later phases. Browser storage can be cleared; session Undo is not backup. See `phase-status.md` for actual results and limitations.

# 0.3.0 — Phase 3 diary and nutrition dashboard

- Confirmed local diary logging from search, food details, favorites and recent foods; four meals, measured grams/documented portions, entry edits/deletes and last-change undo with concurrent revision protection.
- Explicit meal/day copy previews append to a chosen date/meal; preserved source snapshots support historical re-log even after source food edits or catalog removal.
- Reactive daily/per-meal totals, all-nutrient details, known subtotals and mass coverage. Empty days remain unlogged; completion is explicit and edits reopen days.
- Effective-dated target revisions, optional analysis/calorie visibility, manual aim/upper/range targets, and opt-in reviewed calcium/vitamin D references for supported adult context. No automatic calorie prescription or deficiency diagnosis.
- Version 3 database preserves source/custom foods, preferences and Phase 2 contracts. Diary dates/timezones survive reload/travel; write failures preserve previous records.

Phase 4 has not started. Recipes, weekly insights, deterministic recommendations, full backup/restore and optional Grok remain later phases. Undo is tab-memory only; browser clearing can erase local diary data. See `phase-status.md` for actual validation results and limitations.

# 0.2.0 — Phase 2 local persistence and food catalog

- Versioned Dexie/IndexedDB storage and transactional migration of existing preferences; explicit storage failure and recovery states.
- Independently acquired, hash-verified USDA catalog: 8,227 starter foods and 5,431 optional FNDDS foods. Complete Foundation April 2026 replaces the incomplete October export; dry-matter analytical records are excluded. Exact releases and source decisions are documented.
- Deterministic standard-library Python ETL with checked nutrient identities/units, unknown values, documented gram portions, reproducible packs and independently extracted USDA test records.
- Atomic catalog installation, verified local-file import, removal and rollback preserving custom foods and historical snapshot storage.
- Local worker search with exact/prefix matching, fuzzy fallback, aliases, filters, favorites, recent views and pagination; responsive food details with gram/portion scaling and source provenance.
- Custom label food creation, editing and deletion with explicit nutrition basis, units, known zero, unknown fields and required gram equivalents for volume labels.
- Browser, integration, ETL, accessibility and performance coverage. All runtime assets and foods remain local; no paid services or remote lookup.

Phase 3 has not started: there are no diary writes, daily totals or recommendations. Food quantities are previews. Full backup/restore remains a later phase. See `phase-status.md` for measured results and browser/storage limitations.

# 0.1.0 — Phase 0 and Phase 1 foundation

- Independent local project, pinned open-source dependency tree, strict TypeScript/Vite toolchain, testing and documentation.
- Read-only review of all six referenced trackers at pinned commits; clean implementation chosen. No tracker code or food catalog copied.
- Responsive Today/Diary/Food Search/Insights/Coach/Recipes/Settings routes, with real shell interactions and honest feature prerequisites.
- Optional account-free onboarding, saved validated preferences and manual target settings, light/dark/system themes, calorie visibility, local date navigation, meal disclosures, privacy/add-food/navigation dialogs and explicit preference-reset confirmation.
- Recoverable loading/error states, browser storage failure notices, local-only runtime restrictions, keyboard accessibility and light/dark screenshots.
- Dependency notices and actual runtime license texts included in the static build. No paid API, credentials, cloud dependency, telemetry, service worker, camera, or PWA integration.

This release does not implement a nutrition tracker backend or local food database. Catalog, persistence, food details, search and custom foods are Phase 2; diary logging, calculations and later features remain pending. No invented nutrition values are shipped. Do not rely on this shell for personal diary records.

See `phase-status.md` for exact validation commands, results and known limitations. The working name is NutriLens; there is no public deployment.
