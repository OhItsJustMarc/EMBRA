# MVP 0.2 Reference Facility — Specification Freeze Audit

Date: 2026-08-12
Status: **frozen planning specification; no MVP 0.2 runtime implementation is included**

## Audit method and status vocabulary

This audit compares the released MVP 0.1 repository against the frozen planned authority in
[`project-input/mvp-0.2`](../project-input/mvp-0.2/). It inspected the released facility JSON,
electrical/mechanical definitions and solvers, shared-kernel contracts, domain tests, scenario
tests, release documentation, phase records, and project-management handoff.

| Classification             | Meaning                                                                         |
| -------------------------- | ------------------------------------------------------------------------------- |
| `CURRENT`                  | Accurate current MVP 0.1 release fact or current 0.2 planning authority         |
| `HISTORICAL`               | Accurate record of completed MVP 0.1 work; do not rewrite it as 0.2 behavior    |
| `SUPERSEDED FOR 0.2`       | Prior planning value replaced only for future 0.2 work                          |
| `CONTRADICTION`            | Conflicting present data requiring an explicit resolution before implementation |
| `DEFERRED`                 | Explicitly out of MVP 0.2 scope                                                 |
| `UNKNOWN / NEEDS DECISION` | Insufficiently specified or requires a product/engineering decision             |

## Findings and disposition

| ID     | Classification                      | Evidence                                                                                                                                                                                                                                                                   | Disposition                                                                                                                                                                                                                                                             |
| ------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AUD-01 | `CURRENT`                           | `README.md`, `HANDOFF_STATE.md`, `package.json`, and release tag `v0.1.0` describe a released browser-only offline MVP 0.1.                                                                                                                                                | Retain as the baseline. MVP 0.2 remains planned until its own release gate completes.                                                                                                                                                                                   |
| AUD-02 | `HISTORICAL`                        | `content/facilities/mvp01-facility.json`, `src/electrical/definitions.ts`, `src/electrical/solver.ts`, `src/mechanical/definitions.ts`, and Phase 3–5 docs define/describe a fixed single-train MVP 0.1 facility.                                                          | Do not rewrite history. The A/B reference facility is a new planned definition in `01-electrical-architecture.md` and `03-mechanical-architecture.md`.                                                                                                                  |
| AUD-03 | `SUPERSEDED FOR 0.2`                | `EMBRA-PM-HANDOFF.md` previously placed Facility Definition and electrical/mechanical topology builders across 0.2–0.5.                                                                                                                                                    | The current roadmap replaces that sequence: 0.2 is fixed Reference Facility Expansion; custom topology/facility authoring is 2.0+. PM roadmap text is updated, while historical MVP 0.1 guide/phase records remain unchanged.                                           |
| AUD-04 | `CURRENT`                           | `README.md` and current product documents use EMBRA.                                                                                                                                                                                                                       | EMBRA is a name, not an acronym. Current-facing prose must not expand it. Historical asset filenames and branding inputs are not broadly renamed by this documentation freeze.                                                                                          |
| AUD-05 | `CONTRADICTION`                     | `content/facilities/mvp01-facility.json` declares `UPS-A.ratingKw: 1000`; `src/electrical/definitions.ts` declares `electricalEngineering.upsCapacityKw: 750`; the released electrical tests operate against 750 kW.                                                       | **0.2A blocker:** before the expanded definition becomes executable, designate one 0.2 definition authority and reconcile the stale 1,000 kW JSON value. This freeze sets 750 kW per UPS as canonical in `M02-VAL-001`. No runtime/JSON change is made here.            |
| AUD-06 | `SUPERSEDED FOR 0.2`                | Historical MVP 0.1 electrical presentation and Phase 3 documentation use one 600 kW critical load and 300 kW mechanical demand; no A/B IT distribution exists.                                                                                                             | The 0.2 fixed architecture uses 600 kW total IT: 500 kW dual-cord and 100 kW STS. Canonical normal allocation is 350 kW A / 250 kW B because STS prefers A, replacing the previous 300/300 planning assumption.                                                         |
| AUD-07 | `HISTORICAL` / `SUPERSEDED FOR 0.2` | `src/electrical/types.ts` exposes MVP 0.1 UPS states `OFF`, `STARTING`, `ONLINE`, `ON_BATTERY`, `STATIC_BYPASS`, `MAINTENANCE_BYPASS`, `OVERLOAD`, `BATTERY_LOW`, `BATTERY_DEPLETED`, and `FAILED`.                                                                        | Do not assume these are equivalent to the planned 0.2 architecture modes. 0.2 differentiates `DOUBLE_CONVERSION`, `ON_BATTERY`, `REQUESTED_STATIC_BYPASS`, `FORCED_STATIC_BYPASS`, `MAINTENANCE_BYPASS`, and `OUTPUT_UNAVAILABLE`; operational mapping belongs to 0.2B. |
| AUD-08 | `HISTORICAL` / `SUPERSEDED FOR 0.2` | `src/mechanical/definitions.ts`, `content/facilities/mvp01-facility.json`, `docs/PHASE_4_MECHANICAL_STUDIO_LOGIC.md`, and `HANDOFF_STATE.md` retain the MVP 0.1 fixed one-loop, 45 L/s, 900 kW chiller / 800 kW CRAH / 400 kW derate references.                           | Retain as historical MVP 0.1 facts. MVP 0.2 uses the frozen common-loop, A/B, 650 kW equipment architecture and engineering values.                                                                                                                                     |
| AUD-09 | `CONTRADICTION`                     | Engineering values are duplicated across `content/facilities/mvp01-facility.json`, `src/electrical/definitions.ts`, `src/mechanical/definitions.ts`, `src/app/mockStudio.ts`, `src/electrical/presentation.ts`, unit tests, phase docs, README, and handoff documents.     | **0.2A blocker:** select and implement a single fixed 0.2 definition authority before replacing any value. This docs-only task does not refactor source, fixtures, tests, or presentation values.                                                                       |
| AUD-10 | `DEFERRED`                          | Earlier roadmap wording and no current 0.1 runtime support for authoring/builders.                                                                                                                                                                                         | Topology editing, custom authoring, import/export/share of custom facilities, and a `FacilityDefinition` compiler/validator/editor are deferred to 2.0+.                                                                                                                |
| AUD-11 | `CURRENT`                           | `src/simulation/*` and `tests/unit/simulation/kernel.test.ts` provide simulation time, deterministic scheduling, typed command results, immutable events, rules, failure/alarm foundations, snapshots, replay, checksums, bounded stabilization, and oscillation evidence. | 0.2 domains must extend this runtime; they must not create a second runtime.                                                                                                                                                                                            |
| AUD-12 | `UNKNOWN / NEEDS DECISION`          | The frozen 0.2 spec deliberately leaves UPS `BCB` DC amp rating deferred.                                                                                                                                                                                                  | Keep it undefined in 0.2A; do not invent a value. Resolve only if a later approved gate needs it.                                                                                                                                                                       |

