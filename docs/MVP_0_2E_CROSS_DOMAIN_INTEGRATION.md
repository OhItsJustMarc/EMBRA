# MVP 0.2E — Cross-Domain Integration

## Boundary

[`src/integration/mvp02/facility.ts`](../src/integration/mvp02/facility.ts) composes the frozen 0.2A–0.2D electrical and mechanical domain adapters under **one** React-free `src/simulation` kernel. It does not create a second scheduler, clock, failure engine, alarm engine, replay engine, or checksum implementation.

The shared kernel remains the sole owner of simulation time, immutable event application, deterministic scheduling, rule evaluation, generic failures and alarms, snapshot/restore, reset, replay, checksum, bounded fixed-point stabilization, and oscillation reporting. The facility adapter owns only cross-domain projections and service classification.

| Layer                               | Responsibility                                                         |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `src/simulation/`                   | Authoritative generic runtime and immutable event infrastructure.      |
| `src/electrical/mvp02/`             | Electrical topology, controls, protections, and electrical projection. |
| `src/mechanical/mvp02/`             | Mechanical equipment, plant controls, and mechanical projection.       |
| `src/integration/mvp02/facility.ts` | Immutable power-eligibility, demand, and facility-service contracts.   |
| React/HMI                           | Out of scope for 0.2E; no UI code is required or added.                |

Electrical and mechanical adapters never write each other's state. The facility adapter emits only immutable `domain.mvp02-facility.contract` events. Its reducer applies those contracts; all domain-side state changes remain events produced by the respective child adapter.

## Cross-domain contracts

### Electrical eligibility to mechanical equipment

`powerProjection` reads actual electrical `MECH-SWBD-A` and `MECH-SWBD-B` energized projections, then publishes immutable availability for both trains and these interfaces:

- Train A: `MECH-SWBD-A`, `CHILLER-1`, `CHWP-1`, `CWP-1`, `CT-1-FAN`, `CRAH-1`, and `CONTROLS-A`.
- Train B: `MECH-SWBD-B`, `CHILLER-2`, `CHWP-2`, `CRAH-2`, and `CONTROLS-B`.

The mechanical adapter consumes that projection as source eligibility. An unavailable train is not reclassified as a local pump, chiller, or CRAH failure. Re-energizing a train restores eligibility but preserves the existing lead/failover posture; it does not invent automatic failback.

For each train the contract also carries energized/voltage-acceptable/quality state, connected demand, available capacity, source posture, and redundancy. It is intentionally a downstream contract: mechanical code does not inspect MV breakers, generator breakers, or transformer topology to obtain these values.

### Mechanical demand to electrical loading

`mechanicalDemandProjection` produces variable 480 V electrical demand, not a fixed placeholder:

- Chiller-1 uses the frozen 111 kW-at-600-kW cooling reference, plus CWP-1, CT-1 fan, CHWP-1 VFD cubic demand, CRAH-1 VFD cubic demand, and Train A controls.
- Chiller-2 uses the frozen 194 kW-at-600-kW reference, which already includes condenser fans, plus CHWP-2 VFD cubic demand, CRAH-2 VFD cubic demand, and Train B controls. No Chiller-2 fan demand is added a second time.
- Pump and CRAH fan demand follows the frozen speed-cubed approximation while running or starting.

The contract adds each train's mechanical kW to the electrical projection's train load. It retains post-UPS IT demand separately from LV-side mechanical demand, so UPS/PDU protection does not incorrectly include chiller, pump, CRAH, or controls load while transformer/source loading does. The facility service projection exposes mechanical-switchboard, LV-bus, transformer, and generator kW plus source capacity/remaining capacity for each train.

### IT service and cooling demand

`itPowerProjection` derives delivered IT power from usable UPS/output-distribution paths, including the existing STS active source. It preserves the frozen 600 kW account: 500 kW dual-cord plus 100 kW STS, normal 350/250 A/B split, and 500 kW survivor path before STS transfer.

Cooling demand is exactly `deliveredItPowerKw`, not the 600 kW nameplate requirement. The facility adapter publishes this through its immutable `cooling-demand` contract into the mechanical control input, so existing 0.2D plant automation consumes the integrated demand without being rewritten. The facility service projection separately reports required, delivered, and unserved IT power and cooling, electrical/mechanical train posture, source posture, redundancy, and status:

- `NORMAL`: all required power/cooling delivered with normal redundant utility posture.
- `DEGRADED`: requirements delivered but redundancy or source posture is degraded.
- `CRITICAL`: IT power or cooling demand is partly unserved.
- `FAILED`: critical IT power is unavailable.

## Fixed-point execution and determinism

