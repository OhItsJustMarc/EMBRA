# Current Task — Phase 4 Mechanical Studio Logic

Implement only Phase 4 from `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`.

Goal: make the Mechanical Studio fully functional while continuing to use the accepted shared simulation kernel. Keep all mechanical operating logic headless and deterministic; React may submit typed commands and render derived state only.

Required deliverables:

- Pump state machine
- Valve state machine
- Chiller state machine
- CRAH state machine
- Mechanical path solver
- Flow availability
- Cooling availability and capacity
- Electrical dependencies
- Mechanical restart controller
- Mechanical alarms and failures
- Mechanical equipment controls
- Mechanical timeline integration

Phase 4 gate:

- Flow is unavailable without a valid pump and valve path.
- Chiller cannot become available without power and flow.
- CRAH airflow and cooling are separate states.
- The mechanical-restart nominal test passes.
- Every mechanical failure variant has regression coverage.
- Mechanical Studio uses real shared-kernel state.

Do not implement Phase 5 integrated-scenario behavior, golden-scenario execution, cross-domain recovery orchestration, thermal or rack models, assessment, procedures, cloud functionality, multiplayer features, or topology editing.

Before changing code, read `AGENTS.md`, this task file, `HANDOFF_STATE.md`, `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`, the Phase 0, Phase 2, and Phase 3 architecture documents, facility/scenario JSON, and the accepted Phase 1 HMI boundaries. Inspect the repository, state the smallest implementation plan, add or update tests, implement only Phase 4, run all applicable verification commands, update documentation, and provide the completion report required by `AGENTS.md`.
