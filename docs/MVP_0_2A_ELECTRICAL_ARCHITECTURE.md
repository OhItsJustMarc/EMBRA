# MVP 0.2A — Electrical Architecture Expansion

## Scope delivered

MVP 0.2A adds a fixed, React-free electrical reference-facility definition and static topology
projection. It represents the planned 13.2 kV public service, independent A/B feeders and MV/LV
trains, Generator A/B physical connections, the normally open MV tie, transformers, UPS A/B
interfaces, 480 V output switchboards, PDU A/B, busway/RPP branches, thirty dual-cord rack paths,
STS-1 with 480 V A/B inputs, PDU-S/RPP-S, and mechanical-switchboard A/B connection points.

This is a fixed built-in definition, not a topology authoring surface.

## Executable definition authority

[`src/electrical/mvp02/definition.ts`](../src/electrical/mvp02/definition.ts) is the sole
executable source for MVP 0.2A electrical engineering values, fixed assets, connections, and
loads. The pure solver in `src/electrical/mvp02/solver.ts` and the headless unit tests import that
definition directly. This prevents a second 0.2 copy of critical values in runtime fixtures or
tests.

The historical `content/facilities/mvp01-facility.json` UPS-A metadata has been aligned from
1,000 kW to the frozen 750 kW value, matching both the released live electrical engineering
configuration and the new 0.2 authority. Other MVP 0.1 topology/rating records remain historical.

## Static solver boundary

The 0.2A solver resolves only static source reachability, normal-open switching, nominal voltage
at transformer/PDU outputs, downstream connectivity, IT load allocation, train capacity, loading,
and deterministic checksum. It contains one safety invariant: a component reached by independent
available sources is not asserted as energized. This prevents an impossible static parallel claim
without implementing source-parallel command interlocks.

The solver is not a second simulation runtime. It owns no clock, scheduler, timer, command,
controller, event, alarm, failure, snapshot, or replay infrastructure; the existing Phase 2 shared
kernel remains the only runtime authority.

## Locked accounting proof

The definition derives exactly 600 kW of reference IT demand:

- 30 logical 15 kW racks: 450 kW dual-cord through Busway A/B.
- 50 kW dual-cord network/auxiliary load through RPP-A/B.
- 100 kW single-cord load through STS-1 → PDU-S → RPP-S.

Normal allocation is 350 kW on A and 250 kW on B because static `STS-1` source selection defaults
to A. This is a static fixture selection, not STS transfer logic. When one valid dual-cord path is
lost, the solver allocates the full 500 kW dual-cord portion to the surviving valid path, subject
to its 750 kW UPS-limited usable capacity. No load is counted twice upstream.

## Deliberately deferred to 0.2B and later

0.2A does not add utility-loss automation, generator operation, active MV-tie control,
source-parallel command interlocks, transformer protection, UPS bypass sequencing, STS
auto-transfer/retransfer/inhibit, new failure/alarm timers, mechanical expansion, cross-domain
demand feedback, HMI expansion, scenarios, or topology editing.
