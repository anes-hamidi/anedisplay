<div align="center" dir="rtl">

# AneDisplay

**حوّل أي هاتف قديم إلى شاشة عميل ذكية، شريط إعلانات، وكاميرا مراقبة للكونتوار — بدون إنترنت وبدون اشتراكات.**

*أداة مفتوحة المصدر (MIT) وخفيفة للويندوز من **AneSolutions**.*

[العربية](#-ما-هو-anedisplay) · [Français](#-français) · [English](#-english) · [التحميل / Releases](https://github.com/anes-hamidi/anedisplay/releases/latest) · [الأمان والخصوصية](SECURITY.md)

</div>

---

<div dir="rtl">

## 🚀 ما هو AneDisplay؟

**AneDisplay** تطبيق ويندوز خفيف يعمل في الخلفية (أيقونة قرب الساعة + شريط مصغر عائم) ويربط حاسوب المحل بهاتف أو جهاز لوحي عبر شبكة Wi-Fi المحلية بواسطة رمز QR فقط.

مُصمّم خصيصاً لمحلات **الفليكسي / تعبئة الرصيد** (موبيليس، جيزي، أوريدو، اتصالات الجزائر)، الصيدليات، والمتاجر الصغيرة:

- **عرض تلقائي لرقم الهاتف:** بمجرد كتابة الرقم في أي برنامج ويندوز (متصفح، بوابة متعامل، **AneBusiness**، إلخ) يظهر بخط عملاق وواضح للعميل مع تحديد المتعامل. **لا يحتاج أي تكامل أو API.**
- **إعلانات تلقائية (صور وفيديو):** تعرض ملء الشاشة عند السكون، وكشريط سفلي أنيق عند ظهور الرقم.
- **كاميرا مراقبة بالذكاء المحلي:** تستخدم نفس الهاتف للبث المباشر وتسجيل الحركة محلياً (فيديو فقط بدون صوت) مع نقطة حمراء صامتة على الشريط المصغر.
- **خصوصية كاملة 100% محلياً:** يعمل بدون سحابة وبدون تتبع (Zero Telemetry)، ويتجاهل حقول كلمات المرور والنصوص العادية تلقائياً.
- **شريط مصغر خفيف وعملي:** إيقاف مؤقت، قفل الشاشة، **QR** مع دليل ربط من 3 خطوات واختيار بطاقة الشبكة، **إعلانات**، **كاميرا** (مع زر تثبيت Pin)، و**إعدادات** بالعربية والفرنسية والإنجليزية (داكن / فاتح).

### التثبيت والتحقق (Windows 10/11)

1. حمّل `AneDisplaySetup.exe` من [أحدث إصدار على GitHub](https://github.com/anes-hamidi/anedisplay/releases/latest) (أو من صفحة التحميل).
2. *(اختياري ومُوصى به)* تحقق من بصمة الملف `SHA256SUMS.txt`:
   ```powershell
   Get-FileHash .\AneDisplaySetup.exe -Algorithm SHA256
   ```
3. **ملاحظة Windows SmartScreen:** بما أن المشروع مفتوح المصدر ومجاني (قبل اكتمال توقيع الشهادة المجانية)، قد تظهر رسالة *"Windows protected your PC"*. اضغط **More info ← Run anyway** للمتابعة بعد التحقق من المصدر وبصمة SHA-256.
4. عند مسح رمز QR بالهاتف لأول مرة، ستظهر رسالة تحذير شهادة محلية HTTPS: اضغط **إعدادات متقدمة ← متابعة** مرة واحدة فقط.

### تشغيل من المصدر (للمطورين)

```powershell
# بناء وتشغيل الشريط المصغر الأصلي (بدون نافذة سطر أوامر)
.\bar\build_bar.ps1
.\bar\AneDisplayBar.exe

# أو تشغيل الخادم في وضع التطوير
.\start.ps1

# الاختبارات
python -m unittest discover -s tests -v

# بناء ملف التثبيت + ملف بصمة SHA256SUMS.txt
.\packaging\build_installer.ps1
```

</div>

---

## 🇫🇷 Français

**AneDisplay** transforme un ancien smartphone ou tablette en **écran client, bandeau publicitaire et caméra de comptoir à détection de mouvement** — 100% local (Wi-Fi/LAN + QR), sans cloud et sans abonnement.

- **Miroir de numéro zéro-intégration :** lit automatiquement en lecture seule le numéro saisi dans n'importe quelle application Windows (portails opérateurs Mobilis/Djezzy/Ooredoo/Algérie Télécom, navigateur, **AneBusiness**…).
- **Annonces automatiques (images & vidéos) :** plein écran au repos, bandeau bas lorsqu'un numéro est affiché.
- **Caméra de comptoir intégrée :** flux en direct WebRTC + enregistrement des mouvements en local (vidéo seule, sans audio).
- **Confidentialité totale :** 0 télémétrie, blocage local des mots de passe et textes hors numéro, admin strictement limité à `127.0.0.1`, PIN haché PBKDF2-HMAC-SHA256.
- **Mini-barre Windows légère + icône dans la zone de notification :** Pause, Verrouiller, **QR** (sélecteur IP + guide 3 étapes), **Ads**, **Caméra** (bouton **Pin**), **Réglages** (AR/FR/EN, sombre/clair, démarrage Windows, vérification manuelle des mises à jour).

**SmartScreen :** avant l'obtention d'une signature OSS gratuite (SignPath / Azure Trusted Signing), Windows peut afficher un avertissement sur l'installeur non signé. Vérifiez toujours `SHA256SUMS.txt` puis cliquez sur *Informations complémentaires → Exécuter quand même*.

---

## 🇬🇧 English

**AneDisplay** turns any spare phone or tablet over local Wi-Fi into a **customer-facing number display, idle ads carousel, and motion-detection counter camera** — free, MIT-licensed, offline-first, and zero telemetry.

### Why AneDisplay?

- **POS-independent live mirroring:** Read-only Windows UI Automation (`FieldBridge.cs`) mirrors typed phone numbers from *any* Windows app or carrier portal without APIs or plugins.
- **Built-in ads carousel:** Full screen when idle, sleek bottom banner while showing a number (images & videos, drag-and-drop reorder).
- **Integrated motion camera:** Reuses the same counter phone for live WebRTC preview on PC and local motion-triggered clips (video only, no audio).
- **Native lightweight Windows shell:** System tray icon + always-on-top mini-toolbar (`AneDisplayBar.exe`, ~83 KB, built with Windows' built-in `csc.exe`) with on-demand WebView2 popouts that dispose on close.
- **Privacy by design:** No cloud, no analytics, no keyboard hooks, no screen capture. Admin/panel routes are loopback-only with CSRF & strict CSP. Update checks are strictly opt-in.

### Download & Verify

Download `AneDisplaySetup.exe` from [GitHub Releases](https://github.com/anes-hamidi/anedisplay/releases/latest) and verify its SHA-256 hash against `SHA256SUMS.txt`:

```powershell
Get-FileHash .\AneDisplaySetup.exe -Algorithm SHA256
```

### Repository Layout

- `bar/` — Native C# Windows tray & floating mini-toolbar (`AneDisplayBar.cs`)
- `bridge/` — Read-only C# UI Automation focused-field watcher (`FieldBridge.cs`)
- `server/` — Local HTTPS/WebSocket backend (`aiohttp`, `cryptography`)
- `web/` — Phone PWA (`display.*`), compact popouts (`panel.*`), and legacy fallback (`admin.*`)
- `packaging/` — PyInstaller spec, Inno Setup installer, build & checksum script
- `site/` — Static AR/FR/EN download landing page (ready for GitHub Pages / custom domain)

### License

Released under the [MIT License](LICENSE) by **AneSolutions (Anes Hamidi)**.
