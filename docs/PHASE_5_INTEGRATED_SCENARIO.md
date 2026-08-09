# Phase 5 — Integrated Utility Failure Scenario

## Purpose

The Phase 5 `Integrated Utility Failure` scenario observes and coordinates the accepted
Phase 3 electrical transfer controller and Phase 4 mechanical restart controller. It does
not create another simulation runtime or replace either controller.

## Boundary

- `src/simulation` remains the only owner of simulation time, deterministic scheduling,
  command results, immutable event application, failures, alarms, snapshots, reset, replay,
  checksums, and bounded stabilization/oscillation reporting.
- `src/electrical` continues to own the fixed electrical topology, solver, equipment behavior,
  and utility-transfer controller.
- `src/mechanical` continues to own the fixed chilled-water train, solver, and restart
  controller. Its restart correlation may inherit an active scenario correlation; standalone
  mechanical operation retains its existing fallback correlation.
- `src/scenario` owns only scenario progress, milestones, watchdog evidence, and an export
  projection. It dispatches the existing typed `utility-unavailable` failure through the
  facility facade and observes immutable shared state thereafter.
- React renders scenario projections and sends typed commands to `createFacilityKernel()`.
  It does not mutate electrical, mechanical, scenario, failure, alarm, scheduler, or clock state.

## Command and correlation model

`scenario.command/start` first creates immutable scenario state, then invokes the existing
shared `failure.activate` command for `utility-unavailable` with the same correlation ID.
The electrical transfer controller derives its correlation from that failure. Scheduled
electrical work carries it into breaker and generator work; the mechanical restart controller
uses it when electrical supply returns. Scenario milestone and terminal events explicitly retain
that correlation even when later UI clock-step commands have another causation ID.

`scenario.command/abort` stops scenario progress reporting without mutating operating equipment.
`simulation.reset` remains the authoritative reset: it restores the facility baseline and removes
scenario state, injected failures, alarms, timers, schedules, and stale work together.

## Nominal sequence and success criteria

1. Utility A becomes unavailable.
2. UPS A supports the Critical Load from battery.
3. The accepted electrical controller validates loss, starts/stabilizes Generator A, opens and
   validates Main Breaker A, closes Generator Breaker A, restores Critical Bus A, and returns UPS A
   to online operation.
4. Mechanical Distribution electrical power returns.
5. The accepted mechanical controller validates restoration, starts Chilled-Water Pump 1, confirms
   flow, enables Chiller 1, and starts CRAH 1 airflow/cooling.
6. The scenario completes only when the generator is loaded, both critical electrical paths are
   valid, the UPS is online, and the mechanical controller reports stable cooling.

The normal scenario records a `0 ms` Critical Load interruption while the accepted UPS battery
assumption remains usable.

## Engineering assumptions

- The scenario watchdog is 90 seconds of simulation time.
- Phase 3 timing and capacities remain authoritative, including the 750 kW UPS supporting a
  600 kW critical load with ten minutes of full-load runtime and a 20% low-battery threshold.
- Phase 4 timing and capacities remain authoritative, including 2 s restoration validation,
  2 s pump start, 1 s flow confirmation, 5 s chiller start, 1 s CRAH fan start, and 30 s
  mechanical-restart timeout.
- No additional physics, load modeling, topology, operating procedure, or automatic corrective
  control is introduced by the scenario layer.

## Failure, replay, and presentation

The scenario records a terminal failure when existing domain behavior reports generator failed
start/lockout, electrical transfer timeout, UPS battery depletion, mechanical restart timeout,
pump failed start, chiller enable failure, or CRAH airflow failure. It cannot mark a later
milestone after a terminal outcome.

Because the initiating scenario command and typed utility failure are both in the shared command
log, normal and failed scenarios replay through the same Phase 2 replay implementation. The HMI
adds a compact control/status panel, milestone list, reset action, and JSON audit export while
continuing to use the existing shared alarm and six-row event-timeline presentation.

## Deliberate limitations

This phase does not add Data Hall thermal/rack modeling, procedures, assessment, instructor
controls, scenario authoring, topology editing, cloud services, synchronization switching,
automatic transfer switching, or Phase 6 capabilities.
