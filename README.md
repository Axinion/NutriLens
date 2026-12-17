# NutriLens

A personal, noncommercial, localhost-only nutrition website. **Phase 2 is implemented:** versioned local persistence, source-verified USDA packs, offline food search, portions and custom label foods. Diary logging and daily intake calculations are Phase 3 and have not been started. No sample meals, invented nutrition values, paid API, account, cloud sync, analytics, camera or service worker.

## Run locally

Use Node 26 LTS and npm 11 (validated with Node 26.11.1 / npm 11.20.0). Exact free open-source dependencies are pinned in `package-lock.json`.

```sh
cd /Users/mihirpandya/Documents/ChatGPT/Projects/NutriLens
npm ci
npm run dev
```

Open **http://localhost:5173**. Dev and production preview bind only localhost, use strict port 5173, and fail if that port is occupied. Use the same browser profile and origin for saved data. Keep the local server running even when internet is disconnected. Open the HTTP address, not `index.html` through `file://`.

1. Complete or skip optional setup; no registration, weight or sex required.
2. Open Food Search and install **USDA everyday foods**: 8,227 foods, 0.68 MB compressed.
3. Optionally install **USDA prepared foods** from Settings: 5,431 additional foods, 0.45 MB compressed.
4. Search names or aliases; filter source/category/brand/favorites; inspect source and missing fields. Preview grams or a documented portion.
5. Create custom foods only from a real label with an explicit basis. Unknown fields stay blank; a volume label requires a documented gram equivalent. Custom foods are clearly marked as user-entered.

Packs and runtime assets are already committed locally; installation in the app reads localhost files, not USDA's website. Food favorites and recently viewed records are local. Dietary notes do not establish allergy safety; diet/allergy filters arrive with later evidence-based recommendations. Portion previews do not log food.

Browser clearing/private mode/eviction can remove saved data. Request persistent storage in Settings where supported, retain original labels, and use the same origin/profile. Full backup/restore is a later phase; there is no cloud recovery copy.

## Checks and production preview

```sh
npm run check
npm run test:etl
npm run test:e2e
npm run catalog:verify
npm run catalog:rebuild:verify
npm run licenses
npm run preview
```

`npm run check` runs formatting, lint, strict typecheck, 66 unit/component/integration tests and build. Build also verifies every bundled catalog hash, byte count, nutrient basis and provenance, and retains dependency licenses. Python 3.11+ is needed only for ETL tests and raw-source rebuild checks; the normal app/build uses bundled packs without downloading data.

For browser setup, `npx playwright install chromium` downloads the free browser once. On this Mac the installed Chrome was used with `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`. The runner starts a localhost dev server if needed and can also exercise an already running production preview. Stop the dev server before `npm run preview`; both use the same fixed origin. `dist` is static output and needs a local HTTP server, not `file://`.

`catalog:rebuild:verify` needs the acquired raw archives and their metadata sidecars in ignored `data/raw`. [Data documentation](docs/data-sources.md) gives explicit acquisition/rebuild commands, the reviewed source lock, schema caveats and deterministic verification. No npm install/build step downloads raw datasets.

## Documentation

- [Phase gates, actual check results and known limitations](docs/phase-status.md)
- [Architecture decisions](docs/architecture.md)
- [USDA releases, source caveats and reproducible ETL](docs/data-sources.md)
- [Exact acquired source audit](docs/usda-source-audit.json)
- [Current data dictionary](docs/data-dictionary.md)
- [Design system](docs/design-system.md)
- [Browser and test instructions](docs/testing.md)
- [Measured local search/import performance](docs/catalog-performance.json)
- [Privacy and browser storage](docs/privacy.md)
- [Pinned reference repository research](docs/repository-review.md)
- [Third-party licenses](THIRD_PARTY_NOTICES.md)
- [Release notes](docs/release-notes.md)
- [Primary specification](IMPLEMENTATION_PLAN.md)

Screenshots: [desktop search](docs/screenshots/search-desktop.png), [mobile search](docs/screenshots/search-mobile.png), [food details](docs/screenshots/food-detail-desktop.png), [Today](docs/screenshots/today-desktop.png).

Code repository: [Axinion/NutriLens](https://github.com/Axinion/NutriLens). Public source publishing does not deploy or expose the localhost application. Phase 3 requires a new instruction.

## Future coach decision

The user-amended Phase 8 plan uses an optional **Grok API** with a key supplied when that phase is reached, replacing Ollama because the current PC cannot support local inference. Deterministic templates remain the default, and the core stays offline-capable without an API key. Grok will require internet, explicit opt-in and disclosure of potential charges/off-device processing; credentials will stay in a localhost-only server adapter. This is a future plan, not an implemented feature or authorization to start Phase 8.
