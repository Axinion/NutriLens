# NutriLens

A personal, noncommercial, localhost-only nutrition website. **Local release 0.9.0 completes Phase 9 QA.** Optional Grok fact explanations require explicit preview/consent, server-only credentials and usage guards. Deterministic Coach remains the default. The verified USDA catalog, diary, recipes, meal templates, nutrition insights, recommendations and JSON/CSV recovery work without internet while the localhost server runs. Unknown nutrition stays unknown; historical snapshots stay intact. No required paid API, account, telemetry, camera or service worker. Optional Grok requires internet and may incur charges; see [private setup and data handling](docs/grok.md).

## Run locally

Use Node 26 LTS and npm 11 (validated with Node 26.11.1 / npm 11.20.0). Exact free open-source dependencies are pinned in `package-lock.json`.

```sh
git clone https://github.com/Axinion/NutriLens.git
cd NutriLens
npm ci
npm run dev
```

Open **http://localhost:5173**. Dev and production preview bind only localhost, use strict port 5173, and fail if that port is occupied. Use the same browser profile and origin for saved data. Keep the local server running even when internet is disconnected. Open the HTTP address, not `index.html` through `file://`.

1. Complete or skip optional setup; no registration, weight or sex required.
2. Open Food Search and install **USDA everyday foods**: 8,227 foods, 0.68 MB compressed.
3. Optionally install **USDA prepared foods** from Settings: 5,431 additional foods, 0.45 MB compressed.
4. Search names or aliases; filter source/category/brand/favorites; inspect source and missing fields. Preview grams or a documented portion.
5. Create custom foods only from a real label with an explicit basis. Unknown fields stay blank; a volume label requires a documented gram equivalent. Custom foods are clearly marked as user-entered.
6. Choose a day in Today/Diary, select Add food (or Log this food from details), choose a food, meal and quantity, then confirm. An unsaved preview never creates an entry.
7. Edit or delete an entry, use Undo for the last diary change, or copy a meal/day after choosing the destination date and reviewing the appended entries. Undo is available in the current tab until a later diary change or reload; it reopens affected days for review.
8. Mark a recorded day complete when you choose. Adding, editing, deleting, copying or undoing reopens affected days as partial. Empty days stay unlogged; missing data never becomes zero.
9. Set optional targets in Settings. Simple macro targets apply from today; the target-history editor supports explicit effective dates, intake aims, upper limits and ranges. Optional reviewed calcium/vitamin D references require general-adult 19–50 context. Hide calories or disable comparisons at any time.
10. Open Recipes, add local ingredients with measured gram weights, enter the final cooked yield and optionally a serving count. Unmatched ingredients can be recorded explicitly with unknown nutrition. Review whole-recipe, per-100g and per-serving values before saving. Each edit creates a new version; earlier logged portions keep their original values.
11. Log a recipe by grams or a defined serving. Create meal templates from foods and recipes, or save a recorded meal/day as a template from Diary. Preview a multiplier, date and meal before confirming a template or recent meal log. Saving a recipe/template alone never logs intake. Deleting a library item preserves existing diary and template snapshots.

12. Open Insights. Choose a nutrient and daily/7-day/30-day/custom dates (up to 366 days), or the selected diary week. Set Monday/Sunday week start in Settings. Completed days with entries enter averages; partial days can be shown separately. Review exact daily values, historical targets and coverage in the tables. Macro energy shares appear only when calories are enabled and all three macros have complete data.

13. Open Coach for a logged day you marked complete, with target comparisons enabled. Choose non-energy nutrient goals, additions or an actual diary food to swap. Practical portions use USDA gram equivalents, your measured review, or your last logged amount; swaps require matching category, preparation and documented measure. Review before/after values, check the meal purpose and labels, then explicitly confirm. Logging reopens the day; Undo restores the prior food snapshot.
14. Coach filters can require vegetarian/vegan evidence, reviewed allergen information, ingredient exclusions and favorite foods. USDA catalog diet/allergen fields remain unknown. Use “Review food evidence” or the food-detail link to enter source-backed notes; do not guess from a name. Saved free-text exclusions must be reviewed as explicit terms before ranking. Unknown evidence is excluded when restrictions require it; this cannot establish allergy safety or cross-contact protection.
15. Mark suggestions helpful, dismiss them for a selected day/type, or restore dismissals. “Compare food alternatives” in food details opens a hypothetical same-measure comparison without logging either food. The weekly panel counts only completed, known-data days against their historical targets. No calorie minimization, deficiency diagnosis or compensatory prompt.

Packs and runtime assets are already committed locally; installation in the app reads localhost files, not USDA's website. Food favorites and recently viewed records are local. Dietary notes do not establish allergy safety; Coach applies diet/allergy filters only with explicit source-backed evidence. Only confirmed diary actions save food; portion previews are independent. Entries keep their saved source nutrition through catalog/custom-food changes or removal.

