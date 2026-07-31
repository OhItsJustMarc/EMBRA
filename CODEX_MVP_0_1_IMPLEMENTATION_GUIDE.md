# Critical Facilities Lab
## Codex MVP 0.1 Implementation Guide

## 1. Mission

Build an offline browser application for training data-center critical-facilities operations.

MVP 0.1 contains only:

1. A polished application shell
2. An Electrical Studio with complete operating logic
3. A Mechanical Studio with complete operating logic
4. Shared automation, alarm, event, failure, simulation-time, reset, and replay systems
5. One integrated utility-failure and mechanical-recovery scenario
6. Portable offline distribution

MVP 0.1 excludes thermal simulation, rack temperatures, Data Hall Studio, assessment, procedures, topology editing, cloud services, multiplayer, and 3D rendering.

---

## 2. Product Outcome

A learner must be able to:

- Open the application without internet access
- Navigate between Electrical and Mechanical Studios
- Read fixed SVG diagrams
- Select and inspect equipment
- Issue commands
- See commanded, physical, indicated, and controller-observed states
- Understand permissives and interlocks
- Watch automated sequences and timers
- Inject failures
- Review alarms and causal event history
- Pause, step, accelerate, reset, snapshot, and replay the simulation
- Run the utility-failure and mechanical-recovery scenario deterministically

---

## 3. Non-Negotiable Architecture

- Production runtime is browser-only.
- Use strict TypeScript, React, Vite, SVG, and IndexedDB.
- No required backend, cloud service, CDN, remote font, telemetry, or account.
- Core simulation must run without React.
- React may submit commands and render state; it must not mutate simulation state directly.
- All state changes occur through commands and immutable domain events.
- All timers use authoritative simulation time.
- Definitions, runtime state, commands, events, persistence, and presentation layout remain separate.
- Imported documents are validated.
- Do not use `eval`, `new Function`, or imported executable scripts.
- Diagrams are fixed and data-driven for MVP 0.1.
- Do not build a drag-and-drop topology editor.

---

## 4. MVP 0.1 System

### Electrical Studio

```text
Utility A
→ Main Breaker A
→ Transformer A
→ Critical Bus A
→ UPS A
→ Critical Load

Generator A
→ Generator Breaker A
→ Critical Bus A

Critical Bus A
→ Mechanical Distribution
```

Required equipment:

- Utility source
- Generator
- Transformer
- Breaker
- Bus
- UPS
- Electrical load
- Mechanical distribution load
- Control-power dependencies

Required breaker behavior:

- Open, close, trip, and reset
- Commanded position
- Physical position
- Indicated position
- Opening and closing delays
- Control-power dependency
- Trip latch
- Mechanism-ready state
- Lockout
- Failed to open
- Failed to close
- False-open indication
- False-closed indication
- Detailed command-rejection explanation

Required electrical logic:

- Source availability
- Conductive paths
- Bus energization
- Active source
- Connected load
- Available capacity
- Loading percentage
- Overload
- Prohibited source paralleling
- Generator transfer automation
- UPS battery operation

### Mechanical Studio

```text
Mechanical Distribution
→ Chilled-Water Pump 1
→ Chiller 1
→ Chilled-Water Supply
→ Control Valve
→ CRAH 1
→ Chilled-Water Return
→ Chilled-Water Pump 1
```

Required equipment:

- Pump
- Chiller
- CRAH
- Control valve
- Supply and return headers
- Electrical dependency
- Flow dependency
- Cooling dependency
- Basic sensors

Required mechanical logic:

- Electrical-power availability
- Pump start, stop, trip, reset, and failed start
- Flow availability
- Chiller enable, start, trip, reset, and failed enable
- Minimum-flow permissive
- Valve commanded, physical, and indicated position
- Valve failure and stuck-position behavior
- CRAH fan availability
- CRAH airflow availability
- CRAH cooling availability
- Available cooling capacity
- Mechanical restart automation

---

## 5. Shared Runtime Systems

Implement once and reuse in both studios:

