# Phase status

Authorization: implement Phase 3, run all applicable checks, commit/push to `Axinion/NutriLens`, stop before Phase 4.

## Phase 0 — Passed

Deliverables: inspect existing workspace; review the six references at pinned commits and their actual licenses; record reuse and data decisions; bootstrap React/strict TypeScript/Vite; pin npm lockfile; add local-only configuration, design tokens, lint/format/typecheck/unit/browser tools, notices, and documentation.

Files: root configuration and specification, `AGENTS.md`, `src/app`, `src/styles`, `tests`, `docs/architecture.md`, `docs/repository-review.md`, `docs/data-sources.md`, `docs/privacy.md`, license inventory, notices, and README.

Dependencies: compatible LTS Node/npm; public read access for research and dependency setup. No runtime credentials or remote services.

Acceptance passed: `npm ci --offline --no-audit` (272 installed packages from setup cache); `npm run check` (format, lint, typecheck, 1 bootstrap unit test, production build); `npm run licenses` (314 lockfile records, no undeclared/unreviewed licenses); `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` (3 bootstrap browser cases passed at 360/768/1440px). `npm run dev` started at localhost:5173 after sandbox loopback permission; `lsof` confirmed only `[::1]:5173`. Initial sandbox npm DNS/server-bind failures were resolved with execution approval. Build JS was 218.70 kB / 68.26 kB gzip before Phase 1. ESLint was upgraded to supported version 10 after the installer flagged version 9 as unsupported. MPL build/test dependencies were explicitly reviewed and recorded.

## Phase 1 — Passed

Deliverables: light/dark/system themes; responsive desktop/sidebar and mobile navigation; seven routes; optional onboarding/preferences/targets; date controls; dashboard with truthful empty states; accessible add-food prerequisite dialog; storage/network/error states; keyboard and responsive verification.

Files: `src/app`, `src/components`, `src/features`, `src/lib`, `src/domain/dates.ts`, `src/styles`, unit/component tests, `tests/e2e`, screenshots and documentation.

Dependencies: Phase 0 gate passed; local preferences adapter only. No database, food catalog, or nutrition engine in this phase.

Acceptance passed: all seven routes and navigation, local dates shared between Today/Diary, onboarding save/skip, optional preferences/targets, light/dark/system themes, meal disclosures, add-food prerequisite dialogs, privacy/navigation dialogs, explicit preference reset, storage failures/retry, route loading/recovery, keyboard focus, and honest empty/offline states are implemented and verified. Future feature controls are hidden; availability pages explain prerequisites instead of simulating functionality.

### Actual validation results

Validated December 16, 2026 (America/Chicago), on macOS 27.2.1 arm64, Node 26.11.1, npm 11.20.0, installed Chrome 159.0.8154.59 driven by Playwright 1.66.0. Browser sizes are emulated viewports, not physical phone/tablet tests.

| Command/check                                                                                         | Result                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --offline --no-audit`                                                                         | Clean cached install of the final dependency versions passed during Phase 0, after the ESLint upgrade                                                                       |
| `npm run format:check`                                                                                | Passed                                                                                                                                                                      |
| `npm run lint`                                                                                        | Passed, zero allowed warnings                                                                                                                                               |
| `npm run typecheck`                                                                                   | Passed with strict TypeScript                                                                                                                                               |
| `npm test`                                                                                            | 39 passed across 3 test files: local date/DST/calendar validation, preference validation/storage failure handling, actual component flows and error boundary                |
| `npm run build`                                                                                       | Passed; static `dist` generated with local assets and license notices                                                                                                       |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`                                                          | 54 passed across desktop 1440×1000, tablet 768×1024 and mobile 360×800 on the development server                                                                            |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --grep 'external internet\|all routes are accessible'` | 6 passed against production preview: all routes, external-network blocking, preference reload, light/dark accessibility and screenshots                                     |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --grep 'delayed route\|failed route'`                  | 6 passed against production preview: real delayed chunk load, announcement, failed download and reload recovery; test interception supports dev and built module URLs       |
| All-route axe WCAG A/AA checks                                                                        | No detected violations on all seven routes plus welcome, in all three viewports; dashboard also checked in dark theme; dialog checked separately                            |
| Keyboard tests                                                                                        | Skip link, navigation activation, route focus, modal focus containment, Escape and trigger focus restoration passed                                                         |
| Offline simulation                                                                                    | External requests blocked while localhost remained available; navigation/settings persisted with zero attempted external HTTP requests and no registered service workers    |
| `npm run licenses`                                                                                    | 314 lockfile package records, zero undeclared/unreviewed licenses; actual runtime license texts included in `public` and `dist`; reviewed MPL tools remain development-only |
| `npm audit --json`                                                                                    | Zero vulnerabilities at review time; raw result in `dependency-audit.json`                                                                                                  |
| Dev and preview startup                                                                               | Both worked on localhost:5173; `lsof` confirmed `[::1]:5173` only                                                                                                           |
| Specification preservation                                                                            | SHA-256 `dd6e4fc7b55d42aa51409a309add1d63202aa7dde3934653375a628af9979308`, identical to supplied Revision 2 file                                                           |

