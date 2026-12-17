# Referenced repository review

Reviewed December 16, 2026 (America/Chicago), through read-only GitHub connector access before application bootstrap. No repository was cloned, installed, executed, or security-audited. Reviewed pinned READMEs, actual license files, dependency manifests, tree structure and selected implementation files. The five latest open issue/PR records were sampled for each project; this is not a full issue audit. Issue state is a time-of-review snapshot, independent of pinned code.

Decision: clean implementation. None of these six projects contributes copied code, assets, branding or compiled food data. MIT candidates would require removing substantial out-of-scope behavior; GPL/AGPL candidates introduce license obligations and architectural mismatch. This records technical fit, not a finding that their advertised features work or fail.

## LowCarbCheck/openplate

Pinned commit: [d6c1a99b3a09fdbf406064379e349871f62b9581](https://github.com/LowCarbCheck/openplate/tree/d6c1a99b3a09fdbf406064379e349871f62b9581).

License: MIT (root and apps/app). Actual file: [LICENSE](https://github.com/LowCarbCheck/openplate/blob/d6c1a99b3a09fdbf406064379e349871f62b9581/LICENSE).

React Router monorepo; browser-local diary but AI-provider and managed-account services. Food matching proxies a LowCarbCheck catalog with operator keys/rate limits. Requires removal of AI, sync, PWA and server features.

Decision: No code reuse. Its privacy/storage patterns are conceptual references only.

Reviewed files:

- [README.md](https://github.com/LowCarbCheck/openplate/blob/d6c1a99b3a09fdbf406064379e349871f62b9581/README.md)
- [LICENSE](https://github.com/LowCarbCheck/openplate/blob/d6c1a99b3a09fdbf406064379e349871f62b9581/LICENSE)
- [apps/app/LICENSE](https://github.com/LowCarbCheck/openplate/blob/d6c1a99b3a09fdbf406064379e349871f62b9581/apps/app/LICENSE)
- [apps/app/package.json](https://github.com/LowCarbCheck/openplate/blob/d6c1a99b3a09fdbf406064379e349871f62b9581/apps/app/package.json)
- [apps/app/app/routes/api.food-matches.ts](https://github.com/LowCarbCheck/openplate/blob/d6c1a99b3a09fdbf406064379e349871f62b9581/apps/app/app/routes/api.food-matches.ts)

Recent issue/PR sample:

- [#23: build(deps): bump the actions group across 1 directory with 10 updates](https://github.com/LowCarbCheck/openplate/pull/23)
- [#2: feat: add ModelRunner as a BYOK vision provider](https://github.com/LowCarbCheck/openplate/pull/2)

## NathanP278/openCalory

Pinned commit: [ab380b68647dd0edd50ccd6802307b37a0c3cbd9](https://github.com/NathanP278/openCalory/tree/ab380b68647dd0edd50ccd6802307b37a0c3cbd9).

License: MIT code; ODbL-1.0 compiled catalog. Actual file: [LICENSE](https://github.com/NathanP278/openCalory/blob/ab380b68647dd0edd50ccd6802307b37a0c3cbd9/LICENSE).

Next.js, Dexie, OPFS SQLite/Rust-WASM. Dexie attaches cloud-sync middleware; USDA route performs external API calls. Dependencies include Vercel analytics and barcode features. Compiled catalog mixes sources and licenses.

Decision: No code or catalog reuse. Use independently acquired USDA CSVs.

Reviewed files:

- [README.md](https://github.com/NathanP278/openCalory/blob/ab380b68647dd0edd50ccd6802307b37a0c3cbd9/README.md)
- [LICENSE](https://github.com/NathanP278/openCalory/blob/ab380b68647dd0edd50ccd6802307b37a0c3cbd9/LICENSE)
- [DATA_LICENSES.md](https://github.com/NathanP278/openCalory/blob/ab380b68647dd0edd50ccd6802307b37a0c3cbd9/DATA_LICENSES.md)
- [package.json](https://github.com/NathanP278/openCalory/blob/ab380b68647dd0edd50ccd6802307b37a0c3cbd9/package.json)
- [src/app/api/usda/[...path]/route.ts](https://github.com/NathanP278/openCalory/blob/ab380b68647dd0edd50ccd6802307b37a0c3cbd9/src/app/api/usda/[...path]/route.ts)

Recent issue/PR sample:

- [#14: docs: add Deploy on Railway option](https://github.com/NathanP278/openCalory/pull/14)

## simonoppowa/OpenNutriTracker

Pinned commit: [5048a9b57f4ab08b17699af556c280f7f058e07c](https://github.com/simonoppowa/OpenNutriTracker/tree/5048a9b57f4ab08b17699af556c280f7f058e07c).

License: GPL-3.0. Actual file: [LICENSE](https://github.com/simonoppowa/OpenNutriTracker/blob/5048a9b57f4ab08b17699af556c280f7f058e07c/LICENSE).

Flutter/BLoC/Hive with Supabase and external food lookups. Dependencies include Sentry, camera, AI and in-app purchase packages. Recipe conversion assumes 1ml≈1g for liquids, which conflicts with our documented-density requirement.

Decision: UX/domain reference only. No source/assets copied.

Reviewed files:

- [README.md](https://github.com/simonoppowa/OpenNutriTracker/blob/5048a9b57f4ab08b17699af556c280f7f058e07c/README.md)
- [LICENSE](https://github.com/simonoppowa/OpenNutriTracker/blob/5048a9b57f4ab08b17699af556c280f7f058e07c/LICENSE)
- [pubspec.yaml](https://github.com/simonoppowa/OpenNutriTracker/blob/5048a9b57f4ab08b17699af556c280f7f058e07c/pubspec.yaml)
- [lib/core/domain/usecase/compute_recipe_nutrition_usecase.dart](https://github.com/simonoppowa/OpenNutriTracker/blob/5048a9b57f4ab08b17699af556c280f7f058e07c/lib/core/domain/usecase/compute_recipe_nutrition_usecase.dart)

Recent issue/PR sample:

- [#1719: chore(deps): bump the pub group across 1 directory with 22 updates](https://github.com/simonoppowa/OpenNutriTracker/pull/1719)
- [#1718: feat: choose and edit when a food was eaten](https://github.com/simonoppowa/OpenNutriTracker/pull/1718)
- [#1717: chore(deps): bump the ios-bundler group across 1 directory with 2 updates](https://github.com/simonoppowa/OpenNutriTracker/pull/1717)
- [#1716: [Feature]: Add watt hours (Wh) as an energy unit](https://github.com/simonoppowa/OpenNutriTracker/issues/1716)
- [#1715: feat(fasting): add body stages, plans, journal, history, and bottom nav tab](https://github.com/simonoppowa/OpenNutriTracker/pull/1715)

## wger-project/wger

Pinned commit: [44761f131632771281559471d0d62094585e0e2f](https://github.com/wger-project/wger/tree/44761f131632771281559471d0d62094585e0e2f).

License: AGPL-3.0-or-later code; entry-specific data licenses. Actual file: [LICENSE.txt](https://github.com/wger-project/wger/blob/44761f131632771281559471d0d62094585e0e2f/LICENSE.txt).

Django/server architecture with requests/Open Food Facts integration. Ingredient model includes provider/license data, per-100g fields and nullable nutrients; server dependencies exceed this release.

Decision: Design reference only. No source/data copied.

Reviewed files:

- [README.md](https://github.com/wger-project/wger/blob/44761f131632771281559471d0d62094585e0e2f/README.md)
- [LICENSE.txt](https://github.com/wger-project/wger/blob/44761f131632771281559471d0d62094585e0e2f/LICENSE.txt)
- [pyproject.toml](https://github.com/wger-project/wger/blob/44761f131632771281559471d0d62094585e0e2f/pyproject.toml)
- [wger/nutrition/models/ingredient.py](https://github.com/wger-project/wger/blob/44761f131632771281559471d0d62094585e0e2f/wger/nutrition/models/ingredient.py)

Recent issue/PR sample:

- [#2639: Bump vite from 8.3.6 to 8.4.4](https://github.com/wger-project/wger/pull/2639)
- [#2638: Routine list ordering buries the current week under future routines; API supports `?ordering=start` but the UI never uses it](https://github.com/wger-project/wger/issues/2638)
- [#2637: Bump django from 6.0.10 to 6.0.11](https://github.com/wger-project/wger/pull/2637)
- [#2636: Bump django-debug-toolbar from 8.0.0 to 9.0.0](https://github.com/wger-project/wger/pull/2636)
- [#2635: Add language and language__in filters to ExerciseFilterSet](https://github.com/wger-project/wger/pull/2635)

## pkirilin/food-diary

Pinned commit: [36197b69b6d908a5c4d0cbc3e3fa69a3539f6c07](https://github.com/pkirilin/food-diary/tree/36197b69b6d908a5c4d0cbc3e3fa69a3539f6c07).

License: AGPL-3.0. Actual file: [LICENSE](https://github.com/pkirilin/food-diary/blob/36197b69b6d908a5c4d0cbc3e3fa69a3539f6c07/LICENSE).

React/MUI client plus .NET API; repository interfaces wired into backend dependency injection. Google sign-in required by documented setup; frontend includes react-ga4 and PWA dependencies.

Decision: No source/assets copied. Not a local-only foundation.

Reviewed files:

- [README.md](https://github.com/pkirilin/food-diary/blob/36197b69b6d908a5c4d0cbc3e3fa69a3539f6c07/README.md)
- [LICENSE](https://github.com/pkirilin/food-diary/blob/36197b69b6d908a5c4d0cbc3e3fa69a3539f6c07/LICENSE)
- [src/frontend/package.json](https://github.com/pkirilin/food-diary/blob/36197b69b6d908a5c4d0cbc3e3fa69a3539f6c07/src/frontend/package.json)

Recent issue/PR sample:

- [#250: Bump terser from 5.31.0 to 5.51.4 in /src/frontend in the npm-security group across 1 directory](https://github.com/pkirilin/food-diary/pull/250)

## TraceApps/nutritrace

Pinned commit: [888c9664cd3a0222a9449cff506264097a2ae9b2](https://github.com/TraceApps/nutritrace/tree/888c9664cd3a0222a9449cff506264097a2ae9b2).

License: AGPL-3.0. Actual file: [LICENSE](https://github.com/TraceApps/nutritrace/blob/888c9664cd3a0222a9449cff506264097a2ae9b2/LICENSE).

Svelte/Vite plus Express/better-sqlite3 and auth. Offline API maintains a server mirror/outbox and synchronizes; external food lookups remain online. Native/PWA/AI scope exceeds this app.

Decision: Offline UX reference only. No source/assets copied.

Reviewed files:

- [README.md](https://github.com/TraceApps/nutritrace/blob/888c9664cd3a0222a9449cff506264097a2ae9b2/README.md)
- [LICENSE](https://github.com/TraceApps/nutritrace/blob/888c9664cd3a0222a9449cff506264097a2ae9b2/LICENSE)
- [LICENSES.md](https://github.com/TraceApps/nutritrace/blob/888c9664cd3a0222a9449cff506264097a2ae9b2/LICENSES.md)
- [package.json](https://github.com/TraceApps/nutritrace/blob/888c9664cd3a0222a9449cff506264097a2ae9b2/package.json)
- [server/package.json](https://github.com/TraceApps/nutritrace/blob/888c9664cd3a0222a9449cff506264097a2ae9b2/server/package.json)
- [src/lib/offline-api.js](https://github.com/TraceApps/nutritrace/blob/888c9664cd3a0222a9449cff506264097a2ae9b2/src/lib/offline-api.js)

Recent issue/PR sample:

- [#368: [Bug] UI - Bottom menu bar shows on forgot passwordt page.](https://github.com/TraceApps/nutritrace/issues/368)
- [#367: Adding a recipe from CookTrace to the diary adds it, rather than opening the import](https://github.com/TraceApps/nutritrace/pull/367)
- [#366: Tandoor as a recipe source: search it on the Recipes tab, import a recipe with its ingredients and their nutrition](https://github.com/TraceApps/nutritrace/pull/366)
- [#365: [Feature] Support for FRIDA import](https://github.com/TraceApps/nutritrace/issues/365)
- [#364: [Bug] Android: OIDC sign-in never returns to the app; the redirect to nutritrace://oidc-callback is dropped (Brave)](https://github.com/TraceApps/nutritrace/issues/364)

## Additional findings

`src/lib/db/opencalory-db.ts` in openCalory attaches `createCentralSyncMiddleware`; `lib/core/utils/ont_http_client.dart` in OpenNutriTracker adds an app User-Agent to HTTP; `src/backend/src/FoodDiary.API/Extensions/ServiceCollectionExtensions.cs` in food-diary wires API repository services. These additional pinned files were reviewed to confirm the architecture conclusions.

## UI primitive provenance

The official shadcn/ui new-york button and dialog registry sources and actual MIT license were inspected. Adapted local button/dialog primitives retain the shadcn notice in `THIRD_PARTY_NOTICES.md`. Snapshot reference: [shadcn-ui/ui a934a52d241f9c6648a153680ea52bd13eb924a1](https://github.com/shadcn-ui/ui/tree/a934a52d241f9c6648a153680ea52bd13eb924a1). Registry URLs: https://ui.shadcn.com/r/styles/new-york/button.json and https://ui.shadcn.com/r/styles/new-york/dialog.json. The registry is a mutable endpoint; our adapted source is committed locally and attributed. No shadcn CLI or registry network request is needed at runtime.
