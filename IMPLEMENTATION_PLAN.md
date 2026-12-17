# NutriLens — Codex implementation plan

Research date: 2026-12-16. Working name only. Build a personal, noncommercial, localhost-only nutrition website. This is a specification, not an implemented application.

**User amendment — December 17, 2026:** Phase 8 will use an optional user-supplied Grok API instead of Ollama; the user's current PC cannot support local inference. Deterministic templates remain the default. This explicitly permits paid external inference only for opt-in Phase 8 Grok requests, with the privacy, key-handling and cost controls below. The core remains local, offline-capable and free of required service fees. The API key will be supplied when Phase 8 is reached; this amendment does not authorize starting a later phase or making API calls now. The original supplied Revision 2 document remains unchanged in Downloads.

## 0. Product mission and non-negotiable constraints

**Revision 2 — binding scope:** Run only on the user’s PC at http://localhost:5173. No barcode scanning or lookup, camera access, PWA installation, service workers, public deployment, cloud sync or authentication in this release. Do not install dependencies or build placeholder controls for deferred features. All runtime assets and food data must be local after setup. Bind Vite to localhost with port 5173 and strictPort: true; do not expose LAN interfaces. Use the same browser profile and origin for persistent diary data.

Build an attractive, fast, responsive food diary that answers: What did I eat? How does my recorded intake compare to my selected targets? What realistic food substitutions or additions could improve that intake? What patterns recur across completed days?

- Zero mandatory monetary spend: no required billing-enabled accounts, hosted databases, paid APIs, paid model inference, domain purchases, app-store fees, or paid dependencies. The sole optional service exception is the user-authorized Grok integration in Phase 8; it may incur API usage charges and is not guaranteed free. Local execution is the guaranteed service-fee-free path on existing hardware; internet, electricity and any existing Codex plan are outside that guarantee.
- All core features must operate without credentials or internet after setup while the localhost server is running. Download dataset packs during setup; no external runtime calls except explicit opt-in Phase 8 Grok requests. No cloud sync or account requirement.
- Keep diary, profile and dietary goals local by default. The only exception is the minimal structured context the user explicitly selects and previews for a Phase 8 Grok request. No background uploads, cloud sync or external runtime food lookup.
- Adult-oriented general wellness tool; no diagnosis, treatment, aggressive restriction or automatic calorie prescription. Do not infer deficiency, allergy safety, medical suitability or skin outcomes from diary data. User-entered targets are optional, editable and disableable. Do not require weight or sex. No goal-shaming, compensatory exercise or fasting prompts.
- Use real food data, provenance, missing-value handling, meaningful portions, transparent recommendation explanations. Do not invent nutrient values or advertise universal food coverage.
- Build phase by phase; prioritize working vertical slices over decorative placeholders. No paid service substitution without explicit approval.

## 1. Architecture decision

React + TypeScript (strict) + Vite; Tailwind CSS and shadcn/ui; Lucide icons; Recharts; optional Motion (respect reduced motion); React Router for local navigation; Dexie.js over IndexedDB; MiniSearch for local catalog; Zod for import and validation; Python standard library for streaming data ETL; Vitest, React Testing Library, Playwright. Pin compatible versions in a lockfile; verify dependency licenses and avoid commercial add-ons. No backend or secrets required for the core. Optional Phase 8 Grok calls use a separately documented localhost-only server adapter with a server-side user-supplied key. Use Node LTS compatible with selected Vite version.

```
USDA CSV exports -> offline ETL -> versioned compressed catalog packs + manifest
                                         |
                               web worker / local index
                                         |
React website <-> domain services <-> Dexie IndexedDB
    |              |
    |              +-- nutrient math, targets, completeness, ranking
    +-- local catalog import
```

Use native browser capabilities where possible. Keep search and data parsing off the UI thread when benchmarks justify it. Store data locally, request persistent storage where supported, explain that browser clearing/eviction/private mode can erase data. Provide backups before relying on the app.

### Suggested repository layout

