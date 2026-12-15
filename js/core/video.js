/* Unified lesson video player.
   Supports YouTube, Vimeo, Dailymotion, Google Drive previews, generic embed URLs and
   direct HTML5 media files (MP4/WebM/Ogg/MOV).

   Security rules:
   - only absolute http(s) URLs are accepted;
   - user input is never written as HTML; iframe/video sources are set with setAttribute;
   - unknown embeds are sandboxed and cannot touch the parent document;
   - a URL is never "guessed" into an embed. Known platforms are converted with their
     documented embed URLs; anything else requires the explicit "Embed URL" type.

   This file is standalone (works in the SPA and in the legacy pages). */
window.CA = window.CA || {};

CA.video = (() => {
  const T = (ar, en) => {
    try {
      if (window.CA && typeof window.CA.t === "function") return window.CA.t(ar, en);
    } catch { /* noop */ }
    return document.documentElement.lang === "en" ? en : ar;
  };

  const DIRECT_RE = /\.(mp4|webm|ogv|ogg|m4v|mov)(?:$|[?#])/i;
  const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
  const VIMEO_ID_RE = /^\d{5,}$/;
  const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,}$/;

  const PROVIDERS = {
    youtube: { ar: "YouTube", en: "YouTube" },
    vimeo: { ar: "Vimeo", en: "Vimeo" },
    dailymotion: { ar: "Dailymotion", en: "Dailymotion" },
    drive: { ar: "Google Drive", en: "Google Drive" },
    direct: { ar: "فيديو مباشر", en: "Direct video" },
    custom: { ar: "تضمين خارجي", en: "External embed" }
  };

  const TYPES = [
    { value: "auto", ar: "اكتشاف تلقائي", en: "Auto Detect" },
    { value: "direct", ar: "رابط فيديو مباشر (MP4/WebM)", en: "Direct Video URL" },
    { value: "youtube", ar: "YouTube", en: "YouTube" },
    { value: "vimeo", ar: "Vimeo", en: "Vimeo" },
    { value: "dailymotion", ar: "Dailymotion", en: "Dailymotion" },
    { value: "drive", ar: "Google Drive", en: "Google Drive" },
    { value: "embed", ar: "رابط Embed", en: "Embed URL" }
  ];

  const TYPE_VALUES = new Set(TYPES.map((item) => item.value));

  /* ------------------------------------------------------------------ helpers */

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class" || key === "className") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (key === "style" && typeof value === "object") Object.assign(node.style, value);
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value === true) node.setAttribute(key, "");
      else node.setAttribute(key, value);
    }
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === "") continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function safeUrl(raw) {
    const value = String(raw || "").trim();
    if (!/^https?:\/\//i.test(value)) return null;
    try {
      const url = new URL(value);
      if (!["http:", "https:"].includes(url.protocol)) return null;
      if (url.username || url.password) return null;
      return url;
    } catch {
      return null;
    }
  }

  function hostOf(url) {
    return url.hostname.replace(/^www\./i, "").toLowerCase();
  }

  function providerLabel(provider) {
    const entry = PROVIDERS[provider] || PROVIDERS.custom;
    return T(entry.ar, entry.en);
  }

  function typeLabel(value) {
    const entry = TYPES.find((item) => item.value === value) || TYPES[0];
    return T(entry.ar, entry.en);
  }

  function safeSeconds(value) {
    const numeric = Number(String(value || "").replace(/[^\d]/g, ""));
    return Number.isFinite(numeric) && numeric > 0 && numeric < 86400 ? numeric : 0;
  }

  /* ------------------------------------------------------------------- detect */

  function youtubeInfo(url) {
    const host = hostOf(url);
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0] || "";
      if (!YOUTUBE_ID_RE.test(id)) return null;
      return embed("youtube", `https://www.youtube-nocookie.com/embed/${id}${timeParam(url)}`);
    }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return null;
    const path = url.pathname.replace(/\/+$/, "");
    let id = url.searchParams.get("v") || "";
    if (!id) {
      const match = path.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
      if (match) id = match[1];
    }
    if (YOUTUBE_ID_RE.test(id)) {
      return embed("youtube", `https://www.youtube-nocookie.com/embed/${id}${timeParam(url)}`);
    }
    const list = url.searchParams.get("list") || "";
    if (/^[A-Za-z0-9_-]{10,}$/.test(list)) {
      return embed("youtube", `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}${startParam(url)}`);
    }
    return null;
  }

  function vimeoInfo(url) {
    const host = hostOf(url);
    if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
    const match = url.pathname.match(/\/(?:video\/)?(\d{5,})(?:\/|$|\?)/);
    if (!match || !VIMEO_ID_RE.test(match[1])) return null;
    const hash = url.searchParams.get("h");
    const suffix = hash && /^[A-Za-z0-9]+$/.test(hash) ? `?h=${encodeURIComponent(hash)}` : "";
    return embed("vimeo", `https://player.vimeo.com/video/${match[1]}${suffix}`);
  }

  function dailymotionInfo(url) {
    const host = hostOf(url);
    if (host !== "dailymotion.com" && host !== "dai.ly") return null;
    const match = url.pathname.match(/\/(?:embed\/)?(?:video\/)?([A-Za-z0-9]+)(?:\/|$|\?)/);
    if (!match || match[1].length < 5) return null;
    return embed("dailymotion", `https://www.dailymotion.com/embed/video/${match[1]}`);
  }

  function driveInfo(url) {
    const host = hostOf(url);
    if (host !== "drive.google.com" && host !== "docs.google.com") return null;
    const pathId = (url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})(?:\/|$)/) || [])[1];
    const queryId = url.searchParams.get("id") || "";
    const id = pathId || queryId;
    if (!id || !DRIVE_ID_RE.test(id)) return null;
    return embed("drive", `https://drive.google.com/file/d/${id}/preview`);
  }

  function embed(provider, src) {
    return { provider, kind: "embed", src };
  }

  function timeParam(url) {
    const value = url.searchParams.get("t") || url.searchParams.get("start");
    const seconds = safeSeconds(value);
    return seconds ? `?start=${seconds}` : "";
  }

  function startParam(url) {
    const seconds = safeSeconds(url.searchParams.get("t") || url.searchParams.get("start"));
    return seconds ? `&start=${seconds}` : "";
  }

  function detect(url) {
    if (DIRECT_RE.test(url.pathname)) {
      return { provider: "direct", kind: "direct", src: url.href };
    }
    const known = youtubeInfo(url) || vimeoInfo(url) || dailymotionInfo(url) || driveInfo(url);
    if (known) return known;
    // A structural embed path is a documented embed, not a guess.
    if (/\/(embed|player|preview|e)(\/|$)/i.test(url.pathname) || /(^|[?&])embed=1(&|$)/i.test(url.search)) {
      return { provider: "custom", kind: "embed", src: url.href };
    }
    return null;
  }

  function resolve(raw, type) {
    const safeType = TYPE_VALUES.has(type) ? type : "auto";
    const url = safeUrl(raw);
    if (!url) {
      return fail(T("أدخل رابطًا كاملًا يبدأ بـ https://", "Enter a full link starting with https://"), safeType);
    }
    const found = detect(url);

    if (safeType === "auto") {
      if (found) return ok(found, safeType, url);
      return fail(T(
        "تعذر اكتشاف المنصة. اختر نوع الفيديو يدويًا، أو الصق رابط Embed رسميًا.",
        "Could not detect the platform. Choose the video type manually, or paste an official embed URL."
      ), safeType);
    }

    if (safeType === "direct") {
      const warnings = DIRECT_RE.test(url.pathname)
        ? []
        : [T(
          "الرابط لا ينتهي بامتداد فيديو معروف. سيعمل فقط إذا كان الخادم يرسل ملف فيديو مباشرًا.",
          "The link has no known media extension. It only works if the server returns a direct media file."
        )];
      return ok({ provider: "direct", kind: "direct", src: url.href }, safeType, url, warnings);
    }

    if (safeType === "embed") {
      if (found) return ok(found, safeType, url, found.provider === "custom" ? [EMBED_WARNING] : []);
      return ok({ provider: "custom", kind: "embed", src: url.href }, safeType, url, [EMBED_WARNING]);
    }

    if (found && found.provider === safeType) return ok(found, safeType, url);
    return fail(T(
      `الرابط لا يطابق النوع المحدد (${typeLabel(safeType)}). راجع الرابط أو غيّر النوع.`,
      `The link does not match the selected type (${typeLabel(safeType)}). Check the link or change the type.`
    ), safeType);
  }

  const EMBED_WARNING = T(
    "تأكد أن المنصة تسمح بالتضمين. إذا ظهرت صفحة فارغة، افتح الرابط في نافذة جديدة.",
    "Make sure the platform allows embedding. If the frame stays blank, open the link in a new tab."
  );

  function ok(found, type, url, warnings = []) {
    return {
      ok: true,
      type,
      kind: found.kind,
      provider: found.provider,
      providerLabel: providerLabel(found.provider),
      src: found.src,
      original: url.href,
      warnings
    };
  }

  function fail(reason, type) {
    return { ok: false, type, reason };
  }

  function describe(raw, type) {
    const value = String(raw || "").trim();
    if (!value) {
      return {
        ok: false,
        tone: "muted",
        text: T(
          "الصق رابط YouTube أو Vimeo أو Dailymotion أو Drive أو MP4/WebM أو رابط Embed.",
          "Paste a YouTube, Vimeo, Dailymotion, Drive, MP4/WebM or embed link."
        )
      };
    }
    const result = resolve(value, type);
    if (!result.ok) return { ok: false, tone: "error", text: result.reason, result };
    const mode = result.kind === "direct" ? T("HTML5", "HTML5") : T("تضمين", "Embed");
    const warning = result.warnings.length ? ` — ${result.warnings[0]}` : "";
    return {
      ok: true,
      tone: result.warnings.length ? "warn" : "ok",
      text: `${result.providerLabel} · ${mode}${warning}`,
      result
    };
  }

  /* ------------------------------------------------------------------ controls */

  const ICONS = {
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    mute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/>',
    full: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/>',
    exit: '<path d="M3 8V5a2 2 0 0 1 2-2h3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M21 16v3a2 2 0 0 1-2 2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
  };

  function icon(name) {
    const span = el("span", { class: "vp-ico", "aria-hidden": "true" });
    span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.play}</svg>`;
    return span;
  }

  function controlButton(action, label, iconName = "play") {
    return el("button", {
      class: "vp-btn",
      type: "button",
      "data-action": action,
      "aria-label": label,
      title: label
    }, icon(iconName));
  }

  /* ------------------------------------------------------------- player nodes */

  function errorNode(result, raw, options) {
    const url = safeUrl(raw);
    return el("div", { class: "video-player video-player-error", role: "alert" },
      el("div", { class: "vp-error-body" },
        el("span", { class: "vp-error-icon" }, icon("alert")),
        el("div", null,
          el("strong", { text: T("تعذر عرض هذا الفيديو", "This video cannot be displayed") }),
          el("p", { text: result.reason || T("الرابط غير مدعوم.", "The link is not supported.") }),
          el("small", { class: "muted", text: T(
            "تأكد من أن الرابط مباشر، عام، ويسمح بالتضمين. لا يتم تشغيل أي محتوى غير موثوق.",
            "Make sure the link is direct, public and embeddable. Untrusted content is never executed."
          ) }),
          url ? el("a", {
            class: "btn btn-ghost btn-sm",
            href: url.href,
            target: "_blank",
            rel: "noopener noreferrer"
          }, icon("external"), T("فتح الرابط في نافذة جديدة", "Open link in a new tab")) : null)));
  }

  function embedPlayer(result, options) {
    const wrap = el("div", { class: "video-player video-player-embed" });
    const frame = el("iframe", {
      class: "vp-frame",
      src: result.src,
      title: options.title || T("مشغل الفيديو", "Video player"),
      allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen",
      allowfullscreen: true,
      referrerpolicy: "strict-origin-when-cross-origin",
      loading: "lazy"
    });
    // Known providers need their own origin/cookies. Unknown embeds get an opaque origin
    // so their scripts can never reach this page, its session or localStorage.
    if (result.provider === "custom") {
      frame.setAttribute("sandbox", "allow-scripts allow-popups allow-forms allow-presentation");
    }
    const note = el("div", { class: "vp-meta" },
      el("span", { class: "vp-provider", text: result.providerLabel }),
      el("a", {
        class: "vp-external",
        href: result.original,
        target: "_blank",
        rel: "noopener noreferrer"
      }, icon("external"), T("فتح في نافذة جديدة", "Open in a new tab")));
    wrap.append(frame, note);
    if (result.warnings.length) {
      wrap.append(el("p", { class: "vp-warning", text: result.warnings[0] }));
    }
    return wrap;
  }

  function formatTime(value) {
    if (!Number.isFinite(value) || value < 0) return "0:00";
    const total = Math.floor(value);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const mm = hours ? String(minutes).padStart(2, "0") : String(minutes);
    return `${hours ? `${hours}:` : ""}${mm}:${String(seconds).padStart(2, "0")}`;
  }

  function directPlayer(result, options) {
    const wrap = el("div", { class: "video-player video-player-direct" });
    const stage = el("div", { class: "vp-stage" });
    const video = el("video", {
      class: "vp-media",
      playsinline: true,
      preload: "metadata",
      "aria-label": options.title || T("فيديو الدرس", "Lesson video")
    });
    video.src = result.src;
    if (options.poster) video.poster = options.poster;

    const overlay = el("button", {
      class: "vp-overlay",
      type: "button",
      "aria-label": T("تشغيل الفيديو", "Play video")
    }, icon("play"));

    const playBtn = controlButton("play", T("تشغيل", "Play"), "play");
    const progress = el("input", {
      class: "vp-range vp-progress",
      type: "range",
      min: "0",
      max: "1000",
      step: "1",
      value: "0",
      "aria-label": T("موضع الفيديو", "Video position")
    });
    const time = el("span", { class: "vp-time", text: "0:00 / 0:00" });
    const muteBtn = controlButton("mute", T("كتم الصوت", "Mute"), "volume");
    const volume = el("input", {
      class: "vp-range vp-volume",
      type: "range",
      min: "0",
      max: "1",
      step: "0.05",
      value: "1",
      "aria-label": T("مستوى الصوت", "Volume")
    });
    const speed = el("select", { class: "vp-speed", "aria-label": T("سرعة التشغيل", "Playback speed") },
      [0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => new Option(`${rate}×`, String(rate), false, rate === 1)));
    const fullBtn = controlButton("full", T("ملء الشاشة", "Fullscreen"), "full");

    const controls = el("div", { class: "vp-controls", dir: "ltr" },
      playBtn,
      progress,
      time,
      muteBtn,
      volume,
      speed,
      fullBtn);
    const status = el("p", { class: "vp-status", role: "status", "aria-live": "polite" });
    stage.append(video, overlay);
    wrap.append(stage, controls, status);

    try {
      const savedVolume = Number(localStorage.getItem("ca-video-volume"));
      if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) {
        video.volume = savedVolume;
        volume.value = String(savedVolume);
      }
    } catch { /* storage may be disabled */ }

    let destroyed = false;
    let lastVolume = video.volume || 1;

    function setError(message) {
      status.textContent = message;
      status.classList.add("is-error");
      wrap.classList.add("has-error");
    }

    function clearError() {
      status.textContent = "";
      status.classList.remove("is-error");
      wrap.classList.remove("has-error");
    }

    function sync() {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      const ratio = duration ? Math.min(1, Math.max(0, current / duration)) : 0;
      progress.value = String(Math.round(ratio * 1000));
      progress.style.setProperty("--vp-fill", `${(ratio * 100).toFixed(2)}%`);
      time.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
      const muted = video.muted || video.volume === 0;
      muteBtn.replaceChildren(icon(muted ? "mute" : "volume"));
      muteBtn.setAttribute("aria-label", muted ? T("تشغيل الصوت", "Unmute") : T("كتم الصوت", "Mute"));
      volume.value = String(muted ? 0 : video.volume);
      volume.style.setProperty("--vp-fill", `${Math.round((muted ? 0 : video.volume) * 100)}%`);
    }

    function setPlaying(isPlaying) {
      wrap.classList.toggle("is-playing", isPlaying);
      playBtn.replaceChildren(icon(isPlaying ? "pause" : "play"));
      playBtn.setAttribute("aria-label", isPlaying ? T("إيقاف مؤقت", "Pause") : T("تشغيل", "Play"));
      if (isPlaying) clearError();
    }

    function toggle() {
      if (video.paused || video.ended) {
        const played = video.play();
        if (played && typeof played.catch === "function") {
          played.catch(() => setError(T(
            "تعذر تشغيل الفيديو. قد يمنع الخادم التشغيل التلقائي أو لا يرسل ملفًا صالحًا.",
            "Could not start the video. Autoplay may be blocked or the server may not serve a valid file."
          )));
        }
      } else {
        video.pause();
      }
    }

    function requestFull(message) {
      if (document.fullscreenElement) {
        document.exitFullscreen?.();
        return;
      }
      const target = wrap;
      const request = target.requestFullscreen || target.webkitRequestFullscreen;
      if (request) {
        const result = request.call(target);
        if (result && typeof result.catch === "function") result.catch(() => setError(message));
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      } else {
        setError(T("ملء الشاشة غير مدعوم في هذا المتصفح.", "Fullscreen is not supported in this browser."));
      }
    }

    function onFullscreenChange() {
      fullBtn.replaceChildren(icon(document.fullscreenElement ? "exit" : "full"));
    }

    function onKeydown(event) {
      if (event.target.closest("input, select, button, a")) return;
      const key = event.key;
      if (key === " " || key === "k" || key === "K") {
        event.preventDefault();
        toggle();
      } else if (key === "ArrowRight") {
        event.preventDefault();
        video.currentTime = Math.min(video.duration || 0, video.currentTime + 5);
      } else if (key === "ArrowLeft") {
        event.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 5);
      } else if (key === "m" || key === "M") {
        video.muted = !video.muted;
      } else if (key === "f" || key === "F") {
        requestFull(T("تعذر تفعيل ملء الشاشة.", "Could not enable fullscreen."));
      }
    }

    function saveVolume() {
      try { localStorage.setItem("ca-video-volume", String(video.volume)); } catch { /* noop */ }
    }

    playBtn.addEventListener("click", toggle);
    overlay.addEventListener("click", toggle);
    video.addEventListener("click", toggle);
    video.addEventListener("play", () => setPlaying(true));
    video.addEventListener("pause", () => setPlaying(false));
    video.addEventListener("ended", () => setPlaying(false));
    video.addEventListener("timeupdate", sync);
    video.addEventListener("loadedmetadata", sync);
    video.addEventListener("durationchange", sync);
    video.addEventListener("volumechange", () => {
      if (video.volume > 0) lastVolume = video.volume;
      sync();
      saveVolume();
    });
    video.addEventListener("waiting", () => wrap.classList.add("is-buffering"));
    video.addEventListener("playing", () => wrap.classList.remove("is-buffering"));
    video.addEventListener("canplay", () => clearError());
    video.addEventListener("error", () => {
      const code = video.error?.code;
      setError(code === 4 || code === 3
        ? T("تعذر فك ترميز الفيديو. جرّب MP4 (H.264) أو WebM.", "The video codec is not supported. Try MP4 (H.264) or WebM.")
        : T("تعذر تحميل الفيديو. تحقق من الرابط، أو أن الخادم يسمح بالوصول (CORS).", "Could not load the video. Check the link, or whether the server allows access (CORS)."));
    });
    progress.addEventListener("input", () => {
      if (!Number.isFinite(video.duration) || !video.duration) return;
      video.currentTime = (Number(progress.value) / 1000) * video.duration;
      sync();
    });
    muteBtn.addEventListener("click", () => {
      if (video.volume === 0) {
        video.muted = false;
        video.volume = lastVolume || 1;
      } else {
        video.muted = !video.muted;
      }
    });
    volume.addEventListener("input", () => {
      const next = Math.min(1, Math.max(0, Number(volume.value)));
      video.muted = next === 0;
      video.volume = next;
      if (next > 0) lastVolume = next;
      sync();
    });
    speed.addEventListener("change", () => {
      video.playbackRate = Math.min(4, Math.max(0.25, Number(speed.value) || 1));
    });
    fullBtn.addEventListener("click", () => requestFull(T("تعذر تفعيل ملء الشاشة.", "Could not enable fullscreen.")));
    wrap.addEventListener("keydown", onKeydown);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);

    wrap._vpDestroy = () => {
      if (destroyed) return;
      destroyed = true;
      try { video.pause(); } catch { /* detached or unsupported media shell */ }
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      video.removeAttribute("src");
    };

    if (result.warnings.length) status.textContent = result.warnings[0];
    sync();
    return wrap;
  }

  function createPlayer(raw, type, options = {}) {
    const result = resolve(raw, type);
    if (!result.ok) return errorNode(result, raw, options);
    return result.kind === "direct" ? directPlayer(result, options) : embedPlayer(result, options);
  }

  return {
    TYPES,
    PROVIDERS,
    typeLabel,
    providerLabel,
    resolve,
    detect: (raw) => {
      const url = safeUrl(raw);
      return url ? detect(url) : null;
    },
    describe,
    createPlayer,
    isDirect: (raw) => Boolean(safeUrl(raw) && DIRECT_RE.test(safeUrl(raw).pathname))
  };
})();
