# NutriLens

A personal, noncommercial, localhost-only nutrition website. This implementation is limited to Phase 0 and Phase 1 of [the supplied specification](IMPLEMENTATION_PLAN.md). It is not a complete food tracker yet: no catalog, diary records, recipes, charts, or recommendations are fabricated.

## Local setup

Use Node 26 LTS (validated with 26.11.1) and npm 11 (validated with 11.20.0). The Node release lifecycle and Vite engine requirements were checked during discovery: [Node releases](https://nodejs.org/en/about/previous-releases), [Vite guide](https://vite.dev/guide/). Exact dependencies are pinned in the lockfile. Installation needs internet; runtime assets are local.

```sh
cd /Users/mihirpandya/Documents/ChatGPT/Projects/NutriLens
npm ci
npm run dev
```

Open **http://localhost:5173**. Both development and preview bind only localhost, use port 5173, and fail if it is occupied. Keep the server running when internet is disconnected. Use the same browser profile and origin for saved preferences. No accounts, keys, paid services, analytics, service workers, PWA installation, camera, or cloud sync.

## Commands

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run licenses
npm run preview
```

`npm run check` runs formatting, lint, typecheck, unit/component tests and build. Browser tests are separate. For browser test setup, `npx playwright install chromium` downloads the free browser once; alternatively see `docs/testing.md` for the installed-browser option. The test runner starts a localhost development server if needed. Stop the dev server before preview; preview serves `dist` at the same fixed origin. Do not open `dist/index.html` with `file://`.

## Documentation

- [Phase status and actual validation results](docs/phase-status.md)
- [Architecture decisions](docs/architecture.md)
- [Design system](docs/design-system.md)
- [Current data dictionary](docs/data-dictionary.md)
- [Pinned repository research](docs/repository-review.md)
- [Food sources and future acquisition contract](docs/data-sources.md)
- [Privacy and browser storage](docs/privacy.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Execution plan](docs/execution-plan.md)
- [Validation instructions](docs/testing.md)
- [Release notes](docs/release-notes.md)

Screenshots: [desktop](docs/screenshots/today-desktop.png), [mobile](docs/screenshots/today-mobile.png), [dark desktop](docs/screenshots/today-dark-desktop.png). The implementation is on local branch `codex/phase-0-and-1` in this project-scoped Git repository; no remote or deployment is configured.

Next authorized work is Phase 2 only after a new instruction. No automatic data downloads occur in installation or builds.
