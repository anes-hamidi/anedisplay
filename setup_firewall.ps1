param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8765,
    [switch]$Remove
)

$ErrorActionPreference = 'Stop'
$ruleName = "AneDisplay - TCP $Port"

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Warning "Ce script doit etre execute en tant qu'Administrateur."
    Write-Host "  powershell -ExecutionPolicy Bypass -File `"$($MyInvocation.MyCommand.Path)`" -Port $Port"
    exit 1
}

$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if ($Remove) {
    if ($existing) {
        Remove-NetFirewallRule -DisplayName $ruleName
        Write-Host "Regle pare-feu supprimee : $ruleName"
    } else {
        Write-Host "Aucune regle AneDisplay trouvee pour le port $Port."
    }
    exit 0
}

if ($existing) {
    Remove-NetFirewallRule -DisplayName $ruleName
}

New-NetFirewallRule `
    -DisplayName $ruleName `
    -Direction Inbound `
    -Action Allow `
    -Protocol TCP `
    -LocalPort $Port `
    -RemoteAddress LocalSubnet `
    -Profile Any | Out-Null

Write-Host "Regle pare-feu ajoutee : $ruleName (TCP $Port, LocalSubnet uniquement)."
Write-Host "Pour la retirer plus tard : .\setup_firewall.ps1 -Port $Port -Remove"
