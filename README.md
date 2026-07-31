# Critical Facilities Lab — MVP 0.1

This repository is the browser-only, offline training application for critical-facilities
operations. Phase 0 supplies its strict TypeScript/React/Vite foundation, local persistence
adapters, offline production shell, portable packaging, and verification tooling.

The current page is intentionally only a smoke-test page. Electrical and Mechanical Studio UI,
simulation state, equipment behavior, diagrams, controls, and scenarios are future phases.

## Prerequisites

- Node.js 20.19 or later and npm.
- Python 3.11 or later for the static-server tests and portable launcher.
- Playwright Chromium. Install it once with `npx playwright install chromium` if it is not
  already installed.

## Commands

```bash
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run build
npm run test:e2e
npm run package
```

`npm run test:e2e` builds the production application, starts the local static server, and proves
that the page reloads while the browser context is offline.

`npm run package` produces `release/critical-facilities-lab-phase0.zip`. See
[`docs/PORTABLE_DISTRIBUTION.md`](docs/PORTABLE_DISTRIBUTION.md) for launch instructions.

## Documentation

- [`CURRENT_TASK.md`](CURRENT_TASK.md) — active authorized phase.
- [`docs/PHASE_0_FOUNDATION.md`](docs/PHASE_0_FOUNDATION.md) — Phase 0 boundaries.
- [`docs/adr`](docs/adr) — architecture decisions.
- [`docs/MVP_0_1_SCOPE.md`](docs/MVP_0_1_SCOPE.md) — product scope.
