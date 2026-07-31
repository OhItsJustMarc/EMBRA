@echo off
setlocal
set "APP_DIRECTORY=%~dp0"
if "%APP_PORT%"=="" set "APP_PORT=8000"
set "OPEN_BROWSER="
if /I not "%APP_NO_OPEN%"=="1" set "OPEN_BROWSER=--open-browser"

where py >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  py -3 "%APP_DIRECTORY%server.py" --directory "%APP_DIRECTORY%www" --port %APP_PORT% %OPEN_BROWSER%
) else (
  where python >nul 2>nul
  if %ERRORLEVEL% NEQ 0 (
    echo Python 3 is required to launch Critical Facilities Lab.
    pause
    exit /b 1
  )
  python "%APP_DIRECTORY%server.py" --directory "%APP_DIRECTORY%www" --port %APP_PORT% %OPEN_BROWSER%
)

set "SERVER_EXIT_CODE=%ERRORLEVEL%"
endlocal & exit /b %SERVER_EXIT_CODE%