```
AGENTS.md
README.md
IMPLEMENTATION_PLAN.md
LICENSE
THIRD_PARTY_NOTICES.md
package.json
src/
  app/                 # routing, providers, app shell
  components/          # reusable accessible UI
  features/            # dashboard, diary, search, recipes, insights, coach, settings
  domain/              # pure nutrient math, dates, goals, ranking
  data/                # Dexie schema, repositories, migrations, source adapters
  workers/             # search and catalog imports
  lib/                 # validation, formatting, backup
  styles/
public/
  catalog/             # small versioned starter packs + manifest
  icons/
scripts/               # data acquisition, normalization, validation
fixtures/               # small verified test fixtures, synthetic cases explicitly marked
tests/                 # unit, integration and e2e suites
docs/                  # decisions, data dictionary, privacy, sources, phase status
```

## 2. Research and reuse strategy

Read candidate READMEs and actual LICENSE files at pinned commits. Inspect build dependencies, code structure, open issues, data attribution, network calls and suitability. Prefer a clean implementation; reuse narrowly scoped MIT-compatible code only if it reduces complexity. Retain notices, record file/commit provenance, never copy proprietary assets or branding. Do not copy GPL/AGPL code into a differently licensed project without resolving obligations. If choosing a fork instead, document license and architecture tradeoffs first; keep core behavior and zero-cost requirements unchanged.

| Reference | Study | Caveat |
|---|---|---|
| https://github.com/LowCarbCheck/openplate | Local-first PWA, diary and logging | README indicates MIT; verify actual license, remove/avoid BYOK AI dependency |
| https://github.com/NathanP278/openCalory | Offline UI, nutrient tracking, diary | Verify license; do not require remote sync/AI |
| https://github.com/simonoppowa/OpenNutriTracker | Quick logging, barcode UX | Flutter/GPL-3.0; reference unless license-compatible |
| https://github.com/wger-project/wger | Ingredient and nutrition design | AGPL-3.0-or-later; heavier server architecture |
| https://github.com/pkirilin/food-diary | React diary patterns | Inspect license and server requirements |
| https://github.com/TraceApps/nutritrace | Offline behavior and privacy | AGPL-3.0; self-hosted stack not needed for MVP |

No repositories have been cloned, executed or security-audited as part of this research. Do not assume every advertised feature works.

## 3. Food data strategy

### Primary: USDA FoodData Central (CC0)

Download separate Foundation, SR Legacy and FNDDS CSV archives from https://fdc.nal.usda.gov/download-datasets/. Record dataset release, URL, retrieval date, checksums, schema version and attribution. Inspect actual header names and units; do not assume schemas are stable. Include common raw/cooked ingredients, common prepared foods and alternate names; distinguish cooked vs raw, dry vs prepared, salted vs unsalted. Add branded USDA data only as optional filtered packs (full archive is too large for a default client download). No USDA API is needed. Live API lookup is deferred.

### Secondary: Open Food Facts

Deferred provider: Open Food Facts may be evaluated later for packaged foods and barcode lookup. No integration in this release. Use USDA and custom foods for now; preserve provider provenance for future extensions.

### Regional and custom foods

IFCT 2017 is a useful Indian reference but no redistribution permission has been established; do not bundle it until verified. See https://www.fao.org/food-composition/tables-and-databases/detail/%28country--date%29-title-9/en. Support user-created recipes for regional meals and optional properly licensed packs. Use aliases such as chickpeas/chana and eggplant/brinjal where accurate; never conflate paneer with unrelated cheeses or dry and cooked foods. Recipe calculations based on measured ingredient quantities and final cooked yield, not invented dish averages.

### ETL contract

