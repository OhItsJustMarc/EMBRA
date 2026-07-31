# ADR 0003: Reserve the simulation boundary outside React

## Status

Accepted — Phase 0

## Context

The MVP requires commands and immutable events, deterministic replay, and a core that runs
without React.

## Decision

Phase 0 creates no simulation state. Subsequent phases will place the headless kernel outside
`src/app`; React will submit commands and render derived state only.

## Consequences

Do not introduce stateful equipment or timer behavior in React components. The smoke-test page is
intentionally not a future Studio implementation.
