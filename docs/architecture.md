# Architecture and decisions

## ADR 001: Clean React application

Use React, strict TypeScript, Vite, React Router, Tailwind CSS, small shadcn/ui-style primitives over Radix, and Lucide. Use npm with exact direct versions and a lockfile. System fonts and bundled original SVG artwork keep runtime assets local.

The [repository review](repository-review.md) precedes this decision. Both MIT candidates carry substantial runtime scope that would have to be removed, while the other four are GPL/AGPL. No tracker source, assets, or compiled food catalog is reused. Copying a mixed-source catalog would also obscure provenance and redistribution obligations. Build the narrower specification directly.

## ADR 002: Loopback origin and no required backend

Serve only at `http://localhost:5173`; both Vite dev and preview bind `localhost` with `strictPort: true`. No backend, auth, secrets, proxy, service worker, PWA, external fonts, analytics, or cloud integration. CSP restricts runtime resources and connections to this origin (and its local development WebSocket). Offline means internet disconnected while the local server is running, not server-independent installation.

## ADR 003: Phased boundaries

Phase 0 establishes a tested bootstrap. Phase 1 delivers real shell interactions, navigation, preference storage and honest empty states. Feature availability pages communicate prerequisites; they do not expose pretend searches, recipe editors, charts, or logging buttons. User-entered targets are optional settings, never prescribed or compared with imaginary intake.

Dexie, MiniSearch, USDA ETL, catalog import, and custom foods were introduced in Phase 2. Chart and recommendation dependencies arrive when used. The deterministic recommendation engine precedes optional Grok explanations. Phases 0–4 are implemented; stop before Phase 5. The earlier ADRs retain the decisions at their original phase boundaries.

## ADR 004: Phase 1 preference adapter (superseded by ADR 007)

Store only a bounded, validated, versioned preferences document in localStorage: theme, units, optional dietary notes/exclusions, optional manually selected targets, calorie visibility, and onboarding state. Catch read/write failures, preserve corrupt or unsupported data until the user explicitly resets these preferences, and show a session-only warning when saving fails. No diary persistence exists in this release.

In Phase 2, migrate only a validated supported version into a Dexie transaction, confirm read-back, and remove the old key only after successful migration. Preserve unknown future versions and user data on failure. Goal history must be designed before diary comparisons in Phase 3; Phase 1 target preferences do not constitute historical goal records.

## ADR 005: Local calendar dates

Use explicit validated `YYYY-MM-DD` dates, format locally, and advance by calendar arithmetic rather than fixed millisecond intervals. Do not derive diary dates with UTC `toISOString()` slicing. No unlogged date is represented as zero intake. Tests cover DST transitions and year boundaries.

## ADR 006: Accessible interactions

Semantic links and landmarks, current-route indication, skip link, route focus management, Radix modal focus containment/restoration, visible focus, native fields, non-color state labels, reduced motion, 44px controls, chart alternatives when charts arrive. Verify responsive layouts at 360/768/1440px and automated accessibility plus keyboard flows. These checks do not establish universal browser or screen-reader conformance.

## ADR 007: Phase 2 local database and migration

Use Dexie 4.4.7 and dexie-react-hooks 4.4.0 under Apache-2.0, with no Dexie Cloud dependency. Database `nutrilens-local` starts with a testable version 1 preferences table and version 2 adds foods, installed catalogs, food usage and the future entry-snapshot storage contract. Index provider/source IDs uniquely and source-pack/category/brand fields; never index every nutrient. User custom IDs are UUIDs. Catalog transactions touch only source foods and catalog metadata; stored snapshots and custom foods are preserved.

Preferences migrate from the supported Phase 1 localStorage key only after schema validation, transactional write and read-back. The legacy key is removed after commit; unreadable/future data is preserved. Explicit writes use IndexedDB; failures keep session state and show a retry notice. Reactive preference reads synchronize tabs. Reset affects only preferences, with confirmation; it cannot clear food records. The preexisting localStorage helpers now serve migration and its tests, not ongoing preference persistence.

## ADR 008: Trusted packs and bounded import

Two local CC0 USDA packs are pinned by a compiled index of manifest hashes. Their schemas, units, counts, provenance and chunk hashes are checked before atomic installation. No untrusted custom provider integration is added. CSV acquisition and ETL are explicit standard-library Python commands, never install/build hooks. A complete older Foundation release is used transparently because the current archive is incomplete; analytical zero-moisture records are excluded. See `data-sources.md` and `usda-source-audit.json`.

Imports parse chunks of at most 500 source records, with bounded streams and native gzip decoding. HTTP content encoding is handled explicitly because Fetch may already have decompressed the bytes. Imports validate first, then commit one database transaction. Catalog removal never rewrites snapshots. Full recovery/backup remains a later phase; original custom-food labels should be retained because browser storage can be cleared.

## ADR 009: Local search worker and separate food exploration

