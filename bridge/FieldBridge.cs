// FieldBridge.cs - Strictly READ-ONLY Windows focused-field observer for AneSolutions.
// Watches the currently focused single-line editable text field across apps (Edit, ComboBox,
// Spinner, DataItem) with zero manual field selection. Document, multiline, and mixed-text
// fields are ignored locally so chats, emails, and documents are never mirrored.
// Guarantees: NO SendInput, NO clicks, NO SetFocus, NO keyboard hooks, NO screen capture.
// Password fields (IsPassword == true), password managers (desktop & browser extensions),
// sensitive numeric inputs (OTP/PIN/CVV/card/IBAN/amount), and non-phone text are hard-blocked
// locally so raw non-phone text never leaves this process.
// Compiled with built-in csc.exe (.NET Framework 4.x, C# 5 syntax ONLY).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;

[assembly: AssemblyTitle("AneDisplay FieldBridge")]
[assembly: AssemblyDescription("Strictly read-only Windows UI Automation focused phone-field reader for AneDisplay")]
[assembly: AssemblyCompany("AneSolutions (Anes Hamidi)")]
[assembly: AssemblyProduct("AneDisplay")]
[assembly: AssemblyCopyright("Copyright (c) 2026 AneSolutions (MIT License)")]
[assembly: AssemblyVersion("1.0.2.0")]
[assembly: AssemblyFileVersion("1.0.2.0")]
[assembly: AssemblyInformationalVersion("1.0.2")]

namespace FieldMirrorBridge
{
    static class NativeMethods
    {
        public const int GWL_STYLE = -16;
        public const int ES_MULTILINE = 0x0004;

        [DllImport("user32.dll")]
        public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        public static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        public static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO lpgui);

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left, Top, Right, Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct GUITHREADINFO
        {
            public int cbSize;
            public int flags;
            public IntPtr hwndActive;
            public IntPtr hwndFocus;
            public IntPtr hwndCapture;
            public IntPtr hwndMenuOwner;
            public IntPtr hwndMoveSize;
            public IntPtr hwndCaret;
            public RECT rcCaret;
        }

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

