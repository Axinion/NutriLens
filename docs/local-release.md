# Local release 0.9.0 — Phase 9

NutriLens is a personal, noncommercial localhost application at **http://localhost:5173**. Core catalog, diary, recipes/templates, insights, deterministic recommendations and JSON/CSV recovery require no account, secret, paid dependency or external internet after setup. Keep the local server running and the same browser profile/origin. No deployment or Phase 10 is authorized; the supplied plan ends at Phase 9.

## Reproduce setup

Prerequisites: Git, Node 26 LTS/npm 11, a browser with IndexedDB and storage enabled. Validated versions: Node 26.11.1, npm 11.20.0, macOS 27.2.1 arm64. Python 3.11+ is needed for ETL tests/raw-source rebuild only. A first dependency/browser installation needs internet; catalog packs and runtime assets are already in the source checkout.

```sh
git clone https://github.com/Axinion/NutriLens.git
cd NutriLens
npm ci
npm run check
npm run dev
```

Open the fixed localhost HTTP address. To use the static production output, stop development first, then `npm run build` and `npm run preview`. Both servers bind only loopback and fail if port 5173 is occupied. Do not use `file://`. `dist` contains the browser app and local packs; optional Grok's same-origin adapter is provided by the project preview command, not arbitrary static file servers.

The lockfile pins the existing free dependencies. No install/build command downloads USDA archives, enables billing or requires `.env.grok.local`. The optional fsevents installation-script notice is unchanged: no new script approval is needed for the tested Mac build. Retain `dist/THIRD_PARTY_LICENSES.txt` and `dist/THIRD_PARTY_NOTICES.txt` when copying production output. Browser storage belongs to the origin/profile, not the source directory; changing profiles or origin separates saved records.

`npm run test:setup` copies tracked/unignored source into its own unique temporary directory, excluding ignored private config, server ledger, raw data, dependencies and browser records. It runs a clean lockfile install and the full `check` command, verifies static output/catalog assets and excludes selected server-only markers from client bundles. It removes only its own temporary copy in `finally`. `npm run test:setup -- --offline` reuses the existing dependency cache; the report explicitly distinguishes this from a fresh operating system or first network download. It does not touch the user's browser. See `clean-setup-phase9.json` for the actual host, commands, sizes and result.

## Real-data offline demonstration

1. Complete or skip optional setup. In Food Search install USDA everyday foods; optionally install prepared foods in Settings (13,658 verified foods total).
2. Select a diary date, add **Bananas, raw** with a measured 100g weight, and confirm. The source is USDA `173944`, SR Legacy `2018-04`: protein **1.09g**, fiber **2.6g**. These values come from the pinned source record, not a model. Edit the weight and inspect saved source/nutrient details.
3. Set an optional non-energy target if wanted. For the test example only, the user-entered protein aim is 70g with effective date March 1, 2026; this is not a prescribed target. Mark the recorded day complete, then open Coach. Review actual source-backed additions, portions, arithmetic, missing data and tradeoffs before any confirmation. No suggestion is logged automatically.
4. In Backup & recovery download a private JSON file. Preview a merge/replace; cancel leaves records unchanged. Replacement requires acknowledgment and the exact phrase before an atomic write/reload. Recovery resets transient date/drafts/Undo; reselect the restored date. Compare source snapshots and target history.
5. Disconnect external internet with the localhost server still running. Search, logging, recipes, insights, deterministic Coach and recovery remain available. No service worker/PWA or server-independent offline launch is provided.

The automated release journey starts with empty browser state and uses actual UI writes rather than fixture seeding. It installs both packs, edits a real USDA entry five times, confirms persisted math, obtains deterministic recommendations and compares complete backup records after replacement. All external HTTP is blocked; `navigator.onLine` is false; zero adapter or provider calls are expected. Separate restart validation closes and reopens the actual preview process and a disposable persistent Chrome profile at the same origin. It never uses the user's profile.

## Verification commands and coverage

```sh
npm run check
npm run test:etl
npm run catalog:rebuild:verify
npm audit
npm run test:setup -- --offline
npx playwright install chromium
npm run dev
# In another terminal, or using the installed Chrome channel:
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --workers=2
```

Stop development, start `npm run preview`, then run the identical full browser suite against production. Stop preview before `PLAYWRIGHT_CHANNEL=chrome npm run test:restart`; it refuses to replace an existing server, launches its own preview, and cleans up its own profile/process. Restart preview for review afterward. Do not run overlapping browser suites or a CPU-heavy full unit suite alongside browser performance checks. After `npm ci`, restart any old dev server to avoid stale optimized dependencies.

