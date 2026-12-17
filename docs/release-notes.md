# 0.1.0 — Phase 0 and Phase 1 foundation

- Independent local project, pinned open-source dependency tree, strict TypeScript/Vite toolchain, testing and documentation.
- Read-only review of all six referenced trackers at pinned commits; clean implementation chosen. No tracker code or food catalog copied.
- Responsive Today/Diary/Food Search/Insights/Coach/Recipes/Settings routes, with real shell interactions and honest feature prerequisites.
- Optional account-free onboarding, saved validated preferences and manual target settings, light/dark/system themes, calorie visibility, local date navigation, meal disclosures, privacy/add-food/navigation dialogs and explicit preference-reset confirmation.
- Recoverable loading/error states, browser storage failure notices, local-only runtime restrictions, keyboard accessibility and light/dark screenshots.
- Dependency notices and actual runtime license texts included in the static build. No paid API, credentials, cloud dependency, telemetry, service worker, camera, or PWA integration.

This release does not implement a nutrition tracker backend or local food database. Catalog, persistence, food details, search and custom foods are Phase 2; diary logging, calculations and later features remain pending. No invented nutrition values are shipped. Do not rely on this shell for personal diary records.

See `phase-status.md` for exact validation commands, results and known limitations. The working name is NutriLens; there is no public deployment.
