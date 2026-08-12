# EMBRA

EMBRA is an offline, browser-based training simulator for fixed critical-facilities electrical and
chilled-water systems. Learners operate a deterministic facility model, inject faults, observe
automation, and investigate alarms and causal events without touching a live plant.

EMBRA is training software. It is not an operating procedure, facility controller, facility-design
tool, or substitute for qualified engineering judgment.

## Planned reference-facility expansion

MVP 0.1 is the released baseline. MVP 0.2 — Reference Facility Expansion is planned work, not a
current product capability. It will expand the built-in fixed reference facility into independent
A/B electrical and mechanical trains while preserving EMBRA's offline, deterministic, shared-kernel
architecture. It does not introduce topology editing or custom facility authoring; those remain
deferred to EMBRA 2.0 or later. See the [MVP 0.2 specification freeze](docs/MVP_0_2_SPEC_FREEZE_AUDIT.md)
and the [frozen reference-facility specification](project-input/mvp-0.2/00-scope-and-design-rules.md).

## MVP 0.1 capabilities

- Electrical and Mechanical Studios backed by one shared, headless simulation kernel.
- Fixed engineering diagrams, selectable equipment, operator faceplates, keyboard navigation, and
  touch-viable controls.
- A dark-only SCADA interface with persisted colorway, motion, and interaction preferences.
- Simulation-time Run, Pause, Step, speed, and Reset controls. State changes use typed commands
  and immutable events.
- Offline operation after the initial local load, with no required external runtime requests.
- A portable Windows package that runs locally without Node.js or an internet connection.

## Electrical Studio

The fixed electrical one-line includes Utility A, Main Breaker A, Transformer A, Critical Bus A,
Generator A, Generator Breaker A, UPS A, Critical Load, and Mechanical Distribution.

Learners can inspect commanded, physical, indicated, and controller-observed equipment states;
review permissives, interlocks, timers, alarms, and recent events; and operate supported
electrical controls. The model covers conductive paths, energization, source capacity and loading,
breaker interlocks, generator transfer, UPS battery support, overloads, and electrical failures.

## Mechanical Studio

The fixed chilled-water P&ID includes Mechanical Distribution, Chilled-Water Pump 1, Chiller 1,
Chilled-Water Supply, Control Valve, CRAH 1, and Chilled-Water Return.

The model represents electrical dependency, pump/valve/chiller/CRAH states, flow and cooling
availability, restart automation, equipment failures, alarms, and event history. It is a fixed,
deterministic training model—not a hydraulic or thermodynamic calculation.

## Integrated Scenario

The Integrated Utility Failure scenario coordinates the electrical transfer and mechanical restart
sequence. It tracks nine milestones from utility loss and UPS support through generator-backed
power, pump flow, chiller availability, CRAH cooling, and stable emergency operation.

The nominal scenario keeps the Critical Load supported while usable UPS battery capacity is
available. Scenario state, event evidence, reset, deterministic replay, checksum, and JSON log
export are available in the application.

## Failure injection, alarms, and events

Use Failure Injection controls to activate and clear the existing electrical and mechanical
training faults. Active conditions evaluate through the shared alarm engine; alarms can be
acknowledged and clear when their underlying condition clears.

The Event Timeline shows immutable, time-ordered evidence for commands, equipment changes,
controller transitions, failures, alarms, and scenario milestones. It preserves causation and
correlation information for diagnosis.

## Deterministic simulation

The React interface renders read-only projections and sends typed commands to the shared kernel.
The kernel owns simulation time, scheduling, timers, rules, controllers, alarms, failures,
snapshots, reset, replay, checksums, stabilization, and oscillation protection.

Given the same initial state and commands, EMBRA produces the same state and event order. Reset
clears facility/scenario failures and alarms while preserving presentation preferences.

## Offline operation

The production application is a browser-only PWA. On the first local load, allow the service
worker to finish caching the production shell. Subsequent reloads work offline and do not require
external runtime requests.

If an update appears to show an older interface, close EMBRA browser tabs, clear site data
(including service-worker registrations and caches) for `127.0.0.1`, reopen the current package,
and reload once while the launcher is running. Avoid browser private mode when testing
persistence, because it can limit IndexedDB.