| Area                                      | Evidence                                                                                                                                                                                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source math, missing/zero/units, portions | Nutrient/domain/catalog unit cases, six real USDA source fixtures, Python ETL and 32-file deterministic rebuild                                                                                                                           |
| Diary/history, recipes, goals, dates      | Transaction/snapshot/migration, stale-tab/quota, historical-goal and calendar/DST tests; actual browser writes/reload/travel                                                                                                              |
| Ranking/insights                          | Pure deterministic tests, completed-day denominators and coverage, conservative evidence filters, before/after comparisons                                                                                                                |
| Recovery                                  | Bounded input/checksum, future/unknown fields, merge/replace, exact roundtrip, failure rollback, explicit deletion/cleanup, real server/browser restart                                                                                   |
| Optional Grok                             | Mocked strict structured facts, provider/auth/rate/quota/timeouts, loopback/Host/Origin/token/consent, private-file denial and server-only key/accounting; no paid tests                                                                  |
| Accessibility                             | Route/dialog labels, keyboard navigation/trapping/restoration, live statuses, reduced motion, native chart tables; automated axe WCAG A/AA/2.1 and release diary 2.2 AA tags, light/dark, measured 44px primary add/confirm/edit controls |
| Privacy/security                          | Current lockfile advisory audit and exact-license inventory; source inspection of network/storage/HTML sinks; unchanged CSP; local assets, worker and packs; no new dependency/service                                                    |

Browser coverage: installed **Chrome 159.0.8154.59**, Playwright **1.66.0**; emulated desktop **1440×1000**, tablet **768×1024**, mobile **360×800**, two workers and zero retries. The Playwright device preset's emulated user-agent version/platform is not the actual installed browser or host hardware. Labels/keyboard and automated checks are not a full screen-reader audit. Safari, Firefox, physical phones, Windows permissions and a fresh operating system remain unverified. **Final results:** 264 unit/integration checks, 14 ETL checks, 229 browser checks plus two intentional duplicate benchmark skips each in development and production, clean-source setup/build and real server/browser restart passed. License review covers 318 locked packages; the live advisory audit found zero vulnerabilities. See actual gate details in `phase-status.md`.

## Measurement method and reports

- `clean-setup-phase9.json`: actual host CPU/logical CPUs/RAM/OS/Node/npm, clean-source result and per-asset raw/gzip byte sizes (Node `zlib.gzipSync` with default options; Vite's displayed gzip estimate can differ). Gzip sizes are transport estimates, not parse cost; chunk sizes are not an initial-transfer sum. Settings/search/recipes/insights/Coach/recovery remain lazily loaded; search indexing uses the existing local worker. No chart dependency was added.
- `catalog-performance-phase9.json`: starter end-to-end install/navigation, transactional import durations for each pack, full-catalog index time, 12 warm queries and nearest-rank p95 worker and input-to-results timings (includes the intentional 180ms debounce).
- `recommendation-performance-phase9.json`: navigation through full 13,658-food database validation, deterministic ranking and render, not an isolated ranker microbenchmark.
- `local-release-{desktop,tablet,mobile}-phase9.json`: empty/full-catalog/post-diary browser-origin storage estimates, real UI add latency and five warm edit click-to-nutrient-DOM durations. The timer starts at the actual click capture and ends on the changed nutrient DOM, including transaction/live-query render. Saved grams/source math is independently read back after each edit. Five samples are not a defensible p95 estimate; report each sample and maximum.
- `restart-validation-phase9.json`: actual preview/browser close/reopen with external HTTP blocked and exact records/source arithmetic retained.

Final reports come from production preview on this local Mac; concurrent two-worker browser load affects timing. They are observations, not universal guarantees or physical-device measurements. Browser `navigator.storage.estimate()` reports approximate origin usage and quota, affected by compression/obfuscation/context; these are not exact physical database bytes or reserved capacity. See [MDN storage estimate](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate). Primary 44px checks exceed the 24px minimum criterion; spacing/inline exceptions and all controls still need human review, not a blanket conformance claim. See [W3C target-size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

## Known release limits

No required secrets or billable request. Optional Grok remains disabled until private configuration; provider account entitlement/live compatibility is unverified by design and a local usage reservation is not an invoice guarantee. Review current provider terms/prices and set provider spending controls before approving a request; see `grok.md`. No remote fallback or automatic retry.

USDA coverage is defined, not universal; custom labels and recipe ingredients/yields need user verification. Missing nutrients stay unknown. Diet/allergen evidence does not establish allergy safety. Targets are optional general-wellness comparisons, not diagnosis or calorie prescriptions. Grocery lists, natural-language parsing, barcode/camera, PWA, sync, accounts, deployment and further phases remain deferred.

IndexedDB may be evicted/cleared; persistent-storage permission cannot prevent explicit deletion. Save private unencrypted backups and retain labels. Downloaded files, CSV spreadsheet re-saving, manual emergency repairs and server key/ledger files have the limits documented in `recovery.md` and `privacy.md`. Browser recovery does not remove private server files. No known limitation authorizes external deployment or exposes a new endpoint.