Use MIT MiniSearch 7.2.0 in a bundled same-origin module worker for indexing and ranking. CSP permits only same-origin workers; no service worker or external script is introduced. The search hook has an in-process fallback where Worker is unavailable. Debounce input 180ms, paginate results and ignore stale responses. Exact/prefix search is attempted first; bounded fuzzy matching is used only when no literal matches exist. Name/alias/preparation matches precede bounded favorite/recently-viewed bonuses, followed by stable name/ID ties. Recently viewed is not mislabeled as recently eaten. Source, category, brand and favorites filters use stored data. Allergy/diet evidence stays unknown; preference notes do not become safety filters by name inference.

Food details calculate a preview from source values and selected gram-equivalent portions. This phase cannot create diary entries. Custom foods require the stated label basis and known mass; per-100mL labels require an explicit documented gram equivalent. Preserve the original label basis and values, canonical per-100g vector and manual provenance. Missing fields remain null. Edits keep UUID identity and create a new current food revision marker without touching historical nutrient snapshots.

Vendor chunks separate database and validation packages from the shell, while search and food editing are lazy-loaded. Performance evidence is recorded from the actual browser and catalog in `catalog-performance.json`; measurements do not imply physical mobile or all-browser support.

## ADR 010: User-amended Phase 8 Grok integration (planned only)

On December 17, 2026 the user replaced Ollama with an optional Grok API because the current PC cannot support local inference. This is an explicit exception to the original ban on external/paid inference. The core remains local, offline-capable and independent of credentials or service fees; the default coach uses deterministic templates. No local model dependency or inference hardware requirement will be introduced.

When Phase 8 is authorized, review current official xAI models, terms, pricing, limits and data policies. Use the user's then-supplied key through a separately documented loopback-only adapter restricted to the exact NutriLens origin. Keys stay server-side, outside frontend bundles/browser storage/Git/logs/backups. Explicit requests send only a previewed minimal context; disclose off-device processing and potential charges. Set request/token/cost bounds and test provider failures using mocks. Output explains verified deterministic facts and never changes canonical nutrition or ranking. Missing key, offline mode, invalid output and provider/quota errors return deterministic templates. No other remote provider fallback. This future adapter is the narrow exception to ADR 002; it is not implemented or needed in Phase 2.

## ADR 011: Phase 3 diary snapshots, optimistic revisions and explicit completion

Database version 3 adds `diaryEntries`, `dayStatuses` and `goalProfiles`, preserving all version 2 tables. The old `entrySnapshots` table remains an untouched Phase 2 storage contract; Phase 2 never created production diary records, so no hypothetical/test contract rows are promoted into intake. Diary entries strictly validate UUID/revision, full saved Food, portion/gram equivalence, canonical scaled nutrient snapshot, source identity, explicit local day/meal, original IANA timezone and UTC timestamps. Values are scaled from the saved vector on edits. Catalog/custom CRUD never touches entries.

One transaction validates expected revisions, changes entries, updates usage, and reopens affected days. Undo stores the latest before/after change in tab memory and rejects a stale revision or ID collision; it never overwrites newer edits. Completion is explicit, empty days stay unlogged, and edits/copies/deletes/undo reopen affected days as partial/unlogged. Copy previews capture selected entries and require an explicit destination; copies append with new UUID/time/revision and current timezone, preserving food/nutrient/portion snapshots. No recipe/template editor is introduced.

Totals sum full precision and round only at display. Unknown values remain null; partially known nutrients show a labeled known subtotal and mass coverage. Unlogged days do not show zero. Day reads use a consistent readonly transaction and are tied to the requested date to avoid showing a previous day's totals under a new heading. Partial-day or incomplete-coverage comparisons cannot imply nutritional deficiency. Daily details have a table alternative; calories and target comparisons respect visibility controls.

## ADR 012: Effective-dated manual and opt-in reference targets

Goal profiles append immutable UUID/sequence revisions. The applicable profile is the greatest effective date no later than the selected diary day, then newest sequence for that date. Explicit backdating deliberately revises comparisons from that date; the older audit record and diary snapshots remain unchanged. Future profiles are preserved. Phase 1/2 targets migrate once from the upgrade's local day, never retroactively. Simple preference target changes append from today in the same transaction as preferences, preserving untouched micronutrients. Theme/display changes and preference reset do not delete or rewrite goal history.

Advanced manual targets support intake aims, upper limits and ranges for supported nutrients, with positive validated bounds. Display can be disabled without deleting profiles. Reference values are restricted to calcium/vitamin D for a user-confirmed general adult aged 19–50; the RDA is an intake aim and the UL is separately labeled as a ceiling, never promoted as a goal. Values and official table/version metadata are bundled locally. Missing/unsupported context leaves references unset; changing context removes pending references until reapplied. See `reference-targets.md`. The deterministic recommendation engine and optional Grok remain later phases.

## ADR 013: Measured recipes and immutable versions

Database version 4 adds recipe headers, immutable recipe revisions and meal templates, preserving all version 3 data. A header points to the current revision and carries an optimistic revision token. Saving appends a full ingredient snapshot version and updates the header in one transaction. Concurrent edits/deletes are rejected. Duplicate creates an independent identity/version 1; library deletion removes its library versions but leaves full diary/template snapshots intact. A saved version includes a calculation-version marker so later math changes require an explicit migration decision.

