(function () {
  "use strict";

  const I18N = {
    ar: {
      title: "AneDisplay — شاشة العميل، الإعلانات وكاميرا الكونتوار | AneSolutions",
      by: "من AneSolutions",
      navFeatures: "المميزات",
      navSetup: "التثبيت",
      navPrivacy: "الخصوصية",
      badge: "مجاني ومفتوح المصدر (MIT) · يعمل محلياً 100%",
      heroTitle: "حوّل أي هاتف قديم إلى شاشة عميل وكاميرا للكونتوار",
      heroSub: "اكتب رقم الهاتف مرة واحدة في أي برنامج ويندوز — يراه عميلك فوراً بخط عملاق مع المتعامل، بالإضافة إلى شريط إعلانات تلقائي وكاميرا كشف حركة محلية بدون سحابة ولا اشتراكات.",
      ctaDownload: "تحميل لنظام Windows",
      ctaGithub: "الكود المصدري على GitHub",
      heroMeta: "Windows 10 / 11 (64-bit) · ملف تثبيت واحد (~19 MB) · بدون إنشاء حساب · بدون إعلانات",
      copy: "نسخ",
      copied: "تم النسخ",
      mockAd: "عرض خاص اليوم · إعلان تلقائي",
      featTitle: "ثلاث أدوات في هاتف واحد — بدون أي تعقيد",
      f1Title: "عرض تلقائي للأرقام",
      f1Desc: "يقرأ رقم الهاتف المكتوب في أي برنامج ويندوز أو متصفح (بوابات موبيليس، جيزي، أوريدو، اتصالات الجزائر، AneBusiness) ويعرضه بوضوح للزبون للتأكد قبل الإرسال.",
      f2Title: "إعلانات وعروض تلقائية",
      f2Desc: "أضف صورك أو فيديوهاتك القصيرة بسهولة. تعمل بملء الشاشة عندما يكون الكونتوار فارغاً، وتتحول إلى شريط سفلي أنيق بمجرد ظهور رقم هاتف.",
      f3Title: "كاميرا كشف حركة محلية",
      f3Desc: "شاهد البث المباشر على حاسوبك وسجّل المقاطع تلقائياً عند الحركة (فيديو فقط بدون صوت) مع نقطة حمراء صامتة على الشريط المصغر.",
      cmpTitle: "لماذا AneDisplay مختلف؟",
      cmpColFeature: "الميزة",
      cmpColPos: "شاشات أنظمة POS",
      cmpColMirror: "برامج مشاركة الشاشة",
      cmpColSaas: "منصات الإعلانات / الكاميرا",
      cmpR1: "يعمل مع أي برنامج ويندوز (بدون API)",
      cmpR2: "تنسيق واضح لأرقام الفليكسي والهاتف",
      cmpR3: "إعلانات تلقائية عند السكون",
      cmpR4: "كاميرا كشف حركة على نفس الهاتف",
      cmpR5: "يعمل بدون إنترنت وبسعر 0 دج",
      cmpRaw: "صورة الشاشة كاملة",
      cmpSeparate: "منفصلة",
      cmpLocked: "مقيد بنظامهم",
      cmpPaidBiz: "مدفوع للتجاري",
      cmpSub: "اشتراك شهري",
      cmpFree: "مجاني / MIT",
      setupTitle: "ابدأ خلال دقيقة واحدة",
      s1Title: "ثبّت البرنامج على الويندوز",
      s1Desc: "شغّل AneDisplaySetup.exe. يفتح مباشرة كأيقونة قرب الساعة وشريط مصغر خفيف بدون نافذة سوداء ولا متصفح.",
      s2Title: "امسح رمز QR بالهاتف",
      s2Desc: "تأكد أن الهاتف على نفس شبكة Wi-Fi، اضغط زر QR في الشريط المصغر وامسح الرمز. لمرة واحدة فقط: إعدادات متقدمة ← متابعة.",
      s3Title: "اكتب الرقم كالمعتاد",
      s3Desc: "استخدم برنامجك المعتاد بشكل طبيعي — يظهر الرقم فوراً على الهاتف. يمكنك إضافة إعلانات أو تفعيل الكاميرا من نفس الشريط.",
      ssTitle: "ملاحظة Windows SmartScreen والتحقق من الملف",
      ssDesc: "لأن AneDisplay مشروع مفتوح المصدر ومجاني (والتوقيع الرقمي المجاني قيد الإعداد)، قد يعرض ويندوز رسالة \"Windows protected your PC\". يمكنك مراجعة الكود المصدري والتحقق من بصمة الملف قبل التشغيل ثم الضغط على More info ← Run anyway.",
      privTitle: "مصمم لخصوصية وأمان محلك",
      p1Title: "قراءة فقط · Zero Telemetry",
      p1Desc: "لا يلتقط الشاشة، لا يراقب لوحة المفاتيح، ولا يرسل أي بيانات للإنترنت. يتجاهل حقول كلمات المرور، الملاحظات، والرسائل النصية محلياً داخل FieldBridge.cs.",
      p2Title: "شبكة محلية مشفّرة ومحمية",
      p2Desc: "لوحة التحكم تعمل حصرياً على 127.0.0.1 مع حماية CSRF وCSP صارم، وتشفير HTTPS محلي مع رمز PIN اختياري مشفّر بـ PBKDF2-HMAC-SHA256.",
      footerCopy: "AneSolutions · أدوات صغيرة وخفيفة لنقاط البيع المزدحمة.",
      lnkReleases: "الإصدارات",
      lnkSecurity: "الأمان",
      lnkIssues: "الإبلاغ عن مشكلة",
    },
    fr: {
      title: "AneDisplay — Écran client, annonces & caméra de comptoir | AneSolutions",
      by: "par AneSolutions",
      navFeatures: "Fonctions",
      navSetup: "Installation",
      navPrivacy: "Confidentialité",
      badge: "Gratuit & Open Source (MIT) · 100% local",
      heroTitle: "Transformez un ancien téléphone en écran client et caméra de comptoir",
      heroSub: "Tapez un numéro dans n'importe quel logiciel Windows : votre client le voit instantanément en grand avec l'opérateur, avec bandeau d'annonces et caméra de mouvement locale sans cloud ni abonnement.",
      ctaDownload: "Télécharger pour Windows",
      ctaGithub: "Code source sur GitHub",
      heroMeta: "Windows 10 / 11 (64-bit) · Installeur unique (~19 MB) · Sans compte · Sans pub",
      copy: "Copier",
      copied: "Copié",
      mockAd: "Offre du jour · Annonce auto",
      featTitle: "Trois outils sur un seul téléphone — sans complexité",
      f1Title: "Miroir automatique des numéros",
      f1Desc: "Lit en lecture seule les numéros saisis dans n'importe quel logiciel ou navigateur Windows (Mobilis, Djezzy, Ooredoo, Algérie Télécom, AneBusiness) pour vérification client.",
      f2Title: "Annonces & promos automatiques",
      f2Desc: "Ajoutez vos images ou courtes vidéos. Plein écran au repos, bandeau bas élégant dès qu'un numéro est affiché.",
      f3Title: "Caméra de mouvement locale",
      f3Desc: "Flux vidéo en direct sur PC et enregistrement local sur détection de mouvement (vidéo seule, sans audio) avec voyant rouge discret.",
      cmpTitle: "Pourquoi AneDisplay est différent ?",
      cmpColFeature: "Fonction",
      cmpColPos: "Écrans POS",
      cmpColMirror: "Partage d'écran LAN",
      cmpColSaas: "Affichage / Caméra SaaS",
      cmpR1: "Fonctionne avec tout logiciel Windows (sans API)",
      cmpR2: "Affichage clair pour numéros flexy / recharge",
      cmpR3: "Annonces automatiques au repos",
      cmpR4: "Caméra de mouvement sur le même téléphone",
      cmpR5: "Hors-ligne & 0 DA",
      cmpRaw: "Écran complet brut",
      cmpSeparate: "Séparée",
      cmpLocked: "Lié à leur POS",
      cmpPaidBiz: "Payant en pro",
      cmpSub: "Abonnement mensuel",
      cmpFree: "Gratuit / MIT",
      setupTitle: "Prêt en une minute",
      s1Title: "Installez sur Windows",
      s1Desc: "Lancez AneDisplaySetup.exe. Il démarre en icône de zone de notification et mini-barre flottante légère — sans console ni navigateur.",
      s2Title: "Scannez le QR code",
      s2Desc: "Connectez le téléphone au même Wi-Fi, cliquez sur QR dans la mini-barre et scannez. Une seule fois : Avancé → Continuer.",
      s3Title: "Tapez comme d'habitude",
      s3Desc: "Continuez à travailler dans votre outil habituel : le numéro apparaît immédiatement côté client.",
      ssTitle: "Note Windows SmartScreen & vérification SHA-256",
      ssDesc: "Comme AneDisplay est open-source et gratuit (signature OSS gratuite en cours), Windows peut afficher \"Windows protected your PC\". Vérifiez la source et le hash SHA-256 puis cliquez sur More info → Run anyway.",
      privTitle: "Conçu pour la confidentialité de votre comptoir",
      p1Title: "Lecture seule · Zéro télémétrie",
      p1Desc: "Aucune capture d'écran, aucun hook clavier, aucun envoi cloud. Les mots de passe, notes et textes hors numéro sont bloqués localement dans FieldBridge.cs.",
      p2Title: "Réseau local chiffré & protégé",
      p2Desc: "Interface admin strictement limitée à 127.0.0.1 avec CSRF/CSP strict, HTTPS local et PIN optionnel haché PBKDF2-HMAC-SHA256.",
      footerCopy: "AneSolutions · De petits outils légers pour les comptoirs occupés.",
      lnkReleases: "Versions",
      lnkSecurity: "Sécurité",
      lnkIssues: "Signaler un bug",
    },
    en: {
      title: "AneDisplay — Customer Display, Ads & Counter Camera | AneSolutions",
      by: "by AneSolutions",
      navFeatures: "Features",
      navSetup: "Setup",
      navPrivacy: "Privacy",
      badge: "Free & Open Source (MIT) · 100% Local",
      heroTitle: "Turn any spare phone into a customer display and counter camera",
      heroSub: "Type a phone number once in any Windows app — your customer sees it instantly in giant type with carrier branding, plus an automatic idle ads carousel and local motion camera with zero cloud or subscriptions.",
      ctaDownload: "Download for Windows",
      ctaGithub: "View source on GitHub",
      heroMeta: "Windows 10 / 11 (64-bit) · Single installer (~19 MB) · No account · No ads",
      copy: "Copy",
      copied: "Copied",
      mockAd: "Today's promo · Auto banner",
      featTitle: "Three counter tools on one phone — zero hassle",
      f1Title: "Zero-integration number mirror",
      f1Desc: "Reads typed phone numbers read-only from any Windows app or browser (Mobilis, Djezzy, Ooredoo, Algérie Télécom, AneBusiness) so customers can confirm before you send.",
      f2Title: "Automatic ads carousel",
      f2Desc: "Upload images or short videos. Full screen when idle, sleek bottom strip whenever a phone number is active.",
      f3Title: "Local motion security camera",
      f3Desc: "Live WebRTC preview on your PC and local motion-triggered clips (video only, no audio) with a silent red dot on the mini-toolbar.",
      cmpTitle: "Why AneDisplay stands out",
      cmpColFeature: "Feature",
      cmpColPos: "POS Customer Displays",
      cmpColMirror: "LAN Screen Mirroring",
      cmpColSaas: "Signage / Camera SaaS",
      cmpR1: "Works with any Windows app (no API)",
      cmpR2: "Purpose-built phone-number confirmation",
      cmpR3: "Automatic idle ads carousel",
      cmpR4: "Motion camera on the same phone",
      cmpR5: "Offline-first & free",
      cmpRaw: "Raw full screen",
      cmpSeparate: "Separate app",
      cmpLocked: "POS-locked",
      cmpPaidBiz: "Paid for business",
      cmpSub: "Monthly subscription",
      cmpFree: "Free / MIT",
      setupTitle: "Up and running in one minute",
      s1Title: "Install on Windows",
      s1Desc: "Run AneDisplaySetup.exe. It launches quietly as a system-tray icon and compact floating mini-toolbar — no console window or browser dashboard.",
      s2Title: "Scan the QR code",
      s2Desc: "Connect your phone to the same Wi-Fi, click QR on the mini-toolbar, and scan. One-time step: Advanced → Proceed.",
      s3Title: "Type as usual",
      s3Desc: "Keep using your normal app — the phone mirrors numbers live. Manage ads or camera anytime from the toolbar.",
      ssTitle: "Windows SmartScreen note & SHA-256 verification",
      ssDesc: "Because AneDisplay is free open source (free OSS code signing pending), Windows may show \"Windows protected your PC\". Verify the source and SHA-256 hash, then choose More info → Run anyway.",
      privTitle: "Built for counter privacy & trust",
      p1Title: "Read-only · Zero telemetry",
      p1Desc: "No screen capture, no keyboard hooks, no cloud uploads. Passwords, multiline notes, and non-phone text are blocked locally inside FieldBridge.cs.",
      p2Title: "Encrypted local-only networking",
      p2Desc: "Admin/panel routes are locked to 127.0.0.1 with strict CSRF & CSP, local HTTPS, and an optional PBKDF2-HMAC-SHA256 hashed PIN.",
      footerCopy: "AneSolutions · Small, lightweight tools for busy counters.",
      lnkReleases: "Releases",
      lnkSecurity: "Security",
      lnkIssues: "Report an issue",
    },
  };

  let currentLang = "ar";

  function applyLang(lang) {
    currentLang = I18N[lang] ? lang : "ar";
    const dict = I18N[currentLang];
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
    document.title = dict.title;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (dict[k]) el.textContent = dict[k];
    });
    document.querySelectorAll(".lang-switch button").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-lang") === currentLang);
    });
    try { localStorage.setItem("anedisplay_site_lang", currentLang); } catch (_) {}
  }

  async function loadVersionInfo() {
    try {
      const resp = await fetch("version.json", { cache: "no-store" });
      if (!resp.ok) return;
      const data = await resp.json();
      if (data.version) document.getElementById("verChip").textContent = `v${data.version}`;
      if (data.downloadUrl && data.downloadUrl.startsWith("https://")) {
        document.getElementById("btnDownload").setAttribute("href", data.downloadUrl);
      }
      if (data.sha256) {
        document.getElementById("hashValue").textContent = String(data.sha256);
      }
    } catch (_) {}
  }

  document.querySelectorAll(".lang-switch button").forEach((btn) => {
    btn.addEventListener("click", () => applyLang(btn.getAttribute("data-lang")));
  });

  document.getElementById("btnCopyHash").addEventListener("click", async () => {
    const val = document.getElementById("hashValue").textContent.trim();
    if (!val || val === "—") return;
    try {
      await navigator.clipboard.writeText(val);
      const btn = document.getElementById("btnCopyHash");
      const prev = I18N[currentLang].copy;
      btn.textContent = I18N[currentLang].copied;
      setTimeout(() => { btn.textContent = prev; }, 1600);
    } catch (_) {}
  });

  let saved = "ar";
  try { saved = localStorage.getItem("anedisplay_site_lang") || "ar"; } catch (_) {}
  applyLang(saved);
  loadVersionInfo();
})();
