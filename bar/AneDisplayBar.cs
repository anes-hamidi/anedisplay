// AneDisplayBar.cs - Native Windows system-tray shell + floating mini-toolbar
// for AneDisplay. Supervises the headless Python HTTPS backend silently and hosts
// compact on-demand WebView2 popout panels (QR, Ads, Camera, Settings) that dispose
// completely when closed to keep idle RAM low.
// Compiled with built-in csc.exe (.NET Framework 4.x, C# 5 syntax ONLY).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Net.Security;
using System.Net.WebSockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

[assembly: AssemblyTitle("AneDisplay")]
[assembly: AssemblyDescription("Offline-first customer display, ads carousel and counter camera tray app")]
[assembly: AssemblyCompany("AneSolutions (Anes Hamidi)")]
[assembly: AssemblyProduct("AneDisplay")]
[assembly: AssemblyCopyright("Copyright (c) 2026 AneSolutions (MIT License)")]
[assembly: AssemblyVersion("1.0.1.0")]
[assembly: AssemblyFileVersion("1.0.1.0")]
[assembly: AssemblyInformationalVersion("1.0.1")]

namespace AneDisplayDesktop
{
    static class ReleaseInfo
    {
        public const string AppVersion = "1.0.1";
        public const string RepoUrl = "https://github.com/anes-hamidi/anedisplay";
        public const string UpdateApiUrl = "https://api.github.com/repos/anes-hamidi/anedisplay/releases/latest";
        public const string ReleasesUrl = "https://github.com/anes-hamidi/anedisplay/releases/latest";
        public const string AllowedReleasePrefix = "https://github.com/anes-hamidi/anedisplay/";

        public static bool IsNewerVersion(string latestRaw, string currentRaw)
        {
            Version latest = ParseSemver(latestRaw);
            Version current = ParseSemver(currentRaw);
            if (latest == null || current == null) return false;
            return latest.CompareTo(current) > 0;
        }

        private static Version ParseSemver(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return null;
            string s = raw.Trim();
            if (s.StartsWith("v", StringComparison.OrdinalIgnoreCase)) s = s.Substring(1);
            int dash = s.IndexOf('-');
            if (dash > 0) s = s.Substring(0, dash);
            string[] parts = s.Split('.');
            if (parts.Length < 2 || parts.Length > 4) return null;
            int maj, min, pat = 0;
            if (!int.TryParse(parts[0], out maj) || !int.TryParse(parts[1], out min)) return null;
            if (parts.Length >= 3 && !int.TryParse(parts[2], out pat)) return null;
            return new Version(Math.Max(0, maj), Math.Max(0, min), Math.Max(0, pat));
        }
    }

    static class NativeMethods
    {
        public static readonly IntPtr HWND_BROADCAST = new IntPtr(0xFFFF);
        public static readonly uint WM_SHOW_BAR = RegisterWindowMessage("AneDisplay_ShowMiniToolbar_v1");

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern uint RegisterWindowMessage(string lpString);

        [DllImport("user32.dll")]
        public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        public static extern IntPtr GetAncestor(IntPtr hwnd, uint gaFlags);

        public const uint GA_ROOTOWNER = 3;

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        public static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

        public static void EnablePerMonitorDpi()
        {
            try
            {
                if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
            }
            catch { }
            try
            {
                SetProcessDPIAware();
            }
            catch { }
        }
    }

    static class CertHelper
    {
        public static X509Certificate2 LoadPemCert(string pemPath)
        {
            if (string.IsNullOrEmpty(pemPath) || !File.Exists(pemPath)) return null;
            try
            {
                string pem = File.ReadAllText(pemPath, Encoding.ASCII);
                const string begin = "-----BEGIN CERTIFICATE-----";
                const string end = "-----END CERTIFICATE-----";
                int s = pem.IndexOf(begin, StringComparison.Ordinal);
                int e = pem.IndexOf(end, StringComparison.Ordinal);
                if (s < 0 || e <= s) return null;
                string b64 = pem.Substring(s + begin.Length, e - (s + begin.Length))
                    .Replace("\r", "").Replace("\n", "").Replace(" ", "").Trim();
                byte[] der = Convert.FromBase64String(b64);
                return new X509Certificate2(der);
            }
            catch
            {
                return null;
            }
        }

        public static string ComputeSpkiSha256Base64(X509Certificate2 cert)
        {
            if (cert == null) return "";
            try
            {
                byte[] der = cert.GetRawCertData();
                int idx = 0;
                int certEnd;
                if (!ReadDerTag(der, ref idx, 0x30, out certEnd)) return "";
                int tbsEnd;
                if (!ReadDerTag(der, ref idx, 0x30, out tbsEnd)) return "";

                // Optional [0] version
                if (idx < tbsEnd && der[idx] == 0xA0)
                {
                    if (!SkipDerTlv(der, ref idx, tbsEnd)) return "";
                }
                // serialNumber, signature, issuer, validity, subject
                for (int i = 0; i < 5; i++)
                {
                    if (!SkipDerTlv(der, ref idx, tbsEnd)) return "";
                }
                // SubjectPublicKeyInfo TLV (exact DER slice)
                int spkiStart = idx;
                if (!SkipDerTlv(der, ref idx, tbsEnd)) return "";
                int spkiLen = idx - spkiStart;
                if (spkiLen <= 0) return "";

                using (SHA256 sha = SHA256.Create())
                {
                    byte[] hash = sha.ComputeHash(der, spkiStart, spkiLen);
                    return Convert.ToBase64String(hash);
                }
            }
            catch
            {
                return "";
            }
        }

        private static bool ReadDerTag(byte[] buf, ref int idx, byte expectedTag, out int endIdx)
        {
            endIdx = 0;
            if (idx >= buf.Length || buf[idx] != expectedTag) return false;
            idx++;
            int len;
            if (!ReadDerLength(buf, ref idx, out len)) return false;
            if (idx + len > buf.Length) return false;
            endIdx = idx + len;
            return true;
        }

        private static bool SkipDerTlv(byte[] buf, ref int idx, int limit)
        {
            if (idx >= limit) return false;
            idx++;
            int len;
            if (!ReadDerLength(buf, ref idx, out len)) return false;
            if (idx + len > limit) return false;
            idx += len;
            return true;
        }

        private static bool ReadDerLength(byte[] buf, ref int idx, out int len)
        {
            len = 0;
            if (idx >= buf.Length) return false;
            byte b = buf[idx++];
            if ((b & 0x80) == 0)
            {
                len = b;
                return true;
            }
            int numBytes = b & 0x7F;
            if (numBytes <= 0 || numBytes > 4 || idx + numBytes > buf.Length) return false;
            for (int i = 0; i < numBytes; i++)
            {
                len = (len << 8) | buf[idx++];
            }
            return len >= 0;
        }
    }

    static class AutostartHelper
    {
        private const string RunKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
        private const string ValueName = "AneDisplay";

        private static string LegacyShortcutPath()
        {
            string startup = Environment.GetFolderPath(Environment.SpecialFolder.Startup);
            return Path.Combine(startup, "AneDisplay.lnk");
        }

