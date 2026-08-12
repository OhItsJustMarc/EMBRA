# MVP 0.2B - Electrical Controls, Instrumentation, and Failures

## Scope delivered

MVP 0.2B adds a headless electrical-control adapter for the fixed MVP 0.2A reference
facility. It implements deterministic breaker motion and state divergence, A/B utility-loss
transfer, generator start/lockout, MV tie safety, transformer lockout, UPS operating and bypass
sequences, STS transfer protection, instrumentation quality, alarms, injected causes, and
snapshot/reset/replay/checksum behavior.

The adapter is deliberately not an HMI or a second simulator runtime. It does not add the MVP
0.2C mechanical architecture, cross-domain demand feedback, scenarios, or an expanded topology
presentation.

## Runtime boundary

[`src/simulation/kernel.ts`](../src/simulation/kernel.ts) remains the only orchestration runtime.
[`src/electrical/mvp02/controls.ts`](../src/electrical/mvp02/controls.ts) supplies one electrical
domain adapter to that shared kernel:

- the shared clock advances every control timer in simulation time;
- the shared deterministic scheduler dispatches breaker, generator, transfer, UPS, STS, and
  protection work;
- the shared command, immutable event, failure, alarm, snapshot, replay, checksum,
  stabilization, and oscillation facilities remain authoritative;
- the adapter exposes typed electrical commands and derives an immutable electrical projection;
- React is not imported and does not own or mutate this runtime.

[`src/electrical/mvp02/definition.ts`](../src/electrical/mvp02/definition.ts) remains the sole
executable authority for MVP 0.2 topology, asset IDs, ratings, normal load allocation, and frozen
control values. The adapter imports its `engineering.controls` object rather than copying timer or
rating constants. The static 0.2A solver remains the topology/capacity projection authority.

## Control model

Every modeled breaker retains separate commanded, physical, indicated, and controller-observed
positions, together with control-power, mechanism, motion, trip latch, lockout, failed-motion, and
stable indication-disagreement fields. A false indication does not replace the physical or
controller-observed truth. Normal movement is excluded from the frozen stable-disagreement timer.

Commands are validated before motion. Unsafe utility/generator closure, independently energized
MV-tie closure, missing control power, unavailable generators, lockout, and incomplete bypass
sequences return stable structured rejection codes with evidence. Accepted movement is scheduled
and may subsequently fail because of an injected initiating failure.

## Electrical behavior

- Independent A/B utility-loss controllers validate loss, start and stabilize the applicable
  generator, open and validate the utility main, close the generator breaker, and retain the root
  correlation through all scheduled events.
- Transformer high-temperature and direct-trip conditions operate both required boundaries and
  latch a manual-reset lockout. Clearing an injected condition does not reset the trip.
- Each 750 kW UPS distinguishes double conversion, battery support, requested and forced static
  bypass, maintenance bypass, and unavailable output. Battery unavailable is independent from
  normal-source operation. Maintenance recovery requires actual UIB/UOB/MBB breaker restoration;
  it is not a magic mode change.
- STS-1 remains post-UPS at 480 V. It uses preferred A, break-before-make transfer, source/sync
  validation, load-current inhibit, failed-transfer state, SCR-short lockout, and stable automatic
  retransfer.
- PDU-A/B phase loss removes the affected fixed downstream path without editing topology. A PDU
  overload is a separate timed protection condition, derived from the frozen 625 kVA / 0.90 PF
  reference and reset only after safe loading returns.
- Instrument quality is deterministic (`GOOD`, `FAILED`, `FORCED`, `STALE`, `SUSPECT`); no random
  normal noise is introduced. The frozen meter tolerances and disagreement timing derive alarms.

## Failure, alarm, and recovery semantics

The adapter registers the phase-required initiating failure catalog with the shared failure engine.
It supports concurrent utility, breaker, generator, transformer, UPS, STS, and instrumentation
causes. Derived state changes and alarms are immutable shared-kernel events. First-out records the
first causal correlation while independent simultaneous failures preserve their own correlation
IDs. Acknowledging a shared alarm does not reset equipment. Clearing a failure does not clear a
latched protection trip; a valid explicit reset is still required.

## Verification coverage

[`tests/unit/electrical/mvp02-controls.test.ts`](../tests/unit/electrical/mvp02-controls.test.ts)
is React-free and covers definition authority, unsafe and safe source control, independent timed
transfer, indication mismatch timing, generator start lockout, transformer lockout, UPS battery and
bypass paths, maintenance recovery interlocks, STS transfer/inhibit/lockout behavior, overload and
instrumentation timers, alarm acknowledgement, correlation, snapshot, replay, and reset. Existing
MVP 0.2A topology and MVP 0.1 regression suites remain part of the full test gate.

## Deferred work

This phase does not implement detailed power-flow, short-circuit/coordination studies, conductor
sizing, cell-level battery modeling, new mechanical topology or controls, cross-domain power-demand
feedback, facility-service projection, HMI expansion, scenario library, procedures, assessment, or
topology authoring. Those items remain governed by the frozen MVP 0.2 specification and later
approved gates.
