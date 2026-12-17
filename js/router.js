/* Hash router with role guards, cancellation, hard navigation watchdog and
   graceful 403/404/timeout pages.

   Reliability rules enforced here:
   - exactly one navigation is "current" (monotonic token); a stale page can never
     paint over a newer one because every write goes through a guarded view facade;
   - leaving a route runs its onLeave cleanups, aborts its AbortSignal and stops
     CAMotion observers before the next page starts;
   - every render is bounded: a slow hint, then a watchdog that aborts the page
     and shows a retryable error. No spinner can stay forever;
   - page errors are isolated (one failed widget cannot blank the whole shell). */
window.CA = window.CA || {};

/* Temporary diagnostic counters (opt-in via ?diag=1 or window.CA_DEBUG). */
CA.routerDiag = { init: 0, hashchange: 0, render: 0 };

CA.router = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;
  const ALL = ["student", "teacher", "admin"];
  const STAFF = ["teacher", "admin"];
  const NAV_TIMEOUT = Number(CA.config?.navigationTimeoutMs) || 15000;
  const SLOW_HINT = 4500;

  const routes = [
    { pattern: /^#\/dashboard$/, page: "dashboard", roles: ALL, title: { ar: "لوحة التحكم", en: "Dashboard" } },
    { pattern: /^#\/world$/, page: "worldmap", roles: ALL, title: { ar: "خريطة العالم", en: "Learning World Map" } },
    { pattern: /^#\/daily$/, page: "daily", roles: ALL, title: { ar: "المهام اليومية", en: "Daily Missions" } },


    { pattern: /^#\/courses$/, page: "courses", roles: ALL, title: { ar: "الكورسات", en: "Courses" } },
    { pattern: /^#\/courses\/([^/]+)$/, page: "course", roles: ALL, title: { ar: "تفاصيل الكورس", en: "Course details" } },
    { pattern: /^#\/lessons\/([^/]+)$/, page: "lesson", roles: ALL, title: { ar: "الدرس", en: "Lesson" } },
    { pattern: /^#\/exams$/, page: "exams", roles: ALL, title: { ar: "الاختبارات", en: "Exams" } },
    { pattern: /^#\/exams\/([^/]+)\/result\/([^/]+)$/, page: "examResult", roles: ALL, title: { ar: "نتيجة الاختبار", en: "Exam result" } },
    { pattern: /^#\/exams\/([^/]+)$/, page: "exam", roles: ALL, title: { ar: "الاختبار", en: "Exam" } },
    { pattern: /^#\/challenges$/, page: "challenges", roles: ALL, title: { ar: "التحديات", en: "Challenges" } },
    { pattern: /^#\/challenges\/([^/]+)$/, page: "challenge", roles: ALL, title: { ar: "التحدي", en: "Challenge" } },
    { pattern: /^#\/projects$/, page: "projects", roles: ALL, title: { ar: "المشاريع", en: "Projects" } },
    { pattern: /^#\/projects\/([^/]+)$/, page: "project", roles: ALL, title: { ar: "المشروع", en: "Project" } },
    { pattern: /^#\/notes$/, page: "notes", roles: ALL, title: { ar: "ملاحظاتي", en: "My notes" } },
    { pattern: /^#\/leaderboard$/, page: "leaderboard", roles: ALL, title: { ar: "لوحة المتصدرين", en: "Leaderboard" } },
    { pattern: /^#\/achievements$/, page: "achievements", roles: ALL, title: { ar: "الإنجازات", en: "Achievements" } },
    { pattern: /^#\/certificates$/, page: "certificates", roles: ALL, title: { ar: "شهاداتي", en: "My Certificates" } },
    { pattern: /^#\/certificates\/(?<id>[^/]+)$/, page: "certificateView", roles: ALL, title: { ar: "الشهادة", en: "Certificate" } },
    { pattern: /^#\/profile$/, page: "profile", roles: ALL, title: { ar: "الملف الشخصي", en: "Profile" } },
    { pattern: /^#\/notifications$/, page: "notifications", roles: ALL, title: { ar: "الإشعارات", en: "Notifications" } },
    { pattern: /^#\/settings$/, page: "settings", roles: ALL, title: { ar: "الإعدادات", en: "Settings" } },
    { pattern: /^#\/community$/, page: "community", roles: ALL, title: { ar: "المجتمع", en: "Community" } },
    { pattern: /^#\/search$/, page: "search", roles: ALL, title: { ar: "البحث", en: "Search" } },
    { pattern: /^#\/teacher$/, page: "teacher", roles: STAFF, title: { ar: "لوحة المدرس", en: "Teacher dashboard" } },
    { pattern: /^#\/teacher\/courses$/, page: "teacherCourses", roles: STAFF, title: { ar: "كورساتي", en: "My courses" } },
    { pattern: /^#\/teacher\/course\/([^/]+)$/, page: "courseEditor", roles: STAFF, title: { ar: "محرر الكورس", en: "Course editor" } },
    { pattern: /^#\/teacher\/students$/, page: "teacherStudents", roles: STAFF, title: { ar: "الطلاب", en: "Students" } },
    { pattern: /^#\/teacher\/submissions$/, page: "teacherSubmissions", roles: STAFF, title: { ar: "التسليمات", en: "Submissions" } },
    { pattern: /^#\/teacher\/reports$/, page: "teacherReports", roles: STAFF, title: { ar: "التقارير", en: "Reports" } },
    { pattern: /^#\/admin$/, page: "admin", roles: ["admin"], title: { ar: "لوحة الإدارة", en: "Admin dashboard" } },
    { pattern: /^#\/admin\/users$/, page: "adminUsers", roles: ["admin"], title: { ar: "المستخدمون", en: "Users" } },
    { pattern: /^#\/admin\/courses$/, page: "adminCourses", roles: ["admin"], title: { ar: "إدارة الكورسات", en: "Courses" } },
    { pattern: /^#\/admin\/categories$/, page: "adminCategories", roles: ["admin"], title: { ar: "التصنيفات", en: "Categories" } },
    { pattern: /^#\/admin\/content$/, page: "adminContent", roles: ["admin"], title: { ar: "إدارة المحتوى", en: "Content" } },
    { pattern: /^#\/admin\/questions$/, page: "adminQuestions", roles: ["admin"], title: { ar: "بنك الأسئلة", en: "Questions bank" } },
    { pattern: /^#\/admin\/challenges$/, page: "adminChallenges", roles: ["admin"], title: { ar: "إدارة التحديات", en: "Challenges" } },
    { pattern: /^#\/admin\/rewards$/, page: "adminRewards", roles: ["admin"], title: { ar: "المكافآت وXP", en: "Rewards & XP" } },
    { pattern: /^#\/admin\/notifications$/, page: "adminNotifications", roles: ["admin"], title: { ar: "إدارة الإشعارات", en: "Notifications" } },
    { pattern: /^#\/admin\/settings$/, page: "adminSettings", roles: ["admin"], title: { ar: "إعدادات المنصة", en: "Platform settings" } },
    { pattern: /^#\/admin\/audit$/, page: "adminAudit", roles: ["admin"], title: { ar: "سجل التدقيق", en: "Audit log" } },
    { pattern: /^#\/admin\/certificates$/, page: "adminCertificates", roles: ["admin"], title: { ar: "الشهادات", en: "Certificates" } }
  ];

  let seq = 0;
  let state = null; // { token, key, controller, cleanup, rendered, page }
  let inFlight = null; // { key, promise }
  let lastKey = null;
  let announcer = null;
  let bound = false;

  function parse() {
    let raw = location.hash || "";
    if (!raw || raw === "#") return { path: "", query: new URLSearchParams() };
    const [hash, query] = raw.split("?");
    return { path: hash, query: new URLSearchParams(query || "") };
  }

  function routeKey(path, query) {
    return `${path}?${query.toString()}`;
  }

  function defaultRoute(user) {
    return user?.role === "teacher" ? "#/teacher" : user?.role === "admin" ? "#/admin" : "#/dashboard";
  }

  function isCurrent(token) {
    return !!state && state.token === token;
  }

  function announce(message) {
    if (!announcer) {
      announcer = el("div", { class: "sr-only", "aria-live": "polite", "aria-atomic": "true" });
      document.body.append(announcer);
    }
    announcer.textContent = "";
    requestAnimationFrame(() => { announcer.textContent = message; });
  }

  /* A view facade that silently drops writes coming from a superseded navigation.
     The browser never sees a stale page paint over the current one. */
  function guardView(real, token) {
    const MUTATING = new Set([
      "replaceChildren", "append", "prepend", "appendChild", "insertBefore",
      "removeChild", "replaceChild", "remove", "setAttribute", "removeAttribute"
    ]);
    return new Proxy(real, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target);
        if (typeof value !== "function") return value;
        if (MUTATING.has(prop)) {
          return (...args) => {
            if (!isCurrent(token)) return undefined;
            const result = value.apply(target, args);
            CA.motion?.enhance?.(target);
            return result;
          };
        }
        return value.bind(target);
      },
      set(target, prop, value) {
        if ((prop === "innerHTML" || prop === "textContent") && !isCurrent(token)) return true;
        const result = Reflect.set(target, prop, value, target);
        if (prop === "innerHTML" && isCurrent(token)) CA.motion?.enhance?.(target);
        return result;
      }
    });
  }

  function runCleanups() {
    if (!state) return;
    const page = state.page;
    for (const fn of state.cleanup.splice(0)) {
      try { fn(); } catch (error) { console.warn("Route cleanup failed", error); }
    }
    try { page?.onLeave?.(); } catch (error) { console.warn("page.onLeave failed", error); }
    state.controller?.abort("navigation");
    CA.motion?.cleanupPage?.();
  }

  function forbidden(view, route) {
    view.replaceChildren(el("div", { class: "state-page" },
      el("div", { class: "state-icon danger" }, icon("lock", 34)),
      el("span", { class: "kicker", text: "403" }),
      el("h1", { text: t("لا تملك صلاحية الوصول", "Access denied") }),
      el("p", { text: t("هذه الصفحة مخصصة لدور آخر. الصلاحيات تُفرض في قاعدة البيانات وليس بإخفاء الأزرار فقط.", "This page is for a different role. Permissions are enforced by the database, not just hidden buttons.") }),
      el("div", { class: "row" },
        el("a", { class: "btn btn-primary", href: defaultRoute(CA.session.current()) }, icon("arrowLeft", 16), t("العودة لصفحتي", "Back to my page")),
        el("button", { class: "btn btn-ghost", type: "button", onclick: () => history.back() }, t("رجوع", "Go back")))));
    announce(t("لا تملك صلاحية الوصول إلى هذه الصفحة", "You do not have access to this page"));
  }

  function notFound(view) {
    view.replaceChildren(el("div", { class: "state-page" },
      el("div", { class: "state-icon" }, icon("search", 34)),
      el("span", { class: "kicker", text: "404" }),
      el("h1", { text: t("الصفحة غير موجودة", "Page not found") }),
      el("p", { text: t("الرابط غير صحيح أو تم نقل الصفحة.", "The link is wrong or the page has moved.") }),
      el("a", { class: "btn btn-primary", href: defaultRoute(CA.session.current()) }, icon("arrowLeft", 16), t("إلى لوحة التحكم", "Go to dashboard"))));
    announce(t("الصفحة غير موجودة", "Page not found"));
  }

  function errorPage(view, error, retry) {
    const node = CA.ui.errorState(error, retry);
    view.replaceChildren(node);
    announce(CA.ui.errorText(error?.message || String(error || "")));
    return node;
  }

  function scrollTop() {
    try { window.scrollTo({ top: 0, behavior: "instant" }); } catch { window.scrollTo(0, 0); }
    const view = document.getElementById("view");
    if (view) view.scrollTop = 0;
  }

  async function renderCurrent(force = false) {
    if (CA.routerDiag) CA.routerDiag.render++;
    const real = document.getElementById("view");
    if (!real || !CA.session.current()) return;

    const { path, query } = parse();
    const user = CA.session.current();
    if (!path) {
      history.replaceState(null, "", defaultRoute(user));
      return renderCurrent(true);
    }

    const key = routeKey(path, query);
    if (!force) {
      if (state && state.rendered && lastKey === key) return;
      if (inFlight && inFlight.key === key) return inFlight.promise;
    }

    const token = ++seq;
    const samePage = !!state && lastKey && lastKey.split("?")[0] === path;
    // Tear down the previous route before touching the DOM.
    if (state) {
      state.token = -1; // invalidate old guarded views
      runCleanups();
    }
    state = { token, key, controller: new AbortController(), cleanup: [], rendered: false, page: null };
    lastKey = key;

    CA.shell.setActive(path);

    let match = null;
    for (const route of routes) {
      const m = path.match(route.pattern);
      if (m) { match = { route, params: m.slice(1) }; break; }
    }

    if (!match) { notFound(real); state.rendered = true; return; }
    if (!CA.session.canAccess(match.route.roles)) { forbidden(real, path); state.rendered = true; return; }

    const page = CA.pages[match.route.page];
    if (!page) { notFound(real); state.rendered = true; return; }
    state.page = page;
    document.title = `${CA.pick(match.route.title)} | Code Academy`;

    const guarded = guardView(real, token);
    if (!samePage) real.replaceChildren(CA.ui.pageSkeleton(CA.pick(match.route.title)));
    else real.setAttribute("aria-busy", "true");

    const slowTimer = setTimeout(() => {
      if (!isCurrent(token)) return;
      real.querySelectorAll(".skeleton-note.slow-note, .slow-note").forEach((node) => { node.hidden = false; });
    }, SLOW_HINT);

    let finished = false;
    let watchdogFired = false;
    const finish = () => {
      finished = true;
      clearTimeout(slowTimer);
      clearTimeout(watchdog);
      real.removeAttribute("aria-busy");
    };

    const watchdog = setTimeout(() => {
      if (!isCurrent(token) || finished) return;
      watchdogFired = true;
      finished = true;
      clearTimeout(slowTimer);
      real.removeAttribute("aria-busy");
      try { state.controller.abort("timeout"); } catch { /* noop */ }
      const TimeoutError = CA.async?.TimeoutError || Error;
      errorPage(real, new TimeoutError(t("انتهت مهلة تحميل الصفحة", "The page took too long to load")),
        () => renderCurrent(true));
      state.rendered = true;
      announce(t("انتهت مهلة تحميل الصفحة", "The page took too long to load"));
    }, NAV_TIMEOUT);

    let currentPromise = null;
    const promise = (async () => {
      try {
        await page.render(guarded, {
          params: match.params,
          query,
          user,
          route: path,
          signal: state.controller.signal,
          onLeave: (fn) => {
            if (!isCurrent(token)) return;
            if (typeof fn === "function") state.cleanup.push(fn);
          }
        });
        if (!isCurrent(token) || finished) return;
        finish();
        if (!real.childElementCount) real.replaceChildren(CA.ui.empty({}));
        state.rendered = true;
        CA.motion?.enhance?.(real);
        CA.motion?.pageEnter?.(real);
        scrollTop();
        announce(CA.pick(match.route.title));
      } catch (error) {
        if (!isCurrent(token) || finished) return;
        finish();
        if (error?.message === "NOT_AUTHENTICATED") {
          // A real Supabase session exists: the data layer could not resolve the
          // user (mode mismatch). Surfacing an error here instead of redirecting
          // to auth.html prevents an index <-> auth.html bounce loop.
          if (CA.session.current()) {
            console.error("Route render failed: user not found in the data layer", path, error);
            errorPage(real, error, () => renderCurrent(true));
            state.rendered = true;
            return;
          }
          CA.session.resetReady?.();
          const next = encodeURIComponent(location.hash || "");
          location.replace(`auth.html?next=${next}`);
          return;
        }
        if (CA.async?.isAbort?.(error) && !watchdogFired) return;
        console.error("Route render failed:", path, error);
        errorPage(real, error, () => renderCurrent(true));
        state.rendered = true;
      } finally {
        clearTimeout(slowTimer);
        clearTimeout(watchdog);
        if (inFlight && inFlight.promise === currentPromise) inFlight = null;
      }
    })();

    currentPromise = promise;
    inFlight = { key, promise };
    return promise;
  }

  function refreshIfActive(path) {
    if (!state || state.key.split("?")[0] !== path) return;
    renderCurrent(true);
  }

  async function start() {
    if (CA.routerDiag) CA.routerDiag.init++;
    CA.theme.apply();
    CA.i18n.apply();
    // The API adapter selection must follow the real mode once the Supabase SDK
    // is available; it may have been deferred in other script graphs.
    if (typeof CA.applyApiAdapter === "function") CA.applyApiAdapter();
    let user = null;
    try {
      user = await CA.session.ready();
    } catch (error) {
      console.warn("Session bootstrap failed:", error);
      try { CA.session.resetReady?.(); } catch { /* noop */ }
    }
    if (!user) {
      const next = encodeURIComponent(location.hash || "");
      location.replace(`auth.html${next ? `?next=${next}` : ""}`);
      return;
    }
    CA.shell.mount(location.hash || defaultRoute(user), user);
    CA.shell.bindShortcuts();
    CA.motion?.init?.();
    await renderCurrent(true);

    if (!bound) {
      bound = true;
      window.addEventListener("hashchange", () => { if (CA.routerDiag) CA.routerDiag.hashchange++; CA.shell.closeMenus(); renderCurrent(); });
      document.addEventListener("click", (event) => {
        const link = event.target.closest?.('a[href^="#/"]');
        if (!link) return;
        if (link.getAttribute("href") === location.hash) {
          event.preventDefault();
          renderCurrent(true);
        }
      });
      // Re-run the current page once the network comes back.
      window.addEventListener("online", () => {
        if (state && !state.rendered) renderCurrent(true);
        CA.ui.toast(CA.t("عاد الاتصال بالإنترنت", "Back online"), "info", 2200);
      });
      window.addEventListener("offline", () => {
        CA.ui.toast(CA.t("انقطع الاتصال بالإنترنت", "You are offline"), "error", 4000);
      });
      CA.session.onChange((next) => {
        if (!next) location.replace("auth.html");
        else renderCurrent(true);
      });
    }
  }

  return { start, renderCurrent, refreshIfActive, defaultRoute, routes, get current() { return state; } };
})();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => CA.router.start(), { once: true });
} else {
  CA.router.start();
}
if ((location.search.includes("diag=1") || window.CA_DEBUG) && CA.routerDiag) {
  console.info("Router diag", CA.routerDiag);
}
