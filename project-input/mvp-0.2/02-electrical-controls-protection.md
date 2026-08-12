# EMBRA MVP 0.2 — Electrical Controls, Instrumentation, and Protection

## M02-EC-001 — Command safety and transfer sequence

Unsafe commands are rejected before motion. A rejection is not an accepted command that later
fails. A utility main and its corresponding generator breaker may never close together.

`CB-TIE-MV` may close only for A-live/B-dead, A-dead/B-live, or both-dead conditions. It must
reject independently sourced buses and unknown or unsafe bus state. Generator-breaker closure
requires an acceptable generator and a validated utility-main physical and controller-observed
`OPEN` condition.

For each train, utility loss follows this control sequence: bad utility quality → 3 s validation →
generator start request → generator available → open utility main → verify open → close generator
breaker. Transformer protection trips both boundaries and latches lockout until manual reset.

## M02-EC-002 — UPS controls

- Requested static bypass requires an acceptable, synchronized bypass source.
- Inverter failure with valid bypass produces forced static bypass; without valid bypass the UPS
  output is unavailable.
- Battery-unavailable state may leave a UPS online, but removes ride-through capability.
- Maintenance bypass is a real breaker sequence while isolating the UPS; it is not a magic mode
  mutation.

UPS rectifier operational reference is 85–120% voltage and 40–70 Hz. Bypass is acceptable at
90–110% voltage, 57–63 Hz, and correct phase rotation. Online/battery UPS output is regulated at
nominal `GOOD`; bypass output inherits the source quality.

Normal UPS overload response: >100–125% for 10 min, >125–150% for 60 s, and >150% for 200 ms;
expiry forces bypass when valid or makes output unavailable otherwise. On battery, >100–115% for
60 s invokes the specified protective response.

## M02-EC-003 — STS controls

`STS-1` prefers A, transfers break-before-make, and never parallels sources. Automatic transfer
uses only an acceptable alternate source. Auto-retransfer requires 3 s of preferred-source
stability. Manual transfer and retransfer require synchronization. Transfer inhibit protects
against moving a downstream fault. Model SCR open/short and failed transfer. Maintenance bypass A
and B are interlocked.

| Requirement               | Frozen value                                          |
| ------------------------- | ----------------------------------------------------- |
| Source acceptance         | 90–110% V, 57–63 Hz, correct rotation, valid path/SCR |
| Source validation         | 20 ms                                                 |
| Manual/retransfer sync    | Δf ≤0.2 Hz, phase difference ≤15°, 100 ms             |
| Auto-retransfer stability | 3 s                                                   |
| Load-current inhibit      | >125% of 250 A (312.5 A), 20 ms                       |
| Reset inhibit             | <100% for 3 s                                         |
| SCR failed short          | faulted and locked out                                |

## M02-EC-004 — AC-quality reference

| Quality        | Voltage                      | Frequency                     | Other                   |
| -------------- | ---------------------------- | ----------------------------- | ----------------------- |
| `GOOD`         | 95–105%                      | 59.5–60.5 Hz                  | correct rotation        |
| `DEGRADED`     | within 90–110%, outside GOOD | within 59–61 Hz, outside GOOD | correct rotation        |
| `UNACCEPTABLE` | outside outer band           | outside outer band            | or wrong phase rotation |

Utility-loss validation is 3 s. Utility recovery requires 5 s of stable `GOOD` quality.

## M02-EC-005 — Generator protection

Generator `AVAILABLE` requires `GOOD` quality through stabilization. High load is >90% for 10 s;
overload is >100% for 10 s. It trips at >110% for 30 s or >125% for 5 s. Voltage below 85% or
above 115% for 1 s, and frequency below 57 Hz or above 63 Hz for 1 s, also trip. Trips latch and
require manual reset.

## M02-EC-006 — Transformer, feeder, and bus protection

Transformer protection: ≥90% for 30 s high-load indication; >100% for 10 s overload; 180°C for
10 s warning; 200°C for 5 s trip and lockout.

For a generic feeder or bus: ≥90% for 30 s high-load indication; >100% for 5 s overload; >110%
for 120 s, >125% for 30 s, and >150% for 5 s trip. The shortest active timer wins. Reset
overload timers only after <95% for 10 s; a tripped breaker stays latched.

## M02-EC-007 — Instrumentation and indication

Meter-reference metadata is voltage ±0.5%, current ±1%, kW/kVA ±1%, frequency ±0.02 Hz, phase
angle ±1°, and transformer temperature ±2°C. Normal observations are `true`; no random normal
measurement noise is added. Where truth is authoritative, analog disagreement greater than twice
the tolerance for 5 s alarms. Stable breaker physical/indicated disagreement longer than 500 ms
alarms, but normal breaker motion does not create a disagreement alarm.
