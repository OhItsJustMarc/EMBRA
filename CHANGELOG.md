# Changelog

All notable changes to this project are documented in this file.

## 0.1.0-phase2 — 2026-08-01

### Added

- Deterministic headless simulation kernel with an explicit simulation clock, typed command/result contracts, immutable domain events, runtime reducers, scheduler, simulation-time timers, controller transitions, alarm and failure foundations, stabilization, snapshots, reset, replay, and state checksums.
- Restricted typed rule expressions for generic permissives, interlocks, alarm conditions, controller guards, and stabilization rules; dynamic code execution is not used.
- Generic-only source, switch, load, controller, and alarm fixtures plus Node-only kernel regression coverage.

### Verified

- Kernel tests prove deterministic time, scheduling, command validation, state separation, timer behavior, rules, controller transitions, alarms, failures, snapshots, replay, checksum matching, stable convergence, and oscillation reporting.
- Final gate passed: 20 Vitest tests, 5 Python static-server tests, 18 Playwright tests, production build, and portable packaging.

### Changed

- Portable release output now derives its phase-neutral MVP 0.1 filename from package metadata.

## 0.1.0-phase1 — 2026-08-01

### Added

- Responsive SCADA/HMI shell with Electrical and Mechanical Studios, fixed SVG diagrams, selectable equipment, mock faceplate, automation panel, active alarms, event timeline, and failure-injection panel.
- Read-only mock equipment, event, and alarm presentation data, with component boundaries prepared for a future headless simulation kernel.
- Persistent local UI preferences, including the selected studio and SCADA theme.
- Keyboard navigation, visible focus styling, touch-friendly controls, and desktop plus 1280 x 800 tablet layouts.
- SCADA theme system with light, dark, Matrix Green, Equinix-inspired, and related presentation variants.
- Playwright coverage for Phase 1 navigation, selection and inspector updates, fixed diagrams, accessibility, responsive layout, local preferences, offline reload, and runtime request isolation.

### Changed

- Development, build, production preview, test, and packaging workflows now use the authoritative `src/` application tree and generated `dist/` output.
- Improved service-worker update handling and packaging verification so the current HMI is preserved in preview and the portable ZIP.
- Corrected equipment-label overflow in the SCADA diagrams.

### Verified

- Typecheck, lint, formatting, unit/server tests, production build, browser tests, and portable packaging all passed.

## 0.1.0-phase0 — 2026-07-31

### Added

- Strict TypeScript React/Vite foundation with offline PWA assets, IndexedDB persistence, and
  automated unit, browser, and static-server coverage.
- Portable offline ZIP distribution with Windows and macOS/Linux launchers and a Desktop shortcut
  installer.
- Local Python static server with safe SPA routing and explicit Windows lifecycle regression tests.

### Verified

- Production build reloads offline.
- Portable Windows launch, static serving on port 8000, process shutdown, and immediate port
  release.
