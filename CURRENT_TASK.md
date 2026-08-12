# Current Task — MVP 0.2C: Mechanical Architecture Expansion

## Objective

Expand the headless fixed mechanical facility definition and static topology/dependency model from
the MVP 0.1 single-loop model to the frozen MVP 0.2 common-loop A/B reference-facility
architecture. This is an architecture-only phase: controls, automation, protection, failures,
alarms, and HMI work remain deferred to later approved gates.

## Read before changing anything

Read `AGENTS.md`, this task file, `HANDOFF_STATE.md`,
`CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`, every file under `project-input/mvp-0.2/`, and the
relevant existing mechanical source and tests. Inspect existing definitions before changing them;
do not use historical MVP 0.1 documentation as the authority for the expanded facility.

Use `npm.cmd` for all Windows npm commands. Preserve the browser-only/offline runtime, the Phase
2 headless shared kernel, typed commands, immutable events, simulation-time authority,
deterministic snapshot/replay/checksum behavior, and the React/domain boundary.

## In scope

Implement a fixed, headless mechanical definition and static topology/dependency model for the
frozen MVP 0.2 facility.

### Electrical connection points

- `LV-BUS-A` → `MECH-SWBD-A`.
- `LV-BUS-B` → `MECH-SWBD-B`.
- No mechanical switchboard tie.

### Train A

- `MECH-SWBD-A`, Chiller-1 electrical connection, `MCC-A`, `CHWP-1`, `CWP-1`, `CT-1` fan,
  `CRAH-PANEL-A`, `CRAH-1`, and Mechanical Controls-A.

### Train B

- `MECH-SWBD-B`, Chiller-2 electrical connection, `MCC-B`, `CHWP-2`, `CRAH-PANEL-B`, `CRAH-2`,
  and Mechanical Controls-B.

### Common chilled-water architecture

- Common CHWR, parallel `CHWP-1`/`CHWP-2`, common pump discharge, parallel Chiller-1/Chiller-2
  evaporator paths, common CHWS, parallel CRAH-1/CRAH-2 branches, and common CHWR return.
- Physical/static definitions for chiller evaporator isolation valves; Chiller-1 condenser-water
  isolation/path assets; CRAH isolation valves; CRAH two-way PICVs; and the normally closed
  CHWS-to-CHWR minimum-flow bypass.
- CHWS/CHWR temperature sensing, system-flow and remote-DP measurement, chiller evaporator-flow
  measurements, and CRAH branch-flow measurements.
- CHW Plant Controller definition/interface and VFD-equipped pump/fan architecture only.
- Chiller-1 condenser loop: `CT-1 basin → CWP-1 → Chiller-1 condenser → CT-1 → basin`.
- Chiller-2 air-cooled two-circuit and condenser-fan-group physical architecture.

Use all frozen IDs, ratings, and engineering values from `project-input/mvp-0.2/`. Establish one
authoritative executable mechanical engineering-definition source and derive solvers/tests from it
to avoid duplicate ratings, topology IDs, or constants.

## Static model requirements

The React-free headless model must represent and prove:

- `CHWP-1` and `CHWP-2` are common-loop pumps rather than dedicated chiller pumps.
- Either CHWP can hydraulically support either chiller when its static path permits it.
- Chiller-1 and Chiller-2 are parallel evaporator paths, and CRAH-1/CRAH-2 are parallel load
  branches.
- Chiller-1 has a separate condenser-water heat-rejection path; Chiller-2 has the defined
  air-cooled heat-rejection architecture.
- Train A/B electrical dependencies are assigned correctly and no hidden ATS or mechanical
  switchboard tie exists.
- Common-loop connectivity and repeated solves are deterministic.
- Frozen design ratings are represented without an additive “sum every cooling device” capacity
  model; static capacity/path projection respects valid operating paths and bottlenecks.

## Out of scope

Do **not** implement MVP 0.2D controls, including pump start/stop or failover automation, CHW DP
or minimum-flow-bypass control, flow-proof timers, chiller enable/start/staging/destaging,
Chiller-1 condenser-water protection, CT control/derating, Chiller-2 ambient derating/staging,
CRAH fan/valve control or takeover, sensor failures, alarms/trips/interlocks, lead/lag automation,
no-auto-failback runtime behavior, or mechanical failure injection.

Also do **not** implement MVP 0.2E cross-domain integration, mechanical electrical-demand
feedback, facility-service projection, expanded scenarios, MVP 0.2F HMI/release work, Data Hall
thermal modeling, a scenario library, topology editing/custom facility authoring, procedures,
assessment, cloud, or multiplayer functionality.

Where a minimum static invariant prevents an impossible graph, add only that invariant. Do not
pull 0.2D runtime behavior forward.

## Required tests

Add deterministic React-free tests proving at minimum:

- Complete mechanical topology initializes with unique, stable asset IDs.
- Correct Train A/B electrical assignments and no mechanical switchboard tie.
- `CHWP-1` can connect to either chiller and `CHWP-2` can connect to either chiller.
- Chillers are parallel rather than series, and CRAHs are parallel load branches.
- The Chiller-1 condenser-water loop and Chiller-2 air-cooled circuit/fan-group architectures
  exist correctly.
- Required isolation, PICV, minimum-flow-bypass, and sensor/meter assets exist.
- Frozen engineering values originate from one authority.
- Static cooling/path capacity does not double count equipment.
- Repeated solves produce the same projection and checksum where supported.
- Existing MVP 0.2A, MVP 0.2B, and MVP 0.1 regressions remain green.
- No React or browser dependency is required for kernel/model tests.

## Verification and completion

Before implementation, provide a concise plan covering requirements, existing architecture,
proposed source tree, definition authority, static model/projection changes, tests, risks, and
explicit confirmation that 0.2D and later phases will not be implemented.

Run all applicable verification commands with `npm.cmd`, fix failures introduced by the task, and
report requirements, files, dependencies, tests, actual command results, limitations, and the next
approved task. Do not implement MVP 0.2D or any later gate.