For every shared-kernel stabilization pass the facility adapter evaluates, in order:

1. electrical source/topology and its existing controller actions;
2. mechanical source eligibility from energized mechanical switchboards;
3. mechanical local state and existing plant actions;
4. variable mechanical electrical demand and reprojected electrical loading;
5. facility service projection; and
6. existing shared alarm reconciliation.

The shared kernel repeats the immutable actions to a fixed point without advancing simulation time. The shared 64-iteration bounded stabilization and signature-based oscillation reporting remain in force; no cross-domain loop may run indefinitely. The integration test `stabilizes cross-domain contracts at zero simulation time` proves a cross-domain result at `t=0`; the generic kernel test `terminates stable models and reports oscillation explicitly` proves the common runtime's stable and oscillating outcomes.

The root correlation is inherited from the initiating electrical/mechanical cause (`firstOut` when present). Independent causes retain their distinct correlation IDs. Scheduled electrical and mechanical controller work remains on the shared scheduler and retains the originating correlation. Facility contract events use that same correlation, while unrelated clock steps remain their own command causation.

## Acceptance evidence

The 0.2E-specific tests are in [`tests/unit/integration/mvp02-facility.test.ts`](../tests/unit/integration/mvp02-facility.test.ts). They run headlessly with no React or browser requirement.

| Requirement                                                                       | Explicit evidence                                                                                                                                  |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| One shared facility kernel; no React                                              | `initializes the fixed 600 kW facility as NORMAL without React`                                                                                    |
| Zero-time fixed point                                                             | `stabilizes cross-domain contracts at zero simulation time`                                                                                        |
| Electrical eligibility is not a local mechanical fault                            | `uses an immutable electrical eligibility projection instead of creating a mechanical fault`                                                       |
| CRAH-1 loss/CRAH-2 takeover; variable demand/no Chiller-2 double count            | `reacts to CRAH-1 loss with CRAH-2 takeover demand without double-counting Chiller-2 fans`                                                         |
| Delivered IT power drives cooling demand                                          | `derives cooling demand from delivered IT power rather than the 600 kW design requirement`                                                         |
| First-restored-train lead/no automatic failback                                   | `recovers mechanical service on the first eligible train and retains the recovery lead`                                                            |
| High ambient B-train insufficiency is CRITICAL                                    | `classifies high ambient single-train cooling capacity as CRITICAL even when IT remains powered`                                                   |
| Both public utility feeders lost: UPS, independent generators, cooling recovery   | `runs the public-utility-loss golden path through UPS ride-through, independent generators, and cooling recovery`                                  |
| Generator A failure leaves B able to recover                                      | `allows B to restore and begin mechanical recovery when Generator A fails independently`                                                           |
| A UPS depletion redistributes survivor load to B without a false facility failure | `redistributes to B after the failed A train exhausts UPS ride-through without marking available service FAILED`                                   |
| UPS-A outage / STS recovery and upstream B loading                                | `uses the existing STS command/controller path to transfer the single-cord load after UPS-A output loss`                                           |
| CWP-1 causal trip / Chiller-2 recovery / demand update                            | `updates electrical demand after the existing CWP-1 causal trip without inventing a new cross-domain failure`                                      |
| Independent compound correlations; reset/replay/checksum                          | `preserves independent compound-failure correlations and has deterministic reset/replay/checksum`                                                  |
| Shared bounded stabilization and oscillation reporting                            | `terminates stable models and reports oscillation explicitly` in [`tests/unit/simulation/kernel.test.ts`](../tests/unit/simulation/kernel.test.ts) |
| 0.2A expanded topology and accounting regression                                  | [`tests/unit/electrical/mvp02-topology.test.ts`](../tests/unit/electrical/mvp02-topology.test.ts)                                                  |
| 0.2B electrical transfer, UPS, STS, controls/protection regression                | [`tests/unit/electrical/mvp02-controls.test.ts`](../tests/unit/electrical/mvp02-controls.test.ts)                                                  |
| 0.2C mechanical architecture regression                                           | [`tests/unit/mechanical/mvp02-topology.test.ts`](../tests/unit/mechanical/mvp02-topology.test.ts)                                                  |
| 0.2D mechanical controls/failures regression                                      | [`tests/unit/mechanical/mvp02-controls.test.ts`](../tests/unit/mechanical/mvp02-controls.test.ts)                                                  |

## Intentional 0.2E boundary

MVP 0.2E integrates the accepted fixed reference facility only. It does not add browser HMI/faceplates, a new scenario library, custom facility/topology authoring, thermal/rack models, a full hydraulic or power-flow solver, cloud services, or release packaging changes. Those remain deferred or belong to MVP 0.2F as defined by the frozen specification.
