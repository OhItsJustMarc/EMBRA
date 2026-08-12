# Changelog

All notable changes to this project are documented in this file.

## 0.1.0 — 2026-08-11

### Added

- EMBRA MVP 0.1 release identity in the application footer, release-candidate checklist, current
  quick start, portable-operation guidance, manual acceptance matrix, training disclaimer, and
  recovery/troubleshooting instructions.
- SHA-256 sidecar generation for the phase-neutral portable ZIP plus `npm.cmd run verify:release`
  validation of archive contents, checksum, and absence of development source/tooling.
- Regression coverage for optional browser media-query APIs, repeated reset/presentation preference
  retention, release identity, archive metadata, and an occupied local-server port.

### Changed

- Reworked the application header into a compact two-tier operations/display hierarchy:
  live facility status and run controls lead, while direct Colorway, Motion, and Interaction Mode
  controls remain available with reduced helper copy and a compact auto-mode resolution label.
- Hardened display preferences for constrained web views without `matchMedia`; safe desktop
  defaults preserve the HMI when optional browser capabilities are unavailable.
- Improved the portable static-server diagnostic for port conflicts, kept foreground launcher
  shutdown attached to the server, and disabled production source maps in the portable build.
- Updated portable-package documentation to describe the current Phase 5 integrated HMI, stale
  service-worker recovery, checksum verification, and no-Node distribution boundary.

### Verified

- Phase 6 release gate passed: clean install, audit (0 vulnerabilities), dependency listing,
  typecheck, lint, formatting, 84 Vitest tests, 2 asset tests, 6 packaged-server tests,
  production build, 56 Playwright tests, portable packaging, archive/checksum verification,
  portable offline reload, and 6 direct Python static-server tests.
- User-confirmed release acceptance covered a fresh portable extraction, offline reload, supported
  desktop and tablet workflow, accessibility/performance review, electrical and mechanical review,
  and a pilot golden-scenario run with no unresolved critical defect.
- The release archive is `release/critical-facilities-lab-mvp-0.1.zip` with SHA-256
  `c126d3b9efcd2a3503b998d4c5394e476893fe9c72ba39fb433d521f42b30ce9`.

## 0.1.0-phase5 — 2026-08-09

### Added

- Integrated Utility Failure scenario hosted by the existing Phase 2 shared runtime, with nine cross-domain milestones, a simulation-time watchdog, terminal failure evidence, shared correlation tracing, deterministic reset/replay/checksum behavior, and JSON scenario/event-log export.
- Compact scenario HMI controls and status projection for start, abort, reset, milestones, blocking reason, result, and timing while preserving the accepted SCADA shell, themes, responsive layouts, accessibility, and six-row event timeline.
- Headless and browser regression coverage for nominal completion, Critical Load continuity, electrical-to-mechanical restoration order, integrated failure paths, stale-work reset, replay/checksum determinism, timeline evidence, responsive layout, touch targets, focus, and offline production reload.

### Changed

- Extended the single facility adapter to host scenario state and shared-correlation events; Electrical Studio and Mechanical Studio retain their accepted Phase 3 and Phase 4 domain behavior.
- Updated portable-package validation to require the Phase 5 integrated-scenario HMI marker.

### Verified

- Final Phase 5 gate passed: 77 Vitest tests, 2 asset tests, 5 packaged-server tests, 5 Python static-server tests, and 43 Playwright tests; typecheck, lint, formatting, production build, portable packaging, and offline reload passed.
- `npm.cmd audit` reports 0 vulnerabilities. The portable archive is `release/critical-facilities-lab-mvp-0.1.zip`.

## 0.1.0-phase4 — 2026-08-09

### Added

- Live deterministic Mechanical Studio Logic on the shared Phase 2 facility runtime: fixed chilled-water topology, Pump 1, Control Valve, Chiller 1, CRAH 1, headers, electrical dependency, restart automation, solver, failures, alarms, immutable event timeline, replay, checksum, and oscillation coverage.
- Mechanical HMI controls and faceplate projections for real shared-kernel equipment state, timers, permissives, interlocks, alarms, and event history, while preserving the accepted SCADA shell and Electrical Studio.
- Valve false-indication failure control with shared failure/alarm/state event evidence, position-disagreement presentation, clear/reset behavior, deterministic replay coverage, and end-to-end browser coverage.

### Changed

- Extended the single facility adapter to host the mechanical domain without introducing a separate mechanical runtime or duplicating shared simulation infrastructure.
- Updated the lockfile only for audited transitive security remediation: `fast-uri` 3.1.5, `js-yaml` 4.3.1, and `nanoid` 3.3.18; no direct dependency was added and no forced upgrade was used.

### Verified

- Final Phase 4 gate passed: 64 Vitest tests, 2 asset tests, 5 packaged-server tests, 5 Python static-server tests, and 41 Playwright tests; typecheck, lint, formatting, production build, portable packaging, and offline reload passed.
- `npm.cmd audit` reports 0 vulnerabilities. The portable archive is `release/critical-facilities-lab-mvp-0.1.zip`.

## 0.1.0-phase3 — 2026-08-09

### Added

- Electrical Studio Logic built on the shared deterministic simulation kernel: fixed topology definitions, breaker and source behavior, conductive-path solving, source capacity/loading and overload calculations, generator and UPS state machines, transfer control, alarms, failures, and immutable timeline events.
- Electrical regression coverage for breaker interlocks and failure modes, generator start/lockout/cooldown behavior, UPS battery/bypass/overload states, deterministic solver output, nominal and failed-transfer replay, snapshots, checksums, and oscillation reporting.
- Shared-kernel HMI adapters and browser coverage for electrical commands, clock controls, reset, real alarms/events, transfer operation, responsive layouts, local preferences, and offline reload.

### Changed

- Preserved the Phase 1 SCADA/HMI while connecting Electrical Studio presentation to real shared-kernel state; Mechanical Studio remains mocked and read-only.
- Refined the responsive header into clear brand, operational-status, display-preference, and command regions, while retaining the accepted theme system and touch/keyboard accessibility.

### Verified

- Accepted direct Windows gate: 44 Vitest tests, 2 asset tests, 5 packaged-server tests, 5 Python static-server tests, and 40 Playwright tests; typecheck, lint, formatting, production build, offline reload, and portable packaging passed.
- The regenerated portable archive is `release/critical-facilities-lab-mvp-0.1.zip`.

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
