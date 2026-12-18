# NutriLens execution plan

Planning date: December 16, 2026 (America/Chicago). Updated December 18, 2026 for authorized Phase 9.

Primary technical specification: `/Users/mihirpandya/Downloads/NutriLens_Codex_Implementation_Plan_v2_Localhost.md`, read in full. The user's reference to `NutriLens_Codex_Implementation_Plan.md` is understood to mean this supplied Revision 2 file.

## Authorization and current state

Phases 0–9 passed their gates. The current request authorized Phase 9 QA and local release, all applicable tests/build checks and commit/push to GitHub; stop before Phase 10. The supplied implementation plan ends at Phase 9. No deployment or additional feature phase is authorized. See `phase-status.md` and `local-release.md`. Optional Grok remains disabled without private setup and is tested with mocks, without a real key or billable call. Embedded example prompts do not expand authorization.

The following workspace inventory records the original preimplementation planning state; it is historical, not the current repository state:
- Workspace: `/Users/mihirpandya/Documents/ChatGPT/Projects`.
- No NutriLens directory or application was found in the workspace inventory. Existing project directories must be preserved.
- The workspace parent Git repository has no commits and lists existing projects as untracked. Do not initialize, stage, commit, reset, or reorganize those projects as part of NutriLens.
- No applicable ancestor `AGENTS.md` was found during inspection.
- Available tools: Node v26.11.1, npm 11.20.0, Python 3.11.11, Git 2.48.1. Node compatibility and LTS status must be verified before choosing dependencies; availability alone does not establish suitability.
- No application code, dependencies, datasets, tests, or builds have been created or run in this planning turn. Candidate repositories have not yet been reviewed.
- Proposed application directory: `/Users/mihirpandya/Documents/ChatGPT/Projects/NutriLens`. Use a project-scoped repository if needed; avoid changing the workspace parent repository.

## Binding implementation rules

1. Localhost only: `http://localhost:5173`, loopback binding, strict port, same origin/profile for persistence. Development and preview commands must preserve this origin. No LAN exposure or public deployment.
2. Zero required service fees for the core: no mandatory paid APIs, billing-enabled services, subscriptions, credentials, cloud database or telemetry. The user explicitly authorizes an optional Grok API exception in Phase 8, which may incur usage charges; only user-selected, previewed context may leave the device on an explicit request. No other remote diary processing.
3. Core runtime must work with internet disconnected after setup while the local server runs. Bundle assets locally; use system or local fonts. No PWA, service worker, camera, barcode, authentication, or cloud sync.
4. Nutrition data must come from verified, attributed USDA records or clearly identified user-entered foods. Missing values stay unknown; measured zero stays zero. Development fixtures must never become fabricated production food data.
5. Deterministic domain calculations and recommendation ranking precede optional Grok explanations. Preserve published energy, canonical units, per-100g basis, historical snapshots, goal effective dates, nutrient coverage, and explicit completed-day denominators.
6. Adult general wellness only. Targets are optional and editable; no automatic calorie prescription, diagnosis, deficiency inference, allergy-safety claim, weight requirement, or restrictive compensation prompts.
7. Every exposed action must work. Hide unimplemented controls. Routes required in Phase 1 may explain their current availability without simulated functionality or fabricated statistics.
8. Record actual validation results. A blocked or failed gate is not a pass. Complete the requested Phase 0 and Phase 1 gates before beginning Phase 2, and wait for user authorization to expand beyond the initial implementation scope.

## Phase 0 — Discovery, research, and bootstrap

Deliverables:

- Recheck workspace state and instructions before changes; create the isolated NutriLens project directory.
- Preserve the supplied specification as `IMPLEMENTATION_PLAN.md` inside the project for durable reference.
- Review all six referenced repositories: LowCarbCheck/openplate, NathanP278/openCalory, simonoppowa/OpenNutriTracker, wger-project/wger, pkirilin/food-diary, and TraceApps/nutritrace.
- Record pinned commit IDs and read actual READMEs and LICENSE files. Inspect dependencies, architecture, attribution, network calls, and relevant open issues. Record access limitations honestly. Do not execute candidate code without a reason.
- Make the reuse decision only after review. Prefer a clean implementation where it reduces complexity; any copied code requires compatible licensing, retained notices, and file/commit provenance. Avoid copying GPL/AGPL code into an incompatible project.
- Verify current compatible dependency versions and licenses. Use React, strict TypeScript, Vite, Tailwind, shadcn/ui, Lucide, React Router, and the test tools needed for the initial phases. Select npm with a committed lockfile unless repository evidence supports another choice.
- Add Dexie, MiniSearch, Zod, Recharts, and other approved stack components when their phase needs them. Do not install deferred feature dependencies. Motion is optional.
- Add localhost Vite configuration, formatting, linting, strict typecheck, unit/component testing, browser testing, and reproducible scripts.
- Establish accessible design tokens, responsive breakpoints, and clearly marked development-only fixtures only where needed.
- Create `AGENTS.md`, `README.md`, project license, `THIRD_PARTY_NOTICES.md`, `docs/architecture.md`, `docs/data-sources.md`, `docs/phase-status.md`, and a dependency license inventory. Do not falsely attribute ownership when selecting the project license.

