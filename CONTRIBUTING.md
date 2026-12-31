# Contributing to AneDisplay

Thank you for helping improve AneDisplay!

## Local Setup

Requirements (Windows 10/11):
- Python 3.11+ (`aiohttp`, `cryptography`, and `pyinstaller` for packaging)
- Built-in `.NET Framework 4.x` compiler (`csc.exe`, already included with Windows)
- `Microsoft.Web.WebView2` NuGet package (DLLs placed in `bar\lib\`)
- Inno Setup 6 (only needed to build `AneDisplaySetup.exe`)

## Important Conventions

- **`bridge/FieldBridge.cs` & `bar/AneDisplayBar.cs`**: Keep strictly **C# 5 syntax** (compiled directly by built-in `csc.exe`, no `.NET SDK` required).
- **Privacy boundary**: Never add keyboard hooks, screen capture, cloud sync, or telemetry. Keep all non-phone/password filtering local inside `FieldBridge.cs`.
- **No inline JS/CSS**: Maintain strict CSP compatibility across `web/`.
- **Languages**: Keep UI copy updated for **AR** (RTL), **FR**, and **EN**.

## Running Checks

```powershell
# Unit & HTTP tests
python -m unittest discover -s tests -v

# Rebuild native C# executables
.\bridge\build_bridge.ps1 -Force
.\bar\build_bar.ps1 -Force

# Full installer build + SHA256SUMS.txt
.\packaging\build_installer.ps1
```

## Pull Requests

1. Fork https://github.com/anes-hamidi/anedisplay and create a feature branch.
2. Keep changes focused and add unit tests in `tests/` when changing server logic.
3. Confirm unit tests pass and both C# binaries compile with zero errors/warnings.
