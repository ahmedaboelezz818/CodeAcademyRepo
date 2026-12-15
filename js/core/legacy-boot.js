/* Legacy page bootstrap helpers.
   The standalone pages (courses, more, assess, community, manage, admin, playground,
   home, auth) are not part of the SPA, so they get the same reliability guarantees here:
   a bounded session lookup, visible loading/error/empty states that always resolve,
   motion initialisation and one place that cleans up timers/subscriptions on unload. */
window.CA = window.CA || {};

window.CALegacy = (() => {
  const tx = (ar, en) => (document.documentElement.lang === "en" ? en : ar);
  const cleanups = [];
  let onlineBound = false;

  function node(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") el.className = value;
      else if (key === "text") el.textContent = value;
      else if (key === "html") el.innerHTML = value;
      else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value === true) el.setAttribute(key, "");
      else el.setAttribute(key, value);
    }
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === "") continue;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
  }

  function loading(view, label) {
    if (!view) return;
    view.replaceChildren(node("div", { class: "ca-state ca-state-loading", role: "status", "aria-live": "polite", "aria-busy": "true" },
      node("span", { class: "ca-spinner", "aria-hidden": "true" }),
      node("p", { text: label || tx("جارٍ التحميل…", "Loading…") })));
  }

  function error(view, cause, retry, label) {
    if (!view) return;
    const message = window.CAStatus?.errorMessage?.(cause) || String(cause || tx("خطأ غير معروف", "Unknown error"));
    view.replaceChildren(node("div", { class: "ca-state ca-state-error", role: "alert" },
      node("span", { class: "ca-state-icon", "aria-hidden": "true" }, "!"),
      node("h3", { text: label || tx("تعذر تحميل الصفحة", "Could not load this page") }),
      node("p", { text: message }),
      retry ? node("button", { class: "ca-btn ca-btn-primary", type: "button", onclick: retry }, tx("إعادة المحاولة", "Try again")) : null));
  }

  function empty(view, message) {
    if (!view) return;
    view.replaceChildren(node("div", { class: "ca-state ca-state-empty" },
      node("span", { class: "ca-state-icon", "aria-hidden": "true" }, "◇"),
      node("h3", { text: message || tx("لا توجد بيانات بعد", "Nothing here yet") })));
  }

  /** Resolve the Supabase session once, with a hard timeout, never hanging the page.
   *  Retries briefly because supabase-js can return null while restoring a persisted session
   *  from storage on a fresh page load (which would otherwise bounce a signed-in user to auth). */
  async function session(db, timeoutMs = 8000) {
    if (!db) return null;
    const perTry = Math.min(3000, Math.max(1500, timeoutMs || 3000));
    const deadline = Date.now() + Math.min(Math.max(timeoutMs, 0), 3000);
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const read = async () => {
      const request = db.auth.getSession();
      const wrapped = window.CAAsync?.timeout ? window.CAAsync.timeout(request, perTry, "session") : request;
      const result = await wrapped;
      return result?.data?.session || null;
    };
    try {
      const first = await read();
      if (first) return first;
      // Session may still be hydrating from storage; poll briefly before treating as signed-out.
      while (Date.now() < deadline) {
        await sleep(250);
        const next = await read();
        if (next) return next;
      }
      return null;
    } catch (_) {
      try { return (await db.auth.getSession())?.data?.session || null; } catch { return null; }
    }
  }

  function onLeave(fn) {
    if (typeof fn === "function") cleanups.push(fn);
  }

  function cleanup() {
    for (const fn of cleanups.splice(0)) {
      try { fn(); } catch (error) { console.warn(error); }
    }
  }

  function boot() {
    try { window.CAMotion?.init?.(); } catch (error) { console.warn(error); }
    watchView();
    if (onlineBound) return;
    onlineBound = true;
    window.addEventListener("pagehide", cleanup);
    window.addEventListener("beforeunload", cleanup);
    window.addEventListener("offline", () => {
      window.CA?.ui?.toast?.(tx("انقطع الاتصال بالإنترنت", "You are offline"), "error", 4000);
    });
    // Surface unexpected failures instead of freezing a loading state.
    window.addEventListener("unhandledrejection", (event) => {
      console.error("Unhandled promise rejection on a legacy page:", event.reason);
    });
  }

  /** Legacy pages swap #view content imperatively; enhance freshly inserted nodes once. */
  function watchView() {
    const view = document.querySelector("#view");
    if (!view || !window.CAMotion || !("MutationObserver" in window)) return;
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (view.isConnected) window.CAMotion.enhance(view);
      });
    });
    observer.observe(view, { childList: true, subtree: true });
    onLeave(() => observer.disconnect());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();

  return { node, loading, error, empty, session, onLeave, cleanup, boot };
})();
