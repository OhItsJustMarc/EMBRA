# Current Task — MVP 0.2E: Cross-Domain Integration

## Objective

Integrate the completed MVP 0.2 electrical and mechanical runtimes into one deterministic facility model using the shared simulation kernel. Preserve the existing electrical and mechanical domain models; do not redesign them.

## Read before changing anything

Read AGENTS.md, this task file, HANDOFF_STATE.md, every file under project-input/mvp-0.2/, the 0.2A–0.2D completion documents, and relevant shared-kernel/electrical/mechanical source and tests. Inspect the real definitions and tests before editing. The frozen MVP 0.2 specification remains authoritative.

Use npm.cmd for Windows npm commands. Preserve browser-only offline operation, the React/domain boundary, typed commands, immutable events, simulation-time authority, deterministic snapshot/replay/checksum, stabilization, and oscillation protection.

## Cross-domain boundary

Electrical state provides immutable power-availability and capacity projections to mechanical. Mechanical reports immutable electrical-demand projections upstream. Actual delivered IT power determines cooling demand.

Neither domain may directly mutate the other. Do not create hidden event handlers that change another domain's runtime. Use typed integration contracts and shared-kernel projections only.

## In scope

- Electrical availability/capacity feeding mechanical equipment eligibility, including A/B mechanical power dependencies.
- Mechanical operating kW demand feeding electrical train, LV-bus, transformer, and generator loading without double counting.
- Required IT load, delivered IT power, unserved IT load, and cooling demand derived from delivered—not required—IT power.
- Facility service projection: IT power, cooling, electrical train/source posture, mechanical train state, availability, redundancy, and facility NORMAL, DEGRADED, CRITICAL, or FAILED classification.
- Canonical integrated reset/snapshot/replay/checksum covering both domains, shared scheduler, controllers, environmental inputs, failures, alarms, correlations, and facility projection.
- Cross-domain correlation continuity: directly caused consequences retain the root correlation; independent failures retain independent roots.
- Frozen zero-time stabilization order:

  1. commands, scheduled events, and failure changes
  2. electrical source and topology resolution
  3. UPS, STS, IT distribution, and load sharing
  4. mechanical electrical-power availability
  5. local mechanical runtime
  6. plant automation
  7. hydraulics and cooling capacity
  8. mechanical electrical demand
  9. electrical capacity/loading re-evaluation
  10. facility service projection
  11. alarms, events, and scenario milestones

Repeat zero-time stabilization to a fixed point; timers must not advance during it.

## Frozen engineering rules

- Normal IT requirement is 600 kW, with 350/250 kW A/B normal electrical split.
- If delivered IT power is 400 kW, unserved IT is 200 kW and cooling demand is 400 kW—not 600 kW.
- Mechanical demand uses frozen 0.2 values and variable-speed deterministic models. Do not double-count Chiller 2 integral condenser-fan load.
- Facility NORMAL requires required IT power, cooling, and redundancy. DEGRADED meets required IT/cooling but has degraded source posture or redundancy. CRITICAL has unmet IT power or cooling. FAILED has critical IT power unavailable.
- A/B restoration remains independent and must not be artificially synchronized. Restored preferred equipment becomes eligible/redundant but does not automatically steal lead back.

## Required headless integration tests

Add deterministic, React-free tests for:

- electrical-to-mechanical power dependencies;
- mechanical-to-electrical demand feedback and no double counting;
- delivered IT power to cooling-demand derivation;
- stabilization ordering and no hidden direct cross-domain mutation;
- A/B independence and asymmetric generator restoration;
- facility NORMAL/DEGRADED/CRITICAL/FAILED classification;
- cross-domain first-out/correlation and independent compound failures;
- canonical reset, snapshot/replay/checksum;
- all MVP 0.2A–0.2D and MVP 0.1 regressions;
- headless operation without React.

Cover at least these frozen failure paths:

1. full public utility loss through UPS ride-through, independent generator restoration, mechanical recovery, 600 kW cooling, and stable emergency operation;
2. Train A loss with IT redistribution and B-side mechanical takeover where capacity permits;
3. Generator A failure after source loss, including A UPS battery and B recovery;
4. CWP-1 failure leading to Chiller-1 protection and Chiller-2 recovery;
5. CRAH-1 loss with CRAH-2 takeover and no unnecessary refrigeration stage;
6. Train A unavailable plus high OADB producing capacity insufficiency and CRITICAL;
7. UPS-A output loss with dual-cord redistribution and STS A-to-B transfer;
8. independent compound failures with distinct correlations;
9. canonical facility reset;
10. deterministic integrated replay/checksum.

## Out of scope

Do not implement MVP 0.2F HMI/faceplate/alarm UI work, release artifacts or v0.2.0, scenario-library work, procedures, assessment, Data Hall thermal models, topology editing/custom facilities, cloud/backend, multiplayer, detailed power-flow, motor-start transient studies, or later roadmap work.

## Verification and completion

Before implementation, provide a concise plan covering requirements, current shared-kernel/electrical/mechanical boundaries, proposed integration structure, contract and stabilization design, tests, risks, and explicit confirmation that 0.2F and later work will not be implemented.

Run all applicable checks using npm.cmd, fix task-caused failures, and report requirements, files, dependencies, tests, actual results, limitations, and the next approved task.
