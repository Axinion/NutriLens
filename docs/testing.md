# Validation

Run `npm run check` and `npm run test:e2e` from the project directory. Unit/component tests use Vitest, React Testing Library and jsdom; browser tests use Playwright and axe-core. No paid testing service is used.

Browser setup: `npx playwright install chromium` once, or `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` to use an already installed Google Chrome. The latter was selected on this Mac to avoid an unnecessary browser download. Browser startup and local server binding may require execution permission in a restricted sandbox.

Playwright starts Vite on localhost:5173, with strict port. It may reuse the running NutriLens server; verify the origin belongs to this app. The suite runs at desktop 1440×1000, tablet 768×1024, and mobile 360×800 sizes. These are emulated Chromium layouts, not tests on physical phones or Safari/Firefox. Screenshots are retained under `docs/screenshots` for review for Phase 1 and Phase 2.

Internet-disconnected tests block external HTTP requests while permitting localhost and verify navigation/settings still work. They do not stop the localhost server. The optional browser network indicator is advisory; it makes no remote connectivity probes.

License checks: `npm run licenses` inventories exact lockfile packages and hashes actual installed license files. MPL-2.0 build/test tools were separately reviewed; no reference tracker code is copied. `npm audit` is a network-dependent setup/release check, not a core runtime dependency.

Actual command outcomes and limitations are recorded in `phase-status.md`. Automated accessibility checks complement keyboard and visual inspection; no claim of a full assistive-technology audit is made.

## Phase 2 checks

`npm run test:etl` uses Python's standard-library unittest runner (14 cases). It tests malformed and unsafe archives/CSV, nutrient namespaces and units, duplicate/conflicting values, unknown versus zero, portions, dry-matter exclusions, known USDA records and deterministic output. The small real-food fixtures preserve independently extracted raw source rows; adversarial test records are labeled and never included in production packs.

`npm test` runs 66 cases across preferences, dates, components, nutrition math, database migration/import/rollback and search ranking. Database tests use fake-indexeddb; real Chrome tests exercise native IndexedDB, worker indexing, gzip transport, corrupt-chunk recovery and reload persistence. Tests assert that previews/custom CRUD do not write diary snapshots. Catalog, custom editor and food-detail accessibility are also checked in dark theme at all three viewports.

`npm run catalog:verify` verifies every committed manifest/chunk, hash, count, byte size, nutrient registry and food provenance. `npm run catalog:rebuild:verify` rebuilds all 32 pack files from the ignored reviewed source archives/sidecars and compares exact bytes. Use the explicit commands in `data-sources.md` to acquire those sources; normal builds do not download them.

The browser suite has 81 scheduled cases: 79 functional/accessibility/benchmark cases and two intentional skips of the duplicate desktop-only performance benchmark on tablet/mobile. All functional cases run at all three sizes. `catalog-performance.json` records import timings and 12 warm queries over the full 13,658-food catalog, including the 180ms input debounce. It reports actual browser version separately from the emulated device user-agent. Timing is from this Mac under concurrent test load, not a physical phone benchmark or a universal speed guarantee.

Production preview uses the same fixed origin. Stop dev, run `npm run build` and `npm run preview`, then run the browser suite again. Verify built lazy routes, worker assets and both HTTP-decoded and local-file gzip import paths. The server must keep running during offline tests.

## Phase 3 validation

The full current suite uses 83 Vitest cases across seven files, including 17 diary/target integration/domain cases. New coverage exercises v2→v3 preservation, native database reopen, source/custom removal, saved-vector edits, 100g+50g=30g protein, unknown/zero/mass coverage, atomic quota rollback, stale revisions/undo collisions, explicit meal/day copies, DST dates, immutable effective-dated goals, preference/history transactions, and supported versus missing DRI context.

Playwright schedules 108 cases over desktop 1440×1000, tablet 768×1024 and mobile 360×800. Two tablet/mobile skips avoid rerunning the desktop-only full-catalog performance benchmark; every functional scenario runs at all three widths. The nine diary scenarios cover real USDA offline logging, custom history preservation/re-log, copies/undo, historical goals and disabling analysis/calories, supported reference context, failed-write retry, concurrent tabs, populated light/dark accessibility and actual serving/favorite/recent/date/meal controls. External requests are blocked during offline logging; the server remains available. A CDP timezone change verifies that a selected local day/original timezone survive travel/reload. No production diary data or paid API is used.

