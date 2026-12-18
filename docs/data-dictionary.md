# Data dictionary — Phase 4 recipes, templates, diary and targets

The following fields document the Phase 1 legacy preference format. Only preferences persisted in that release. At that time no food/diary/goal-history database existed. Version 3 and 4 entities are documented below; recommendations remain future contracts.

Storage key: `nutrilens.preferences.v1`, at the fixed `http://localhost:5173` origin. Zod validates the complete supported record. Reads are bounded to 16,384 characters; unknown versions or malformed data are preserved and block overwrites until explicit preference reset.

| Field          | Representation and meaning                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| schemaVersion  | Literal 1                                                                                                                                            |
| onboarded      | Boolean indicating optional setup completed or skipped                                                                                               |
| theme          | light, dark, or system                                                                                                                               |
| units          | metric or imperial; future portion-display preference                                                                                                |
| showCalories   | Boolean, default false                                                                                                                               |
| diet           | no-preference, vegetarian, or vegan; future filter preference, not an evidence assertion                                                             |
| exclusions     | Optional free text, at most 500 characters, default empty; no current food safety/filter function                                                    |
| targetsEnabled | Boolean, default false; all targets may be disabled without erasing saved values                                                                     |
| targets        | protein/carbs/fat/fiber in g and energy in kcal; positive finite optional numbers or null; input cap is a validation bound, not a recommended intake |

Targets have no automatic defaults and do not prescribe intake. Null means unset. Phase 1 target settings are not historical goal revisions; the effective-date model must precede diary comparisons in Phase 3.

Selected view date is validated `YYYY-MM-DD`, limited to 1900–2100, kept in React state and shared between Today and Diary. Date arithmetic uses local calendar components; formatting never derives a local day from UTC string slicing. No intake is inferred from date selection or an empty screen.

Storage failures retain in-memory preferences and show a visible notice. Retry is available for write failure. Reset requires confirmation and removes only this key. Cross-tab storage events update the preference provider; a form already being edited remains a local draft until saved or reopened.

See `architecture.md` for the transactional migration plan into Dexie when Phase 2 is authorized.

## Phase 2 database and catalog entities

The preceding section describes the retained Phase 1 import format. Ongoing preferences now live in IndexedDB database `nutrilens-local`, schema version 2; the old localStorage key is consumed only during supported migration. Version 1 contains preferences and is retained as a tested migration baseline.

| Table/entity       | Current fields and behavior                                                                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| preferences        | Single `user` record with validated Phase 1 value and UTC updatedAt; no weight/sex requirement                                                                                                                          |
| foods              | Namespaced provider ID, sourceId, dataset, release, name, aliases, brand, category, preparation, per100g nutrient vector, known source portions, provenance, unknown evidence, assigned packId or null for custom foods |
| catalogs           | Pack ID/version, installedAt UTC, count, validated complete manifest                                                                                                                                                    |
| foodUsage          | Food ID, favorite boolean, lastViewedAt, optional usualGrams; no inferred logged intake                                                                                                                                 |
| entrySnapshots     | Storage contract only: UUID/date/meal/food ID/name/grams/nutrients/sourceVersion. No production diary write repository or UI until Phase 3                                                                              |
| Food originalLabel | Custom foods only: per100g/perServing/per100ml basis, documented basisGrams and original canonical-unit label values; serving values can exceed per100g limits before normalization                                     |
| Manifest           | Schema 1, source records, supported nutrient registry, count/byte totals, version, CC0 attribution, safe chunk paths and compressed/decoded SHA-256 hashes                                                              |

Canonical nutrient keys are verified USDA FDC IDs from `src/data/nutrient-registry.json`; display units are registry-controlled. All 16 fields are number or null, including unavailable energy. Source nutrient identifiers are separately preserved to distinguish the FNDDS legacy-number namespace. Preparation and alias labels never imply dietary/allergen evidence.

Indexes: food primary ID, packId/provider, unique compound provider+sourceId, dataset/category/brand; foodUsage primary foodId and lastViewedAt; snapshots localDate and compound localDate+meal. Nutrition values are not blindly indexed. Atomic source-pack writes/removal and custom edits preserve historical snapshots.