Final measured production assets: main JS 456.81 kB / 142.84 kB gzip; CSS 30.97 kB / 7.34 kB gzip; onboarding/settings/preferences form are separate small lazy chunks. No catalog is included, and no search/import/diary performance is claimed.

Rendered screenshots were inspected in light/dark at the required widths and retained in `docs/screenshots/`. Full-page mobile screenshots capture fixed bottom navigation at the original viewport position. Initial contrast, initial-focus, compact-button naming and suspended-route loading findings were fixed and the affected checks rerun successfully. There are no known failing Phase 0/1 gates.

## Phase 2 — Passed

Deliverables completed: versioned Dexie database and typed repositories; transactional Phase 1 preference migration; immutable future diary snapshot storage contract; standard-library Python acquisition/ETL/validation; pinned local starter and optional USDA packs; atomic pack import/removal with rollback; worker-based local search with prefix/fuzzy/alias/source/category/brand filtering and stable ranking; favorites/recent views; food details and gram/documented-portion scaling; unknown/zero and provenance display; validated custom label food CRUD; optional persistent-storage request and recoverable error states. No diary logging or Phase 3 daily totals.

Files: `src/data`, `src/domain/nutrients*`, `src/workers`, catalog/search/detail/custom-food features, preference provider/settings, shared nutrient registry, `public/catalog`, Python acquisition/ETL/tests, real source fixtures, browser/integration tests, screenshots and documentation. The compiled trusted index is mirrored under `src/data`; the build verifier requires it to match the public pack index.

Dependencies: Dexie 4.4.7 and dexie-react-hooks 4.4.0 (Apache-2.0), MiniSearch 7.2.0 (MIT), test-only fake-indexeddb 6.2.9 (Apache-2.0); Python standard library. No keys, external runtime assets, subscriptions, paid API, cloud or billing dependency.

### Data acceptance

- Starter: **8,227** foods (434 Foundation + 7,793 SR Legacy), **683,095 compressed bytes**. Optional FNDDS: **5,431** foods, **445,177 compressed bytes**. Total **13,658 unique source records**.
- Official archive URLs, actual hashes/bytes, releases, source CSV inventories, omissions and missing fields retained. All source packs use a checked 16-nutrient registry and per-100g edible-portion basis; missing values remain null, measured zero remains known.
- October 2026 Foundation archive was incomplete; use the complete April 2026 release. Exclude 34 dry-matter analytical records. Resolve FNDDS legacy nutrient numbers using verified nutrient metadata. No third-party compiled catalog, guessed density or macro-derived energy.
- Food detail previews do not write diary entries. Custom foods are explicitly user-entered. Pack removal and custom changes preserve existing snapshot records; historical snapshot tests verify this contract without implementing diary flows.

### Actual validation results

Validated December 17, 2026 (America/Chicago), macOS 27.2.1 arm64, Node 26.11.1, npm 11.20.0, Chrome 159.0.8154.59 / Playwright 1.66.0. Desktop 1440×1000, tablet 768×1024 and mobile 360×800 are emulated viewports.

| Check                            | Result                                                                                                                                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean install                    | `npm ci --offline --no-audit`: passed, 276 installed packages                                                                                                                                                    |
| `npm run check`                  | Passed: formatting, ESLint with zero warnings, strict TypeScript, 66 tests across six files, production build                                                                                                    |
| `npm run test:etl`               | 14 passed: real USDA cross-checks, invalid CSV/archive bounds, units/energy, duplicates/conflicts, null/zero, portions, dry-matter basis and deterministic reruns                                                |
| `npm run catalog:verify`         | Both packs, all chunk/manifest hashes and sizes, counts, source identity, nutrient basis and compiled index passed; no external calls                                                                            |
| `npm run catalog:rebuild:verify` | All 32 generated catalog files byte-identical to reviewed artifacts                                                                                                                                              |
| Development browser suite        | 79 passed; two intentional skips of duplicate tablet/mobile performance runs                                                                                                                                     |
| Production browser suite         | 79 passed on production preview; two intentional duplicate benchmark skips                                                                                                                                       |
| Accessibility/keyboard           | Axe checks on all routes plus catalog, food details and custom editor at all three sizes; modal/skip-link/focus/reduced-motion checks passed; catalog/custom/detail also checked in light and dark on production |
| Offline/persistence/recovery     | Blocked external network, native IndexedDB migration/reload, real gzip HTTP and file imports, corrupt chunk rollback/retry, optional pack removal, custom CRUD and immutable snapshots passed                    |
| `npm run licenses`               | 318 locked package records; zero undeclared or unreviewed licenses; runtime license texts bundled                                                                                                                |
| `npm audit --json`               | Zero vulnerabilities at review time; retained in `dependency-audit.json`                                                                                                                                         |
| Visual inspection                | Desktop/mobile search and nutrition table inspected; responsive screenshots retained in `docs/screenshots`                                                                                                       |

