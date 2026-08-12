# MVP 0.2C - Mechanical Architecture Expansion

## Scope delivered

MVP 0.2C adds the fixed, headless reference-facility mechanical architecture. It defines the
two independent 480 V mechanical supply boundaries, a common chilled-water loop, Chiller 1's
water-cooled condenser loop, Chiller 2's two logical air-cooled circuits, and two CRAH branches.
It also derives static connectivity and capacity from the fixed physical paths.

The scope is deliberately architectural. It does not add plant sequencing, timer behavior,
failure injection, alarms, sensor-quality behavior, HMI, or cross-domain power-demand feedback.

## Architecture boundary

[`src/mechanical/mvp02/definition.ts`](../src/mechanical/mvp02/definition.ts) is the sole
executable authority for MVP 0.2C equipment IDs, fixed connections, and engineering values.
[`src/mechanical/mvp02/solver.ts`](../src/mechanical/mvp02/solver.ts) is a React-free static
topology/capacity projection. It receives fixture conditions only and does not own a runtime,
clock, scheduler, commands, events, or controllers.

The existing shared Phase 2 kernel remains the only runtime orchestration authority. The existing
MVP 0.1 mechanical domain remains historically intact. Later MVP 0.2 phases may adapt this
definition into the shared kernel; they must not create a parallel simulator.

## Fixed physical model

- `MECH-SWBD-A` is the LV Bus A boundary and supplies Chiller 1, MCC-A, CRAH Panel-A, and
  Controls-A. `MECH-SWBD-B` is the equivalent independent LV Bus B boundary. No mechanical
  switchboard tie exists.
- The common CHW loop is `CHW-RETURN-HEADER` through either parallel CHWP, the common pump
  discharge, either parallel chiller evaporator, `CHW-SUPPLY-HEADER`, either parallel CRAH/PICV
  branch, and back to the common return.
- Chiller 1's condenser path is CT-1 basin → CWP-1 → Chiller 1 condenser → CT-1 → basin,
  with flow, entering-water, and leaving-water instrumentation. Its frozen design metadata
  includes a 10°F range, 78°F wet bulb, 7°F approach, and approximately 800 kW rejection.
- Chiller 2 has Circuit 2A and Circuit 2B with corresponding logical fan groups. These are
  physical architecture records; its staged control behavior is deferred.
- Chiller and CRAH isolation, PICVs, the normally closed minimum-flow bypass, required sensors,
  pump and CRAH fan VFDs, separate CRAH airflow-path records, and the CHW Plant Controller are
  all fixed assets.

## Static capacity derivation

The solver considers only electrically available equipment and valid physical paths. Pump flow
supports one 650 kW chiller per proven 210 GPM minimum-flow allocation; therefore a single 350
GPM pump can support one chiller in the static model. Facility cooling capacity is the minimum of
pump-flow-supported, chiller, and CRAH branch capacity—not a sum of all three stages. The normal
fixed architecture therefore exposes 1,300 kW path capacity and serves the 600 kW frozen design
cooling requirement without double counting.

## Verification

[`tests/unit/mechanical/mvp02-topology.test.ts`](../tests/unit/mechanical/mvp02-topology.test.ts)
is React-free and covers stable IDs, A/B independence, the common loop, cross-pump/chiller paths,
Chiller 1 condenser topology, Chiller 2 physical circuits, fixed controls/sensors, ratings,
serial-stage capacity, path loss, single-pump allocation, and deterministic checksums.

## Deferred work

The controls, instrumentation, protection, trip, failure, alarm, plant restart, sensor quality,
no-auto-failback, and timers in the frozen MVP 0.2 specification belong to MVP 0.2D. Electrical
to mechanical demand feedback and facility service behavior belong to MVP 0.2E. HMI changes and
release regression work belong to MVP 0.2F.
