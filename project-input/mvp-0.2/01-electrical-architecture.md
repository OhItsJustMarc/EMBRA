# EMBRA MVP 0.2 — Electrical Architecture

Status: **frozen planned architecture**. This replaces neither the historical MVP 0.1 one-line
nor its implementation until the applicable 0.2 gate is complete.

## M02-EA-001 — Medium-voltage / low-voltage topology

```text
PUBLIC UTILITY
   │
UTILITY SERVICE
   ├── Utility Feeder A → CB-UA → MV BUS A
   └── Utility Feeder B → CB-UB → MV BUS B

GEN-A → CB-GA → MV BUS A
GEN-B → CB-GB → MV BUS B

MV BUS A ═══ CB-TIE-MV [N.O.] ═══ MV BUS B

MV-A → CB-XA → XFMR-A 13.2kV/480V → CB-LVA → LV BUS A
MV-B → CB-XB → XFMR-B 13.2kV/480V → CB-LVB → LV BUS B
```

- One public 13.2 kV service supplies two A/B feeder and train paths.
- Generator A and Generator B connect at MV only to their corresponding train.
- `CB-TIE-MV` is a normally-open maintenance tie. Routine A/B paralleling is not permitted.
- There is no LV tie.
- UPS and mechanical feeders branch independently from their respective 480 V LV buses.
- Mechanical redundancy is split A/B equipment, not an ATS-per-motor design.

## M02-EA-002 — UPS A and B architecture

Each UPS is a 750 kW double-conversion unit with `UIB`, `BIB`, `BCB`, `SSIB`, `UOB`, and `MBB`.

| Path               | Fixed route                                                   |
| ------------------ | ------------------------------------------------------------- |
| Normal             | 480 V → rectifier → DC bus → inverter → output                |
| Battery            | battery → DC bus → inverter → output                          |
| Static bypass      | bypass feeder → static switch → output                        |
| Maintenance bypass | bypass feeder → MBB → downstream output while UPS is isolated |

The frozen mode set is `DOUBLE_CONVERSION`, `ON_BATTERY`, `REQUESTED_STATIC_BYPASS`,
`FORCED_STATIC_BYPASS`, `MAINTENANCE_BYPASS`, and `OUTPUT_UNAVAILABLE`. Health conditions are
independent of the mode. Battery cells, strings, and chemistry are intentionally not modeled.

## M02-EA-003 — IT distribution and physical paths

```text
13.2 kV
→ 13.2/480 V facility transformer
→ 480 V LV
→ 480 V UPS
→ 480 V UPS output switchboard
→ Facility PDU A/B 480Δ→208Y/120
→ IT distribution
```

```text
UPS-A → OUT SWBD-A → PDU-A → Busway-A → Tap-A → Rack PDU-A → PSU-A
UPS-B → OUT SWBD-B → PDU-B → Busway-B → Tap-B → Rack PDU-B → PSU-B
PSU-A + PSU-B → dual-cord IT
```

`RPP-A` and `RPP-B` branch separately from their PDU secondary buses; they are not in series with
the busways. The single-cord path stays at 480 V upstream of its PDU:

```text
UPS OUT SWBD-A — 480 V ─┐
                         ├── STS-1 → PDU-S 480→208Y/120 → RPP-S → 100 kW load
UPS OUT SWBD-B — 480 V ─┘
```

`STS-1` must never be relocated to 208/120 V.

## M02-EA-004 — Exact IT load accounting

| Load                                        |   Quantity | Normal allocation       |
| ------------------------------------------- | ---------: | ----------------------- |
| Dual-cord rack load through Busway A/B      |     450 kW | 225/225 kW              |
| Dual-cord network/auxiliary through RPP-A/B |      50 kW | 25/25 kW                |
| Single-cord load through STS-1/PDU-S/RPP-S  |     100 kW | 100 kW on preferred A   |
| **Total**                                   | **600 kW** | **350 kW A / 250 kW B** |

The dual-cord total is 500 kW, normally split 250/250. `STS-1` prefers A, making the canonical
normal train total **350/250**, which supersedes the former 300/300 planning assumption. When one
dual-cord path is lost, its healthy survivor immediately carries the full dual-cord load. A valid
path requires both conductive connectivity and sufficient capacity.

Availability states are `DUAL_PATH`, `SINGLE_PATH_A`, `SINGLE_PATH_B`, and `NO_VALID_PATH`.
PSU faults remain distinct from upstream path faults.

The rack model is 30 logical 15 kW racks. Each rack has 60 A, 208 V, three-phase Rack PDU A/B and
PSU-A/B. Normal share is 7.5/7.5 kW; a one-path condition is 15 kW on the surviving path.

## M02-EA-005 — 0.2A fixed-definition boundary

0.2A represents all listed fixed physical assets, their IDs, ratings, conductive paths, static
energization, capacity, and load allocation. It does not add new transfer automation, tie command
logic, bypass sequencing, STS automation, protection timers, HMI behavior, or failure semantics;
those are later gates. A minimum static safety invariant may be added only when required to keep
the topology solver from establishing an invalid static path.
