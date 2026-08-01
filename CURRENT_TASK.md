# Current Task — Phase 1 UI Shell

Implement only Phase 1 from `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`.

Required UI:

- Responsive application shell
- Header with facility name, mode, simulation time, and run controls
- Electrical Studio navigation
- Mechanical Studio navigation
- Equipment inspector
- Automation and logic panel
- Active alarms panel
- Event timeline
- Failure-injection panel
- Fixed SVG electrical diagram
- Fixed SVG mechanical diagram
- Desktop layout
- 1280×800 Android-tablet layout
- Keyboard and touch accessibility
- Primary touch targets at least 44×44 CSS pixels

Use mocked, read-only equipment state.

Do not implement:

- Simulation kernel
- Breaker logic
- Generator logic
- UPS logic
- Pump logic
- Chiller logic
- CRAH logic
- Automation execution
- Failure behavior
- Scenario execution
- Thermal or rack models
- Topology editing

Keep state types and component boundaries ready for the later headless simulation kernel.

Run all applicable verification commands:

```bash
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run build
npm run test:e2e
npm run package
```

Add Playwright coverage for:

- Electrical and Mechanical Studio navigation
- Equipment selection
- Inspector updates
- Alarm and timeline panels
- 1280×800 layout
- 44×44 touch targets
- Keyboard navigation
- Offline reload

Stop after the complete Phase 1 gate passes. Provide the completion report required by `AGENTS.md`.
