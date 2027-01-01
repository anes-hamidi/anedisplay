(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const ADMIN_HEADER = "X-AneDisplay-Admin";
  const LS_THEME = "ad_admin_theme";
  const LS_LANG = "ad_admin_lang";
  const CLIP_BASE_MS = 350;
  const VALID_VIEWS = ["qr", "ads", "camera", "settings"];

  const VIEW_SIZES = {
    qr: { w: 375, h: 595 },
    ads: { w: 430, h: 520 },
    camera: { w: 460, h: 590 },
    settings: { w: 410, h: 615 },
  };

  const ICONS = {
    qr: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M3 14h7v7H3z", "M14 14h3v3h-3z", "M20 14v.01", "M17 20h3v-3"],
    image: ["M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", "m21 15-5-5L5 21"],
    camera: ["M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z", "M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
    settings: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 .99-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51.99H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"],
    pin: ["M12 17v5", "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"],
    close: ["M18 6 6 18", "m6 6 12 12"],
    upload: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m17 8-5-5-5 5", "M12 3v12"],
    folder: ["M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"],
    trash: ["M3 6h18", "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"],
    refresh: ["M21 12a9 9 0 1 1-2.64-6.36", "M21 3v6h-6"],
  };

  const I18N = {
    fr: {
      tabQr: "QR",
      tabAds: "Ads",
      tabCam: "Cam",
      clear: "Effacer",
      waiting: "En attente",
      copy: "Copier",
      copied: "Lien copié.",
      openDisplay: "Ouvrir l'écran",
      rotateQr: "Régénérer",
      rotateConfirm: "Régénérer le lien ? L'écran actuel sera déconnecté.",
      step1: "Connectez le téléphone au même Wi-Fi que le PC.",
      step2: "Scannez le QR code ci-dessus.",
      step3: "Sur l'avertissement HTTPS : Avancé → Continuer.",
      qrHint: "5 appuis coin haut-droit sur le téléphone (Ctrl+Shift+L sur PC).",
      adsTitle: "Annonces",
      add: "Ajouter",
      adsDropTitle: "Glissez images ou vidéos ici",
      adsDropSub: "Images ≤ 5 Mo · Vidéos ≤ 25 Mo · max 20",
      adsShow: "Afficher",
      adsHeight: "Hauteur",
      adsDuration: "Durée",
      adsEmpty: "Aucun média ajouté.",
      adsVoid: "Vide",
      adsDeleteAll: "Tout supprimer",
      adsDeleteConfirm: "Supprimer tous les médias d'annonce ?",
      camTitle: "Caméra",
      camActive: "Active",
      camMotion: "Mouvement",
      camRecord: "Enregistrer mouvement",
      camFacing: "Objectif",
      camFront: "Avant",
      camRear: "Arrière",
      camSens: "Sensibilité",
      camLow: "Faible",
      camMed: "Moyenne",
      camHigh: "Élevée",
      camQuality: "Qualité",
      camDisabled: "Caméra désactivée",
      camWaiting: "En attente du téléphone…",
      camConnecting: "Connexion du flux…",
      camHttpsReq: "HTTPS requis",
      camNoClips: "Aucun mouvement enregistré.",
      camClear: "Vider",
      camClearConfirm: "Supprimer tous les clips enregistrés ?",
      play: "Lire",
      pause: "Pause",
      groupApp: "Application PC",
      uiTheme: "Thème",
      themeDark: "Sombre",
      themeLight: "Clair",
      uiLang: "Langue",
      autostart: "Démarrer avec Windows",
      settingsDisplay: "Écran & Format",
      save: "Enregistrer",
      phoneFormat: "Format numéro",
      phoneSep: "Séparateur",
      screenTheme: "Thème écran",
      screenLang: "Direction écran",
      autoClear: "Effacer auto (s)",
      secretPin: "PIN secret",
      secretPinActive: "PIN (actif)",
      oled: "Anti-marquage OLED",
      clearPin: "Supprimer PIN",
      adsFolder: "Dossier Annonces",
      recFolder: "Dossier Clips",
      checkUpdates: "Vérifier les mises à jour",
      openAdmin: "Tableau avancé (/admin)",
      quitApp: "Quitter AneDisplay",
      quitConfirm: "Arrêter AneDisplay et fermer le serveur ?",
      cancel: "Annuler",
      confirm: "Confirmer",
      settingsSaved: "Paramètres enregistrés.",
      invalidPin: "PIN invalide (4–8 chiffres).",
      bridgeOn: "Bridge actif",
      bridgeOff: "Bridge off",
    },
    en: {
      tabQr: "QR",
      tabAds: "Ads",
      tabCam: "Cam",
      clear: "Clear",
      waiting: "Waiting",
      copy: "Copy",
      copied: "Link copied.",
      openDisplay: "Open display",
      rotateQr: "Rotate QR",
      rotateConfirm: "Regenerate link? Current screens will be disconnected.",
      step1: "Connect the phone to the same Wi-Fi network as this PC.",
      step2: "Scan the QR code above.",
      step3: "On the one-time HTTPS warning: Advanced → Proceed.",
      qrHint: "5 taps top-right corner on phone (Ctrl+Shift+L on PC).",
      adsTitle: "Ads",
      add: "Add",
      adsDropTitle: "Drop images or videos here",
      adsDropSub: "Images ≤ 5 MB · Videos ≤ 25 MB · max 20",
      adsShow: "Show",
      adsHeight: "Height",
      adsDuration: "Slide",
      adsEmpty: "No media uploaded.",
      adsVoid: "Empty",
      adsDeleteAll: "Delete all",
      adsDeleteConfirm: "Delete all announcement media?",
      camTitle: "Camera",
      camActive: "On",
      camMotion: "Motion",
      camRecord: "Record motion",
      camFacing: "Lens",
      camFront: "Front",
      camRear: "Rear",
      camSens: "Sensitivity",
      camLow: "Low",
      camMed: "Medium",
      camHigh: "High",
      camQuality: "Quality",
      camDisabled: "Camera disabled",
      camWaiting: "Waiting for phone…",
      camConnecting: "Connecting feed…",
      camHttpsReq: "HTTPS required",
      camNoClips: "No motion clips recorded.",
      camClear: "Clear",
      camClearConfirm: "Delete all recorded clips?",
      play: "Play",
      pause: "Pause",
      groupApp: "Desktop App",
      uiTheme: "Theme",
      themeDark: "Dark",
      themeLight: "Light",
      uiLang: "Language",
      autostart: "Start with Windows",
      settingsDisplay: "Screen & Format",
      save: "Save",
      phoneFormat: "Phone format",
      phoneSep: "Separator",
      screenTheme: "Screen theme",
      screenLang: "Screen direction",
      autoClear: "Auto-clear (s)",
      secretPin: "Secret PIN",
      secretPinActive: "PIN (active)",
      oled: "OLED anti burn-in",
      clearPin: "Remove PIN",
      adsFolder: "Ads folder",
      recFolder: "Clips folder",
      checkUpdates: "Check for updates",
      openAdmin: "Advanced dashboard (/admin)",
      quitApp: "Quit AneDisplay",
      quitConfirm: "Stop AneDisplay and shut down the server?",
      cancel: "Cancel",
      confirm: "Confirm",
      settingsSaved: "Settings saved.",
      invalidPin: "Invalid PIN (4–8 digits).",
      bridgeOn: "Bridge on",
      bridgeOff: "Bridge off",
    },
    ar: {
      tabQr: "QR",
      tabAds: "إعلان",
      tabCam: "كاميرا",
      clear: "مسح",
      waiting: "في الانتظار",
      copy: "نسخ",
      copied: "تم نسخ الرابط.",
      openDisplay: "فتح الشاشة",
      rotateQr: "تجديد",
      rotateConfirm: "تجديد الرابط؟ سيتم فصل الشاشات المتصلة.",
      step1: "وصّل الهاتف بنفس شبكة Wi-Fi المتصل بها الحاسوب.",
      step2: "امسح رمز QR أعلاه.",
      step3: "عند تحذير HTTPS لمرة واحدة: إعدادات متقدمة ← متابعة.",
      qrHint: "5 نقرات في الزاوية العليا على الهاتف (Ctrl+Shift+L على الحاسوب).",
      adsTitle: "الإعلانات",
      add: "إضافة",
      adsDropTitle: "أسقط الصور أو الفيديوهات هنا",
      adsDropSub: "صور ≤ 5 MB · فيديو ≤ 25 MB · بحد أقصى 20",
      adsShow: "عرض",
      adsHeight: "الارتفاع",
      adsDuration: "المدة",
      adsEmpty: "لا توجد ملفات.",
      adsVoid: "فارغ",
      adsDeleteAll: "حذف الكل",
      adsDeleteConfirm: "هل تريد حذف جميع الإعلانات؟",
      camTitle: "الكاميرا",
      camActive: "مفعلة",
      camMotion: "الحركة",
      camRecord: "تسجيل الحركة",
      camFacing: "العدسة",
      camFront: "الأمامية",
      camRear: "الخلفية",
      camSens: "الحساسية",
      camLow: "منخفضة",
      camMed: "متوسطة",
      camHigh: "عالية",
      camQuality: "الجودة",
      camDisabled: "الكاميرا معطلة",
      camWaiting: "في انتظار الهاتف…",
      camConnecting: "جارٍ الاتصال…",
      camHttpsReq: "يتطلب HTTPS",
      camNoClips: "لا توجد مقاطع مسجلة.",
      camClear: "مسح الكل",
      camClearConfirm: "هل تريد حذف جميع المقاطع؟",
      play: "تشغيل",
      pause: "إيقاف",
      groupApp: "تطبيق الحاسوب",
      uiTheme: "السمة",
      themeDark: "داكن",
      themeLight: "فاتح",
      uiLang: "اللغة",
      autostart: "التشغيل مع ويندوز",
      settingsDisplay: "الشاشة والتنسيق",
      save: "حفظ",
      phoneFormat: "تنسيق الرقم",
      phoneSep: "الفاصل",
      screenTheme: "سمة الشاشة",
      screenLang: "اتجاه الشاشة",
      autoClear: "مسح تلقائي (ث)",
      secretPin: "رمز PIN",
      secretPinActive: "PIN (مفعل)",
      oled: "حماية OLED",
      clearPin: "حذف PIN",
      adsFolder: "مجلد الإعلانات",
      recFolder: "مجلد المقاطع",
      checkUpdates: "التحقق من التحديثات",
      openAdmin: "لوحة التحكم المتقدمة (/admin)",
      quitApp: "إغلاق AneDisplay",
      quitConfirm: "إيقاف AneDisplay وإغلاق الخادم؟",
      cancel: "إلغاء",
      confirm: "تأكيد",
      settingsSaved: "تم الحفظ.",
      invalidPin: "رمز PIN غير صالح (4–8 أرقام).",
      bridgeOn: "الجسر نشط",
      bridgeOff: "الجسر متوقف",
    },
  };

  const qs = new URLSearchParams(window.location.search);
  const inWebViewHost = !!(window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === "function");

  let lang = qs.get("lang") || localStorage.getItem(LS_LANG) || "fr";
  let theme = qs.get("theme") || localStorage.getItem(LS_THEME) || "dark";
  let currentView = VALID_VIEWS.includes(qs.get("view")) ? qs.get("view") : "qr";
  let isPinned = qs.get("pinned") === "1";
  let state = null;
  let settingsDirty = false;
  let renderedAdsKey = "";
  let camLastEventCount = -1;
  let camClipsLoaded = false;
  let panelVisible = true;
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

  function postHost(msg) {
    if (inWebViewHost) {
      try { window.chrome.webview.postMessage(msg); } catch (_) {}
    }
  }

  function t(key) {
    const dict = I18N[lang] || I18N.fr;
    return dict[key] || I18N.fr[key] || key;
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
    setTimeout(() => node.remove(), 2800);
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
              h("button", { type: "button", className: "btn btn-subtle btn-sm", text: t("cancel"), onClick: () => close(false) }),
              h("button", { type: "button", className: danger ? "btn btn-danger btn-sm" : "btn btn-primary btn-sm", text: t("confirm"), onClick: () => close(true) }),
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

  function applyTheme(next, notifyHost) {
    theme = next === "light" ? "light" : "dark";
    document.documentElement.dataset.panelTheme = theme;
    localStorage.setItem(LS_THEME, theme);
    el("uiThemeSelect").value = theme;
    if (notifyHost) postHost({ type: "ui_prefs", theme, lang });
  }

  function applyLang(next, notifyHost) {
    lang = I18N[next] ? next : "fr";
    localStorage.setItem(LS_LANG, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    el("uiLangSelect").value = lang;

    el("lblTabQr").textContent = t("tabQr");
    el("lblTabAds").textContent = t("tabAds");
    el("lblTabCamera").textContent = t("tabCam");
    el("btnClear").textContent = t("clear");
    el("btnCopyUrl").textContent = t("copy");
    el("btnOpenDisplay").textContent = t("openDisplay");
    el("btnRotateToken").textContent = t("rotateQr");
    el("lblStep1").textContent = t("step1");
    el("lblStep2").textContent = t("step2");
    el("lblStep3").textContent = t("step3");
    el("lblQrHint").textContent = t("qrHint");
    el("lblAdsTitle").textContent = t("adsTitle");
    el("lblAdsAdd").textContent = t("add");
    el("lblAdsDropTitle").textContent = t("adsDropTitle");
    el("lblAdsDropSub").textContent = t("adsDropSub");
    el("lblAdsShow").textContent = t("adsShow");
    el("lblAdsHeight").textContent = t("adsHeight");
    el("lblAdsDuration").textContent = t("adsDuration");
    el("lblCamLive").textContent = t("camTitle");
    el("lblCamEnabled").textContent = t("camActive");
    el("lblCamMotion").textContent = t("camMotion");
    el("lblCamRecord").textContent = t("camRecord");
    el("lblCamFacing").textContent = t("camFacing");
    el("optFacingUser").textContent = t("camFront");
    el("optFacingEnv").textContent = t("camRear");
    el("lblCamSens").textContent = t("camSens");
    el("optSensLow").textContent = t("camLow");
    el("optSensMed").textContent = t("camMed");
    el("optSensHigh").textContent = t("camHigh");
    el("lblCamQuality").textContent = t("camQuality");
    el("lblGroupApp").textContent = t("groupApp");
    el("lblUiTheme").textContent = t("uiTheme");
    el("optThemeDark").textContent = t("themeDark");
    el("optThemeLight").textContent = t("themeLight");
    el("lblUiLang").textContent = t("uiLang");
    el("lblAutostart").textContent = t("autostart");
    el("lblSettingsDisplay").textContent = t("settingsDisplay");
    el("btnSaveSettings").textContent = t("save");
    el("lblPhoneFormat").textContent = t("phoneFormat");
    el("lblPhoneSep").textContent = t("phoneSep");
    el("lblScreenTheme").textContent = t("screenTheme");
    el("lblScreenLang").textContent = t("screenLang");
    el("lblAutoClear").textContent = t("autoClear");
    el("lblOled").textContent = t("oled");
    el("lblClearPin").textContent = t("clearPin");
    el("btnSettingsAdsFolder").textContent = t("adsFolder");
    el("btnSettingsRecFolder").textContent = t("recFolder");
    el("btnCheckUpdates").textContent = t("checkUpdates");
    el("btnOpenAdmin").textContent = t("openAdmin");
    el("btnQuitApp").textContent = t("quitApp");

    if (notifyHost) postHost({ type: "ui_prefs", theme, lang });
    renderAll();
  }

  function updatePinButton() {
    const btn = el("btnPin");
    btn.classList.toggle("hidden", currentView !== "camera" || !inWebViewHost);
    btn.classList.toggle("is-pinned", isPinned);
  }

  function setView(view, notifySize) {
    currentView = VALID_VIEWS.includes(view) ? view : "qr";
    panelVisible = true;
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      const active = btn.dataset.view === currentView;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    VALID_VIEWS.forEach((v) => el(`view-${v}`).classList.toggle("hidden", v !== currentView));
    updatePinButton();
    if (currentView !== "camera") {
      closeRtc();
      closeClipPlayer();
    }
    if (state) {
      renderActiveView();
    }
    if (currentView === "camera" && !camClipsLoaded) {
      camClipsLoaded = true;
      camLastEventCount = Number((state && state.camera && state.camera.eventCount) || 0);
      loadCameraClips();
    }
    if (notifySize) {
      const sz = VIEW_SIZES[currentView] || VIEW_SIZES.qr;
      postHost({ type: "panel_view", view: currentView, width: sz.w, height: sz.h });
    }
  }

  function renderNavBadges() {
    if (!state) return;
    const displays = Number(state.connectedDisplays) || 0;
    const dotQr = el("dotQr");
    dotQr.classList.remove("hidden", "is-live");
    if (displays > 0) dotQr.classList.add("is-live");

    const count = Array.isArray(state.config && state.config.annonce_images) ? state.config.annonce_images.length : 0;
    const badgeAds = el("badgeAds");
    badgeAds.textContent = String(count);
    badgeAds.classList.toggle("hidden", count <= 0);

    const cam = state.camera || {};
    const camOn = !!(state.config && state.config.camera_enabled);
    const dotCam = el("dotCam");
    if (cam.recording) {
      dotCam.className = "nav-dot is-rec";
    } else if (camOn && cam.connected) {
      dotCam.className = "nav-dot is-live";
    } else {
      dotCam.className = "nav-dot hidden";
    }
  }

  function renderQr() {
    if (!state) return;
    const candidates = Array.isArray(state.lanCandidates) ? state.lanCandidates.filter(Boolean) : [];
    const sel = el("lanIpSelect");
    const chip = el("lanIpChip");
    if (candidates.length > 1) {
      const key = candidates.join(",");
      if (sel.dataset.key !== key) {
        sel.dataset.key = key;
        sel.replaceChildren(...candidates.map((ip) => h("option", { value: ip, text: `${ip}:${state.port}` })));
      }
      sel.value = state.lanIp || candidates[0];
      sel.classList.remove("hidden");
      chip.classList.add("hidden");
    } else {
      sel.classList.add("hidden");
      chip.classList.remove("hidden");
      chip.textContent = `${state.lanIp}:${state.port}`;
    }
    const bChip = el("bridgeChip");
    bChip.textContent = state.bridgeConnected ? t("bridgeOn") : t("bridgeOff");
    bChip.classList.toggle("is-on", !!state.bridgeConnected);

    const displays = Number(state.connectedDisplays) || 0;
    el("displaysChip").textContent = `${displays}`;

    const urlInput = el("displayUrlInput");
    if (urlInput.value !== state.displayUrl) {
      urlInput.value = state.displayUrl || "";
      el("qrImg").src = `/api/admin/qr.svg?t=${Date.now()}`;
    }

    const snap = state.snapshot || {};
    const paused = !!(state.config && state.config.paused);
    const active = snap.state === "active" && !!snap.phoneDisplay;
    const live = active && !paused;
    el("liveCard").classList.toggle("is-active", live);

    const sChip = el("liveStatusChip");
    sChip.textContent = paused ? "pause" : (snap.state || "idle");
    sChip.className = live ? "chip is-live" : "chip";

    const brand = el("liveBrand");
    const parts = [];
    if (active && snap.operator && snap.operator.name) {
      parts.push(h("span", { className: "live-pill", text: `${snap.operator.name}${snap.operator.prefix ? " " + snap.operator.prefix : ""}` }));
    }
    if (active && snap.country && snap.country.code) {
      const cName = lang === "ar" ? (snap.country.nameAr || snap.country.name) : (lang === "en" ? (snap.country.nameEn || snap.country.name) : (snap.country.name || snap.country.iso));
      parts.push(h("span", { className: "live-pill", text: `${cName} +${snap.country.code}` }));
    }
    brand.replaceChildren(...parts);
    brand.classList.toggle("hidden", parts.length === 0);

    el("livePhone").textContent = snap.phoneDisplay || "—";
    el("liveSource").textContent = active ? (snap.sourceProcess || "Active") : t("waiting");
  }

  async function reorderAds(ids) {
    try {
      await api("/api/admin/annonce/reorder", { method: "POST", body: JSON.stringify({ order: ids }) });
    } catch (err) { toast(err.message, "error"); }
  }

  function renderAds() {
    if (!state || !state.config) return;
    const c = state.config;
    const ids = Array.isArray(c.annonce_images) ? c.annonce_images.map(String) : [];
    const media = Array.isArray(c.annonce_media) && c.annonce_media.length
      ? c.annonce_media.map((m) => ({ id: String(m.id), kind: m.kind === "video" ? "video" : "image" }))
      : ids.map((id) => ({ id, kind: "image" }));
    const enabled = c.annonce_enabled !== false;
    const height = Number(c.annonce_height) || 22;
    const interval = Number(c.annonce_interval) || 6;

    const chip = el("adsStatusChip");
    chip.textContent = media.length > 0 ? (enabled ? `${media.length}` : `Off (${media.length})`) : t("adsVoid");
    chip.className = media.length > 0 && enabled ? "chip is-live" : "chip";
    el("btnClearAds").disabled = media.length === 0;

    el("cfgAnnonceEnabled").checked = enabled;
    const hSel = el("cfgAnnonceHeight");
    if ([...hSel.options].some((o) => Number(o.value) === height)) hSel.value = String(height);
    const iSel = el("cfgAnnonceInterval");
    if ([...iSel.options].some((o) => Number(o.value) === interval)) iSel.value = String(interval);

    const key = media.map((m) => `${m.id}:${m.kind}`).join(",");
    if (key === renderedAdsKey) return;
    renderedAdsKey = key;

    const grid = el("adsGrid");
    grid.classList.toggle("is-empty", media.length === 0);
    if (!media.length) {
      grid.replaceChildren(h("span", { className: "muted", text: t("adsEmpty") }));
      return;
    }

    grid.replaceChildren(...media.map((item, idx) => {
      const preview = item.kind === "video"
        ? h("video", { src: `/annonce/image/${encodeURIComponent(item.id)}`, muted: true, playsInline: true, preload: "metadata" })
        : h("img", { src: `/annonce/image/${encodeURIComponent(item.id)}`, alt: "Ad", loading: "lazy" });

      const moveItem = (delta) => {
        const target = idx + delta;
        if (target < 0 || target >= ids.length) return;
        const copy = ids.slice();
        const tmp = copy[idx];
        copy[idx] = copy[target];
        copy[target] = tmp;
        reorderAds(copy);
      };

      return h("div", { className: "ad-card" }, [
        preview,
        item.kind === "video" ? h("span", { className: "ad-kind", text: "VIDEO" }) : null,
        h("button", {
          type: "button",
          className: "ad-btn del",
          text: "×",
          "aria-label": "Delete",
          onClick: async () => {
            try { await api(`/api/admin/annonce/${encodeURIComponent(item.id)}`, { method: "DELETE" }); }
            catch (err) { toast(err.message, "error"); }
          },
        }),
        h("div", { className: "ad-actions" }, [
          h("button", { type: "button", className: "ad-btn", text: "‹", disabled: idx === 0, onClick: () => moveItem(-1) }),
          h("button", { type: "button", className: "ad-btn", text: "›", disabled: idx === ids.length - 1, onClick: () => moveItem(1) }),
        ]),
      ]);
    }));
  }

  function closeRtc() {
    rtcStreamActive = false;
    rtcRequested = false;
    rtcPendingIce = [];
    if (rtcPc) { try { rtcPc.close(); } catch (_) {} rtcPc = null; }
    const lv = el("camLiveVideo");
    if (lv) { lv.srcObject = null; lv.classList.add("hidden"); }
    el("btnCamFs")?.classList.add("hidden");
  }

  function requestRtcStream() {
    if (currentView !== "camera" || !ws || ws.readyState !== WebSocket.OPEN || rtcRequested || rtcStreamActive) return;
    rtcRequested = true;
    try { ws.send(JSON.stringify({ type: "rtc_request" })); } catch (_) {}
  }

  async function handleRtcOffer(msg) {
    if (currentView !== "camera" || !msg.sdp || typeof RTCPeerConnection === "undefined") return;
    closeRtc();
    rtcRequested = true;
    const pc = new RTCPeerConnection({ iceServers: [] });
    rtcPc = pc;
    pc.addEventListener("track", (ev) => {
      const lv = el("camLiveVideo");
      lv.srcObject = (ev.streams && ev.streams[0]) ? ev.streams[0] : new MediaStream([ev.track]);
      lv.play().catch(() => {});
      lv.classList.remove("hidden");
      el("btnCamFs").classList.remove("hidden");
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
    } catch (_) { closeRtc(); }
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

    const pct = Math.min(100, Math.round((Number(cam.motionScore) || 0) * 100));
    el("camMotionFill").style.setProperty("--pct", `${pct}%`);
    el("camMotionFill").className = cam.recording ? "meter-fill is-red" : "meter-fill";
    el("camMotionPct").textContent = `${pct}%`;

    const chip = el("camStatusChip");
    if (!enabled) { chip.textContent = "Off"; chip.className = "chip"; }
    else if (cam.error) { chip.textContent = cam.error === "https_required" ? t("camHttpsReq") : cam.error; chip.className = "chip"; }
    else if (cam.recording) { chip.textContent = `REC ${formatBytes(cam.activeSizeBytes)}`; chip.className = "chip is-rec"; }
    else if (rtcStreamActive) { chip.textContent = "LIVE"; chip.className = "chip is-live"; }
    else if (cam.connected) { chip.textContent = "…"; chip.className = "chip"; }
    else { chip.textContent = t("waiting"); chip.className = "chip"; }

    el("camRecBadge").classList.toggle("hidden", !cam.recording);

    const liveVid = el("camLiveVideo");
    const empty = el("camEmpty");
    const fsBtn = el("btnCamFs");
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
      if (currentView === "camera") requestRtcStream();
    }

    const evCount = Number(cam.eventCount) || 0;
    if (currentView === "camera" && (!camClipsLoaded || evCount !== camLastEventCount)) {
      camClipsLoaded = true;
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
          ? `VIDEO · ${dur}s · ${formatBytes(ev.sizeBytes)} · ${pct}%`
          : `${ev.frameCount || 0} img · ${dur}s · ${pct}%`;
        return h("div", { className: "clip-row" }, [
          h("div", { className: "clip-meta" }, [
            h("strong", { text: formatDateTime(ev.startedAt) }),
            h("span", { text: sub }),
          ]),
          h("div", { className: "btn-row tight" }, [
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
    el("camPlayerInfo").textContent = `${clipIdx + 1}/${clipFrames.length}`;
  }

  function stopClipTimer() { if (clipTimer) { clearInterval(clipTimer); clipTimer = null; } }

  function setClipPlaying(playing) {
    clipPlaying = playing;
    el("btnClipPlay").textContent = playing ? t("pause") : t("play");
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
        el("camPlayerInfo").textContent = `0:00/${formatSecs(ev.durationSeconds || 0)}`;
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

  function renderActiveView() {
    if (!state) return;
    if (currentView === "qr") renderQr();
    else if (currentView === "ads") renderAds();
    else if (currentView === "camera") renderCamera();
    else if (currentView === "settings") renderSettings();
  }

  function renderAll() {
    if (!state) return;
    renderNavBadges();
    if (!panelVisible) return;
    renderActiveView();
  }

  async function uploadAdFiles(files) {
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
      toast(`+${n}`, data.rejected ? "warning" : "success");
    } catch (err) { toast(err.message, "error"); }
  }

  function wireEvents() {
    document.querySelectorAll(".nav-ico").forEach((s) => s.replaceChildren(svgIcon(s.dataset.ico)));
    el("btnPin").replaceChildren(svgIcon("pin"));
    el("btnClose").replaceChildren(svgIcon("close"));
    el("adsDropIcon").replaceChildren(svgIcon("upload", "ico-lg"));
    el("btnOpenAdsFolder").replaceChildren(svgIcon("folder"));
    el("btnClearAds").replaceChildren(svgIcon("trash"));
    el("btnRefreshClips").replaceChildren(svgIcon("refresh"));
    el("btnOpenRecFolder").replaceChildren(svgIcon("folder"));
    el("btnClearClips").replaceChildren(svgIcon("trash"));

    if (!inWebViewHost) {
      el("autostartRow").classList.add("hidden");
      el("btnOpenAdsFolder").classList.add("hidden");
      el("btnOpenRecFolder").classList.add("hidden");
      el("btnSettingsAdsFolder").classList.add("hidden");
      el("btnSettingsRecFolder").classList.add("hidden");
      el("btnCheckUpdates").classList.add("hidden");
    } else if (qs.has("autostart")) {
      el("cfgAutostart").checked = qs.get("autostart") === "1";
    }

    document.querySelectorAll(".nav-btn").forEach((btn) => btn.addEventListener("click", () => setView(btn.dataset.view, true)));
    el("btnClose").addEventListener("click", () => {
      if (inWebViewHost) postHost({ type: "panel_close" });
      else window.close();
    });
    el("btnPin").addEventListener("click", () => {
      isPinned = !isPinned;
      updatePinButton();
      postHost({ type: "panel_pin", pinned: isPinned });
    });

    // QR
    el("lanIpSelect").addEventListener("change", async (e) => {
      try {
        await api("/api/admin/lan_ip", { method: "POST", body: JSON.stringify({ lanIp: e.target.value }) });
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
    el("btnOpenDisplay").addEventListener("click", () => {
      if (inWebViewHost) postHost({ type: "open_display" });
      else window.open("/", "_blank", "noopener");
    });
    el("btnRotateToken").addEventListener("click", async () => {
      const ok = await confirmDialog({ title: t("rotateQr"), message: t("rotateConfirm"), danger: true });
      if (!ok) return;
      try { await api("/api/admin/rotate_token", { method: "POST", body: "{}" }); toast("OK", "success"); }
      catch (err) { toast(err.message, "error"); }
    });

    // Ads
    const pushCfg = (patch) => api("/api/admin/config", { method: "POST", body: JSON.stringify(patch) }).catch((err) => toast(err.message, "error"));
    el("adsFileInput").addEventListener("change", async (e) => {
      await uploadAdFiles(e.target.files ? Array.from(e.target.files) : []);
      e.target.value = "";
    });
    const dz = el("adsDropzone");
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("is-dragover"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("is-dragover"); }));
    dz.addEventListener("drop", async (e) => {
      await uploadAdFiles(e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : []);
    });
    el("btnOpenAdsFolder").addEventListener("click", () => postHost({ type: "open_folder", target: "annonces" }));
    el("btnClearAds").addEventListener("click", async () => {
      const ok = await confirmDialog({ title: t("adsDeleteAll"), message: t("adsDeleteConfirm"), danger: true });
      if (!ok) return;
      try { await api("/api/admin/annonce", { method: "DELETE" }); }
      catch (err) { toast(err.message, "error"); }
    });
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
    el("btnOpenRecFolder").addEventListener("click", () => postHost({ type: "open_folder", target: "recordings" }));
    el("btnClearClips").addEventListener("click", async () => {
      const ok = await confirmDialog({ title: t("camClear"), message: t("camClearConfirm"), danger: true });
      if (!ok) return;
      try { await api("/api/admin/camera/events", { method: "DELETE" }); closeClipPlayer(); loadCameraClips(); }
      catch (err) { toast(err.message, "error"); }
    });

    const vidEl = el("camPlayerVideo");
    el("btnClipPlay").addEventListener("click", () => setClipPlaying(!clipPlaying));
    el("camPlayerSpeed").addEventListener("change", () => {
      clipSpeed = Number(el("camPlayerSpeed").value) || 1;
      if (clipMode === "video") vidEl.playbackRate = Math.max(0.5, Math.min(16, clipSpeed));
      else if (clipPlaying) setClipPlaying(true);
    });
    vidEl.addEventListener("loadedmetadata", () => {
      if (isFinite(vidEl.duration) && vidEl.duration > 0) {
        el("camPlayerScrub").max = String(vidEl.duration);
        el("camPlayerInfo").textContent = `${formatSecs(vidEl.currentTime)}/${formatSecs(vidEl.duration)}`;
      }
      vidEl.playbackRate = Math.max(0.5, Math.min(16, clipSpeed));
    });
    vidEl.addEventListener("timeupdate", () => {
      if (clipMode !== "video") return;
      el("camPlayerScrub").value = String(vidEl.currentTime || 0);
      const dur = isFinite(vidEl.duration) && vidEl.duration > 0 ? vidEl.duration : 0;
      el("camPlayerInfo").textContent = `${formatSecs(vidEl.currentTime)}/${formatSecs(dur)}`;
    });
    vidEl.addEventListener("ended", () => { if (clipMode === "video") { vidEl.currentTime = 0; vidEl.play().catch(() => {}); } });
    const toggleFs = (target) => {
      if (!target) return;
      if (document.fullscreenElement === target) document.exitFullscreen?.().catch(() => {});
      else if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
    };
    el("btnCamFs").addEventListener("click", () => toggleFs(el("camMonitor")));
    el("btnClipFs").addEventListener("click", () => toggleFs(el("camPlayer")));
    el("camLiveVideo").addEventListener("dblclick", () => toggleFs(el("camMonitor")));
    el("btnClosePlayer").addEventListener("click", () => {
      if (document.fullscreenElement === el("camPlayer")) document.exitFullscreen?.().catch(() => {});
      closeClipPlayer();
    });
    el("camPlayerScrub").addEventListener("input", () => {
      if (clipMode === "video") { vidEl.currentTime = Number(el("camPlayerScrub").value) || 0; return; }
      setClipPlaying(false); clipIdx = Number(el("camPlayerScrub").value) || 0; renderClipFrame();
    });

    // Settings
    el("uiThemeSelect").addEventListener("change", (e) => applyTheme(e.target.value, true));
    el("uiLangSelect").addEventListener("change", (e) => applyLang(e.target.value, true));
    el("cfgAutostart").addEventListener("change", (e) => postHost({ type: "set_autostart", enabled: !!e.target.checked }));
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
    el("btnSettingsAdsFolder").addEventListener("click", () => postHost({ type: "open_folder", target: "annonces" }));
    el("btnSettingsRecFolder").addEventListener("click", () => postHost({ type: "open_folder", target: "recordings" }));
    el("btnCheckUpdates").addEventListener("click", () => postHost({ type: "check_updates" }));
    el("btnOpenAdmin").addEventListener("click", () => {
      if (inWebViewHost) postHost({ type: "open_admin" });
      else window.open("/admin", "_blank", "noopener");
    });
    el("btnQuitApp").addEventListener("click", async () => {
      const ok = await confirmDialog({ title: t("quitApp"), message: t("quitConfirm"), danger: true });
      if (!ok) return;
      if (inWebViewHost) postHost({ type: "quit_app" });
      else {
        try { await api("/api/admin/shutdown", { method: "POST", body: "{}" }); } catch (_) {}
      }
    });

    // Keyboard Esc closes popout when no modal open
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && el("modalHost").classList.contains("hidden") && inWebViewHost) {
        postHost({ type: "panel_close" });
      }
    });

    if (inWebViewHost && typeof window.chrome.webview.addEventListener === "function") {
      window.chrome.webview.addEventListener("message", (ev) => {
        const msg = ev.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "set_view" && msg.view) {
          panelVisible = true;
          setView(msg.view, false);
        } else if (msg.type === "panel_hidden") {
          panelVisible = false;
          closeRtc();
          closeClipPlayer();
        } else if (msg.type === "host_state") {
          if (typeof msg.pinned === "boolean") { isPinned = msg.pinned; updatePinButton(); }
          if (typeof msg.autostart === "boolean") el("cfgAutostart").checked = msg.autostart;
          if (msg.theme) applyTheme(msg.theme, false);
          if (msg.lang) applyLang(msg.lang, false);
        }
      });
    }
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
    closeClipPlayer();
    if (ws) { try { ws.close(); } catch (_) {} ws = null; }
  });

  wireEvents();
  applyTheme(theme, false);
  applyLang(lang, false);
  setView(currentView, false);
  connectWs();
})();