Production assets: main JS 366.04 kB / 117.37 kB gzip; database 106.52 / 34.08 kB; validation 89.45 / 25.06 kB; lazy food search 40.76 / 13.45 kB; search worker 19.80 kB; CSS 38.01 / 8.48 kB. Catalogs load only on explicit installation.

Performance: raw samples are in `catalog-performance.json`. The final production run over **13,658 foods** recorded **p95 worker search 6.6ms**, **input-to-results 192.7ms** including the 180ms debounce, **443.3ms indexing**, and **2.35s starter / 1.68s FNDDS import** (validation plus transaction). The starter install plus navigation/index startup took 4.83s. This meets the <300ms warm-search target on this Mac with a larger catalog than the starter-only requirement. Twelve warm queries were measured under concurrent browser-test load; no physical phone speed is claimed.

Initial verification exposed missing worker initialization, HTTP-transparent gzip decoding, transient loading-test timing and an overflowing/collapsed nutrition table. Production verification also found a transient incorrect install state before installed packs were read; catalog controls now wait for the database read. Screenshot review also caught a transient button contrast failure during theme changes; removing the background crossfade keeps text/background colors synchronized. These were fixed and affected tests rerun before the full passing suite. Search now uses strict prefix matches first and fuzzy matching only when no strict match exists, avoiding unrelated chicken results for chickpeas.

## Planning amendment — December 17, 2026

The user explicitly replaced Phase 8 Ollama/local inference with optional Grok API explanations because the current PC cannot support local models. The API key will be supplied when that phase is reached. This authorizes the narrow future external/possibly paid inference exception, with deterministic default/fallback, explicit outgoing-context preview, server-side key handling, loopback/origin restrictions and documented cost/privacy controls. Primary/execution plans, contributor rules, architecture and privacy notes are updated together. No code, dependency, credential, API request or later phase is introduced by this documentation change. Historical Phase 0/1 specification checksum records refer to the original supplied Revision 2 file; the repository copy now includes this explicit user amendment. Validation: `npm run format:check` and `git diff --check` passed. Application tests/build were not rerun for this documentation-only amendment.

## Phase 3 — Passed

Deliverables: version 3 database migration with independent diary snapshots, day status and immutable effective-dated goals; add/edit/delete/undo, four meals, explicit copy destinations, favorites/recent quick re-log; reactive daily/per-meal totals and mass-based nutrient coverage; quantity/portion/date controls; complete/partial/unlogged day semantics; optional targets/analysis/calorie visibility; reviewed opt-in adult reference targets with required context. Preserve all existing source/custom foods, preferences and legacy snapshot contracts. No recipes, charts, recommendation engine or Grok integration.

Planned files: diary/goal repositories and schemas, domain aggregation/goal math and tests, diary context/editor/dashboard, food detail logging and quick-log controls, settings/reference data, database/provider migrations, browser tests, phase/architecture/data/privacy/release documentation.

Dependencies: existing free local stack only; review official NIH/NASEM DRI sources before bundling any reference values. No runtime network services, new paid dependencies or API keys.

Acceptance: real USDA/custom food logging reloads offline; correct 100g + 50g arithmetic; known zero distinct from unknown and partial known subtotals; source edits/removal preserve old logs; edits use saved per100g values; undo and copy are transactional and cannot overwrite concurrent changes; completed days reopen on edits; local dates and original timezone preserved across DST/travel; historical target values use effective dates, display can be disabled; reference contexts cannot be guessed; format/lint/typecheck/unit/ETL/browser/build/catalog/license/audit checks pass and rendered light/dark responsive UI is inspected.

### Phase 3 actual validation (December 17, 2026)

macOS 27.2.1 arm64, Node 26.11.1, npm 11.20.0; Chrome 159.0.8154.59 driven by Playwright 1.66.0. Mobile/tablet sizes are emulated. No new runtime dependency was added; release version 0.3.0.

