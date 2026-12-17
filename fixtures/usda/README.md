# Verified USDA fixtures

`foods.json` contains six real records selected from the generated USDA packs. These are test fixtures with actual source provenance, not invented food values. `source-records.json` contains independently extracted original `food.csv` and selected `food_nutrient.csv` rows from the acquired archives. Check release and SHA-256 in the pack manifests and the ETL report.

Banana (`173944`) cross-check: 89 kcal, 1.09 g protein, 2.6 g fiber and 1 mg sodium per 100 g. FNDDS Milk NFS (`2705384`) uses legacy nutrient numbers: 208 energy, 203 protein, 291 fiber, 307 sodium; the source values are 52 kcal, 3.33 g protein, 0 g fiber and 39 mg sodium. Tests verify known zero separately from unavailable nutrients.

Malformed CSV/ZIP cases and future entry snapshots constructed inside test files are explicitly synthetic validation cases; they are not bundled in the production catalog. No raw USDA archive is committed.
