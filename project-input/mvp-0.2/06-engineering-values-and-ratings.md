# EMBRA MVP 0.2 — Engineering Values and Ratings

These are frozen reference-model values, not design calculations or field ratings to use for an
operating facility.

## M02-VAL-001 — Core and mechanical-electric values

| Item                           | Frozen value                                                         |
| ------------------------------ | -------------------------------------------------------------------- |
| IT design load / cooling load  | 600 kW / 600 kW                                                      |
| UPS A/B                        | 750 kW each                                                          |
| Chiller A/B                    | 650 kW each                                                          |
| CRAH A/B                       | 650 kW each                                                          |
| CHWP A/B                       | 350 GPM each                                                         |
| CHWS / design CHWR / design ΔT | 45°F / 57°F / 12°F target, not forced                                |
| Chiller-1 electrical           | 120 kW max; about 111 kW at 600 kW cooling                           |
| Chiller-2 electrical           | 210 kW max; about 194 kW at 600 kW cooling, including condenser fans |
| CHWP / CWP-1                   | 10 kW each at 100%                                                   |
| CT fan                         | 15 kW                                                                |
| CRAH fan                       | 30 kW each max                                                       |
| Controls/auxiliary             | 5 kW per train                                                       |
| Speed-driven pump/fan power    | approximately speed³                                                 |
| Normal mechanical A/B          | about 154 kW / 8 kW                                                  |
| A-only running / sizing        | about 173 kW / 175 kW                                                |
| B-only running / sizing        | about 231 kW / 235 kW                                                |
| Modeled mechanical maximum A/B | 190 kW / 255 kW                                                      |

## M02-VAL-002 — Reference calculation assumptions

IT downstream efficiency is 98%; UPS efficiency is 97%; facility-transformer efficiency is 98.5%;
and 480 V sizing power factor is 0.90.

## M02-VAL-003 — Major electrical equipment

| Asset                               | Frozen rating                                         |
| ----------------------------------- | ----------------------------------------------------- |
| System / MV gear / MV breaker class | 13.2 kV / 15 kV class / 1,200 A                       |
| Generator A/B                       | 1,000 kW / 1,250 kVA / PF 0.80 / 13.2 kV / 60 Hz      |
| XFMR A/B                            | 1,500 kVA, 13.2 kV→480 V; secondary FLA about 1,804 A |
| LV Bus A/B                          | 2,000 A                                               |
| UPS feeder/output switchboard A/B   | 1,200 A                                               |
| MECH-SWBD A/B                       | 600 A                                                 |

Worst-B survival reference: IT UPS input about 631 kW; mechanical running about 235 kW; LV
running about 866 kW; modeled LV maximum about 886 kW; generator-side maximum about 900 kW;
generator about 90%; transformer about 66% at PF 0.90.

## M02-VAL-004 — Downstream distribution

| Asset               | Frozen rating                                            |
| ------------------- | -------------------------------------------------------- |
| PDU A/B             | 625 kVA, 480Δ→208Y/120; 800 A primary; 2,000 A secondary |
| Busway A/B          | 1,600 A                                                  |
| RPP A/B             | 225 A                                                    |
| STS                 | 250 A, 480 V                                             |
| PDU-S               | 150 kVA; 225 A primary; 600 A secondary                  |
| RPP-S               | 400 A                                                    |
| Rack tap / Rack PDU | 60 A                                                     |

## M02-VAL-005 — Breakers and feeders

`CB-UA`, `CB-UB`, `CB-GA`, `CB-GB`, `CB-TIE-MV`, `CB-XA`, and `CB-XB` are 15 kV class / 1,200 A.
`CB-LVA` and `CB-LVB` are 2,000 A. UPS `UIB`, `BIB`, `SSIB`, `UOB`, and `MBB` are 1,200 A; the
UPS `BCB` DC amp rating is intentionally deferred. UPS→PDU feeders are 800 A and UPS→STS feeders
are 250 A. PDU secondary bus/main is 2,000 A; busway 1,600 A; RPP 225 A. STS
source/static/load/bypass paths are 250 A. PDU-S primary is 225 A, secondary 600 A, and RPP-S
400 A.

Chiller-1 is 225 A; Chiller-2 is 400 A; MCC-A is 100 A; CHWP-1, CWP-1, and CT fan are 30 A each;
MCC-B is 60 A; CHWP-2 is 30 A; CRAH panel A/B is 100 A; CRAH branch is 60 A; and controls A/B are
20 A.

## M02-VAL-006 — Separation rule

Ampacity, equipment capacity, modeled loading, and protection state are separate values. A
solver must not infer one from another merely because their nominal numbers are related.
