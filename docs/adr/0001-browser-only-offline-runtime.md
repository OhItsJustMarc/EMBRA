# ADR 0001: Use a browser-only offline runtime

## Status

Accepted — Phase 0

## Context

The MVP must operate with no required backend, cloud service, CDN, telemetry, remote font, or
account.

## Decision

Build a static React/Vite application with only local assets and precache it with a generated
service worker. The portable distribution uses a local Python static-file server solely to give
the browser a local origin.

## Consequences

Production behavior remains in browser-delivered TypeScript. The server must not gain API routes,
simulation logic, or persistence responsibilities.
