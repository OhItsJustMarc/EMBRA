# Handoff State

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
