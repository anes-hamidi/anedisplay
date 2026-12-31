(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const ADMIN_HEADER = "X-AneDisplay-Admin";
  const LS_TAB = "ad_admin_tab";
  const LS_THEME = "ad_admin_theme";
  const LS_LANG = "ad_admin_lang";
  const CLIP_BASE_MS = 350;

  const ICONS = {
    monitor: ["M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M8 21h8", "M12 17v4"],
    image: ["M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", "m21 15-5-5L5 21"],
    camera: ["M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z", "M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
    settings: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 .99-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51.99H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"],
    upload: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m17 8-5-5-5 5", "M12 3v12"],
    sun: ["M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M12 2v2", "M12 20v2", "m4.93 4.93 1.41 1.41", "m17.66 17.66 1.41 1.41", "M2 12h2", "M20 12h2", "m6.34 17.66-1.41 1.41", "m19.07 4.93-1.41 1.41"],
    moon: ["M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"],
  };

  const I18N = {
    fr: {
      sub: "Écran client, annonces & caméra",
      footer: "AneSolutions · De petits outils pour les comptoirs occupés.",
      tabLive: "Direct & QR",
      tabAds: "Annonces",
      tabCamera: "Caméra",
      tabSettings: "Réglages",
      pause: "Pause",
      resume: "Reprendre",
      lock: "Verrouiller",
      unlock: "Déverrouiller",
      clear: "Effacer",
      save: "Enregistrer",
      cancel: "Annuler",
      confirm: "Confirmer",
      delete: "Supprimer",
      play: "Lire",
      add: "Ajouter",
      liveNumber: "Numéro en direct",
      voiceLine: "Tapez-le une fois. Votre client le voit.",
      waiting: "En attente",
      dedicatedScreen: "Écran dédié",
      copy: "Copier",
      copied: "Lien copié.",
      openDisplay: "Ouvrir l'écran",
      rotateQr: "Régénérer QR",
      rotateConfirm: "Régénérer le lien ? L'écran actuel sera déconnecté.",
      qrHint: "Menu secret téléphone : 5 appuis coin haut-droit (Ctrl+Shift+L sur PC).",
      adsTitle: "Bandeau Annonce",
      adsSub: "Plein écran au repos, bandeau bas lorsqu'un numéro est affiché.",
      adsDropTitle: "Glissez vos images ou vidéos ici",
      adsDropSub: "PNG, JPG, WebP, GIF ≤ 5 Mo · MP4, WebM, MOV ≤ 25 Mo · max 20 médias",
      adsShow: "Afficher sur l'écran",
      adsHeight: "Hauteur",
      adsDuration: "Durée image",
      adsDeleteAll: "Tout supprimer",
      adsDeleteConfirm: "Supprimer tous les médias d'annonce ?",
      adsEmpty: "Aucun média ajouté.",
      adsVoid: "Vide",
      camLive: "Flux en direct",
      camMotion: "Niveau mouvement",
      camActive: "Caméra active",
      camRecord: "Enregistrer mouvement",
      camFacing: "Objectif",
      camFront: "Avant",
      camRear: "Arrière",
      camSens: "Sensibilité",
      camLow: "Faible",
      camMed: "Moyenne",
      camHigh: "Élevée",
      camQuality: "Qualité",
      camNote: "Vidéo uniquement (sans audio). Nécessite HTTPS (.\\start.ps1) ou le flag Chrome Android.",
      camRefresh: "Actualiser",
      camClear: "Vider",
      camClearConfirm: "Supprimer tous les clips enregistrés ?",
      camNoClips: "Aucun mouvement enregistré.",
      camDisabled: "Caméra désactivée",
      camWaiting: "En attente du téléphone…",
      camConnecting: "Connexion du flux vidéo en direct…",
      camHttpsReq: "HTTPS requis pour la caméra",
      settingsDisplay: "Écran & Format",
      settingsSub: "Paramètres appliqués en direct aux écrans appairés.",
      phoneFormat: "Format numéro",
      phoneSep: "Séparateur",
      screenTheme: "Thème écran",
      screenLang: "Direction écran",
      autoClear: "Effacer auto (sec, 0 = garder)",
      secretPin: "PIN secret (4–8 chiffres)",
      secretPinActive: "PIN secret (actif)",
      oled: "Anti-marquage OLED",
      clearPin: "Supprimer le PIN",
      settingsSaved: "Paramètres enregistrés.",
      invalidPin: "PIN invalide (4–8 chiffres).",
      bridgeOnline: "Bridge actif",
      bridgeOffline: "Bridge off",
      displaysCount: "{n} écran(s)",
      camLiveShort: "Cam live",
      camRecShort: "REC",
      camOffShort: "Cam off",
      camWaitShort: "Cam…",
    },
    en: {
      sub: "Customer display, ads & camera",
      footer: "AneSolutions · Small tools for busy counters.",
      tabLive: "Live & QR",
      tabAds: "Ads",
      tabCamera: "Camera",
      tabSettings: "Settings",
      pause: "Pause",
      resume: "Resume",
      lock: "Lock",
      unlock: "Unlock",
      clear: "Clear",
      save: "Save",
      cancel: "Cancel",
      confirm: "Confirm",
      delete: "Delete",
      play: "Play",
      add: "Add",
      liveNumber: "Live number",
      voiceLine: "Type it once. Your customer sees it.",
      waiting: "Waiting",
      dedicatedScreen: "Dedicated screen",
      copy: "Copy",
      copied: "Link copied.",
      openDisplay: "Open display",
      rotateQr: "Rotate QR",
      rotateConfirm: "Regenerate link? Current screens will be disconnected.",
      qrHint: "Secret phone menu: 5 taps top-right corner (Ctrl+Shift+L on PC).",
      adsTitle: "Announcements",
      adsSub: "Full screen when idle, bottom banner when a phone number is shown.",
      adsDropTitle: "Drop your images or videos here",
      adsDropSub: "PNG, JPG, WebP, GIF ≤ 5 MB · MP4, WebM, MOV ≤ 25 MB · max 20 items",
      adsShow: "Show on screen",
      adsHeight: "Height",
      adsDuration: "Slide duration",
      adsDeleteAll: "Delete all",
      adsDeleteConfirm: "Delete all announcement media?",
      adsEmpty: "No media uploaded.",
      adsVoid: "Empty",
      camLive: "Live feed",
      camMotion: "Motion level",
      camActive: "Camera enabled",
      camRecord: "Record motion",
      camFacing: "Lens",
      camFront: "Front",
      camRear: "Rear",
      camSens: "Sensitivity",
      camLow: "Low",
      camMed: "Medium",
      camHigh: "High",
      camQuality: "Quality",
      camNote: "Video only (no audio). Requires HTTPS (.\\start.ps1) or Android Chrome flag.",
      camRefresh: "Refresh",
      camClear: "Clear",
      camClearConfirm: "Delete all recorded clips?",
      camNoClips: "No motion clips recorded.",
      camDisabled: "Camera disabled",
      camWaiting: "Waiting for phone…",
      camConnecting: "Connecting live video feed…",
      camHttpsReq: "HTTPS required for camera",
      settingsDisplay: "Screen & Format",
      settingsSub: "Settings apply live to paired screens.",
      phoneFormat: "Phone format",
      phoneSep: "Separator",
      screenTheme: "Screen theme",
      screenLang: "Screen direction",
      autoClear: "Auto-clear (sec, 0 = keep)",
      secretPin: "Secret PIN (4–8 digits)",
      secretPinActive: "Secret PIN (active)",
      oled: "OLED anti burn-in",
      clearPin: "Remove PIN",
      settingsSaved: "Settings saved.",
      invalidPin: "Invalid PIN (4–8 digits).",
      bridgeOnline: "Bridge on",
      bridgeOffline: "Bridge off",
      displaysCount: "{n} screen(s)",
      camLiveShort: "Cam live",
      camRecShort: "REC",
      camOffShort: "Cam off",
      camWaitShort: "Cam…",
    },
    ar: {
      sub: "شاشة العميل، الإعلانات والكاميرا",
      footer: "AneSolutions · أدوات صغيرة لنقاط البيع المزدحمة.",
      tabLive: "المباشر و QR",
      tabAds: "الإعلانات",
      tabCamera: "الكاميرا",
      tabSettings: "الإعدادات",
      pause: "إيقاف مؤقت",
      resume: "استئناف",
      lock: "قفل",
      unlock: "فتح القفل",
      clear: "مسح",
      save: "حفظ",
      cancel: "إلغاء",
      confirm: "تأكيد",
      delete: "حذف",
      play: "تشغيل",
      add: "إضافة",
      liveNumber: "الرقم المباشر",
      voiceLine: "اكتبه مرة واحدة ليراه العميل.",
      waiting: "في الانتظار",
      dedicatedScreen: "الشاشة المخصصة",
      copy: "نسخ",
      copied: "تم نسخ الرابط.",
      openDisplay: "فتح الشاشة",
      rotateQr: "تجديد QR",
      rotateConfirm: "تجديد الرابط؟ سيتم فصل الشاشات المتصلة حالياً.",
      qrHint: "القائمة السرية على الهاتف: 5 نقرات في الزاوية العليا (Ctrl+Shift+L على الحاسوب).",
      adsTitle: "شريط الإعلانات",
      adsSub: "ملء الشاشة عند السكون، وشريط سفلي عند عرض رقم.",
      adsDropTitle: "أسقط الصور أو الفيديوهات هنا",
      adsDropSub: "PNG, JPG, WebP, GIF ≤ 5 MB · MP4, WebM, MOV ≤ 25 MB · بحد أقصى 20",
      adsShow: "عرض على الشاشة",
      adsHeight: "الارتفاع",
      adsDuration: "مدة الصورة",
      adsDeleteAll: "حذف الكل",
      adsDeleteConfirm: "هل تريد حذف جميع الإعلانات؟",
      adsEmpty: "لا توجد ملفات مضافة.",
      adsVoid: "فارغ",
      camLive: "البث المباشر",
      camMotion: "مستوى الحركة",
      camActive: "الكاميرا مفعلة",
      camRecord: "تسجيل الحركة",
      camFacing: "العدسة",
      camFront: "الأمامية",
      camRear: "الخلفية",
      camSens: "الحساسية",
      camLow: "منخفضة",
      camMed: "متوسطة",
      camHigh: "عالية",
      camQuality: "الجودة",
      camNote: "فيديو فقط بدون صوت. يتطلب HTTPS أو تفعيل خيار Chrome على أندرويد.",
      camRefresh: "تحديث",
      camClear: "مسح الكل",
      camClearConfirm: "هل تريد حذف جميع المقاطع المسجلة؟",
      camNoClips: "لا توجد مقاطع مسجلة.",
      camDisabled: "الكاميرا معطلة",
      camWaiting: "في انتظار الهاتف…",
      camConnecting: "جارٍ الاتصال بالبث المباشر…",
      camHttpsReq: "يتطلب HTTPS للكاميرا",
      settingsDisplay: "الشاشة والتنسيق",
      settingsSub: "تُطبق الإعدادات مباشرة على الشاشات المتصلة.",
      phoneFormat: "تنسيق الرقم",
      phoneSep: "الفاصل",
      screenTheme: "سمة الشاشة",
      screenLang: "اتجاه الشاشة",
      autoClear: "مسح تلقائي (ثانية، 0 = إبقاء)",
      secretPin: "رمز PIN السري (4–8 أرقام)",
      secretPinActive: "رمز PIN السري (مفعل)",
      oled: "حماية شاشة OLED",
      clearPin: "حذف رمز PIN",
      settingsSaved: "تم حفظ الإعدادات.",
      invalidPin: "رمز PIN غير صالح (4–8 أرقام).",
      bridgeOnline: "الجسر نشط",
      bridgeOffline: "الجسر متوقف",
      displaysCount: "{n} شاشة",
      camLiveShort: "بث حي",
      camRecShort: "تسجيل",
      camOffShort: "متوقفة",
      camWaitShort: "انتظار…",
    },
  };

  let lang = localStorage.getItem(LS_LANG) || "fr";
  let currentTab = localStorage.getItem(LS_TAB) || "live";
  let state = null;
  let settingsDirty = false;
  let renderedGalleryKey = "";
  let camLastEventCount = -1;
  let ws = null;
  let wsReconnectDelay = 1500;
  let wsReconnectTimer = null;
  let rtcPc = null;
  let rtcStreamActive = false;
  let rtcRequested = false;
  let rtcPendingIce = [];
  let clipTimer = null;
  let clipMode = "video";
  let clipFrames = [];
  let clipEventId = "";
  let clipIdx = 0;
  let clipPlaying = false;
  let clipSpeed = 1;

  const el = (id) => document.getElementById(id);

  function t(key, vars) {
    const dict = I18N[lang] || I18N.fr;
    let text = dict[key] || I18N.fr[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => { text = text.replace(`{${k}}`, String(vars[k])); });
    }
    return text;
  }

  function svgIcon(name, cls) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add(cls || "ico");
    (ICONS[name] || []).forEach((d) => {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    });
    return svg;
  }

  function h(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach((k) => {
        const v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "text") node.textContent = String(v);
        else if (k === "className") node.className = String(v);
        else if (k === "onClick") node.addEventListener("click", v);
        else if (k === "checked" || k === "disabled" || k === "muted" || k === "playsInline") node[k] = !!v;
        else node.setAttribute(k, String(v));
      });
    }
    if (Array.isArray(children)) {
      children.forEach((c) => {
        if (c === null || c === undefined || c === false) return;
        node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      });
    }
    return node;
  }

  function formatBytes(n) {
    const b = Math.max(0, Number(n) || 0);
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
    if (b >= 1024) return `${Math.round(b / 1024)} KB`;
    return `${b} B`;
  }

  function formatSecs(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function formatDateTime(ts) {
    if (!ts) return "—";
    try {
      return new Date(Number(ts) * 1000).toLocaleString(lang === "ar" ? "ar-DZ" : lang === "en" ? "en-GB" : "fr-FR", {
        day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
      });
    } catch (_) {
      return "—";
    }
  }

  function toast(message, kind) {
    const node = h("div", { className: `toast ${kind || ""}`, text: message });
    el("toastStack").appendChild(node);
    setTimeout(() => { node.remove(); }, 3200);
  }

  function confirmDialog({ title, message, danger }) {
    return new Promise((resolve) => {
      const host = el("modalHost");
      const close = (val) => {
        host.replaceChildren();
        host.classList.add("hidden");
        resolve(val);
      };
      host.replaceChildren(
        h("div", { className: "modal-backdrop", onClick: (e) => { if (e.target === e.currentTarget) close(false); } }, [
          h("div", { className: "modal-card", role: "dialog", "aria-modal": "true" }, [
            h("h3", { text: title }),
            h("p", { text: message }),
            h("div", { className: "modal-actions" }, [
              h("button", { type: "button", className: "btn btn-subtle", text: t("cancel"), onClick: () => close(false) }),
              h("button", { type: "button", className: danger ? "btn btn-danger" : "btn btn-primary", text: t("confirm"), onClick: () => close(true) }),
            ]),
          ]),
        ])
      );
      host.classList.remove("hidden");
    });
  }

  async function api(url, opts) {
    const options = Object.assign({ headers: {} }, opts || {});
    options.headers = Object.assign({ "Content-Type": "application/json", [ADMIN_HEADER]: "1" }, options.headers);
    const resp = await fetch(url, options);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
    return data;
  }

  function applyTheme(theme) {
    const mode = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.adminTheme = mode;
    localStorage.setItem(LS_THEME, mode);
    el("btnThemeToggle").replaceChildren(svgIcon(mode === "dark" ? "sun" : "moon", "ico-sm"));
  }

  function applyLang(nextLang) {
    lang = I18N[nextLang] ? nextLang : "fr";
    localStorage.setItem(LS_LANG, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    el("adminLangSelect").value = lang;

    el("topbarSub").textContent = t("sub");
    el("footerMeta").textContent = t("footer");
    el("tabLblLive").textContent = t("tabLive");
    el("tabLblAds").textContent = t("tabAds");
    el("tabLblCamera").textContent = t("tabCamera");
    el("tabLblSettings").textContent = t("tabSettings");
    el("lblMirrorLive").textContent = t("liveNumber");
    el("lblMirrorVoice").textContent = t("voiceLine");
    el("btnClear").textContent = t("clear");
    el("lblMirrorScreen").textContent = t("dedicatedScreen");
    el("btnCopyUrl").textContent = t("copy");
    el("lnkOpenDisplay").textContent = t("openDisplay");
    el("btnRotateToken").textContent = t("rotateQr");
    el("lblQrHint").textContent = t("qrHint");
    el("lblAdsTitle").textContent = t("adsTitle");
    el("lblAdsSub").textContent = t("adsSub");
    el("lblAdsAdd").textContent = t("add");
    el("btnRemoveAnnonce").textContent = t("adsDeleteAll");
    el("lblAdsDropTitle").textContent = t("adsDropTitle");
    el("lblAdsDropSub").textContent = t("adsDropSub");
    el("lblAdsShow").textContent = t("adsShow");
    el("lblAdsHeight").textContent = t("adsHeight");
    el("lblAdsDuration").textContent = t("adsDuration");
    el("lblCamLive").textContent = t("camLive");
    el("lblCamMotion").textContent = t("camMotion");
    el("lblCamEnabled").textContent = t("camActive");
    el("lblCamRecord").textContent = t("camRecord");
    el("lblCamFacing").textContent = t("camFacing");
    el("optFacingUser").textContent = t("camFront");
    el("optFacingEnv").textContent = t("camRear");
    el("lblCamSens").textContent = t("camSens");
    el("optSensLow").textContent = t("camLow");
    el("optSensMed").textContent = t("camMed");
    el("optSensHigh").textContent = t("camHigh");
    el("lblCamQuality").textContent = t("camQuality");
    el("lblCamNote").textContent = t("camNote");
    el("btnRefreshClips").textContent = t("camRefresh");
    el("btnDeleteAllClips").textContent = t("camClear");
    el("lblSettingsDisplay").textContent = t("settingsDisplay");
    el("lblSettingsSub").textContent = t("settingsSub");
    el("btnSaveSettings").textContent = t("save");
    el("lblPhoneFormat").textContent = t("phoneFormat");
    el("lblPhoneSep").textContent = t("phoneSep");
    el("lblScreenTheme").textContent = t("screenTheme");
    el("lblScreenLang").textContent = t("screenLang");
    el("lblAutoClear").textContent = t("autoClear");
    el("lblOled").textContent = t("oled");
    el("lblClearPin").textContent = t("clearPin");
    renderAll();
  }

  function setTab(tab) {
    const valid = ["live", "ads", "camera", "settings"];
    currentTab = valid.includes(tab) ? tab : "live";
    localStorage.setItem(LS_TAB, currentTab);
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === currentTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    valid.forEach((id) => el(`panel-${id}`).classList.toggle("hidden", id !== currentTab));
    if (currentTab === "camera") {
      loadCameraClips();
      if (state && state.config && state.config.camera_enabled && state.camera && state.camera.connected) {
        requestRtcStream();
      }
    }
  }

  function setPill(id, label, cls) {
    const p = el(id);
    if (!p) return;
    p.className = cls ? `pill ${cls}` : "pill";
    p.replaceChildren(h("i", { className: "dot" }), document.createTextNode(String(label)));
  }

  function renderHeader() {
    if (!state) return;
    setPill("pillBridge", state.bridgeConnected ? t("bridgeOnline") : t("bridgeOffline"), state.bridgeConnected ? "ok" : "");
    const displays = state.connectedDisplays || 0;
    setPill("pillDisplays", t("displaysCount", { n: displays }), displays > 0 ? "ok" : "");

    const cam = state.camera || {};
    const camOn = !!(state.config && state.config.camera_enabled);
    if (cam.recording) setPill("pillCam", t("camRecShort"), "rec");
    else if (camOn && cam.connected) setPill("pillCam", t("camLiveShort"), "ok");
    else setPill("pillCam", camOn ? t("camWaitShort") : t("camOffShort"), "");

    const paused = !!(state.config && state.config.paused);
    el("btnPause").textContent = paused ? t("resume") : t("pause");
    el("btnPause").className = paused ? "btn btn-warn btn-sm" : "btn btn-subtle btn-sm";

    const locked = !!(state.config && state.config.display_locked);
    el("btnToggleLock").textContent = locked ? t("unlock") : t("lock");
    el("btnToggleLock").className = locked ? "btn btn-warn btn-sm" : "btn btn-subtle btn-sm";

    // Tab badges
    const bLive = el("tabBadgeLive");
    bLive.classList.toggle("hidden", displays <= 0);
    bLive.className = displays > 0 ? "tab-badge is-live" : "tab-badge hidden";
    bLive.textContent = String(displays);

    const mediaCount = Array.isArray(state.config && state.config.annonce_images) ? state.config.annonce_images.length : 0;
    const bAds = el("tabBadgeAds");
    bAds.classList.toggle("hidden", mediaCount <= 0);
    bAds.textContent = String(mediaCount);

    const bCam = el("tabBadgeCam");
    if (cam.recording) {
      bCam.className = "tab-badge is-rec";
      bCam.textContent = "REC";
    } else if (cam.connected && camOn) {
      bCam.className = "tab-badge is-live";
      bCam.textContent = "LIVE";
    } else {
      bCam.className = "tab-badge hidden";
    }
  }

  function operatorBgClass(snap) {
    const allowed = new Set(["ooredoo", "mobilis", "djezzy", "algerie_telecom"]);
    if (snap && snap.operator && allowed.has(snap.operator.id)) return ` op-bg-${snap.operator.id}`;
    if (snap && snap.country && snap.country.iso && snap.country.code) return " op-bg-intl";
    return "";
  }

  function renderPreview() {
    if (!state) return;
    el("lanIpChip").textContent = `${state.lanIp}:${state.port}`;
    const urlInput = el("displayUrlInput");
    if (urlInput.value !== state.displayUrl) {
      urlInput.value = state.displayUrl || "";
      el("qrImg").src = `/api/admin/qr.svg?t=${Date.now()}`;
    }

    const snap = state.snapshot || {};
    const paused = !!(state.config && state.config.paused);
    const active = snap.state === "active" && !!snap.phoneDisplay;
    const live = active && !paused;
    el("livePreview").className = live ? `live-readout is-active${operatorBgClass(snap)}` : "live-readout";
    const tag = el("previewStateTag");
    tag.textContent = paused ? "pause" : (snap.state || "idle");
    tag.classList.toggle("is-live", live);

    const brandSlot = el("lpBrandRow");
    const allowed = new Set(["ooredoo", "mobilis", "djezzy", "algerie_telecom"]);
    const op = active && snap.operator && allowed.has(snap.operator.id) ? snap.operator : null;
    const co = active && snap.country && snap.country.iso && snap.country.code ? snap.country : null;
    const parts = [];
    if (op) {
      parts.push(h("span", { className: "lp-op-pill" }, [
        h("span", { text: op.id === "djezzy" ? String(op.name).toUpperCase() : String(op.name) }),
        op.prefix ? h("span", { className: "lp-op-pf", text: String(op.prefix) }) : null,
      ]));
    }
    if (co) {
      const cName = lang === "ar" ? (co.nameAr || co.name) : (lang === "en" ? (co.nameEn || co.name) : (co.name || co.iso));
      parts.push(h("span", { className: "lp-country-pill" }, [
        h("span", { text: String(cName) }),
        h("span", { className: "lp-cc", text: `+${co.code}` }),
      ]));
    }
    if (parts.length) {
      brandSlot.replaceChildren(...parts);
      brandSlot.classList.remove("hidden");
    } else {
      brandSlot.replaceChildren();
      brandSlot.classList.add("hidden");
    }

    el("lpPhone").textContent = snap.phoneDisplay || "—";
    el("lpSource").textContent = active ? (snap.sourceProcess || "Active") : t("waiting");
  }

  function renderAnnonce() {
    if (!state || !state.config) return;
    const c = state.config;
    const ids = Array.isArray(c.annonce_images) ? c.annonce_images.map(String) : [];
    const media = Array.isArray(c.annonce_media) && c.annonce_media.length
      ? c.annonce_media.map((m) => ({ id: String(m.id), kind: m.kind === "video" ? "video" : "image" }))
      : ids.map((id) => ({ id, kind: "image" }));
    const enabled = c.annonce_enabled !== false;
    const height = Number(c.annonce_height) || 22;
    const interval = Number(c.annonce_interval) || 6;

    const gallery = el("annonceGallery");
    const chip = el("annonceStatusChip");
    const rmBtn = el("btnRemoveAnnonce");
    const key = media.map((m) => `${m.id}:${m.kind}`).join(",");

    if (key !== renderedGalleryKey) {
      renderedGalleryKey = key;
      gallery.classList.toggle("is-empty", media.length === 0);
      if (!media.length) {
        gallery.replaceChildren(h("span", { className: "muted", text: t("adsEmpty") }));
      } else {
        gallery.replaceChildren(...media.map((item) => {
          const preview = item.kind === "video"
            ? h("video", { src: `/annonce/image/${encodeURIComponent(item.id)}`, muted: true, playsInline: true, preload: "metadata" })
            : h("img", { src: `/annonce/image/${encodeURIComponent(item.id)}`, alt: "Annonce", loading: "lazy" });
          const delBtn = h("button", {
            type: "button",
            className: "annonce-thumb-del",
            "aria-label": t("delete"),
            text: "×",
            onClick: async () => {
              try {
                await api(`/api/admin/annonce/${encodeURIComponent(item.id)}`, { method: "DELETE" });
                toast("OK", "info");
              } catch (err) { toast(err.message, "error"); }
            },
          });
          return h("div", { className: "annonce-thumb" }, [
            preview,
            item.kind === "video" ? h("span", { className: "annonce-kind-badge", text: "VIDÉO" }) : null,
            delBtn,
          ]);
        }));
      }
    }

    if (media.length > 0) {
      chip.textContent = enabled ? `${media.length} actif${media.length > 1 ? "s" : ""}` : `Masqué (${media.length})`;
      rmBtn.disabled = false;
    } else {
      chip.textContent = t("adsVoid");
      rmBtn.disabled = true;
    }

    el("cfgAnnonceEnabled").checked = enabled;
    const hSel = el("cfgAnnonceHeight");
    if ([...hSel.options].some((o) => Number(o.value) === height)) hSel.value = String(height);
    const iSel = el("cfgAnnonceInterval");
    if ([...iSel.options].some((o) => Number(o.value) === interval)) iSel.value = String(interval);
  }

  function closeRtc() {
    rtcStreamActive = false;
    rtcRequested = false;
    rtcPendingIce = [];
    if (rtcPc) { try { rtcPc.close(); } catch (_) {} rtcPc = null; }
    const lv = el("camLiveVideo");
    if (lv) { lv.srcObject = null; lv.classList.add("hidden"); }
    el("btnCamLiveFullscreen")?.classList.add("hidden");
  }

  function requestRtcStream() {
    if (!ws || ws.readyState !== WebSocket.OPEN || rtcRequested || rtcStreamActive) return;
    rtcRequested = true;
    try { ws.send(JSON.stringify({ type: "rtc_request" })); } catch (_) {}
  }

  async function handleRtcOffer(msg) {
    if (!msg.sdp || typeof RTCPeerConnection === "undefined") return;
    closeRtc();
    rtcRequested = true;
    const pc = new RTCPeerConnection({ iceServers: [] });
    rtcPc = pc;
    pc.addEventListener("track", (ev) => {
      const lv = el("camLiveVideo");
      lv.srcObject = (ev.streams && ev.streams[0]) ? ev.streams[0] : new MediaStream([ev.track]);
      lv.play().catch(() => {});
      lv.classList.remove("hidden");
      el("btnCamLiveFullscreen").classList.remove("hidden");
      el("camEmpty").classList.add("hidden");
      rtcStreamActive = true;
    });
    pc.addEventListener("icecandidate", (ev) => {
      if (ev.candidate && ws && ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify({ type: "rtc_ice", from: "admin", candidate: ev.candidate })); } catch (_) {}
      }
    });
    pc.addEventListener("connectionstatechange", () => {
      if (["failed", "disconnected", "closed"].includes(pc.connectionState) && rtcPc === pc) closeRtc();
    });
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      const queued = rtcPendingIce;
      rtcPendingIce = [];
      for (const c of queued) { try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {} }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (ws && ws.readyState === WebSocket.OPEN && rtcPc === pc) {
        ws.send(JSON.stringify({ type: "rtc_answer", sdp: pc.localDescription }));
      }
    } catch (_) {
      closeRtc();
    }
  }

  function renderCamera() {
    if (!state || !state.config) return;
    const c = state.config;
    const cam = state.camera || {};
    const enabled = !!c.camera_enabled;

    el("cfgCamEnabled").checked = enabled;
    el("cfgCamRecord").checked = c.camera_record_motion !== false;
    el("cfgCamFacing").value = c.camera_facing === "environment" ? "environment" : "user";
    el("cfgCamSensitivity").value = c.camera_sensitivity || "medium";
    el("cfgCamFps").value = String(c.camera_fps || 2);
    el("cfgCamWidth").value = String(c.camera_width || 480);

    const scorePct = Math.min(100, Math.round((Number(cam.motionScore) || 0) * 100));
    el("camMotionFill").style.setProperty("--pct", `${scorePct}%`);
    el("camMotionFill").className = cam.recording ? "meter-fill is-red" : "meter-fill";
    el("camMotionPct").textContent = `${scorePct}%`;

    const chip = el("camStatusChip");
    if (!enabled) chip.textContent = "Off";
    else if (cam.error) chip.textContent = cam.error === "https_required" ? t("camHttpsReq") : cam.error;
    else if (cam.recording) chip.textContent = `REC ${formatBytes(cam.activeSizeBytes)}`;
    else if (rtcStreamActive) chip.textContent = t("camLiveShort");
    else if (cam.connected) chip.textContent = t("camConnecting");
    else chip.textContent = t("waiting");

    el("camRecBadge").classList.toggle("hidden", !cam.recording);

    const liveVid = el("camLiveVideo");
    const empty = el("camEmpty");
    const fsBtn = el("btnCamLiveFullscreen");
    if (!enabled || !cam.connected) {
      if (rtcPc || rtcStreamActive) closeRtc();
      liveVid.classList.add("hidden");
      fsBtn.classList.add("hidden");
      empty.classList.remove("hidden");
      empty.textContent = !enabled ? t("camDisabled") : (cam.error === "https_required" ? t("camHttpsReq") : t("camWaiting"));
    } else if (rtcStreamActive) {
      liveVid.classList.remove("hidden");
      fsBtn.classList.remove("hidden");
      empty.classList.add("hidden");
    } else {
      empty.classList.remove("hidden");
      empty.textContent = t("camConnecting");
      requestRtcStream();
    }

    const evCount = Number(cam.eventCount) || 0;
    if (evCount !== camLastEventCount) {
      camLastEventCount = evCount;
      loadCameraClips();
    }
  }

  async function loadCameraClips() {
    try {
      const data = await api("/api/admin/camera/events");
      const events = data.events || [];
      el("camClipsTitle").textContent = `Clips (${events.length})`;
      const list = el("camClipsList");
      if (!events.length) {
        list.replaceChildren(h("span", { className: "muted", text: t("camNoClips") }));
        return;
      }
      list.replaceChildren(...events.map((ev) => {
        const dur = Number(ev.durationSeconds || 0).toFixed(1);
        const pct = Math.round((Number(ev.maxScore) || 0) * 100);
        const sub = ev.kind === "video"
          ? `VIDÉO · ${dur}s · ${formatBytes(ev.sizeBytes)} · ${pct}%`
          : `${ev.frameCount || 0} img · ${dur}s · ${pct}%`;
        return h("div", { className: "cam-clip-row" }, [
          h("div", { className: "cam-clip-meta" }, [
            h("strong", { text: formatDateTime(ev.startedAt) }),
            h("span", { text: sub }),
          ]),
          h("div", { className: "btn-row" }, [
            h("button", { type: "button", className: "btn btn-xs btn-primary", text: t("play"), onClick: () => openClipPlayer(ev.id) }),
            h("button", {
              type: "button",
              className: "btn btn-xs btn-danger-ghost",
              text: "×",
              onClick: async () => {
                try {
                  await api(`/api/admin/camera/events/${encodeURIComponent(ev.id)}`, { method: "DELETE" });
                  if (clipEventId === ev.id) closeClipPlayer();
                  loadCameraClips();
                } catch (err) { toast(err.message, "error"); }
              },
            }),
          ]),
        ]);
      }));
    } catch (_) {}
  }

  function renderClipFrame() {
    if (!clipFrames.length) return;
    el("camPlayerImg").src = `/api/admin/camera/events/${encodeURIComponent(clipEventId)}/${encodeURIComponent(clipFrames[clipIdx])}`;
    el("camPlayerScrub").value = String(clipIdx);
    el("camPlayerInfo").textContent = `${clipIdx + 1} / ${clipFrames.length}`;
  }

  function stopClipTimer() { if (clipTimer) { clearInterval(clipTimer); clipTimer = null; } }

  function setClipPlaying(playing) {
    clipPlaying = playing;
    el("btnClipPlayPause").textContent = playing ? t("pause") : t("play");
    stopClipTimer();
    if (clipMode === "video") {
      const vid = el("camPlayerVideo");
      vid.playbackRate = Math.max(0.5, Math.min(16, clipSpeed));
      if (playing) vid.play().catch(() => {});
      else vid.pause();
      return;
    }
    if (playing && clipFrames.length > 1) {
      const intervalMs = Math.max(16, Math.round(CLIP_BASE_MS / Math.max(1, clipSpeed)));
      const step = clipSpeed >= 8 ? Math.max(1, Math.round((clipSpeed * 40) / CLIP_BASE_MS)) : 1;
      clipTimer = setInterval(() => {
        clipIdx = (clipIdx + step) % clipFrames.length;
        renderClipFrame();
      }, step > 1 ? Math.max(20, Math.round((CLIP_BASE_MS * step) / Math.max(1, clipSpeed))) : intervalMs);
    }
  }

  async function openClipPlayer(eventId) {
    try {
      const data = await api(`/api/admin/camera/events/${encodeURIComponent(eventId)}`);
      const ev = data.event;
      if (!ev) return;
      stopClipTimer();
      const vid = el("camPlayerVideo");
      const img = el("camPlayerImg");
      const scrub = el("camPlayerScrub");
      const dl = el("btnClipDownload");
      clipEventId = ev.id;
      if (ev.kind === "video" && typeof ev.videoUrl === "string" && ev.videoUrl.startsWith("/api/admin/camera/events/")) {
        clipMode = "video";
        clipFrames = [];
        img.classList.add("hidden");
        vid.classList.remove("hidden");
        dl.href = ev.videoUrl;
        dl.download = `${String(ev.id).replace(/[^0-9_]/g, "")}_${String(ev.file || "clip.webm").replace(/[^A-Za-z0-9._-]/g, "") || "clip.webm"}`;
        dl.classList.remove("hidden");
        scrub.step = "0.1"; scrub.min = "0"; scrub.max = String(Math.max(1, Number(ev.durationSeconds) || 1)); scrub.value = "0";
        vid.src = `${ev.videoUrl}?t=${Date.now()}`;
        vid.playbackRate = Math.max(0.5, Math.min(16, clipSpeed));
        el("camPlayerInfo").textContent = `0:00 / ${formatSecs(ev.durationSeconds || 0)}`;
        el("camPlayer").classList.remove("hidden");
        setClipPlaying(true);
      } else if (ev.frames && ev.frames.length) {
        clipMode = "frames";
        clipFrames = ev.frames;
        clipIdx = 0;
        vid.pause(); vid.removeAttribute("src"); vid.classList.add("hidden"); dl.classList.add("hidden");
        img.classList.remove("hidden");
        scrub.step = "1"; scrub.min = "0"; scrub.max = String(Math.max(0, clipFrames.length - 1));
        el("camPlayer").classList.remove("hidden");
        renderClipFrame();
        setClipPlaying(true);
      }
    } catch (err) { toast(err.message, "error"); }
  }

  function closeClipPlayer() {
    setClipPlaying(false);
    const vid = el("camPlayerVideo");
    vid.pause(); vid.removeAttribute("src"); vid.load();
    clipEventId = ""; clipFrames = [];
    el("camPlayer").classList.add("hidden");
  }

  function renderSettings() {
    if (settingsDirty || !state || !state.config) return;
    const c = state.config;
    el("cfgPhoneFormat").value = c.phone_format || "auto-dz";
    el("cfgPhoneSep").value = c.phone_separator || "-";
    el("cfgTheme").value = c.theme || "dark";
    el("cfgLang").value = c.language || "fr";
    el("cfgAutoClear").value = c.auto_clear_seconds ?? 0;
    el("cfgOled").checked = c.oled_drift !== false;
    el("cfgSecretPin").value = "";
    el("cfgClearPin").checked = false;
    el("clearPinWrap").classList.toggle("hidden", !c.has_secret_pin);
    el("lblSecretPin").textContent = c.has_secret_pin ? t("secretPinActive") : t("secretPin");
  }

  function renderAll() {
    if (!state) return;
    renderHeader();
    renderPreview();
    renderAnnonce();
    renderCamera();
    renderSettings();
  }

  async function uploadAnnonceFiles(files) {
    if (!files || !files.length) return;
    const fd = new FormData();
    files.forEach((f) => fd.append("images", f));
    try {
      const resp = await fetch("/api/admin/annonce", {
        method: "POST",
        headers: { [ADMIN_HEADER]: "1" },
        body: fd,
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      const n = (data.added || []).length;
      const rej = Number(data.rejected || 0);
      toast(rej > 0 ? `+${n}, ${rej} rejected` : `+${n}`, rej > 0 ? "warning" : "success");
    } catch (err) { toast(err.message, "error"); }
  }

  function wireEvents() {
    document.querySelectorAll(".tab-ico").forEach((slot) => slot.replaceChildren(svgIcon(slot.dataset.ico, "ico-sm")));
    el("adsDropIcon").replaceChildren(svgIcon("upload"));
    document.querySelectorAll(".tab-btn").forEach((btn) => btn.addEventListener("click", () => setTab(btn.dataset.tab)));

    el("btnThemeToggle").addEventListener("click", () => {
      applyTheme(document.documentElement.dataset.adminTheme === "dark" ? "light" : "dark");
    });
    el("adminLangSelect").addEventListener("change", (e) => applyLang(e.target.value));

    el("btnPause").addEventListener("click", async () => {
      try {
        const next = !(state && state.config && state.config.paused);
        await api("/api/admin/pause", { method: "POST", body: JSON.stringify({ paused: next }) });
      } catch (err) { toast(err.message, "error"); }
    });
    el("btnToggleLock").addEventListener("click", async () => {
      try {
        const next = !(state && state.config && state.config.display_locked);
        await api("/api/admin/lock", { method: "POST", body: JSON.stringify({ locked: next }) });
      } catch (err) { toast(err.message, "error"); }
    });
    el("btnClear").addEventListener("click", async () => {
      try { await api("/api/admin/clear", { method: "POST", body: "{}" }); }
      catch (err) { toast(err.message, "error"); }
    });
    el("btnCopyUrl").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(el("displayUrlInput").value); toast(t("copied"), "success"); }
      catch (_) { el("displayUrlInput").select(); }
    });
    el("btnRotateToken").addEventListener("click", async () => {
      const ok = await confirmDialog({ title: t("rotateQr"), message: t("rotateConfirm"), danger: true });
      if (!ok) return;
      try { await api("/api/admin/rotate_token", { method: "POST", body: "{}" }); toast("OK", "success"); }
      catch (err) { toast(err.message, "error"); }
    });

    // Ads
    el("annonceFileInput").addEventListener("change", async (e) => {
      await uploadAnnonceFiles(e.target.files ? Array.from(e.target.files) : []);
      e.target.value = "";
    });
    const dz = el("adsDropzone");
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("is-dragover"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("is-dragover"); }));
    dz.addEventListener("drop", async (e) => {
      const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
      await uploadAnnonceFiles(files);
    });
    el("btnRemoveAnnonce").addEventListener("click", async () => {
      const ok = await confirmDialog({ title: t("adsDeleteAll"), message: t("adsDeleteConfirm"), danger: true });
      if (!ok) return;
      try { await api("/api/admin/annonce", { method: "DELETE" }); }
      catch (err) { toast(err.message, "error"); }
    });
    const pushCfg = (patch) => api("/api/admin/config", { method: "POST", body: JSON.stringify(patch) }).catch((err) => toast(err.message, "error"));
    el("cfgAnnonceEnabled").addEventListener("change", () => pushCfg({ annonce_enabled: el("cfgAnnonceEnabled").checked }));
    el("cfgAnnonceHeight").addEventListener("change", () => pushCfg({ annonce_height: Number(el("cfgAnnonceHeight").value) }));
    el("cfgAnnonceInterval").addEventListener("change", () => pushCfg({ annonce_interval: Number(el("cfgAnnonceInterval").value) }));

    // Camera
    el("cfgCamEnabled").addEventListener("change", () => pushCfg({ camera_enabled: el("cfgCamEnabled").checked }));
    el("cfgCamRecord").addEventListener("change", () => pushCfg({ camera_record_motion: el("cfgCamRecord").checked }));
    el("cfgCamFacing").addEventListener("change", () => pushCfg({ camera_facing: el("cfgCamFacing").value }));
    el("cfgCamSensitivity").addEventListener("change", () => pushCfg({ camera_sensitivity: el("cfgCamSensitivity").value }));
    el("cfgCamFps").addEventListener("change", () => pushCfg({ camera_fps: Number(el("cfgCamFps").value) }));
    el("cfgCamWidth").addEventListener("change", () => pushCfg({ camera_width: Number(el("cfgCamWidth").value) }));
    el("btnRefreshClips").addEventListener("click", loadCameraClips);
    el("btnDeleteAllClips").addEventListener("click", async () => {
      const ok = await confirmDialog({ title: t("camClear"), message: t("camClearConfirm"), danger: true });
      if (!ok) return;
      try { await api("/api/admin/camera/events", { method: "DELETE" }); closeClipPlayer(); loadCameraClips(); }
      catch (err) { toast(err.message, "error"); }
    });

    const vidEl = el("camPlayerVideo");
    el("btnClipPlayPause").addEventListener("click", () => setClipPlaying(!clipPlaying));
    el("camPlayerSpeed").addEventListener("change", () => {
      clipSpeed = Number(el("camPlayerSpeed").value) || 1;
      if (clipMode === "video") vidEl.playbackRate = Math.max(0.5, Math.min(16, clipSpeed));
      else if (clipPlaying) setClipPlaying(true);
    });
    vidEl.addEventListener("loadedmetadata", () => {
      if (isFinite(vidEl.duration) && vidEl.duration > 0) {
        el("camPlayerScrub").max = String(vidEl.duration);
        el("camPlayerInfo").textContent = `${formatSecs(vidEl.currentTime)} / ${formatSecs(vidEl.duration)}`;
      }
      vidEl.playbackRate = Math.max(0.5, Math.min(16, clipSpeed));
    });
    vidEl.addEventListener("timeupdate", () => {
      if (clipMode !== "video") return;
      el("camPlayerScrub").value = String(vidEl.currentTime || 0);
      const dur = isFinite(vidEl.duration) && vidEl.duration > 0 ? vidEl.duration : 0;
      el("camPlayerInfo").textContent = `${formatSecs(vidEl.currentTime)} / ${formatSecs(dur)}`;
    });
    vidEl.addEventListener("ended", () => {
      if (clipMode !== "video") return;
      vidEl.currentTime = 0; vidEl.play().catch(() => {});
    });
    const toggleFs = (target) => {
      if (!target) return;
      if (document.fullscreenElement === target) document.exitFullscreen?.().catch(() => {});
      else if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
    };
    el("btnCamLiveFullscreen").addEventListener("click", () => toggleFs(el("camMonitor")));
    el("btnClipFullscreen").addEventListener("click", () => toggleFs(el("camPlayer")));
    el("camLiveVideo").addEventListener("dblclick", () => toggleFs(el("camMonitor")));
    el("camPlayerImg").addEventListener("dblclick", () => toggleFs(el("camPlayer")));
    vidEl.addEventListener("dblclick", () => toggleFs(el("camPlayer")));
    document.addEventListener("fullscreenchange", () => {
      el("btnCamLiveFullscreen").textContent = document.fullscreenElement === el("camMonitor") ? "✕" : "⛶";
      el("btnClipFullscreen").textContent = document.fullscreenElement === el("camPlayer") ? "✕" : "⛶";
    });
    el("btnClosePlayer").addEventListener("click", () => {
      if (document.fullscreenElement === el("camPlayer")) document.exitFullscreen?.().catch(() => {});
      closeClipPlayer();
    });
    el("camPlayerScrub").addEventListener("input", () => {
      if (clipMode === "video") { vidEl.currentTime = Number(el("camPlayerScrub").value) || 0; return; }
      setClipPlaying(false); clipIdx = Number(el("camPlayerScrub").value) || 0; renderClipFrame();
    });

    // Settings
    ["cfgPhoneFormat", "cfgPhoneSep", "cfgTheme", "cfgLang", "cfgAutoClear", "cfgOled", "cfgSecretPin", "cfgClearPin"].forEach((id) => {
      el(id).addEventListener("input", () => { settingsDirty = true; });
      el(id).addEventListener("change", () => { settingsDirty = true; });
    });
    el("btnSaveSettings").addEventListener("click", async () => {
      try {
        const payload = {
          phone_format: el("cfgPhoneFormat").value,
          phone_separator: el("cfgPhoneSep").value,
          theme: el("cfgTheme").value,
          language: el("cfgLang").value,
          auto_clear_seconds: Number(el("cfgAutoClear").value || 0),
          oled_drift: el("cfgOled").checked,
        };
        const newPin = el("cfgSecretPin").value.trim();
        if (el("cfgClearPin").checked) payload.secret_pin = "";
        else if (newPin) {
          if (!/^\d{4,8}$/.test(newPin)) { toast(t("invalidPin"), "warning"); return; }
          payload.secret_pin = newPin;
        }
        await api("/api/admin/config", { method: "POST", body: JSON.stringify(payload) });
        settingsDirty = false;
        toast(t("settingsSaved"), "success");
      } catch (err) { toast(err.message, "error"); }
    });
  }

  function connectWs() {
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    try { ws = new WebSocket(`${proto}//${window.location.host}/ws/admin`); }
    catch (_) {
      wsReconnectTimer = setTimeout(connectWs, wsReconnectDelay);
      wsReconnectDelay = Math.min(wsReconnectDelay * 1.5, 10000);
      return;
    }
    ws.addEventListener("open", () => { wsReconnectDelay = 1500; });
    ws.addEventListener("message", async (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "admin_state") {
          state = msg;
          renderAll();
        } else if (msg.type === "rtc_offer") {
          await handleRtcOffer(msg);
        } else if (msg.type === "rtc_ice" && msg.from === "phone" && msg.candidate) {
          if (rtcPc && rtcPc.remoteDescription) await rtcPc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          else if (rtcPc) rtcPendingIce.push(msg.candidate);
        }
      } catch (_) {}
    });
    ws.addEventListener("close", () => {
      closeRtc();
      wsReconnectTimer = setTimeout(connectWs, wsReconnectDelay);
      wsReconnectDelay = Math.min(wsReconnectDelay * 1.5, 10000);
    });
  }

  window.addEventListener("pagehide", () => {
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
    closeRtc();
    if (ws) { try { ws.close(); } catch (_) {} ws = null; }
  });

  applyTheme(localStorage.getItem(LS_THEME) || "light");
  wireEvents();
  applyLang(lang);
  setTab(currentTab);
  connectWs();
})();
