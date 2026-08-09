# Handoff State

## Phase 4 — Accepted and closed

### Completed deliverables

- Connected the fixed Mechanical Studio to the authoritative Phase 2 shared simulation runtime without creating a second mechanical kernel. React submits typed commands and renders immutable shared-kernel projections only.
- Added headless, deterministic Pump 1, Control Valve, Chiller 1, CRAH 1, headers, Mechanical Distribution dependency, boolean-gated fixed-train solver, mechanical restart controller, shared failures, alarms, replay, checksums, and oscillation reporting.
- Implemented Pump 1 states `STOPPED`, `START_REQUESTED`, `STARTING`, `RUNNING`, `FAILED_TO_START`, `TRIPPED`, and `UNAVAILABLE`; valve commanded/physical/indicated/controller-observed position; chiller availability and capacity states; and CRAH airflow/cooling states.
- Added deterministic mechanical restoration: `WAITING_FOR_POWER` → `VALIDATING_RESTORATION` → `STARTING_PUMP` → `WAITING_FOR_FLOW` → `ENABLING_CHILLER` → `WAITING_FOR_CHILLER` → `STARTING_CRAH` → `COMPLETE`.
- Preserved the accepted Phase 3 Electrical Studio and Phase 1 SCADA shell, themes, accessibility, responsive layouts, IndexedDB preferences, offline operation, and six-row scrollable event timeline.
- Resolved the final valve indication-mismatch acceptance gap: the Mechanical Studio exposes `valve-false-indication`; activation/clearing use `mechanical.failure.set`, retain commanded/physical/controller-observed behavior, drive the existing `valve-position-disagreement` alarm, and produce shared immutable failure, alarm, and mechanical-state evidence.

### Shared-kernel architecture

- `src/simulation` remains the only owner of simulation time, scheduler, command results, immutable events, failures, alarms, snapshots, reset, replay, checksums, stabilization, and oscillation protection.
- `src/electrical/kernel.ts` hosts the single combined facility adapter and delegates mechanical definitions, handlers, solver passes, restart decisions, alarm predicates, and presentation adapters to `src/mechanical`.
- `src/app` renders read-only projections and dispatches typed electrical or mechanical commands. It does not mutate equipment runtime state.

### Engineering assumptions and fixed solver

- Flow is a deterministic boolean-gated `45 L/s` fixed value, not a hydraulic calculation; it is reported only with confirmed pump flow and an open valid valve path.
- Pump start / failed-start timeout / flow confirmation: 2 s / 6 s / 1 s. Valve motion: 1 s. Chiller start / failed-enable timeout: 5 s / 12 s. CRAH fan start: 1 s. Restoration validation / timeout: 2 s / 30 s.
- Fixed normal delivered cooling is the conservative 800 kW minimum of the 900 kW chiller and 800 kW CRAH; a capacity-limited failure derates it to 400 kW.

### Failures, alarms, determinism, and replay evidence

- Shared failure variants cover pump failed start/trip/feed loss/false-running indication, flow-switch loss, valve failed open/closed/stuck/false indication, chiller failed enable/trip/capacity limitation, CRAH fan failure, mechanical control-power loss, and restart timeout.
- Alarm predicates cover power loss, pump and flow failures, valve failure and position disagreement, chiller failures, capacity limitation, CRAH airflow/cooling, and restart timeout; they activate, acknowledge, and clear through immutable shared events.
- Mechanical regression tests prove deterministic nominal outputs, failed restart replay, valve false-indication activation/clear/reset/replay, matching event order and checksum, and shared-kernel oscillation detection.

### Security remediation

- `package-lock.json` was updated without adding direct dependencies or using `--force`: `fast-uri` 3.1.5, `js-yaml` 4.3.1, and `nanoid` 3.3.18.
- Final `npm.cmd audit` result: PASS, 0 vulnerabilities.

### Commands actually run and final results