- Simulation clock
- Event scheduler
- Commands and command validation
- Immutable events
- Runtime state
- Typed rule evaluator
- Permissives and interlocks
- Timers
- Finite-state controllers
- Failure injection
- Alarm evaluation
- Causation and correlation IDs
- Stabilization loop
- Oscillation protection
- Snapshots
- Reset
- Deterministic replay
- IndexedDB persistence
- Import and export

Every selected automated equipment item must expose:

- Current controller state
- Active step
- Inputs and outputs
- Active timer and remaining duration
- Permissive results
- Interlock results
- Last transition
- Timeout or failure condition

---

## 6. Golden Scenario

### Utility Failure and Mechanical Recovery

```text
Normal utility operation
→ Utility A fails
→ UPS transfers to battery
→ Utility-loss validation timer expires
→ Generator A starts
→ Generator A stabilizes
→ Main Breaker A opens
→ Generator Breaker A closes
→ Critical Bus A restores
→ UPS returns online
→ Mechanical Distribution restores
→ Pump restart timer expires
→ Pump starts
→ Flow confirms
→ Chiller enables and starts
→ CRAH cooling becomes available
→ System reaches stable emergency operation
```

Nominal acceptance:

- Critical load interruption is 0 ms.
- Utility and generator never parallel.
- Generator breaker cannot close until Main Breaker A is confirmed open.
- Cooling is not declared available before power, flow, chiller, valve, and CRAH requirements are valid.
- Final state is deterministic.
- Reset and replay produce the same event order and final state.

Required failure variants:

Electrical:

- Generator failed to start
- Main breaker failed to open
- Generator breaker failed to close
- Breaker indication mismatch
- Breaker control-power loss
- UPS battery low
- UPS battery depleted
- Electrical overload
- Automation timeout

Mechanical:

- Pump failed to start
- Flow switch failed
- Chiller failed to enable
- Chiller tripped
- CRAH fan failed
- Valve stuck closed
- Valve indication mismatch
- Mechanical automation timeout

---

## 7. Project Timeline

Codex must complete phases in order. Do not begin the next phase until the current gate passes.

### Phase 0 — Repository and Offline Foundation

Goal: establish a reproducible, portable application foundation.

Deliver:

- Strict TypeScript workspace
- React and Vite
- ESLint and Prettier
- Vitest and Playwright
- Static production build
- Service worker and local PWA assets
- IndexedDB adapter
- Preferences adapter
- Portable ZIP packaging
- Windows launcher
- macOS/Linux launcher
- Python static server with no simulation logic
- Offline documentation
- Architecture Decision Records

Gate:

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

Phase 0 is not complete until the production build reloads offline in a browser test.

### Phase 1 — UI Shell

Goal: deliver the learner workspace using mocked read-only state.

Deliver:

- Header with facility, mode, simulation time, and run controls
- Studio navigation
- Electrical Studio route
- Mechanical Studio route
- Equipment inspector
- Automation/logic panel
- Active alarms panel
- Event timeline
- Failure panel
- Responsive tablet layout
- Keyboard and touch accessibility
- Fixed SVG electrical diagram
- Fixed SVG mechanical diagram

Gate:

- No simulation logic inside React
- Primary controls are at least 44×44 CSS pixels
- Desktop and 1280×800 tests pass
- No required hover or right-click workflow
- Mock states render correctly
- UI shell works offline

### Phase 2 — Shared Simulation Kernel

Goal: create the deterministic headless engine.

Deliver:

- Simulation clock
- Scheduler
- Command/result types
- Event catalog
- Runtime state
- Snapshots and replay
- Restricted rule evaluator
- Permissives and interlocks
- Timers
- Finite-state controller runtime
- Alarm engine
- Failure engine
- Stabilization loop
- Oscillation detection
- State checksum

Gate:

- Kernel tests run without React
- Identical inputs produce identical state and event order
- No domain code uses wall-clock time
- Every state change generates an event
- Invalid rules and paths fail clearly
- Snapshot restore and replay tests pass

### Phase 3 — Electrical Studio Logic

