$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
$manager = Join-Path $scriptDir "scribe_manager.py"
$icon = Join-Path $scriptDir "scribe_manager.ico"
$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "Scribe Manager.lnk"

$pythonw = Join-Path $env:LOCALAPPDATA "Programs\Python\Python39\pythonw.exe"
if (-not (Test-Path $pythonw)) {
  $command = Get-Command pythonw -ErrorAction SilentlyContinue
  if ($command) { $pythonw = $command.Source }
}
if (-not $pythonw -or -not (Test-Path $pythonw)) {
  throw "Could not find pythonw.exe. Install Python and try again."
}
if (-not (Test-Path $manager)) {
  throw "Could not find $manager"
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $pythonw
$shortcut.Arguments = "`"$manager`""
$shortcut.WorkingDirectory = $repoRoot
$shortcut.WindowStyle = 1
$shortcut.Description = "Scribe Manager"
if (Test-Path $icon) {
  $shortcut.IconLocation = "$icon,0"
}
$shortcut.Save()

Write-Output "Created $shortcutPath"
