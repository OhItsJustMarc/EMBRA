# Portable distribution

`npm run package` creates `release/critical-facilities-lab-mvp-0.1.zip`. Extract it to a local
directory, then run `launch.bat` on Windows or `sh launch.sh` on macOS/Linux.

On Windows, run `Install Desktop Shortcut.bat` once after extraction to add a `Critical
Facilities Lab` shortcut to the current user's Desktop. The shortcut targets `launch.bat` in the
extracted folder. If that folder is moved or deleted, run the installer again from its new
location before using the Desktop shortcut.

The package contains the current prebuilt static application, including the accepted Phase 1 SCADA
HMI, local service-worker assets, a minimal Python static server, and launchers. Packaging verifies
that staged assets match the current production build. It does not contain Node.js, a backend, or
raw source files.

Requirements:

- A current desktop browser with service-worker support.
- Python 3 available as `py -3` or `python` on Windows, or `python3` on macOS/Linux.
- Local TCP port 8000 available on Windows. The macOS/Linux launcher accepts `APP_PORT` to use
  another port.

Keep the terminal or command window open while using the app. On Windows, press `Ctrl+C` or
close the launcher command window to stop the server; this also closes its local port. The server
binds only to `127.0.0.1` and makes no network request.
