/* Code Academy motion system.
   - Scroll reveal + stagger (IntersectionObserver, one-shot, never re-runs)
   - Animated counters, progress bars, scroll progress indicator
   - Light 3D tilt + pointer glow (fine pointers only)
   - Subtle parallax for decorative layers
   - Ripple / press feedback for buttons
   - Full prefers-reduced-motion support and a hard safety reveal so content is never hidden

   Standalone (works in the SPA and in legacy pages). Everything is rAF-throttled and uses
   opacity/transform only. */
window.CAMotion = (() => {
  const reduceQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const fineQuery = window.matchMedia?.("(hover: hover) and (pointer: fine)");
  let enabled = !reduceQuery?.matches;
  let revealObserver = null;
  let counterObserver = null;
  let inViewObserver = null;
  let pending = [];
  let revealTimer = 0;
  let scrollQueued = false;
  let scrollBar = null;
  let barFill = null;
  let bound = false;
  let parallaxNodes = [];
  let tiltNode = null;
  let tiltRect = null;
  let pointerRaf = 0;
  let pointerEvent = null;
  let glowNode = null;
  let cleanupFns = [];

  const REVEAL_SELECTOR = [
    "#view > *",
    ".page-head",
    ".welcome-hero",
    ".detail-hero",
    ".featured",
    ".section-title",
    ".filter-bar",
    ".stat-grid > *",
    ".dash-grid > *",
    ".course-grid > *",
    ".section-cards > *",
    ".badge-grid > *",
    ".grid-2 > *",
    ".grid-3 > *",
    ".list-stack > *",
    ".continue-list > *",
    ".task-list > *",
    ".recent-list > *",
    ".detail-main > *",
    ".settings-layout > *",
    ".community-layout > *",
    ".challenge-layout > *",
    ".lesson-body > *",
    ".lesson-side > *",
    ".lesson-body .lesson-content > *",
    ".lesson-section .attach-list > *",
    ".module-files .attach-list > *",
    ".attach-admin",
    ".attach-admin .attach-list > *",
    ".builder-module",
    ".builder-lesson-wrap",
    ".course-grid > *",
    ".teacher-grid > *",
    ".list-stack > *",
    ".settings-layout > *",
    ".lesson-media",
    ".home .panel",
    ".home .journey li",
    ".auth-panel",
    ".auth-brand"
  ].join(",");

  const TILT_SELECTOR = ".course-card, .stat, .badge-card, .featured, .continue-card, .post, .mini-leader";
  const GLOW_SELECTOR = ".course-card, .stat, .badge-card, .featured, .continue-card, .post, .mini-leader";
  const INVIEW_SELECTOR = ".course-card, .stat, .badge-card, .continue-card, .lesson-section, .featured, [data-reveal], [data-depth]";
  const SKIP_PARENT = ".modal-backdrop, .dropdown, .toast-stack, .state, .skeleton-wrap, .ca-state";

  function isArabic() { return document.documentElement.lang !== "en"; }
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  function variantFor(node) {
    if (node.classList.contains("welcome-hero") || node.classList.contains("detail-hero")) return "scale";
    if (node.classList.contains("featured") || node.classList.contains("home-panel")) return "blur";
    if (node.classList.contains("auth-brand")) return "left";
    if (node.classList.contains("auth-panel")) return "right";
    if (node.classList.contains("section-title") || node.classList.contains("filter-bar") || node.classList.contains("lesson-readbar")) return "down";
    if (node.classList.contains("lesson-media")) return "scale";
    return "up";
  }

  /* ------------------------------------------------------------------ reveal */

  function ensureObservers() {
    if (!revealObserver && "IntersectionObserver" in window) {
      revealObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const node = entry.target;
          node.classList.add("is-visible");
          node.classList.add("seen");
          if (node.dataset.counter) animateCounter(node);
          revealObserver.unobserve(node);
        }
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.04 });
    }
    if (!counterObserver && "IntersectionObserver" in window) {
      counterObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          animateCounter(entry.target);
          counterObserver.unobserve(entry.target);
        }
      }, { threshold: 0.3 });
    }
    if (!inViewObserver && "IntersectionObserver" in window) {
      inViewObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle("in-view", entry.isIntersecting);
        }
      }, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });
    }
  }

  function revealTargets(root) {
    if (!enabled) return;
    ensureObservers();
    const nodes = [...root.querySelectorAll(REVEAL_SELECTOR)].filter((node) => {
      if (node.closest(SKIP_PARENT)) return false;
      if (node.dataset.motionReveal) return false;
      if (node.classList.contains("reveal-safe") || node.classList.contains("reveal")) return false;
      if (!node.offsetParent && node.getClientRects().length === 0) return false; // hidden
      return !node.matches("input, textarea, select, option, script, style");
    });
    let tagged = 0;
    for (const node of nodes) {
      if (tagged > 70) break;
      const parent = node.parentElement;
      const siblings = parent ? [...parent.children].filter((child) => nodes.includes(child)) : [node];
      const position = Math.max(0, siblings.indexOf(node));
      node.dataset.motionReveal = "1";
      if (!node.hasAttribute("data-reveal")) node.setAttribute("data-reveal", variantFor(node));
      node.style.setProperty("--reveal-delay", `${Math.min(position, 8) * 55}ms`);
      revealObserver?.observe(node);
      pending.push(node);
      tagged += 1;
    }
    if (!nodes.length) return;
    if (!revealObserver) {
      // No IntersectionObserver (very old browsers / test DOM): never hide content.
      for (const node of nodes) {
        if (!node.hasAttribute("data-reveal")) node.setAttribute("data-reveal", variantFor(node));
        node.dataset.motionReveal = "1";
        node.classList.add("is-visible");
      }
      return;
    }
    clearTimeout(revealTimer);
    revealTimer = setTimeout(revealAll, 1800);
  }

  function revealAll() {
    for (const node of pending) node.classList.add("is-visible");
    pending = [];
  }

  /* ---------------------------------------------------------------- counters */

  function toLatin(value) {
    return String(value)
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  }

  function counterParts(node) {
    if (node.dataset.counterParts) return JSON.parse(node.dataset.counterParts);
    const text = node.textContent || "";
    const normalized = toLatin(text);
    const match = normalized.match(/-?\d[\d.,]*/);
    if (!match) return null;
    const raw = match[0].replace(/,/g, "");
    const value = Number(raw);
    if (!Number.isFinite(value) || Math.abs(value) > 1e9 || raw.replace(/[^\d]/g, "").length > 9) return null;
    const decimals = (raw.split(".")[1] || "").length;
    const parts = {
      value,
      decimals,
      prefix: text.slice(0, match.index),
      suffix: text.slice(match.index + match[0].length)
    };
    node.dataset.counterParts = JSON.stringify(parts);
    return parts;
  }

  function animateCounter(node) {
    if (!enabled || node.dataset.counterDone === "1" || node.dataset.counterArmed !== "1") return;
    const parts = counterParts(node);
    if (!parts || parts.value === 0) { node.dataset.counterDone = "1"; return; }
    node.dataset.counterDone = "1";
    const locale = isArabic() ? "ar-EG" : "en-US";
    const format = (value) => new Intl.NumberFormat(locale, {
      minimumFractionDigits: parts.decimals,
      maximumFractionDigits: parts.decimals
    }).format(value);
    const start = performance.now();
    const duration = Math.min(900, 420 + Math.log10(parts.value + 1) * 160);
    const frame = (now) => {
      if (!enabled || !node.isConnected) return;
      const progress = Math.min(1, (now - start) / duration);
      node.textContent = parts.prefix + format(parts.value * easeOut(progress)) + parts.suffix;
      if (progress < 1) requestAnimationFrame(frame);
      else node.textContent = parts.prefix + format(parts.value) + parts.suffix;
    };
    requestAnimationFrame(frame);
  }

  function armCounters(root) {
    if (!enabled) return;
    const nodes = root.querySelectorAll(".stat-value, .stat-inline strong, [data-count]");
    for (const node of nodes) {
      if (node.dataset.counterArmed === "1" || node.dataset.counterDone === "1") continue;
      const parts = counterParts(node);
      if (!parts) continue;
      node.dataset.counterArmed = "1";
      if (node.dataset.motionReveal === "1") continue; // revealed handler animates it
      if (counterObserver) counterObserver.observe(node);
      else animateCounter(node);
    }
  }

  /* ------------------------------------------------------------ scroll / bar */

  function ensureScrollBar() {
    if (scrollBar) return;
    scrollBar = document.createElement("div");
    scrollBar.className = "scroll-progress";
    scrollBar.setAttribute("aria-hidden", "true");
    barFill = document.createElement("i");
    scrollBar.append(barFill);
    document.body.append(scrollBar);
  }

  function scheduleScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      updateScroll();
    });
  }

  function updateScroll() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const ratio = max > 8 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    doc.style.setProperty("--page-scroll", ratio.toFixed(4));
    if (scrollBar) {
      doc.style.setProperty("--scroll-progress", ratio.toFixed(4));
      scrollBar.classList.toggle("is-active", ratio > 0.005 && ratio < 0.995);
    }
    if (!enabled || !parallaxNodes.length) return;
    const viewport = window.innerHeight;
    for (const entry of parallaxNodes) {
      if (!entry.node.isConnected) continue;
      const rect = entry.node.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > viewport + 120) continue;
      const offset = (rect.top + rect.height / 2 - viewport / 2) * entry.speed;
      const clamped = Math.max(-70, Math.min(70, offset));
      entry.node.style.transform = `translate3d(0, ${clamped.toFixed(2)}px, 0)`;
    }
  }

  function armParallax(root) {
    if (!enabled) return;
    const nodes = root.querySelectorAll('[data-parallax], .welcome-hero .hero-orb, .welcome-hero .hero-decor code, .detail-hero .course-cover, [data-depth]');
    for (const node of nodes) {
      if (node.dataset.motionParallax === "1") continue;
      if (node.dataset.motionReveal === "1") continue; // reveal owns the transform
      if (node.dataset.motionDepth === "1") continue; // depth layers handled separately
      node.dataset.motionParallax = "1";
      const speed = Number(node.dataset.parallax) || (node.classList.contains("hero-orb") ? 0.05 : 0.028);
      parallaxNodes.push({ node, speed });
    }
    // Add depth layers for parallax based on viewport
    const depthNodes = root.querySelectorAll("[data-depth]");
    for (const node of depthNodes) {
      if (node.dataset.motionDepth === "1") continue;
      node.dataset.motionDepth = "1";
      const rect = node.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const distFromCenter = Math.hypot(centerX - window.innerWidth / 2, centerY - window.innerHeight / 2);
      // Slower speed for deeper layers
      const speed = 0.01 + (distFromCenter / window.innerWidth) * 0.02;
      parallaxNodes.push({ node, speed });
    }
  }

  function armInView(root) {
    if (!enabled || !inViewObserver) return;
    const nodes = root.querySelectorAll(INVIEW_SELECTOR);
    for (const node of nodes) {
      if (node.dataset.motionInview === "1") continue;
      node.dataset.motionInview = "1";
      inViewObserver.observe(node);
    }
  }

  /* -------------------------------------------------------------- tilt/glow */

  function pointerMove(event) {
    if (!enabled || event.pointerType !== "mouse" || !fineQuery?.matches) return;
    pointerEvent = event;
    if (pointerRaf) return;
    pointerRaf = requestAnimationFrame(applyPointer);
  }

  function applyPointer() {
    pointerRaf = 0;
    const event = pointerEvent;
    if (!event) return;
    updateSpotlight(event);
    const tiltTarget = event.target.closest?.(TILT_SELECTOR);
    if (tiltNode && tiltNode !== tiltTarget) resetTilt();
    if (tiltTarget) {
      if (tiltNode !== tiltTarget) {
        tiltNode = tiltTarget;
        tiltRect = tiltNode.getBoundingClientRect();
        tiltNode.classList.add("is-tilting");
      }
      const { clientX, clientY } = event;
      const px = (clientX - tiltRect.left) / Math.max(1, tiltRect.width);
      const py = (clientY - tiltRect.top) / Math.max(1, tiltRect.height);
      // Enhanced strength with slight momentum based on recent position
      const strength = tiltNode.classList.contains("stat") ? 3.2 : 5;
      tiltNode.style.setProperty("--ry", `${(px - 0.5) * strength * 2}deg`);
      tiltNode.style.setProperty("--rx", `${(0.5 - py) * strength * 2}deg`);
      tiltNode.style.setProperty("--mx", `${px * 100}%`);
      tiltNode.style.setProperty("--my", `${py * 100}%`);
    }
    // Enhanced glow: follow mouse with lag + edge proximity intensity
    const glowTarget = event.target.closest?.(GLOW_SELECTOR);
    if (glowNode && glowNode !== glowTarget) {
      glowNode.classList.remove("is-glowing");
      glowNode.style.removeProperty("--edge-glow");
      glowNode.style.removeProperty("--mx");
      glowNode.style.removeProperty("--my");
      glowNode.removeAttribute("data-lastmx");
      glowNode.removeAttribute("data-lastmy");
    }
    if (glowTarget) {
      const rect = glowTarget.getBoundingClientRect();
      const px = (event.clientX - rect.left) / Math.max(1, rect.width);
      const py = (event.clientY - rect.top) / Math.max(1, rect.height);
      const targetMX = px * 100;
      const targetMY = py * 100;
      // Edge proximity: stronger when near edges/corners
      const edgeX = Math.min(px, 1 - px);
      const edgeY = Math.min(py, 1 - py);
      const edgeDist = Math.min(edgeX, edgeY); // 0 at edge, 0.5 at center
      const cornerBoost = (1 - Math.min(1, Math.hypot(px - 0.5, py - 0.5) / 0.72));
      const edgeGlow = Math.max(0.18, Math.min(1, (1 - edgeDist * 2.4) * 0.75 + cornerBoost * 0.35));
      glowTarget.style.setProperty("--edge-glow", edgeGlow.toFixed(3));
      if (glowTarget.dataset.lastMX === undefined) {
        glowTarget.style.setProperty("--mx", `${targetMX}%`);
        glowTarget.style.setProperty("--my", `${targetMY}%`);
      } else {
        const lastMX = Number(glowTarget.dataset.lastMX);
        const lastMY = Number(glowTarget.dataset.lastMY);
        const smoothedMX = targetMX * 0.7 + lastMX * 0.3;
        const smoothedMY = targetMY * 0.7 + lastMY * 0.3;
        glowTarget.style.setProperty("--mx", `${smoothedMX}%`);
        glowTarget.style.setProperty("--my", `${smoothedMY}%`);
      }
      glowTarget.dataset.lastMX = targetMX;
      glowTarget.dataset.lastMY = targetMY;
      glowTarget.classList.add("is-glowing");
      glowNode = glowTarget;
    }
  }

  function resetTilt() {
    if (tiltNode) {
      tiltNode.classList.add("is-resetting");
      tiltNode.classList.remove("is-tilting");
      tiltNode.style.removeProperty("--rx");
      tiltNode.style.removeProperty("--ry");
      tiltNode.style.removeProperty("--mx");
      tiltNode.style.removeProperty("--my");
      const node = tiltNode;
      setTimeout(() => node.classList.remove("is-resetting"), 260);
    }
    tiltNode = null;
    tiltRect = null;
    if (glowNode) {
      if (glowNode.dataset.lastMX !== undefined) {
        glowNode.style.removeProperty("--mx");
        glowNode.style.removeProperty("--my");
        glowNode.removeAttribute("data-lastmx");
        glowNode.removeAttribute("data-lastmy");
      }
      glowNode.style.removeProperty("--edge-glow");
      glowNode.classList.remove("is-glowing");
    }
    glowNode = null;
  }

  /* -------------------------------------------------------------- touch tilt */
  let touchStartX = 0;
  let touchStartY = 0;
  let touchCurrentX = 0;

  function handleTouchStart(event) {
    if (!enabled || event.touches.length !== 1) return;
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
    touchCurrentX = touchStartX;
    const tiltTarget = event.target.closest?.(TILT_SELECTOR);
    if (tiltNode && tiltNode !== tiltTarget) resetTilt();
    tiltNode = tiltTarget ? tiltTarget : null;
    tiltRect = tiltNode ? tiltNode.getBoundingClientRect() : null;
  }

  function handleTouchMove(event) {
    if (!enabled || event.touches.length !== 1 || !tiltNode) return;
    touchCurrentX = event.touches[0].clientX;
    const deltaX = touchCurrentX - touchStartX;
    const deltaY = event.touches[0].clientY - touchStartY;
    // Only tilt when horizontal intent is clear-ish; avoid fighting vertical scroll
    if (Math.abs(deltaY) > Math.abs(deltaX) + 10) return;
    if (!tiltNode.classList.contains("is-tilting")) tiltNode.classList.add("is-tilting");
    const swipeRatio = Math.max(-1, Math.min(1, deltaX / 100));
    const strength = tiltNode.classList.contains("stat") ? 3.2 : 5;
    tiltNode.style.setProperty("--ry", `${swipeRatio * strength * 2}deg`);
    tiltNode.style.setProperty("--rx", `${-Math.max(-1, Math.min(1, deltaY / 120)) * strength * 0.6}deg`);
  }

  function handleTouchEnd() {
    if (!enabled || !tiltNode) return;
    // Return to original position
    tiltNode.classList.add("is-resetting");
    tiltNode.classList.remove("is-tilting");
    setTimeout(() => {
      if (tiltNode) {
        tiltNode.style.removeProperty("--rx");
        tiltNode.style.removeProperty("--ry");
        tiltNode.style.removeProperty("--mx");
        tiltNode.style.removeProperty("--my");
        tiltNode.classList.remove("is-resetting");
      }
      tiltNode = null;
      tiltRect = null;
    }, 260);
  }

  function armInteractive(root) {
    for (const node of root.querySelectorAll(TILT_SELECTOR)) {
      if (node.dataset.motionInteractive === "1") continue;
      node.dataset.motionInteractive = "1";
      node.classList.add("motion-interactive");
    }
    for (const node of root.querySelectorAll("[data-tilt], [data-glow], [data-depth]")) {
      node.classList.add("motion-interactive");
    }
  }

  /* ------------------------------------------------------------------ ripple */

  function onPointerDown(event) {
    if (!enabled) return;
    const button = event.target.closest?.(".btn, .ca-btn, button");
    if (!button || button.disabled || button.getAttribute("aria-disabled") === "true") return;
    if (button.closest(".dropdown, .toast-stack, .question-map")) return;
    const rect = button.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.1;
    const ripple = document.createElement("span");
    ripple.className = "ca-ripple";
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
    button.append(ripple);
    button.classList.add("is-pressed");
    const remove = () => {
      ripple.remove();
      button.classList.remove("is-pressed");
    };
    ripple.addEventListener("animationend", remove, { once: true });
    setTimeout(remove, 700);
  }

  /* --------------------------------------------------------------- lifecycle */

  function cleanupPage() {
    for (const fn of cleanupFns.splice(0)) {
      try { fn(); } catch (error) { console.warn(error); }
    }
    resetTilt();
    clearTimeout(revealTimer);
    revealAll();
    revealObserver?.disconnect();
    counterObserver?.disconnect();
    inViewObserver?.disconnect();
    revealObserver = null;
    counterObserver = null;
    inViewObserver = null;
    pending = [];
    parallaxNodes = [];
    if (scrollQueued) scrollQueued = false;
  }

  function pageEnter(view) {
    if (!view) return;
    view.classList.remove("route-enter");
    // Force a reflow so the animation restarts on every navigation.
    void view.offsetWidth;
    view.classList.add("route-enter");
    const done = () => view.classList.remove("route-enter");
    view.addEventListener("animationend", done, { once: true });
  }

  /* Micro-interaction feedback for save / copy / add / delete results. */
  function feedback(node, kind = "ok") {
    if (!node || !enabled || !node.classList) return;
    const cls = kind === "fail" ? "is-fail" : kind === "ok" ? "is-ok" : "ca-success-pulse";
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls), cls === "ca-success-pulse" ? 950 : 700);
  }

  /* ---------------------------------------------------------- ambient world */
  function ensureAmbient() {
    if (document.querySelector(".ambient-world")) return;
    // Only in browser with DOM
    if (!document.body) return;
    const wrap = document.createElement("div");
    wrap.className = "ambient-world";
    wrap.setAttribute("aria-hidden", "true");
    wrap.innerHTML = `
      <div class="aw-grid"></div>
      <div class="aw-orb" style="width:220px;height:220px;inset-block-start:8%;inset-inline-start:6%;animation-delay:-2s"></div>
      <div class="aw-orb purple" style="width:160px;height:160px;inset-block-start:62%;inset-inline-end:8%;animation-delay:-6s"></div>
      <div class="aw-orb gold" style="width:120px;height:120px;inset-block-start:18%;inset-inline-end:18%;animation-delay:-9s"></div>
      <div class="aw-ring" style="width:260px;height:260px;inset-block-start:55%;inset-inline-start:-40px;animation-duration:34s"></div>
      <div class="aw-ring" style="width:180px;height:180px;inset-block-start:10%;inset-inline-end:-30px;animation-duration:26s;animation-direction:reverse"></div>
      <span class="aw-token" style="inset-block-start:22%;inset-inline-start:14%;animation-delay:-1s">&lt;/&gt;</span>
      <span class="aw-token" style="inset-block-start:74%;inset-inline-start:22%;animation-delay:-5s">{ }</span>
      <span class="aw-token" style="inset-block-start:34%;inset-inline-end:12%;animation-delay:-8s">010101</span>
      <span class="aw-token" style="inset-block-start:68%;inset-inline-end:24%;animation-delay:-3s">[]</span>
      <span class="aw-token" style="inset-block-start:46%;inset-inline-start:4%;animation-delay:-11s">const</span>
      <span class="aw-token" style="inset-block-start:14%;inset-inline-end:36%;animation-delay:-7s">&lt;AI/&gt;</span>
      <span class="aw-particle" style="inset-block-start:28%;inset-inline-start:32%;animation-delay:-1s"></span>
      <span class="aw-particle" style="inset-block-start:52%;inset-inline-start:72%;animation-delay:-3s"></span>
      <span class="aw-particle" style="inset-block-start:78%;inset-inline-start:58%;animation-delay:-2s"></span>
      <span class="aw-particle" style="inset-block-start:16%;inset-inline-start:68%;animation-delay:-4s"></span>
      <span class="aw-particle" style="inset-block-start:64%;inset-inline-start:12%;animation-delay:-5s"></span>
    `;
    document.body.prepend(wrap);
  }

  function updateSpotlight(event) {
    if (!enabled || !fineQuery?.matches || event.pointerType !== "mouse") return;
    const hero = event.target.closest?.(".welcome-hero, .hero, .page-hero, .auth-brand, .detail-hero");
    const target = hero || document.querySelector(".welcome-hero, .hero, .page-hero, .detail-hero");
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    target.classList.add("hero-spotlight");
    target.style.setProperty("--spot-x", `${x}%`);
    target.style.setProperty("--spot-y", `${y}%`);
  }

  function enhance(root = document) {
    if (!root || enabled === false) return;
    ensureAmbient();
    ensureObservers();
    revealTargets(root);
    armCounters(root);
    armParallax(root);
    armInView(root);
    if (fineQuery?.matches) armInteractive(root);
    updateScroll();
  }

  function bindGlobal() {
    if (bound) return;
    bound = true;
    ensureScrollBar();
    window.addEventListener("scroll", scheduleScroll, { passive: true });
    window.addEventListener("resize", scheduleScroll, { passive: true });
    document.addEventListener("pointermove", pointerMove, { passive: true });
    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("pointerleave", resetTilt, { passive: true });
    // Touch tilt for mobile
    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    document.addEventListener("touchmove", handleTouchMove, { passive: true });
    document.addEventListener("touchend", handleTouchEnd, { passive: true });
    const onPreference = () => {
      const next = !reduceQuery?.matches;
      if (next === enabled) return;
      enabled = next;
      document.documentElement.classList.toggle("motion", enabled);
      if (!enabled) {
        revealAll();
        resetTilt();
        for (const entry of parallaxNodes) entry.node.style.removeProperty("transform");
        // Disable touch tilt when reduced motion is on
        document.removeEventListener("touchstart", handleTouchStart);
        document.removeEventListener("touchmove", handleTouchMove);
        document.removeEventListener("touchend", handleTouchEnd);
      } else {
        enhance(document);
        // Re-add touch listeners
        document.addEventListener("touchstart", handleTouchStart, { passive: true });
        document.addEventListener("touchmove", handleTouchMove, { passive: true });
        document.addEventListener("touchend", handleTouchEnd, { passive: true });
      }
    };
    try { reduceQuery?.addEventListener?.("change", onPreference); } catch { /* older Safari */ }
  }

  function init(root = document) {
    document.documentElement.classList.add("motion-ready");
    document.documentElement.classList.toggle("motion", enabled);
    bindGlobal();
    enhance(root);
  }

  return {
    init,
    enhance,
    cleanupPage,
    pageEnter,
    feedback,
    revealAll,
    refresh: () => enhance(document),
    get enabled() { return enabled; }
  };
})();

/* Allow SPA modules to reference the engine through CA. */
window.CA = window.CA || {};
CA.motion = window.CAMotion;
