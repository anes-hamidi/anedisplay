param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$srcPath = Join-Path $scriptDir 'FieldBridge.cs'
$outPath = Join-Path $scriptDir 'FieldBridge.exe'

if (-not (Test-Path $srcPath)) {
    throw "Source file not found: $srcPath"
}

if (-not $Force -and (Test-Path $outPath)) {
    $srcTime = (Get-Item $srcPath).LastWriteTimeUtc
    $outTime = (Get-Item $outPath).LastWriteTimeUtc
    if ($outTime -ge $srcTime) {
        Write-Host "FieldBridge.exe is already up to date."
        exit 0
    }
}

$fwDir = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc = Join-Path $fwDir 'csc.exe'
if (-not (Test-Path $csc)) {
    throw "Built-in C# compiler not found at $csc"
}

$refs = @(
    (Join-Path $fwDir 'WPF\UIAutomationClient.dll'),
    (Join-Path $fwDir 'WPF\UIAutomationTypes.dll'),
    (Join-Path $fwDir 'WPF\WindowsBase.dll'),
    (Join-Path $fwDir 'System.Windows.Forms.dll'),
    (Join-Path $fwDir 'System.Drawing.dll')
)

foreach ($ref in $refs) {
    if (-not (Test-Path $ref)) {
        throw "Required .NET assembly not found: $ref"
    }
}

$refArgs = $refs | ForEach-Object { "/reference:$_" }

Write-Host "Compiling FieldBridge.exe with $csc ..."
& $csc /nologo /optimize+ /target:exe /platform:x64 /utf8output /warn:3 "/out:$outPath" $refArgs $srcPath

if ($LASTEXITCODE -ne 0) {
    throw "csc.exe failed with exit code $LASTEXITCODE"
}

Write-Host "Built: $outPath"
