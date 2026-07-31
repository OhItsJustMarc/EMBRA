$ErrorActionPreference = 'Stop'

$shortcutDirectory = if ([string]::IsNullOrWhiteSpace($env:APP_SHORTCUT_DIRECTORY)) {
  [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)
} else {
  [System.IO.Path]::GetFullPath($env:APP_SHORTCUT_DIRECTORY)
}

if ([string]::IsNullOrWhiteSpace($shortcutDirectory) -or -not (Test-Path -LiteralPath $shortcutDirectory -PathType Container)) {
  throw 'The Desktop folder for the shortcut could not be found.'
}

$packageDirectory = Split-Path -Parent $PSCommandPath
$launcherPath = Join-Path $packageDirectory 'launch.bat'

if (-not (Test-Path -LiteralPath $launcherPath -PathType Leaf)) {
  throw 'launch.bat could not be found beside the shortcut installer.'
}

$shortcutPath = Join-Path $shortcutDirectory 'Critical Facilities Lab.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $launcherPath
$shortcut.WorkingDirectory = $packageDirectory
$shortcut.Description = 'Launch Critical Facilities Lab'
$shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,220"
$shortcut.Save()

Write-Output "Desktop shortcut created: $shortcutPath"
