# ADR 0002: Keep browser persistence behind IndexedDB adapters

## Status

Accepted — Phase 0

## Context

The MVP needs local persistence and later requires deterministic replay, snapshots, imports, and
exports.

## Decision

Use IndexedDB through small typed adapters with separate `records` and `preferences` stores.

## Consequences

Later phases must add versioned schemas and validate imported documents. Presentation components
should access persisted values through adapters rather than browser storage APIs directly.
