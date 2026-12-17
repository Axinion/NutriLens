# Verified local USDA catalog

The Phase 2 application ships real, versioned USDA CSV-derived packs. No food API or external runtime lookup is used. USDA FoodData Central publishes its data as [public domain / CC0](https://fdc.nal.usda.gov/). Attribution: U.S. Department of Agriculture, Agricultural Research Service, Beltsville Human Nutrition Research Center. FoodData Central. Retrieved December 17, 2026. [Official downloads](https://fdc.nal.usda.gov/download-datasets/).

| Pack                           | Records | Compressed bytes | Decoded bytes | Releases                                                         |
| ------------------------------ | ------- | ---------------- | ------------- | ---------------------------------------------------------------- |
| USDA everyday foods            | 8,227   | 683,095          | 10,685,411    | Foundation April 2026: 434 accepted; SR Legacy April 2018: 7,793 |
| USDA prepared foods (optional) | 5,431   | 445,177          | 8,322,068     | FNDDS 2021–2023, CSV export October 2024                         |

Total installed coverage with both packs: 13,658 foods. Packs include full descriptions and preparation distinctions, original gram-equivalent portions, source IDs/releases, archive hashes and retrieval metadata. This is defined USDA coverage, not worldwide coverage. Branded, Open Food Facts, IFCT, barcode, camera and arbitrary custom catalog providers remain deferred. User-entered custom foods are separately identified and not called USDA-verified.

## Source inspection decisions

`usda-source-audit.json` records exact acquired URLs, byte sizes, SHA-256 hashes, CSV table inventory and the decision for every archive. `scripts/usda-sources.json` pins the expected archive checksums. Raw archives and their acquisition sidecars stay in ignored `data/raw/`, never Git.

The advertised October 2026 Foundation CSV archive (SHA-256 `e396b1ffc3ea05d1bdccbcddbfd2a4fcb42f64d37fabdacdd9c35158c4ced817`) lacked `food.csv`, `food_nutrient.csv` and `food_portion.csv`. It is explicitly excluded. The complete April 2026 archive is used instead; its real release is shown on records. Foundation contains sample/input foods as well as food records; only `foundation_food` rows enter the pack. A further 34 0%-moisture/dry-matter analytical records are omitted rather than mislabeled as ordinary edible-weight foods. Their IDs are recorded in the ETL rejection report. See USDA's [Foundation documentation](https://fdc.nal.usda.gov/Foundation_Foods_Documentation/) for dry-matter and missing-nutrient context.

The acquired FNDDS CSV stores legacy nutrient numbers (e.g. 203 protein, 208 kcal, 301 calcium) in a column named `nutrient_id`. Its adapter resolves these through the archive's `nutrient.csv` `nutrient_nbr` field and requires an unambiguous match. Foundation and SR use FDC nutrient IDs (1003 protein, 1008 kcal, 1087 calcium). The adapters fail on an unexpected namespace. Original nutrient IDs remain in each record's provenance.

## Normalization and safeguards

The shared registry is `src/data/nutrient-registry.json`. Identity, nutrient numbers, units and accepted metadata names are verified against source reference tables. Canonical values are per 100 g edible portion, in g/mg/mcg/kcal. Published energy precedence: 1008, then 2048 (specific Atwater), then 2047 (general Atwater), then 1062 kJ divided by 4.184. There is no 4/4/9 estimate or IU conversion. Total sugars, added sugars, sodium and saturated fat remain separate fields.

Streaming CSV parsing joins only selected food IDs in bounded dictionaries. ZIP paths, duplicate table names, symlinks, decompression size/ratio, headers, row shape, finite/nonnegative values, nutrient bounds and gram portions are validated. Conflicting nutrient rows remain unknown, not overwritten. Invalid/missing gram equivalents are omitted from selectable portions; no liquid density is invented. Distinct raw/cooked, dry/prepared and salted/unsalted source records are not merged or averaged.

All 16 tracked nutrients are explicit numbers or null; a measured zero remains zero. The rejection/missing-field report is generated at `public/catalog/etl-report.json`. Source data can have missing or inconsistent fields; the report explains omissions instead of silently repairing values. Six independently extracted raw-source fixture records are checked by Python and TypeScript tests. No nutrition fixture is invented for production.

Basic name aliases are narrow replacements with the entire preparation description retained: chickpeas → chana and eggplant → brinjal. Their meaning is specified in Revision 2; alias search does not assert diet/allergen suitability. Broader international alias packs remain deferred.

## Acquisition and reproducible build

Use Python 3.11+ and the project root. Network is required only for this explicit setup download, with a 300 MiB limit per source and pinned expected hashes:

```sh
python3 scripts/acquire_usda.py --output data/raw
python3 scripts/usda_etl.py \
  --archive foundation=data/raw/FoodData_Central_foundation_food_csv_2026-04-30.zip \
  --archive sr-legacy=data/raw/FoodData_Central_sr_legacy_food_csv_2018-04.zip \
  --archive fndds=data/raw/FoodData_Central_survey_food_csv_2024-10-31.zip \
  --output public/catalog \
  --trusted-index src/data/catalog-index.json
python3 -m unittest discover -s scripts/tests -v
```

Each local archive needs the matching `.zip.source.json` acquisition sidecar. Keep that file with manually moved archives. Reruns with identical archives, sidecars, registry and ETL version produce identical JSON, gzip chunks and hashes. Retrieval timestamps are factual acquisition metadata, not fabricated constants; a new acquisition can legitimately change that provenance. The setup downloader also acquires the excluded October archive and supporting metadata for reproducible source inspection; neither contributes food values.

Install/build commands do not download data. Generated packs, manifests and reports are committed, so a fresh code checkout already has the local assets. `public/catalog/index.json` contains the trusted manifest hashes; importing a file with a matching name is insufficient unless its contents match that pinned hash. Browser pack updates are explicit remove/reinstall operations; source removal preserves custom foods and historical snapshots.

## Browser import integrity

Install in Food Search or Settings from the local server, or select exactly one bundled manifest and all matching `.json.gz` chunks from disk. Arbitrary user-authored catalog packs are not accepted in this release. Size limits, source/version consistency, duplicates, units, schema and hashes are validated before a single Dexie transaction commits.

For local files and raw HTTP gzip payloads, both compressed and decoded hashes are checked. Vite serves `.json.gz` with HTTP `Content-Encoding: gzip`; Fetch transparently decodes it. In that case the importer bounds and verifies the pinned decoded bytes/hash and checks the declared compressed Content-Length when present. No unverified decoded content is accepted. Failed reads, parsing, hashes, quota errors or transaction failure preserve the previous catalog.
