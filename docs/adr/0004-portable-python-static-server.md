# ADR 0004: Use a minimal local Python server for the portable package

## Status

Accepted — Phase 0

## Context

Browsers require an HTTP origin for dependable service-worker behavior, while the portable ZIP
must launch without Node.js.

## Decision

Ship a Python standard-library static server and platform launchers. It binds to loopback and
supports static assets plus SPA route fallback.

## Consequences

Python 3 is the only launcher prerequisite. The server has no domain routes, evaluates no code,
and cannot access parent paths.
