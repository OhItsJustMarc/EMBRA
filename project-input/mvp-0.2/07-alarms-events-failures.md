# EMBRA MVP 0.2 — Alarms, Events, Failures, and Rejections

## M02-AEF-001 — Separate concepts

Alarm classes are `STATUS`, `ADVISORY`, `WARNING`, and `CRITICAL`. A trip is an action/state,
not merely an alarm severity. Recovery is one of `AUTO-CLEAR`, `CONDITION-RECOVERY`, or
`LATCHED` with manual reset. Acknowledge, reset, clear failure, and clear condition are separate
operations: `ACK ≠ RESET ≠ CLEAR FAILURE ≠ CLEAR CONDITION`.

Injected failures are initiating causes and may coexist. Equipment behavior, derived solver
result, controller action, alarms, and immutable event evidence follow from each cause. Clearing
an injected failure never automatically resets a latched trip.

## M02-AEF-002 — Event and first-out policy

Events remain immutable and time ordered with causation and correlation IDs. First-out root cause
is retained. Consequential alarm flooding is rationalized in presentation while all evidence
continues to be recorded. Multiple simultaneous injected causes must be deterministic and retain
independent root correlations unless initiated by one shared operation.

## M02-AEF-003 — Stable rejection vocabulary

Use the following stable rejection codes only where their specified condition applies:

`CONTROL_POWER_UNAVAILABLE`, `SOURCE_POWER_UNAVAILABLE`, `BREAKER_TRIPPED`,
`BREAKER_LOCKED_OUT`, `BREAKER_NOT_READY`, `SOURCE_PARALLEL_INTERLOCK`,
`INDEPENDENT_SOURCES_PRESENT`, `BUS_STATE_UNKNOWN`, `UPSTREAM_SOURCE_UNAVAILABLE`,
`DOWNSTREAM_PATH_UNAVAILABLE`, `GENERATOR_NOT_AVAILABLE`, `UTILITY_MAIN_NOT_OPEN`,
`TRANSFORMER_LOCKOUT`, `UPS_NOT_READY`, `BYPASS_SOURCE_UNACCEPTABLE`,
`UPS_NOT_SYNCHRONIZED`, `UPS_NOT_ON_STATIC_BYPASS`, `BATTERY_UNAVAILABLE`,
`STS_SOURCE_UNACCEPTABLE`, `STS_TRANSFER_INHIBITED`, `STS_NOT_SYNCHRONIZED`,
`STS_FAULT_LOCKOUT`, `CAPACITY_INSUFFICIENT`, `FLOW_NOT_PROVEN`, `VALVE_NOT_OPEN`,
`CONDENSER_FLOW_NOT_PROVEN`, `BASIN_LEVEL_LOW`, `ECWT_TOO_HIGH`, `VFD_NOT_READY`,
`LOCAL_MODE_ACTIVE`, `INSUFFICIENT_SYSTEM_FLOW`, and `INTERLOCK_ACTIVE`.

Every rejection must include the blocking rule/evidence and required condition. It must leave
runtime state unchanged except for its immutable rejection evidence.
