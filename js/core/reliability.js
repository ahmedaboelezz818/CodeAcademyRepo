/* Shared reliability helpers: hard timeouts, cancellation, single-flight guards and
   unified loading/empty/error states. Used by the SPA (via CA) and by the legacy
   standalone pages (via window.CAAsync / window.CAStatus) so no page can wait forever.

   No dependencies. Loaded before every page script. */
window.CA = window.CA || {};

window.CAAsync = (() => {
  class TimeoutError extends Error {
    constructor(label, ms) {
      super(`TIMEOUT: ${label || "request"} exceeded ${ms}ms`);
      this.name = "TimeoutError";
      this.code = "TIMEOUT";
      this.label = label || "request";
      this.ms = ms;
    }
  }

  class OfflineError extends Error {
    constructor(label) {
      super(`OFFLINE: ${label || "request"}`);
      this.name = "OfflineError";
      this.code = "OFFLINE";
      this.label = label || "request";
    }
  }

  const isOnline = () => navigator.onLine !== false;

  function abortError(reason) {
    try {
      return new DOMException(reason || "Aborted", "AbortError");
    } catch {
      const error = new Error(reason || "Aborted");
      error.name = "AbortError";
      return error;
    }
  }

  const isAbort = (error) =>
    !!error && (error.name === "AbortError" || error.code === "ABORTED" || error.code === "20" || error.code === "PGRST301");
  const isTimeout = (error) => !!error && (error.code === "TIMEOUT" || error.name === "TimeoutError");
  const isOffline = (error) => !!error && (error.code === "OFFLINE" || error.name === "OfflineError");

  /** Reject a promise when it does not settle in time. The work itself is not cancelled
      (pass an AbortSignal for that), but the UI is never left waiting forever. */
  function timeout(promise, ms, label) {
    const limit = Math.max(1, Number(ms) || 15000);
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new TimeoutError(label, limit));
      }, limit);
      Promise.resolve(promise).then(
        (value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(value);
        },
        (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(error);
        }
      );
    });
  }

  /** Race a promise against an AbortSignal. */
  function abortable(promise, signal) {
    if (!signal) return Promise.resolve(promise);
    if (signal.aborted) return Promise.reject(abortError());
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        cleanup();
        reject(abortError());
      };
      const cleanup = () => signal.removeEventListener("abort", onAbort);
      signal.addEventListener("abort", onAbort, { once: true });
      Promise.resolve(promise).then(
        (value) => { cleanup(); resolve(value); },
        (error) => { cleanup(); reject(error); }
      );
    });
  }

  /** Ensure `task` never runs twice at the same time. Concurrent callers share the
      in-flight promise; a rejection clears the slot so a retry is possible. */
  function singleFlight(task) {
    let current = null;
    const wrapped = (...args) => {
      if (current) return current;
      current = Promise.resolve()
        .then(() => task(...args))
        .finally(() => { current = null; });
      return current;
    };
    wrapped.busy = () => !!current;
    wrapped.reset = () => { current = null; };
    return wrapped;
  }

  /** Keyed single-flight registry, e.g. `keyed.run("courses", () => api.listCourses())`. */
  function keyed() {
    const running = new Map();
    return function run(key, task) {
      if (running.has(key)) return running.get(key);
      const promise = Promise.resolve()
        .then(task)
        .finally(() => running.delete(key));
      running.set(key, promise);
      return promise;
    };
  }

  /** Monotonic ticket used by legacy render loops to drop stale responses. */
  function ticket() {
    let value = 0;
    return {
      next() { value += 1; return value; },
      is(current) { return current === value; },
      current() { return value; }
    };
  }

  /** Wrap a Supabase query builder (thenable) with timeout + optional abort signal. */
  function request(builder, options = {}) {
    const { label = "supabase", timeoutMs = 15000, signal } = options;
    if (!isOnline()) {
      try { builder?.abortSignal?.(new AbortController().signal); } catch { /* noop */ }
      return Promise.reject(new OfflineError(label));
    }
    try {
      if (signal && builder?.abortSignal) builder.abortSignal(signal);
    } catch { /* older SDKs */ }
    return timeout(abortable(Promise.resolve(builder), signal), timeoutMs, label);
  }

  function message(error) {
    if (!error) return "";
    if (isTimeout(error)) return "TIMEOUT";
    if (isOffline(error)) return "OFFLINE";
    if (isAbort(error)) return "ABORTED";
    return error.code || error.message || String(error);
  }

  return {
    TimeoutError, OfflineError, abortError,
    timeout, abortable, singleFlight, keyed, ticket, request,
    isAbort, isTimeout, isOffline, isOnline, message
  };
})();

