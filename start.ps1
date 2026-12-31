param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8765,
    [switch]$Https,
    [switch]$Http,
    [switch]$NoOpen,
    [switch]$RebuildBridge
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$buildScript = Join-Path $root 'bridge\build_bridge.ps1'
if ($RebuildBridge) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $buildScript -Force
} else {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $buildScript
}

$pyArgs = @('-m', 'server.main', '--port', "$Port")
if (-not $Http) { $pyArgs += '--https' }
if ($NoOpen) { $pyArgs += '--no-open' }

Write-Host "Starting AneDisplay on port $Port ($(if ($Http) { 'HTTP' } else { 'HTTPS' })) ..."
& python @pyArgs
