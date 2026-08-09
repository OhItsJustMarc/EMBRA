# EMMA MVP 0.1 — Critical Facilities Lab

**EMMA** means **Electrical & Mechanical Mastery Application**. This is an offline,
browser-only training simulator for a fixed critical-facilities electrical and chilled-water
train. It is a training aid, not a facility design tool, operating procedure, or control system.

The application has one authoritative source tree: `src/`. Vite development, production build,
preview, browser tests, and portable packaging all consume that source tree or its generated
`dist/` output. The portable package contains the production build only; it does not contain
Node.js, a backend, or source/tooling directories.

## MVP capabilities

- Fixed Electrical Studio: utility, breakers, transformer, generator, UPS, loads, alarms, and
  deterministic transfer behavior.
- Fixed Mechanical Studio: pump, valve, chiller, CRAH, restart behavior, alarms, and failures.
- Integrated Utility Failure scenario with shared correlation, milestones, replay, checksum, and
  JSON audit export.
- A React-free shared simulation kernel with simulation-time timers, immutable events,
  deterministic replay, reset, snapshots, checksums, and oscillation protection.
- Responsive SCADA HMI, ten persisted colorways, light/dark/system appearance, reduced/off motion,
  touch interaction mode, keyboard navigation, visible focus, and 44 px primary targets.
- Service-worker-backed offline reload with no required external runtime requests.

The training values and fixed behavior are documented in
[`docs/PHASE_3_ELECTRICAL_STUDIO_LOGIC.md`](docs/PHASE_3_ELECTRICAL_STUDIO_LOGIC.md),
[`docs/PHASE_4_MECHANICAL_STUDIO_LOGIC.md`](docs/PHASE_4_MECHANICAL_STUDIO_LOGIC.md), and
[`docs/PHASE_5_INTEGRATED_SCENARIO.md`](docs/PHASE_5_INTEGRATED_SCENARIO.md).

## Development and production preview

Prerequisites for repository work: Node.js 20.19+ with npm, Python 3.11+, and Playwright Chromium
(`npx playwright install chromium` if needed).

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run preview
```

Vite prints the preview address (normally `http://127.0.0.1:4173`). Use `Ctrl+C` to stop it. The
development server is available with `npm.cmd run dev`; it and preview are expected to render the
same HMI because both use the same `src/` tree and Vite configuration.

## Portable quick start

1. Create or obtain `release/critical-facilities-lab-mvp-0.1.zip` and its adjacent
   `critical-facilities-lab-mvp-0.1.zip.sha256` checksum file.
2. Extract the ZIP to a normal user-writable folder outside this repository. Paths with spaces are
   supported.
3. On Windows, double-click `launch.bat`. On macOS/Linux, run `sh launch.sh`.
4. Open `http://127.0.0.1:8000/` if the browser does not open automatically.
5. Keep the launcher window open. Press `Ctrl+C` or close that window to stop the local server.

The Windows shortcut is optional: run `Install Desktop Shortcut.bat` after extraction. If the
extracted folder moves, run the installer again. Python 3 is required (`py -3` or `python` on
Windows; `python3` on macOS/Linux); Node.js is not required for the portable application.

Validate an artifact before distribution:

```powershell
npm.cmd run package
npm.cmd run verify:release
Get-FileHash release\critical-facilities-lab-mvp-0.1.zip -Algorithm SHA256
```

The hash must match the single SHA-256 line in the generated `.sha256` file. See
[`docs/PORTABLE_DISTRIBUTION.md`](docs/PORTABLE_DISTRIBUTION.md) for launch, shutdown, cache, and
port-recovery details.

## Offline and recovery guidance

- First load while online/local-server-connected so the service worker can cache the production
  shell. Subsequent reloads work offline; Electrical Studio, Mechanical Studio, the scenario,
  themes, local preferences, alarms, events, reset, and replay remain local.
- The app makes no required external runtime request. Do not use browser privacy mode when testing
  persistence, because that mode can limit IndexedDB.
- If an older package appears after an update, close all EMMA tabs, unregister the old service
  worker/clear site data for `127.0.0.1`, reopen the current package, and reload once while the
  launcher is running. The current worker removes stale caches automatically.
- If port 8000 is already in use, close the other local application or process identified by the
  launcher diagnostic, then launch again. The server is intentionally bound only to `127.0.0.1`.
- Invalid, missing, blocked, or corrupted UI preferences fall back to safe defaults. Simulation
  reset clears facility/scenario failures and alarms while retaining presentation preferences.

## Scope and limitations

MVP 0.1 deliberately omits thermal/rack/Data Hall modelling, hydraulic physics, procedures,
assessment/scoring, topology editing, multiple-train optimization, synchronization switching,
cloud/backend services, multiplayer, and 3D rendering. It must not be used to operate equipment or
make engineering decisions. Review the fixed training assumptions before using it in instruction.

## Verification and release evidence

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

The release-candidate matrix, manual device/pilot checklist, dependency posture, and known
limitations are in [`docs/RELEASE_CANDIDATE_CHECKLIST.md`](docs/RELEASE_CANDIDATE_CHECKLIST.md).

## Additional documentation

- [`CURRENT_TASK.md`](CURRENT_TASK.md) — active authorized work.
- [`HANDOFF_STATE.md`](HANDOFF_STATE.md) — accepted-phase history and handoff.
- [`docs/MVP_0_1_SCOPE.md`](docs/MVP_0_1_SCOPE.md) — product boundary.
- [`docs/ACCEPTANCE_CRITERIA.md`](docs/ACCEPTANCE_CRITERIA.md) — acceptance criteria.
- [`docs/adr`](docs/adr) — architecture decisions.
