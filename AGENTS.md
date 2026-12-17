# NutriLens contributor rules

- Follow `IMPLEMENTATION_PLAN.md` Revision 2 and the user's current phase authorization. Phase 2 is authorized; stop before Phase 3. Commit and push the tested work to `Axinion/NutriLens` as explicitly requested.
- Localhost only, port 5173, strict port. Never bind LAN interfaces, deploy, or add accounts, telemetry, external runtime assets, cloud sync, paid APIs, or billing-enabled services.
- No PWA, service worker, barcode, camera, or optional AI dependencies in this release foundation.
- Preserve all existing work. This directory is the complete project boundary; do not stage or change sibling projects or the parent Git repository.
- Use strict TypeScript and accessible, responsive React components. Every visible action must work; explain unavailable routes and hide unimplemented controls. Never invent diary totals or production foods.
- Core data is local. Unknown nutrients remain unknown; snapshots and goal history must be immutable when introduced. USDA provenance and deterministic math precede AI.
- At each authorized phase start, record files, dependencies, deliverables, and acceptance criteria in `docs/phase-status.md`. Record actual check results, known issues, and next actions before advancing.
- Required gates: clean install, format check, lint, typecheck, unit/component tests, browser tests appropriate to the phase, production build, and rendered UI inspection. Never label an unrun check as passed.
- Inspect actual licenses and pinned commits before copying code. Keep notices. Do not copy GPL/AGPL reference code into this MIT application.
- Adult general wellness only. No automatic calorie prescription, deficiency diagnosis, allergy-safety claims, weight requirement, or compensatory prompts.
