# EMBRA MVP 0.2 — Mechanical Controls, Instrumentation, and Protection

## M02-MC-001 — Plant priority and staging rules

Plant-control priority is, in order: protection; CHW flow; usable CHWS; airflow/delivered cooling;
required capacity; redundancy; and preferred lead/efficiency.

One chiller requires one pump, 210 GPM minimum, and a 225 GPM bypass target. Two chillers require
both pumps, 420 GPM aggregate minimum, and a 450 GPM bypass target; each chiller must have at
least 210 GPM proven before the second chiller enables.

The lag chiller starts immediately when the active chiller is unavailable/tripped, or after 10 s
when available capacity is below demand or CHWS exceeds 47°F. Destage only when one chiller can
carry load with at least 25 kW margin, CHWS is at or below 46°F, and that condition is stable for
120 s with no capacity limit. Use 30 s post-flow before isolation/pump destage.

## M02-MC-002 — Chilled-water pumps

Each CHWP is 350 GPM at 75 ft H₂O. Remote-DP setpoint is 12 psi (about 27.7 ft). Speed range is
30% minimum, 60% startup, and 100% maximum, with a ±10 percentage-point/s ramp. Minimum/flow
proof is 210 GPM, proof validation 3 s, and low-flow trip delay 5 s.

## M02-MC-003 — Chiller evaporator controls

Each chiller has 650 kW evaporator capacity. CHWS target is 45°F, band 44.5–45.5°F, and
acceptable temperature is at or below 47°F. Quality validation is 5 s and high-CHWS delay is
10 s. Minimum evaporator flow is 210 GPM with 3 s proof and a 5 s low-flow trip delay. Start is
15 s with a 20 s timeout. Load rises at 10 kW/s and unloads at 25 kW/s. Post-flow is 30 s.

## M02-MC-004 — Chiller-1 condenser controls

`CWP-1` is 550 GPM at 50 ft. The tower reference is 95°F entering / 85°F leaving (10°F range),
78°F outdoor-air wet bulb, 7°F approach, and approximately 800 kW heat rejection. CWS target is
85°F with an 84–86°F band. Condenser proof is 450 GPM for 3 s; low-flow trip delay is 5 s.
Chiller start requires ECWT ≤90°F. ECWT above 90°F for 10 s warns; 90–98°F derates; at 98°F
capacity is approximately 80%; above 100°F for 10 s trips. CT fan range is 30–100%. Basin level
below 30% for 10 s warns; below 15% for 5 s trips/inhibits CWP; unavailable makeup warns.

## M02-MC-005 — Chiller-2 ambient/circuit controls

Reference OADB is 95°F. Full capacity applies at or below 100°F; 100–120°F linearly derates
650→520 kW; 120–130°F linearly derates 520→390 kW. OADB above 110°F for 10 s warns, above 125°F
is a severe derate, and above 130°F for 30 s trips. Circuit 2A leads and Circuit 2B lags. Stage
2B for demand above 300 kW for 10 s; destage below 250 kW for 60 s. Condenser fan groups range
30–100%.

## M02-MC-006 — CRAH controls

Each CRAH is 650 kW; supply target 72°F; design return 92°F; and design ΔT 20°F. Design airflow
is 105,000 CFM. Normal 300 kW uses about 47,400 CFM; 600 kW takeover uses about 94,800 CFM. Fan
range is 30–100% with 15 percentage-point/s ramp and 10 s start timeout. Airflow proof requires
actual airflow at least 80% of command and at least 25,000 CFM for 3 s. PICV maximum is 350 GPM;
normal is about 171 GPM and takeover about 341 GPM. Valve movement is 20 percentage-points/s.
Valve percentage must not be treated as flow percentage. A valve disagreement over 10 points for
5 s alarms. Valve above 95% with supply air above 75°F for 10 s means cooling limited. A fan can
run without chilled water.

## M02-MC-007 — Sensor and trip semantics

Sensor quality values are `GOOD`, `FAILED`, `STALE`, `FORCED`, and `SUSPECT`. Critical proof
failure blocks starting and protects running equipment. Supervisory failure alarms and uses a safe
deterministic fallback only where specified; earlier phases must not invent unspecified fallback
values. Protection/internal trips latch and require manual reset. Recovering a source may restore
eligibility but never clears a latched trip.
