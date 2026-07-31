# Current Task — Phase 0

Implement only Phase 0 from `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`.

Create the strict TypeScript/React/Vite repository, test frameworks, offline shell foundation, persistence adapters, portable ZIP packaging, launchers, static Python server, documentation, and ADRs.

Do not implement the UI shell beyond a minimal smoke-test page.
Do not implement simulation, electrical, or mechanical behavior.

Required verification:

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

Stop after Phase 0 passes and provide the required completion report.
