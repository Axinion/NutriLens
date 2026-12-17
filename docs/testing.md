# Validation

Run `npm run check` and `npm run test:e2e` from the project directory. Unit/component tests use Vitest, React Testing Library and jsdom; browser tests use Playwright and axe-core. No paid testing service is used.

Browser setup: `npx playwright install chromium` once, or `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` to use an already installed Google Chrome. The latter was selected on this Mac to avoid an unnecessary browser download. Browser startup and local server binding may require execution permission in a restricted sandbox.

Playwright starts Vite on localhost:5173, with strict port. It may reuse the running NutriLens server; verify the origin belongs to this app. The suite runs at desktop 1440×1000, tablet 768×1024, and mobile 360×800 sizes. These are emulated Chromium layouts, not tests on physical phones or Safari/Firefox. Screenshots are retained under `docs/screenshots` for review after Phase 1.

Internet-disconnected tests block external HTTP requests while permitting localhost and verify navigation/settings still work. They do not stop the localhost server. The optional browser network indicator is advisory; it makes no remote connectivity probes.

License checks: `npm run licenses` inventories exact lockfile packages and hashes actual installed license files. MPL-2.0 build/test tools were separately reviewed; no reference tracker code is copied. `npm audit` is a network-dependent setup/release check, not a core runtime dependency.

Actual command outcomes and limitations are recorded in `phase-status.md`. Automated accessibility checks complement keyboard and visual inspection; no claim of a full assistive-technology audit is made.
