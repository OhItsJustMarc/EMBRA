# EMBRA MVP 0.2 — Phase-Gated Acceptance Tests

All simulation tests are headless and deterministic unless a gate specifically calls for browser
presentation coverage. Existing MVP 0.1 regression coverage remains mandatory at every gate.

## M02-TEST-001 — 0.2A Electrical Architecture Expansion

- Expanded topology initializes with unique, stable IDs.
- A/B trains are independent; the MV tie is normally open and no accidental cross-train path
  exists.
- Transformer nominal voltage propagates correctly.
- UPS, PDU, busway, RPP, rack, and STS physical paths are represented.
- Exact IT accounting is 600 kW = 500 kW dual-cord + 100 kW STS.
- Canonical normal allocation is 350 kW A / 250 kW B.
- A lost dual-cord path redistributes to the healthy survivor.
- Capacity projection has no double counting.
- No HMI is required.
- All MVP 0.1 regressions are green and the kernel runs without React.

## M02-TEST-002 — 0.2B Electrical Controls / Instrumentation / Failures

- Utility transfer has zero nominal IT interruption.
- Unsafe parallel close and unsafe MV-tie close are rejected.
- Transformer lockout is modeled.
- Requested, forced, and maintenance UPS bypass logic is modeled.
- STS transfer, inhibit, and failure paths are modeled.
- Overload timers, first-out, correlation, reset, and replay are covered.

## M02-TEST-003 — 0.2C / 0.2D Mechanical architecture, controls, and failures

- Common-loop topology is represented and one pump can serve either chiller.
- One-/two-chiller minimum-flow rules are enforced.
- CHWP failover can preserve a healthy chiller.
- CWP-1 failure trips Chiller-1 and invokes Chiller-2.
- CT fan derates before trip; Chiller-2 one-circuit degradation and high-ambient derate are
  covered.
- CRAH takeover, PICV faults, sensor faults, and no-auto-failback are covered.

## M02-TEST-004 — 0.2E Cross-domain integration

- Full public-utility loss → UPS A/B ride-through → independent generator restoration →
  mechanical recovery → 600 kW cooling → stable emergency operation.
- Train-A loss; Generator-A failure after loss; CWP-1 trip; CRAH-1 loss; Train-A unavailable plus
  high OADB capacity insufficiency / `CRITICAL`; and UPS-A output loss with dual-cord
  redistribution plus STS transfer are covered.
- Compound failures preserve independent correlations.
- Canonical reset and deterministic replay/checksum are covered.

## M02-TEST-005 — 0.2F HMI, alarm, regression, and release

- HMI/faceplates, alarm first-out, failure UI, and facility-service projection render the shared
  immutable state.
- Responsive tablet behavior, offline PWA, portable package, checksum, and `v0.2.0` release-tag
  regression pass.
