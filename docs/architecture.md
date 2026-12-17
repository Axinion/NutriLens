# Architecture and decisions

## ADR 001: Clean React application

Use React, strict TypeScript, Vite, React Router, Tailwind CSS, small shadcn/ui-style primitives over Radix, and Lucide. Use npm with exact direct versions and a lockfile. System fonts and bundled original SVG artwork keep runtime assets local.

The [repository review](repository-review.md) precedes this decision. Both MIT candidates carry substantial runtime scope that would have to be removed, while the other four are GPL/AGPL. No tracker source, assets, or compiled food catalog is reused. Copying a mixed-source catalog would also obscure provenance and redistribution obligations. Build the narrower specification directly.

## ADR 002: Loopback origin and no backend

Serve only at `http://localhost:5173`; both Vite dev and preview bind `localhost` with `strictPort: true`. No backend, auth, secrets, proxy, service worker, PWA, external fonts, analytics, or cloud integration. CSP restricts runtime resources and connections to this origin (and its local development WebSocket). Offline means internet disconnected while the local server is running, not server-independent installation.

## ADR 003: Phased boundaries

Phase 0 establishes a tested bootstrap. Phase 1 delivers real shell interactions, navigation, preference storage and honest empty states. Feature availability pages communicate prerequisites; they do not expose pretend searches, recipe editors, charts, or logging buttons. User-entered targets are optional settings, never prescribed or compared with imaginary intake.

Dexie, MiniSearch, USDA ETL, catalog import, and custom foods begin in Phase 2 only. Chart and nutrition engine dependencies arrive when used. The deterministic engine precedes optional local AI. Stop after the authorized Phase 1 gate.

## ADR 004: Preference adapter before database

Store only a bounded, validated, versioned preferences document in localStorage: theme, units, optional dietary notes/exclusions, optional manually selected targets, calorie visibility, and onboarding state. Catch read/write failures, preserve corrupt or unsupported data until the user explicitly resets these preferences, and show a session-only warning when saving fails. No diary persistence exists in this release.

In Phase 2, migrate only a validated supported version into a Dexie transaction, confirm read-back, and remove the old key only after successful migration. Preserve unknown future versions and user data on failure. Goal history must be designed before diary comparisons in Phase 3; Phase 1 target preferences do not constitute historical goal records.

## ADR 005: Local calendar dates

Use explicit validated `YYYY-MM-DD` dates, format locally, and advance by calendar arithmetic rather than fixed millisecond intervals. Do not derive diary dates with UTC `toISOString()` slicing. No unlogged date is represented as zero intake. Tests cover DST transitions and year boundaries.

## ADR 006: Accessible interactions

Semantic links and landmarks, current-route indication, skip link, route focus management, Radix modal focus containment/restoration, visible focus, native fields, non-color state labels, reduced motion, 44px controls, chart alternatives when charts arrive. Verify responsive layouts at 360/768/1440px and automated accessibility plus keyboard flows. These checks do not establish universal browser or screen-reader conformance.
