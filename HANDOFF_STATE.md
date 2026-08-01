# Handoff State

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

- `release/critical-facilities-lab-phase0.zip`
- Full path: `C:\Users\helgh\Documents\AI - Training Simulator\CODEX - Project EMMA\critical-facilities-lab-codex-mvp01\critical-facilities-lab\release\critical-facilities-lab-phase0.zip`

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

- Filename: `critical-facilities-lab-phase0.zip`
- Location: `release/critical-facilities-lab-phase0.zip`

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
