/* Language, direction and theme preferences shared by every page. */
window.CA = window.CA || {};

CA.i18n = (() => {
  const KEY = "ca-language";
  let lang = localStorage.getItem(KEY) === "en" ? "en" : "ar";

  function set(value) {
    lang = value === "en" ? "en" : "ar";
    localStorage.setItem(KEY, lang);
    apply();
  }
  function apply() {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    document.body?.classList.toggle("lang-en", lang === "en");
  }
  return {
    get: () => lang,
    set,
    toggle: () => set(lang === "ar" ? "en" : "ar"),
    dir: () => (lang === "ar" ? "rtl" : "ltr"),
    isAr: () => lang === "ar",
    apply
  };
})();

CA.t = (ar, en) => (CA.i18n.get() === "ar" ? ar : en);
CA.pick = (value) => CA.util.pick(value, CA.i18n.get());

CA.theme = (() => {
  const KEY = "ca-theme";
  const media = window.matchMedia?.("(prefers-color-scheme: light)");
  let theme = localStorage.getItem(KEY) || "dark";
  if (!["dark", "light"].includes(theme)) theme = "dark";

  function apply() {
    document.documentElement.dataset.theme = theme;
    document.body?.classList.toggle("light-theme", theme === "light");
  }
  function set(value) {
    theme = value === "light" ? "light" : "dark";
    localStorage.setItem(KEY, theme);
    apply();
  }
  return {
    get: () => theme,
    set,
    toggle: () => set(theme === "light" ? "dark" : "light"),
    apply,
    systemLight: () => !!media?.matches
  };
})();

CA.config = Object.assign({ navigationTimeoutMs: 15000, queryTimeoutMs: 15000 }, window.CODE_ACADEMY_CONFIG || {});

/** True only when the SDK is present, credentials are filled in, and the key is not a service_role key.
    The shipped project credentials are used for Authentication only; the data layer stays local. */
CA.isLive = () => {
  const { supabaseUrl = "", supabaseAnonKey = "" } = CA.config;
  if (!window.supabase || !supabaseUrl || !supabaseAnonKey) return false;
  if (/service_role/i.test(supabaseAnonKey)) return false;
  if (supabaseUrl.includes("bwldxkxoqolycwzczili.supabase.co")) return false;
  if (supabaseAnonKey.includes("sb_publishable_zPpEpndBl5OwXh7icCS8YA_pZNJ7fiP")) return false;
  // Supabase anon keys are JWTs. If it decodes, reject a privileged role outright.
  try {
    const payload = supabaseAnonKey.split(".")[1];
    if (payload) {
      const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
      if (json && json.role === "service_role") return false;
    }
  } catch { /* publishable keys are not JWTs — that is fine */ }
  return true;
};

/** True when a real Supabase authentication client can be created.
    Unlike CA.isLive() this does not gate on the data adapter: the shipped project
    credentials are used for Authentication only, while the data API stays local. */
CA.authReady = () => {
  const { supabaseUrl = "", supabaseAnonKey = "" } = CA.config;
  if (!window.supabase || !supabaseUrl || !supabaseAnonKey) return false;
  if (/service_role/i.test(supabaseAnonKey)) return false;
  // Supabase anon keys are JWTs. If it decodes, reject a privileged role outright.
  try {
    const payload = supabaseAnonKey.split(".")[1];
    if (payload) {
      const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
      if (json && json.role === "service_role") return false;
    }
  } catch { /* publishable keys are not JWTs — that is fine */ }
  return true;
};

CA.modeLabel = () => (CA.isLive()
  ? CA.t("متصل بـ Supabase", "Connected to Supabase")
  : CA.authReady()
    ? CA.t("مصادقة Supabase", "Supabase authentication")
    : CA.t("غير مهيأ", "Not configured"));
