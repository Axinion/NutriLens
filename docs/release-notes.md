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