## Phase 3 schema additions (retained)

IndexedDB version 3 preserves all prior tables and adds:

| Entity                    | Fields and behavior                                                                                                                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| diaryEntries              | UUID `id`, UUID `revision`, schemaVersion 1, explicit localDate (1900–2100), breakfast/lunch/dinner/snacks, originalTimezone, foodId/name, full immutable Food snapshot, grams, nullable documented portion snapshot (id/label/grams/quantity), scaled nutrient snapshot, sourceVersion, UTC createdAt/updatedAt |
| dayStatuses               | localDate primary key, unlogged/partial/complete, UTC updatedAt; a day with no entries is unlogged, changes reopen completion                                                                                                                                                                                    |
| goalProfiles              | UUID, unique monotonic sequence, effectiveFrom local day, UTC createdAt, per-nutrient goals, nullable supported reference context; append-only revisions                                                                                                                                                         |
| NutrientGoal              | minimum/maximum/range, nullable positive min/max, optional separate UL, manual/legacy-preferences/nih-dri source, nullable reference version/URL                                                                                                                                                                 |
| foodUsage additions       | optional actual lastLoggedAt and usualGrams; recently viewed remains distinct from logged                                                                                                                                                                                                                        |
| Undo change (memory only) | before/after validated entry arrays and action label; expected revision checks; last change only, lost on reload                                                                                                                                                                                                 |

Diary indexes: id, localDate, compound localDate+meal, foodId, createdAt. Goal indexes: effectiveFrom and unique sequence. Day status indexes: localDate and status. Nutrition amounts are not indexed. Per-portion amounts have a separate finite bound from per100g values and are validated against the saved source vector and documented gram equivalence. Source values and unknowns are never silently recomputed from a changed catalog.

Selected display day is shared in React context and remembered in sessionStorage for that tab. Entry localDate and original timezone are stored independently of UTC timestamps and remain stable across travel. Copying intentionally selects a new day and records the new entry's current timezone. UI edits use optimistic UUID revisions; immutable original createdAt/timezone and source snapshots persist. A successful edit gets a new revision and UTC updatedAt.

A known subtotal is the sum of recorded known contributions; coverage is logged mass with a known value divided by all logged mass. No entries means null/unknown, never inferred zero intake. Goal comparisons require known nutrient coverage and reflect partial versus completed day state; they are not clinical assessments. Targets are not prescribed. Preference targets are a convenient current-day input, while `goalProfiles` is canonical for historical comparisons.

## Phase 4 schema (version 4, retained)

All prior records/tables are preserved. Dexie version 4 corresponds to native IndexedDB version 40; the migration changes indexes/tables without rewriting existing food diary entries.

| Entity             | Fields and behavior                                                                                                                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| recipes            | UUID id/revision token, name, currentRevisionId, UTC createdAt/updatedAt; current library header                                                                                                                                                                  |
| recipeRevisions    | UUID id/recipeId, positive per-recipe number, calculationVersion 1, UTC createdAt, name, notes (≤4,000 characters), ingredients, finalYieldGrams, nullable servingCount; append-only until explicit library deletion                                              |
| Recipe ingredient  | UUID id, source-matching name, positive grams, full saved Food or null for explicitly unmatched ingredient                                                                                                                                                        |
| Recipe math        | total and per100g complete vectors; knownTotals/knownPer100g; optional complete/known perServing; inputMass, servingGrams and per-nutrient input-mass coverage                                                                                                    |
| Recipe diary entry | schemaVersion 2, all common entry identity/date/meal/timezone/timestamp fields, foodId `recipe:UUID`, foodSnapshot null, recipeId, full recipeSnapshot, sourceVersion equal to revision ID, complete nutrientSnapshot, knownSubtotalSnapshot and coverageSnapshot |
| Recipe portion     | Null for gram entry, or id `recipe-serving:REVISION_UUID`, label `1 recipe serving`, grams = saved yield / serving count, positive quantity; validation checks gram equivalence                                                                                   |
| mealTemplates      | UUID id/revision token, name, 1–100 full validated DiaryEntry snapshots with unique item IDs, UTC createdAt/updatedAt. These are template items, not intake writes                                                                                                |

