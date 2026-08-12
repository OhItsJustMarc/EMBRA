@echo off
setlocal

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-desktop-shortcut.ps1"
if errorlevel 1 (
  echo Failed to create the EMBRA desktop shortcut.
  pause
  exit /b 1
)

echo The EMBRA desktop shortcut is ready to use.
