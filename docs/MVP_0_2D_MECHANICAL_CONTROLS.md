# MVP 0.2D — Mechanical Controls, Instrumentation, and Failures

## Boundary and engineering authority

[\`src/mechanical/mvp02/controls.ts\`](../src/mechanical/mvp02/controls.ts) is a React-free mechanical-domain adapter hosted by the shared Phase 2 kernel. The shared kernel owns simulation time, deterministic scheduling, immutable events, generic failure/alarm state, snapshots, reset, replay, checksum, bounded stabilization, and oscillation reporting. The adapter owns only mechanical definitions, validation, reducers, control calculations, and projections; it does not create a second runtime.

[\`src/mechanical/mvp02/definition.ts\`](../src/mechanical/mvp02/definition.ts) is the single frozen authority for 0.2D engineering values. The adapter imports those values directly.

## Delivered behavior

- CHWP lead/lag control uses simulation-time VFD ramp, 3 s flow proof, 5 s low-flow protection, common-loop recovery, and frozen one-/two-chiller targets. Recovery changes lead and never auto-fails back.
- Chiller starts require physical and controller-observed isolation path, valid evaporator/condenser proof, and two proven pumps for Chiller 2. Rejection, accepted failed start, and later latched trip are distinct immutable outcomes.
- Eight isolation valves retain commanded, physical, indicated, and controller-observed position. Commands enter \`OPENING\`/\`CLOSING\`; motion completes only when simulation time advances. Stuck open/closed, failed motion, false indication, control-power loss, disagreement, and protected-equipment closing interlocks are deterministic.
- Chiller 1 models CWP/CT/basin protection. Chiller 2 models two 325 kW circuits, exact 10 s stage/60 s sub-250 kW destage, fan-group failures, and ambient capacity/warning/trip.
- CRAH proof quality remains distinct from physical fan operation. A bad lead proof protects the CRAH after 3 s, removes only its verified cooling, and allows the healthy peer to take over. PICV commanded/physical/indicated/observed positions remain separate.

## Instrumentation, failures, alarms, and correlation

Every modeled sensor retains physical truth, observed value, quality, active failure mode, and configured forced/bias values. Supported deterministic modes are \`NORMAL\`, \`DROPOUT\`, \`STALE\`, \`FORCED\`, \`STUCK_HIGH\`, \`STUCK_LOW\`, \`BIAS\`, and \`SUSPECT\`; no random normal noise is used. Critical proof quality blocks starts or protects a running asset. Supervisory quality degrades controller posture and alarms without inventing a fallback value.

The registered catalog covers CHWP, bypass, CWP, CT, basin/makeup, Chiller 1, Chiller 2 circuits/fan groups, CRAHs/PICVs, all modeled sensor forms, and all modeled isolation valves. Each is an initiating cause; equipment, proof, capacity, control, alarm, and event consequences are derived.

\`mvp02MechanicalAlarmRecovery\` explicitly declares every 0.2D alarm as \`AUTO_CLEAR\`, \`CONDITION_RECOVERY\`, or \`LATCHED_MANUAL_RESET\`. ACK is independent. Clearing a cause does not clear a latched trip.

The runtime retains \`firstOut\`, causal-parent correlation, consequential alarm IDs, and primary-presentation suppression. CHWP/CWP/CT-caused chiller-trip presentation is rationalized without deleting downstream events. Automatic lag-chiller start is shared-scheduler work carrying the initiating correlation; an independent failure retains its own correlation.

## Frozen 44-item acceptance matrix

All focused entries below are explicit assertions in [\`tests/unit/mechanical/mvp02-controls.test.ts\`](../tests/unit/mechanical/mvp02-controls.test.ts), unless a prior regression path is named. PASS evidence is the named assertion in the focused 0.2D suite and the complete repository gate.

| ID  | Requirement                       | Explicit test                                                                                                                              | Source behavior                  | Evidence |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- | -------- |
| 1   | Normal lead/lag initialization    | \`initializes the frozen normal lead/lag posture without React\`                                                                           | \`initialState\`                 | PASS     |
| 2   | Pump startup/ramp/proof           | \`uses shared simulation time for VFD ramp/flow proof and rejects a second chiller without its second pump\`                               | \`updatePump\`                   | PASS     |
| 3   | Failed start vs rejected command  | \`keeps rejected starts, accepted failed starts, and running trips distinct\`                                                              | validation/start transitions     | PASS     |
| 4   | CHWP failover                     | \`uses common-loop lag-pump failover to preserve Chiller-1 and does not auto-fail back\`                                                   | lag-pump recovery                | PASS     |
| 5   | Healthy chiller preserved         | \`uses common-loop lag-pump failover to preserve Chiller-1 and does not auto-fail back\`                                                   | common loop                      | PASS     |
| 6   | One-chiller min-flow              | \`enforces chiller isolation and condenser permissives, then stages only for frozen CHWS or capacity conditions\`                          | 210 GPM validation               | PASS     |
| 7   | Two-chiller min-flow              | \`uses shared simulation time for VFD ramp/flow proof and rejects a second chiller without its second pump\`                               | 420 GPM validation               | PASS     |
| 8   | Second-pump requirement           | \`uses shared simulation time for VFD ramp/flow proof and rejects a second chiller without its second pump\`                               | \`INSUFFICIENT_SYSTEM_FLOW\`     | PASS     |
| 9   | Bypass control                    | \`models bypass failures and CWP-derived Chiller-1 protection with Chiller-2 recovery\`                                                    | derived bypass                   | PASS     |
| 10  | Bypass stuck closed               | \`models bypass failures and CWP-derived Chiller-1 protection with Chiller-2 recovery\`                                                    | 0% physical bypass               | PASS     |
| 11  | Bypass stuck open                 | \`models bypass failures and CWP-derived Chiller-1 protection with Chiller-2 recovery\`                                                    | 100% physical bypass             | PASS     |
| 12  | Chiller-1 evaporator permissive   | \`handles critical and supervisory instrumentation, acknowledgement, clear-vs-reset, correlation, reset, and replay\`                      | failed proof rejection           | PASS     |
| 13  | Chiller-1 condenser permissive    | \`enforces chiller isolation and condenser permissives, then stages only for frozen CHWS or capacity conditions\`                          | failed condenser proof rejection | PASS     |
| 14  | CWP failure chain                 | \`models bypass failures and CWP-derived Chiller-1 protection with Chiller-2 recovery\`                                                    | timed Chiller-1 trip             | PASS     |
| 15  | Chiller-2 recovery                | \`models bypass failures and CWP-derived Chiller-1 protection with Chiller-2 recovery\`                                                    | lag start request                | PASS     |
| 16  | CT derating before trip           | \`derates CT-fan loss before high-condenser trip and preserves Chiller-2 circuit degradation\`                                             | ECWT derate                      | PASS     |
| 17  | Chiller-1 high condenser trip     | \`derates CT-fan loss before high-condenser trip and preserves Chiller-2 circuit degradation\`                                             | >100°F timer                     | PASS     |
| 18  | Chiller-2 circuit staging         | \`destages Chiller-2 Circuit 2B only after the frozen 60-second sub-250 kW interval and resets the timer on demand recovery\`              | Circuit 2A/2B                    | PASS     |
| 19  | One-circuit degraded operation    | \`derates CT-fan loss before high-condenser trip and preserves Chiller-2 circuit degradation\`                                             | 325 kW capacity                  | PASS     |
| 20  | OADB derating                     | \`uses deterministic ambient warning/trip and separates CRAH airflow from PICV cooling capability\`                                        | ambient capacity curve           | PASS     |
| 21  | High ambient warning              | \`uses deterministic ambient warning/trip and separates CRAH airflow from PICV cooling capability\`                                        | >110°F alarm                     | PASS     |
| 22  | High ambient trip                 | \`uses deterministic ambient warning/trip and separates CRAH airflow from PICV cooling capability\`                                        | >130°F / 30 s                    | PASS     |
| 23  | CRAH airflow proof                | \`uses the frozen airflow-proof interval before protecting a running CRAH and starts peer takeover without inventing a physical fan loss\` | physical vs proof                | PASS     |
| 24  | CRAH airflow/takeover             | \`uses the frozen airflow-proof interval before protecting a running CRAH and starts peer takeover without inventing a physical fan loss\` | 3 s + peer                       | PASS     |
| 25  | CRAH full-load takeover           | \`uses deterministic ambient warning/trip and separates CRAH airflow from PICV cooling capability\`                                        | 94,800 CFM / 600 kW              | PASS     |
| 26  | No CRAH-induced stage             | \`enforces chiller isolation and condenser permissives, then stages only for frozen CHWS or capacity conditions\`                          | Chiller-2 remains disabled       | PASS     |
| 27  | PICV stuck closed                 | \`uses deterministic ambient warning/trip and separates CRAH airflow from PICV cooling capability\`                                        | no cooling                       | PASS     |
| 28  | PICV partial/cooling limited      | \`uses deterministic ambient warning/trip and separates CRAH airflow from PICV cooling capability\`                                        | 250 kW projection                | PASS     |
| 29  | CHWS high staging                 | \`enforces chiller isolation and condenser permissives, then stages only for frozen CHWS or capacity conditions\`                          | >47°F / 10 s                     | PASS     |
| 30  | Capacity-insufficient staging     | \`enforces chiller isolation and condenser permissives, then stages only for frozen CHWS or capacity conditions\`                          | capacity < demand                | PASS     |
| 31  | 120 s destaging                   | \`uses simulation-time staging and 120-second stable destaging with post-flow\`                                                            | stable timer/post-flow           | PASS     |
| 32  | Failover changes lead             | \`uses common-loop lag-pump failover to preserve Chiller-1 and does not auto-fail back\`                                                   | CHWP-2 lead                      | PASS     |
| 33  | No automatic failback             | \`uses common-loop lag-pump failover to preserve Chiller-1 and does not auto-fail back\`                                                   | lead retained                    | PASS     |
| 34  | Critical sensor failure           | \`handles critical and supervisory instrumentation, acknowledgement, clear-vs-reset, correlation, reset, and replay\`                      | evap proof blocks start          | PASS     |
| 35  | Supervisory sensor failure        | \`validates every registered 0.2D initiating cause and gives each representative asset or sensor a deterministic consequence\`             | remote-DP/SAT/OADB               | PASS     |
| 36  | ACK != RESET                      | \`keeps ACK, clear failure, and safe manual reset as distinct shared-kernel operations\`                                                   | ACK leaves latch                 | PASS     |
| 37  | CLEAR FAILURE != RESET            | \`keeps ACK, clear failure, and safe manual reset as distinct shared-kernel operations\`                                                   | clear leaves latch               | PASS     |
| 38  | First-out/correlation             | \`preserves CWP first-out correlation while rationalizing its consequential chiller-trip alarm and keeps a second cause independent\`      | first-out metadata               | PASS     |
| 39  | Simultaneous independent failures | \`retains initiating correlation through timed CWP consequences while preserving an independent concurrent failure correlation\`           | MECH-X vs MECH-Y                 | PASS     |
| 40  | Canonical reset                   | \`uses deterministic replay and canonical reset across a timed mechanical failure sequence\`                                               | shared reset                     | PASS     |
| 41  | Replay/checksum                   | \`uses deterministic replay and canonical reset across a timed mechanical failure sequence\`                                               | replay checksum/order            | PASS     |
| 42  | 0.2A/0.2B/0.2C regressions        | \`tests/unit/electrical/mvp02-topology.test.ts\`, \`mvp02-controls.test.ts\`, \`tests/unit/mechanical/mvp02-topology.test.ts\`             | prior phases                     | PASS     |
| 43  | MVP 0.1 regressions               | \`tests/unit/electrical/kernel.test.ts\`, \`tests/unit/mechanical/kernel.test.ts\`, UI/package tests                                       | prior product behavior           | PASS     |
| 44  | Headless operation without React  | \`initializes the frozen normal lead/lag posture without React\`                                                                           | no \`document\`                  | PASS     |

## Final focused gap audit

| Gap                             | Result   | Explicit evidence                                                                                                                          |
| ------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Isolation valves                | COMPLETE | \`models isolation valves with separate commanded, physical, indicated, and observed positions plus protected close interlocks\`           |
| Registered failure consequences | COMPLETE | \`validates every registered 0.2D initiating cause and gives each representative asset or sensor a deterministic consequence\`             |
| Configurable sensor forms       | COMPLETE | \`applies every configured deterministic sensor observation form without random normal noise\`                                             |
| CRAH proof protection           | COMPLETE | \`uses the frozen airflow-proof interval before protecting a running CRAH and starts peer takeover without inventing a physical fan loss\` |
| Circuit 2B destage              | COMPLETE | exact 59.999 s/60.000 s/reset test                                                                                                         |
| Alarm recovery classes          | COMPLETE | explicit map plus auto/condition/manual-reset assertions                                                                                   |
| Flood rationalization           | COMPLETE | first-out/causal/consequential metadata and chain assertions                                                                               |
| Timed correlation continuity    | COMPLETE | shared scheduled lag-chiller execution retains MECH-X; MECH-Y remains independent                                                          |
| All 44 acceptance entries       | COMPLETE | matrix above                                                                                                                               |

## Deferred work

MVP 0.2D does not add electrical-to-mechanical demand feedback, facility service projection, cross-domain stabilization, integrated scenarios, HMI work, or release packaging. Those belong to MVP 0.2E or MVP 0.2F.
