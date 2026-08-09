# Phase 4 Mechanical Studio Logic

## Scope and shared-kernel boundary

Phase 4 makes the fixed Mechanical Studio live without adding a second simulation runtime.
`src/simulation` remains the sole owner of authoritative simulation time, deterministic scheduler,
immutable command/event processing, timers, failures, alarms, snapshots, reset, replay, checksums,
bounded stabilization, and oscillation detection. The existing facility adapter hosted by
`src/electrical/kernel.ts` accepts both electrical and mechanical typed domain commands. It owns one
combined, serializable facility-domain snapshot; it does not create an electrical or mechanical
child kernel.

`src/mechanical` owns only fixed chilled-water domain definitions, reducers/handlers, the pure
mechanical solver, restart-controller decisions, alarm predicates, and presentation adapters.
React renders these immutable projections and submits commands through `createFacilityKernel`; it
does not mutate mechanical state. The accepted Electrical Studio remains on the same snapshot and
continues to derive Mechanical Distribution electrical availability.

## Fixed MVP topology

```text
Mechanical Distribution
  -> Chilled-Water Pump 1
  -> Chiller 1
  -> Chilled-Water Supply
  -> Control Valve
  -> CRAH 1
  -> Chilled-Water Return
  -> Chilled-Water Pump 1
```

The fixed SVG P&ID is unchanged. The presentation adapter maps real electrical-power, flow, and
cooling results to its existing state and motion overlays.

## State and commands

- Pump: `STOPPED`, `START_REQUESTED`, `STARTING`, `RUNNING`, `FAILED_TO_START`, `TRIPPED`, and
  `UNAVAILABLE`.
- Chiller: `DISABLED`, `ENABLE_REQUESTED`, `WAITING_FOR_FLOW`, `STARTING`, `AVAILABLE`, `LOADED`,
  `LIMITED`, `TRIPPED`, `FAILED_TO_ENABLE`, and `UNAVAILABLE`.
- CRAH: `OFF`, `FAN_STARTING`, `AIRFLOW_AVAILABLE`, `COOLING_AVAILABLE`, `COOLING_LIMITED`,
  `AIRFLOW_FAILED`, and `UNAVAILABLE`.
- Valve retains commanded, physical, indicated, and controller-observed positions. Pump, chiller,
  CRAH, distribution, and headers retain equivalent four-state readouts where applicable.

All operator actions are typed `pump.command`, `valve.command`, `chiller.command`, or
`crah.command` commands. Motion, start confirmation, flow confirmation, chiller availability,
CRAH fan confirmation, restart validation, and restart timeout are scheduled work using simulation
time. A command does not guarantee a physical response. The fixed MVP train has an explicit `AUTO`
pump control-mode permissive; Phase 4 does not expose mode switching.

## Mechanical solver

The solver is deterministic and boolean-gated. It derives electrical power, pump availability and
running state, flow indication, confirmed flow, supply/return availability, valve-path validity,
chiller availability, CRAH airflow, CRAH cooling, available cooling capacity, a blocking dependency,
and a high-level operating status. It has no pump curves, pipe-friction calculation, hydraulic
balancing, refrigerant model, room temperature, rack temperature, or CFD component.

`45 L/s` is the fixed nominal facility-flow value from `mvp01-facility.json`; it is reported only
when every required boolean path dependency is true and is otherwise exactly `0 L/s`. It is not a
calculated hydraulic measurement. Available cooling is the conservative fixed minimum of Chiller 1
at `900 kW` and CRAH 1 at `800 kW`, so the delivered MVP capacity is `800 kW` when cooling is valid.
The explicit capacity-limited failure derates that fixed delivered value by 50% to `400 kW`, which
drives the documented `LIMITED` Chiller and `COOLING_LIMITED` CRAH states without introducing a
thermal model.

## Engineering assumptions

These training-only values are in `src/mechanical/definitions.ts` and are not suitable for facility
design:

| Assumption                                            |           Value |
| ----------------------------------------------------- | --------------: |
| Nominal confirmed flow                                |          45 L/s |
| Pump start / failed-start timeout / flow confirmation | 2 s / 6 s / 1 s |
| Valve opening or closing delay                        |             1 s |
| Chiller start / failed-enable timeout                 |      5 s / 12 s |
| CRAH fan start delay                                  |             1 s |
| Restart validation / timeout                          |      2 s / 30 s |
| Chiller / CRAH capacity                               | 900 kW / 800 kW |
| Capacity-limited derate                               |    50% (400 kW) |
| Required valve opening                                |             10% |

## Electrical dependency and restart sequence

Mechanical equipment reads the real Phase 3
`ElectricalDerivedState.mechanicalDistributionEnergized` result. A loss of that value makes powered
mechanical equipment unavailable and moves the restart controller to `WAITING_FOR_POWER`; the
mechanical domain does not recalculate electrical paths. On restoration the controller deterministically
progresses through:

```text
WAITING_FOR_POWER -> VALIDATING_RESTORATION -> STARTING_PUMP
-> WAITING_FOR_FLOW -> ENABLING_CHILLER -> WAITING_FOR_CHILLER
-> STARTING_CRAH -> COMPLETE
```

Its snapshot exposes current state, active step, timer/due time, timeout condition, transition,
correlation, solver-derived inputs, permissives, and blocking dependency. The controller does not
orchestrate the Phase 5 utility-failure scenario; it reacts only to its electrical dependency.

## Failures, alarms, determinism, and HMI

Shared-failure-engine variants cover pump failed start, trip, electrical-feed loss, false-running
indication, flow-switch loss,
valve failed open/closed/stuck/false indication, chiller failed enable/trip/capacity limitation, CRAH fan failure,
mechanical control-power loss, and mechanical restart timeout. Shared alarm predicates support
activation, acknowledgement, and clearing through immutable events.

The Mechanical Studio now presents real equipment faceplates, commands, alarms, a six-row
scrollable immutable-event timeline, flow/cooling readouts, and active flow overlays. Theme, motion,
interaction mode, local preferences, accessibility, responsive shell, offline operation, and the
Electrical Studio are preserved. Mechanical replay, snapshots, and checksums use the same shared
implementation as electrical; matching command sequences produce matching event order and checksum.