window.CAStatus = (() => {
  const isArabic = () => document.documentElement.lang !== "en";
  const tx = (ar, en) => (isArabic() ? ar : en);

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "html") node.innerHTML = value; // static strings only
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

  function spinner() {
    return el("span", { class: "ca-spinner", "aria-hidden": "true" });
  }

  function loading(view, label) {
    const node = el("div", { class: "ca-state ca-state-loading", role: "status", "aria-live": "polite" },
      spinner(), el("p", { text: label || tx("جارٍ التحميل…", "Loading…") }));
    if (view) view.replaceChildren(node);
    return node;
  }

  function skeletonBlock(lines = 3) {
    const wrap = el("div", { class: "ca-skeleton-block", "aria-hidden": "true" });
    for (let index = 0; index < lines; index += 1) {
      wrap.append(el("span", { class: `ca-skeleton-line ca-w-${(index % 3) + 1}` }));
    }
    return wrap;
  }

  function skeleton(view, options = {}) {
    const { cards = 3, lines = 3 } = options;
    const node = el("div", { class: "ca-skeleton-page", "aria-hidden": "true", role: "presentation" },
      el("div", { class: "ca-skeleton-head" }, el("span", { class: "ca-skeleton-line ca-w-1" }), el("span", { class: "ca-skeleton-line ca-w-3" })),
      el("div", { class: "ca-skeleton-grid" }, Array.from({ length: cards }, () => el("div", { class: "ca-skeleton-card" }, el("span", { class: "ca-skeleton-thumb" }), skeletonBlock(lines))))
    );
    if (view) view.replaceChildren(node);
    return node;
  }

  function errorMessage(error) {
    const code = window.CAAsync?.message(error) || String(error || "");
    if (code === "OFFLINE" || (window.CAAsync && !navigator.onLine)) return tx("لا يوجد اتصال بالإنترنت. تحقق من الشبكة ثم أعد المحاولة.", "You are offline. Check your connection and try again.");
    if (code === "TIMEOUT") return tx("استغرق الطلب وقتًا أطول من المتوقع. قد يكون الاتصال بطيئًا.", "The request took longer than expected. Your connection may be slow.");
    if (code === "NOT_AUTHENTICATED" || code === "PGRST301" || code === "401") return tx("انتهت جلستك. سجّل الدخول من جديد.", "Your session ended. Sign in again.");
    if (code === "ABORTED") return tx("تم إلغاء الطلب.", "The request was cancelled.");
    if (/failed to fetch|networkerror|load failed/i.test(code)) return tx("تعذر الاتصال بالخادم. تحقق من الشبكة.", "Could not reach the server. Check your connection.");
    if (/placeholder|not configured/i.test(code)) return tx("لم يتم ضبط اتصال Supabase بعد. راجع js/config.js.", "Supabase is not configured yet. Check js/config.js.");
    return code && !/^[A-Z_]+$/.test(code)
      ? tx("تعذر تحميل البيانات: ", "Could not load data: ") + code
      : tx(`تعذر تحميل البيانات (${code || "خطأ غير معروف"}).`, `Could not load data (${code || "unknown error"}).`);
  }

  function error(view, cause, options = {}) {
    const { retry, title, retryLabel } = options;
    const node = el("div", { class: "ca-state ca-state-error", role: "alert" },
      el("span", { class: "ca-state-icon", "aria-hidden": "true" }, "!"),
      el("h3", { text: title || tx("تعذر تحميل الصفحة", "Could not load this page") }),
      el("p", { text: errorMessage(cause) }),
      retry ? el("button", { class: "ca-btn ca-btn-primary", type: "button", onclick: retry }, el("span", { "aria-hidden": "true", text: "↻" }), retryLabel || tx("إعادة المحاولة", "Try again")) : null);
    if (view) view.replaceChildren(node);
    return node;
  }

  function empty(view, options = {}) {
    const node = el("div", { class: "ca-state ca-state-empty" },
      el("span", { class: "ca-state-icon", "aria-hidden": "true" }, options.icon || "◇"),
      el("h3", { text: options.title || tx("لا توجد بيانات بعد", "Nothing here yet") }),
      options.text ? el("p", { text: options.text }) : null);
    if (view) view.replaceChildren(node);
    return node;
  }

  return { el, loading, skeleton, error, empty, errorMessage, spinner };
})();

/* Expose the helpers on CA as well, so SPA code never needs a second import. */
CA.async = window.CAAsync;
