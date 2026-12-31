param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

$barDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $barDir
$srcPath = Join-Path $barDir 'AneDisplayBar.cs'
$outPath = Join-Path $barDir 'AneDisplayBar.exe'
$iconPath = Join-Path $rootDir 'brand\anesolutions.ico'
$libDir = Join-Path $barDir 'lib'

if (-not (Test-Path $srcPath)) {
    throw "Source file not found: $srcPath"
}

if (-not (Test-Path $libDir)) {
    New-Item -ItemType Directory -Path $libDir -Force | Out-Null
}

$wvCoreLib = Join-Path $libDir 'Microsoft.Web.WebView2.Core.dll'
$wvWinFormsLib = Join-Path $libDir 'Microsoft.Web.WebView2.WinForms.dll'
$wvLoaderLib = Join-Path $libDir 'WebView2Loader.dll'

if (-not ((Test-Path $wvCoreLib) -and (Test-Path $wvWinFormsLib) -and (Test-Path $wvLoaderLib))) {
    $nugetRoot = Join-Path $env:USERPROFILE '.nuget\packages\microsoft.web.webview2'
    if (-not (Test-Path $nugetRoot)) {
        throw "WebView2 NuGet package not found under $nugetRoot. Install Microsoft.Web.WebView2 or place DLLs in $libDir."
    }
    $pkgDir = Get-ChildItem $nugetRoot -Directory | Sort-Object Name -Descending | Select-Object -First 1
    if (-not $pkgDir) {
        throw "No Microsoft.Web.WebView2 version directory found under $nugetRoot."
    }
    Copy-Item (Join-Path $pkgDir.FullName 'lib\net45\Microsoft.Web.WebView2.Core.dll') $wvCoreLib -Force
    Copy-Item (Join-Path $pkgDir.FullName 'lib\net45\Microsoft.Web.WebView2.WinForms.dll') $wvWinFormsLib -Force
    Copy-Item (Join-Path $pkgDir.FullName 'runtimes\win-x64\native\WebView2Loader.dll') $wvLoaderLib -Force
    Write-Host "Copied WebView2 DLLs from $($pkgDir.Name) into bar\lib\"
}

# Keep runtime DLLs next to AneDisplayBar.exe for dev runs
Copy-Item $wvCoreLib (Join-Path $barDir 'Microsoft.Web.WebView2.Core.dll') -Force
Copy-Item $wvWinFormsLib (Join-Path $barDir 'Microsoft.Web.WebView2.WinForms.dll') -Force
Copy-Item $wvLoaderLib (Join-Path $barDir 'WebView2Loader.dll') -Force

if (-not $Force -and (Test-Path $outPath)) {
    $srcTime = (Get-Item $srcPath).LastWriteTimeUtc
    $outTime = (Get-Item $outPath).LastWriteTimeUtc
    if ($outTime -ge $srcTime) {
        Write-Host "AneDisplayBar.exe is already up to date."
        exit 0
    }
}

$fwDir = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc = Join-Path $fwDir 'csc.exe'
if (-not (Test-Path $csc)) {
    throw "Built-in C# compiler not found at $csc"
}

$refs = @(
    (Join-Path $fwDir 'System.dll'),
    (Join-Path $fwDir 'System.Core.dll'),
    (Join-Path $fwDir 'System.Drawing.dll'),
    (Join-Path $fwDir 'System.Windows.Forms.dll'),
    (Join-Path $fwDir 'System.Web.Extensions.dll'),
    (Join-Path $fwDir 'System.Net.Http.dll'),
    $wvCoreLib,
    $wvWinFormsLib
)

foreach ($ref in $refs) {
    if (-not (Test-Path $ref)) {
        throw "Required assembly not found: $ref"
    }
}

$argsList = @(
    '/nologo',
    '/optimize+',
    '/target:winexe',
    '/platform:x64',
    '/utf8output',
    '/warn:3',
    "/out:$outPath"
)
if (Test-Path $iconPath) {
    $argsList += "/win32icon:$iconPath"
}
foreach ($ref in $refs) {
    $argsList += "/reference:$ref"
}
$argsList += $srcPath

Write-Host "Compiling AneDisplayBar.exe with $csc ..."
& $csc @argsList

if ($LASTEXITCODE -ne 0) {
    throw "csc.exe failed with exit code $LASTEXITCODE"
}

Write-Host "Built: $outPath"
