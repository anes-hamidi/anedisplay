param(
    [switch]$SkipInstaller
)

$ErrorActionPreference = 'Stop'

$packagingDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $packagingDir
Set-Location $root

Write-Host "[1/4] Building FieldBridge.exe (AneDisplay) ..."
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'bridge\build_bridge.ps1') -Force

Write-Host "[2/4] Building AneDisplayBar.exe (native tray & mini-toolbar) ..."
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'bar\build_bar.ps1') -Force

Write-Host "[3/4] Bundling AneDisplayServer.exe with PyInstaller ..."
python -m PyInstaller --version | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "PyInstaller is not installed. Run: python -m pip install pyinstaller"
}
& python -m PyInstaller --clean --noconfirm (Join-Path $packagingDir 'AneDisplay.spec')
if ($LASTEXITCODE -ne 0) {
    throw "PyInstaller build failed."
}

$distDir = Join-Path $root 'dist\AneDisplay'
Copy-Item (Join-Path $root 'bar\AneDisplayBar.exe') (Join-Path $distDir 'AneDisplay.exe') -Force
Copy-Item (Join-Path $root 'bar\lib\Microsoft.Web.WebView2.Core.dll') $distDir -Force
Copy-Item (Join-Path $root 'bar\lib\Microsoft.Web.WebView2.WinForms.dll') $distDir -Force
Copy-Item (Join-Path $root 'bar\lib\WebView2Loader.dll') $distDir -Force
$distBrand = Join-Path $distDir 'brand'
if (-not (Test-Path $distBrand)) {
    New-Item -ItemType Directory -Path $distBrand -Force | Out-Null
}
Copy-Item (Join-Path $root 'brand\anesolutions.ico') (Join-Path $distBrand 'anesolutions.ico') -Force

if ($SkipInstaller) {
    Write-Host "Done! Standalone folder: $distDir"
    exit 0
}

$iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (-not (Test-Path $iscc)) {
    $cmd = Get-Command iscc -ErrorAction SilentlyContinue
    if ($cmd) { $iscc = $cmd.Source } else { throw "Inno Setup 6 (ISCC.exe) not found." }
}

Write-Host "[4/4] Building AneDisplaySetup.exe with Inno Setup ..."
& $iscc (Join-Path $packagingDir 'AneDisplay.iss')
if ($LASTEXITCODE -ne 0) {
    throw "Inno Setup build failed."
}

$installerPath = Join-Path $root 'installer_out\AneDisplaySetup.exe'
$sumsPath = Join-Path $root 'installer_out\SHA256SUMS.txt'
$hash = (Get-FileHash -Path $installerPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -Path $sumsPath -Value "$hash  AneDisplaySetup.exe" -Encoding ASCII

Write-Host ""
Write-Host "SUCCESS! Installer created at: $installerPath"
Write-Host "SHA-256: $hash ($sumsPath)"
