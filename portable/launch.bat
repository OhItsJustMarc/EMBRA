@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if %ERRORLEVEL% EQU 0 goto run_with_py

where python >nul 2>nul
if %ERRORLEVEL% EQU 0 goto run_with_python

echo Python 3 is required to launch Critical Facilities Lab.
endlocal & exit /b 1

:run_with_py
py -3 -u local_server.py
goto exit_launcher

:run_with_python
python -u local_server.py

:exit_launcher
set "SERVER_EXIT_CODE=%ERRORLEVEL%"
endlocal & exit /b %SERVER_EXIT_CODE%
