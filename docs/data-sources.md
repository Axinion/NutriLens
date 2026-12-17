# Food data plan and provenance

No food dataset is downloaded or shipped in Phase 0 or Phase 1. No nutrition values are fabricated. The application explains that a local catalog is not yet installed; food search and diary writes are deferred.

Primary source for Phase 2: [USDA FoodData Central](https://fdc.nal.usda.gov/), with separate [official CSV downloads](https://fdc.nal.usda.gov/download-datasets/). The download page was reviewed during discovery; it lists Foundation October 2026 v2 (CSV correction dated November 19), SR Legacy April 2018, and FNDDS 2021–2023. Verify again when acquisition is authorized. USDA describes its data as public domain/CC0; retain publisher attribution and record release, exact URL, retrieval date, checksum, schema, and record-level provenance in generated packs.

Use Python standard-library streaming CSV/SQLite ETL with archive path/size limits, validated nutrient ID/unit metadata, missing-value preservation, finite/nonnegative checks, explicit gram equivalence, deterministic chunks and manifest hashes, and rejected-record reports. No install/build step downloads large data. Raw archives stay outside Git. Cross-check known records against source files before exposing them.

FoodData Central source energy takes precedence according to a documented deterministic rule; never treat kJ as kcal or invent density. Preserve total/added sugars and sodium/salt distinctions. Sum unrounded values, display known subtotals and nutrient coverage, and snapshot entries once logging exists.

Open Food Facts and its mixed-source catalogs are deferred. IFCT 2017 has no established redistribution permission for this project. Do not ship it. Regional recipes will use user-measured ingredients and cooked yield in Phase 4. No source API or remote lookup will be used at runtime.
