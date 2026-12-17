# Phase status

Authorization: implement Phase 0 and Phase 1, validate each, stop before Phase 2.

## Phase 0 — Passed

Deliverables: inspect existing workspace; review the six references at pinned commits and their actual licenses; record reuse and data decisions; bootstrap React/strict TypeScript/Vite; pin npm lockfile; add local-only configuration, design tokens, lint/format/typecheck/unit/browser tools, notices, and documentation.

Files: root configuration and specification, `AGENTS.md`, `src/app`, `src/styles`, `tests`, `docs/architecture.md`, `docs/repository-review.md`, `docs/data-sources.md`, `docs/privacy.md`, license inventory, notices, and README.

Dependencies: compatible LTS Node/npm; public read access for research and dependency setup. No runtime credentials or remote services.

Acceptance passed: `npm ci --offline --no-audit` (272 installed packages from setup cache); `npm run check` (format, lint, typecheck, 1 bootstrap unit test, production build); `npm run licenses` (314 lockfile records, no undeclared/unreviewed licenses); `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` (3 bootstrap browser cases passed at 360/768/1440px). `npm run dev` started at localhost:5173 after sandbox loopback permission; `lsof` confirmed only `[::1]:5173`. Initial sandbox npm DNS/server-bind failures were resolved with execution approval. Build JS was 218.70 kB / 68.26 kB gzip before Phase 1. ESLint was upgraded to supported version 10 after the installer flagged version 9 as unsupported. MPL build/test dependencies were explicitly reviewed and recorded.

## Phase 1 — Passed

Deliverables: light/dark/system themes; responsive desktop/sidebar and mobile navigation; seven routes; optional onboarding/preferences/targets; date controls; dashboard with truthful empty states; accessible add-food prerequisite dialog; storage/network/error states; keyboard and responsive verification.

Files: `src/app`, `src/components`, `src/features`, `src/lib`, `src/domain/dates.ts`, `src/styles`, unit/component tests, `tests/e2e`, screenshots and documentation.

Dependencies: Phase 0 gate passed; local preferences adapter only. No database, food catalog, or nutrition engine in this phase.

Acceptance passed: all seven routes and navigation, local dates shared between Today/Diary, onboarding save/skip, optional preferences/targets, light/dark/system themes, meal disclosures, add-food prerequisite dialogs, privacy/navigation dialogs, explicit preference reset, storage failures/retry, route loading/recovery, keyboard focus, and honest empty/offline states are implemented and verified. Future feature controls are hidden; availability pages explain prerequisites instead of simulating functionality.

### Actual validation results

Validated December 16, 2026 (America/Chicago), on macOS 27.2.1 arm64, Node 26.11.1, npm 11.20.0, installed Chrome 159.0.8154.59 driven by Playwright 1.66.0. Browser sizes are emulated viewports, not physical phone/tablet tests.

| Command/check                                                                                         | Result                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --offline --no-audit`                                                                         | Clean cached install of the final dependency versions passed during Phase 0, after the ESLint upgrade                                                                       |
| `npm run format:check`                                                                                | Passed                                                                                                                                                                      |
| `npm run lint`                                                                                        | Passed, zero allowed warnings                                                                                                                                               |
| `npm run typecheck`                                                                                   | Passed with strict TypeScript                                                                                                                                               |
| `npm test`                                                                                            | 39 passed across 3 test files: local date/DST/calendar validation, preference validation/storage failure handling, actual component flows and error boundary                |
| `npm run build`                                                                                       | Passed; static `dist` generated with local assets and license notices                                                                                                       |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`                                                          | 54 passed across desktop 1440×1000, tablet 768×1024 and mobile 360×800 on the development server                                                                            |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --grep 'external internet\|all routes are accessible'` | 6 passed against production preview: all routes, external-network blocking, preference reload, light/dark accessibility and screenshots                                     |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --grep 'delayed route\|failed route'`                  | 6 passed against production preview: real delayed chunk load, announcement, failed download and reload recovery; test interception supports dev and built module URLs       |
| All-route axe WCAG A/AA checks                                                                        | No detected violations on all seven routes plus welcome, in all three viewports; dashboard also checked in dark theme; dialog checked separately                            |
| Keyboard tests                                                                                        | Skip link, navigation activation, route focus, modal focus containment, Escape and trigger focus restoration passed                                                         |
| Offline simulation                                                                                    | External requests blocked while localhost remained available; navigation/settings persisted with zero attempted external HTTP requests and no registered service workers    |
| `npm run licenses`                                                                                    | 314 lockfile package records, zero undeclared/unreviewed licenses; actual runtime license texts included in `public` and `dist`; reviewed MPL tools remain development-only |
| `npm audit --json`                                                                                    | Zero vulnerabilities at review time; raw result in `dependency-audit.json`                                                                                                  |
| Dev and preview startup                                                                               | Both worked on localhost:5173; `lsof` confirmed `[::1]:5173` only                                                                                                           |
| Specification preservation                                                                            | SHA-256 `dd6e4fc7b55d42aa51409a309add1d63202aa7dde3934653375a628af9979308`, identical to supplied Revision 2 file                                                           |

Final measured production assets: main JS 456.81 kB / 142.84 kB gzip; CSS 29.75 kB / 7.12 kB gzip; onboarding/settings/preferences form are separate small lazy chunks. No catalog is included, and no search/import/diary performance is claimed.

Rendered screenshots were inspected in light/dark at the required widths and retained in `docs/screenshots/`. Full-page mobile screenshots capture fixed bottom navigation at the original viewport position. Initial contrast, initial-focus, compact-button naming and suspended-route loading findings were fixed and the affected checks rerun successfully. There are no known failing Phase 0/1 gates.

## Phase 2 — Not authorized / not started

Dexie persistence, USDA ETL/catalog import, search, food details, custom foods are deferred. No production food data is bundled in Phases 0–1. This is a shell release, not a functioning nutrition tracker yet.

## Decisions and known limitations

- New `NutriLens` directory; sibling projects and parent Git repository preserved.
- Project-scoped Git repository and local branch `codex/phase-0-and-1`; no remote, push or public deployment.
- Clean implementation; no reference tracker code or datasets copied.
- System fonts, local SVG artwork, no remote images.
- Limited versioned localStorage preferences; Phase 2 will explicitly migrate relevant preferences to Dexie. No diary records can be collected yet.
- Grocery list deferred per the final scope section of Revision 2.
- Backup/storage recovery and comprehensive device coverage are later gates; no claim of complete application readiness.
- Chrome only has been tested. Safari, Firefox, physical mobile devices and a full screen-reader audit remain unverified.
- No real catalog, food search, logging, recommendations, recipe editor, charts, full backup or historical goals yet. These are pending phases, not simulated product features.
- Browser clearing/private mode/eviction can erase Phase 1 preferences. Cross-tab preference changes update the provider; an already open form retains its draft until saved or reopened.
- Internet-disconnected behavior was verified by request blocking while allowing localhost, rather than physically disconnecting this computer. No claim of server-independent offline launch.

## Next actions

1. Review the app at `http://localhost:5173` (production preview is left running).
2. Wait for explicit authorization to start Phase 2. No Phase 2 code, dependencies or dataset downloads have been started.
3. At Phase 2 start, record its deliverables/files/gate, implement transactional preferences migration and Dexie repositories, then acquire and validate official USDA CSV packs explicitly.
