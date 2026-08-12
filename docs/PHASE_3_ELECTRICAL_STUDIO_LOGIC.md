# Phase 3 Electrical Studio Logic

## Scope and boundary

Phase 3 adds a deterministic, React-free electrical domain package under
`src/electrical`. React renders immutable snapshots and submits typed commands only. The fixed
Electrical Studio one-line is now live; the Mechanical Studio remains the accepted Phase 1
read-only mock and receives only the derived electrical-availability display for Mechanical
Distribution. No pump, chiller, valve, CRAH, flow, cooling, thermal, rack, scenario, or topology
editing behavior is included.

## Shared-kernel boundary

There is one runtime. `src/simulation/kernel.ts` owns the authoritative clock,
deterministic scheduler, immutable event sequence, command results, generic failure and alarm
engines, snapshots, reset, replay, checksum, and bounded stabilization/oscillation reporting.
`src/electrical/kernel.ts` is a thin facade over that kernel; it maps typed electrical commands
to the shared dispatcher and projects the shared runtime into an electrical presentation snapshot.

`src/electrical/kernel.ts` also registers a pure domain adapter. The adapter owns only electrical
state transitions, fixed-topology solver passes, timer work descriptions, transfer-controller
decisions, and alarm-condition predicates. It returns immutable domain-event and scheduler-action
descriptions; it never owns a clock, queue, event log, snapshot, replay log, or checksum.
`src/electrical/presentation.ts` maps that immutable state into the fixed SVG/faceplate model.
React components submit commands to the facade and render its snapshot; they do not mutate runtime
state. Mechanical Studio remains the accepted read-only Phase 1 fixture.

## Fixed topology

```text
Utility A -> Main Breaker A -> Transformer A -> Critical Bus A -> UPS A -> Critical Load
Generator A -> Generator Breaker A -> Critical Bus A
Critical Bus A -> Mechanical Distribution
```

The solver is a steady-state conductive-path calculation. A physically open breaker never
conducts. It derives source availability, critical-bus energization, active source, connected
load, available capacity, loading, overload, UPS input, critical-load output, and Mechanical
Distribution electrical availability. It intentionally excludes short-circuit, protection-study,
arc-flash, harmonic, power-factor, voltage-drop, transient-stability, and generator-paralleling
calculations.

## Commands, events, and determinism

`ElectricalKernel` follows the Phase 2 shared-kernel contract: commands are validated before
equipment state changes; events are immutable, sequenced, causal, and correlated; all timers use
authoritative simulation time; and snapshot, reset, replay, and a canonical checksum are
available. The electrical stabilization loop has a bounded eight-pass convergence guard. It is
outside React and imports no browser APIs.

Operator commands support clock start, pause, discrete step, speed selection, reset, breaker
open/close/trip/reset, generator start/stop/reset, failure set/clear, and alarm acknowledgement.
Rejected commands retain evidence and a required corrective condition. In particular, generator
breaker close requires an available generator and a physically open main breaker, while main
breaker close requires generator breaker open. These checks also apply to transfer automation.

## HMI clock and event history behavior

The HMI Run control is a presentation adapter for the shared clock: while it is selected, it
submits fixed `clock.advance` commands of `1 second × selected speed` to the shared kernel. Browser
time only paces visible refreshes; it never supplies a simulation duration, evaluates a rule, or
changes electrical state. Step submits the same exact configured simulation-time increment once.
When paused, the HMI explicitly states that timers wait for Run or Step, while failure injection
still immediately activates the transfer controller and UPS battery response.

The Electrical Studio event timeline presents every immutable electrical event in chronological
sequence. It is a fixed six-row, vertically scrollable, keyboard-focusable history viewport, so
large histories do not grow the application page. It remains at the newest event only when the
operator is already at the bottom; manually reviewing older history preserves that position.

## Engineering assumptions

These deliberately simplified MVP values are defined in
`src/electrical/definitions.ts` and must not be used for facility design:

| Item                                        | Value                             |
| ------------------------------------------- | --------------------------------- |
| Utility / transformer capacity              | 2,500 kW                          |
| Generator capacity                          | 2,000 kW                          |
| Critical / mechanical-distribution demand   | 600 kW / 300 kW                   |
| UPS capacity                                | 750 kW                            |
| UPS full battery runtime at critical load   | 10 minutes                        |
| UPS low-battery threshold                   | 20%                               |
| Breaker opening / closing delay             | 1 second / 1 second               |
| Main-breaker open validation                | 1 second                          |
| Utility-loss validation                     | 3 seconds                         |
| Generator start request / crank / stabilize | 2 seconds / 5 seconds / 5 seconds |
| Generator cooldown / maximum start attempts | 10 seconds / 3                    |
| Transfer timeout                            | 45 seconds                        |

During normal transfer, the UPS immediately changes to battery operation at utility loss and
keeps the critical load energized while usable capacity remains. On the nominal sequence, the
generator is available at 15 seconds, Main Breaker A opens at 16 seconds, its explicit validation
completes at 17 seconds, Generator Breaker A closes at 18 seconds, and the UPS returns online with
zero critical-load interruption.

## State machines and fault handling