## Portable Windows distribution

The release artifact is `critical-facilities-lab-mvp-0.1.zip`. It contains the production
application, service worker, a loopback-only Python static server, Windows launchers, a
desktop-shortcut installer, and distribution guidance. It does not contain source code, tests, a
Node.js runtime, or a backend.

### Install and extract

1. Obtain the ZIP and its adjacent `.sha256` checksum file.
2. Optionally verify the download:

   ```powershell
   Get-FileHash critical-facilities-lab-mvp-0.1.zip -Algorithm SHA256
   ```

   Compare the result with `critical-facilities-lab-mvp-0.1.zip.sha256`.

3. Extract the ZIP to a normal user-writable folder outside this repository. Paths with spaces are
   supported.
4. Ensure Python 3 is available as `py -3` or `python`. Node.js is not required.

### Launch

1. Open the extracted `critical-facilities-lab` folder.
2. Double-click `launch.bat`.
3. In a browser, open `http://127.0.0.1:8000/`.

The current Windows launcher starts the attached local server, but **does not automatically open a
browser** and does not stop when a browser tab/window closes. The command window remains the
server lifecycle owner.

To create a desktop shortcut, run `Install Desktop Shortcut.bat` after extraction. Recreate the
shortcut if the extracted folder is moved.

### Shutdown and port recovery

Press `Ctrl+C` in the launcher window or close that window to stop the attached server and release
port 8000. Closing the browser alone does not stop the server.

If port 8000 is already in use, close the other local process and launch again. The server binds
only to `127.0.0.1`; it does not expose EMBRA on the network.

## Supported display and device targets

The responsive operator workspace is verified for:

- 1280 × 800 tablet layout, including Android-tablet touch use
- 1366 × 768, 1536 × 864, 1920 × 1080, and 1920 × 1200 desktop layouts
- QHD, 4K, and ultrawide desktop sanity checks

Primary touch controls are approximately 44 CSS pixels where practical. Keyboard focus is visible,
and standard operator paths do not require hover or right-click interaction.

## Release quality

The release gate includes strict TypeScript checking, linting, formatting, a clean dependency
installation and security audit, 88 Vitest tests, 2 asset tests, 6 packaged-server tests, 58
Playwright browser tests, production build and PWA checks, portable archive/checksum verification,
portable offline reload, and Windows launcher lifecycle coverage.

For repository verification:

```powershell
npm.cmd ci
npm.cmd audit
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd run test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run package
npm.cmd run verify:release
npm.cmd run verify:portable
python -m unittest discover -s tests/server -v
```

## Operational-training scope and limitations

EMBRA uses fixed training assumptions and deliberately excludes thermal, rack, Data Hall,
hydraulic, refrigerant, CFD, and facility-design modelling. It also excludes procedures,
assessment/scoring, instructor tooling, scenario authoring, topology editing, synchronization or
automatic transfer switching, cloud/backend services, multiplayer, and 3D rendering.

Do not use EMBRA to operate equipment, commission a facility, design a facility, or make
engineering decisions.

## Detailed documentation

- [Portable distribution](docs/PORTABLE_DISTRIBUTION.md)
- [Release-candidate checklist](docs/RELEASE_CANDIDATE_CHECKLIST.md)
- [Electrical Studio Logic](docs/PHASE_3_ELECTRICAL_STUDIO_LOGIC.md)
- [Mechanical Studio Logic](docs/PHASE_4_MECHANICAL_STUDIO_LOGIC.md)
- [Integrated Scenario](docs/PHASE_5_INTEGRATED_SCENARIO.md)
- [MVP 0.2 specification freeze](docs/MVP_0_2_SPEC_FREEZE_AUDIT.md)
- [MVP 0.2 reference-facility specification](project-input/mvp-0.2/00-scope-and-design-rules.md)
- [MVP scope](docs/MVP_0_1_SCOPE.md)
- [Acceptance criteria](docs/ACCEPTANCE_CRITERIA.md)
- [Architecture decisions](docs/adr)
