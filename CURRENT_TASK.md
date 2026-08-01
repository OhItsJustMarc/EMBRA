# Current Task — Phase 2 Shared Simulation Kernel

Implement only Phase 2 from `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`.

Goal: create the deterministic headless simulation engine. Keep all simulation and domain logic outside React so the Phase 1 UI remains a presentation layer.

Required deliverables:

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

Phase 2 gate:

- Kernel tests run without React.
- Identical inputs produce identical state and event order.
- No domain code uses wall-clock time.
- Every state change generates an event.
- Invalid rules and paths fail clearly.
- Snapshot restore and replay tests pass.

Do not implement Phase 3 electrical equipment logic, Phase 4 mechanical equipment logic, integrated scenarios, thermal or rack models, assessment, procedures, cloud functionality, multiplayer features, or topology editing.

Before changing code, read `AGENTS.md`, this task file, `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`, the Phase 0 architecture documents, and the Phase 1 HMI boundaries. Inspect the repository, state the smallest implementation plan, add or update tests, implement only Phase 2, run all applicable verification commands, and provide the completion report required by `AGENTS.md`.
