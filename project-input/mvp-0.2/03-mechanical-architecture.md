# EMBRA MVP 0.2 — Mechanical Architecture

## M02-MA-001 — Mechanical electrical topology

```text
LV BUS A → MECH-SWBD-A
  ├ Chiller-1
  ├ MCC-A → CHWP-1 / CWP-1 / CT-1 fan
  ├ CRAH Panel-A → CRAH-1
  └ Controls-A

LV BUS B → MECH-SWBD-B
  ├ Chiller-2
  ├ MCC-B → CHWP-2
  ├ CRAH Panel-B → CRAH-2
  └ Controls-B
```

There is no mechanical switchboard tie.

## M02-MA-002 — Common chilled-water architecture

```text
Common CHWR
→ CHWP-1 / CHWP-2 parallel
→ common discharge
→ Chiller-1 / Chiller-2 parallel
→ common CHWS
→ CRAH-1 / CRAH-2 parallel
→ common CHWR
```

The fixed definition includes chiller isolation, CRAH isolation, two-way PICVs, a normally closed
minimum-flow bypass from CHWS to CHWR, CHWS/CHWR temperature, system flow, remote differential
pressure, chiller evaporator flow, CRAH branch flow, VFD pump control, and a CHW Plant Controller.

Normal posture is CHWP-1 lead / CHWP-2 standby, Chiller-1 lead / Chiller-2 standby, and both
CRAHs running/load-sharing. Failover changes lead. Restoration restores redundancy but does not
cause immediate automatic failback.

## M02-MA-003 — Chiller trains

Chiller-1 is a 650 kW water-cooled screw chiller on Train A and the default lead. Its condenser
loop is CT-1 basin → CWP-1 → chiller condenser → CT-1 → basin. `CWP-1` and `CT-1` are Train A.

Chiller-2 is a 650 kW air-cooled variable-speed screw chiller on Train B. It has two logical
approximately 325 kW circuits/fan groups. A single circuit fault normally leaves a degraded
approximately 325 kW capability.

## M02-MA-004 — CRAH units

Each CRAH is rated 650 kW with 105,000 CFM design airflow and a variable-speed fan plus two-way
PICV. Fan control establishes airflow; valve control targets 72°F supply air. Airflow, cooling,
health, and redundancy remain separate concepts. Humidity, reheat, and latent load are deferred.
