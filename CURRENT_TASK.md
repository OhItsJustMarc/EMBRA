# Current Task — Phase 3 Electrical Studio Logic

Implement only Phase 3 from `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`.

Goal: make the Electrical Studio fully functional by building on the accepted Phase 2 shared simulation kernel. Keep all electrical operating logic headless and deterministic; React may submit typed commands and render derived state only.

Required deliverables:

- Utility source model
- Transformer model
- Breaker model
- Bus and load model
- Energized-path solver
- Capacity and overload calculation
- Generator state machine
- UPS state machine and battery model
- Main/generator breaker interlocks
- Utility-failure transfer controller
- Electrical alarms and failures
- Electrical equipment controls
- Electrical timeline integration

Phase 3 gate:

- Normal topology stabilizes.
- An open breaker never conducts.
- Commanded, physical, and indicated states can disagree.
- Prohibited paralleling is blocked.
- The nominal generator-transfer test passes.
- Every electrical failure variant has regression coverage.
- Electrical Studio uses real Phase 2 kernel state.

Do not implement Phase 4 mechanical behavior, mechanical path solving, golden-scenario execution, thermal or rack models, assessment, procedures, cloud functionality, multiplayer features, or topology editing.

Before changing code, read `AGENTS.md`, this task file, `HANDOFF_STATE.md`, `CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`, the Phase 0 and Phase 2 architecture documents, facility/scenario JSON, and the accepted Phase 1 HMI boundaries. Inspect the repository, state the smallest implementation plan, add or update tests, implement only Phase 3, run all applicable verification commands, update documentation, and provide the completion report required by `AGENTS.md`.