Final production validation: 106 passed, two intentional benchmark skips. Browser tests wait for committed save messages before full reload/navigation and for the selected day's data before screenshots. Fake quota errors and stale concurrent records assert preserved persisted state. Existing Phase 0–2 catalog/keyboard/dialog/navigation/a11y checks remain in the full suite. Phase 3 catalog performance is recorded separately in `catalog-performance-phase3.json`; the Phase 2 measurement file is historical. Timing is local browser evidence, not a physical phone guarantee.

Run `npm ci --offline --no-audit` when the pinned dependencies are cached, then `npm run check`, `npm run test:etl`, `npm run catalog:rebuild:verify` and `npm audit --json`. To verify static output, stop dev, run `npm run preview`, then `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --workers=4`. The same strict localhost origin preserves real browser storage across server restarts. Do not run two browser suites concurrently because they share screenshot/report output paths. Data in isolated Playwright browser contexts is separate from the user's browser profile.

Rendered Phase 3 screenshots show only actual logged USDA values; synthetic nutrition inputs are restricted to explicitly labeled test cases. Inspect both diary and entry editor screenshots, not just automated accessibility results. This phase does not test recipes, recommendation rankings, backup recovery or Grok; those features are not implemented.

## Phase 4 validation

The current Vitest suite has 104 cases across eight files. Twenty-one recipe/template cases cover full-precision yield and serving math, real USDA ingredients, partial known subtotals/zero, invalid inputs and embedded snapshots, v3→v4 data preservation, immutable revisions, source/library deletion, portion edits, atomic quota failures, stale writes and copy/undo. Template tests verify no diary write during save, fresh IDs and original source scaling on log, retained historical values and batch rollback.

Playwright schedules 135 cases at the same three emulated sizes: 133 functional/accessibility/performance cases and two intentional duplicate benchmark skips. Nine new scenarios run at each width: external-internet-blocked real USDA recipes and templates; revisions/duplicate/delete/history; unknown ingredient coverage; mixed templates and deleted recipe snapshots; meal/day capture and recent meal log/undo; invalid inputs and discard/focus; quota retry and concurrent edit; light/dark responsive axe and screenshots; native IndexedDB version 30→40 migration preserving a real food diary. New workflows run alongside every earlier phase's checks.

Wait for committed saves before hard navigation. Session Undo must be tested through client-side navigation because a full reload intentionally clears it. The browser fixture migration seeds an actual older native schema before application code opens the database. Source pack bytes and provenance remain verified; synthetic labels occur only in isolated, explicitly named test inputs. No production preset meal nutrition is introduced.

Inspect `recipes-*`, `recipe-editor-*`, `recipe-detail-*` and `template-editor-dark-*` screenshots. Tables scroll horizontally inside their labeled keyboard-focusable region; long dialogs scroll vertically. Browser contexts are separate from the user's profile. Keep server binding on loopback throughout. `catalog-performance-phase4.json` holds this phase's full-catalog production measurement; older files remain historical. Phase 5 insights, recommendations, recovery and Grok are outside this phase's tests.

## Phase 5 validation

Vitest now covers 136 cases across ten files, adding 28 insight-domain cases and four readonly repository/preference compatibility cases. Checks include the 60/80/70 → 70 example with 3/7 denominator, partial/absent and empty-complete markers, nutrient-unknown days, zero, recipe mass projection, complete-only macro 4/4/9, historical revisions, minimum/upper/range classifications, disabled/unset targets, full precision, calendar/DST/bounds, corruption/read failures and older Monday-default settings. Synthetic arithmetic fixtures are explicitly test-only.

Playwright adds seven scenarios at every emulated width (21 new cases), alongside all previous phases. They cover external-network-blocked read-only summaries, average arithmetic, nutrient gaps, range/week controls and persistence, effective revisions, target/calorie toggles, partial recipe coverage, cross-tab live diary edits reopening completion, recoverable corrupt snapshots, real USDA macro shares, light/dark axe, keyboard-scroll regions, diary date links and screenshots. Native IndexedDB fixture injection tests the production schema readers independently; the browser runner uses standalone test factories rather than importing bundled application JSON modules into Node.

The full suite schedules 156 cases: 154 checks and the same two intentional duplicate benchmark skips. Use `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --workers=4` for development and production preview. `catalog-performance-phase5.json` records this phase's full-catalog production measurement; prior files remain historical. The fixed localhost server stays running throughout offline tests. No physical device, Safari/Firefox or paid API test is claimed. Phase 6 ranking and later recovery/Grok remain outside scope. Actual final results are recorded in `phase-status.md`.