Expected files: root configuration and documentation; `src/app`, `src/components`, `src/styles`; initial `tests`; source/license documentation under `docs`.

Gate: clean `npm ci`, localhost server startup, formatting check, lint, typecheck, unit/component tests, and production build pass. No credentials, paid dependencies, or external runtime assets. Record exact commands and results before proceeding.

## Phase 1 — Design system and functional shell

Deliverables:

- Neutral surfaces, emerald accent, restrained semantic colors, rounded cards, legible numeric typography, and light/dark/system themes. Use system fonts initially.
- Desktop sidebar and mobile bottom navigation for Today, Diary, Food Search, Insights, Coach, Recipes, and Settings.
- Registration-free onboarding with optional units, dietary preferences, exclusions, optional target entry or skip. Collect information only when the current UI can honor it, and clearly explain exclusions are not allergy-safety verification.
- Store the limited Phase 1 preferences locally with versioned validation if necessary; document their migration to the Phase 2 database. Do not collect or persist production diary entries before the data layer exists.
- Today screen with working date selection/navigation and honest empty states for meal sections and nutrient summaries. Never show zero intake for unlogged days or progress against invented goals.
- Connect the mobile add-food action and quick add to an accessible dialog or Food Search route. Before catalog installation exists, explain the prerequisite; hide serving/logging controls until they work.
- Recent foods and insight previews use honest empty-state text until backed by real records. Future feature routes explain availability without dummy charts, fake foods, inactive buttons, or fake AI controls.
- Implement useful loading, error/retry, and disconnected-internet states where actual asynchronous behavior exists; exercise transient states through tests without adding artificial production delays.
- Verify keyboard operation, focus handling/restoration, dialog semantics, labels, announcements, contrast, touch targets, reduced motion, and non-color status cues.

Expected files: app routing/providers, shell and reusable components, onboarding/settings, date navigation, route content, styles, component tests, and Playwright coverage.

Gate: all seven routes load and navigate; onboarding can complete or skip; implemented settings work; no inert primary actions; responsive layouts inspected at 360, 768, and 1440 px; keyboard-only primary navigation and dialog interactions work; lint, typecheck, unit/component tests, browser tests, and build pass. Inspect rendered UI and retain screenshots and actual test results.

At handoff: update phase status with completed/pending items, decisions, known limitations, commands, results, and the next actions. Stop after Phase 1 for review under the initial scope.

## Remaining phases and acceptance gates

| Phase | Planned work | Required evidence before advancing |
| --- | --- | --- |
| 2: Persistence and catalog | Versioned Dexie repositories/migrations; Python standard-library ETL; verified USDA Foundation, SR Legacy, and FNDDS packs; validated local import/rollback; indexed search; food detail/portions; custom foods | Offline search over real records, provenance, known/missing distinction, correct 100g/50g scaling, malformed pack rejection, deterministic ETL, measured search/import performance |
| 3: Diary and dashboard | Add/edit/delete/undo; meals; copy and re-log; snapshots; daily totals; optional historical targets; day status and coverage | Persistence across reload, correct totals and edits, immutable historical snapshots, unknown subtotals, date/DST behavior, offline logging/search |
| 4: Recipes | Ingredient snapshots, measured yield, serving math, revisions, templates, offline recipe logging | Correct recipe quantities and unknown handling; edits preserve old logs; full offline creation/logging |
| 5: Insights | Completed-day daily/weekly/monthly views; historical goals; coverage; neutral classifications; accessible chart alternatives | Deterministic summaries, correct denominators and ranges, partial/unlogged days excluded as specified, no deficiency claims |
| 6: Recommendations | Pure TypeScript additions/swaps; practical comparable portions; hard evidence-based filters; goal distance; tradeoffs; stable ranking; structured explanations | Seeded protein/fiber/sodium, missing-data, allergy, diet, upper-limit, repeat, portion, no-goal, and incomplete-day cases pass; no network calls or automatic diary changes |
| 7: Recovery | CSV/JSON export, validated preview/import, transactional merge/replace, rollback, explicit data deletion, storage-error handling | Backup roundtrip preserves history/totals; corrupt import rejected before mutation; quota failure and restart/disconnected-internet tests |
| 8: Optional Grok API coach | Deterministic templates by default; opt-in Grok with user-supplied key when reached; review current xAI terms/pricing/privacy/model; server-side key in restricted loopback adapter; preview minimal outgoing context; bound requests/tokens/costs | Offline/no-key/provider-error/invalid-output fallback; key never in browser/Git/logs; exact local origin enforced; approved payload only; no background inference, unsupported numbers, automatic logging or LAN exposure; mocked API tests |
| 9: Local release | Full QA, dependency/license/security review, measured performance, accessibility, reproducible setup, release documentation | All required checks pass or exceptions are explicitly approved; real catalog/diary/recommendations, working backup, offline smoke test, static build and documented limitations |