## Planned 0.2 authority and source-data boundary

The 10 freeze documents under `project-input/mvp-0.2/` are the authority for planned 0.2 values.
They do not retroactively alter the released MVP 0.1 facility JSON, TypeScript definitions,
fixtures, tests, UI text, release artifact, or historical phase documentation. During 0.2A, the
implementation plan must explicitly choose one authoritative fixed-definition location and derive
solver/test/presentation projections from it rather than duplicating numbers.

## Current-facing documentation updates in this freeze

- `README.md` identifies the public baseline as MVP 0.1 rather than an already-shipping 1.0,
  links to the planned 0.2 specification, and labels 0.2 as planned.
- `EMBRA-PM-HANDOFF.md` carries the current roadmap and records that 0.2 is a fixed-reference
  expansion, not user topology authoring.
- `HANDOFF_STATE.md` records the accepted MVP 0.1 baseline and the approved next task after this
  freeze.

Historical scope, phase, and release documents are retained as historical evidence; they are not
claims that the 0.2 architecture is already implemented.

## Freeze conclusion

The specification is ready for documentation closeout, subject to the two explicitly recorded
0.2A implementation blockers: (1) reconcile the UPS 1,000 kW JSON vs 750 kW live-engineering
conflict and (2) establish one authority for duplicated 0.2 engineering values. Neither blocks
this docs-only specification freeze, and neither authorizes MVP 0.2 implementation in this task.

## 0.2A disposition update — 2026-08-12

The 0.2A implementation resolves both listed implementation blockers without rewriting MVP 0.1
history: `content/facilities/mvp01-facility.json` now records the frozen 750 kW UPS-A value, and
`src/electrical/mvp02/definition.ts` is the sole executable authority for the new fixed 0.2A
electrical values, assets, paths, and load accounting. The topology solver and tests derive from
that definition. See [`MVP_0_2A_ELECTRICAL_ARCHITECTURE.md`](MVP_0_2A_ELECTRICAL_ARCHITECTURE.md)
for the static-solver boundary and deferred behavior.
