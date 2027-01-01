#define MyAppName "AneDisplay"
#define MyAppVersion "1.0.2"
#define MyAppPublisher "AneSolutions"
#define MyAppURL "https://github.com/anes-hamidi/anedisplay"
#define MyAppExeName "AneDisplay.exe"
#define MyAppPort "8765"

[Setup]
AppId={{CF59BC0E-8BF1-42AD-B7EC-94E59446981A}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases/latest
VersionInfoVersion=1.0.2.0
VersionInfoCompany=AneSolutions (Anes Hamidi)
VersionInfoDescription=AneDisplay Setup Installer
VersionInfoProductName=AneDisplay
VersionInfoProductVersion=1.0.2
VersionInfoCopyright=Copyright (c) 2026 AneSolutions (MIT License)
DefaultDirName={autopf}\AneDisplay
DefaultGroupName={#MyAppName}
OutputDir=..\installer_out
OutputBaseFilename=AneDisplaySetup
SetupIconFile=..\brand\anesolutions.ico
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
; Intentional: HKCU Run value allows the non-admin tray toggle to manage autostart without UAC prompts.
UsedUserAreasWarning=no
UninstallDisplayIcon={app}\{#MyAppExeName}
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "french"; MessagesFile: "compiler:Languages\French.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Créer un raccourci sur le Bureau"; GroupDescription: "Raccourcis :"
Name: "autostart"; Description: "Démarrer automatiquement avec Windows (réduit)"; GroupDescription: "Options :"
Name: "firewall"; Description: "Autoriser automatiquement le port {#MyAppPort} dans le pare-feu Windows (réseau local)"; GroupDescription: "Réseau :"

[Files]
Source: "..\dist\AneDisplay\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{group}\Ouvrir Admin (PC)"; Filename: "https://127.0.0.1:{#MyAppPort}/admin"
Name: "{group}\Désinstaller {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "AneDisplay"; ValueData: """{app}\{#MyAppExeName}"" --minimized"; Flags: uninsdeletevalue; Tasks: autostart
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "AneDisplay"; Flags: uninsdeletevalue; Tasks: not autostart

[Run]
Filename: "netsh.exe"; Parameters: "advfirewall firewall delete rule name=""AneDisplay"""; Flags: runhidden; Tasks: firewall
Filename: "netsh.exe"; Parameters: "advfirewall firewall add rule name=""AneDisplay"" dir=in action=allow program=""{app}\AneDisplayServer.exe"" protocol=TCP localport={#MyAppPort} remoteip=localsubnet profile=private,public"; Flags: runhidden; Tasks: firewall
Filename: "{app}\{#MyAppExeName}"; Description: "Lancer {#MyAppName} maintenant"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "netsh.exe"; Parameters: "advfirewall firewall delete rule name=""AneDisplay"""; Flags: runhidden; RunOnceId: "RemoveFirewallRule"