- Both breakers retain commanded, physical, indicated, and controller-observed positions; they
  model control power, mechanism readiness, delays, trip latch, lockout, failed-open and
  failed-close motion, and false-open/false-closed indication.
- Generator A implements stopped, start-requested, cranking, stabilizing, available, loaded,
  cooling-down, failed-to-start, and locked-out states.
- UPS A implements off, starting, online, on-battery, static-bypass, maintenance-bypass, overload,
  battery-low, battery-depleted, and failed states. Input, battery state, load, and injected
  failures determine automatic operation; the non-normal bypass modes are typed kernel commands
  but are intentionally not exposed as primary Phase 3 HMI controls.
- The transfer controller exposes utility validation, generator start, main-breaker opening,
  explicit main-open validation, generator-breaker closing, completion, and timeout states. The
  originating utility-failure correlation ID is retained across scheduled generator, breaker,
  controller, alarm, and completion/timeout events.
- Electrical failures and alarms cover utility loss, generator failure, breaker failures/control
  power/indication/trip lockout, UPS low/depleted/overload, source overload, prohibited parallel
  close attempt, and transfer timeout. Alarm activation, acknowledgement, and clearing are
  immutable timeline events.

## Verification focus

`tests/unit/electrical/kernel.test.ts` covers shared-kernel ownership, both failure directions for
both breakers, interlocks and rejection evidence, false indications, lockout/reset, precise
generator and UPS timings, solver outputs, explicit main-open validation, correlation continuity,
nominal and failed-transfer replay, snapshots/checksums, and a domain oscillation fixture. Browser tests cover live Electrical
Studio controls, visible rejection evidence, alarms, timeline, failure controls, offline reload,
theme preservation, fixed diagrams, touch targets, responsive layouts, and the unchanged mocked
Mechanical Studio.

## Phase 3 HMI visualization layer

The fixed SVG diagrams remain a single shared logical coordinate system for desktop and touch
layouts. `src/electrical/presentation.ts` converts the immutable electrical snapshot into
connection display metadata: each base conductor and any motion overlay use the exact same SVG path
geometry. An electrical overlay is active only when its represented Phase 3 segment is energized,
the clock is running, and Motion is not Off. Paused, stepped, reset, and Motion Off states retain a
static energized conductor; inactive and bad-data paths do not animate. The open Main Breaker A or
Generator Breaker A stops downstream display motion because the existing solver has already
reported that segment de-energized. Display direction is explicit metadata, not a new flow
calculation.

The Mechanical Studio remains a Phase 1 read-only fixture. Its existing measurements report 0 L/s,
so its fluid connections are visibly static and do not render motion overlays. The same SVG
connection component accepts a confirmed `flowing` display state for a future Phase 4 snapshot, but
this work does not create a hydraulic solver, infer flow from pump readiness, or invent mechanical
operating data. Reverse electrical or fluid markers remain unavailable until an authoritative
domain snapshot explicitly supplies a reverse direction.

The existing theme system now supplies semantic conductor, pipe, energized, flow, and motion
tokens while keeping alarm red, warning amber, manual blue, bad-data magenta, unavailable gray,
and selection cyan operationally stable across all ten presets. Motion and Interaction Mode share
the Phase 0 preferences adapter and mirror their values to local storage for immediate startup.
Auto interaction selection prefers a coarse, no-hover, touch-capable primary environment and keeps
a hybrid fine-pointer/hover workstation desktop-first; Android user-agent detection is not used.
Motion honors `prefers-reduced-motion`; Full, Reduced, and Off preserve static state communication.

The browser suite captures representative tablet (1920 x 1200), desktop, QHD, 4K, and ultrawide
views and asserts no page-level horizontal overflow. It also verifies path state attributes, open
breaker interruption, zero-flow mechanical behavior, reduced motion, interaction persistence,
accessible tabs, focus treatment, 44 px primary targets, and offline reload. These captures are
test artifacts, not committed marketing screenshots.

## Operational shell layout

The Phase 3 electrical presentation keeps its existing SCADA shell and separates its operational
context from display preferences. At ordinary workstation widths the header uses a three-region,
two-tier grid: the EMBRA wordmark and facility name span both rows; concise View, Mode, Simulation,
Time, and Alarms readouts occupy the center of the first row; Colorway, Appearance, Motion, and
Interaction Mode occupy the aligned center of the second; and the Run, Pause, Step, Reset, and speed
cluster spans both rows on the right. The active studio appears only in View, rather than being
repeated beside the brand. The complete simulation-time guidance remains available to assistive
technology through the concise Simulation readout rather than reserving permanent header width.

The equipment inspector has two deliberate layouts. Expanded mode retains the full faceplate,
including its selection and active tab. Collapsed mode is a compact 52 CSS-pixel desktop rail (60
CSS pixels for touch layouts) containing only the labelled expand button. It does not render hidden
faceplate content, a vertical summary, tabs, or a nested scroll region. Focus moves to that expand
button when collapsing. Changing the inspector width triggers one controlled presentation-only
Fit View after the grid settles; it does not alter the simulation, selection, motion preference, or
electrical snapshot.