- `npm.cmd run typecheck` — PASS.
- `npm.cmd run lint` — PASS.
- `npm.cmd run format:check` — PASS.
- `npm.cmd run test` — PASS: 64 Vitest tests, 2 asset tests, and 5 packaged-server tests.
- `npm.cmd run build` — PASS.
- `npm.cmd run test:e2e` — PASS: 41 Playwright tests.
- `npm.cmd run package` — PASS.
- `npm.cmd audit` — PASS: 0 vulnerabilities.
- `python -m unittest discover -s tests/server -v` — PASS: 5 tests.

### Portable package

- `release/critical-facilities-lab-mvp-0.1.zip`
- Full path: `C:\Users\helgh\Documents\AI - Training Simulator\CODEX - Project EMMA\critical-facilities-lab-codex-mvp01\critical-facilities-lab\release\critical-facilities-lab-mvp-0.1.zip`

### Known limitations

- The model intentionally omits pump curves, hydraulic balancing, pipe friction, refrigerant thermodynamics, water chemistry, CFD, room/rack temperatures, and thermal modelling.
- Phase 5 integrated scenario orchestration, procedures, assessment, cloud/backend functionality, multiplayer, and topology editing remain out of scope.

### Next approved phase

Phase 5 — Integrated Scenario.

## Phase 3 — Accepted and closed

### Completed deliverables

- Implemented the fixed MVP electrical topology in a headless electrical domain layered on the accepted `src/simulation` shared kernel. React submits typed commands and renders immutable shared-kernel snapshots; it does not mutate electrical runtime state.
- Added the Utility A, transformer, bus/load, Main Breaker A, Generator Breaker A, Generator A, and UPS A models; conductive-path solving; source-capacity/loading calculations; overload handling; and electrical presentation adapters.
- Completed breaker command, motion-delay, control-power, trip, trip-latch, reset, lockout, indication-failure, failed-motion, and prohibited-paralleling behavior with rejection evidence.
- Added Generator A and UPS A state machines, simulation-time timers, electrical dependencies, alarms, failures, snapshot/reset/replay/checksum coverage, transfer automation, and deterministic stabilization/oscillation reporting.
- Completed the full utility-failure transfer through the shared kernel, including main-open validation, correlation propagation, timeline events, real alarm rendering, and HMI controls for the authoritative simulation clock.
- Preserved the accepted Phase 1 SCADA/HMI design, themes, local display preferences, responsive header/layouts, six-row scrollable event timeline, offline operation, and mocked read-only Mechanical Studio.

### Architecture boundary

- `src/simulation` owns deterministic orchestration: clock, scheduler, command dispatch/results, immutable event application, timers, rules, failures, alarm foundations, snapshots, reset, replay, checksums, stabilization, and oscillation detection.
- `src/electrical` owns electrical definitions, reducers/domain handlers, solver passes, controller logic, domain events, and presentation adapters.
- `src/app` components render shared-kernel state and submit commands only. The Mechanical Studio remains a Phase 1 mock until Phase 4.

### Files created and materially modified

- Created the electrical domain under `src/electrical`, electrical unit tests under `tests/unit/electrical`, Phase 3 architecture documentation, display-preference components/state, brand assets/components, and related asset/theme tests.
- Updated the shared simulation contracts and kernel, application shell, diagrams, faceplate, theme/presentation modules, responsive styles, Vite/package configuration, packaging checks, browser regression coverage, and Phase 3 documentation.

### Commands actually run and accepted results

The following direct Windows verification was accepted for Phase 3:

- `npm.cmd ci` — PASS.
- `npm.cmd run typecheck` — PASS.
- `npm.cmd run lint` — PASS.
- `npm.cmd run format:check` — PASS.
- `npm.cmd run test` — PASS: 44 Vitest tests, 2 asset tests, and 5 packaged-server tests.
- `python -m unittest discover -s tests/server -v` — PASS: 5 tests.
- `npm.cmd run build` — PASS.
- `npm.cmd run test:e2e` — PASS: 40 Playwright tests.
- `npm.cmd run package` — PASS.