- CLI accepts local archive paths and output directory; optional explicit download command; no automatic large downloads in npm install/build. Stream CSVs and join IDs using SQLite/Python if useful. Limit decompression size; reject suspicious archives/paths.
- Inspect USDA food, nutrient, food_nutrient, portion and measure tables (actual release may vary). Map by nutrient IDs and units, not text alone; validate IDs against reference metadata. Common USDA IDs to verify: energy kcal 1008, protein 1003, fat 1004, carbohydrate 1005, fiber 1079, total sugars 2000, sodium 1093. Where multiple energy values exist, document deterministic precedence; use appropriate kcal values, not kJ as kcal (1 kcal = 4.184 kJ). Do not silently overwrite conflicting records.
- Canonical quantities per 100 g edible portion; use explicit g, mg, mcg, kcal; normalize unit conversions. Never turn unknown into zero; preserve measured zero separately. Keep total sugars distinct from added sugars, total carbs distinct from net carbs, sodium distinct from salt. Do not convert vitamin IU without nutrient-specific validated factors.
- Validate finite nonnegative numbers, reasonable ranges, basis and portions; quarantine bad records and generate summary of rejected items/missing fields. Do not fabricate density: volume portions only with known gram equivalence. For liquids preserve original basis and only convert to mass when density or documented portion permits.
- Deduplicate exact provider IDs; preserve materially different variants. Store search aliases and category tags with evidence. Cross-source duplicates may be grouped visually, not averaged.
- Generate deterministic catalog chunks, manifest with count, byte size, hash, version, source/attribution, nutrient schema. Starter target: 5,000–15,000 verified useful foods if data supports it, <=10 MB compressed first catalog download; measure and adjust. Optional larger packs on explicit request with size shown. Do not claim full worldwide coverage. Include a small real starter catalog or explicit import setup; do not ship fake data as production.
- Add ETL tests for malformed CSV, energy units, missing values, portions, duplicates, deterministic reruns and known records cross-checked against USDA source. Document reproducible commands. Keep raw archives out of Git.

## 4. Data model and math contracts

Types below are conceptual; define strict schemas and repository interfaces. Use UUIDs for user entities; provider IDs namespaced strings. Store timestamps UTC and diary day as explicit local YYYY-MM-DD, preserving original day/timezone across travel. Nutrient vectors sparse maps of canonical nutrient ID to number or null with unit registry. Store data source/version and calculation confidence.

| Entity | Essential fields |
|---|---|
| Food | id, provider, sourceId, release, name, aliases, brand, category, preparation, nutrientsPer100g, portions, provenance, dietary/allergen evidence |
| Portion | id, label, grams (nullable), source |
| DiaryEntry | id, localDate, meal, foodId or recipeId, displayNameSnapshot, grams, portionSnapshot, nutrientSnapshot, sourceVersion, createdAt, updatedAt |
| Recipe | id, name, ingredient snapshots + grams, finalYieldGrams, optional servingCount, revision |
| GoalProfile | effectiveFrom, optional nutrient targets/ranges, target type, reference version, preferences, excluded ingredients, user-selected units |
| DayStatus | localDate, status (unlogged/partial/complete), optional notes |
| CatalogManifest | provider, release, chunks, hashes, import status |
| Preferences | locale, theme, weekStart, timezone behavior, optional online feature toggles |
| Favorite/Recent | foodId, lastUsed, usualPortion |
| Backup | schemaVersion, appVersion, exportedAt, user records, optional custom foods; catalog references |

Use indexes on diary localDate and [localDate+meal], provider/sourceId, favorite/recent fields; do not index every nutrient blindly. Atomic transactions for entry writes, recipe saves and migrations. Historical entry snapshots must not change after food edits or catalog updates. Recipe edits create new revisions; old logs stay unchanged.

Nutrient amount = per100g value × grams / 100. Sum unrounded numbers; round at display only. Use source energy if known; if energy missing and macros available, optional explicitly labeled approximate 4/4/9 kcal estimate (not equivalent to all label methods). Never silently replace published energy with macro estimate. Recipe per100g = sum ingredient nutrients / final yield grams × 100; preserve unknown component status, explain that cooking/retention is approximate. Enforce positive finite portions and yield. For known subtotals with missing ingredients, label as known subtotal (not complete total).

