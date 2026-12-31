(function () {
  "use strict";

  const el = (id) => document.getElementById(id);
  const htmlEl = document.documentElement;
  const metaTheme = el("metaThemeColor");

  const LS_THEME = "fm_local_theme";

  let ws = null;
  let pingTimer = null;
  let reconnectTimer = null;
  let reconnectDelay = 500;
  let lastPhone = "";
  let lastState = "idle";
  let lastSeq = -1;
  let lastOperator = null;
  let lastCountry = null;
  let lastComplete = false;
  let lastLang = "fr";
  let lastRenderedBrandKey = "";
  let lastConnMode = "reconnecting";
  let serverTheme = "dark";
  let hasSecretPin = false;
  let isLocked = false;
  let isPaired = false;
  let annonceEnabled = true;
  let annonceHeight = 22;
  let annonceInterval = 6;
  let annonceImages = [];
  let annonceMedia = []; // [{id, kind: "image"|"video", mime}]
  let annonceVersion = 0;
  let annonceIdx = 0;
  let annonceTimer = null;
  let renderedAnnonceKey = "";
  const ANNONCE_CACHE = "fm-annonce-v1";
  const blobUrlMap = new Map(); // mediaId -> object URL cached in phone memory
  let lastFitPx = 0;
  let pulseRaf = 0;

  // Optional live counter camera & motion-only streamer (OFF by default)
  let camEnabled = false;
  let camFacing = "user";
  let camFps = 2;
  let camWidth = 480;
  let camRecordMotion = true;
  let camSensitivity = "medium";
  let camCooldownSec = 6;
  let camWs = null;
  let camPc = null;
  let camStream = null;
  let camVideo = null;
  let camMotionCanvas = null;
  let camMotionCtx = null;
  let camPrevLuma = null;
  let camTimer = null;
  let camReconnectTimer = null;
  let camRecorder = null;
  let camRecActive = false;
  let camRecStopTimer = null;
  let camRecStartedAt = 0;
  let camActiveKey = "";
  const CAM_THRESHOLDS = { low: 0.14, medium: 0.075, high: 0.035 };

  // Secret gesture & dock state
  let tapTimes = [];
  let dockAutoTimer = null;
  let pinBuffer = "";
  let activeVerifiedPin = ""; // wiped immediately on dock close
  let localThemeOverride = localStorage.getItem(LS_THEME);

  const LOCK_SVG = '<rect x="5" y="11" width="14" height="10" rx="2.5"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path>';
  const UNLOCK_SVG = '<rect x="5" y="11" width="14" height="10" rx="2.5"></rect><path d="M8 11V8a4 4 0 0 1 7.6-1.6"></path>';

  const OPERATOR_THEME_COLORS = {
    ooredoo: "#E50F17",
    djezzy: "#D40F19",
    mobilis: "#27A416",
    algerie_telecom: "#0060B5",
    intl: "#1D35B8",
  };

  // Authentic full-bleed hero wordmarks using exact HTML/CSS flexbox metrics
  // (immune to SVG font-width differences across Windows, Android, and iOS)
  const HERO_LOGOS = {
    djezzy:
      '<div class="djezzy-lockup" aria-label="Djezzy">' +
      '<span class="djezzy-wordmark">Djezzy</span>' +
      '<svg class="djezzy-mark-svg" viewBox="0 0 68 78" aria-hidden="true">' +
      '<path d="M16 9 C8 4 4 9 4 18 L4 60 C4 69 8 74 16 69 L56 46 C64 41.5 64 36.5 56 32 Z" fill="none" stroke="#FFFFFF" stroke-width="8.5" stroke-linejoin="round"></path>' +
      '<path d="M18 27 L41 39 L18 51 Z" fill="none" stroke="#FFFFFF" stroke-width="5.8" stroke-linejoin="round"></path>' +
      '<line x1="18" y1="13" x2="18" y2="65" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round"></line>' +
      "</svg></div>",
    mobilis:
      '<div class="mobilis-lockup" aria-label="Mobilis">' +
      '<span class="mobilis-ar" dir="rtl" lang="ar">موبيليس</span>' +
      '<div class="mobilis-word-row">' +
      '<span class="mobilis-wordmark">mobilis</span>' +
      '<sup class="mobilis-reg">®</sup>' +
      "</div></div>",
    ooredoo:
      '<div class="ooredoo-lockup" aria-label="ooredoo">' +
      '<span class="ooredoo-wordmark">ooredoo</span>' +
      '<span class="ooredoo-dot" aria-hidden="true"></span>' +
      "</div>",
    algerie_telecom:
      '<div class="at-lockup" aria-label="Algérie Télécom">' +
      '<svg viewBox="0 0 40 34" aria-hidden="true">' +
      '<path d="M5 24a15 15 0 0 1 30 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"></path>' +
      '<path d="M11.5 24a8.5 8.5 0 0 1 17 0" fill="none" stroke="#9DD2FF" stroke-width="3.6" stroke-linecap="round"></path>' +
      '<circle cx="20" cy="25" r="3.4" fill="#FFFFFF"></circle>' +
      "</svg>" +
      "<span>Algérie Télécom</span></div>",
  };

  const NETWORK_SUBTITLES = {
    ooredoo: { fr: "Réseau Ooredoo", en: "Ooredoo Network", ar: "شبكة أوريدو" },
    djezzy: { fr: "Réseau Djezzy", en: "Djezzy Network", ar: "شبكة جيزي" },
    mobilis: { fr: "Réseau Mobilis", en: "Mobilis Network", ar: "شبكة موبيليس" },
    algerie_telecom: { fr: "Réseau Fixe", en: "Landline Network", ar: "الهاتف الثابت" },
  };

  function buildOperatorWaves() {
    const svg = el("operatorWaves");
    if (!svg || svg.childNodes.length) return;
    const ns = "http://www.w3.org/2000/svg";
    const lines = 15;
    for (let i = 0; i < lines; i++) {
      const t = i / (lines - 1); // 0..1
      const c = t - 0.5; // -0.5..0.5
      // Smooth twisted double-crossing silk ribbon framed cleanly for both portrait & landscape slicing
      const x0 = -60;
      const y0 = 760 + c * 310;
      const cx1 = 160 + c * 150;
      const cy1 = 1170 - c * 190;
      const cx2 = 420 - c * 120;
      const cy2 = 1090 + c * 180;
      const xm = 535 - c * 135;
      const ym = 675 + c * 60;
      const cx3 = 640 + c * 100;
      const cy3 = 315 - c * 140;
      const cx4 = 845 - c * 75;
      const cy4 = 205 + c * 145;
      const x1 = 1080;
      const y1 = 310 + c * 280;
      const p = document.createElementNS(ns, "path");
      p.setAttribute(
        "d",
        `M${x0.toFixed(1)},${y0.toFixed(1)} C${cx1.toFixed(1)},${cy1.toFixed(1)} ${cx2.toFixed(1)},${cy2.toFixed(1)} ${xm.toFixed(1)},${ym.toFixed(1)} C${cx3.toFixed(1)},${cy3.toFixed(1)} ${cx4.toFixed(1)},${cy4.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
      );
      p.setAttribute("stroke", "currentColor");
      p.setAttribute("stroke-width", (1.25 + (1 - Math.abs(c) * 1.4) * 0.55).toFixed(2));
      p.setAttribute("stroke-opacity", (0.28 + (1 - Math.abs(c) * 1.55) * 0.55).toFixed(2));
      p.setAttribute("vector-effect", "non-scaling-stroke");
      svg.appendChild(p);
    }
  }

  // Crisp inline SVG mini-flags (avoids Windows rendering emoji flags as plain letters)
  const COUNTRY_FLAGS = {
    DZ: '<svg viewBox="0 0 30 20"><rect width="15" height="20" fill="#006233"></rect><rect x="15" width="15" height="20" fill="#FFFFFF"></rect><circle cx="15" cy="10" r="5" fill="#D21034"></circle><circle cx="16.4" cy="10" r="4" fill="#FFFFFF"></circle><path d="M16.2 7.2l.8 2.2 2.3.1-1.8 1.4.6 2.2-1.9-1.3-1.9 1.3.6-2.2-1.8-1.4 2.3-.1z" fill="#D21034" transform="scale(.58) translate(12.2 7.2)"></path></svg>',
    FR: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#002395"></rect><rect x="10" width="10" height="20" fill="#FFFFFF"></rect><rect x="20" width="10" height="20" fill="#ED2939"></rect></svg>',
    TN: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#E70013"></rect><circle cx="15" cy="10" r="5.5" fill="#FFFFFF"></circle><circle cx="15.2" cy="10" r="3.8" fill="#E70013"></circle><circle cx="16.3" cy="10" r="3" fill="#FFFFFF"></circle><circle cx="17.2" cy="10" r="1.3" fill="#E70013"></circle></svg>',
    MA: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#C1272D"></rect><polygon points="15,5 16.5,9.5 21,9.5 17.3,12.2 18.7,16.5 15,13.8 11.3,16.5 12.7,12.2 9,9.5 13.5,9.5" fill="none" stroke="#006233" stroke-width="1.3"></polygon></svg>',
    LY: '<svg viewBox="0 0 30 20"><rect width="30" height="5" fill="#E70013"></rect><rect y="5" width="30" height="10" fill="#000000"></rect><rect y="15" width="30" height="5" fill="#239E46"></rect><circle cx="14.5" cy="10" r="2.7" fill="#FFFFFF"></circle><circle cx="15.3" cy="10" r="2.2" fill="#000000"></circle><circle cx="18" cy="10" r=".9" fill="#FFFFFF"></circle></svg>',
    EG: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#CE1126"></rect><rect y="6.7" width="30" height="6.6" fill="#FFFFFF"></rect><rect y="13.3" width="30" height="6.7" fill="#000000"></rect><rect x="13.2" y="8" width="3.6" height="4" rx="1" fill="#C09300"></rect></svg>',
    SA: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#006C35"></rect><rect x="7" y="13" width="16" height="1.6" rx=".8" fill="#FFFFFF"></rect><rect x="8" y="7" width="14" height="3.2" rx="1.6" fill="#FFFFFF"></rect></svg>',
    AE: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#00732F"></rect><rect y="6.7" width="30" height="6.6" fill="#FFFFFF"></rect><rect y="13.3" width="30" height="6.7" fill="#000000"></rect><rect width="7.5" height="20" fill="#FF0000"></rect></svg>',
    QA: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#8A1538"></rect><path d="M0 0h9l2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25H0z" fill="#FFFFFF"></path></svg>',
    TR: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#E30A17"></rect><circle cx="12" cy="10" r="5" fill="#FFFFFF"></circle><circle cx="13.2" cy="10" r="4" fill="#E30A17"></circle><circle cx="18.2" cy="10" r="1.5" fill="#FFFFFF"></circle></svg>',
    ES: '<svg viewBox="0 0 30 20"><rect width="30" height="5" fill="#AA151B"></rect><rect y="5" width="30" height="10" fill="#F1BF00"></rect><rect y="15" width="30" height="5" fill="#AA151B"></rect></svg>',
    IT: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#009246"></rect><rect x="10" width="10" height="20" fill="#FFFFFF"></rect><rect x="20" width="10" height="20" fill="#CE2B37"></rect></svg>',
    DE: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#000000"></rect><rect y="6.7" width="30" height="6.6" fill="#DD0000"></rect><rect y="13.3" width="30" height="6.7" fill="#FFCE00"></rect></svg>',
    BE: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#000000"></rect><rect x="10" width="10" height="20" fill="#FDDA24"></rect><rect x="20" width="10" height="20" fill="#EF3340"></rect></svg>',
    GB: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#012169"></rect><path d="M0 0l30 20M30 0L0 20" stroke="#FFFFFF" stroke-width="3.6"></path><path d="M0 0l30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"></path><path d="M15 0v20M0 10h30" stroke="#FFFFFF" stroke-width="5"></path><path d="M15 0v20M0 10h30" stroke="#C8102E" stroke-width="3"></path></svg>',
    CH: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#DA291C"></rect><rect x="13" y="4" width="4" height="12" fill="#FFFFFF"></rect><rect x="9" y="8" width="12" height="4" fill="#FFFFFF"></rect></svg>',
    NL: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#AE1C28"></rect><rect y="6.7" width="30" height="6.6" fill="#FFFFFF"></rect><rect y="13.3" width="30" height="6.7" fill="#21468B"></rect></svg>',
    PT: '<svg viewBox="0 0 30 20"><rect width="12" height="20" fill="#006600"></rect><rect x="12" width="18" height="20" fill="#FF0000"></rect><circle cx="12" cy="10" r="3.4" fill="#FFCC00"></circle></svg>',
    PS: '<svg viewBox="0 0 30 20"><rect width="30" height="6.7" fill="#000000"></rect><rect y="6.7" width="30" height="6.6" fill="#FFFFFF"></rect><rect y="13.3" width="30" height="6.7" fill="#007A3D"></rect><polygon points="0,0 11,10 0,20" fill="#CE1126"></polygon></svg>',
    US: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#FFFFFF"></rect><path d="M0 1.4h30M0 4.3h30M0 7.1h30M0 10h30M0 12.9h30M0 15.7h30M0 18.6h30" stroke="#B22234" stroke-width="1.5"></path><rect width="13" height="10.8" fill="#3C3B6E"></rect></svg>',
    DEFAULT: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#2B4BF2"></rect><circle cx="15" cy="10" r="6" fill="none" stroke="#FFFFFF" stroke-width="1.6"></circle><ellipse cx="15" cy="10" rx="3" ry="6" fill="none" stroke="#FFFFFF" stroke-width="1.2"></ellipse><line x1="9" y1="10" x2="21" y2="10" stroke="#FFFFFF" stroke-width="1.2"></line></svg>',
  };

  function clearReadoutAndBrand() {
    const node = el("phoneReadout");
    const hero = el("operatorHero");
    const logo = el("heroLogo");
    const sub = el("heroSubtitle");
    const intlChip = el("heroIntlChip");
    const bar = el("numberAccentBar");
    if (node) node.textContent = "";
    if (logo) logo.replaceChildren();
    if (sub) sub.textContent = "";
    if (intlChip) { intlChip.replaceChildren(); intlChip.classList.add("hidden"); }
    if (hero) hero.classList.add("hidden");
    if (bar) { bar.classList.add("hidden"); bar.classList.remove("is-complete"); }
    delete htmlEl.dataset.operator;
    delete htmlEl.dataset.branded;
    delete htmlEl.dataset.country;
    delete htmlEl.dataset.complete;
    lastRenderedBrandKey = "";
    updateThemeMeta();
  }

  function localizedCountryName(country) {
    if (!country) return "";
    if (lastLang === "ar" && country.nameAr) return String(country.nameAr);
    if (lastLang === "en" && country.nameEn) return String(country.nameEn);
    return String(country.name || country.nameEn || country.iso || "");
  }

  function renderBrand(operator, country, complete) {
    const hero = el("operatorHero");
    const logo = el("heroLogo");
    const sub = el("heroSubtitle");
    const intlChip = el("heroIntlChip");
    const bar = el("numberAccentBar");
    if (!hero || !logo || !sub || !intlChip || !bar) return;

    const opId = (operator && typeof operator.id === "string" && HERO_LOGOS[operator.id]) ? operator.id : "";
    const iso = (country && typeof country.iso === "string") ? country.iso.toUpperCase() : "";
    const code = (country && country.code) ? String(country.code) : "";
    const isIntl = !!(country && country.isInternational);
    const cName = localizedCountryName(country);

    const hasOperator = !!opId;
    const hasIntlCountry = !hasOperator && !!iso && !!code;
    const branded = hasOperator || hasIntlCountry;

    if (hasOperator) {
      htmlEl.dataset.operator = opId;
      htmlEl.dataset.branded = "true";
    } else if (hasIntlCountry) {
      htmlEl.dataset.operator = "intl";
      htmlEl.dataset.branded = "true";
    } else {
      delete htmlEl.dataset.operator;
      htmlEl.dataset.branded = "false";
    }

    if (iso) htmlEl.dataset.country = iso;
    else delete htmlEl.dataset.country;
    htmlEl.dataset.complete = complete ? "true" : "false";

    // Only show minimal accent bar on unbranded partial numbers; keep operator screens 100% pure like reference mockups
    bar.classList.toggle("hidden", branded);
    bar.classList.toggle("is-complete", !branded && !!complete);

    const key = `${opId}|${iso}|${code}|${isIntl}|${cName}|${lastLang}`;
    if (key === lastRenderedBrandKey) {
      updateThemeMeta();
      return;
    }
    lastRenderedBrandKey = key;

    if (hasOperator) {
      logo.innerHTML = HERO_LOGOS[opId];
      const subMap = NETWORK_SUBTITLES[opId] || {};
      sub.textContent = subMap[lastLang] || subMap.fr || "";
      if (isIntl && iso && code) {
        const flag = document.createElement("span");
        flag.className = "chip-flag";
        flag.innerHTML = COUNTRY_FLAGS[iso] || COUNTRY_FLAGS.DEFAULT;
        const nameSpan = document.createElement("span");
        nameSpan.textContent = cName;
        const ccSpan = document.createElement("span");
        ccSpan.className = "chip-cc";
        ccSpan.textContent = `+${code}`;
        intlChip.replaceChildren(flag, nameSpan, ccSpan);
        intlChip.classList.remove("hidden");
      } else {
        intlChip.replaceChildren();
        intlChip.classList.add("hidden");
      }
      hero.classList.remove("hidden");
    } else if (hasIntlCountry) {
      const wrap = document.createElement("div");
      wrap.className = "intl-lockup";
      const flag = document.createElement("span");
      flag.className = "intl-flag";
      flag.innerHTML = COUNTRY_FLAGS[iso] || COUNTRY_FLAGS.DEFAULT;
      const nm = document.createElement("span");
      nm.textContent = cName;
      wrap.appendChild(flag);
      wrap.appendChild(nm);
      logo.replaceChildren(wrap);
      const intlLabel = lastLang === "ar" ? "دولي" : "International";
      sub.textContent = `${intlLabel} · +${code}`;
      intlChip.replaceChildren();
      intlChip.classList.add("hidden");
      hero.classList.remove("hidden");
    } else {
      logo.replaceChildren();
      sub.textContent = "";
      intlChip.replaceChildren();
      intlChip.classList.add("hidden");
      hero.classList.add("hidden");
    }

    updateThemeMeta();
  }

  let fitRaf = 0;

  function scheduleFit() {
    if (fitRaf) cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(() => {
      fitRaf = 0;
      fitPhoneNumber();
    });
  }

  // Fast-fit largest font size inside the panels area (above optional annonce band)
  function fitPhoneNumber() {
    if (isLocked || !isPaired || lastState !== "active") return;
    const node = el("phoneReadout");
    const area = el("panelsArea") || el("stage");
    const stage = el("stage");
    if (!node || !area || !stage) return;
    const text = (node.textContent || "").trim();
    if (!text) return;

    const areaW = area.clientWidth;
    const areaH = area.clientHeight;
    if (!areaW || !areaH) {
      scheduleFit();
      return;
    }

    const cs = getComputedStyle(stage);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const vv = window.visualViewport;
    const vpW = vv ? Math.min(window.innerWidth, vv.width) : window.innerWidth;
    const vpH = vv ? Math.min(window.innerHeight, vv.height) : window.innerHeight;
    const innerW = Math.max(80, Math.min(areaW, Math.max(80, vpW - padX)));
    const innerH = Math.max(48, Math.min(areaH, vpH));

    const availW = Math.max(80, innerW * 0.90);
    const hasBand = annonceEnabled && annonceImages.length > 0;
    const heroEl = el("operatorHero");
    const heroH = heroEl && !heroEl.classList.contains("hidden") ? (heroEl.offsetHeight + 48) : 0;
    const barEl = el("numberAccentBar");
    const barH = barEl && !barEl.classList.contains("hidden") ? (barEl.offsetHeight + 24) : 0;
    const usableH = Math.max(48, innerH - heroH * 2 * 0.55 - barH);
    const heightRatio = vpW > vpH ? 0.62 : (hasBand ? 0.46 : 0.30);
    const availH = Math.max(40, usableH * heightRatio);

    let lo = 12;
    let hi = Math.max(lo, Math.min(200, availH));
    let best = lo;
    const prevTransition = node.style.transition;
    const prevMaxWidth = node.style.maxWidth;
    node.style.transition = "none";
    node.style.maxWidth = "none";

    // One-shot ratio estimate to narrow the search window immediately
    const guess = Math.max(lo, Math.min(hi, lastFitPx > 0 ? lastFitPx : Math.round(availW / Math.max(4, text.length * 0.6))));
    node.style.fontSize = guess + "px";
    const gW = Math.max(node.scrollWidth, node.getBoundingClientRect().width);
    if (gW > 0) {
      const scaled = Math.max(lo, Math.min(hi, guess * (availW / gW)));
      lo = Math.max(12, scaled * 0.86);
      hi = Math.min(Math.max(12, Math.min(200, availH)), scaled * 1.12);
    }

    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) * 0.5;
      node.style.fontSize = mid.toFixed(1) + "px";
      const measuredW = Math.max(node.scrollWidth, node.getBoundingClientRect().width);
      if (measuredW <= availW && node.offsetHeight <= availH * 1.05) {
        best = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    let finalPx = Math.floor(best);
    node.style.fontSize = finalPx + "px";
    while (finalPx > 10 && Math.max(node.scrollWidth, node.getBoundingClientRect().width) > availW) {
      finalPx -= 1;
      node.style.fontSize = finalPx + "px";
    }
    lastFitPx = finalPx;
    node.style.maxWidth = prevMaxWidth;
    node.style.transition = prevTransition;
  }

  async function resolveMediaUrl(item) {
    const id = item.id;
    const directUrl = `/annonce/image/${encodeURIComponent(id)}`;
    // Stream videos directly via HTTP Range + immutable browser disk cache:
    // avoids loading large MP4/WebM files into phone RAM and works reliably on iOS Safari.
    if (item.kind === "video") return directUrl;
    if (blobUrlMap.has(id)) return blobUrlMap.get(id);
    if (!("caches" in window)) return directUrl;
    try {
      const cache = await caches.open(ANNONCE_CACHE);
      let resp = await cache.match(directUrl);
      if (!resp) {
        resp = await fetch(directUrl, { credentials: "same-origin" });
        if (resp && resp.ok && resp.status === 200) {
          await cache.put(directUrl, resp.clone());
        } else {
          return directUrl;
        }
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      blobUrlMap.set(id, objUrl);
      return objUrl;
    } catch (_) {
      return directUrl;
    }
  }

  async function pruneAnnonceCache(validIds) {
    const keep = new Set(validIds);
    for (const [id, objUrl] of blobUrlMap.entries()) {
      if (!keep.has(id)) {
        URL.revokeObjectURL(objUrl);
        blobUrlMap.delete(id);
      }
    }
    if (!("caches" in window)) return;
    try {
      const cache = await caches.open(ANNONCE_CACHE);
      const keys = await cache.keys();
      for (const req of keys) {
        const path = new URL(req.url).pathname;
        const m = path.match(/^\/annonce\/image\/([^/]+)$/);
        if (m && !keep.has(decodeURIComponent(m[1]))) {
          await cache.delete(req);
        }
      }
    } catch (_) {}
  }

  function restartProgressBar(durationMs) {
    const prog = el("annonceProgress");
    const fill = el("annonceProgressFill");
    if (!prog || !fill) return;
    const multi = annonceMedia.length > 1;
    prog.classList.toggle("hidden", !multi || !durationMs);
    if (!multi || !durationMs) return;
    fill.classList.remove("running");
    void fill.offsetWidth;
    fill.style.setProperty("--slide-ms", `${durationMs}ms`);
    fill.classList.add("running");
  }

  function stopAnnonceTimer() {
    if (annonceTimer) {
      clearTimeout(annonceTimer);
      annonceTimer = null;
    }
  }

  function scheduleNextSlide(delayMs) {
    stopAnnonceTimer();
    const show = isPaired && !isLocked && annonceEnabled && annonceMedia.length > 1;
    if (!show) return;
    restartProgressBar(delayMs);
    annonceTimer = setTimeout(() => {
      showSlide(annonceIdx + 1);
    }, delayMs);
  }

  function showSlide(index) {
    const slides = el("annonceSlides").querySelectorAll(".annonce-slide");
    const dots = el("annonceDots").querySelectorAll(".annonce-dot");
    if (!slides.length) return;
    const multi = slides.length > 1;
    annonceIdx = ((index % slides.length) + slides.length) % slides.length;
    stopAnnonceTimer();

    slides.forEach((s, i) => {
      const active = i === annonceIdx;
      s.classList.toggle("is-active", active);
      const vid = s.querySelector("video");
      if (vid) {
        if (active) {
          vid.loop = !multi;
          vid.currentTime = 0;
          vid.onended = multi ? () => showSlide(annonceIdx + 1) : null;
          vid.play().catch(() => {});
          if (multi) {
            const durMs = (vid.duration && isFinite(vid.duration) && vid.duration > 0.5)
              ? Math.min(180000, Math.round(vid.duration * 1000))
              : Math.max(annonceInterval * 1000, 15000);
            restartProgressBar(durMs);
          }
        } else {
          vid.onended = null;
          vid.pause();
        }
      } else if (active) {
        const fg = s.querySelector(".annonce-slide-fg");
        if (fg) fg.style.setProperty("--slide-ms", `${annonceInterval * 1000}ms`);
        if (multi) scheduleNextSlide(Math.max(2, annonceInterval) * 1000);
      }
    });
    dots.forEach((d, i) => d.classList.toggle("is-active", i === annonceIdx));
  }

  function startAnnonceTimer() {
    stopAnnonceTimer();
    const show = isPaired && !isLocked && annonceEnabled && annonceMedia.length > 0;
    if (!show) return;
    showSlide(annonceIdx);
  }

  async function syncAnnonceSlides(mediaList) {
    const ids = mediaList.map((m) => m.id);
    const key = mediaList.map((m) => `${m.id}:${m.kind}`).join(",");
    if (key === renderedAnnonceKey) return;
    renderedAnnonceKey = key;
    pruneAnnonceCache(ids);

    const wrap = el("annonceSlides");
    const dotsWrap = el("annonceDots");
    wrap.innerHTML = "";
    dotsWrap.innerHTML = "";
    annonceIdx = 0;

    if (!mediaList.length) {
      dotsWrap.classList.add("hidden");
      return;
    }

    const urls = await Promise.all(mediaList.map((item) => resolveMediaUrl(item)));
    if (renderedAnnonceKey !== key) return; // superseded while loading

    const FX_CLASSES = ["fx-zoom-fade", "fx-slide-left", "fx-slide-up", "fx-glide-right"];
    const multi = mediaList.length > 1;
    mediaList.forEach((item, idx) => {
      const slide = document.createElement("div");
      const fxCls = FX_CLASSES[idx % FX_CLASSES.length];
      const kbCls = idx % 2 === 1 ? " kb-alt" : "";
      slide.className = idx === 0
        ? `annonce-slide ${fxCls}${kbCls} is-active`
        : `annonce-slide ${fxCls}${kbCls}`;

      if (item.kind === "video") {
        const vid = document.createElement("video");
        vid.className = "annonce-slide-fg is-video";
        vid.src = urls[idx];
        vid.muted = true;
        vid.defaultMuted = true;
        vid.playsInline = true;
        vid.setAttribute("playsinline", "");
        vid.setAttribute("webkit-playsinline", "");
        vid.setAttribute("muted", "");
        vid.autoplay = idx === 0;
        vid.loop = !multi;
        vid.preload = idx === 0 ? "auto" : "metadata";
        vid.addEventListener("loadedmetadata", () => {
          if (idx === annonceIdx && multi && vid.duration && isFinite(vid.duration)) {
            restartProgressBar(Math.min(180000, Math.round(vid.duration * 1000)));
          }
        });
        slide.appendChild(vid);
      } else {
        const bg = document.createElement("img");
        bg.className = "annonce-slide-bg";
        bg.src = urls[idx];
        bg.alt = "";
        bg.decoding = "async";

        const fg = document.createElement("img");
        fg.className = "annonce-slide-fg";
        fg.src = urls[idx];
        fg.alt = "";
        fg.decoding = "async";
        fg.style.setProperty("--slide-ms", `${annonceInterval * 1000}ms`);

        slide.appendChild(bg);
        slide.appendChild(fg);
      }

      wrap.appendChild(slide);

      const dot = document.createElement("span");
      dot.className = idx === 0 ? "annonce-dot is-active" : "annonce-dot";
      dotsWrap.appendChild(dot);
    });

    dotsWrap.classList.toggle("hidden", mediaList.length <= 1);
    startAnnonceTimer();
  }

  function updateAnnonceBand() {
    const band = el("annonceBand");
    if (!band) return;

    const hasMedia = annonceMedia.length > 0;
    const show = isPaired && !isLocked && annonceEnabled && hasMedia;
    const fullscreen = show && lastState !== "active";

    band.style.setProperty("--annonce-h", `${Math.max(10, Math.min(40, annonceHeight))}%`);
    band.style.setProperty("--slide-ms", `${annonceInterval * 1000}ms`);
    htmlEl.dataset.hasAnnonce = show ? "true" : "false";
    htmlEl.dataset.annonceMode = show ? (fullscreen ? "fullscreen" : "strip") : "none";

    if (!show) {
      stopAnnonceTimer();
      el("annonceSlides").querySelectorAll("video").forEach((v) => {
        v.onended = null;
        v.pause();
      });
      if (!band.classList.contains("hidden")) {
        band.classList.add("hidden");
        scheduleFit();
      }
      return;
    }

    if (band.classList.contains("hidden")) {
      band.classList.remove("hidden");
    }
    syncAnnonceSlides(annonceMedia);
    if (annonceMedia.length <= 1) {
      el("annonceProgress").classList.add("hidden");
      const v = el("annonceSlides").querySelector("video");
      if (v) { v.loop = true; v.play().catch(() => {}); }
    }
    scheduleFit();
  }

  function effectiveTheme() {
    if (localThemeOverride === "dark" || localThemeOverride === "light") return localThemeOverride;
    return serverTheme;
  }

  function updateThemeMeta() {
    if (!metaTheme) return;
    if (isLocked) {
      metaTheme.content = "#050D1A";
      return;
    }
    if (
      htmlEl.dataset.state === "active" &&
      htmlEl.dataset.branded === "true" &&
      OPERATOR_THEME_COLORS[htmlEl.dataset.operator]
    ) {
      metaTheme.content = OPERATOR_THEME_COLORS[htmlEl.dataset.operator];
      return;
    }
    metaTheme.content = htmlEl.dataset.theme === "light" ? "#F3F6FA" : "#0A172B";
  }

  function updateStatusDot() {
    const dot = el("statusDot");
    dot.classList.toggle("online", lastConnMode === "online" && !isLocked);
    dot.classList.toggle("locked", isLocked);
  }

  function setConnState(mode) {
    lastConnMode = mode;
    updateStatusDot();
  }

  function syncDockIcons() {
    el("actLock").classList.toggle("lock-on", isLocked);
    el("actLockIcon").innerHTML = isLocked ? UNLOCK_SVG : LOCK_SVG;
    el("actTheme").classList.toggle("active", effectiveTheme() === "light");
    el("actFullscreen").classList.toggle("active", !!document.fullscreenElement);
  }

  function applySettings(settings) {
    if (!settings) return;
    const lang = settings.language || "fr";
    lastLang = lang;
    htmlEl.lang = lang;
    htmlEl.dir = lang === "ar" ? "rtl" : "ltr";

    serverTheme = settings.theme === "light" ? "light" : "dark";
    hasSecretPin = !!settings.hasSecretPin;
    isLocked = !!settings.locked;
    annonceEnabled = settings.annonceEnabled !== false;
    annonceHeight = Number(settings.annonceHeight) || 22;
    const nextInterval = Math.max(2, Math.min(60, Number(settings.annonceInterval) || 6));
    const intervalChanged = nextInterval !== annonceInterval;
    annonceInterval = nextInterval;
    annonceImages = Array.isArray(settings.annonceImages) ? settings.annonceImages.map(String) : [];
    annonceMedia = Array.isArray(settings.annonceMedia) && settings.annonceMedia.length
      ? settings.annonceMedia.map((m) => ({ id: String(m.id), kind: m.kind === "video" ? "video" : "image", mime: String(m.mime || "") }))
      : annonceImages.map((id) => ({ id, kind: "image", mime: "" }));
    annonceVersion = Number(settings.annonceVersion) || 0;

    htmlEl.dataset.theme = effectiveTheme();
    htmlEl.dataset.locked = isLocked ? "true" : "false";
    document.body.classList.toggle("oled-drift", settings.oledDrift !== false);

    updateStatusDot();
    updateThemeMeta();
    syncDockIcons();
    if (intervalChanged) startAnnonceTimer();
    updateAnnonceBand();

    camEnabled = !!settings.cameraEnabled;
    camFacing = settings.cameraFacing === "environment" ? "environment" : "user";
    camFps = Math.max(1, Math.min(5, Number(settings.cameraFps) || 2));
    camWidth = [320, 480, 640, 1280, 1920].includes(Number(settings.cameraWidth)) ? Number(settings.cameraWidth) : 480;
    camRecordMotion = settings.cameraRecordMotion !== false;
    camSensitivity = CAM_THRESHOLDS[settings.cameraSensitivity] ? settings.cameraSensitivity : "medium";
    camCooldownSec = Math.max(3, Math.min(30, Number(settings.cameraCooldownSeconds) || 6));
    if (!camRecordMotion) stopVideoRecording();
    syncCameraState();
  }

  function updateCamDot(active, recording) {
    const dot = el("camDot");
    if (!dot) return;
    dot.classList.toggle("hidden", !active);
    dot.classList.toggle("recording", !!recording);
  }

  function pickRecorderMime() {
    if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
    const candidates = [
      "video/webm;codecs=vp8",
      "video/webm",
      "video/mp4;codecs=avc1.42E01E",
      "video/mp4"
    ];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (_) {}
    }
    return "";
  }

  function stopVideoRecording() {
    if (camRecStopTimer) { clearTimeout(camRecStopTimer); camRecStopTimer = null; }
    const rec = camRecorder;
    camRecorder = null;
    camRecActive = false;
    if (rec && rec.state !== "inactive") {
      try { rec.stop(); } catch (_) {}
    }
  }

  function startVideoRecording(score) {
    if (!camRecordMotion || !camStream || !camWs || camWs.readyState !== WebSocket.OPEN) return;
    if (camRecActive || typeof MediaRecorder === "undefined") return;

    const mimeType = pickRecorderMime();
    const baseMime = (mimeType || "video/webm").split(";")[0];
    let rec;
    try {
      const opts = { videoBitsPerSecond: 600000 };
      if (mimeType) opts.mimeType = mimeType;
      rec = new MediaRecorder(camStream, opts);
    } catch (_) {
      return;
    }

    camRecorder = rec;
    camRecActive = true;
    camRecStartedAt = Date.now();
    try {
      camWs.send(JSON.stringify({ type: "rec_start", mime: baseMime, score: Number(score.toFixed(4)) }));
    } catch (_) {}

    rec.addEventListener("dataavailable", async (ev) => {
      if (!ev.data || ev.data.size === 0) return;
      if (!camWs || camWs.readyState !== WebSocket.OPEN) return;
      try {
        const raw = new Uint8Array(await ev.data.arrayBuffer());
        if (!camWs || camWs.readyState !== WebSocket.OPEN) return;
        const packet = new Uint8Array(raw.length + 1);
        packet[0] = 0x02; // binary prefix for video chunk (JPEG starts with 0xFF)
        packet.set(raw, 1);
        if (camWs.bufferedAmount < 4 * 1024 * 1024) {
          camWs.send(packet.buffer);
        }
      } catch (_) {}
    });

    rec.addEventListener("stop", () => {
      // Delay rec_stop slightly so final dataavailable chunk flushes first
      setTimeout(() => {
        if (camWs && camWs.readyState === WebSocket.OPEN) {
          try { camWs.send(JSON.stringify({ type: "rec_stop" })); } catch (_) {}
        }
      }, 150);
    });

    try {
      rec.start(1000);
    } catch (_) {
      camRecorder = null;
      camRecActive = false;
    }
  }

  function touchMotionRecording(score) {
    if (!camRecordMotion) return;
    if (!camRecActive) {
      startVideoRecording(score);
    }
    // Safety cap: roll over at 5 minutes per clip
    if (camRecActive && Date.now() - camRecStartedAt >= 300000) {
      stopVideoRecording();
      return;
    }
    if (camRecStopTimer) clearTimeout(camRecStopTimer);
    camRecStopTimer = setTimeout(() => {
      stopVideoRecording();
      updateCamDot(!!camStream, false);
    }, camCooldownSec * 1000);
  }

  function closeRtcPeer() {
    if (camPc) {
      try { camPc.close(); } catch (_) {}
      camPc = null;
    }
  }

  async function startRtcOffer() {
    if (!camStream || !camWs || camWs.readyState !== WebSocket.OPEN) return;
    if (typeof RTCPeerConnection === "undefined") return;
    closeRtcPeer();

    const pc = new RTCPeerConnection({ iceServers: [] });
    camPc = pc;
    camStream.getVideoTracks().forEach((track) => pc.addTrack(track, camStream));

    pc.addEventListener("icecandidate", (ev) => {
      if (ev.candidate && camWs && camWs.readyState === WebSocket.OPEN) {
        try {
          camWs.send(JSON.stringify({ type: "rtc_ice", from: "phone", candidate: ev.candidate }));
        } catch (_) {}
      }
    });
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        if (camPc === pc) camPc = null;
      }
    });

    try {
      const offer = await pc.createOffer({ offerToReceiveVideo: false, offerToReceiveAudio: false });
      await pc.setLocalDescription(offer);
      if (camWs && camWs.readyState === WebSocket.OPEN && camPc === pc) {
        camWs.send(JSON.stringify({ type: "rtc_offer", sdp: pc.localDescription }));
      }
    } catch (_) {
      closeRtcPeer();
    }
  }

  function stopCamera() {
    stopVideoRecording();
    closeRtcPeer();
    if (camTimer) { clearTimeout(camTimer); camTimer = null; }
    if (camReconnectTimer) { clearTimeout(camReconnectTimer); camReconnectTimer = null; }
    camPrevLuma = null;
    camActiveKey = "";
    if (camWs) {
      try { camWs.close(); } catch (_) {}
      camWs = null;
    }
    if (camStream) {
      camStream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
      camStream = null;
    }
    if (camVideo) {
      camVideo.srcObject = null;
    }
    updateCamDot(false, false);
  }

  function sendCameraError(errCode) {
    if (camWs && camWs.readyState === WebSocket.OPEN) {
      try {
        camWs.send(JSON.stringify({ type: "camera_error", error: String(errCode || "camera_error") }));
      } catch (_) {}
    }
  }

  function computeMotionScore() {
    if (!camVideo || !camMotionCtx || camVideo.videoWidth === 0) return 0;
    const mw = camMotionCanvas.width;
    const mh = camMotionCanvas.height;
    camMotionCtx.drawImage(camVideo, 0, 0, mw, mh);
    const data = camMotionCtx.getImageData(0, 0, mw, mh).data;
    const luma = new Uint8Array(mw * mh);
    let changed = 0;
    for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
      const y = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
      luma[i] = y;
      if (camPrevLuma && Math.abs(y - camPrevLuma[i]) > 26) {
        changed += 1;
      }
    }
    const hasPrev = camPrevLuma !== null;
    camPrevLuma = luma;
    return hasPrev ? changed / luma.length : 0;
  }

  function scheduleCameraTick() {
    if (camTimer) clearTimeout(camTimer);
    if (!camEnabled || !camStream) return;
    const delay = Math.round(1000 / Math.max(1, camFps));
    camTimer = setTimeout(runCameraTick, delay);
  }

  function runCameraTick() {
    if (!camEnabled || !camStream || !camVideo || camVideo.readyState < 2) {
      scheduleCameraTick();
      return;
    }
    if (!camWs || camWs.readyState !== WebSocket.OPEN) {
      scheduleCameraTick();
      return;
    }

    const score = computeMotionScore();
    const threshold = CAM_THRESHOLDS[camSensitivity] || 0.075;
    const isMotion = score >= threshold;
    if (isMotion) {
      touchMotionRecording(score);
    }
    updateCamDot(true, camRecActive || isMotion);

    try {
      camWs.send(JSON.stringify({ type: "motion", score: Number(score.toFixed(4)), active: isMotion }));
    } catch (_) {}

    scheduleCameraTick();
  }

  function connectCameraWs() {
    if (!camEnabled || !isPaired) return;
    if (camWs && (camWs.readyState === WebSocket.OPEN || camWs.readyState === WebSocket.CONNECTING)) return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    try {
      camWs = new WebSocket(`${proto}//${window.location.host}/ws/camera`);
    } catch (_) {
      return;
    }
    camWs.binaryType = "arraybuffer";
    camWs.addEventListener("open", () => {
      scheduleCameraTick();
      startRtcOffer();
    });
    camWs.addEventListener("message", async (ev) => {
      if (typeof ev.data !== "string") return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "rtc_request") {
        startRtcOffer();
      } else if (msg.type === "rtc_answer" && camPc && msg.sdp) {
        try { await camPc.setRemoteDescription(new RTCSessionDescription(msg.sdp)); } catch (_) {}
      } else if (msg.type === "rtc_ice" && msg.from === "admin" && camPc && msg.candidate) {
        try { await camPc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch (_) {}
      }
    });
    camWs.addEventListener("close", (ev) => {
      camWs = null;
      closeRtcPeer();
      if (ev.code === 4001) {
        stopCamera();
        return;
      }
      if (camEnabled && isPaired && ev.code !== 1000 && ev.code !== 1008) {
        camReconnectTimer = setTimeout(connectCameraWs, 3000);
      }
    });
    camWs.addEventListener("error", () => {
      if (camWs) camWs.close();
    });
  }

  async function startCamera() {
    const key = `${camFacing}:${camWidth}`;
    if (camActiveKey === key && camStream) {
      connectCameraWs();
      scheduleCameraTick();
      return;
    }
    stopCamera();
    camActiveKey = key;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      connectCameraWs();
      setTimeout(() => sendCameraError("https_required"), 400);
      updateCamDot(false, false);
      return;
    }

    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: camFacing },
          width: { ideal: camWidth },
          height: { ideal: Math.round(camWidth * 0.5625) }
        }
      });
    } catch (err) {
      connectCameraWs();
      setTimeout(() => sendCameraError(err && err.name ? err.name : "permission_denied"), 400);
      updateCamDot(false, false);
      return;
    }

    if (!camEnabled || camActiveKey !== key) {
      stopCamera();
      return;
    }

    if (!camVideo) {
      camVideo = document.createElement("video");
      camVideo.muted = true;
      camVideo.playsInline = true;
      camVideo.setAttribute("playsinline", "");
      camVideo.setAttribute("muted", "");
    }
    if (!camMotionCanvas) {
      camMotionCanvas = document.createElement("canvas");
      camMotionCanvas.width = 80;
      camMotionCanvas.height = 45;
      camMotionCtx = camMotionCanvas.getContext("2d", { willReadFrequently: true });
    }

    camVideo.srcObject = camStream;
    camVideo.play().catch(() => {});
    updateCamDot(true, false);
    connectCameraWs();
    if (camWs && camWs.readyState === WebSocket.OPEN) {
      startRtcOffer();
    }
    scheduleCameraTick();
  }

  function syncCameraState() {
    if (!camEnabled || !isPaired || isLocked) {
      stopCamera();
      return;
    }
    startCamera();
  }

  function showOnly(panelId) {
    ["panelPair", "panelLocked", "panelIdle", "panelActive"].forEach((id) => {
      el(id).classList.toggle("hidden", id !== panelId);
    });
  }

  function renderState(msg) {
    if (!msg || typeof msg !== "object") return;
    if (typeof msg.seq === "number" && lastSeq >= 0 && msg.seq < lastSeq) {
      return; // Ignore out-of-order stale frames on an active connection
    }
    isPaired = true;
    applySettings(msg.settings);

    const state = msg.state === "active" && msg.phone ? "active" : "idle";
    const phone = msg.phone || "";
    const operator = msg.operator || null;
    const country = msg.country || null;
    const complete = !!msg.complete;
    htmlEl.dataset.state = state;
    updateThemeMeta();

    if (isLocked) {
      clearReadoutAndBrand();
      lastState = "idle";
      lastPhone = "";
      lastOperator = null;
      lastCountry = null;
      lastComplete = false;
      lastSeq = typeof msg.seq === "number" ? msg.seq : lastSeq;
      showOnly("panelLocked");
      updateAnnonceBand();
      return;
    }

    if (state === "idle") {
      clearReadoutAndBrand();
      showOnly("panelIdle");
      lastPhone = "";
      lastOperator = null;
      lastCountry = null;
      lastComplete = false;
      lastState = "idle";
      lastSeq = typeof msg.seq === "number" ? msg.seq : lastSeq;
      updateAnnonceBand();
      return;
    }

    showOnly("panelActive");
    const node = el("phoneReadout");
    const changed = phone !== lastPhone && msg.seq !== lastSeq;
    lastPhone = phone;
    lastOperator = operator;
    lastCountry = country;
    lastComplete = complete;
    lastState = "active";
    lastSeq = typeof msg.seq === "number" ? msg.seq : lastSeq;
    updateAnnonceBand();

    renderBrand(operator, country, complete);
    node.classList.remove("pulse-change");
    node.textContent = phone;
    fitPhoneNumber();
    if (changed) {
      if (pulseRaf) cancelAnimationFrame(pulseRaf);
      pulseRaf = requestAnimationFrame(() => {
        pulseRaf = 0;
        node.classList.add("pulse-change");
      });
    }
    scheduleFit();
  }

  // ---- Secret Lock / Unlock & Action Dock ----
  function flashRing() {
    const ring = el("secretRing");
    ring.classList.remove("flash");
    void ring.offsetWidth;
    ring.classList.add("flash");
  }

  function resetDockTimer() {
    clearTimeout(dockAutoTimer);
    dockAutoTimer = setTimeout(closeSecretDock, 15000);
  }

  function openSecretDock() {
    closePinModal();
    syncDockIcons();
    el("secretDock").classList.remove("hidden");
    if (navigator.vibrate) navigator.vibrate(25);
    resetDockTimer();
  }

  function closeSecretDock() {
    clearTimeout(dockAutoTimer);
    el("secretDock").classList.add("hidden");
    activeVerifiedPin = "";
  }

  function renderPinDots() {
    const box = el("pinDots");
    while (box.firstChild) box.removeChild(box.firstChild);
    const count = Math.max(4, pinBuffer.length);
    for (let i = 0; i < count; i++) {
      const d = document.createElement("span");
      d.className = i < pinBuffer.length ? "pin-dot" : "pin-dot empty";
      box.appendChild(d);
    }
  }

  function openPinModal() {
    pinBuffer = "";
    renderPinDots();
    el("pinModal").classList.remove("hidden");
  }

  function closePinModal() {
    el("pinModal").classList.add("hidden");
    pinBuffer = "";
  }

  function shakePinCard(rateLimited) {
    const card = el("pinCard");
    card.classList.remove("shake", "shake-locked");
    void card.offsetWidth;
    card.classList.add(rateLimited ? "shake-locked" : "shake");
    pinBuffer = "";
    renderPinDots();
  }

  async function verifyPinAndUnlock(pin, setLocked) {
    try {
      const payload = { pin: pin || "" };
      if (typeof setLocked === "boolean") payload.setLocked = setLocked;
      const resp = await fetch("/api/display/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload)
      });
      if (!resp.ok) return { ok: false, status: resp.status };
      const data = await resp.json();
      isLocked = !!data.locked;
      htmlEl.dataset.locked = isLocked ? "true" : "false";
      if (isLocked) {
        clearReadoutAndBrand();
        lastState = "idle";
        lastPhone = "";
        lastOperator = null;
        lastCountry = null;
        lastComplete = false;
      }
      updateStatusDot();
      updateThemeMeta();
      syncDockIcons();
      updateAnnonceBand();
      return { ok: true, status: 200 };
    } catch (_) {
      return { ok: false, status: 0 };
    }
  }

  function showCurrentStateAfterUnlock() {
    if (lastState === "active" && lastPhone) {
      showOnly("panelActive");
      renderBrand(lastOperator, lastCountry, lastComplete);
      fitPhoneNumber();
      scheduleFit();
    } else {
      showOnly("panelIdle");
    }
  }

  async function triggerSecretGesture() {
    flashRing();
    if (!el("secretDock").classList.contains("hidden")) {
      closeSecretDock();
      return;
    }
    if (hasSecretPin) {
      openPinModal();
    } else {
      if (isLocked) {
        await verifyPinAndUnlock("", false);
        showCurrentStateAfterUnlock();
      }
      openSecretDock();
    }
  }

  function requestImmersiveFullscreen() {
    const target = document.documentElement;
    if (!document.fullscreenElement && target.requestFullscreen) {
      target.requestFullscreen({ navigationUI: "hide" }).catch(() => {
        target.requestFullscreen().catch(() => {});
      });
    }
    if (navigator.wakeLock && navigator.wakeLock.request) {
      navigator.wakeLock.request("screen").catch(() => {});
    }
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }

  function initControls() {
    // 5 rapid taps in invisible corner hotspot within 2.2s
    el("secretHotspot").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const now = Date.now();
      tapTimes = tapTimes.filter((t) => now - t < 2200);
      tapTimes.push(now);
      if (tapTimes.length >= 5) {
        tapTimes = [];
        triggerSecretGesture();
      }
    });

    // Desktop preview shortcut (Ctrl+Shift+L)
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        triggerSecretGesture();
      }
    });

    el("pinGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-digit]");
      if (!btn || pinBuffer.length >= 8) return;
      pinBuffer += btn.dataset.digit;
      renderPinDots();
    });
    el("pinBack").addEventListener("click", () => {
      pinBuffer = pinBuffer.slice(0, -1);
      renderPinDots();
    });
    el("pinCancel").addEventListener("click", closePinModal);
    el("pinSubmit").addEventListener("click", async () => {
      const attempted = pinBuffer;
      const res = await verifyPinAndUnlock(attempted, isLocked ? false : undefined);
      if (!res.ok) {
        shakePinCard(res.status === 429);
        return;
      }
      activeVerifiedPin = attempted;
      if (!isLocked) showCurrentStateAfterUnlock();
      openSecretDock();
    });

    el("actLock").addEventListener("click", async () => {
      const nextLock = !isLocked;
      const res = await verifyPinAndUnlock(activeVerifiedPin, nextLock);
      if (res.ok) {
        if (nextLock) {
          showOnly("panelLocked");
          closeSecretDock();
        } else {
          showCurrentStateAfterUnlock();
          resetDockTimer();
        }
      } else {
        resetDockTimer();
      }
    });

    el("actFullscreen").addEventListener("click", () => {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else {
        requestImmersiveFullscreen();
      }
      setTimeout(syncDockIcons, 200);
      resetDockTimer();
    });

    el("actTheme").addEventListener("click", () => {
      const next = effectiveTheme() === "dark" ? "light" : "dark";
      localThemeOverride = next;
      localStorage.setItem(LS_THEME, next);
      htmlEl.dataset.theme = next;
      updateThemeMeta();
      syncDockIcons();
      resetDockTimer();
    });

    el("actReload").addEventListener("click", () => window.location.reload());
    el("actClose").addEventListener("click", closeSecretDock);

    // Silent immersive fullscreen on first tap (hides Android Chrome header even on plain HTTP)
    const isStandalone =
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    window.addEventListener("pointerdown", (e) => {
      if (isStandalone || document.fullscreenElement) return;
      if (e.target && e.target.closest && (e.target.closest("#secretDock") || e.target.closest("#pinModal") || e.target.closest("#secretHotspot"))) return;
      requestImmersiveFullscreen();
    }, { passive: true });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request("screen").catch(() => {});
      }
      if (document.visibilityState === "visible") scheduleFit();
    });
    document.addEventListener("fullscreenchange", () => {
      syncDockIcons();
      scheduleFit();
      setTimeout(fitPhoneNumber, 250);
    });
    window.addEventListener("resize", scheduleFit);
    window.addEventListener("orientationchange", () => {
      scheduleFit();
      setTimeout(fitPhoneNumber, 150);
      setTimeout(fitPhoneNumber, 400);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", scheduleFit);
    }
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(scheduleFit);
      if (el("panelsArea")) ro.observe(el("panelsArea"));
      else if (el("stage")) ro.observe(el("stage"));
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleFit).catch(() => {});
    }
    window.addEventListener("pagehide", () => {
      stopAnnonceTimer();
      stopCamera();
      for (const objUrl of blobUrlMap.values()) {
        try { URL.revokeObjectURL(objUrl); } catch (_) {}
      }
      blobUrlMap.clear();
    });
  }

  function extractFragmentToken() {
    const hash = window.location.hash || "";
    const m = hash.match(/(?:^#|&)t=([^&]+)/);
    if (!m) return "";
    try {
      return decodeURIComponent(m[1]);
    } catch (_) {
      return "";
    }
  }

  function revokeLocalPairing() {
    isPaired = false;
    camEnabled = false;
    lastPhone = "";
    lastState = "idle";
    lastSeq = -1;
    lastOperator = null;
    lastCountry = null;
    lastComplete = false;
    clearReadoutAndBrand();
    stopCamera();
    stopAnnonceTimer();
    annonceImages = [];
    annonceMedia = [];
    renderedAnnonceKey = "";
    pruneAnnonceCache([]);
    updateAnnonceBand();
    closeSecretDock();
    closePinModal();
    showOnly("panelPair");
    setConnState("offline");
  }

  async function authenticate() {
    const fragToken = extractFragmentToken();
    try {
      const resp = await fetch("/api/display/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token: fragToken })
      });
      if (fragToken) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      if (resp.status === 429 || resp.status >= 500) {
        setConnState("reconnecting");
        return null;
      }
      if (!resp.ok) {
        revokeLocalPairing();
        return false;
      }
      const data = await resp.json();
      isPaired = true;
      if (data && data.settings) applySettings(data.settings);
      return true;
    } catch (_) {
      setConnState("reconnecting");
      return null;
    }
  }

  function clearTimers() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  }

  function scheduleReconnect() {
    clearTimers();
    setConnState("reconnecting");
    reconnectTimer = setTimeout(async () => {
      const ok = await authenticate();
      if (ok === true) {
        connectWs();
      } else if (ok === null) {
        reconnectDelay = Math.min(reconnectDelay * 1.6, 8000);
        scheduleReconnect();
      }
    }, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 1.6, 8000);
  }

  function connectWs() {
    clearTimers();
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws/display`;
    try {
      ws = new WebSocket(url);
    } catch (_) {
      scheduleReconnect();
      return;
    }

    ws.addEventListener("open", () => {
      reconnectDelay = 500;
      lastSeq = -1; // Accept fresh seq=0 after server restarts
      setConnState("online");
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) ws.send('{"type":"ping"}');
      }, 20000);
    });

    ws.addEventListener("message", (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "display_state") renderState(msg);
      } catch (_) {}
    });

    ws.addEventListener("close", (event) => {
      if (event.code === 4001 || event.code === 1008) {
        revokeLocalPairing();
        return;
      }
      scheduleReconnect();
    });

    ws.addEventListener("error", () => {
      if (ws) ws.close();
    });
  }

  async function boot() {
    buildOperatorWaves();
    registerServiceWorker();
    initControls();
    setConnState("reconnecting");
    const ok = await authenticate();
    if (ok === true) {
      connectWs();
    } else if (ok === null) {
      scheduleReconnect();
    }
  }

  boot();
})();