Accepted manual and browser verification also confirmed the six-row scrollable event timeline, full utility-failure transfer through the shared kernel, offline production reload, and responsive header geometry.

### Determinism and replay evidence

- Independent nominal electrical runs produce identical event order, sequence numbers, relevant payloads, final state, and checksum.
- Snapshot restore and replay reproduce the electrical runtime; transfer-failure replay preserves controller, event, alarm, and checksum outcomes.
- Electrical stabilization uses the shared bounded mechanism, with an intentionally oscillating fixture reported rather than permitted to run indefinitely.

### Portable package

- `release/critical-facilities-lab-mvp-0.1.zip`
- Full path: `C:\Users\helgh\Documents\AI - Training Simulator\CODEX - Project EMMA\critical-facilities-lab-codex-mvp01\critical-facilities-lab\release\critical-facilities-lab-mvp-0.1.zip`

### Known limitations

- The Mechanical Studio is still mocked and read-only; no mechanical state machines, hydraulic solver, recovery controller, or mechanical failures exist yet.
- The MVP remains a fixed-topology training simulator with no thermal/rack model, procedures, assessment, cloud/backend service, multiplayer capability, or topology editor.

### Next approved phase

Phase 4 — Mechanical Studio Logic.

## Phase 2 — Accepted and closed

### Completed deliverables

- Added a deterministic, React-free shared simulation kernel in `src/simulation`.
- Added an authoritative simulation clock with explicit start, pause, step, speed, and advance APIs; it has no wall-clock authority.
- Added typed command validation, accepted/rejected command results, immutable causally correlated domain events, and reducer-based runtime state updates.
- Added immutable definitions, separate runtime state, generic commanded/physical/indicated/controller-observed equipment state, deterministic scheduling, and simulation-time timers.
- Added restricted typed rule evaluation without `eval`, `new Function`, or executable imports; permissive and interlock evidence is retained on rejected commands.
- Added generic controller transitions, alarm activation/clearing, failure activation/clearing, stabilization with iteration protection and oscillation reporting, snapshots, reset, replay, and canonical state checksums.
- Added generic source, switch, load, controller, and alarm fixtures exclusively for kernel tests. No electrical or mechanical operating behavior was added.

### Kernel architecture summary

- `src/simulation/types.ts` defines the immutable definition, command, event, runtime-state, snapshot, and result contracts.
- `src/simulation/kernel.ts` is the React-free facade that validates commands and applies domain events through reducers.
- `state.ts`, `rules.ts`, `checksum.ts`, and `immutable.ts` isolate runtime creation, typed expressions, canonical checksums, and frozen-value handling.
- `fixtures.ts` provides generic test data only; it contains no electrical or mechanical operating model.

### Files created

- `src/simulation/checksum.ts`, `fixtures.ts`, `immutable.ts`, `index.ts`, `kernel.ts`, `rules.ts`, `state.ts`, and `types.ts`.
- `tests/unit/simulation/kernel.test.ts` and `tests/unit/packageArtifact.test.ts`.
- `docs/PHASE_2_SHARED_SIMULATION_KERNEL.md`.

### Files modified

- `package.json`, `package-lock.json`, and `scripts/package.mjs`.
- `README.md`, `CHANGELOG.md`, `HANDOFF_STATE.md`, and `docs/PORTABLE_DISTRIBUTION.md`.

### Commands and event systems

- Commands: clock start, pause, set speed, step, advance; equipment command; timer start; scheduler schedule; controller signal; failure activate and clear; stabilize; reset.
- Immutable events: command accepted/rejected, clock, scheduler, timer, equipment, controller, alarm, failure, stabilization, reset, and snapshot restoration.
- Events carry deterministic sequence numbers plus causation and correlation IDs.