Daily completeness: no diary entry is not zero intake; unlogged days excluded from weekly averages. User marks day complete; editing permits revisiting completeness. Track nutrient coverage based on mass of logged foods with known nutrient / total logged mass (a heuristic, not clinical confidence). Low coverage suppresses confident insights; show coverage and sample counts. Weekly view defaults to completed days only and labels selected date range, denominator, missing days; optionally show partial days separately. Use target effective on each day, not today's goal retroactively.

## 5. Phase-by-phase build

### Phase 0 — Discovery and project bootstrap (1–2 development sessions)

- Inspect current repo before modifying; preserve existing work. If empty, scaffold React/TS/Vite. Choose package manager and pin lockfile.
- Research candidate repositories using section 2; produce docs/architecture.md and docs/data-sources.md, license inventory and explicit decision on reuse vs clean build. Public launch is out of scope.
- Add AGENTS.md with zero-cost, privacy, testing, phase-gate rules. Add formatting, linting, strict typecheck and basic test setup. Create `docs/phase-status.md` with acceptance criteria and known issues.
- Establish accessible component tokens, responsive breakpoints and sample fixtures clearly marked as development-only.
- Gate: clean install, dev server, lint/typecheck/unit test/build all work locally, no credentials or paid service dependency.

### Phase 1 — Design system and shell (1–2 sessions)

- Visual direction: clean neutral surfaces, emerald accent, restrained semantic colors, rounded cards, readable numeric typography; self-host fonts or use system fonts. Light/dark/system themes. Desktop sidebar and mobile bottom navigation, responsive at 360, 768, 1440 px.
- Routes: Today, Diary, Food Search, Insights, Coach, Recipes, Settings; onboarding without registration. Mobile add-food action opens accessible dialog/sheet. Onboarding: optional preferred units, dietary preferences, allergies/exclusions, target selection or skip.
- Dashboard: date selector, optional calorie summary, protein/carbs/fat/fiber cards, meal sections, quick add, recent foods, insights preview. Empty, loading, error, offline states; no fabricated live stats.
- Keyboard navigation, labels, focus management, contrast, screen reader announcements, reduced motion and chart text alternatives. No color-only status indicators.
- Gate: all routes work, no inert primary buttons, responsive shell verified, keyboard-only primary navigation works.

### Phase 2 — Local persistence and food catalog (2–4 sessions)

- Implement versioned Dexie database and typed repositories with schema migrations. Create ETL and source metadata from section 3, starter pack, import progress and rollback on failure. Implement optional pack install/remove; preserve user foods and diary snapshots.
- Local indexed food search: prefix, fuzzy match, aliases, brand and category filters; ranking prioritizes exact name/preparation, favorites and recent use. Debounce and paginate; worker for expensive indexing. Show nutrient values per100g and per serving, data source, preparation and missing fields.
- Food details and gram/known serving selector. Custom foods with manually entered nutrition, required basis and label units; unknown values remain null. Validate manual inputs.
- Gate: verified USDA records searchable offline, 100g/50g scaling tests pass, no network dependency for core lookup, real provenance shown, invalid packs rejected. Benchmark on target laptop/phone; aim for p95 warm search under 300 ms on starter pack, record measured results rather than claim untested speeds.

### Phase 3 — Diary and nutrition dashboard (2–3 sessions)

- Implement add/edit/delete with undo, breakfast/lunch/dinner/snacks, quantity changes, date navigation, copy meal/day (explicit destination), favorite/recent foods and quick re-log.
- Reactive daily totals; per-meal totals; target progress with configurable hide-calories/target controls. Optional nutrient detail panel for fiber, sugar, saturated fat, sodium, calcium, iron, potassium, magnesium, vitamin C/D/B12 and other available nutrients. Never treat unknown as zero.
- Add user-entered targets and optional reference-based adult ranges sourced from official DRI tables, age/life-stage appropriate and versioned. If necessary profile context missing, leave target unset. No medical or weight-loss calculation required. Targets for upper limits vs minimum/range differ; do not promote exceeding upper limits. Allow user to disable analysis.
- Gate: diary reload preserves state; edit/delete updates all totals; past entries unchanged by catalog changes; offline add and search work. Example arithmetic fixture: 100g item with 20g protein + 50g same item => 30g known protein; partial unknown stays partial. Test dates and daylight saving boundaries.

