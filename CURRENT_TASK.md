# Current Task — Phase 5 Integrated Scenario

Implement only Phase 5 from `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`.

Goal: connect the accepted electrical-transfer and mechanical-recovery domains into one deterministic integrated scenario.

Required deliverables:

- Golden scenario fixture
- Cross-domain dependencies
- Scenario start, pause, step, speed, reset, and replay
- Failure injection panel
- Alarm acknowledgement
- Timeline causation tracing
- Stable emergency-operation completion condition
- Scenario and event-log export

Phase 5 gate:

- Golden scenario event order is locked.
- Critical-load interruption is 0 ms in the nominal run.
- Mechanical recovery follows electrical restoration.
- Every required failure variant produces expected alarms and final state.
- Reset/replay produces an identical checksum.

Do not begin Phase 6 hardening or release work. Preserve the accepted Phase 1 SCADA shell, Phase 3 Electrical Studio Logic, Phase 4 Mechanical Studio Logic, shared-kernel authority, offline runtime, and fixed topology.

Before changing code, read `AGENTS.md`, this task file, `HANDOFF_STATE.md`, `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`, the Phase 2 shared-kernel document, the Phase 3 and Phase 4 architecture documents, facility/scenario JSON, and accepted HMI boundaries. Inspect the repository, state the smallest implementation plan, add or update tests, implement only Phase 5, run all applicable verification commands, update documentation, and provide the completion report required by `AGENTS.md`.