### Commands actually run

- `npm.cmd ci`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd run format`
- `npm.cmd run format:check`
- `npm.cmd run test`
- `npm.cmd run build`
- `npm.cmd run test:e2e`
- `npm.cmd run package`

### Actual results

- Dependency installation: PASS (transitive `glob` deprecation warnings only).
- Typecheck: PASS.
- Lint: PASS.
- Formatting check: PASS.
- Unit and server tests: PASS — 5 Vitest files / 20 tests, including 14 dedicated kernel tests and portable-artifact naming coverage; 5 Python static-server tests.
- Production build: PASS — 40 modules transformed; PWA precache generated with 10 entries.
- Browser tests: PASS — 18 Playwright tests.
- Portable packaging: PASS.

### Determinism evidence

- Tests prove exact stepping, paused-clock rejection, same-time scheduler insertion ordering, timer expiry from simulation time, causal/correlation metadata, immutable events, deterministic controller transitions, snapshot restoration, replayed event order, and matching final checksums.
- The kernel test environment is Node-only and imports no React or browser APIs.
- Snapshot restoration reproduces the exact captured state; recorded commands replay with matching event order and checksum; stable and oscillating rule fixtures produce explicit, deterministic outcomes.

### Portable package

- `release/critical-facilities-lab-mvp-0.1.zip`
- Full path: `C:\Users\helgh\Documents\AI - Training Simulator\CODEX - Project EMMA\critical-facilities-lab-codex-mvp01\critical-facilities-lab\release\critical-facilities-lab-mvp-0.1.zip`
- The release directory contains this approved MVP 0.1 archive only; the stale Phase 0-named artifact was removed.

### Known limitations

- The Phase 1 HMI remains presentation-only and is not connected to the kernel.
- Generic fixtures do not implement breaker, generator, UPS, pump, chiller, valve, CRAH, electrical path, mechanical path, transfer, thermal, or scenario behavior.
- Kernel snapshots and replay remain in memory during Phase 2; persistence integration is deferred until a later approved task.

### Next approved phase after Phase 2 acceptance

Phase 3 — Electrical Studio Logic.

## Phase 1 — Accepted and closed

### Completed deliverables

- Delivered the responsive browser-only SCADA/HMI shell with Electrical and Mechanical Studio navigation, fixed SVG diagrams, selectable equipment, a mock equipment faceplate, automation, alarms, event timeline, and failure-injection panels.
- Added clear normal, selected, warning, alarm, unavailable, energized, and de-energized visual treatments using read-only mock equipment and event data. No operating simulation logic was added.
- Added persistent local UI preferences through the existing IndexedDB persistence foundation, including studio selection and the SCADA theme preference.
- Delivered the accepted theme system: light and dark themes, Matrix Green, Equinix-inspired styling, and additional SCADA presentation variants. Equipment-label overflow is corrected across supported layouts.
- Implemented keyboard navigation, visible focus states, touch-friendly controls, and supported desktop and 1280 x 800 tablet layouts.
- Aligned development, production build, preview, browser tests, and portable packaging on the same authoritative `src/` application tree and generated `dist/` output. Updated service-worker handling supports clean offline reload verification.

### Commands actually run

- `npm.cmd ci`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd run format`
- `npm.cmd run format:check`
- `npm.cmd run test`
- `npm.cmd run build`
- `npm.cmd run test:e2e`
- `npm.cmd run package`

### Actual results

- Dependency installation: PASS (only deprecation notices from transitive packages).
- Typecheck: PASS.
- Lint: PASS.
- Formatting check: PASS after running the repository formatter.
- Unit and server tests: PASS — 3 Vitest files / 5 tests and 5 Python static-server tests.
- Production build: PASS — 40 modules transformed; PWA precache generated with 10 entries.
- Browser tests: PASS — 18 Playwright tests, including navigation, selection, inspector, panels, fixed SVG visibility, accessibility, responsive tablet layout, local preferences, external-request absence, and offline reload.
- Portable packaging: PASS.