        public static string GetWindowTitle(IntPtr hWnd)
        {
            try
            {
                int len = GetWindowTextLength(hWnd);
                if (len <= 0) return "";
                if (len > 512) len = 512;
                StringBuilder sb = new StringBuilder(len + 1);
                GetWindowText(hWnd, sb, sb.Capacity);
                return sb.ToString();
            }
            catch
            {
                return "";
            }
        }
    }

    static class MiniJson
    {
        public static string Escape(string s)
        {
            if (s == null) return "null";
            StringBuilder sb = new StringBuilder(s.Length + 8);
            sb.Append('"');
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 0x20 || c == '\u2028' || c == '\u2029')
                        {
                            sb.Append("\\u");
                            sb.Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                        }
                        else
                        {
                            sb.Append(c);
                        }
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }

        public static string Serialize(object obj)
        {
            StringBuilder sb = new StringBuilder(192);
            WriteValue(sb, obj);
            return sb.ToString();
        }

        private static void WriteValue(StringBuilder sb, object obj)
        {
            if (obj == null) { sb.Append("null"); return; }
            string s = obj as string;
            if (s != null) { sb.Append(Escape(s)); return; }
            if (obj is bool) { sb.Append(((bool)obj) ? "true" : "false"); return; }
            if (obj is int || obj is long || obj is uint)
            {
                sb.Append(Convert.ToString(obj, CultureInfo.InvariantCulture));
                return;
            }
            IDictionary<string, object> dict = obj as IDictionary<string, object>;
            if (dict != null)
            {
                sb.Append('{');
                bool first = true;
                foreach (KeyValuePair<string, object> kv in dict)
                {
                    if (!first) sb.Append(',');
                    first = false;
                    sb.Append(Escape(kv.Key));
                    sb.Append(':');
                    WriteValue(sb, kv.Value);
                }
                sb.Append('}');
                return;
            }
            sb.Append(Escape(obj.ToString()));
        }

        public static Dictionary<string, object> ParseObject(string json)
        {
            if (json == null || json.Length > 65536) return null;
            int idx = 0;
            SkipWs(json, ref idx);
            if (idx >= json.Length || json[idx] != '{') return null;
            return ReadObj(json, ref idx);
        }

        private static void SkipWs(string s, ref int idx)
        {
            while (idx < s.Length)
            {
                char c = s[idx];
                if (c == ' ' || c == '\t' || c == '\r' || c == '\n') idx++;
                else break;
            }
        }

        private static Dictionary<string, object> ReadObj(string s, ref int idx)
        {
            Dictionary<string, object> d = new Dictionary<string, object>(StringComparer.Ordinal);
            idx++; // '{'
            SkipWs(s, ref idx);
            if (idx < s.Length && s[idx] == '}') { idx++; return d; }
            while (idx < s.Length)
            {
                SkipWs(s, ref idx);
                string key = ReadStr(s, ref idx);
                SkipWs(s, ref idx);
                if (idx >= s.Length || s[idx] != ':') break;
                idx++;
                SkipWs(s, ref idx);
                object val = null;
                if (idx < s.Length)
                {
                    char c = s[idx];
                    if (c == '"') val = ReadStr(s, ref idx);
                    else if (c == 't' && Match(s, ref idx, "true")) val = true;
                    else if (c == 'f' && Match(s, ref idx, "false")) val = false;
                    else if (c == 'n' && Match(s, ref idx, "null")) val = null;
                    else
                    {
                        int start = idx;
                        while (idx < s.Length && s[idx] != ',' && s[idx] != '}') idx++;
                        val = s.Substring(start, idx - start).Trim();
                    }
                }
                d[key] = val;
                SkipWs(s, ref idx);
                if (idx < s.Length && s[idx] == ',') { idx++; continue; }
                if (idx < s.Length && s[idx] == '}') { idx++; break; }
                break;
            }
            return d;
        }

        private static bool Match(string s, ref int idx, string lit)
        {
            if (s.Length - idx < lit.Length) return false;
            for (int i = 0; i < lit.Length; i++)
                if (s[idx + i] != lit[i]) return false;
            idx += lit.Length;
            return true;
        }

        private static string ReadStr(string s, ref int idx)
        {
            if (idx >= s.Length || s[idx] != '"') return "";
            idx++;
            StringBuilder sb = new StringBuilder();
            while (idx < s.Length)
            {
                char c = s[idx++];
                if (c == '"') return sb.ToString();
                if (c == '\\' && idx < s.Length)
                {
                    char e = s[idx++];
                    switch (e)
                    {
                        case '"': sb.Append('"'); break;
                        case '\\': sb.Append('\\'); break;
                        case '/': sb.Append('/'); break;
                        case 'b': sb.Append('\b'); break;
                        case 'f': sb.Append('\f'); break;
                        case 'n': sb.Append('\n'); break;
                        case 'r': sb.Append('\r'); break;
                        case 't': sb.Append('\t'); break;
                        case 'u':
                            if (idx + 4 <= s.Length)
                            {
                                int code;
                                if (int.TryParse(s.Substring(idx, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out code))
                                    sb.Append((char)code);
                                idx += 4;
                            }
                            break;
                        default: sb.Append(e); break;
                    }
                }
                else
                {
                    sb.Append(c);
                }
            }
            return sb.ToString();
        }

        public static string GetString(Dictionary<string, object> d, string key, string def)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v != null) return v.ToString();
            return def;
        }

        public static bool GetBool(Dictionary<string, object> d, string key, bool def)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v is bool) return (bool)v;
            return def;
        }
    }

    static class PhoneFilter
    {
        private static readonly Regex _phoneOnlyCharsRe = new Regex(@"^[0-9+\-.()\s]+$", RegexOptions.Compiled);
        private static readonly Regex _decimalRe = new Regex(@"^[+-]?0?\.\d+$|^\+\d+\.\d+$", RegexOptions.Compiled);
        private static readonly Regex _dateRe = new Regex(@"^\d{2}[-.]\d{2}[-.](?:19|20)\d{2}$", RegexOptions.Compiled);
        private static readonly Regex _allZerosRe = new Regex(@"^0{3,}$", RegexOptions.Compiled);
        private static readonly Regex _bareDzStrictPrefixRe = new Regex(
            @"^2130*[234567]",
            RegexOptions.Compiled);
        private static readonly Regex _dzCompleteWithTailRe = new Regex(
            @"^\s*((?:\+?213[\s.\-()]{0,3}0?|00213[\s.\-()]{0,3}0?|0)(?:[567](?:[\s.\-()]*\d){8}|[234]\d(?:[\s.\-()]*\d){6}))(?:[\s\-]+\d+)+$",
            RegexOptions.Compiled);
        private static readonly Regex _plusAmountDeltaRe = new Regex(@"^\+[1-9]0{2,6}$", RegexOptions.Compiled);
        private static readonly Regex _unspacedShortCcRe = new Regex(@"^\+[17]\d{0,6}$", RegexOptions.Compiled);

        private static readonly string[] _knownCcPrefixes = new string[]
        {
            "213", "216", "212", "218", "221", "222", "223", "224", "225", "226", "227", "228", "229",
            "237", "242", "243", "249", "351", "961", "962", "963", "964", "965", "966", "968", "970",
            "971", "973", "974", "20", "27", "30", "31", "32", "33", "34", "39", "41", "43", "44",
            "45", "46", "47", "48", "49", "52", "54", "55", "61", "81", "82", "86", "90", "91", "1", "7"
        };

        public static string CleanText(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            StringBuilder sb = new StringBuilder(s.Length);
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (c == '\r' || c == '\n' || c == '\t') { sb.Append(' '); continue; }
                if (c < 0x20 || c == 0x7F || (c >= 0x80 && c <= 0x9F) ||
                    c == '\u00AD' || c == '\u034F' || c == '\u061C' || c == '\u180E' ||
                    (c >= '\u200B' && c <= '\u200F') ||
                    (c >= '\u202A' && c <= '\u202E') ||
                    (c >= '\u2060' && c <= '\u2069') ||
                    c == '\uFEFF' || c == '\uFFFC')
                    continue;
                if (c >= '\u0660' && c <= '\u0669') { sb.Append((char)('0' + (c - '\u0660'))); continue; }
                if (c >= '\u06F0' && c <= '\u06F9') { sb.Append((char)('0' + (c - '\u06F0'))); continue; }
                if (c >= '\uFF10' && c <= '\uFF19') { sb.Append((char)('0' + (c - '\uFF10'))); continue; }
                if (c == '\uFF0B') { sb.Append('+'); continue; }
                if (c == '\uFF0D' || c == '\u2010' || c == '\u2011' || c == '\u2012' || c == '\u2013' || c == '\u2014' || c == '\u2212')
                {
                    sb.Append('-');
                    continue;
                }
                if (c == '\uFF08') { sb.Append('('); continue; }
                if (c == '\uFF09') { sb.Append(')'); continue; }
                if (c == '\uFF0E') { sb.Append('.'); continue; }
                if (c == '\u00A0' || c == '\u202F' || c == '\u2007') { sb.Append(' '); continue; }
                sb.Append(c);
            }
            return sb.ToString();
        }

        private static string OnlyDigits(string s)
        {
            StringBuilder sb = new StringBuilder(s.Length);
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (c >= '0' && c <= '9') sb.Append(c);
            }
            return sb.ToString();
        }

        private static bool StartsWithKnownCc(string digits)
        {
            for (int i = 0; i < _knownCcPrefixes.Length; i++)
            {
                string cc = _knownCcPrefixes[i];
                if (digits.StartsWith(cc, StringComparison.Ordinal)) return true;
            }
            return false;
        }

        // Returns "" when field is empty, phone text when valid/partial, or null to ignore.
        // Only pure phone-character inputs are accepted (no mixed-text extraction from chats/docs).
        public static string ExtractCandidate(string raw)
        {
            string norm = CleanText(raw).Trim();
            if (norm.Length == 0) return "";
            if (!_phoneOnlyCharsRe.IsMatch(norm)) return null;

            Match tailMatch = _dzCompleteWithTailRe.Match(norm);
            if (tailMatch.Success)
                return tailMatch.Groups[1].Value.Trim();

            string digits = OnlyDigits(norm);
            if (digits.Length == 0) return null;
            if (_decimalRe.IsMatch(norm) || _dateRe.IsMatch(norm) || _allZerosRe.IsMatch(digits))
                return null;

            if (norm.StartsWith("+", StringComparison.Ordinal))
            {
                if (digits.Length > 15) return null;
                if (digits.Length < 2) return null;
                if (_plusAmountDeltaRe.IsMatch(norm) || _unspacedShortCcRe.IsMatch(norm)) return null;
                if (!StartsWithKnownCc(digits) && digits.Length < 7) return null;
                return norm;
            }

            if (digits.StartsWith("00", StringComparison.Ordinal))
            {
                if (digits.Length < 4 || digits.Length > 17) return null;
                string after = digits.Substring(2);
                if (!StartsWithKnownCc(after) && after.Length < 7) return null;
                return norm;
            }

            if (norm.StartsWith("0", StringComparison.Ordinal))
            {
                if (digits.Length < 2) return null;
                char second = digits[1];
                if (second == '5' || second == '6' || second == '7')
                    return digits.Length <= 10 ? norm : null;
                if (second == '2' || second == '3' || second == '4')
                    return digits.Length <= 9 ? norm : null;
                return null;
            }

            if (digits.StartsWith("213", StringComparison.Ordinal) && _bareDzStrictPrefixRe.IsMatch(digits))
            {
                if (digits.Length >= 5 && digits.Length <= 14)
                {
                    string local = digits.Substring(3).TrimStart('0');
                    if (local.Length > 0 && ((local[0] == '5' || local[0] == '6' || local[0] == '7') ? local.Length <= 9 : local.Length <= 8))
                        return norm;
                }
                return null;
            }

            return null;
        }
    }

    static class Program
    {
        private sealed class CachedProc
        {
            public string Name;
            public DateTime ExpiresUtc;
        }

        private sealed class BlurredCandidate
        {
            public AutomationElement Element;
            public IntPtr FgHwnd;
            public int Pid;
            public string Proc;
            public string Title;
            public string Ct;
            public string Aid;
            public string ElemName;
            public string FieldKey;
            public string LastPhone;
            public DateTime NextCheckUtc;
            public int ChecksDone;
        }

        private const int PollIntervalMs = 80;
        private static readonly object _stdoutLock = new object();
        private static readonly object _sigLock = new object();
        private static readonly int _ownPid = Process.GetCurrentProcess().Id;
        private static readonly AutoResetEvent _focusSignal = new AutoResetEvent(false);

        private static readonly Dictionary<int, CachedProc> _procCache = new Dictionary<int, CachedProc>();
        private static readonly HashSet<string> _blockedProcs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "keepass.exe", "keepass2.exe", "keepassxc.exe", "1password.exe", "1password-browser-helper.exe",
            "bitwarden.exe", "lastpass.exe", "dashlane.exe", "enpass.exe",
            "roboform.exe", "nordpass.exe", "protonpass.exe", "keeper.exe",
            "keypass.exe", "msecure.exe", "sticky password.exe", "stickypassword.exe",
            "authy.exe", "veracrypt.exe", "credentialuibroker.exe", "winlogon.exe",
            "logonui.exe", "mstsc.exe", "putty.exe"
        };

        private static readonly HashSet<string> _browserProcs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "chrome.exe", "msedge.exe", "brave.exe", "firefox.exe", "opera.exe",
            "vivaldi.exe", "chromium.exe", "arc.exe", "waterfox.exe", "librewolf.exe",
            "iexplore.exe", "yandex.exe", "zen.exe", "floorp.exe", "thorium.exe"
        };

        private static readonly string[] _blockedTitleSubstrings = new string[]
        {
            "bitwarden", "1password", "lastpass", "dashlane", "keepass",
            "nordpass", "proton pass", "protonpass", "keeper vault",
            "keeper security", "enpass", "roboform", "msecure", "sticky password"
        };

        private static readonly Regex _ownBrowserTitleRe = new Regex(
            @"^[\s\(\)\[\]0-9•●·\-]*(?:anedisplay|anesolutions|fieldmirror)\b|fieldmirror,\s*by\s+mraya|(?:anedisplay|anesolutions|fieldmirror)\s*[—–-]\s*",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly string[] _secretSubstrings = new string[]
        {
            "password", "passwd", "passphrase", "mot de passe", "كلمة السر", "كلمة المرور",
            "code secret", "code de vérification", "code de verification", "رمز التحقق",
            "api_key", "apikey", "credit card", "carte bancaire", "numéro de carte",
            "numero de carte", "card number", "cardnumber", "recovery code", "seed phrase",
            "one-time", "verification code", "security code"
        };

        private static readonly Regex _secretWordRe = new Regex(
            @"(?<![a-z0-9])(pwd|otp|totp|2fa|mfa|pin|cvv|cvc|iban|rib|ccp|secret|token|recovery|passcode|cardno|ccnum)(?![a-z0-9])",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex _nonPhoneWordRe = new Regex(
            @"(?<![a-z0-9])(amount|montant|prix|price|total|remise|discount|barcode|sku|quantity|qty|solde|balance|date|tax|tva|nif|rc|nis|ai)(?![a-z0-9])|code-barres|échéance|echeance|quantité",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex _phoneHintRe = new Regex(
            @"(?<![a-z0-9])(phone|tel|tél|mobile|gsm|msisdn|whatsapp|numéro|numero|cell|contact)(?![a-z0-9])|هاتف|رقم|جوال|موبايل",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static volatile bool _running = true;
        private static volatile bool _paused = false;
        private static volatile bool _resetRequested = false;
        private static long _lastWatchTickUtcMs = UnixMs();

        private static string _lastSig = "";
        private static string _lastPhoneFieldKey = "";
        private static IntPtr _lastFgHwnd = IntPtr.Zero;
        private static int _lastPid = 0;
        private static BlurredCandidate _activeEl = null;
        private static BlurredCandidate _blurCandidate = null;

        private static AutomationFocusChangedEventHandler _focusHandler = null;

        static void Main(string[] args)
        {
            Console.OutputEncoding = new UTF8Encoding(false);
            Console.InputEncoding = new UTF8Encoding(false);
            NativeMethods.EnablePerMonitorDpi();

            try
            {
                _focusHandler = new AutomationFocusChangedEventHandler(OnFocusChanged);
                Automation.AddAutomationFocusChangedEventHandler(_focusHandler);
            }
            catch { }

            Thread watchThread = new Thread(WatchLoop);
            watchThread.IsBackground = true;
            watchThread.SetApartmentState(ApartmentState.MTA);
            watchThread.Start();

            Dictionary<string, object> ready = new Dictionary<string, object>();
            ready["type"] = "ready";
            ready["pid"] = _ownPid;
            ready["mode"] = "focused_phone_only";
            ready["readonly"] = true;
            Emit(ready);

            try
            {
                string line;
                while (_running && (line = Console.ReadLine()) != null)
                {
                    if (line.Trim().Length == 0) continue;
                    Dictionary<string, object> cmd = MiniJson.ParseObject(line);
                    if (cmd == null) continue;
                    string name = MiniJson.GetString(cmd, "cmd", "");
                    if (name == "shutdown")
                    {
                        _running = false;
                        _focusSignal.Set();
                    }
                    else if (name == "ping")
                    {
                        long nowMs = UnixMs();
                        long ageMs = nowMs - Interlocked.Read(ref _lastWatchTickUtcMs);
                        if (ageMs < 0) ageMs = 0;
                        Dictionary<string, object> pong = new Dictionary<string, object>();
                        pong["type"] = "pong";
                        pong["ts"] = nowMs;
                        pong["watchAgeMs"] = ageMs;
                        Emit(pong);
                    }
                    else if (name == "set_paused")
                    {
                        bool nextPaused = MiniJson.GetBool(cmd, "paused", false);
                        _paused = nextPaused;
                        if (nextPaused)
                        {
                            _resetRequested = true;
                        }
                        _focusSignal.Set();
                    }
                    else if (name == "reset_sig")
                    {
                        _resetRequested = true;
                        _focusSignal.Set();
                    }
                }
            }
            catch (Exception ex)
            {
                Dictionary<string, object> err = new Dictionary<string, object>();
                err["type"] = "error";
                err["code"] = "stdin_error";
                err["message"] = ex.Message;
                Emit(err);
            }
            finally
            {
                _running = false;
                _focusSignal.Set();
                try { Automation.RemoveAllEventHandlers(); } catch { }
            }
        }

        private static void OnFocusChanged(object sender, AutomationFocusChangedEventArgs e)
        {
            // Never perform heavy cross-process UIA calls inside the event callback.
            try { _focusSignal.Set(); } catch { }
        }

        private static void Emit(Dictionary<string, object> msg)
        {
            string line = MiniJson.Serialize(msg);
            lock (_stdoutLock)
            {
                try
                {
                    Console.WriteLine(line);
                    Console.Out.Flush();
                }
                catch
                {
                    _running = false;
                }
            }
        }

        private static long UnixMs()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        }

        private static string GetProcessName(int pid, bool forceRefresh)
        {
            DateTime now = DateTime.UtcNow;
            if (!forceRefresh)
            {
                lock (_procCache)
                {
                    CachedProc cached;
                    if (_procCache.TryGetValue(pid, out cached) && cached.ExpiresUtc > now)
                    {
                        return cached.Name;
                    }
                }
            }

            string name = "";
            try
            {
                using (Process p = Process.GetProcessById(pid))
                {
                    name = (p.ProcessName + ".exe").ToLowerInvariant();
                }
            }
            catch
            {
                lock (_procCache) { _procCache.Remove(pid); }
                return "";
            }

            lock (_procCache)
            {
                if (_procCache.Count > 256) _procCache.Clear();
                CachedProc entry = new CachedProc();
                entry.Name = name;
                entry.ExpiresUtc = now.AddSeconds(2);
                _procCache[pid] = entry;
            }
            return name;
        }

        private static string ShortControlType(AutomationElement el)
        {
            try
            {
                ControlType ct = el.Current.ControlType;
                if (ct == null) return "";
                string pn = ct.ProgrammaticName ?? "";
                int dot = pn.LastIndexOf('.');
                return dot >= 0 ? pn.Substring(dot + 1) : pn;
            }
            catch
            {
                return "";
            }
        }

        private static string TruncateHead(string s, int maxLen)
        {
            if (string.IsNullOrEmpty(s) || s.Length <= maxLen) return s ?? "";
            int end = maxLen;
            if (end > 0 && char.IsHighSurrogate(s[end - 1])) end--;
            return s.Substring(0, end);
        }

        private static string TruncateTail(string s, int maxLen)
        {
            if (s == null) return "";
            if (s.Length <= maxLen) return s;
            int start = s.Length - maxLen;
            if (char.IsLowSurrogate(s[start]) && start + 1 < s.Length) start++;
            return s.Substring(start);
        }

        private static bool IsBlockedWindowTitle(string proc, string title)
        {
            if (string.IsNullOrEmpty(title)) return false;
            string low = title.Trim().ToLowerInvariant();
            if (low.Length == 0) return false;

            for (int i = 0; i < _blockedTitleSubstrings.Length; i++)
            {
                if (low.Contains(_blockedTitleSubstrings[i])) return true;
            }

            if (_browserProcs.Contains(proc))
            {
                if (_ownBrowserTitleRe.IsMatch(low)) return true;
            }
            else
            {
                if (low.Contains("anedisplay") || low.Contains("anesolutions") || low.Contains("fieldmirror, by mraya")) return true;
            }
            return false;
        }

        private static bool IsBrowserAddressBar(string proc, string automationId, string elemName)
        {
            if (!_browserProcs.Contains(proc)) return false;
            if (automationId == "view_1012" || automationId == "addressEditBox" || automationId == "urlbar-input")
                return true;
            string low = PhoneFilter.CleanText(elemName).ToLowerInvariant();
            if (low.Contains("barre d'adresse") ||
                low.Contains("address and search bar") ||
                low.Contains("search with google") ||
                low.Contains("search or enter address") ||
                low.Contains("rechercher sur google") ||
                low.Contains("rechercher ou saisir une adresse") ||
                low.Contains("rechercher avec") ||
                low.Contains("find in page") ||
                low.Contains("rechercher dans la page") ||
                low.Contains("شريط العنوان") ||
                low.Contains("البحث أو إدخال عنوان"))
                return true;
            return false;
        }

        private static bool IsSensitiveField(string automationId, string elemName)
        {
            string combined = PhoneFilter.CleanText((automationId ?? "") + " " + (elemName ?? "")).ToLowerInvariant();
            if (combined.Length == 0) return false;

            for (int i = 0; i < _secretSubstrings.Length; i++)
            {
                if (combined.Contains(_secretSubstrings[i])) return true;
            }
            if (_secretWordRe.IsMatch(combined)) return true;

            if (_nonPhoneWordRe.IsMatch(combined) && !_phoneHintRe.IsMatch(combined))
                return true;

            return false;
        }

        private static string BuildFieldKey(int pid, IntPtr fgHwnd, string ct, string aid, AutomationElement el)
        {
            string safeAid = TruncateHead(PhoneFilter.CleanText(aid ?? ""), 80);
            string rid = "";
            try
            {
                int[] arr = el.GetRuntimeId();
                if (arr != null && arr.Length > 0)
                {
                    StringBuilder sb = new StringBuilder();
                    for (int i = 0; i < arr.Length && sb.Length < 120; i++)
                    {
                        if (i > 0) sb.Append('.');
                        sb.Append(arr[i].ToString(CultureInfo.InvariantCulture));
                    }
                    rid = sb.ToString();
                }
            }
            catch { }
            return TruncateHead(
                pid.ToString(CultureInfo.InvariantCulture) + ":" +
                fgHwnd.ToInt64().ToString("X", CultureInfo.InvariantCulture) + ":" +
                ct + ":" + safeAid + ":" + rid,
                250);
        }

        private static bool CheckIsPassword(AutomationElement el)
        {
            try { return el.Current.IsPassword; }
            catch { return true; }
        }

        private static bool IsTextControlType(string ct)
        {
            return ct == "Edit" || ct == "ComboBox" || ct == "Spinner" || ct == "DataItem";
        }

        private static bool IsMultilineNativeEdit(AutomationElement el, string ct)
        {
            if (ct != "Edit") return false;
            try
            {
                int hwndVal = el.Current.NativeWindowHandle;
                if (hwndVal == 0) return false;
                string cls = el.Current.ClassName ?? "";
                if (!cls.Equals("Edit", StringComparison.OrdinalIgnoreCase) &&
                    !cls.StartsWith("RichEdit", StringComparison.OrdinalIgnoreCase))
                    return false;
                int style = NativeMethods.GetWindowLong(new IntPtr(hwndVal), NativeMethods.GWL_STYLE);
                return (style & NativeMethods.ES_MULTILINE) != 0;
            }
            catch
            {
                return false;
            }
        }

        private static bool HasInternalLineBreak(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return false;
            string trimmed = raw.Trim('\r', '\n');
            return trimmed.IndexOf('\r') >= 0 || trimmed.IndexOf('\n') >= 0;
        }

        private static string ReadElementValue(AutomationElement el, string ct, out bool isEditable)
        {
            isEditable = true;
            object pat;

            // 1. ValuePattern (single-line inputs, combos, spinners, Excel cells)
            try
            {
                if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pat))
                {
                    ValuePattern vp = (ValuePattern)pat;
                    bool ro = false;
                    try { ro = vp.Current.IsReadOnly; } catch { }
                    if (ro && ct == "Edit")
                    {
                        isEditable = false;
                        return null;
                    }
                    string raw = vp.Current.Value ?? "";
                    if (HasInternalLineBreak(raw)) return null;
                    string v = PhoneFilter.CleanText(raw);
                    if (!string.IsNullOrEmpty(v)) return TruncateTail(v.Trim(), 512);
                    // Empty ValuePattern on Edit means truly empty input.
                    if (ct == "Edit") return "";
                }
            }
            catch { }

            // 2. RangeValuePattern (numeric spinner)
            if (ct == "Spinner")
            {
                try
                {
                    if (el.TryGetCurrentPattern(RangeValuePattern.Pattern, out pat))
                    {
                        return ((RangeValuePattern)pat).Current.Value.ToString(CultureInfo.InvariantCulture);
                    }
                }
                catch { }
            }

            // 3. For spreadsheet DataItem cells only, fallback to Name
            if (ct == "DataItem")
            {
                try
                {
                    string rawNm = el.Current.Name ?? "";
                    if (HasInternalLineBreak(rawNm)) return null;
                    string nm = PhoneFilter.CleanText(rawNm).Trim();
                    if (!string.IsNullOrEmpty(nm)) return TruncateTail(nm, 256);
                }
                catch { }
            }

            return "";
        }

        private static bool SafeReadPhone(
            AutomationElement el,
            string proc,
            string title,
            string ct,
            string aid,
            string elemName,
            out string phoneCandidate,
            out bool isEditable)
        {
            phoneCandidate = null;
            isEditable = true;
            if (el == null) return false;
            if (CheckIsPassword(el)) return false;
            if (IsBlockedWindowTitle(proc, title)) return false;
            if (IsBrowserAddressBar(proc, aid, elemName)) return false;
            if (IsSensitiveField(aid, elemName)) return false;
            if (IsMultilineNativeEdit(el, ct)) return false;

            try
            {
                if (!el.Current.IsEnabled || el.Current.IsOffscreen) return false;
            }
            catch { return false; }

            string rawVal = ReadElementValue(el, ct, out isEditable);
            if (rawVal == null) return false;

            // TOCTOU guard: re-verify IsPassword AFTER reading the value.
            if (CheckIsPassword(el)) return false;

            phoneCandidate = PhoneFilter.ExtractCandidate(rawVal);
            return true;
        }

        private static void WatchLoop()
        {
            while (_running)
            {
                try
                {
                    Interlocked.Exchange(ref _lastWatchTickUtcMs, UnixMs());
                    if (_resetRequested)
                    {
                        _resetRequested = false;
                        lock (_sigLock)
                        {
                            _lastSig = "";
                            _lastPhoneFieldKey = "";
                        }
                        _lastFgHwnd = IntPtr.Zero;
                        _lastPid = 0;
                        _activeEl = null;
                        _blurCandidate = null;
                    }

                    int waitMs = PollIntervalMs;
                    if (!_paused)
                    {
                        TickFocus();
                        ProcessDeferredBlurCheck();
                        BlurredCandidate bc = _blurCandidate;
                        if (bc != null)
                        {
                            double remMs = (bc.NextCheckUtc - DateTime.UtcNow).TotalMilliseconds;
                            int rem = (int)Math.Ceiling(remMs);
                            if (rem < 10) rem = 10;
                            if (rem < waitMs) waitMs = rem;
                        }
                    }
                    _focusSignal.WaitOne(waitMs);
                }
                catch
                {
                    Thread.Sleep(120);
                }
            }
        }

        private static void ProcessDeferredBlurCheck()
        {
            BlurredCandidate bc = _blurCandidate;
            if (bc == null) return;
            DateTime now = DateTime.UtcNow;
            if (now < bc.NextCheckUtc) return;

            string proc = GetProcessName(bc.Pid, false);
            if (proc.Length == 0 || _blockedProcs.Contains(proc))
            {
                _blurCandidate = null;
                return;
            }

            string candidate;
            bool isEditable;
            if (SafeReadPhone(bc.Element, proc, bc.Title, bc.Ct, bc.Aid, bc.ElemName, out candidate, out isEditable))
            {
                if (!string.IsNullOrEmpty(candidate) && candidate != bc.LastPhone)
                {
                    bc.LastPhone = candidate;
                    EmitPhone(bc.FieldKey, proc, bc.Ct, candidate, isEditable, true);
                }
            }

            bc.ChecksDone++;
            if (bc.ChecksDone >= 2)
            {
                _blurCandidate = null;
            }
            else
            {
                bc.NextCheckUtc = now.AddMilliseconds(110);
            }
        }

        private static void FlushBlurOnFocusChange(BlurredCandidate prev, bool newFieldHasPhone)
        {
            if (prev == null || prev.Element == null || newFieldHasPhone)
            {
                _blurCandidate = null;
                return;
            }

            string proc = GetProcessName(prev.Pid, true);
            if (proc.Length == 0 || _blockedProcs.Contains(proc))
            {
                _blurCandidate = null;
                return;
            }

            string candidate;
            bool isEditable;
            if (!SafeReadPhone(prev.Element, proc, prev.Title, prev.Ct, prev.Aid, prev.ElemName, out candidate, out isEditable))
                return;

            // Ignore empty "" on blur so auto-submit forms clearing the field don't wipe the display.
            if (!string.IsNullOrEmpty(candidate) && candidate != prev.LastPhone)
            {
                prev.LastPhone = candidate;
                EmitPhone(prev.FieldKey, proc, prev.Ct, candidate, isEditable, true);
            }

            // Schedule deferred re-reads when the newly focused field is NOT already a phone number,
            // catching async JS frameworks (React/Vue/masking) that flush the last digit slightly after .focus().
            BlurredCandidate bc = new BlurredCandidate();
            bc.Element = prev.Element;
            bc.FgHwnd = prev.FgHwnd;
            bc.Pid = prev.Pid;
            bc.Proc = proc;
            bc.Title = prev.Title;
            bc.Ct = prev.Ct;
            bc.Aid = prev.Aid;
            bc.ElemName = prev.ElemName;
            bc.FieldKey = prev.FieldKey;
            bc.LastPhone = prev.LastPhone;
            bc.ChecksDone = 0;
            bc.NextCheckUtc = DateTime.UtcNow.AddMilliseconds(65);
            _blurCandidate = bc;
        }

        private static void TickFocus()
        {
            IntPtr fg = NativeMethods.GetForegroundWindow();
            AutomationElement el = null;
            try { el = AutomationElement.FocusedElement; } catch { }

            string ct = el != null ? ShortControlType(el) : "";

            // Read-only fallback via GetGUIThreadInfo(hwndFocus) ONLY for Edit/ComboBox/Spinner,
            // NEVER Document (prevents reading the entire browser page when clicking a button).
            if ((el == null || !IsTextControlType(ct)) && fg != IntPtr.Zero)
            {
                try
                {
                    uint fgPid = 0;
                    uint tid = NativeMethods.GetWindowThreadProcessId(fg, out fgPid);
                    if (tid != 0 && (int)fgPid != _ownPid)
                    {
                        NativeMethods.GUITHREADINFO gti = new NativeMethods.GUITHREADINFO();
                        gti.cbSize = Marshal.SizeOf(typeof(NativeMethods.GUITHREADINFO));
                        if (NativeMethods.GetGUIThreadInfo(tid, ref gti) && gti.hwndFocus != IntPtr.Zero)
                        {
                            AutomationElement guiEl = AutomationElement.FromHandle(gti.hwndFocus);
                            if (guiEl != null)
                            {
                                string guiCt = ShortControlType(guiEl);
                                if (guiCt == "Edit" || guiCt == "ComboBox" || guiCt == "Spinner")
                                {
                                    el = guiEl;
                                    ct = guiCt;
                                }
                            }
                        }
                    }
                }
                catch { }
            }

            if (el == null)
            {
                _lastFgHwnd = IntPtr.Zero;
                _lastPid = 0;
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }

            int pid = 0;
            try { pid = el.Current.ProcessId; }
            catch
            {
                _lastFgHwnd = IntPtr.Zero;
                _lastPid = 0;
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }
            if (pid <= 0 || pid == _ownPid)
            {
                _lastFgHwnd = IntPtr.Zero;
                _lastPid = 0;
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }

            bool fgOrPidChanged = (fg != _lastFgHwnd || pid != _lastPid);
            string proc = GetProcessName(pid, fgOrPidChanged);
            if (proc.Length == 0)
            {
                _lastFgHwnd = IntPtr.Zero;
                _lastPid = 0;
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }
            _lastFgHwnd = fg;
            _lastPid = pid;
            if (_blockedProcs.Contains(proc))
            {
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }

            string title = fg != IntPtr.Zero ? NativeMethods.GetWindowTitle(fg) : "";
            if (IsBlockedWindowTitle(proc, title))
            {
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }

            if (CheckIsPassword(el) || !IsTextControlType(ct))
            {
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }

            string aid = "";
            string elemName = "";
            try { aid = el.Current.AutomationId ?? ""; } catch { }
            try { elemName = el.Current.Name ?? ""; } catch { }
            if (IsBrowserAddressBar(proc, aid, elemName) || IsSensitiveField(aid, elemName))
            {
                if (_activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }

            string fieldKey = BuildFieldKey(pid, fg, ct, aid, el);
            bool focusChanged = (_activeEl == null || fieldKey != _activeEl.FieldKey);

            string phoneCandidate;
            bool isEditable;
            if (!SafeReadPhone(el, proc, title, ct, aid, elemName, out phoneCandidate, out isEditable))
            {
                if (focusChanged && _activeEl != null)
                {
                    FlushBlurOnFocusChange(_activeEl, false);
                    _activeEl = null;
                }
                return;
            }

            bool newFieldHasPhone = !string.IsNullOrEmpty(phoneCandidate);

            if (focusChanged && _activeEl != null)
            {
                FlushBlurOnFocusChange(_activeEl, newFieldHasPhone);
            }

            BlurredCandidate cur = new BlurredCandidate();
            cur.Element = el;
            cur.FgHwnd = fg;
            cur.Pid = pid;
            cur.Proc = proc;
            cur.Title = title;
            cur.Ct = ct; 
            cur.Aid = aid;
            cur.ElemName = elemName;
            cur.FieldKey = fieldKey;
            cur.LastPhone = newFieldHasPhone ? phoneCandidate : "";
            _activeEl = cur;

            if (phoneCandidate == null)
            {
                // Non-phone field: emit nothing so raw text never leaves FieldBridge.exe.
                return;
            }

            if (phoneCandidate.Length == 0)
            {
                // Only emit empty clear when the operator actually emptied the last mirrored phone field.
                if (fieldKey.Length > 0 && fieldKey == _lastPhoneFieldKey)
                {
                    EmitClear(fieldKey, proc, ct);
                }
                return;
            }

            _blurCandidate = null;
            EmitPhone(fieldKey, proc, ct, phoneCandidate, isEditable, false);
        }

        private static void EmitPhone(string fieldKey, string proc, string ct, string phone, bool isEditable, bool fromBlur)
        {
            string sig = fieldKey + "|0|" + (isEditable ? "1" : "0") + "|" + phone;
            lock (_sigLock)
            {
                if (sig == _lastSig) return;
                _lastSig = sig;
                _lastPhoneFieldKey = fieldKey;
            }

            Dictionary<string, object> msg = new Dictionary<string, object>();
            msg["type"] = "focus_value";
            msg["fieldKey"] = fieldKey;
            msg["process"] = proc;
            msg["controlType"] = ct;
            msg["value"] = phone;
            msg["isPassword"] = false;
            msg["isEditable"] = isEditable;
            msg["fromBlur"] = fromBlur;
            msg["ts"] = UnixMs();
            Emit(msg);
        }

        private static void EmitClear(string fieldKey, string proc, string ct)
        {
            string sig = fieldKey + "|CLEAR";
            lock (_sigLock)
            {
                if (sig == _lastSig) return;
                _lastSig = sig;
                _lastPhoneFieldKey = "";
            }

            Dictionary<string, object> msg = new Dictionary<string, object>();
            msg["type"] = "focus_value";
            msg["fieldKey"] = fieldKey;
            msg["process"] = proc;
            msg["controlType"] = ct;
            msg["value"] = "";
            msg["isPassword"] = false;
            msg["isEditable"] = true;
            msg["fromBlur"] = false;
            msg["ts"] = UnixMs();
            Emit(msg);
        }
    }
}
