@echo off
setlocal

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-desktop-shortcut.ps1"
if errorlevel 1 (
  echo Failed to create the Critical Facilities Lab desktop shortcut.
  pause
  exit /b 1
)

echo The Critical Facilities Lab desktop shortcut is ready to use.
