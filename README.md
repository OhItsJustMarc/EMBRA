# Critical Facilities Lab — MVP 0.1

This repository is the browser-only, offline training application for critical-facilities
operations. Phase 0 supplies its strict TypeScript/React/Vite foundation, local persistence
adapters, offline production shell, portable packaging, and verification tooling.

Phase 1 provides a read-only Electrical and Mechanical Studio shell with fixed diagrams, mocked
equipment details, local UI preferences, and offline support. Simulation state, equipment behavior,
command execution, and scenarios remain future phases.

Phase 2 adds a headless deterministic kernel under `src/simulation`. It is intentionally not wired
to the accepted Phase 1 HMI and contains generic test fixtures only; electrical and mechanical
operating behaviour remains out of scope until later phases.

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
npm run preview
npm run test:e2e
npm run package
```

## Phase 1 manual production preview

Build the production application and serve the generated `dist` directory locally:

```powershell
npm run build
npm run preview
```

Vite reports the local preview address (normally `http://localhost:4173`). Stop the preview with
`Ctrl+C` after completing the manual check.

`npm run test:e2e` builds the production application, starts the local static server, and proves
that the page reloads while the browser context is offline.

`npm run package` produces `release/critical-facilities-lab-mvp-0.1.zip`. See
[`docs/PORTABLE_DISTRIBUTION.md`](docs/PORTABLE_DISTRIBUTION.md) for launch instructions.

## Documentation

- [`docs/PHASE_2_SHARED_SIMULATION_KERNEL.md`](docs/PHASE_2_SHARED_SIMULATION_KERNEL.md) —
  Phase 2 kernel boundaries and replay contract.

- [`CURRENT_TASK.md`](CURRENT_TASK.md) — active authorized phase.
- [`docs/PHASE_0_FOUNDATION.md`](docs/PHASE_0_FOUNDATION.md) — Phase 0 boundaries.
- [`docs/adr`](docs/adr) — architecture decisions.
- [`docs/MVP_0_1_SCOPE.md`](docs/MVP_0_1_SCOPE.md) — product scope.