Indexes: recipes updatedAt; recipeRevisions recipeId and unique compound recipeId+number; mealTemplates updatedAt; diary adds recipeId. Recipe headers and versions commit atomically; template edits use optimistic tokens. Food schemaVersion 1 remains unchanged and is validated alongside recipe schemaVersion 2.

Bounds: 1–100 ingredients, individual/input mass and final yield up to 100,000 g; optional positive serving count up to 1,000, derived serving mass up to 100,000 g; portion mass up to 100,000 g. These are validation limits, not intake suggestions. All calculations use full precision; display rounds. Unknown whole totals remain null; known partial contributions and measured zero are separate. A recipe's input-mass coverage is projected onto its logged cooked mass for daily coverage; it does not measure retention or clinical confidence.

Copying or logging templates appends new diary IDs, revisions, timestamps and current timezone after explicit confirmation. Existing source and recipe snapshots remain unchanged. Library deletion cannot erase template or diary copies. Template edits change future template logs only. Saving a recipe/template never changes day status, food usage or diary records; confirming intake does so through the existing transactional repository and session Undo.

## Phase 5 derived insights (introduced at database version 4)

- `Preferences.weekStart`: `monday` or `sunday`, default Monday for pre-Phase-5 objects. Schema version 1 is backward-compatible; saving preferences persists the field. No goal revision is created for a week-start-only change.
- `InsightRange`: inclusive `start`/`end` local YYYY-MM-DD, valid 1900–2100, at most 366 calendar days. Daily/7/30-day presets and week navigation use calendar arithmetic across DST.
- `InsightDay`: date, derived unlogged/partial/complete status, saved-entry nutrient summary (known vector, mass coverage, mass and count), nullable effective GoalProfile. A complete marker without entries remains unlogged.
- `InsightNutrientSummary`: included completed-day `n`, nullable knownSum, knownDays, fullDays, mass-weighted coverage, nullable average, completeness flag, per-day comparisons, allTargets, nullable mean lower/upper bounds and signed differences. No persisted aggregate or new nutrient source is created.
- Average = sum of known snapshot contributions / all logged completed days, only when every included day has at least one known contribution. An incomplete known subtotal remains explicitly labelled. A wholly nutrient-unknown included day makes the average unavailable; it is never dropped from the denominator.
- Classification is insufficient without enabled targets, a completed logged day, an applicable selected goal, known total and coverage >=0.999999. Otherwise compare unrounded amount with inclusive effective lower/upper bounds. Source UL is distinct from an intake aim. Empty dates are never zero intake.
- Macro shares = summed completed-day grams × factors 4/4/9 ÷ combined weighted sum. Available only with full coverage of all macros on every included day and positive weighted sum, and visible only with calorie display enabled. These estimates do not alter published energy.

All data is derived readonly from immutable logged food/recipe snapshots. Missing sources, later library edits or catalog removal cannot change saved amounts. Range/nutrient/partial controls are temporary view state; week start is persisted locally. The chart/table surface never writes day status or targets.

## Phase 6 current schema (version 5)

All prior tables/indexes/records are preserved. Native IndexedDB version is 50. Canonical Food evidence fields still contain `unknown`; reviews never rewrite USDA or manually entered nutrient values.

| Entity                   | Fields / behavior                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| coachSettings            | `id: user`, optimistic nullable initial/UUID saved revision, additional diet restriction, allergySensitive, excludedTerms, exact acknowledged saved notes, preferredOnly, familiar, sparse per-nutrient weights, tradeoffPenalty, diversityPenalty                                                                                                                                     |
| foodReviews              | primary foodId, UUID revision, complete source Food snapshot, reviewed diet (unknown/vegan/vegetarian/nonvegetarian), allergensKnown/allergens, ingredientsKnown/ingredients, optional measured portion label/grams, reviewed source notes and UTC updatedAt                                                                                                                           |
| recommendationFeedback   | id `DATE:MODE:FOOD_ID`, localDate, addition/swap/compare mode, foodId, helpful/dismissed, UTC updatedAt; indexes localDate, foodId and compound localDate+mode                                                                                                                                                                                                                         |
| Recommendation (derived) | stable mode/food/portion ID, canonical Food, practical portion ID/label/grams/source/quantity/sourceGrams, optional source comparison and actual diary entry, same-field nutrient differences/distance/weight/upper allowance changes, objective IDs, gain/score terms, source and separate evidence state, actual required-field baseline coverage/candidate coverage, ranker version |

