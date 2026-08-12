# EMBRA MVP 0.1 Portable Distribution

The approved portable artifact name is `critical-facilities-lab-mvp-0.1.zip`. It is phase-neutral:
the same versioned name is used for the complete MVP 0.1 release, rather than retaining a stale
phase-specific filename. Packaging also creates `critical-facilities-lab-mvp-0.1.zip.sha256` for
the exact generated archive.

## Package contents and boundary

`npm.cmd run package` creates a clean staging tree and ZIP containing:

- the current Vite `dist/` production application under `www/`, including the service worker and
  manifest;
- `local_server.py`, which only serves static files from `www/` on loopback;
- attached launchers, a Windows shortcut installer, this guide, and the release README.

The package is validated against the current production index and entry assets, including the
accepted integrated-scenario HMI marker. It contains no `src/`, `tests/`, `node_modules`, `.git`,
backend, or Node.js runtime. Production source maps are disabled for the portable build.

## Build and validate

```powershell
npm.cmd run build
npm.cmd run package
npm.cmd run verify:release
Get-FileHash release\critical-facilities-lab-mvp-0.1.zip -Algorithm SHA256
```

Compare `Get-FileHash` with the hash recorded in
`release/critical-facilities-lab-mvp-0.1.zip.sha256`. `verify:release` checks the archive’s
required files, checksum, single portable root, and absence of development tooling.

## Windows launch and shutdown

1. Extract the ZIP outside the source repository. A path with spaces is supported.
2. Double-click `launch.bat` from the extracted `critical-facilities-lab` folder.
3. After the launcher reports that it is serving the application, open
   `http://127.0.0.1:8000/` in a browser. The Windows launcher does not open a browser
   automatically.
4. Keep the command window open while using EMBRA.
5. Press `Ctrl+C` or close that command window to stop the attached Python server. It releases
   port 8000 with the launcher process tree.

The launcher tries `py -3` first, then `python`. It never uses `start`, `cmd /k`, `pause`, a
detached server, or Node.js. Run `Install Desktop Shortcut.bat` after extraction if a desktop
shortcut is desired. The shortcut points to the current extracted folder; recreate it if the
folder is moved.

If launch reports that port 8000 is already in use, close the other local process and retry. The
static server intentionally binds only to `127.0.0.1`; it does not expose the application on a
network interface.

## macOS/Linux launch and shutdown

Python 3 must be available as `python3`.

```sh
sh launch.sh
```

Set `APP_PORT` before launch to use an alternate port. The script uses `exec` so `Ctrl+C` stops the
foreground Python server directly.

## Offline update recovery

On a first launch, allow the local page to finish loading so its service worker can cache the
production shell. Electrical Studio, Mechanical Studio, the integrated scenario, themes,
preferences, alarms/events, reset, and replay then work without external requests.

If a new extraction appears to show an older UI, close all EMBRA tabs, clear site data (including
service workers and caches) for `127.0.0.1`, reopen the current package, and reload once while the
launcher is running. The current worker claims clients and cleans old caches automatically.

## Manual package acceptance

Perform the clean-extraction, launcher, offline-reload, reset, scenario, and shutdown checks in
[`RELEASE_CANDIDATE_CHECKLIST.md`](RELEASE_CANDIDATE_CHECKLIST.md). Record actual outcomes; the
checklist is not a claim that a particular physical device or pilot session has been completed.