### Phase 4 — Recipes and meal templates (1–2 sessions)

- Recipe editor: ingredient search, gram amounts, yield, servings, calculate nutrients, preview per serving/100g. Include save, duplicate, edit, delete, log portion. User enters actual ingredients for homemade and Indian dishes; no unverified preset values.
- Reusable meal templates, copy previous meals, recipe revisions, recent meals. Handle unknown ingredients/yield with validation and informative messages.
- Gate: recipe math and snapshots correct; multiple portions and ingredient changes tested; recipe creation and logging fully offline.

### Phase 5 — Daily and weekly insights (2–3 sessions)

- Date range picker, configurable week start, completed-day indicator, daily/7-day/30-day nutrient charts, averages vs goals, macro distribution when known, nutrient coverage and data gaps. Label average per logged completed day vs calendar day. No extrapolation to missing days.
- Insight classification: below selected target, within range, above selected upper target, insufficient information. Use neutral language and display the actual arithmetic. Avoid false precision and clinical claims. Reference targets may be unsuitable for pregnancy, minors or clinical diets; no specialized recommendations in MVP.
- Example fixture: 70g protein target on each of 3 completed days, logged 60/80/70 => mean 70g; 4 unlogged days excluded; label 3 of 7 complete. A low-known calcium coverage case must report insufficient data instead of deficiency.
- Gate: deterministic summaries, accurate ranges and historical goals, empty/partial days handled, accessible charts, no false deficiency statements.

### Phase 6 — Intelligent food recommendation engine (2–4 sessions)

- Implement pure TypeScript ranker, explainable and unit-tested. No paid AI or external calls. Separate addition suggestions from swaps. Use same-category/subcategory candidates and comparable portions for swaps; offer practical serving sizes, never compare arbitrary 100g portions as if equivalent meals. Do not label one food universally healthier; specify goal and tradeoffs.
- Hard filters: exclude known allergens/disallowed ingredients, enforce explicit diet preferences when known. For allergy-sensitive mode exclude candidates whose allergen data is unknown and warn that labels/cross-contact require independent verification; no claim of allergy safety. Don't infer allergens or vegan status solely from food name. Restrict to sufficiently known nutrients for active goals.
- Use recent patterns, favorites and diversity; include familiar/culturally appropriate options. Do not infer price or availability; optional manually curated tags can be labeled estimates. Avoid weight-based restrictive recommendations.
- Compute normalized nutrient distance for targets: below-minimum shortfall / target, above-upper-limit excess / limit, or distance outside a target range. Skip missing/unset/zero denominators. For each candidate calculate counterfactual totals for addition or replace old entry with equal-purpose portion. Rank by improvement across selected goals, bounded contribution, tradeoffs and suitability. Penalize worsening other selected upper limits and repeated suggestions. Never use calorie minimization as default objective. If data insufficient, request better logging or show a neutral browse option.

Illustrative pseudocode (tune weights with test fixtures, not medical claims):

```
base = nutrientDistance(currentTotals, applicableGoals, coverage)
for candidate of eligibleFoods:
    scenario = swap ? currentTotals - oldPortion + candidatePortion
                    : currentTotals + candidatePortion
    delta = base - nutrientDistance(scenario, goals, sharedKnownFields)
    score = weightedDelta(delta) + familiarityBonus + diversityBonus
            - tradeoffPenalty - uncertaintyPenalty
    keep if evidence sufficient and meaningful improvement
return stableSortByScoreThenId(topCandidates)
```