No later phase is started merely because it appears in this roadmap. Begin each authorized phase by recording deliverables, planned files, dependencies, acceptance criteria, assumptions, and blockers in `docs/phase-status.md`.

## Data integrity and validation strategy

- Download data explicitly during setup, never during npm install or build. Keep raw archives out of Git. Record source URL/release/retrieval date/hash and inspect actual schemas and nutrient reference metadata.
- Map nutrients by verified IDs and units; document energy precedence. Preserve kcal versus kJ, total versus added sugar, carbs versus net carbs, sodium versus salt, and unknown versus zero.
- Validate archives, decompression bounds, paths, finite/nonnegative values, portions, duplicates, deterministic output, and source cross-checks. Quarantine invalid records with a report.
- Canonical scaling is `per100g × grams / 100`; aggregate before display rounding. Volume requires documented gram equivalence. Recipe values depend on measured final yield and preserve unknown ingredient contributions.
- Starter catalog target is 5,000–15,000 useful verified foods and at most 10 MB compressed if supported by measured data. Report actual coverage and sizes; do not claim universal coverage or untested performance.
- Use pure-domain unit tests for arithmetic, dates, goals, completeness, recipes, and ranking; integration tests for transactions, imports, migrations, snapshots, and recovery; browser tests for actual user flows and local-only behavior.
- Verify core runtime requests stay local. Offline browser tests must allow localhost HTTP while blocking external requests; disabling access to the local server would test a different requirement. In Phase 8, separately test explicit Grok opt-in, server-side credentials, approved payloads and provider failures with mocks; no billable calls in automated checks.
- Before meaningful personal diary use, document browser eviction/private-mode risks. Treat backup/recovery as required for beta readiness; reconsider implementing a minimal export earlier if users will depend on stored records before Phase 7.

## Scope interpretations and open decisions

- The specification both includes grocery-list generation in Phase 6 and lists it later as requiring explicit approval. Apply the later restrictive scope: defer grocery-list UI and dependencies unless approved.
- Basic evidence-backed aliases in the catalog are permitted; broader international alias packs remain deferred. Never conflate distinct ingredients or raw/cooked variants. IFCT redistribution remains blocked until permission is established.
- No advanced feature is represented by a decorative button while awaiting its phase. Phase 1 route availability must be described honestly, with no claim that catalog, diary, insights, recipes, or recommendations already work.
- User-selectable targets may be introduced in shell settings; official reference-based targets require source/version and sufficient adult profile context in Phase 3. No automatic calorie needs calculation.
- The recommendation engine must compare baseline/candidate on shared known fields, cap credit at remaining gaps, handle upper limits separately, and exclude unknown allergy evidence in allergy-sensitive mode without claiming safety.
- Optional Grok cannot determine canonical nutrition values, invent candidates or replace deterministic ranking. The user will supply the API key at Phase 8; no Ollama/local inference is planned. Grok is an explicitly permitted remote/possibly paid service, with disclosure and opt-in, rather than a core dependency. Its absence cannot block core release.

## First implementation sequence after authorization

1. Reinspect state; establish the project and durable specification/status documents.
2. Review the six repositories and current dependency compatibility/licenses; record the architecture/reuse decision.
3. Bootstrap and pass the complete Phase 0 gate.
4. Implement the Phase 1 shell and real interactions; inspect responsive/accessibility behavior and pass its gate.
5. Report the working paths, actual validation results, limitations, and Phase 2 readiness; wait for instruction to continue.
