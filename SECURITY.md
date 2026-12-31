# Security & Privacy Policy

AneDisplay is designed to run **100% locally** on your Windows PC and local Wi-Fi network. There is **no cloud backend** and **no telemetry**.

## Read-Only Privacy Guarantees (`FieldBridge.cs`)

- **No keyboard hooks, no `SendInput`, no clicks, no `SetFocus`, no screen capture.**
- Uses Windows UI Automation strictly in read-only mode on the currently focused single-line editable control.
- Locally hard-blocks password fields (`IsPassword == true`), desktop/browser password managers, multiline/document fields, and non-phone text **before** anything leaves `FieldBridge.exe`.
- Self-window titles (`AneDisplay`, `AneSolutions`, `FieldMirror`) are ignored automatically.

## Network & Access Control

- **Admin / Panel / WebSocket routes** (`/panel`, `/admin`, `/api/admin/*`, `/ws/admin`) are restricted to **loopback (`127.0.0.1` / `::1`) only**, with strict `Host`, `Origin`, `Sec-Fetch-Site`, and `X-AneDisplay-Admin: 1` CSRF checks.
- **Customer display & camera routes** are restricted to private/local subnet IPs, require a rotating pairing token (`display_token`), and default to local **HTTPS** (self-signed SAN certificate covering local IPv4 addresses).
- Optional **Secret PIN** is hashed using **PBKDF2-HMAC-SHA256** (200,000 iterations, random 128-bit salt) with rate-limiting and exponential lockout.
- **Strict CSP** prevents external scripts, frames, or outbound browser connections.
- **Update check** is strictly opt-in (only sends a single `GET` to GitHub Releases API when the user clicks **Check for updates**).

## Verifying Downloads

Verify `AneDisplaySetup.exe` against the published `SHA256SUMS.txt` on the matching GitHub Release:

```powershell
Get-FileHash .\AneDisplaySetup.exe -Algorithm SHA256
```

## Reporting a Vulnerability

Please report security issues privately via **GitHub Security Advisories** on:
https://github.com/anes-hamidi/anedisplay/security/advisories

Do not post sensitive credentials, tokens, or personal phone numbers in public issues.
