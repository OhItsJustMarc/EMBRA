# Critical Facilities Lab — MVP 0.1

This repository is the browser-only, offline training application for critical-facilities
operations. Phase 0 supplies its strict TypeScript/React/Vite foundation, local persistence
adapters, offline production shell, portable packaging, and verification tooling.

Phase 1 provides the accepted fixed-diagram SCADA shell, local UI preferences, themes, and offline
support.

Phase 2 adds a headless deterministic kernel under `src/simulation`. Phase 3 adds the specialized,
React-free electrical domain under `src/electrical` and connects the Electrical Studio to its
immutable state snapshots. Electrical commands, breakers, generator transfer, UPS battery behavior,
alarms, failures, replay, and checksums are implemented.

Phase 4 adds the fixed chilled-water domain under `src/mechanical` to that same shared runtime. Pump,
valve, chiller, CRAH, flow/cooling solver, restart automation, mechanical alarms/failures, replay,
and live Mechanical Studio controls are implemented without thermal or rack modelling. The same fixed
SVG diagrams are used on tablet and desktop; motion and interaction-density preferences remain local
and offline.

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

- [`docs/PHASE_3_ELECTRICAL_STUDIO_LOGIC.md`](docs/PHASE_3_ELECTRICAL_STUDIO_LOGIC.md) —
  Phase 3 electrical behavior, values, and boundaries.

- [`docs/PHASE_4_MECHANICAL_STUDIO_LOGIC.md`](docs/PHASE_4_MECHANICAL_STUDIO_LOGIC.md)
  — Phase 4 mechanical behavior, assumptions, and shared-kernel boundary.

- [`CURRENT_TASK.md`](CURRENT_TASK.md) — active authorized phase.
- [`docs/PHASE_0_FOUNDATION.md`](docs/PHASE_0_FOUNDATION.md) — Phase 0 boundaries.
- [`docs/adr`](docs/adr) — architecture decisions.
- [`docs/MVP_0_1_SCOPE.md`](docs/MVP_0_1_SCOPE.md) — product scope.
