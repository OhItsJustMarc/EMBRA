# EMBRA MVP 0.2 — Scope and Design Rules

Status: **frozen planning specification**. MVP 0.2 is planned work; it is not a statement of
shipping behavior in MVP 0.1.

## M02-SCOPE-001 — Product and release boundary

EMBRA is a product name, not an acronym. MVP 0.1 is complete and released. MVP 0.2 — Reference
Facility Expansion is the current planned release. This specification defines one fixed built-in
reference facility; it does not authorize custom or user-authored topology.

Current roadmap:

| Release | Scope                                      |
| ------- | ------------------------------------------ |
| 0.1     | Core Simulator Foundation — **COMPLETE**   |
| 0.2     | Reference Facility Expansion — **CURRENT** |
| 0.3     | Scenario Library                           |
| 0.4     | Procedures & Guided Operations             |
| 0.5     | Assessment & Learner Performance           |
| 0.6     | Data Hall & Thermal Operations             |
| 0.7     | Advanced Failures & Automation             |
| 0.8     | Training Content & Instructor Tools        |
| 0.9     | 1.0 Release Candidate                      |
| 1.0     | Public EMBRA 1.0                           |

Custom/user-authored electrical or mechanical topology is deferred to EMBRA 2.0 or later.

## M02-SCOPE-002 — Internal delivery gates

| Gate | Scope                                            |
| ---- | ------------------------------------------------ |
| 0.2A | Electrical Architecture Expansion                |
| 0.2B | Electrical Controls / Instrumentation / Failures |
| 0.2C | Mechanical Architecture Expansion                |
| 0.2D | Mechanical Controls / Instrumentation / Failures |
| 0.2E | Cross-Domain Integration                         |
| 0.2F | HMI / Alarms / Regression / Release              |

Each gate may add only its approved behavior. Later control, failure, HMI, and orchestration work
must not be pulled into an earlier gate simply because its eventual topology is known.

## M02-SCOPE-003 — Runtime and architectural invariants

- The production runtime remains browser-only and offline. It has no required backend, cloud,
  CDN, font host, telemetry service, or account.
- `src/simulation` remains the single headless deterministic runtime. React dispatches typed
  commands and renders immutable projections; it does not mutate domain runtime state.
- Definitions, runtime state, commands, events, persistence, and presentation remain separate.
- Simulation time is authoritative for all timers and scheduled work. The shared scheduler owns
  deterministic due-time and insertion ordering.
- Commanded, physical, indicated, and controller-observed states remain distinct whenever an
  asset exposes those concepts.
- Alarm, failure, interlock, trip, immutable event, and command rejection are separate concepts.
  A failure injects an initiating cause; its equipment, solver, controller, and alarm consequences
  are derived.
- Snapshot, reset, replay, checksum, bounded stabilization, and oscillation reporting cover the
  canonical integrated facility state.
- Fixed diagrams and fixed built-in definitions continue. There is no topology editor, custom
  facility authoring, or unrestricted dynamic-code evaluation.

## M02-SCOPE-004 — Engineering-use boundary

MVP 0.2 is an operational-training model, not facility operating control or engineering-design
software. It does not make short-circuit, coordination, arc-flash, conductor-sizing, detailed
power-flow, full hydraulic-solver, CFD, refrigerant-physics, manufacturer-certified-model, or
Tier-certification claims. Detailed exclusions are normative in
[`09-deferred-scope.md`](09-deferred-scope.md).

## M02-SCOPE-005 — Documentation authority

The files in `project-input/mvp-0.2/` are the authoritative planned-reference-facility
specification for MVP 0.2. Existing MVP 0.1 implementation and release documents remain
historical records unless this set explicitly identifies an item as a current-facing contradiction
or superseded 0.2 planning value.