### Portable package

- `release/critical-facilities-lab-mvp-0.1.zip`
- Full path: `C:\Users\helgh\Documents\AI - Training Simulator\CODEX - Project EMMA\critical-facilities-lab-codex-mvp01\critical-facilities-lab\release\critical-facilities-lab-mvp-0.1.zip`

### Manual portable-package results

- Development, production preview, and the regenerated portable package display the same Phase 1 SCADA/HMI.
- Light, dark, Matrix Green, and Equinix-inspired themes work; the theme preference persists locally.
- Equipment labels remain legible without overflow.
- Offline reload works after clearing old service-worker registrations and caches.
- The portable package launches successfully and contains the current HMI.

### Known limitations

- All equipment, alarms, events, automation, controls, and failures are mocked and read-only.
- There is no simulation clock, command processing, electrical or mechanical behavior, alarm evaluation, failure engine, scenario runtime, thermal model, assessment, procedures, cloud service, or topology editing.
- A browser that already has an obsolete service worker for the same origin may require its old cache and registration to be cleared before it loads the updated production assets.

### Next approved phase

Phase 2 — Shared Simulation Kernel.

## Phase 0 — Accepted and closed

### Completed deliverables

- Strict TypeScript, React, and Vite workspace with ESLint, Prettier, Vitest, and Playwright.
- Offline PWA production build with local service-worker assets.
- IndexedDB preferences and record-persistence adapters.
- Portable ZIP packaging with Windows and macOS/Linux launchers, a local Python static server,
  and portable-distribution documentation.
- Windows Desktop shortcut installer.
- Windows launcher lifecycle coverage: direct server Ctrl+Break shutdown, batch-launch startup,
  child-process cleanup, and immediate port-8000 rebind.
- Architecture decision records and Phase 0 foundation documentation.

### Commands actually run

PowerShell uses `npm.cmd` in this environment because the `npm` script shim is blocked.

- `python -m unittest discover -s tests/server -v`
- `netstat -ano | findstr :8000`
- `npm.cmd run typecheck`
- `npm.cmd run lint`
- `npm.cmd run format:check`
- `npm.cmd run test`
- `npm.cmd run build`
- `npm.cmd run test:e2e`
- `npm.cmd run package`

### Actual results

- Server tests: PASS — 5 tests.
- Typecheck: PASS.
- Lint: PASS.
- Format check: PASS.
- Unit tests: PASS — 3 Vitest tests.
- Production build: PASS.
- Browser tests: PASS — 1 Playwright production offline-reload test.
- Portable packaging: PASS.
- Portable Windows launcher: PASS.
- Offline operation: PASS.
- Server shutdown and port release: PASS; `netstat` showed no port-8000 `LISTENING` process.

### Portable package

- Historical Phase 0 filename: `critical-facilities-lab-phase0.zip`.
- The Phase 0-named artifact has been superseded; the current portable release is
  `release/critical-facilities-lab-mvp-0.1.zip`.

### Manual portable-package results

- Extracted portable ZIP, Windows launcher, localhost:8000 application access, offline operation,
  and server shutdown/port release: accepted as PASS by the user.
- Automated packaged-artifact lifecycle coverage also confirmed local serving, Ctrl+Break server
  shutdown, child-process exit, and immediate port-8000 rebind.

### Known limitations

- The portable package requires Python 3 and an available local TCP port 8000 on Windows.
- The macOS/Linux launcher supports `APP_PORT`; the Windows launcher intentionally uses port 8000.
- The Desktop shortcut must be recreated if the extracted package folder is moved.
- The launcher command window remains open while serving; close it or press Ctrl+C to stop the
  local server.

### Next approved phase

Phase 1 — UI Shell, using mocked read-only equipment state only.
