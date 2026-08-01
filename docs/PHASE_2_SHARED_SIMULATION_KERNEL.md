# Phase 2 Shared Simulation Kernel

## Scope

Phase 2 provides the deterministic, headless shared runtime for later Electrical and Mechanical
Studio logic. It contains generic infrastructure and test fixtures only. It does not model a
breaker, generator, UPS, pump, chiller, valve, CRAH, electrical path, mechanical path, or scenario.

## Source boundaries

- `src/simulation/types.ts` contains immutable definition, command, event, runtime-state, snapshot,
  and result contracts.
- `src/simulation/kernel.ts` is the React-free public kernel facade and event-application runtime.
- `src/simulation/state.ts` creates runtime state separately from immutable definitions and exposes
  narrow state-path access for rules and stabilization.
- `src/simulation/rules.ts` evaluates a restricted expression tree. It never evaluates source text
  or imported executable code.
- `src/simulation/checksum.ts` produces a canonical FNV-1a state checksum.
- `src/simulation/fixtures.ts` contains generic testing fixtures and must not become facility logic.

React does not import or mutate this kernel during Phase 2. Future UI integration may submit typed
commands and render read-only runtime snapshots only.

## Deterministic runtime contract

- The clock starts paused at simulation time zero. Callers explicitly submit start, pause, step, or
  advance commands; no wall-clock API is used as simulation authority.
- Scheduler work is ordered by due simulation time, then a monotonically assigned insertion order,
  then its stable ID.
- All accepted command effects pass through immutable domain events and reducers. Rejections return
  an immutable rejection event but leave runtime state unchanged.
- Each event has a deterministic sequence, causation ID, and correlation ID.
- Timer expiration is scheduled in simulation milliseconds and is processed at the exact due time.

## Rules and runtime services

Rules are typed trees using literals, scalar runtime-state paths, boolean composition, equality, and
numeric comparisons. Invalid paths, scalar mismatches, and unsupported operators fail clearly.
Permissives must evaluate true; interlock expressions indicate a blocking condition and must
evaluate false. Both return evidence with command outcomes.

Generic controller transitions are deterministic and can use guarded rules. Alarm definitions
activate and clear from rules. Failure definitions support controlled activation and clearing.
Stabilization applies narrowly scoped generic equipment-state updates, reports stable completion,
and stops with either an iteration-limit or oscillation result.

## Snapshots and replay

Snapshots contain a frozen runtime state, definition ID, schema version, and checksum. Restoration
uses a snapshot-restored event application while preserving the exact captured runtime for checksum
comparison. Replay applies the recorded direct command sequence to fresh definitions; equal command
sequences must yield equal event order and final checksums.

## Verification

`tests/unit/simulation/kernel.test.ts` runs in Vitest's Node environment without React or DOM
dependencies. It covers clock control, deterministic scheduling, validation, state separation,
rules, timers, controllers, alarms, failures, snapshots, replay, reset, stabilization, and
oscillation detection.
