# Data dictionary — Phase 2 local catalog

The following fields document the Phase 1 legacy preference format. Only preferences persisted in that release. There is no food, diary, recipe, goal-history, recommendation, or catalog database yet. Future entities in the primary specification remain design contracts until their authorized phase.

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