| Check                               | Result                                                                                                                                                                                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean cached install                | `npm ci --offline --no-audit`: passed, 276 installed packages                                                                                                                                                                                   |
| `npm run check`                     | Passed: formatting, lint with zero warnings, strict typecheck, 83 tests in 7 files, production build                                                                                                                                            |
| `npm run test:etl`                  | 14 passed                                                                                                                                                                                                                                       |
| `npm run catalog:rebuild:verify`    | All 32 files byte-identical; compiled trust index also verified                                                                                                                                                                                 |
| `npm run catalog:verify` / licenses | 13,658 real records verified; 318 locked package license records, none unreviewed                                                                                                                                                               |
| `npm audit --json`                  | Zero vulnerabilities; retained snapshot                                                                                                                                                                                                         |
| Initial development browser tests   | New 8-case diary suite passed on desktop. Full development run: 99 passed, 2 benchmark skips, 4 old-label/save-timing failures; the corrected onboarding/history/context/serving scenarios then passed all 12 targeted cases across three sizes |
| Final full production browser suite | 106 passed in 1.5 minutes; 2 intentional duplicate tablet/mobile benchmark skips                                                                                                                                                                |
| Rendered inspection                 | Populated desktop/mobile diary, dark dashboard and entry editor inspected; required-width light/dark screenshots retained. Edit cancellation restores keyboard focus; copy dialogs and all routes pass axe checks                               |
| Local binding                       | Dev and production preview verified on `[::1]:5173` only; no LAN listener                                                                                                                                                                       |

Implemented behavior: immutable saved food/source math for real diary records; separate historical goal profiles; optional calorie/analysis controls; exact documented portions; favorites and actual recent logs; explicit copy previews/destinations; reactive known subtotals/coverage; transactional writes and last-change undo. Two bundled DRI nutrients have verified units/source tables and a required, supported general-adult context. No recipe/template/chart/recommendation or AI functionality was introduced.

Findings fixed during validation: await reactive database reads before empty-state assertions/screenshots; replace old prerequisite/target-label checks with actual logging/goal behavior; prevent target-save reload races using explicit saving states and new committed-success messages; correct header primary-button contrast and restore meal disclosure indicators; reject invalid copy dates without a render error; remove pending references when their context changes; keep a hidden calorie target from changing the selected manual nutrient; restore editor/deletion focus to a connected trigger or the main region; wait for confirmed custom-food deletion and log saves before hard navigation. All source food data remains unchanged.

Final static assets: main JS **355.82 kB / 114.27 kB gzip**, CSS **43.73 / 9.56 kB**, shared models **40.23 / 13.36 kB**, database **106.52 / 34.08 kB**, validation **89.55 / 25.07 kB**, worker **19.83 kB**. The food picker/search/settings remain separate chunks; no new paid or remote runtime dependency.

Full-catalog Phase 3 production benchmark (`catalog-performance-phase3.json`): 13,658 foods, p95 worker query **8.9ms**, input-to-results **202.6ms** including debounce, indexing **572.5ms**; starter import **2.13s**, FNDDS **1.41s**. This is local concurrent Chrome evidence on this Mac, not a physical phone claim. Phase 2 measurements remain in the separate historical file.

No known failing Phase 3 gates. Release 0.3.0 publication target: authorized GitHub `Axinion/NutriLens` `main`; Git history records the resulting commit. Phase 4 is not started.

## Phase 4 — Not authorized / not started

Recipe editor and meal templates remain deferred. Later insights/recommendations, backup and optional Grok also remain out of scope.

## Decisions and known limitations

- Project-scoped Git repository on `codex/phase-3`; sibling projects and parent Git preserved. Phase 0/1 history and the tested Phase 2 boundary are published to the authorized `Axinion/NutriLens` repository on `main`. No hosted deployment.
- Six reference trackers were reviewed before bootstrap at pinned commits/licenses. Clean implementation; no tracker source, assets or compiled catalog copied. See `repository-review.md`.
- Browser IndexedDB is canonical; valid legacy preferences migrate only after transactional read-back. Unsupported/corrupt records are preserved until explicit reset. An open form retains its draft across external preference changes.
- System fonts, local SVG artwork, local same-origin worker. Internet-disconnected tests block external HTTP while keeping localhost running; server-independent offline launch is not implemented.
- Browser clearing, private mode or eviction can erase preferences/custom foods and diary records. Persistent-storage permission cannot prevent explicit clearing. Full backup/recovery is Phase 7; retain original labels. Undo is only the latest diary change in the current tab, lost on reload, and is not a backup.
- Search covers these reviewed USDA releases, not a comprehensive worldwide/branded catalog. No automatic allergy/diet evidence is inferred. Optional pack updates currently require explicit removal/reinstallation of the bundled release.
- Chrome tested; Safari, Firefox, physical mobile devices and a full screen-reader audit remain unverified.
- Grocery list deferred per Revision 2. No PWA, service worker, camera, barcode or optional AI dependencies introduced.
- Phases 0–3 have passed their gates. Raw archives, browser user records and credentials are excluded from Git. No hosted deployment or remote inference is enabled.

## Next actions

1. Review at `http://localhost:5173` with production preview running; install catalog packs from Food Search/Settings.
2. Stop before Phase 4 and wait for the user's next instruction.
