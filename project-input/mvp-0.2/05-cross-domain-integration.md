# EMBRA MVP 0.2 — Cross-Domain Integration

## M02-XD-001 — Projection boundary

Electrical publishes immutable power-availability and capacity projections to mechanical.
Mechanical reports electrical kW demand upstream. The domains must not be coupled by event
handlers that directly mutate the other domain. Actual delivered IT power drives cooling demand:
if 400 kW IT is powered, cooling demand is 400 kW rather than the 600 kW design demand.

The canonical facility projection tracks `requiredItLoadKw`, `deliveredItPowerKw`, and
`unservedItLoadKw`, plus IT power, cooling, redundancy, electrical-train state, and
mechanical-train state.

| Facility service state | Definition                                                    |
| ---------------------- | ------------------------------------------------------------- |
| `NORMAL`               | Required services plus redundancy                             |
| `DEGRADED`             | Required services met, but redundancy/source posture degraded |
| `CRITICAL`             | Power or cooling demand is not fully met                      |
| `FAILED`               | Critical IT power unavailable                                 |

## M02-XD-002 — Zero-time fixed-point order

At one simulation timestamp, stabilize in this conceptual order:

1. Commands, scheduled events, and failure changes
2. Electrical source and topology
3. UPS, STS, IT distribution, and load share
4. Mechanical power availability
5. Local mechanical states
6. Plant automation
7. Hydraulics/cooling projection
8. Mechanical electrical demand
9. Electrical capacity/loading recheck
10. Facility service
11. Alarms, events, and scenario milestones

Repeat zero-time stabilization to a fixed point. Timers do not advance during stabilization. Use
the Phase 2 bounded stabilization and oscillation-reporting mechanism; no independent
cross-domain runtime is permitted.

## M02-XD-003 — Correlation, reset, and replay

One root correlation crosses domain consequences for an initiating integrated scenario or command.
Independent failures retain independent correlation IDs. Canonical reset, snapshot, replay, and
checksum cover the whole integrated facility.
