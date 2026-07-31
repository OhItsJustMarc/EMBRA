# MVP 0.1 Acceptance Criteria

## Offline

- Static production build
- No required external runtime request
- Offline reload passes
- IndexedDB persistence works
- Portable ZIP launches without Node.js
- Static Python server contains no simulation logic

## UI

- Electrical and Mechanical Studio navigation
- Fixed SVG diagrams
- Equipment inspector
- Automation logic panel
- Alarm panel
- Event timeline
- Failure controls
- Simulation controls
- 44×44 CSS-pixel primary touch targets
- 1280×800 layout passes

## Logic

- Headless deterministic kernel
- Commands and immutable events
- Commanded, physical, indicated, and observed states
- Simulation-time timers
- Permissives and interlocks
- Alarms and failures
- Snapshots and replay
- Stabilization and oscillation protection

## Electrical

- Complete breaker behavior
- Utility and generator source logic
- Transformer and bus energization
- Capacity and overload
- Generator sequence
- UPS battery behavior
- Prohibited paralleling protection

## Mechanical

- Pump, valve, chiller, and CRAH state machines
- Electrical and flow dependencies
- Mechanical path evaluation
- Airflow and cooling separation
- Restart automation

## Scenario

- Critical load remains supported
- Generator transfer completes
- Mechanical recovery follows electrical restoration
- Required failures produce expected alarms
- Replay produces identical final checksum
