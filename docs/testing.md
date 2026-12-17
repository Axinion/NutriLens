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
