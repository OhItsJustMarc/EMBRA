# Current Task — MVP 0.2F: HMI / Alarms / Regression / Release

## Objective

Expose the accepted MVP 0.2A–0.2E fixed reference-facility behavior through the offline EMBRA HMI. Complete end-to-end alarm, event, failure, responsive, offline, browser, portable, and manual-acceptance regression work, then prepare an MVP 0.2 release candidate.

MVP 0.2F consumes the existing authoritative shared-kernel projections. React remains a presentation and typed-command layer; it must not recreate or mutate simulation logic.

## Read before changing anything

Read `AGENTS.md`, this task, `HANDOFF_STATE.md`, every file under `project-input/mvp-0.2/`, and these completion documents:

- `docs/MVP_0_2A_ELECTRICAL_ARCHITECTURE.md`
- `docs/MVP_0_2B_ELECTRICAL_CONTROLS.md`
- `docs/MVP_0_2C_MECHANICAL_ARCHITECTURE.md`
- `docs/MVP_0_2D_MECHANICAL_CONTROLS.md`
- `docs/MVP_0_2E_CROSS_DOMAIN_INTEGRATION.md`

Inspect the actual shared-kernel, electrical, mechanical, integration, app, packaging, and test code. The frozen MVP 0.2 specification is authoritative. Use `npm.cmd` for Windows npm commands.

## Non-negotiable boundaries

- Preserve browser-only offline operation: no required cloud, backend, CDN, remote font, telemetry, or account.
- Preserve the shared React-free kernel as the authority for time, commands, events, failures, alarms, timers, stabilization, reset, replay, and checksums.
- UI code renders immutable projections and dispatches typed commands only. It must not duplicate electrical, mechanical, facility, or alarm calculations.
- Preserve commanded, physical, indicated, and controller-observed distinctions; trip, lockout, interlock, failure, alarm, acknowledgement, reset, and clear-failure semantics remain distinct.
- Preserve fixed diagrams and the frozen built-in reference facility. Do not add a topology editor or custom facility authoring.
- Do not implement MVP 0.3 or later work.

## In scope

### Electrical Studio

Render the expanded fixed electrical reference facility from authoritative 0.2 projections:

- 13.2 kV public utility service, Utility Feeds A/B, MV Buses A/B, and normally-open MV tie;
- Generators A/B, Transformers A/B, LV Buses A/B, and mechanical switchboard connection points;
- UPS-A/B architecture and output switchboards;
- PDU-A/B, busway, RPP, rack distribution, dual-cord load, STS-1, PDU-S, and RPP-S.

Show real runtime state, availability, load, capacity, commands, interlocks, trips, lockouts, instrumentation quality, and relevant equipment state distinctions without duplicating solver logic in the UI.

### Mechanical Studio

Render the accepted common chilled-water facility, preserving the common-loop topology rather than implying dedicated pump-to-chiller pairs:

- CHWP-1/2, Chiller-1/2, common CHWS/CHWR, minimum-flow bypass, CRAH-1/2, PICVs, and isolation valves;
- CHW instrumentation, condenser loop, CWP-1, CT-1, Chiller-2 circuits/fan groups, and mechanical A/B electrical dependencies.

Expose useful operator-facing equipment state, electrical eligibility, mode, load/capacity, permissives/interlocks, instrumentation quality, active failures, and alarms.

### Facility, alarms, events, and failure interaction

Surface the existing integrated facility projection:

- required, delivered, and unserved IT kW;
- required and delivered cooling kW;
- electrical/cooling redundancy, source posture, Train A/B availability, and NORMAL/DEGRADED/CRITICAL/FAILED facility status.

Surface the shared alarm/event model with severity, acknowledgement, recovery class, first-out, correlation, causal/consequential context where useful, and trip/lockout distinction. ACK must dispatch to the shared runtime and must not locally clear equipment or alarms.

Expose appropriate learner-facing initiating-cause failures only. Failure injection must use typed shared-kernel actions; derived consequences are not new learner injection choices.

### Faceplates and controls

Provide focused equipment inspection for relevant 0.2 assets. Where applicable display commanded, physical, indicated, controller-observed, trip, lockout, permissive/interlock, electrical availability, load/capacity, operating mode, instrumentation quality, and active alarm/failure state.

Preserve the existing simulation controls. Run, pause, step, reset, and speed controls must remain shared-kernel command paths and usable at supported breakpoints.

### Responsive, offline, and release preparation

Preserve established desktop/tablet behavior and verify at minimum:

- Windows desktop at 1920×1080;
- Android-tablet target around 1920×1200;
- larger desktop/4K layouts required by the existing project tests.

Confirm production build, preview/portable behavior where required, offline reload, locally bundled assets, and no required external runtime requests.

Prepare release-candidate materials, release notes, portable-package evidence, and a clear manual operator acceptance checklist. The checklist must cover normal operation, complete utility loss, asymmetric A/B recovery, Train A loss, Generator-A failure, UPS-A output loss, STS transfer, CHWP/CWP/chiller/CRAH failures, high ambient, alarm acknowledgement, trip/reset, clear-failure versus reset, facility status, reset/replay, desktop/tablet, and offline/portable operation.

## Required regression coverage

Add or update automated coverage for:

- 0.2A electrical topology, 0.2B electrical controls, 0.2C mechanical topology, 0.2D mechanical controls, and 0.2E cross-domain integration;
- shared kernel, alarms, events, failure injection, reset, replay, and checksum behavior;
- expanded Electrical and Mechanical Studio projections, commands, faceplates, alarms/events, facility status, and failure controls;
- responsive desktop/tablet presentation and accessibility;
- offline reload, local assets, production preview, and portable packaging required by repository governance.

Run applicable verification with `npm.cmd`, fix task-caused failures, and do not claim a pass unless it actually ran.

## Release boundary

MVP 0.2F may prepare a release candidate, portable package, release notes, regression evidence, and manual UAT checklist. Do **not** create `v0.2.0`, call MVP 0.2 released, or publish a release until automated gates and user acceptance are complete.

## Out of scope

Do not implement:

- MVP 0.3 Scenario Library;
- procedures, guided operations, scoring, assessment, learner performance, or instructor tools;
- Data Hall or rack thermal modelling;
- topology editing, custom facility authoring, import/export/share of facilities;
- cloud, backend, multiplayer, or post-1.0 functionality;
- detailed power-flow, short-circuit, coordination, arc-flash, motor-start transient, full hydraulic, CFD, refrigerant, or certification modelling.

## Completion report

Report requirements addressed, files, dependencies, tests, commands actually run, actual results, responsive/offline/manual acceptance evidence, release-candidate artifacts, limitations, and the next approved task. Do not transition beyond MVP 0.2F without explicit acceptance.