Each ingredient is a positive measured gram amount plus a full saved Food, or an explicitly unmatched name with null nutrition. Final cooked yield is required, positive and finite; servings are optional. Sum source nutrient × ingredient grams / 100 without rounding, then divide by measured final yield for per100g or by serving count for per-serving values. Never infer yield, density, retention factors, energy from macros, or preset dish nutrition. Bound inputs and reject impossible concentrations against the existing canonical nutrient schema.

A nutrient's complete total is null if any ingredient lacks it. Separately preserve the known subtotal, including measured zero, and the fraction of input ingredient mass with data. For daily aggregation, project that fraction onto the logged recipe mass before combining with other entries. This is a transparent coverage heuristic, not clinical confidence or measured cooking retention. Yield changes concentration, not ingredient nutrient totals; cooking/retention remains approximate.

Recipe diary entries use schemaVersion 2 and embed the entire selected recipe revision, complete/known nutrient snapshots and coverage. Existing food entries stay byte-compatible schemaVersion 1. The union is source-specific; recipes are never fabricated custom foods. Saved-vector edits, copy, re-log, undo, totals, completion and timezone semantics support both. Defined servings must match the embedded yield/count; arbitrary volume conversion is unavailable. Shared entry primitives live outside the two schemas to avoid circular validation dependencies.

## ADR 014: Templates capture snapshots without logging

Meal templates contain 1–100 full validated food/recipe item snapshots and an optimistic revision token. They can be assembled from local foods/recipes or captured from a recorded meal/day. Creation and editing do not write diary entries. Template changes/deletion do not alter earlier logs. No source lookup is needed to log a template after its foods or recipe library items have been removed.

Logging captures the displayed template or recent-meal snapshots, previews a positive multiplier and explicit destination date/meal, then appends fresh IDs in one diary transaction. No automatic replacement or silent duplicate suppression. One session Undo reverses the batch subject to existing stale-write protection. Recent meals select up to six groups from the latest 200 candidate entries, then read every entry in each chosen group in the same readonly transaction. This avoids copying a truncated large meal. Library actions, source provenance, unknown coverage and quantity previews remain usable with external internet blocked and the localhost server running. No new dependency, dataset or backend is needed.

## ADR 015 — Completed-day insights and historical comparisons

Phase 5 uses a pure TypeScript insight service and one readonly Dexie transaction over indexed diary days, day statuses and immutable goal revisions. No new table or database migration is needed. Day boundaries use validated local date strings and calendar arithmetic at noon, not elapsed 24-hour offsets. Ranges are inclusive, bounded to 366 days and 1900–2100. The rolling 7/30-day presets end on the selected range end; the explicit diary-week shortcut respects the saved Monday/Sunday start and the selected diary day. Older preference objects default to Monday without rewriting stored records until the user saves.

A logged day counts only when it has entries and an explicit complete status. Partial and absent days never enter the average. Nutrient-known subtotals sum full-precision snapshot contributions; the divisor remains all included completed days. If any included day has no known value, the average is unavailable rather than averaging a smaller nutrient-specific sample. If all have some known data but coverage is incomplete, display the known-subtotal average and suppress aggregate comparison. Mass-weighted coverage uses the existing recipe input-coverage projection onto cooked logged mass. Full-coverage comparisons require >=0.999999 (floating-point tolerance); this is a data-completeness rule, not clinical confidence.

Each day's classification uses its effective goal profile (latest date, then revision sequence), never today's targets retroactively. Disabled comparisons, incomplete days, unknown values/coverage or unset targets return insufficient information. Bounds are inclusive; above-upper takes precedence over below-minimum. A separate UL limits the upper bound without encouraging consumption toward it. Show per-day classifications, target revision/source and known arithmetic; do not classify the range from its mean alone. Average lower/upper bounds exist only if every included day has that bound and a selected target; mixed minimum/maximum kinds can leave a mean bound unavailable.

## ADR 016 — Small accessible charts without a new dependency

Native SVG bars are sufficient for one selected nutrient across at most 366 days, so Phase 5 does not add Recharts or another dependency. Lazy-load the Insights route, keep values on this device, provide a named chart/description and complete equivalent data tables, and avoid motion. Completed, partial and known-subtotal bars have shape/mark differences and explicit text; daily target marks use that day's bounds. Charts and tables scroll within labeled keyboard-focusable regions at small widths, preserving readable labels without widening the page.

Macro distribution is explicitly approximate protein/carbohydrate/fat 4/4/9 energy share. It is unavailable unless all three macros have full coverage on every included day and their weighted sum is positive, and hidden when calories are hidden. It never substitutes for the source energy vector. Insight controls/read errors never mutate diary history; retry preserves existing records. Filter/range selection is view state and resets on route reload; only week start is a saved preference. No recommendation ranking, background inference or Phase 6 controls are implemented.
