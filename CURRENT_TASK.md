# Current Task — MVP 0.2A: Electrical Architecture Expansion

## Objective

Expand the fixed built-in electrical definition and headless topology/capacity model to the locked
MVP 0.2 A/B reference-facility architecture.

## Read before changing anything

Read `AGENTS.md`, this task file, `HANDOFF_STATE.md`,
`CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`, every file under `project-input/mvp-0.2/`, and the
relevant existing source and tests. Treat the frozen 0.2 specification set as the authority for
planned values. Inspect current definitions before changing them; do not trust historical MVP 0.1
documentation as a description of the new architecture.

Use `npm.cmd` for all Windows npm commands. Preserve the browser-only/offline runtime, the Phase 2
headless shared kernel, typed commands, immutable events, simulation-time authority, deterministic
snapshot/replay/checksum behavior, and the React/domain boundary.

## In scope

- 13.2 kV public service and A/B utility feeders.
- MV Bus A/B, Generator A/B physical topology, and the normally-open MV tie as a physical asset.
- Transformer and LV Bus A/B physical topology.
- UPS A/B architecture definitions and interfaces, including output switchboards.
- PDU A/B, busway/RPP topology, 30 logical racks with Rack PDU/PSU paths, and the physical STS
  inputs/path plus PDU-S/RPP-S.
- Mechanical-switchboard electrical connection points only.
- All frozen ratings from `06-engineering-values-and-ratings.md`.
- Static energized, connectivity, capacity, and load-solving projections.
- Exact 600 kW IT accounting, normal 350 kW A / 250 kW B allocation, and dual-cord
  single-path redistribution.
- Deterministic headless regression coverage.

Before adding executable expanded definitions, establish one authoritative fixed-definition source
and reconcile the audited historical UPS discrepancy (`mvp01-facility.json` 1,000 kW vs live
engineering 750 kW) to the frozen 750 kW-per-UPS value. Do not leave duplicated 0.2 engineering
values without a stated authority.

## Out of scope

- New transfer automation, full MV-tie command/interlock behavior, or source-paralleling logic
  beyond a minimum static solver safety invariant.
- Transformer thermal protection; UPS operational bypass sequencing; STS auto-transfer controls;
  or new 0.2B failure, alarm, instrumentation, or protection timers.
- Mechanical topology or controls; cross-domain demand feedback; HMI work; scenario library;
  thermal/rack modelling; topology editor or custom authoring.
- Short-circuit, coordination, arc-flash, conductor-sizing, detailed power-flow, detailed battery
  sizing, hydraulic/refrigerant/CFD modelling, cloud/backend, or certification claims.

Where solver safety requires a minimum static invariant, add only that invariant. Do not pull 0.2B
controls into 0.2A.

## Required tests

- Expanded normal fixture and stable unique IDs.
- A/B independence, normally-open tie, and no accidental cross-train energization.
- Transformer nominal-voltage propagation and downstream physical connectivity.
- UPS, PDU, busway, RPP, rack, and STS path existence.
- Exact 600 kW accounting; normal 350/250 allocation; and dual-cord redistribution.
- Capacity projection with no double counting.
- Existing MVP 0.1 regressions remain green.
- Kernel tests run without React or a browser.

## Verification and completion

Run all applicable verification commands with `npm.cmd`, fix failures introduced by this work, and
report the AGENTS-required requirements, files, dependencies, tests, commands, actual results,
limitations, and next approved task. Do not implement 0.2B or any later gate.