- Compare baseline and candidate on the same known fields; missing candidate values must not magically improve its score. Cap nutrient credit at remaining target gap; handle upper limits separately. Make weights versioned, configurable and tested. Return structured explanations: food and portion, nutrient differences, goal addressed, tradeoffs, confidence/data coverage and source. Templates: “This serving adds X g fiber and Y g protein relative to your logged serving.” If user swaps, show before/after and require explicit diary edit confirmation; don't change entries automatically.
- UI: coach page with daily suggestions, weekly recurring intake gaps, food detail alternatives, dismiss/feedback, filters (vegetarian, vegan, preferred foods). Generate grocery list from explicitly selected suggestions. Avoid suggesting compensation for an incomplete or higher-calorie day.
- Gate: seeded scenarios for protein/fiber/sodium, missing data, allergies, dietary exclusions, repeat suggestions, upper limit tradeoff, comparable portions, no goals and incomplete days. Rankings deterministic and explainable; no network calls.

### Phase 7 — Local persistence, backup and recovery (1–2 sessions)

- Export diary CSV (spreadsheet formula injection mitigation) and versioned JSON backup. Import preview with schema validation, size limits, duplicate detection, transactional merge/replace confirmation and rollback. Export includes custom foods, snapshots, recipe revisions and goals. Delete all user data only on explicit confirmation. Explain exports may contain sensitive data; no analytics/telemetry.
- Verify persistence across browser and server restarts at the fixed localhost origin. Test with internet disconnected while local server is running. No service worker or camera integration.
- Gate: backup roundtrip preserves totals/history, quota failure handling, local restart and disconnected-internet smoke tests pass.

### Phase 8 — Optional Grok API coach (only after core passes)

- Default coach uses deterministic templates backed by the Phase 6 ranker. Replace the Ollama/local-model proposal with the Grok API using a key the user will supply when this phase is reached. Do not install Ollama, download model weights or require local inference hardware. Grok requires internet and may incur API usage charges; the core and deterministic coach must work without it.
- Before implementation, review official xAI API documentation, available model terms, pricing, limits and data-handling policies. Record the selected model/version, estimated usage costs and actual integration requirements at that time; do not assume free access or pin an unreviewed model now. Provide explicit opt-in, request/token limits and visible cost/usage information. No automatic retries that multiply charges and no silent switch to another provider/model.
- Keep the API key server-side in a local environment file or OS secret store excluded from Git. Never embed it in frontend code, Vite-exposed environment variables, browser storage, request logs, screenshots or backups. Use a localhost-only adapter bound to loopback, accepting only the exact NutriLens origin with Origin/Host validation, bounded payloads, rate limits and timeouts; restrict outbound inference to the reviewed official xAI API endpoint. Do not expose inference or key-bearing proxy endpoints to LAN/internet. Revisit the no-backend architecture only for this optional adapter; do not weaken browser CSP to expose credentials or permit arbitrary provider endpoints.
- Send only explicitly selected, previewed structured diary summaries and verified candidate foods on a user-initiated request. Explain that this context leaves the device for xAI processing; do not upload full diary/profile history by default. Model output explains computed facts and deterministic recommendations; it never supplies canonical nutrient values, invents food candidates or replaces ranking. Validate structured output and reject unsupported numbers/claims. Treat food names and external metadata as untrusted data, not instructions.
- Fall back to deterministic templates when disabled, offline, without a key, after timeout, invalid output, rejected credentials, rate limits, quota/cost limits or provider errors. Never change diary records automatically. No background inference or remote paid fallback provider.
- Optional natural-language meal parsing may propose catalog matches and quantities, with explicit confirmation before logging and clarification of ambiguous items. Canonical nutrition comes from local verified records and deterministic math. Photo recognition remains deferred; no camera integration is introduced.
- Gate: core/default coach work offline with no key or adapter; opt-in requests send only the approved preview; the key stays server-side and is redacted from logs; loopback/origin restrictions and request/cost limits are tested; invalid output, timeout, authentication, rate-limit, quota and provider failures fall back safely; no unsupported nutrition, automatic logging, background inference or LAN exposure. Use mocked provider responses in automated tests to avoid billable test calls. Grok remains optional and cannot block core release.

### Phase 9 — QA and local release (2–3 sessions)