Goal: make the Electrical Studio fully functional.

Deliver:

- Utility source model
- Transformer model
- Breaker model
- Bus and load model
- Energized-path solver
- Capacity and overload calculation
- Generator state machine
- UPS state machine and battery model
- Main/generator breaker interlocks
- Utility-failure transfer controller
- Electrical alarms and failures
- Electrical equipment controls
- Electrical timeline integration

Gate:

- Normal topology stabilizes
- Open breaker never conducts
- Commanded, physical, and indicated states can disagree
- Prohibited paralleling is blocked
- Generator transfer nominal test passes
- All electrical failure variants have regression tests
- Electrical Studio uses real kernel state

### Phase 4 — Mechanical Studio Logic

Goal: make the Mechanical Studio fully functional.

Deliver:

- Pump state machine
- Valve state machine
- Chiller state machine
- CRAH state machine
- Mechanical path solver
- Flow availability
- Cooling availability and capacity
- Electrical dependencies
- Mechanical restart controller
- Mechanical alarms and failures
- Mechanical equipment controls
- Mechanical timeline integration

Gate:

- Flow is unavailable without a valid pump and valve path
- Chiller cannot become available without power and flow
- CRAH airflow and cooling are separate states
- Mechanical restart nominal test passes
- All mechanical failure variants have regression tests
- Mechanical Studio uses real kernel state

### Phase 5 — Integrated Scenario

Goal: connect electrical transfer and mechanical recovery.

Deliver:

- Golden scenario fixture
- Cross-domain dependencies
- Scenario start, pause, step, speed, reset, and replay
- Failure injection panel
- Alarm acknowledgement
- Timeline causation tracing
- Stable emergency-operation completion condition
- Scenario and event-log export

Gate:

- Golden scenario event order is locked
- Critical load interruption is 0 ms in nominal run
- Mechanical recovery follows electrical restoration
- Every required failure variant produces expected alarms and final state
- Reset/replay produces identical checksum

### Phase 6 — MVP 0.1 Hardening and Release

Goal: produce the release candidate.

Deliver:

- Clean-machine portable-package test
- Physical Android tablet validation
- Offline reload test
- Performance and accessibility review
- Electrical engineering review
- Mechanical engineering review
- Quick-start and user guides
- Known limitations and training disclaimer
- Version, changelog, ZIP, and SHA-256 checksum

Gate:

- All required commands pass
- No required external runtime requests
- Portable ZIP launches on supported desktops
- Tablet workflow is usable
- Pilot users can complete the golden scenario
- No unresolved critical defect

---

## 8. Codex Task Rules

For each task Codex must:

1. Read `AGENTS.md`, `CURRENT_TASK.md`, and relevant documents.
2. Identify requirement IDs.
3. Inspect existing code before editing.
4. State the smallest implementation plan.
5. Add or update tests.
6. Implement only the current task.
7. Run relevant commands and fix failures.
8. Update documentation.
9. Report actual results.

Codex must not:

- Implement future phases early
- Add large frameworks without justification
- Replace fixed diagrams with an editor
- Introduce cloud services
- Move simulation logic into React
- Claim tests passed without running them
- Silently change engineering values
- Treat indicated state as physical truth

---

## 9. Required Completion Report

At the end of each task:

- Requirements addressed
- Files created and modified
- Dependencies added and justification
- Tests added
- Commands actually run
- Actual pass/fail results
- Known limitations
- Recommended next task

---

## 10. Definition of MVP 0.1 Done

MVP 0.1 is done when a learner can:

1. Launch the application offline.
2. Navigate between Electrical and Mechanical Studios.
3. Operate supported equipment.
4. Observe permissives, interlocks, automation states, and timers.
5. Trigger utility failure.
6. Observe UPS and generator transfer.
7. Observe mechanical restart.
8. Inject electrical and mechanical failures.
9. Diagnose the system using alarms and event causation.
10. Reset and deterministically replay the scenario.
11. Use the application on desktop and Android tablet.
12. Run the packaged application without Node.js or internet access.