Browser clearing/private mode/eviction can remove saved data. Request persistent storage in Settings where supported, retain original labels, and use the same origin/profile. Use Settings → Backup & recovery to download JSON backups or diary CSV and preview a merge/replace restore. Files contain sensitive, unencrypted data; keep them private. There is no cloud recovery copy. See [recovery instructions](docs/recovery.md).

## Checks and production preview

```sh
npm run check
npm run test:etl
npm run test:e2e
npm run test:setup
npm audit
npm run catalog:verify
npm run catalog:rebuild:verify
npm run licenses
npm run preview
```

`npm run check` runs formatting, lint, strict typecheck, unit/component/integration tests and build. See the phase report for actual counts and results. Build also verifies every bundled catalog hash, byte count, nutrient basis and provenance, and retains dependency licenses. Python 3.11+ is needed only for ETL tests and raw-source rebuild checks; the normal app/build uses bundled packs without downloading data.

For browser setup, `npx playwright install chromium` downloads the free browser once. On this Mac the installed Chrome was used with `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`. The runner starts a localhost dev server if needed and can also exercise an already running production preview. Stop the dev server before `npm run preview`; both use the same fixed origin. `dist` is static output and needs a local HTTP server, not `file://`.

`npm run test:setup` validates a disposable copy of tracked and unignored source files: clean lockfile install, all `check` gates and static output, without private configuration, existing `node_modules`, raw archives or browser data. Use `npm run test:setup -- --offline` only when the dependency cache already exists; this is not a fresh operating-system test. Stop the local server before `PLAYWRIGHT_CHANNEL=chrome npm run test:restart`, which starts/stops its own preview and disposable browser profile. See [release verification](docs/local-release.md).

`catalog:rebuild:verify` needs the acquired raw archives and their metadata sidecars in ignored `data/raw`. [Data documentation](docs/data-sources.md) gives explicit acquisition/rebuild commands, the reviewed source lock, schema caveats and deterministic verification. No npm install/build step downloads raw datasets.

## Documentation

- [Phase gates, actual check results and known limitations](docs/phase-status.md)
- [Architecture decisions](docs/architecture.md)
- [USDA releases, source caveats and reproducible ETL](docs/data-sources.md)
- [Exact acquired source audit](docs/usda-source-audit.json)
- [Current data dictionary](docs/data-dictionary.md)
- [Design system](docs/design-system.md)
- [Browser and test instructions](docs/testing.md)
- [Local release checks, measurements and demo](docs/local-release.md)
- [Latest measured local search/import performance](docs/catalog-performance-phase9.json)
- [Privacy and browser storage](docs/privacy.md)
- [Reviewed optional adult reference targets](docs/reference-targets.md)
- [Pinned reference repository research](docs/repository-review.md)
- [Third-party licenses](THIRD_PARTY_NOTICES.md)
- [Release notes](docs/release-notes.md)
- [Primary specification](IMPLEMENTATION_PLAN.md)

Screenshots: [release diary](docs/screenshots/release-light-desktop.png), [dark mobile release](docs/screenshots/release-dark-mobile.png), [Grok request preview](docs/screenshots/grok-preview-light-desktop.png), [Grok fact highlights](docs/screenshots/grok-result-dark-mobile.png), [food coach](docs/screenshots/coach-light-desktop.png), [mobile coach](docs/screenshots/coach-dark-mobile.png), [nutrition insights](docs/screenshots/insights-light-desktop.png), [dark mobile insights](docs/screenshots/insights-dark-mobile.png), [recipe library](docs/screenshots/recipes-desktop.png), [recipe editor](docs/screenshots/recipe-editor-desktop.png), [mobile recipes](docs/screenshots/recipes-mobile.png), [logged diary](docs/screenshots/diary-desktop.png), [logged dark dashboard](docs/screenshots/dashboard-logged-dark-desktop.png), [desktop search](docs/screenshots/search-desktop.png), [mobile search](docs/screenshots/search-mobile.png).

Code repository: [Axinion/NutriLens](https://github.com/Axinion/NutriLens). Public source publishing does not deploy or expose the localhost application. Phases 0–9 are implemented. Stop before Phase 10; the supplied plan defines no Phase 10. No deployment is authorized.

## Optional Grok coach

The user-amended Phase 8 implementation uses optional **Grok API** fact selection instead of Ollama. No local model hardware is required. The default coach uses local templates and deterministic arithmetic/ranking. Set up a private server-only key only if you want remote explanations; review selected outgoing facts and possible charges on every request. Nothing contacts the provider in the background. No real key or billable provider request is required for tests. See [Grok setup, model/price review, limits and privacy](docs/grok.md).
