# Phase 0 Foundation

## Scope

Phase 0 establishes a reproducible, browser-only offline foundation. It does not include
simulation logic, Electrical or Mechanical Studio interfaces, diagrams, controls, alarms, or
scenario behavior. The only rendered page is a smoke-test page.

## Runtime boundaries

- Vite emits static files only.
- The generated service worker precaches local build assets for offline reload.
- `scripts/static_server.py` serves static files and client-side routes only. It contains no
  application, persistence, or simulation behavior.
- `src/platform/persistence` provides IndexedDB adapters only. It does not define simulation
  state, commands, or events.

## Persistence

The `critical-facilities-lab` IndexedDB database has separate `records` and `preferences`
stores. Later phases must define versioned, validated record formats before storing facilities,
scenarios, events, snapshots, or replay data.

## Development and verification

Run the commands in the root `README.md`. Playwright launches the static production build and
proves that the smoke-test page reloads after the browser context is taken offline.
