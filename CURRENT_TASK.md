# Current Task — MVP 0.2D: Mechanical Controls / Instrumentation / Failures

## Objective

Add deterministic mechanical runtime controls, permissives, interlocks, protection, alarms,
instrumentation quality, failure injection, lead/lag automation, and recovery behavior on top of
the fixed MVP 0.2C mechanical topology. Do not redesign the MVP 0.2C architecture.

## Read before changing anything

Read `AGENTS.md`, this task file, `HANDOFF_STATE.md`,
`CODEX_MVP_0_1_IMPLEMENTATION_GUIDE.md`, every file under `project-input/mvp-0.2/`,
`docs/MVP_0_2C_MECHANICAL_ARCHITECTURE.md`, relevant shared-kernel source/tests, and the existing
MVP 0.2A/0.2B/0.2C definitions and tests. Inspect source and tests before changing them; the
frozen specification in `project-input/mvp-0.2/` is authoritative.

Use `npm.cmd` for all Windows npm commands. Preserve the browser-only/offline runtime, the Phase
2 shared headless kernel, typed commands and immutable events, simulation-time authority,
deterministic snapshot/replay/checksum behavior, and the React/domain boundary. React must
dispatch commands and render immutable projections; it must never directly mutate the mechanical
runtime.

## Runtime boundary

The shared kernel remains the sole orchestration runtime for clock, scheduler, command dispatch,
events, rules, failures, alarms, snapshots, reset, replay, checksum, stabilization, and
oscillation protection. The MVP 0.2C definition is the sole authority for fixed mechanical
topology and engineering values. MVP 0.2D may add a mechanical domain adapter, definitions,
reducers, controllers, rules, and presentation adapters, but it must not create a second
mechanical kernel, scheduler, or clock.

## In scope

### CHW Plant Controller and CHWPs

- CHW Plant Controller runtime.
- `CHWP-1` / `CHWP-2` start/stop state machines, VFD speed control, remote-DP control,
  minimum-flow protection, minimum-flow-bypass control, flow proof, low-flow trip timing, and
  pump failover.
- One-chiller and two-chiller flow rules.
- Normal lead posture: `CHWP-1` lead, `CHWP-2` standby; failure changes lead and restoration
  restores redundancy without immediate automatic failback.

### Chillers

- Chiller start permissives, start/shutdown/post-flow behavior, staging/destaging, and lead/lag
  selection.
- Chiller-1 evaporator-flow permissives/protection, `CWP-1` sequencing, condenser-flow proof,
  `CT-1`/basin dependencies, condenser-water temperature behavior, derating/protection, and
  latched trips/manual reset.
- Chiller-2 Circuit 2A/2B control, circuit/fan-group failure behavior, ambient capacity derating,
  high-ambient warning/protection, and latched trips/manual reset where frozen.
- Normal lead posture: Chiller-1 lead, Chiller-2 standby; failure changes lead and restoration
  restores redundancy without immediate automatic failback.

### CRAHs

- CRAH fan start/run states, airflow proof, fan-speed control, PICV control, supply-air control,
  cooling-capable versus airflow-available distinction, CRAH takeover, and cooling-limited
  behavior.
- Both CRAHs are active in the normal posture. A surviving CRAH takes load when the other fails;
  do not stage another chiller solely because one CRAH failed.

### Instrumentation, alarms, and failures

- Deterministic sensor quality: `GOOD`, `FAILED`, `STALE`, `FORCED`, and `SUSPECT`.
- Critical-proof versus supervisory sensor behavior and deterministic disagreement handling; no
  random normal measurement noise.
- Mechanical alarm classes/recovery, first-out root cause, correlation, consequential-alarm
  rationalization, acknowledgement, structured command rejection, typed initiating-cause failure
  injection, and simultaneous independent failures.
- Clearing an injected failure does not reset a latched trip. Acknowledgement is distinct from
  reset and from clearing a failure.

### Reset and replay

- Canonical mechanical runtime reset, deterministic replay, stable checksum, and shared-kernel
  oscillation reporting.

## Locked automation rules

### Normal posture

- `CHWP-1` lead; `CHWP-2` standby.
- Chiller-1 lead; Chiller-2 standby.
- Both CRAHs active and load-sharing.

### Flow rules

- One enabled chiller requires one CHWP, 210 GPM absolute minimum, and a 225 GPM control target.
- Two enabled chillers require both CHWPs, 420 GPM aggregate minimum, and a 450 GPM control
  target.
- A healthy chiller must be preserved when lag-pump failover restores required flow.

### Staging and destaging

- Stage the lag chiller immediately when the active chiller is unavailable/tripped.
- Stage after 10 seconds when available capacity is below demand or CHWS exceeds 47°F.
- Destage only when one chiller can carry load with at least 25 kW margin, CHWS is at or below
  46°F, and the condition has been stable for 120 seconds.
- Apply the frozen 30-second post-flow behavior before isolation/pump destage.

### Restoration and protection

- Local equipment protection overrides plant automation.
- Frozen protection/internal trips latch and require manual reset.
- Restoration restores redundancy but does not automatically fail back to the original lead.

## Out of scope

Do **not** implement MVP 0.2E electrical/mechanical demand coupling, facility-wide service
projection, expanded integrated scenarios, cross-domain stabilization ordering beyond required
seams, MVP 0.2F HMI/release work, release packaging, Data Hall thermal modeling, scenario
library, procedures, scoring/assessment, topology editing/custom facilities, cloud, or
multiplayer functionality.

## Required deterministic headless tests

Add React-free tests covering at minimum:

- pump startup and flow proof;
- lag-pump failover and preservation of a healthy chiller where flow recovers;
- one- and two-chiller minimum-flow rules and second-pump requirement before a second chiller;
- Chiller-1 condenser-flow permissives, CWP failure to Chiller-1 protection to Chiller-2
  recovery, and CT fan derating before trip;
- Chiller-2 one-circuit degraded operation, high-ambient derating, and high-ambient trip;
- CRAH airflow proof, takeover, and PICV stuck/failure behavior;
- CHWS-high and capacity-insufficient staging, 120-second stable destaging, and no automatic
  failback;
- rejected command versus failed start versus running trip;
- critical versus supervisory sensor failure;
- acknowledgement distinct from reset and clearing a failure distinct from reset;
- first-out/correlation and simultaneous independent failures;
- canonical reset, deterministic replay/checksum, and shared-kernel oscillation protection;
- all MVP 0.2A, MVP 0.2B, MVP 0.2C, and MVP 0.1 regressions;
- headless operation without React.

## Verification and completion

Before implementation, provide a concise plan covering requirements, existing mechanical and
shared-kernel architecture, proposed source tree, control/failure boundaries, tests, risks, and
explicit confirmation that MVP 0.2E and later phases will not be implemented.

Run all applicable verification using `npm.cmd`, fix failures caused by this task, and report
requirements, files, dependencies, tests, actual command results, limitations, and the next
approved task. Do not implement MVP 0.2E or any later gate.