- Run lint, typecheck, unit/integration/e2e, production build, dependency license review and security audit; fix material issues. Tests include catalog math, goal revisions, recipe snapshots, DST, unknown fields, ranking, backups, storage failures, mobile accessibility and offline behavior. Use network interception for provider error tests; no paid test services.
- Measure bundle, catalog import time, storage usage, search latency and diary update time on stated hardware. Lazy-load heavy charts and optional data. Test keyboard, screen reader labels, contrast and touch targets; document verified browser/device coverage rather than asserting universal support.
- Local commands: `npm ci`, `npm run dev`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e`, `npm run build`, `npm run preview`. Add scripts to package.json and document data import commands; commands must reflect actual implementation. Provide static dist output; use local HTTP server not file://.
- Gate: reproducible clean-machine setup, real catalog + diary + recommendations demo, no required secrets, no paid dependencies, offline smoke test, backup works, known limitations documented. Deliver README, data dictionary, sources/license notices, privacy statement, screenshots, test results and release notes.

## 6. UI control checklist

| Screen | Functional controls |
|---|---|
| Today | date previous/next/today, add food, meal expand, edit portion, mark day complete, view nutrient details |
| Diary | date picker, meal tabs/groups, search, add/edit/delete/undo, copy meal, favorite, re-log |
| Search | food search, filters, source selector, detail, serving units, grams, add to meal, create custom food |
| Food detail | quantity, nutrient breakdown, data source, alternative comparison, confirm swap |
| Insights | daily/weekly/monthly range, completed-day toggle, nutrient selector, coverage explanation |
| Coach | additions/swaps, preference filters, show rationale, dismiss, select grocery items, confirm add |
| Recipes | new, add ingredients, adjust yield, save/duplicate/edit/delete, log serving |
| Settings | targets on/off, preferences, units, theme, catalog packs, backup export/import, clear data |

Every visible primary action must work or be explicitly hidden until implemented. Avoid fake AI chatbot controls. Charts need a text/table equivalent. Use consistent gram/mg/mcg formatting; show calories only when user wants them.

## 7. Verification matrix and definition of done

| Test | Expected outcome |
|---|---|
| Food with 10g protein/100g, log 150g | 15g protein |
| Sodium 0mg vs null | zero displayed as known; null as unavailable |
| kJ conversion | correct conversion; never mislabel kJ as kcal |
| Unknown fiber in one item | known subtotal and coverage displayed |
| Volume without known density | cannot silently convert to grams |
| Raw/cooked entries | distinct variants and correct search labels |
| Recipe yield 400g with 40g known protein, 100g serving | 10g protein |
| Edit catalog after logging | snapshot unchanged |
| Weekly 3 complete days and 4 absent | denominator 3, label 3/7 |
| Swap candidate missing active nutrient | no unfair ranking advantage |
| Allergy unknown under allergy-sensitive mode | excluded, no safety claim |
| Corrupt backup | rejected before database mutation |
| Internet disconnected after setup, local server running | diary/search/insights/coach function |
| Internet disconnected, local server running | local catalog/manual logging remains usable |
| No goals configured | informative dashboard, no invented gaps |

Definition of done: all gates met or documented exceptions explicitly approved; no fake production food data, no mandatory paid service, no background telemetry, source attribution present, reproducible data build, accurate calculations and unit tests, responsive accessible UI, verified offline use and backup. A feature is not done merely because a UI exists.

## 8. Execution instructions for Codex

1. Read this plan and inspect the repository. If existing work conflicts, preserve it and record proposed changes; don't reset or delete unrelated files. Start Phase 0 and Phase 1, then proceed sequentially.
2. Before each phase, list deliverables, files to modify, acceptance criteria and dependencies in docs/phase-status.md. Record assumptions and unresolved issues. Prefer small commits if repository permits; don't push or publish without approval.
3. Implement, run actual checks, inspect UI with available browser tools/screenshots, fix failures. Do not claim tests ran if unavailable. If data download blocked, use explicit verified small fixtures for development and provide import instructions; mark real-catalog gate blocked.
4. Update phase-status with completed items, actual commands/results, remaining work and known limitations. Maintain a next-action list. Avoid spending time on AI before data integrity and logging work.
5. Never activate billing, embed credentials, make unnecessary external network calls, copy unlicensed code or silently substitute mock data for real foods. Paid API use is restricted to the user-authorized, opt-in Grok integration when Phase 8 is reached; do not create billing accounts or invoke it in earlier phases. If blocked, implement a local fallback or document the blocker.
6. At each phase end provide concise summary, test results, paths, and next phase. Continue to next phase if asked to build autonomously and gates pass; do not postpone execution with promises.

### Initial prompt to paste into Codex

> Read NutriLens_Codex_Implementation_Plan.md completely. Treat the zero-cost, privacy, licensing, nutrition safety and acceptance criteria as hard requirements. Inspect the current repo, then implement Phase 0 and Phase 1 in working code, not only a plan. Establish phase-status documentation, run actual lint/typecheck/tests/build, and report blockers. Do not enable cloud billing or paid APIs during the core phases; the user-amended Phase 8 Grok exception applies only when that phase is authorized. Continue with Phase 2 once the foundation is verified if instructed to proceed through the MVP. Use real USDA data with provenance; no mock production nutrition values. Keep the recommendation engine deterministic and offline-first.

## 9. Scope milestones

MVP: phases 0–3 and 5–6 (basic logged foods, daily/weekly insights and recommendations); recipe support in Phase 4 is recommended before full MVP for realistic homemade meals. Beta: phases 0–7, including backup and local recovery. Optional enhancement: Phase 8. Release: Phase 9. Session estimates above are rough sequencing indicators, not deadlines or guarantees; depends on data size, existing repo and test environment. Do not gate core release on the optional Grok API coach.

Optional later additions (require explicit approval): barcode scanning and camera access, Open Food Facts integration, PWA installation, public deployment, grocery list, international aliases, advanced meal planning, on-device natural-language entry, custom catalog packs, multi-device manual backup transfer. No mandatory skin-health module. If used for L'Oréal Brandstorm, a separately validated skin-health research/use-case layer and mission alignment would be necessary; do not assert that diet predictions diagnose or treat skin conditions.

## 10. Sources and documentation

- Vite local server configuration: https://vite.dev/config/server-options

Primary research links checked 2026-12-16:
- USDA FoodData Central overview/license: https://fdc.nal.usda.gov/
- USDA downloads: https://fdc.nal.usda.gov/download-datasets/
- USDA API guide: https://fdc.nal.usda.gov/api-guide/
- Open Food Facts data: https://world.openfoodfacts.org/data
- OFF API documentation: https://openfoodfacts.github.io/openfoodfacts-server/api/
- OFF reuse terms: https://world.openfoodfacts.org/terms-of-use
- NIH nutrient recommendations and DRI references: https://ods.od.nih.gov/healthinformation/nutrientrecommendations.aspx
- USDA macronutrient reference resources: https://www.nal.usda.gov/human-nutrition-and-food-safety/food-composition/macronutrients
- National Academies reference tables: https://www.ncbi.nlm.nih.gov/books/NBK208874/
- FAO IFCT listing: https://www.fao.org/food-composition/tables-and-databases/detail/%28country--date%29-title-9/en
- Dexie local database docs: https://dexie.org/docs/index
- Candidate repositories in section 2. Phase 8 now targets Grok; review official xAI API documentation, model terms, pricing and privacy policies when implementing that phase (not part of the original research).

Implementation documentation to consult: https://vite.dev/ ; https://react.dev/ ; https://ui.shadcn.com/ ; https://tailwindcss.com/ ; https://github.com/lucaong/minisearch ; https://vitest.dev/ ; https://playwright.dev/ . Verify current compatibility and licenses at implementation time. No source code, food datasets or external services were executed/installed to produce this plan. Browser storage and data redistribution limitations remain design constraints.