Review terms: at most 100 items, each 1–100 characters. Source notes up to 1,000 characters; known evidence or a measured portion requires source notes. Unknown evidence cannot have a hidden known list. Empty reviewed allergen declarations do not establish safety. Reviews match the entire current canonical Food snapshot and become inactive after any source edit/removal. Source removal may leave an inactive local review containing its historical label; review deletion and future recovery/erase-all remain separate actions. No automatic diet/allergen inference, cross-source averaging or nutrition fill-in.

Weights: 0.25–4; tradeoff multiplier 1–5; variety penalty 0–0.1; non-energy nutrient objectives only. Source and usual/measured additions are 0.1–500g; swaps require categorized known preparation and matching documented physical measure, at most four source units. These validation/ranking limits are not portion prescriptions. Full-precision math precedes display rounding. No-goal, disabled, incomplete/unlogged or insufficient-data contexts return neutral guidance and no ranked items.

Context stamps are transient and are not backups or persisted recommendation history. Confirmed swaps retain original entry ID/createdAt/timezone/day/meal, get fresh revision/updatedAt and source snapshots, and are reversible through the existing session Undo. Weekly recurring comparisons use dated goal history and comparable completed-day denominators. Phase 7 backups include these review/filter/feedback entities and all prior personal stores.

## Phase 7 backup contract and maintenance generation

Database version 6 (native IndexedDB 60) adds `maintenance` keyed by `id: state`: UUID generation, merge/replace/delete operation and pendingLegacyCleanup boolean. This technical row is not backed up and contains no personal records. All ordinary writes check its generation in their transaction. Recovery changes it atomically with all personal records, invalidating older open sessions.

Backup format 1/data schema 6 preserves canonical user records without new IDs, rescaling or new goal revisions. SHA-256 covers canonical root payload excluding its checksum. Catalog references retain installed manifests but never install source rows. Recipe relationships and historical unique sequences are validated, while embedded deleted-source snapshots remain independent. See [complete format, limits and merge rules](recovery.md). Emergency format is separate, raw, and intentionally rejected by import. CSV uses distinct complete amount/known subtotal/coverage columns for each canonical nutrient ID and source unit.

## Phase 8 optional explanation contract

No new database stores or persistent online settings. `GrokContext` version 1 is a bounded in-memory projection: mode; explicitly selected USDA candidates with request-local `c0`–`c3` reference, food name, numeric source ID, release and up to eight deterministic `{id,text}` facts; optional selected nutrient `{nutrientId,text}` summary. No dates, raw entries, profile, notes, reviews or custom labels. Preview context is the exact provider input; fixed instructions/schema/model/token/storage controls are separately visible.

Output is only `explanations: [{candidateRef, focusFactIds}]`, one per selected candidate in original order and one to three unique IDs belonging to that candidate. Neither server nor browser accepts free text, extra claims or new candidates. The UI resolves IDs against the approved local facts. A random server capability is never the provider credential and is held only in memory. Usage response contains model, UTC day, attempts/reserved USD and optional numeric input/output token usage. `.local/grok-budget.json` stores only version/day/count/reservation/daily timestamps/rolling-minute timestamps, never context or keys; all server private files stay outside backups.

Backup format v1/data schema v6 now exports appVersion 0.8.0, accepts 0.7.0 and 0.8.0, and rejects unknown versions. All existing nutrition/snapshot/history semantics are unchanged. See [Grok contract and limits](grok.md).

## Phase 9 local release

Backup v1/database v6 is unchanged; exports identify appVersion 0.9.0 and accept supported 0.7.0, 0.8.0 and 0.9.0 files. No new personal entity, production metric, permission, secret or dataset is introduced. Test-only source-copy/browser reports record public catalog counts, anonymous synthetic-session performance, browser storage estimates and build sizes; they never read the user's browser profile.