        public static bool IsEnabled()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(RunKeyPath, false))
                {
                    if (key != null)
                    {
                        object val = key.GetValue(ValueName);
                        if (val is string && !string.IsNullOrEmpty((string)val)) return true;
                    }
                }
            }
            catch { }
            try
            {
                return File.Exists(LegacyShortcutPath());
            }
            catch
            {
                return false;
            }
        }

        public static void SetEnabled(bool enabled, string exePath)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(RunKeyPath, true))
                {
                    if (key != null)
                    {
                        if (enabled)
                        {
                            key.SetValue(ValueName, "\"" + exePath + "\" --minimized");
                        }
                        else
                        {
                            key.DeleteValue(ValueName, false);
                        }
                    }
                }
            }
            catch { }

            try
            {
                string lnk = LegacyShortcutPath();
                if (File.Exists(lnk))
                {
                    File.Delete(lnk);
                }
            }
            catch { }
        }
    }

    class BarPrefs
    {
        public int X = int.MinValue;
        public int Y = int.MinValue;
        public bool Collapsed = false;
        public bool Visible = true;
        public string Theme = "dark";
        public string Lang = "fr";

        public static BarPrefs Load(string path)
        {
            BarPrefs prefs = new BarPrefs();
            if (!File.Exists(path)) return prefs;
            try
            {
                string json = File.ReadAllText(path, Encoding.UTF8);
                JavaScriptSerializer ser = new JavaScriptSerializer();
                Dictionary<string, object> d = ser.Deserialize<Dictionary<string, object>>(json);
                if (d == null) return prefs;
                prefs.X = GetInt(d, "x", int.MinValue);
                prefs.Y = GetInt(d, "y", int.MinValue);
                prefs.Collapsed = GetBool(d, "collapsed", false);
                prefs.Visible = GetBool(d, "visible", true);
                string th = GetString(d, "theme", "dark");
                prefs.Theme = (th == "light") ? "light" : "dark";
                string lg = GetString(d, "lang", "fr");
                prefs.Lang = (lg == "en" || lg == "ar") ? lg : "fr";
            }
            catch { }
            return prefs;
        }

        public void Save(string path)
        {
            try
            {
                string dir = Path.GetDirectoryName(path);
                if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir)) Directory.CreateDirectory(dir);
                JavaScriptSerializer ser = new JavaScriptSerializer();
                Dictionary<string, object> d = new Dictionary<string, object>();
                d["x"] = X;
                d["y"] = Y;
                d["collapsed"] = Collapsed;
                d["visible"] = Visible;
                d["theme"] = Theme;
                d["lang"] = Lang;
                string tmp = path + ".tmp";
                File.WriteAllText(tmp, ser.Serialize(d), Encoding.UTF8);
                if (File.Exists(path)) File.Delete(path);
                File.Move(tmp, path);
            }
            catch { }
        }

        internal static string GetString(Dictionary<string, object> d, string key, string fallback)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v != null) return Convert.ToString(v);
            return fallback;
        }

        internal static bool GetBool(Dictionary<string, object> d, string key, bool fallback)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v is bool) return (bool)v;
            return fallback;
        }

        internal static int GetInt(Dictionary<string, object> d, string key, int fallback)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v != null)
            {
                try { return Convert.ToInt32(v); } catch { }
            }
            return fallback;
        }

        internal static Dictionary<string, object> GetDict(Dictionary<string, object> d, string key)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v))
            {
                return v as Dictionary<string, object>;
            }
            return null;
        }
    }

    class UiState
    {
        public bool ServerOnline;
        public bool BridgeConnected;
        public int ConnectedDisplays;
        public bool Paused;
        public bool Locked;
        public string PhoneState = "idle";
        public string PhoneDisplay = "";
        public string SourceProcess = "";
        public string OperatorName = "";
        public int AnnonceCount;
        public bool AnnonceEnabled = true;
        public bool CamEnabled;
        public bool CamConnected;
        public bool CamRecording;
        public string CamError = "";
        public string DisplayUrl = "";
        public string LanIp = "";

        public UiState Clone()
        {
            return (UiState)MemberwiseClone();
        }
    }

    class AppPaths
    {
        public string AppDir;
        public string RootDir;
        public string DataDir;
        public string ServerExe;
        public string IconPath;
        public string CertPath;
        public string PrefsPath;
        public string WebViewDataDir;
        public bool InstalledMode;

        public static AppPaths Resolve()
        {
            AppPaths p = new AppPaths();
            p.AppDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
            string sameDirServer = Path.Combine(p.AppDir, "AneDisplayServer.exe");
            string subDirServer = Path.Combine(p.AppDir, "server", "AneDisplayServer.exe");

            if (File.Exists(sameDirServer) || File.Exists(subDirServer))
            {
                p.InstalledMode = true;
                p.RootDir = p.AppDir;
                p.ServerExe = File.Exists(sameDirServer) ? sameDirServer : subDirServer;
                string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
                p.DataDir = Path.Combine(appData, "AneDisplay");
                p.IconPath = Path.Combine(p.AppDir, "brand", "anesolutions.ico");
            }
            else
            {
                p.InstalledMode = false;
                DirectoryInfo parent = Directory.GetParent(p.AppDir);
                p.RootDir = (parent != null) ? parent.FullName : p.AppDir;
                p.ServerExe = "";
                p.DataDir = p.RootDir;
                p.IconPath = Path.Combine(p.RootDir, "brand", "anesolutions.ico");
            }

            if (!Directory.Exists(p.DataDir))
            {
                try { Directory.CreateDirectory(p.DataDir); } catch { }
            }
            p.CertPath = Path.Combine(p.DataDir, "certs", "anedisplay-cert.pem");
            p.PrefsPath = Path.Combine(p.DataDir, "bar_prefs.json");
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            p.WebViewDataDir = Path.Combine(localApp, "AneDisplay", "webview2");
            return p;
        }
    }

    static class L10n
    {
        public static string Get(string lang, string key)
        {
            if (lang == "ar")
            {
                switch (key)
                {
                    case "showBar": return "إظهار الشريط المصغر";
                    case "hideBar": return "إخفاء الشريط المصغر";
                    case "pause": return "إيقاف مؤقت";
                    case "resume": return "استئناف";
                    case "lock": return "قفل الشاشة";
                    case "unlock": return "فتح قفل الشاشة";
                    case "clear": return "مسح الرقم";
                    case "qr": return "QR والربط";
                    case "ads": return "الإعلانات";
                    case "camera": return "الكاميرا";
                    case "settings": return "الإعدادات";
                    case "autostart": return "التشغيل مع ويندوز";
                    case "openAds": return "فتح مجلد الإعلانات";
                    case "openRec": return "فتح مجلد المقاطع";
                    case "openAdmin": return "لوحة التحكم المتقدمة (/admin)";
                    case "checkUpdates": return "التحقق من التحديثات";
                    case "upToDate": return "أنت تستخدم أحدث إصدار ({0}).";
                    case "updateAvail": return "يتوفر إصدار جديد {0} (الحالي {1}).\nهل تريد فتح صفحة التحميل؟";
                    case "updateErr": return "تعذر التحقق من التحديثات حالياً.";
                    case "quit": return "إغلاق AneDisplay";
                    case "collapse": return "طي الشريط";
                    case "expand": return "توسيع الشريط";
                    case "waiting": return "في انتظار الهاتف";
                    case "offline": return "جارٍ تشغيل الخادم…";
                    case "rec": return "جارٍ التسجيل";
                }
            }
            else if (lang == "en")
            {
                switch (key)
                {
                    case "showBar": return "Show mini-toolbar";
                    case "hideBar": return "Hide mini-toolbar";
                    case "pause": return "Pause mirroring";
                    case "resume": return "Resume mirroring";
                    case "lock": return "Lock display";
                    case "unlock": return "Unlock display";
                    case "clear": return "Clear number";
                    case "qr": return "QR & Pairing";
                    case "ads": return "Ads";
                    case "camera": return "Camera";
                    case "settings": return "Settings";
                    case "autostart": return "Start with Windows";
                    case "openAds": return "Open Ads folder";
                    case "openRec": return "Open Clips folder";
                    case "openAdmin": return "Advanced dashboard (/admin)";
                    case "checkUpdates": return "Check for updates";
                    case "upToDate": return "You're up to date (v{0}).";
                    case "updateAvail": return "Version {0} is available (current: {1}).\nOpen the download page?";
                    case "updateErr": return "Could not check for updates right now.";
                    case "quit": return "Quit AneDisplay";
                    case "collapse": return "Collapse bar";
                    case "expand": return "Expand bar";
                    case "waiting": return "Waiting for phone";
                    case "offline": return "Starting server…";
                    case "rec": return "Recording motion";
                }
            }
            switch (key)
            {
                case "showBar": return "Afficher la barre";
                case "hideBar": return "Masquer la barre";
                case "pause": return "Mettre en pause";
                case "resume": return "Reprendre";
                case "lock": return "Verrouiller l'écran";
                case "unlock": return "Déverrouiller l'écran";
                case "clear": return "Effacer le numéro";
                case "qr": return "QR & Appairage";
                case "ads": return "Annonces";
                case "camera": return "Caméra";
                case "settings": return "Réglages";
                case "autostart": return "Démarrer avec Windows";
                case "openAds": return "Ouvrir dossier Annonces";
                case "openRec": return "Ouvrir dossier Clips";
                case "openAdmin": return "Tableau avancé (/admin)";
                case "checkUpdates": return "Vérifier les mises à jour";
                case "upToDate": return "Vous utilisez la dernière version ({0}).";
                case "updateAvail": return "Version {0} disponible (actuelle : {1}).\nOuvrir la page de téléchargement ?";
                case "updateErr": return "Impossible de vérifier les mises à jour.";
                case "quit": return "Quitter AneDisplay";
                case "collapse": return "Réduire la barre";
                case "expand": return "Développer la barre";
                case "waiting": return "En attente du téléphone";
                case "offline": return "Démarrage du serveur…";
                case "rec": return "Enregistrement en cours";
                default: return key;
            }
        }
    }

    class LocalServerClient
    {
        private readonly string _scheme;
        private readonly int _port;
        private readonly string _certPath;
        private readonly string _origin;
        private readonly object _certLock = new object();
        private string _pinnedThumbprint = "";
        private string _pinnedSpki = "";
        private DateTime _certMtimeUtc = DateTime.MinValue;
        private CancellationTokenSource _cts;
        private Task _wsTask;
        private readonly Action<UiState> _onState;

        public LocalServerClient(string scheme, int port, string certPath, Action<UiState> onState)
        {
            _scheme = scheme;
            _port = port;
            _certPath = certPath;
            _origin = scheme + "://127.0.0.1:" + port;
            _onState = onState;

            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            ServicePointManager.ServerCertificateValidationCallback = ValidateLoopbackCert;
            ReloadCertPin();
        }

        public string BaseUrl { get { return _origin; } }
        public int Port { get { return _port; } }
        public string Scheme { get { return _scheme; } }

        public string GetPinnedSpkiBase64()
        {
            ReloadCertPin();
            lock (_certLock) { return _pinnedSpki; }
        }

        private void ReloadCertPin()
        {
            lock (_certLock)
            {
                if (!File.Exists(_certPath))
                {
                    _pinnedThumbprint = "";
                    _pinnedSpki = "";
                    _certMtimeUtc = DateTime.MinValue;
                    return;
                }
                try
                {
                    DateTime mtime = File.GetLastWriteTimeUtc(_certPath);
                    if (mtime == _certMtimeUtc && !string.IsNullOrEmpty(_pinnedThumbprint)) return;
                    X509Certificate2 cert = CertHelper.LoadPemCert(_certPath);
                    if (cert != null)
                    {
                        _pinnedThumbprint = cert.GetCertHashString().ToUpperInvariant();
                        _pinnedSpki = CertHelper.ComputeSpkiSha256Base64(cert);
                        _certMtimeUtc = mtime;
                    }
                }
                catch { }
            }
        }

        private bool ValidateLoopbackCert(object sender, X509Certificate cert, X509Chain chain, SslPolicyErrors errors)
        {
            if (errors == SslPolicyErrors.None) return true;
            if (cert == null) return false;

            HttpWebRequest req = sender as HttpWebRequest;
            if (req != null)
            {
                if (!req.RequestUri.IsLoopback || req.RequestUri.Port != _port) return false;
            }

            ReloadCertPin();
            string expected;
            lock (_certLock) { expected = _pinnedThumbprint; }
            if (string.IsNullOrEmpty(expected)) return false;

            try
            {
                string actual = cert.GetCertHashString().ToUpperInvariant();
                return string.Equals(actual, expected, StringComparison.OrdinalIgnoreCase);
            }
            catch
            {
                return false;
            }
        }

        public bool CheckHealth()
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(_origin + "/api/health");
                req.Method = "GET";
                req.Timeout = 1200;
                req.ReadWriteTimeout = 1200;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string body = sr.ReadToEnd();
                    return resp.StatusCode == HttpStatusCode.OK && body.Contains("AneDisplay");
                }
            }
            catch
            {
                return false;
            }
        }

        public void PostActionAsync(string path, string jsonBody)
        {
            ThreadPool.QueueUserWorkItem(delegate
            {
                PostAction(path, jsonBody, 2500);
            });
        }

        public bool PostAction(string path, string jsonBody, int timeoutMs)
        {
            try
            {
                byte[] bytes = Encoding.UTF8.GetBytes(string.IsNullOrEmpty(jsonBody) ? "{}" : jsonBody);
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(_origin + path);
                req.Method = "POST";
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                req.ContentType = "application/json";
                req.Headers["Origin"] = _origin;
                req.Headers["X-AneDisplay-Admin"] = "1";
                req.ContentLength = bytes.Length;
                using (Stream s = req.GetRequestStream())
                {
                    s.Write(bytes, 0, bytes.Length);
                }
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    return (int)resp.StatusCode >= 200 && (int)resp.StatusCode < 300;
                }
            }
            catch
            {
                return false;
            }
        }

        public void Start()
        {
            if (_cts != null) return;
            _cts = new CancellationTokenSource();
            CancellationToken token = _cts.Token;
            _wsTask = Task.Run(delegate { return WsLoopAsync(token); });
        }

        public void Stop()
        {
            if (_cts != null)
            {
                try { _cts.Cancel(); } catch { }
                _cts = null;
            }
            _wsTask = null;
        }

        private async Task WsLoopAsync(CancellationToken token)
        {
            int delayMs = 600;
            string wsScheme = (_scheme == "https") ? "wss" : "ws";
            Uri wsUri = new Uri(wsScheme + "://127.0.0.1:" + _port + "/ws/admin");
            JavaScriptSerializer ser = new JavaScriptSerializer();

            while (!token.IsCancellationRequested)
            {
                ClientWebSocket ws = null;
                try
                {
                    ws = new ClientWebSocket();
                    ws.Options.SetRequestHeader("Origin", _origin);
                    ws.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);
                    await ws.ConnectAsync(wsUri, token).ConfigureAwait(false);
                    delayMs = 600;

                    byte[] buf = new byte[65536];
                    MemoryStream ms = new MemoryStream();
                    while (ws.State == WebSocketState.Open && !token.IsCancellationRequested)
                    {
                        ms.SetLength(0);
                        WebSocketReceiveResult res;
                        do
                        {
                            res = await ws.ReceiveAsync(new ArraySegment<byte>(buf), token).ConfigureAwait(false);
                            if (res.MessageType == WebSocketMessageType.Close) break;
                            ms.Write(buf, 0, res.Count);
                        } while (!res.EndOfMessage);

                        if (res.MessageType == WebSocketMessageType.Close) break;
                        if (res.MessageType == WebSocketMessageType.Text && ms.Length > 0)
                        {
                            string text = Encoding.UTF8.GetString(ms.ToArray());
                            UiState st = ParseAdminState(ser, text);
                            if (st != null && _onState != null) _onState(st);
                        }
                    }
                }
                catch { }
                finally
                {
                    if (ws != null) { try { ws.Dispose(); } catch { } }
                }

                if (token.IsCancellationRequested) break;
                UiState offline = new UiState();
                offline.ServerOnline = false;
                if (_onState != null) _onState(offline);

                try { await Task.Delay(delayMs, token).ConfigureAwait(false); }
                catch { break; }
                delayMs = Math.Min(delayMs * 2, 4000);
            }
        }

        private static UiState ParseAdminState(JavaScriptSerializer ser, string json)
        {
            try
            {
                Dictionary<string, object> root = ser.Deserialize<Dictionary<string, object>>(json);
                if (root == null || BarPrefs.GetString(root, "type", "") != "admin_state") return null;

                UiState st = new UiState();
                st.ServerOnline = true;
                st.BridgeConnected = BarPrefs.GetBool(root, "bridgeConnected", false);
                st.ConnectedDisplays = BarPrefs.GetInt(root, "connectedDisplays", 0);
                st.DisplayUrl = BarPrefs.GetString(root, "displayUrl", "");
                st.LanIp = BarPrefs.GetString(root, "lanIp", "");

                Dictionary<string, object> cfg = BarPrefs.GetDict(root, "config");
                if (cfg != null)
                {
                    st.Paused = BarPrefs.GetBool(cfg, "paused", false);
                    st.Locked = BarPrefs.GetBool(cfg, "display_locked", false);
                    st.AnnonceEnabled = BarPrefs.GetBool(cfg, "annonce_enabled", true);
                    st.CamEnabled = BarPrefs.GetBool(cfg, "camera_enabled", false);
                    object imgsObj;
                    if (cfg.TryGetValue("annonce_images", out imgsObj))
                    {
                        System.Collections.ArrayList arr = imgsObj as System.Collections.ArrayList;
                        if (arr != null) st.AnnonceCount = arr.Count;
                    }
                }

                Dictionary<string, object> snap = BarPrefs.GetDict(root, "snapshot");
                if (snap != null)
                {
                    st.PhoneState = BarPrefs.GetString(snap, "state", "idle");
                    st.PhoneDisplay = BarPrefs.GetString(snap, "phoneDisplay", "");
                    st.SourceProcess = BarPrefs.GetString(snap, "sourceProcess", "");
                    Dictionary<string, object> op = BarPrefs.GetDict(snap, "operator");
                    if (op != null) st.OperatorName = BarPrefs.GetString(op, "name", "");
                }

                Dictionary<string, object> cam = BarPrefs.GetDict(root, "camera");
                if (cam != null)
                {
                    st.CamConnected = BarPrefs.GetBool(cam, "connected", false);
                    st.CamRecording = BarPrefs.GetBool(cam, "recording", false);
                    st.CamError = BarPrefs.GetString(cam, "error", "");
                }
                return st;
            }
            catch
            {
                return null;
            }
        }
    }

    class ServerSupervisor
    {
        private readonly AppPaths _paths;
        private readonly string _scheme;
        private readonly int _port;
        private Process _proc;
        private bool _ownsServer;

        public ServerSupervisor(AppPaths paths, string scheme, int port)
        {
            _paths = paths;
            _scheme = scheme;
            _port = port;
        }

        public bool OwnsServer { get { return _ownsServer; } }

        public void EnsureStarted(LocalServerClient client)
        {
            if (client.CheckHealth())
            {
                _ownsServer = false;
                return;
            }

            ProcessStartInfo psi = new ProcessStartInfo();
            string modeFlag = (_scheme == "https") ? "--https" : "--http";
            string commonArgs = modeFlag + " --no-open --watch-stdin --port " + _port;

            if (_paths.InstalledMode && !string.IsNullOrEmpty(_paths.ServerExe) && File.Exists(_paths.ServerExe))
            {
                psi.FileName = _paths.ServerExe;
                psi.Arguments = commonArgs;
                psi.WorkingDirectory = Path.GetDirectoryName(_paths.ServerExe);
            }
            else
            {
                psi.FileName = FindPythonExe();
                psi.Arguments = "-m server.main " + commonArgs;
                psi.WorkingDirectory = _paths.RootDir;
            }

            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            psi.RedirectStandardInput = true;
            psi.RedirectStandardOutput = false;
            psi.RedirectStandardError = false;

            try
            {
                _proc = Process.Start(psi);
                _ownsServer = (_proc != null);
            }
            catch (Exception ex)
            {
                _ownsServer = false;
                MessageBox.Show(
                    "Unable to start AneDisplay server:\n" + ex.Message,
                    "AneDisplay",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
            }
        }

        public void Shutdown(LocalServerClient client)
        {
            if (!_ownsServer || _proc == null) return;
            try
            {
                if (_proc.HasExited) return;
                client.PostAction("/api/admin/shutdown", "{}", 1000);
                try
                {
                    _proc.StandardInput.WriteLine("shutdown");
                    _proc.StandardInput.Flush();
                    _proc.StandardInput.Close();
                }
                catch { }
                if (!_proc.WaitForExit(2500))
                {
                    try { _proc.Kill(); } catch { }
                }
            }
            catch { }
            finally
            {
                try { _proc.Dispose(); } catch { }
                _proc = null;
                _ownsServer = false;
            }
        }

        private static string FindPythonExe()
        {
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            string[] dirs = pathEnv.Split(';');
            for (int i = 0; i < dirs.Length; i++)
            {
                string d = dirs[i].Trim();
                if (string.IsNullOrEmpty(d)) continue;
                string pyw = Path.Combine(d, "pythonw.exe");
                if (File.Exists(pyw)) return pyw;
                string py = Path.Combine(d, "python.exe");
                if (File.Exists(py)) return py;
            }
            return "python.exe";
        }
    }

    class PopoutForm : Form
    {
        private readonly AppPaths _paths;
        private readonly LocalServerClient _client;
        private readonly BarPrefs _prefs;
        private readonly IntPtr _barHandle;
        private readonly Action<Dictionary<string, object>> _onHostMessage;
        private readonly Action _onClosedCallback;
        private WebView2 _webView;
        private uint _browserPid = 0;
        private string _activeView = "qr";
        private bool _pinned = false;
        private bool _allowRealClose = false;
        private bool _webViewStarted = false;
        private bool _webViewReady = false;

        public string ActiveView { get { return _activeView; } }
        public bool IsPinned { get { return _pinned; } set { _pinned = value; TopMost = true; } }

        public PopoutForm(
            AppPaths paths,
            LocalServerClient client,
            BarPrefs prefs,
            IntPtr barHandle,
            string initialView,
            bool pinned,
            Action<Dictionary<string, object>> onHostMessage,
            Action onHiddenCallback
        )
        {
            _paths = paths;
            _client = client;
            _prefs = prefs;
            _barHandle = barHandle;
            _activeView = initialView;
            _pinned = (initialView == "camera") && pinned;
            _onHostMessage = onHostMessage;
            _onClosedCallback = onHiddenCallback;

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            TopMost = true;
            DoubleBuffered = true;
            BackColor = (prefs.Theme == "light") ? Color.FromArgb(243, 246, 250) : Color.FromArgb(11, 22, 40);
            Text = "AneDisplay";

            if (File.Exists(_paths.IconPath))
            {
                try { Icon = new Icon(_paths.IconPath); } catch { }
            }

            _webView = new WebView2();
            _webView.Dock = DockStyle.Fill;
            _webView.DefaultBackgroundColor = BackColor;
            Controls.Add(_webView);

            Deactivate += delegate
            {
                if (_pinned || _allowRealClose || !Visible) return;
                BeginInvoke((MethodInvoker)delegate
                {
                    if (_pinned || _allowRealClose || !Visible || IsDisposed) return;
                    IntPtr fg = NativeMethods.GetForegroundWindow();
                    if (fg == IntPtr.Zero || fg == Handle || fg == _barHandle) return;
                    IntPtr rootOwner = NativeMethods.GetAncestor(fg, NativeMethods.GA_ROOTOWNER);
                    if (rootOwner == Handle) return;
                    uint fgPid;
                    NativeMethods.GetWindowThreadProcessId(fg, out fgPid);
                    uint selfPid = (uint)Process.GetCurrentProcess().Id;
                    if (fgPid == selfPid || (_browserPid != 0 && fgPid == _browserPid)) return;
                    HidePopout();
                });
            };
        }

        public static Size GetViewSize(string view, float scale)
        {
            int w = 375;
            int h = 595;
            switch (view)
            {
                case "ads": w = 430; h = 520; break;
                case "camera": w = 460; h = 590; break;
                case "settings": w = 410; h = 615; break;
            }
            return new Size((int)Math.Round(w * scale), (int)Math.Round(h * scale));
        }

        public void HidePopout()
        {
            if (_allowRealClose || IsDisposed) return;
            _pinned = false;
            if (Visible)
            {
                Hide();
            }
            if (_webViewReady)
            {
                SendHostJson("{\"type\":\"panel_hidden\"}");
            }
            if (_onClosedCallback != null) _onClosedCallback();
        }

        public void ForceClose()
        {
            _allowRealClose = true;
            if (!IsDisposed) Close();
        }

        public async void InitWebViewAsync()
        {
            if (_webViewStarted || _allowRealClose || IsDisposed) return;
            _webViewStarted = true;
            try
            {
                if (!Directory.Exists(_paths.WebViewDataDir))
                {
                    Directory.CreateDirectory(_paths.WebViewDataDir);
                }

                string spki = _client.GetPinnedSpkiBase64();
                string args = "";
                if (_client.Scheme == "https")
                {
                    if (!string.IsNullOrEmpty(spki))
                    {
                        args = "--ignore-certificate-errors-spki-list=" + spki;
                    }
                    else
                    {
                        args = "--allow-insecure-localhost";
                    }
                }

                CoreWebView2EnvironmentOptions opts = new CoreWebView2EnvironmentOptions(args, null, null, false);
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, _paths.WebViewDataDir, opts);
                if (_allowRealClose || IsDisposed || _webView == null || _webView.IsDisposed) return;

                await _webView.EnsureCoreWebView2Async(env);
                if (_allowRealClose || IsDisposed || _webView == null || _webView.IsDisposed) return;

                CoreWebView2 core = _webView.CoreWebView2;
                try { _browserPid = core.BrowserProcessId; } catch { _browserPid = 0; }
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;

                core.WebMessageReceived += HandleWebMessage;
                core.NavigationStarting += HandleNavigationStarting;
                core.NewWindowRequested += HandleNewWindowRequested;
                core.WindowCloseRequested += delegate { HidePopout(); };
                core.NavigationCompleted += delegate
                {
                    _webViewReady = true;
                    SendHostJson("{\"type\":\"set_view\",\"view\":\"" + EscapeJs(_activeView) + "\"}");
                    SendHostState();
                    if (!Visible)
                    {
                        SendHostJson("{\"type\":\"panel_hidden\"}");
                    }
                };

                string url = _client.BaseUrl
                    + "/panel?view=" + Uri.EscapeDataString(_activeView)
                    + "&theme=" + Uri.EscapeDataString(_prefs.Theme)
                    + "&lang=" + Uri.EscapeDataString(_prefs.Lang)
                    + "&pinned=" + (_pinned ? "1" : "0")
                    + "&autostart=" + (AutostartHelper.IsEnabled() ? "1" : "0");
                core.Navigate(url);
            }
            catch
            {
                _webViewStarted = false;
                if (Visible)
                {
                    OpenEdgeFallback();
                    HidePopout();
                }
            }
        }

        private void OpenEdgeFallback()
        {
            string url = _client.BaseUrl + "/panel?view=" + Uri.EscapeDataString(_activeView);
            string[] candidates = new string[]
            {
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
            };
            string edge = null;
            for (int i = 0; i < candidates.Length; i++)
            {
                if (File.Exists(candidates[i])) { edge = candidates[i]; break; }
            }
            try
            {
                if (edge != null)
                {
                    Process.Start(edge, "--app=" + url + " --window-size=440,560");
                }
                else
                {
                    Process.Start(url);
                }
            }
            catch { }
        }

        public void SwitchView(string view, Rectangle anchorRect, float scale, bool notifyWebView)
        {
            _activeView = view;
            if (view != "camera") _pinned = false;
            Size sz = GetViewSize(view, scale);
            Size = sz;
            Location = ComputeAnchoredLocation(anchorRect, sz);
            BackColor = (_prefs.Theme == "light") ? Color.FromArgb(243, 246, 250) : Color.FromArgb(11, 22, 40);
            if (_webView != null && !_webView.IsDisposed) _webView.DefaultBackgroundColor = BackColor;
            if (notifyWebView && _webViewReady)
            {
                SendHostJson("{\"type\":\"set_view\",\"view\":\"" + EscapeJs(view) + "\"}");
                SendHostState();
            }
        }

        public void SendHostState()
        {
            string json = "{\"type\":\"host_state\",\"pinned\":" + (_pinned ? "true" : "false")
                + ",\"autostart\":" + (AutostartHelper.IsEnabled() ? "true" : "false")
                + ",\"theme\":\"" + EscapeJs(_prefs.Theme) + "\""
                + ",\"lang\":\"" + EscapeJs(_prefs.Lang) + "\"}";
            SendHostJson(json);
        }

        private void SendHostJson(string json)
        {
            try
            {
                if (_webView != null && !_webView.IsDisposed && _webView.CoreWebView2 != null)
                {
                    _webView.CoreWebView2.PostWebMessageAsJson(json);
                }
            }
            catch { }
        }

        private static string EscapeJs(string s)
        {
            return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"");
        }

        private void HandleNavigationStarting(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            try
            {
                Uri uri = new Uri(e.Uri);
                bool sameHost = uri.IsLoopback && uri.Port == _client.Port;
                if (!sameHost)
                {
                    e.Cancel = true;
                }
            }
            catch
            {
                e.Cancel = true;
            }
        }

        private void HandleNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            try
            {
                Uri uri = new Uri(e.Uri);
                if (uri.IsLoopback && uri.Port == _client.Port)
                {
                    Process.Start(uri.AbsoluteUri);
                }
            }
            catch { }
        }

        private void HandleWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                JavaScriptSerializer ser = new JavaScriptSerializer();
                Dictionary<string, object> d = ser.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
                if (d != null && _onHostMessage != null) _onHostMessage(d);
            }
            catch { }
        }

        public static Point ComputeAnchoredLocation(Rectangle barRect, Size popSize)
        {
            Screen scr = Screen.FromRectangle(barRect);
            Rectangle wa = scr.WorkingArea;
            int x = barRect.Left + (barRect.Width - popSize.Width) / 2;
            int y = barRect.Bottom + 8;
            if (y + popSize.Height > wa.Bottom)
            {
                y = barRect.Top - popSize.Height - 8;
            }
            if (x < wa.Left + 6) x = wa.Left + 6;
            if (x + popSize.Width > wa.Right - 6) x = wa.Right - popSize.Width - 6;
            if (y < wa.Top + 6) y = wa.Top + 6;
            if (y + popSize.Height > wa.Bottom - 6) y = Math.Max(wa.Top + 6, wa.Bottom - popSize.Height - 6);
            return new Point(x, y);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!_allowRealClose && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                HidePopout();
                return;
            }
            _allowRealClose = true;
            base.OnFormClosing(e);
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            try
            {
                if (_webView != null)
                {
                    Controls.Remove(_webView);
                    _webView.Dispose();
                    _webView = null;
                }
            }
            catch { }
            base.OnFormClosed(e);
        }
    }

    class BarSlot
    {
        public string Id;
        public Rectangle Rect;
        public string Tooltip;

        public BarSlot(string id, Rectangle rect, string tooltip)
        {
            Id = id;
            Rect = rect;
            Tooltip = tooltip;
        }
    }

    class MiniToolbarForm : Form
    {
        private readonly BarPrefs _prefs;
        private readonly Action<string> _onSlotClick;
        private readonly Action _onPositionChanged;
        private readonly ToolTip _tooltip;
        private readonly System.Windows.Forms.Timer _pulseTimer;
        private UiState _state = new UiState();
        private List<BarSlot> _slots = new List<BarSlot>();
        private string _hoverId = "";
        private string _activePopoutView = "";
        private bool _pulseOn = true;
        private bool _dragging = false;
        private bool _dragMoved = false;
        private Point _dragStartScreen;
        private Point _dragStartForm;
        private float _scale = 1.0f;

        public MiniToolbarForm(
            BarPrefs prefs,
            ContextMenuStrip contextMenu,
            Action<string> onSlotClick,
            Action onPositionChanged
        )
        {
            _prefs = prefs;
            _onSlotClick = onSlotClick;
            _onPositionChanged = onPositionChanged;

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            TopMost = true;
            StartPosition = FormStartPosition.Manual;
            DoubleBuffered = true;
            SetStyle(
                ControlStyles.AllPaintingInWmPaint
                | ControlStyles.UserPaint
                | ControlStyles.OptimizedDoubleBuffer
                | ControlStyles.ResizeRedraw,
                true
            );
            ContextMenuStrip = contextMenu;
            Text = "AneDisplay";

            _tooltip = new ToolTip();
            _tooltip.InitialDelay = 450;
            _tooltip.AutoPopDelay = 4000;

            _pulseTimer = new System.Windows.Forms.Timer();
            _pulseTimer.Interval = 520;
            _pulseTimer.Tick += delegate
            {
                if (_state.CamRecording)
                {
                    _pulseOn = !_pulseOn;
                    Invalidate();
                }
            };
            _pulseTimer.Start();

            using (Graphics g = Graphics.FromHwnd(IntPtr.Zero))
            {
                _scale = Math.Max(1.0f, g.DpiX / 96.0f);
            }

            RebuildLayout();
            RestorePosition();
        }

        public float UiScale { get { return _scale; } }

        private int S(float px)
        {
            return (int)Math.Round(px * _scale);
        }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                // WS_EX_TOOLWINDOW keeps it out of Alt+Tab clutter
                cp.ExStyle |= 0x00000080;
                return cp;
            }
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == (int)NativeMethods.WM_SHOW_BAR)
            {
                _prefs.Visible = true;
                _prefs.Collapsed = false;
                RebuildLayout();
                Show();
                BringToFront();
                Invalidate();
                return;
            }
            base.WndProc(ref m);
        }

        public void SetState(UiState state)
        {
            _state = state ?? new UiState();
            if (!_state.CamRecording) _pulseOn = true;
            RebuildLayout();
            Invalidate();
        }

        public void SetActivePopoutView(string view)
        {
            _activePopoutView = view ?? "";
            Invalidate();
        }

        public void RefreshPrefs()
        {
            RebuildLayout();
            ClampToScreen();
            Invalidate();
        }

        private void RestorePosition()
        {
            Rectangle wa = Screen.PrimaryScreen.WorkingArea;
            if (_prefs.X == int.MinValue || _prefs.Y == int.MinValue)
            {
                Location = new Point(wa.Right - Width - S(16), wa.Bottom - Height - S(16));
            }
            else
            {
                Location = new Point(_prefs.X, _prefs.Y);
            }
            ClampToScreen();
        }

        private void ClampToScreen()
        {
            Screen scr = Screen.FromPoint(new Point(Location.X + Width / 2, Location.Y + Height / 2));
            Rectangle wa = scr.WorkingArea;
            int x = Location.X;
            int y = Location.Y;
            if (x < wa.Left + 4) x = wa.Left + 4;
            if (y < wa.Top + 4) y = wa.Top + 4;
            if (x + Width > wa.Right - 4) x = wa.Right - Width - 4;
            if (y + Height > wa.Bottom - 4) y = wa.Bottom - Height - 4;
            Location = new Point(x, y);
        }

        private void RebuildLayout()
        {
            List<BarSlot> next = new List<BarSlot>();
            string lang = _prefs.Lang;
            int h = S(40);

            if (_prefs.Collapsed)
            {
                int w = S(58);
                Size = new Size(w, h);
                next.Add(new BarSlot("expand", new Rectangle(0, 0, w, h), L10n.Get(lang, "expand")));
            }
            else
            {
                int x = S(8);
                int by = S(6);
                int bh = S(28);
                int bw = S(28);
                int gap = S(3);

                // Brand mark / drag grip
                next.Add(new BarSlot("brand", new Rectangle(x, by, S(26), bh), "AneDisplay"));
                x += S(26) + S(5);

                // Live phone pill readout (click to clear when active)
                int readW = S(116);
                string readTip = _state.ServerOnline
                    ? (!string.IsNullOrEmpty(_state.PhoneDisplay) ? L10n.Get(lang, "clear") : L10n.Get(lang, "waiting"))
                    : L10n.Get(lang, "offline");
                next.Add(new BarSlot("readout", new Rectangle(x, by, readW, bh), readTip));
                x += readW + S(6);

                // Controls
                string[] ids = new string[] { "pause", "lock", "qr", "ads", "camera", "settings", "collapse" };
                string[] tips = new string[]
                {
                    L10n.Get(lang, _state.Paused ? "resume" : "pause"),
                    L10n.Get(lang, _state.Locked ? "unlock" : "lock"),
                    L10n.Get(lang, "qr"),
                    L10n.Get(lang, "ads"),
                    _state.CamRecording ? L10n.Get(lang, "rec") : L10n.Get(lang, "camera"),
                    L10n.Get(lang, "settings"),
                    L10n.Get(lang, "collapse")
                };

                for (int i = 0; i < ids.Length; i++)
                {
                    int w = (ids[i] == "collapse") ? S(24) : bw;
                    next.Add(new BarSlot(ids[i], new Rectangle(x, by, w, bh), tips[i]));
                    x += w + gap;
                }
                Size = new Size(x + S(5), h);
            }

            _slots = next;
            ApplyRoundedRegion(S(14));
        }

        private void ApplyRoundedRegion(int radius)
        {
            if (Width <= 0 || Height <= 0) return;
            using (GraphicsPath path = CreateRoundedPath(new Rectangle(0, 0, Width, Height), radius))
            {
                Region old = Region;
                Region = new Region(path);
                if (old != null) old.Dispose();
            }
        }

        private static GraphicsPath CreateRoundedPath(Rectangle bounds, int radius)
        {
            GraphicsPath path = new GraphicsPath();
            int d = Math.Min(radius * 2, Math.Min(bounds.Width, bounds.Height));
            if (d <= 0)
            {
                path.AddRectangle(bounds);
                return path;
            }
            path.AddArc(bounds.Left, bounds.Top, d, d, 180, 90);
            path.AddArc(bounds.Right - d, bounds.Top, d, d, 270, 90);
            path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
            path.AddArc(bounds.Left, bounds.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            if (e.Button != MouseButtons.Left) return;
            _dragging = true;
            _dragMoved = false;
            _dragStartScreen = Cursor.Position;
            _dragStartForm = Location;
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            if (_dragging)
            {
                Point cur = Cursor.Position;
                int dx = cur.X - _dragStartScreen.X;
                int dy = cur.Y - _dragStartScreen.Y;
                if (Math.Abs(dx) > 3 || Math.Abs(dy) > 3) _dragMoved = true;
                if (_dragMoved)
                {
                    Location = new Point(_dragStartForm.X + dx, _dragStartForm.Y + dy);
                }
                return;
            }

            BarSlot hit = HitTest(e.Location);
            string id = (hit != null) ? hit.Id : "";
            if (id != _hoverId)
            {
                _hoverId = id;
                Cursor = (id == "brand" || string.IsNullOrEmpty(id)) ? Cursors.SizeAll : Cursors.Hand;
                _tooltip.SetToolTip(this, (hit != null) ? hit.Tooltip : "");
                Invalidate();
            }
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            base.OnMouseUp(e);
            if (e.Button != MouseButtons.Left) return;
            bool wasMoved = _dragMoved;
            _dragging = false;
            _dragMoved = false;
            if (wasMoved)
            {
                ClampToScreen();
                _prefs.X = Location.X;
                _prefs.Y = Location.Y;
                if (_onPositionChanged != null) _onPositionChanged();
                return;
            }
            BarSlot hit = HitTest(e.Location);
            if (hit != null && _onSlotClick != null)
            {
                _onSlotClick(hit.Id);
            }
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            base.OnMouseLeave(e);
            if (!string.IsNullOrEmpty(_hoverId))
            {
                _hoverId = "";
                Invalidate();
            }
        }

        private BarSlot HitTest(Point pt)
        {
            for (int i = 0; i < _slots.Count; i++)
            {
                if (_slots[i].Rect.Contains(pt)) return _slots[i];
            }
            return null;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;

            bool dark = (_prefs.Theme != "light");
            Color bg = dark ? Color.FromArgb(14, 26, 46) : Color.FromArgb(255, 255, 255);
            Color border = dark ? Color.FromArgb(37, 58, 92) : Color.FromArgb(202, 214, 232);
            Color surface2 = dark ? Color.FromArgb(22, 38, 66) : Color.FromArgb(238, 243, 249);
            Color hoverBg = dark ? Color.FromArgb(30, 50, 84) : Color.FromArgb(226, 234, 245);
            Color fg = dark ? Color.FromArgb(242, 246, 252) : Color.FromArgb(16, 36, 62);
            Color muted = dark ? Color.FromArgb(142, 164, 197) : Color.FromArgb(93, 112, 143);
            Color amber = Color.FromArgb(255, 196, 61);
            Color amberBg = dark ? Color.FromArgb(62, 50, 20) : Color.FromArgb(255, 240, 196);
            Color amberFg = dark ? Color.FromArgb(255, 212, 102) : Color.FromArgb(128, 88, 0);
            Color green = dark ? Color.FromArgb(49, 207, 145) : Color.FromArgb(20, 138, 98);
            Color red = Color.FromArgb(255, 90, 103);
            Color blueBg = dark ? Color.FromArgb(34, 52, 108) : Color.FromArgb(224, 231, 255);
            Color blueFg = dark ? Color.FromArgb(162, 182, 255) : Color.FromArgb(34, 62, 209);

            g.Clear(bg);
            using (GraphicsPath borderPath = CreateRoundedPath(new Rectangle(0, 0, Width - 1, Height - 1), S(14)))
            using (Pen borderPen = new Pen(border, Math.Max(1f, _scale)))
            {
                g.DrawPath(borderPen, borderPath);
            }

            if (_prefs.Collapsed)
            {
                DrawBrandMark(g, new RectangleF(S(10), S(9), S(22), S(22)));
                Color statusCol = !_state.ServerOnline ? muted : (_state.CamRecording && _pulseOn ? red : (_state.ConnectedDisplays > 0 ? green : amber));
                using (SolidBrush sb = new SolidBrush(statusCol))
                {
                    g.FillEllipse(sb, S(39), S(16), S(8), S(8));
                }
                return;
            }

            for (int i = 0; i < _slots.Count; i++)
            {
                BarSlot slot = _slots[i];
                Rectangle r = slot.Rect;
                bool hovered = (_hoverId == slot.Id);

                if (slot.Id == "brand")
                {
                    DrawBrandMark(g, new RectangleF(r.X + S(2), r.Y + S(3), S(22), S(22)));
                    Color dotCol = !_state.ServerOnline ? red : (_state.ConnectedDisplays > 0 ? green : amber);
                    using (SolidBrush db = new SolidBrush(dotCol))
                    using (Pen dp = new Pen(bg, Math.Max(1.2f, _scale)))
                    {
                        g.FillEllipse(db, r.Right - S(6), r.Bottom - S(7), S(7), S(7));
                        g.DrawEllipse(dp, r.Right - S(6), r.Bottom - S(7), S(7), S(7));
                    }
                    continue;
                }

                if (slot.Id == "readout")
                {
                    bool active = _state.ServerOnline && _state.PhoneState == "active" && !string.IsNullOrEmpty(_state.PhoneDisplay);
                    Color pillBg = hovered ? hoverBg : surface2;
                    using (GraphicsPath p = CreateRoundedPath(r, S(8)))
                    using (SolidBrush sb = new SolidBrush(pillBg))
                    {
                        g.FillPath(sb, p);
                    }
                    if (active && !_state.Paused)
                    {
                        using (GraphicsPath p = CreateRoundedPath(r, S(8)))
                        using (Pen ap = new Pen(Color.FromArgb(110, green.R, green.G, green.B), Math.Max(1f, _scale)))
                        {
                            g.DrawPath(ap, p);
                        }
                    }

                    string text = !_state.ServerOnline ? "…" : (!string.IsNullOrEmpty(_state.PhoneDisplay) ? _state.PhoneDisplay : "—");
                    Color txtColor = active && !_state.Paused ? fg : muted;
                    using (Font f = new Font("Segoe UI", 9.0f, active ? FontStyle.Bold : FontStyle.Regular))
                    {
                        TextFormatFlags flags = TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis;
                        TextRenderer.DrawText(g, text, f, r, txtColor, flags);
                    }
                    continue;
                }

                // Icon button states
                bool isActiveToggle =
                    (slot.Id == "pause" && _state.Paused)
                    || (slot.Id == "lock" && _state.Locked);
                bool isPopActive = (_activePopoutView == slot.Id);

                Color btnBg = Color.Transparent;
                Color iconColor = hovered ? fg : muted;
                if (isActiveToggle)
                {
                    btnBg = amberBg;
                    iconColor = amberFg;
                }
                else if (isPopActive)
                {
                    btnBg = blueBg;
                    iconColor = blueFg;
                }
                else if (hovered)
                {
                    btnBg = hoverBg;
                }

                if (btnBg != Color.Transparent)
                {
                    using (GraphicsPath bp = CreateRoundedPath(r, S(8)))
                    using (SolidBrush bs = new SolidBrush(btnBg))
                    {
                        g.FillPath(bs, bp);
                    }
                }

                DrawIcon(g, slot.Id, r, iconColor);

                // Subtle indicator dots on QR, Ads, Camera
                if (slot.Id == "qr" && _state.ServerOnline && _state.ConnectedDisplays == 0)
                {
                    DrawStatusDot(g, r.Right - S(6), r.Top + S(2), amber, bg);
                }
                else if (slot.Id == "ads" && _state.AnnonceEnabled && _state.AnnonceCount > 0)
                {
                    DrawStatusDot(g, r.Right - S(6), r.Top + S(2), Color.FromArgb(88, 117, 255), bg);
                }
                else if (slot.Id == "camera")
                {
                    if (_state.CamRecording && _pulseOn)
                    {
                        DrawStatusDot(g, r.Right - S(6), r.Top + S(2), red, bg);
                    }
                    else if (_state.CamEnabled && _state.CamConnected)
                    {
                        DrawStatusDot(g, r.Right - S(6), r.Top + S(2), green, bg);
                    }
                }
            }
        }

        private void DrawStatusDot(Graphics g, float x, float y, Color fill, Color ring)
        {
            float d = S(7);
            using (SolidBrush b = new SolidBrush(fill))
            using (Pen p = new Pen(ring, Math.Max(1.2f, _scale)))
            {
                g.FillEllipse(b, x, y, d, d);
                g.DrawEllipse(p, x, y, d, d);
            }
        }

        private void DrawBrandMark(Graphics g, RectangleF r)
        {
            using (GraphicsPath tile = CreateRoundedPath(Rectangle.Round(r), (int)(r.Width * 0.24f)))
            using (SolidBrush tb = new SolidBrush(Color.FromArgb(16, 36, 62)))
            {
                g.FillPath(tb, tile);
            }
            float sx = r.Width / 100f;
            float sy = r.Height / 100f;
            PointF[] left = new PointF[]
            {
                new PointF(r.X + 19f * sx, r.Y + 79f * sy),
                new PointF(r.X + 43f * sx, r.Y + 21f * sy),
                new PointF(r.X + 56.5f * sx, r.Y + 21f * sy),
                new PointF(r.X + 32.5f * sx, r.Y + 79f * sy)
            };
            PointF[] right = new PointF[]
            {
                new PointF(r.X + 59.35f * sx, r.Y + 26.68f * sy),
                new PointF(r.X + 81f * sx, r.Y + 79f * sy),
                new PointF(r.X + 67.5f * sx, r.Y + 79f * sy),
                new PointF(r.X + 60.26f * sx, r.Y + 61.5f * sy),
                new PointF(r.X + 44.94f * sx, r.Y + 61.5f * sy),
                new PointF(r.X + 49.49f * sx, r.Y + 50.5f * sy),
                new PointF(r.X + 55.71f * sx, r.Y + 50.5f * sy),
                new PointF(r.X + 52.6f * sx, r.Y + 42.99f * sy)
            };
            using (SolidBrush wb = new SolidBrush(Color.White))
            using (SolidBrush ab = new SolidBrush(Color.FromArgb(255, 196, 61)))
            {
                g.FillPolygon(wb, left);
                g.FillPolygon(ab, right);
            }
        }

        private void DrawIcon(Graphics g, string id, Rectangle r, Color col)
        {
            float cx = r.X + r.Width / 2f;
            float cy = r.Y + r.Height / 2f;
            float u = S(1);
            using (Pen pen = new Pen(col, Math.Max(1.5f, 1.6f * _scale)))
            using (SolidBrush brush = new SolidBrush(col))
            {
                pen.StartCap = LineCap.Round;
                pen.EndCap = LineCap.Round;
                pen.LineJoin = LineJoin.Round;

                if (id == "pause")
                {
                    if (_state.Paused)
                    {
                        PointF[] tri = new PointF[]
                        {
                            new PointF(cx - 3.2f * u, cy - 5.2f * u),
                            new PointF(cx + 5.2f * u, cy),
                            new PointF(cx - 3.2f * u, cy + 5.2f * u)
                        };
                        g.FillPolygon(brush, tri);
                    }
                    else
                    {
                        g.DrawLine(pen, cx - 2.8f * u, cy - 4.8f * u, cx - 2.8f * u, cy + 4.8f * u);
                        g.DrawLine(pen, cx + 2.8f * u, cy - 4.8f * u, cx + 2.8f * u, cy + 4.8f * u);
                    }
                }
                else if (id == "lock")
                {
                    RectangleF body = new RectangleF(cx - 5f * u, cy - 0.5f * u, 10f * u, 7f * u);
                    g.DrawRectangle(pen, body.X, body.Y, body.Width, body.Height);
                    if (_state.Locked)
                    {
                        g.DrawArc(pen, cx - 3.2f * u, cy - 6.2f * u, 6.4f * u, 7.2f * u, 180, 180);
                    }
                    else
                    {
                        g.DrawArc(pen, cx - 3.2f * u, cy - 6.8f * u, 6.4f * u, 7.2f * u, 180, 130);
                    }
                }
                else if (id == "qr")
                {
                    g.DrawRectangle(pen, cx - 5.5f * u, cy - 5.5f * u, 4.2f * u, 4.2f * u);
                    g.DrawRectangle(pen, cx + 1.3f * u, cy - 5.5f * u, 4.2f * u, 4.2f * u);
                    g.DrawRectangle(pen, cx - 5.5f * u, cy + 1.3f * u, 4.2f * u, 4.2f * u);
                    g.FillRectangle(brush, cx + 1.8f * u, cy + 1.8f * u, 2.2f * u, 2.2f * u);
                    g.FillRectangle(brush, cx + 4.2f * u, cy + 4.2f * u, 1.8f * u, 1.8f * u);
                }
                else if (id == "ads")
                {
                    g.DrawRectangle(pen, cx - 6f * u, cy - 4.8f * u, 12f * u, 9.6f * u);
                    g.FillEllipse(brush, cx - 3.2f * u, cy - 2.6f * u, 2.2f * u, 2.2f * u);
                    g.DrawLine(pen, cx - 4.5f * u, cy + 4f * u, cx - 0.8f * u, cy + 0.5f * u);
                    g.DrawLine(pen, cx - 0.8f * u, cy + 0.5f * u, cx + 4.5f * u, cy + 4f * u);
                }
                else if (id == "camera")
                {
                    g.DrawRectangle(pen, cx - 6.2f * u, cy - 3.8f * u, 12.4f * u, 8.6f * u);
                    g.DrawEllipse(pen, cx - 2.5f * u, cy - 2.0f * u, 5f * u, 5f * u);
                    g.DrawLine(pen, cx - 2.5f * u, cy - 4.0f * u, cx - 1.5f * u, cy - 5.6f * u);
                    g.DrawLine(pen, cx - 1.5f * u, cy - 5.6f * u, cx + 1.5f * u, cy - 5.6f * u);
                    g.DrawLine(pen, cx + 1.5f * u, cy - 5.6f * u, cx + 2.5f * u, cy - 4.0f * u);
                }
                else if (id == "settings")
                {
                    g.DrawEllipse(pen, cx - 2.6f * u, cy - 2.6f * u, 5.2f * u, 5.2f * u);
                    for (int a = 0; a < 8; a++)
                    {
                        double rad = a * Math.PI / 4.0;
                        float x1 = cx + (float)Math.Cos(rad) * 4.2f * u;
                        float y1 = cy + (float)Math.Sin(rad) * 4.2f * u;
                        float x2 = cx + (float)Math.Cos(rad) * 6.0f * u;
                        float y2 = cy + (float)Math.Sin(rad) * 6.0f * u;
                        g.DrawLine(pen, x1, y1, x2, y2);
                    }
                }
                else if (id == "collapse")
                {
                    g.DrawLine(pen, cx - 4f * u, cy, cx + 4f * u, cy);
                }
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _pulseTimer.Stop();
                _pulseTimer.Dispose();
                _tooltip.Dispose();
            }
            base.Dispose(disposing);
        }
    }

    class TrayApplicationContext : ApplicationContext
    {
        private readonly AppPaths _paths;
        private readonly BarPrefs _prefs;
        private readonly LocalServerClient _client;
        private readonly ServerSupervisor _supervisor;
        private readonly MiniToolbarForm _bar;
        private readonly NotifyIcon _tray;
        private readonly ContextMenuStrip _menu;
        private ToolStripMenuItem _miToggleBar;
        private ToolStripMenuItem _miPause;
        private ToolStripMenuItem _miLock;
        private ToolStripMenuItem _miClear;
        private ToolStripMenuItem _miQr;
        private ToolStripMenuItem _miAds;
        private ToolStripMenuItem _miCamera;
        private ToolStripMenuItem _miSettings;
        private ToolStripMenuItem _miAutostart;
        private ToolStripMenuItem _miOpenAds;
        private ToolStripMenuItem _miOpenRec;
        private ToolStripMenuItem _miCheckUpdates;
        private ToolStripMenuItem _miOpenAdmin;
        private ToolStripMenuItem _miQuit;

        private UiState _state = new UiState();
        private PopoutForm _popout;
        private bool _popoutWarmed = false;
        private string _lastClosedView = "";
        private DateTime _lastClosedAt = DateTime.MinValue;
        private bool _exiting = false;

        public TrayApplicationContext(string scheme, int port, bool startMinimized)
        {
            _paths = AppPaths.Resolve();
            _prefs = BarPrefs.Load(_paths.PrefsPath);
            if (startMinimized) _prefs.Visible = false;

            _client = new LocalServerClient(scheme, port, _paths.CertPath, HandleServerState);
            _supervisor = new ServerSupervisor(_paths, scheme, port);

            _menu = new ContextMenuStrip();
            BuildMenuItems();

            _bar = new MiniToolbarForm(_prefs, _menu, HandleSlotClick, SavePrefs);

            _tray = new NotifyIcon();
            _tray.Text = "AneDisplay";
            if (File.Exists(_paths.IconPath))
            {
                try { _tray.Icon = new Icon(_paths.IconPath); } catch { _tray.Icon = SystemIcons.Application; }
            }
            else
            {
                _tray.Icon = SystemIcons.Application;
            }
            _tray.ContextMenuStrip = _menu;
            _tray.Visible = true;
            _tray.MouseClick += delegate(object sender, MouseEventArgs e)
            {
                if (e.Button == MouseButtons.Left) ToggleBarVisibility();
            };

            UpdateMenuLabels();
            if (_prefs.Visible)
            {
                _bar.Show();
            }
            else
            {
                // Force handle creation so single-instance WM_SHOW_BAR works even when hidden
                IntPtr unused = _bar.Handle;
                if (unused == IntPtr.Zero) { }
            }

            // Start backend off the UI thread so the bar paints immediately
            Task.Run(delegate
            {
                _supervisor.EnsureStarted(_client);
                _client.Start();
            });
        }

        private void BuildMenuItems()
        {
            _miToggleBar = new ToolStripMenuItem("", null, delegate { ToggleBarVisibility(); });
            _miPause = new ToolStripMenuItem("", null, delegate { TogglePause(); });
            _miLock = new ToolStripMenuItem("", null, delegate { ToggleLock(); });
            _miClear = new ToolStripMenuItem("", null, delegate { _client.PostActionAsync("/api/admin/clear", "{}"); });
            _miQr = new ToolStripMenuItem("", null, delegate { ShowBarAndPopout("qr"); });
            _miAds = new ToolStripMenuItem("", null, delegate { ShowBarAndPopout("ads"); });
            _miCamera = new ToolStripMenuItem("", null, delegate { ShowBarAndPopout("camera"); });
            _miSettings = new ToolStripMenuItem("", null, delegate { ShowBarAndPopout("settings"); });
            _miAutostart = new ToolStripMenuItem("", null, delegate { ToggleAutostart(); });
            _miOpenAds = new ToolStripMenuItem("", null, delegate { OpenDataFolder("annonces"); });
            _miOpenRec = new ToolStripMenuItem("", null, delegate { OpenDataFolder("recordings"); });
            _miCheckUpdates = new ToolStripMenuItem("", null, delegate { CheckForUpdatesAsync(); });
            _miOpenAdmin = new ToolStripMenuItem("", null, delegate { OpenBrowser(_client.BaseUrl + "/admin"); });
            _miQuit = new ToolStripMenuItem("", null, delegate { ExitApplication(); });

            _menu.Items.AddRange(new ToolStripItem[]
            {
                _miToggleBar,
                new ToolStripSeparator(),
                _miPause,
                _miLock,
                _miClear,
                new ToolStripSeparator(),
                _miQr,
                _miAds,
                _miCamera,
                _miSettings,
                new ToolStripSeparator(),
                _miAutostart,
                _miOpenAds,
                _miOpenRec,
                _miCheckUpdates,
                _miOpenAdmin,
                new ToolStripSeparator(),
                _miQuit
            });
            _menu.Opening += delegate { UpdateMenuLabels(); };
        }

        private void UpdateMenuLabels()
        {
            string l = _prefs.Lang;
            _miToggleBar.Text = _prefs.Visible ? L10n.Get(l, "hideBar") : L10n.Get(l, "showBar");
            _miPause.Text = L10n.Get(l, _state.Paused ? "resume" : "pause");
            _miLock.Text = L10n.Get(l, _state.Locked ? "unlock" : "lock");
            _miClear.Text = L10n.Get(l, "clear");
            _miQr.Text = L10n.Get(l, "qr");
            _miAds.Text = L10n.Get(l, "ads");
            _miCamera.Text = L10n.Get(l, "camera");
            _miSettings.Text = L10n.Get(l, "settings");
            _miAutostart.Text = L10n.Get(l, "autostart");
            _miAutostart.Checked = AutostartHelper.IsEnabled();
            _miOpenAds.Text = L10n.Get(l, "openAds");
            _miOpenRec.Text = L10n.Get(l, "openRec");
            _miCheckUpdates.Text = L10n.Get(l, "checkUpdates");
            _miOpenAdmin.Text = L10n.Get(l, "openAdmin");
            _miQuit.Text = L10n.Get(l, "quit");
        }

        private void HandleServerState(UiState st)
        {
            if (_exiting || _bar.IsDisposed) return;
            try
            {
                _bar.BeginInvoke((MethodInvoker)delegate
                {
                    if (_exiting || _bar.IsDisposed) return;
                    _state = st;
                    _bar.SetState(st);
                    UpdateMenuLabels();
                    _tray.Text = BuildTrayTooltip(st);
                    if (st.ServerOnline && !_popoutWarmed)
                    {
                        _popoutWarmed = true;
                        PrewarmPopout();
                    }
                });
            }
            catch { }
        }

        private string BuildTrayTooltip(UiState st)
        {
            string t;
            if (!st.ServerOnline) t = "AneDisplay — " + L10n.Get(_prefs.Lang, "offline");
            else if (st.CamRecording) t = "AneDisplay — REC";
            else if (st.Paused) t = "AneDisplay — Pause";
            else t = "AneDisplay — " + st.ConnectedDisplays + " screen(s)";
            return (t.Length > 63) ? t.Substring(0, 63) : t;
        }

        private void HandleSlotClick(string id)
        {
            if (id == "expand")
            {
                _prefs.Collapsed = false;
                _bar.RefreshPrefs();
                SavePrefs();
            }
            else if (id == "collapse")
            {
                ClosePopout();
                _prefs.Collapsed = true;
                _bar.RefreshPrefs();
                SavePrefs();
            }
            else if (id == "readout")
            {
                if (!string.IsNullOrEmpty(_state.PhoneDisplay))
                {
                    _client.PostActionAsync("/api/admin/clear", "{}");
                }
            }
            else if (id == "pause")
            {
                TogglePause();
            }
            else if (id == "lock")
            {
                ToggleLock();
            }
            else if (id == "qr" || id == "ads" || id == "camera" || id == "settings")
            {
                TogglePopout(id);
            }
        }

        private void ToggleBarVisibility()
        {
            if (_bar.Visible && !_prefs.Collapsed)
            {
                ClosePopout();
                _prefs.Visible = false;
                _bar.Hide();
            }
            else
            {
                _prefs.Visible = true;
                _prefs.Collapsed = false;
                _bar.RefreshPrefs();
                _bar.Show();
                _bar.BringToFront();
            }
            SavePrefs();
            UpdateMenuLabels();
        }

        private void ShowBarAndPopout(string view)
        {
            if (!_bar.Visible || _prefs.Collapsed)
            {
                _prefs.Visible = true;
                _prefs.Collapsed = false;
                _bar.RefreshPrefs();
                _bar.Show();
                _bar.BringToFront();
                SavePrefs();
            }
            OpenPopout(view);
        }

        private PopoutForm EnsurePopout(string initialView)
        {
            if (_popout != null && !_popout.IsDisposed) return _popout;
            PopoutForm pop = new PopoutForm(
                _paths,
                _client,
                _prefs,
                _bar.Handle,
                initialView,
                false,
                HandleHostMessage,
                delegate
                {
                    _lastClosedView = (_popout != null) ? _popout.ActiveView : initialView;
                    _lastClosedAt = DateTime.UtcNow;
                    if (!_bar.IsDisposed) _bar.SetActivePopoutView("");
                }
            );
            Size sz = PopoutForm.GetViewSize(initialView, _bar.UiScale);
            pop.Size = sz;
            pop.Location = PopoutForm.ComputeAnchoredLocation(_bar.Bounds, sz);
            _popout = pop;
            return pop;
        }

        private void PrewarmPopout()
        {
            if (_exiting || _bar.IsDisposed) return;
            PopoutForm pop = EnsurePopout("qr");
            IntPtr unused = pop.Handle;
            if (unused != IntPtr.Zero)
            {
                pop.InitWebViewAsync();
            }
        }

        private void TogglePopout(string view)
        {
            bool popVisible = (_popout != null && !_popout.IsDisposed && _popout.Visible);
            // Avoid flicker close-then-reopen when clicking the same toolbar button while Deactivate fires first
            if (!popVisible && _lastClosedView == view && (DateTime.UtcNow - _lastClosedAt).TotalMilliseconds < 320)
            {
                _lastClosedView = "";
                return;
            }
            if (popVisible)
            {
                if (_popout.ActiveView == view)
                {
                    ClosePopout();
                    return;
                }
                _popout.SwitchView(view, _bar.Bounds, _bar.UiScale, true);
                _bar.SetActivePopoutView(view);
                _popout.Activate();
                return;
            }
            OpenPopout(view);
        }

        private void OpenPopout(string view)
        {
            PopoutForm pop = EnsurePopout(view);
            pop.SwitchView(view, _bar.Bounds, _bar.UiScale, true);
            _bar.SetActivePopoutView(view);
            if (!pop.Visible) pop.Show();
            pop.BringToFront();
            pop.Activate();
            pop.InitWebViewAsync();
        }

        private void ClosePopout()
        {
            if (_popout != null && !_popout.IsDisposed)
            {
                _popout.HidePopout();
            }
            if (!_bar.IsDisposed) _bar.SetActivePopoutView("");
        }

        private void HandleHostMessage(Dictionary<string, object> msg)
        {
            string type = BarPrefs.GetString(msg, "type", "");
            if (type == "panel_close")
            {
                ClosePopout();
            }
            else if (type == "panel_pin")
            {
                if (_popout != null && !_popout.IsDisposed)
                {
                    _popout.IsPinned = BarPrefs.GetBool(msg, "pinned", false);
                }
            }
            else if (type == "panel_view")
            {
                string view = BarPrefs.GetString(msg, "view", "qr");
                if (_popout != null && !_popout.IsDisposed)
                {
                    _popout.SwitchView(view, _bar.Bounds, _bar.UiScale, false);
                    _bar.SetActivePopoutView(view);
                }
            }
            else if (type == "ui_prefs")
            {
                string th = BarPrefs.GetString(msg, "theme", _prefs.Theme);
                string lg = BarPrefs.GetString(msg, "lang", _prefs.Lang);
                _prefs.Theme = (th == "light") ? "light" : "dark";
                _prefs.Lang = (lg == "en" || lg == "ar") ? lg : "fr";
                SavePrefs();
                _bar.RefreshPrefs();
                UpdateMenuLabels();
            }
            else if (type == "set_autostart")
            {
                bool on = BarPrefs.GetBool(msg, "enabled", false);
                AutostartHelper.SetEnabled(on, Application.ExecutablePath);
                UpdateMenuLabels();
            }
            else if (type == "open_admin")
            {
                OpenBrowser(_client.BaseUrl + "/admin");
            }
            else if (type == "check_updates")
            {
                CheckForUpdatesAsync();
            }
            else if (type == "open_display")
            {
                OpenBrowser(_client.BaseUrl + "/");
            }
            else if (type == "open_folder")
            {
                string target = BarPrefs.GetString(msg, "target", "");
                if (target == "annonces" || target == "recordings")
                {
                    OpenDataFolder(target);
                }
            }
            else if (type == "quit_app")
            {
                ExitApplication();
            }
        }

        private void TogglePause()
        {
            bool next = !_state.Paused;
            _client.PostActionAsync("/api/admin/pause", next ? "{\"paused\":true}" : "{\"paused\":false}");
        }

        private void ToggleLock()
        {
            bool next = !_state.Locked;
            _client.PostActionAsync("/api/admin/lock", next ? "{\"locked\":true}" : "{\"locked\":false}");
        }

        private void ToggleAutostart()
        {
            bool next = !AutostartHelper.IsEnabled();
            AutostartHelper.SetEnabled(next, Application.ExecutablePath);
            UpdateMenuLabels();
            if (_popout != null && !_popout.IsDisposed) _popout.SendHostState();
        }

        private void OpenDataFolder(string subfolder)
        {
            string dir = Path.Combine(_paths.DataDir, subfolder);
            try
            {
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                Process.Start("explorer.exe", "\"" + dir + "\"");
            }
            catch { }
        }

        private static void OpenBrowser(string url)
        {
            try { Process.Start(url); } catch { }
        }

        private void CheckForUpdatesAsync()
        {
            ThreadPool.QueueUserWorkItem(delegate
            {
                string message = "";
                string targetUrl = "";
                MessageBoxIcon icon = MessageBoxIcon.Information;
                try
                {
                    HttpWebRequest req = (HttpWebRequest)WebRequest.Create(ReleaseInfo.UpdateApiUrl);
                    req.Method = "GET";
                    req.Accept = "application/vnd.github+json";
                    req.UserAgent = "AneDisplay/" + ReleaseInfo.AppVersion;
                    req.Timeout = 5000;
                    req.ReadWriteTimeout = 5000;
                    using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                    using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                    {
                        string json = sr.ReadToEnd();
                        JavaScriptSerializer ser = new JavaScriptSerializer();
                        Dictionary<string, object> d = ser.Deserialize<Dictionary<string, object>>(json);
                        string tag = BarPrefs.GetString(d, "tag_name", "");
                        string htmlUrl = BarPrefs.GetString(d, "html_url", ReleaseInfo.ReleasesUrl);
                        if (string.IsNullOrEmpty(htmlUrl) || !htmlUrl.StartsWith(ReleaseInfo.AllowedReleasePrefix, StringComparison.OrdinalIgnoreCase))
                        {
                            htmlUrl = ReleaseInfo.ReleasesUrl;
                        }
                        if (ReleaseInfo.IsNewerVersion(tag, ReleaseInfo.AppVersion))
                        {
                            message = string.Format(L10n.Get(_prefs.Lang, "updateAvail"), tag, "v" + ReleaseInfo.AppVersion);
                            targetUrl = htmlUrl;
                        }
                        else
                        {
                            message = string.Format(L10n.Get(_prefs.Lang, "upToDate"), ReleaseInfo.AppVersion);
                        }
                    }
                }
                catch
                {
                    message = L10n.Get(_prefs.Lang, "updateErr");
                    icon = MessageBoxIcon.Warning;
                }

                if (_exiting || _bar.IsDisposed) return;
                try
                {
                    _bar.BeginInvoke((MethodInvoker)delegate
                    {
                        if (!string.IsNullOrEmpty(targetUrl))
                        {
                            DialogResult res = MessageBox.Show(message, "AneDisplay", MessageBoxButtons.YesNo, icon);
                            if (res == DialogResult.Yes) OpenBrowser(targetUrl);
                        }
                        else
                        {
                            MessageBox.Show(message, "AneDisplay", MessageBoxButtons.OK, icon);
                        }
                    });
                }
                catch { }
            });
        }

        private void SavePrefs()
        {
            _prefs.Save(_paths.PrefsPath);
        }

        private void ExitApplication()
        {
            if (_exiting) return;
            _exiting = true;
            if (_popout != null && !_popout.IsDisposed)
            {
                try { _popout.ForceClose(); _popout.Dispose(); } catch { }
            }
            _popout = null;
            _client.Stop();
            _supervisor.Shutdown(_client);
            _tray.Visible = false;
            _tray.Dispose();
            if (!_bar.IsDisposed)
            {
                _bar.Close();
                _bar.Dispose();
            }
            ExitThread();
        }
    }

    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            NativeMethods.EnablePerMonitorDpi();

            bool createdNew;
            using (Mutex mutex = new Mutex(true, @"Local\AneDisplay_DesktopBar_Mutex", out createdNew))
            {
                if (!createdNew)
                {
                    // Signal existing instance to restore/show its mini-toolbar
                    NativeMethods.PostMessage(NativeMethods.HWND_BROADCAST, NativeMethods.WM_SHOW_BAR, IntPtr.Zero, IntPtr.Zero);
                    return;
                }

                string scheme = "https";
                int port = 8765;
                bool minimized = false;

                for (int i = 0; i < args.Length; i++)
                {
                    string a = args[i];
                    if (a == "--http") scheme = "http";
                    else if (a == "--https") scheme = "https";
                    else if (a == "--minimized") minimized = true;
                    else if (a == "--port" && i + 1 < args.Length)
                    {
                        int parsed;
                        if (int.TryParse(args[i + 1], out parsed) && parsed >= 1 && parsed <= 65535)
                        {
                            port = parsed;
                        }
                        i++;
                    }
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new TrayApplicationContext(scheme, port, minimized));
            }
        }
    }
}
