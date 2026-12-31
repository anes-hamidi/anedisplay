param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8765,
    [switch]$Https,
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'

$startupDir = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupDir 'AneDisplay.lnk'

if ($Uninstall) {
    if (Test-Path -LiteralPath $shortcutPath) {
        Remove-Item -LiteralPath $shortcutPath -Force
        Write-Host "Removed auto-start shortcut: $shortcutPath"
    } else {
        Write-Host "No AneDisplay auto-start shortcut found."
    }
    exit 0
}

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$startScript = Join-Path $root 'start.ps1'
if (-not (Test-Path $startScript)) {
    throw "Could not find start.ps1 at $startScript"
}

$argsList = @('-NoProfile', '-WindowStyle', 'Minimized', '-ExecutionPolicy', 'Bypass', '-File', "`"$startScript`"", '-Port', "$Port", '-NoOpen')
if ($Https) {
    $argsList += '-Https'
}

$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut($shortcutPath)
$shortcut.TargetPath = (Get-Command powershell.exe).Source
$shortcut.Arguments = ($argsList -join ' ')
$shortcut.WorkingDirectory = $root
$shortcut.Description = 'AneDisplay — customer display, ads & counter camera'
$shortcut.WindowStyle = 7 # Minimized
$shortcut.Save()

Write-Host "Installed Windows auto-start shortcut: $shortcutPath"
Write-Host "To remove later: .\install_autostart.ps1 -Uninstall"
