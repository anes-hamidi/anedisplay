(function () {
  "use strict";

  const I18N = {
    ar: {
      title: "AneDisplay — هاتف واحد مكان 3 أجهزة في محلك | مجاني 100%",
      metaDesc: "بدل شراء كاميرا مراقبة وشاشة إعلانات وشاشة عرض للزبون، حوّل أي هاتف قديم إلى كل هذا مجاناً وبدون إنترنت ولا اشتراكات.",
      by: "من AneSolutions",
      navProblem: "المشكلة",
      navSolution: "الحل",
      navOutcome: "النتيجة",
      navStart: "ابدأ الآن",
      badge: "مجاني بالكامل · بدون اشتراكات · بدون إنترنت",
      heroTitle: "توقف عن شراء 3 أجهزة غالية. هاتف قديم واحد يكفي محلك.",
      heroSub: "عرض رقم الهاتف للزبون، لافتة إعلاناتك، وكاميرا مراقبة للكونتوار — كلها في هاتف قديم واحد يشتغل تلقائياً مع حاسوبك بـ 0 دج.",
      ctaDownload: "حمّل مجاناً للويندوز",
      ctaExplore: "شاهد كم توفر",
      ctaGithub: "الكود المصدري على GitHub",
      fact1: "✓ يشتغل خلال دقيقة",
      fact2: "✓ بدون حساب ولا تتبع",
      fact3: "✓ Windows 10 / 11",
      oldCam: "كاميرا مراقبة",
      oldAd: "شاشة إعلانات",
      oldDisp: "شاشة رقم للزبون",
      mockConfirm: "الرقم صحيح؟ تأكيد قبل الإرسال",
      mockAdTag: "إعلانك",
      mockAd: "عرض خاص اليوم · فليكسي وإنترنت",
      probKicker: "المشكلة اليوم",
      probTitle: "تجهيز كونتوار بسيط يكلّفك كثيراً — وأغلب المحلات تخسر بصمت",
      probSub: "كل حاجة وحدها تطلب جهازاً، كوابل، تركيباً، وغالباً اشتراكاً شهرياً.",
      p1Cost: "خسارة يومية + شاشة إضافية",
      p1Title: "خطأ واحد في الرقم = خسارة من جيبك",
      p1Desc: "وقت الزحمة تكتب الرقم بسرعة ويمشي فليكسي لغير صاحبه. وشاشات عرض الزبائن غالية ومربوطة ببرامج كاش معقدة.",
      p2Cost: "تكلفة عالية + اشتراكات",
      p2Title: "شاشة الإعلانات واللافتات مكلفة",
      p2Desc: "تلفاز أو لافتة ضوئية أو منصة إعلانات باشتراك شهري… والورق المطبوع يتغير كل أسبوع ويضيع الوقت والمال.",
      p3Cost: "عتاد + تركيب + تخزين",
      p3Title: "كاميرا المراقبة مشروع بحد ذاته",
      p3Desc: "كاميرا، جهاز تسجيل DVR، قرص صلب، كوابل وتركيب — أو تطبيقات كاميرا تطلب اشتراكاً شهرياً للتسجيل.",
      eqOldLabel: "الطريقة التقليدية",
      eqOldVal: "3 أجهزة + كوابل + تركيب + اشتراكات",
      eqNewLabel: "مع AneDisplay",
      eqNewVal: "هاتف قديم واحد · 0 دج للأبد",
      solKicker: "الحل البسيط",
      solTitle: "هاتف واحد على الكونتوار يقوم بكل شيء تلقائياً",
      solSub: "لا تغيّر برنامجك، لا تمدّد كوابل، ولا تدفع اشتراكاً. فقط ثبّت البرنامج وامسح رمز QR.",
      s1Title: "1. الزبون يرى رقمه بعينه",
      s1Desc: "بمجرد أن تكتب الرقم في أي برنامج أو موقع على حاسوبك، يظهر فوراً بخط كبير وواضح مع المتعامل على الهاتف.",
      pvAdLabel: "عرض",
      pvAdTitle: "تعبئة + إكسسوارات",
      s2Title: "2. إعلاناتك تشتغل وحدها",
      s2Desc: "ارمِ صورك أو فيديوهاتك القصيرة داخل البرنامج. تظهر ملء الشاشة وقت الفراغ، وكشريط أنيق أسفل الرقم وقت البيع.",
      s3Title: "3. كاميرا مراقبة صامتة",
      pvCamTag: "كشف حركة",
      s3Desc: "نفس الهاتف يراقب الكونتوار ويسجّل فيديو تلقائياً عند وجود حركة مباشرة على حاسوبك — بدون صوت وبدون سحابة.",
      outKicker: "النتيجة في محلك",
      outTitle: "قبل وبعد AneDisplay",
      beforeTitle: "قبل",
      b1: "أخطاء فليكسي وأخذ ورد مع الزبائن على الرقم",
      b2: "لافتات ورقية أو شاشة إعلانات غالية",
      b3: "كاميرا وتركيب واشتراكات شهرية",
      b4: "فوضى أجهزة وكوابل على الكونتوار",
      b5: "هاتف قديم مرمي في الدرج بلا فائدة",
      afterTitle: "مع AneDisplay",
      a1: "الزبون يؤكد الرقم بنفسه قبل الإرسال — أخطاء أقل",
      a2: "عروضك وإعلاناتك دائماً أمام كل زبون مجاناً",
      a3: "تسجيل تلقائي للحركة وحفظ المقاطع على حاسوبك",
      a4: "هاتف واحد مرتب بدون كوابل ولا برامج معقدة",
      a5: "0 دج للأبد — يعمل حتى بدون إنترنت",
      howKicker: "سهل لأي شخص",
      howTitle: "جاهز للعمل في 3 خطوات فقط",
      st1Title: "ثبّت على الحاسوب",
      st1Desc: "يظهر كشريط صغير جداً في الزاوية بدون نوافذ مزعجة.",
      st2Title: "امسح رمز QR",
      st2Desc: "نفس شبكة Wi-Fi، مسحة واحدة، وتجهّز الشاشة فوراً.",
      st3Title: "اشتغل كالمعتاد",
      st3Desc: "اكتب الرقم بشكل طبيعي — كل شيء يشتغل تلقائياً.",
      finalTitle: "جرّبه اليوم في محلك مجاناً",
      finalSub: "بدون تسجيل، بدون بطاقة بنكية، وبخصوصية كاملة على حاسوبك فقط.",
      tr1: "يعمل 100% محلياً",
      tr2: "لا يقرأ كلمات المرور",
      tr3: "لا يرسل بياناتك لأي جهة",
      tr4: "مفتوح المصدر (MIT)",
      verifySummary: "معلومة أمان سريعة: رسالة Windows SmartScreen وبصمة SHA-256",
      verifyDesc: "لأن البرنامج مجاني ومفتوح المصدر، قد يعرض ويندوز رسالة \"Windows protected your PC\" في المرة الأولى. تحقق من البصمة إن أردت ثم اضغط More info ← Run anyway.",
      copy: "نسخ",
      copied: "تم النسخ",
      footerCopy: "AneSolutions · أدوات صغيرة وخفيفة لمحلك اليومي.",
      lnkReleases: "الإصدارات",
      lnkSecurity: "الأمان",
      lnkIssues: "مساعدة / مشكلة",
    },
    fr: {
      title: "AneDisplay — Un téléphone au lieu de 3 appareils coûteux | 100% gratuit",
      metaDesc: "Numéro affiché au client, bannière pub et caméra de comptoir sur un seul ancien téléphone — gratuit, sans internet ni abonnement.",
      by: "par AneSolutions",
      navProblem: "Le problème",
      navSolution: "La solution",
      navOutcome: "Le résultat",
      navStart: "Démarrer",
      badge: "100% gratuit · Sans abonnement · Sans internet",
      heroTitle: "Arrêtez d'acheter 3 appareils chers. Un vieux téléphone suffit.",
      heroSub: "Numéro affiché au client, bannière pub et caméra de comptoir — réunis sur un seul ancien téléphone connecté automatiquement à votre PC pour 0 DA.",
      ctaDownload: "Télécharger (Windows)",
      ctaExplore: "Voir les économies",
      ctaGithub: "Code source sur GitHub",
      fact1: "✓ Prêt en 1 minute",
      fact2: "✓ Sans compte ni suivi",
      fact3: "✓ Windows 10 / 11",
      oldCam: "Caméra",
      oldAd: "Écran pub",
      oldDisp: "Afficheur client",
      mockConfirm: "Numéro exact ? Vérifiez avant d'envoyer",
      mockAdTag: "VOTRE PUB",
      mockAd: "Offre du jour · Recharge & Internet",
      probKicker: "Le problème aujourd'hui",
      probTitle: "Équiper un comptoir coûte cher — et beaucoup perdent de l'argent chaque jour",
      probSub: "Chaque besoin demande un appareil, des câbles, une installation et souvent un abonnement mensuel.",
      p1Cost: "Erreurs quotidiennes + écran cher",
      p1Title: "Un chiffre faux = de l'argent perdu",
      p1Desc: "Aux heures de pointe, un numéro mal tapé part au mauvais client. Les afficheurs classiques sont chers et liés à une caisse.",
      p2Cost: "Coût élevé + abonnements",
      p2Title: "Les écrans pub reviennent vite cher",
      p2Desc: "Une télé, un panneau lumineux ou un service d'affichage mensuel coûte cher, et les affiches papier s'usent vite.",
      p3Cost: "Matériel + pose + stockage",
      p3Title: "Installer une caméra devient un budget",
      p3Desc: "Caméra, boîtier DVR, disque dur, câbles et main-d'œuvre — ou des apps qui facturent chaque mois.",
      eqOldLabel: "Avant",
      eqOldVal: "3 appareils + câbles + pose + abonnements",
      eqNewLabel: "Avec AneDisplay",
      eqNewVal: "1 vieux téléphone · 0 DA à vie",
      solKicker: "La solution simple",
      solTitle: "Un seul téléphone sur le comptoir fait tout automatiquement",
      solSub: "Ne changez pas de logiciel, ne tirez aucun câble, ne payez rien. Installez et scannez le QR.",
      s1Title: "1. Le client voit son numéro",
      s1Desc: "Dès que vous tapez un numéro sur votre PC, il s'affiche en grand avec l'opérateur pour éviter les erreurs.",
      pvAdLabel: "PROMO",
      pvAdTitle: "Recharge & accessoires",
      s2Title: "2. Vos pubs tournent seules",
      s2Desc: "Ajoutez vos images ou vidéos courtes. Plein écran au repos, bandeau discret sous le numéro quand vous vendez.",
      s3Title: "3. Caméra discrète intégrée",
      pvCamTag: "Mouvement",
      s3Desc: "Le même téléphone surveille le comptoir et enregistre dès qu'il y a un mouvement sur votre PC — sans son et sans cloud.",
      outKicker: "Le résultat concret",
      outTitle: "Avant et après AneDisplay",
      beforeTitle: "Avant",
      b1: "Erreurs de recharge et doutes sur le numéro",
      b2: "Affiches papier ou écran pub hors de prix",
      b3: "Caméra, pose et abonnements mensuels",
      b4: "Comptoir encombré de câbles et boîtiers",
      b5: "Un vieux téléphone oublié dans un tiroir",
      afterTitle: "Avec AneDisplay",
      a1: "Le client confirme son numéro avant l'envoi — moins d'erreurs",
      a2: "Vos offres toujours visibles devant chaque client gratuitement",
      a3: "Vidéos de mouvement enregistrées directement sur votre PC",
      a4: "Un seul téléphone propre, zéro câble, zéro réglage compliqué",
      a5: "0 DA à vie — marche même hors connexion",
      howKicker: "Simple pour tout le monde",
      howTitle: "En marche en 3 étapes",
      st1Title: "Installez sur le PC",
      st1Desc: "Une petite barre discrète s'affiche dans le coin, rien d'encombrant.",
      st2Title: "Scannez le QR",
      st2Desc: "Même Wi-Fi, un scan, et le téléphone devient votre écran.",
      st3Title: "Travaillez normalement",
      st3Desc: "Tapez comme d'habitude — tout se met à jour tout seul.",
      finalTitle: "Essayez-le aujourd'hui dans votre boutique",
      finalSub: "Sans inscription, sans carte bancaire, 100% privé sur votre propre PC.",
      tr1: "100% local",
      tr2: "Ignore les mots de passe",
      tr3: "Zéro donnée envoyée",
      tr4: "Open Source (MIT)",
      verifySummary: "Info sécurité rapide : message Windows SmartScreen & SHA-256",
      verifyDesc: "Comme le logiciel est gratuit et open source, Windows peut afficher \"Windows protected your PC\" la première fois. Vérifiez le hash si vous le souhaitez puis cliquez sur More info → Run anyway.",
      copy: "Copier",
      copied: "Copié",
      footerCopy: "AneSolutions · De petits outils simples pour votre boutique.",
      lnkReleases: "Versions",
      lnkSecurity: "Sécurité",
      lnkIssues: "Aide / problème",
    },
    en: {
      title: "AneDisplay — One phone instead of 3 costly counter devices | 100% free",
      metaDesc: "Customer number display, promo banner, and counter motion camera on one spare phone — free, offline-first, zero subscriptions.",
      by: "by AneSolutions",
      navProblem: "Problem",
      navSolution: "Solution",
      navOutcome: "Outcome",
      navStart: "Start",
      badge: "100% Free · No Subscriptions · Works Offline",
      heroTitle: "Stop buying 3 expensive devices. One spare phone does it all.",
      heroSub: "Customer number display, promo banner, and counter camera — all running automatically on one old phone synced to your PC for $0.",
      ctaDownload: "Download (Windows)",
      ctaExplore: "See what you replace",
      ctaGithub: "Source on GitHub",
      fact1: "✓ Ready in 1 minute",
      fact2: "✓ No account or tracking",
      fact3: "✓ Windows 10 / 11",
      oldCam: "Security cam",
      oldAd: "Promo screen",
      oldDisp: "Number display",
      mockConfirm: "Right number? Confirm before sending",
      mockAdTag: "YOUR AD",
      mockAd: "Today's deal · Top-ups & Data",
      probKicker: "The problem today",
      probTitle: "Setting up a shop counter costs too much — and quiet mistakes add up",
      probSub: "Buying each piece separately means more hardware, cables, setup, and monthly fees.",
      p1Cost: "Daily losses + costly screen",
      p1Title: "One wrong digit = money lost",
      p1Desc: "During rush hours, a typo sends credit to the wrong number. Standard customer displays are pricey and locked to specific POS apps.",
      p2Cost: "High cost + monthly fees",
      p2Title: "Ad screens and banners cost a lot",
      p2Desc: "TVs, lightboxes, or monthly signage plans eat into your margin — and printed posters get outdated fast.",
      p3Cost: "Hardware + install + storage",
      p3Title: "Security cameras become a whole project",
      p3Desc: "Cameras, DVR box, hard drive, wiring, and installation — or camera apps charging every month to save clips.",
      eqOldLabel: "The usual way",
      eqOldVal: "3 devices + cables + install + monthly fees",
      eqNewLabel: "With AneDisplay",
      eqNewVal: "1 spare phone · $0 forever",
      solKicker: "The simple solution",
      solTitle: "One phone on your counter handles everything automatically",
      solSub: "Keep your current software, run zero cables, pay zero fees. Just install and scan a QR code.",
      s1Title: "1. Customers check their own number",
      s1Desc: "Type a number in any app on your PC and it appears big and clear with carrier info so customers confirm before you send.",
      pvAdLabel: "PROMO",
      pvAdTitle: "Top-ups & accessories",
      s2Title: "2. Your promos play automatically",
      s2Desc: "Drop in your images or short videos. Full screen when idle, neat banner below the number while serving customers.",
      s3Title: "3. Silent counter camera",
      pvCamTag: "Motion",
      s3Desc: "The same phone watches your counter and saves video clips straight to your PC when motion happens — no audio, no cloud.",
      outKicker: "The outcome",
      outTitle: "Before and after AneDisplay",
      beforeTitle: "Before",
      b1: "Wrong-number mistakes and arguments at the counter",
      b2: "Paper signs or expensive ad screens",
      b3: "Camera gear, wiring, and monthly subscriptions",
      b4: "Cluttered counter full of boxes and cables",
      b5: "An old phone sitting unused in a drawer",
      afterTitle: "With AneDisplay",
      a1: "Customers confirm their own number first — fewer mistakes",
      a2: "Your offers always visible to every customer for free",
      a3: "Automatic motion clips saved right on your PC",
      a4: "One tidy phone, no cables, no complicated setup",
      a5: "$0 forever — keeps working even offline",
      howKicker: "Easy for anyone",
      howTitle: "Up and running in 3 simple steps",
      st1Title: "Install on your PC",
      st1Desc: "A tiny toolbar sits neatly in the corner with zero clutter.",
      st2Title: "Scan the QR code",
      st2Desc: "Same Wi-Fi, one quick scan, and your phone is ready.",
      st3Title: "Work like usual",
      st3Desc: "Type normally — everything updates automatically.",
      finalTitle: "Try it at your counter today for free",
      finalSub: "No sign-up, no credit card, completely private on your own PC.",
      tr1: "100% local",
      tr2: "Ignores passwords",
      tr3: "Sends zero data",
      tr4: "Open Source (MIT)",
      verifySummary: "Quick safety note: Windows SmartScreen & SHA-256",
      verifyDesc: "Because the app is free and open source, Windows may show \"Windows protected your PC\" on first run. Verify the hash if you like, then click More info → Run anyway.",
      copy: "Copy",
      copied: "Copied",
      footerCopy: "AneSolutions · Small, simple tools for busy shops.",
      lnkReleases: "Releases",
      lnkSecurity: "Security",
      lnkIssues: "Help / Issues",
    },
  };

  const REPO_API_LATEST = "https://api.github.com/repos/anes-hamidi/anedisplay/releases/latest";
  const ALLOWED_DL_PREFIX = "https://github.com/anes-hamidi/anedisplay/releases/";
  let currentLang = "ar";

  function applyLang(lang) {
    currentLang = I18N[lang] ? lang : "ar";
    const dict = I18N[currentLang];
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
    document.title = dict.title;
    const desc = document.querySelector('meta[name="description"]');
    if (desc && dict.metaDesc) desc.setAttribute("content", dict.metaDesc);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", dict.title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc && dict.metaDesc) ogDesc.setAttribute("content", dict.metaDesc);
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (dict[k]) el.textContent = dict[k];
    });
    document.querySelectorAll(".lang-switch button").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-lang") === currentLang);
    });
    try { localStorage.setItem("anedisplay_site_lang", currentLang); } catch (_) {}
  }

  function applyReleaseData(version, downloadUrl, sha256) {
    if (version) {
      const tag = String(version).startsWith("v") ? String(version) : `v${version}`;
      document.getElementById("verChip").textContent = tag;
      document.getElementById("verChipBottom").textContent = tag;
    }
    if (downloadUrl && String(downloadUrl).startsWith(ALLOWED_DL_PREFIX)) {
      document.getElementById("btnDownload").setAttribute("href", downloadUrl);
      document.getElementById("btnDownloadBottom").setAttribute("href", downloadUrl);
    }
    if (sha256 && /^[a-f0-9]{64}$/i.test(String(sha256).trim())) {
      document.getElementById("hashValue").textContent = String(sha256).trim().toLowerCase();
    }
  }

  async function loadVersionInfo() {
    // 1. Instant local fallback from version.json
    try {
      const resp = await fetch("version.json", { cache: "no-store" });
      if (resp.ok) {
        const data = await resp.json();
        applyReleaseData(data.version, data.downloadUrl, data.sha256);
      }
    } catch (_) {}

    // 2. Live sync with latest GitHub Release + SHA256SUMS.txt (strictly read-only public metadata)
    try {
      const relResp = await fetch(REPO_API_LATEST, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
      });
      if (!relResp.ok) return;
      const rel = await relResp.json();
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const exeAsset = assets.find((a) => a && a.name === "AneDisplaySetup.exe");
      const sumsAsset = assets.find((a) => a && a.name === "SHA256SUMS.txt");
      let sha = "";
      if (sumsAsset && typeof sumsAsset.browser_download_url === "string" && sumsAsset.browser_download_url.startsWith(ALLOWED_DL_PREFIX)) {
        try {
          const sResp = await fetch(sumsAsset.browser_download_url, { cache: "no-store" });
          if (sResp.ok) {
            const text = await sResp.text();
            const m = text.match(/([a-fA-F0-9]{64})\s+AneDisplaySetup\.exe/);
            if (m) sha = m[1].toLowerCase();
          }
        } catch (_) {}
      }
      applyReleaseData(rel.tag_name, exeAsset && exeAsset.browser_download_url, sha);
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
