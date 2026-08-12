# EMBRA MVP 0.1 Release-Candidate Checklist

EMBRA is an offline training platform for critical facilities. MVP 0.1 uses a fixed topology; it
is not an operating procedure, facility controller, or engineering-design calculation.

## Release architecture and dependency posture

- `src/` is the single authoritative application source tree. `vite.config.ts` builds it to
  `dist/`; preview, Playwright, and the portable package use that same output.
- `src/simulation` remains the only simulation runtime. Electrical, mechanical, and scenario
  domains retain their accepted Phase 3–5 boundaries; Phase 6 adds no facility behavior.
- Runtime dependencies are React, React DOM, IndexedDB adapter `idb`, and `vite-plugin-pwa`.
  Development/build dependencies are Vite, TypeScript, ESLint, Prettier, Vitest, Playwright,
  Archiver, and Yauzl. There is no runtime network client or backend dependency.
- Run `npm.cmd audit` and `npm.cmd ls` for the exact lockfile state. Do not use `npm audit fix
--force` for a release candidate; review any future advisory before a deliberate compatible
  update.
- The current clean install emits non-blocking deprecation notices for transitive `glob` 10/11.
  `npm.cmd audit` reports zero vulnerabilities; track the notices through their upstream tooling
  rather than forcing a release-risking dependency upgrade.

## Automated release gate

Run and record the actual output:

```powershell
npm.cmd ci
npm.cmd audit
npm.cmd ls
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd run test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run package
npm.cmd run verify:release
npm.cmd run verify:portable
python -m unittest discover -s tests/server -v
```

The automated suite covers the shared-kernel replay/checksum contract, electrical/mechanical and
scenario behavior, reset cycles, presentation preferences, keyboard focus, touch targets,
responsive overflow, service-worker cache replacement, offline reload, no required external
runtime request, current-HMI preview, archive checksum/content, static-server safety, occupied-port
diagnostic, launcher startup/shutdown, and shortcut creation. It does not replace physical device
or pilot-user validation.

## Manual release-candidate matrix

Mark each entry only after performing it on the indicated environment.

| Check                                                                                    | Development | Production preview | Fresh portable extraction | Result / observation |
| ---------------------------------------------------------------------------------------- | ----------- | ------------------ | ------------------------- | -------------------- |
| Electrical utility-loss transfer reaches stable generator-backed operation               | ☐           | ☐                  | ☐                         |                      |
| Mechanical restart follows valid electrical restoration                                  | ☐           | ☐                  | ☐                         |                      |
| Integrated scenario reaches COMPLETE with nine milestones                                | ☐           | ☐                  | ☐                         |                      |
| One electrical, mechanical, and integrated failure each terminates or alarms correctly   | ☐           | ☐                  | ☐                         |                      |
| Alarm activation, acknowledgement, clearing, events, and six-row timeline scrolling work | ☐           | ☐                  | ☐                         |                      |
| Theme, motion, and interaction preferences persist through reload/reset                  | ☐           | ☐                  | ☐                         |                      |
| Offline reload works after initial load and old service-worker caches are cleared        | ☐           | ☐                  | ☐                         |                      |
| No external runtime request appears in network tools                                     | ☐           | ☐                  | ☐                         |                      |
| Reset removes active scenario/failure/alarm state but preserves UI preferences           | ☐           | ☐                  | ☐                         |                      |
| Launcher exits cleanly and releases the port                                             | —           | —                  | ☐                         |                      |

### Phase 6 acceptance record — 2026-08-11

The final manual matrix was accepted by the release owner. The accepted evidence covers a fresh
portable extraction, supported-desktop launch/shutdown, offline reload, the golden integrated
scenario, failure/alarm/reset workflow, preference retention, a physical tablet workflow,
accessibility/performance review, electrical and mechanical review, and a pilot-user scenario run.
No unresolved critical defect was reported. Detailed device and pilot-session notes were not
recorded in this repository.

## Device, accessibility, and usability checks

- Test desktop 1366×768, 1536×864, 1920×1080, 1920×1200, QHD, 4K, and an ultrawide viewport;
  also test the supported 1280×800 tablet layout. Confirm no horizontal page overflow.
- On a physical Android tablet, complete the golden integrated scenario using touch; verify 44 px
  primary targets, legible labels, faceplate access, timeline scrolling, and persistent display
  preferences. Record model, browser, OS, zoom, and any issue.
- Complete the keyboard path: skip link, studio navigation, diagram selection, faceplate tabs,
  controls, timeline, scenario actions, and reset. Confirm visible focus, meaningful accessible
  names/status, no focus trap, and text that does not rely on color alone.
- Test light, dark, and all relevant colorways; test Full, Reduced, and Off motion. Reduced/Off
  motion must retain textual state information.
- Have qualified electrical and mechanical reviewers confirm that the documented MVP assumptions
  remain clearly marked as training-only. Have pilot users complete the golden scenario and record
  usability observations separately from automated results.

## Recovery and repeatability checks

- Try invalid/missing UI preference values and unavailable private-storage conditions; the app must
  start with safe defaults and preserve in-memory use.
- Start a scenario, inject a supported failure, reset while it is active, then run the scenario
  again. Repeat several run/pause/step/reset cycles; stale timers, alarms, failures, and scenario
  work must not persist.
- Export a scenario log and verify it is valid JSON. Import is intentionally not an MVP feature, so
  malformed-import recovery does not apply.
- Verify the portable package from a fresh extraction outside the repository, including a path with
  spaces. Confirm the static server rejects parent-path access, provides a clear occupied-port
  message, and has no dependency on the parent path or Node.js.

## Known MVP limitations

- No thermal, rack, Data Hall, hydraulic, refrigerant, CFD, or facility-design model.
- No procedures, assessment, instructor tooling, scenario authoring, topology editing, cloud,
  backend, multiplayer, automatic transfer switching, or synchronization switching.
- Physical Android tablet, engineering review, and pilot-session evidence are release-acceptance
  activities; automated checks cannot substitute for those human validations.
