/* Authentication page — real Supabase email + password flows only.
 * There is no guest/demo sign-in: the account must exist in Supabase Auth. */
(() => {
  const $ = (sel) => document.querySelector(sel);
  const params = new URLSearchParams(location.search);
  let mode = params.get("mode") || "login";
  if (!["login", "register", "forgot", "reset", "profile"].includes(mode)) mode = "login";

  const copy = {
    ar: {
      title: { login: "تسجيل الدخول", register: "إنشاء حساب", forgot: "استعادة كلمة المرور", reset: "كلمة مرور جديدة", profile: "إعداد الملف الشخصي" },
      sub: { login: "أكمل من حيث توقفت.", register: "ابدأ رحلتك في البرمجة اليوم.", forgot: "أدخل بريدك لتصلك رسالة إعادة التعيين.", reset: "اختر كلمة مرور جديدة قوية.", profile: "أخبرنا باسمك." },
      label: { name: "الاسم", email: "البريد الإلكتروني", password: "كلمة المرور" },
      submit: { login: "دخول", register: "إنشاء الحساب", forgot: "أرسل الرابط", reset: "تحديث كلمة المرور", profile: "حفظ" },
      links: { login: ["register", "forgot"], register: ["login"], forgot: ["login"], reset: ["login"], profile: ["login"] },
      linkText: { login: "تسجيل الدخول", register: "إنشاء حساب", forgot: "نسيت كلمة المرور؟" },
      brandTitle: "تعلّم البرمجة بطريقة <em>تفاعلية</em>.",
      brandSub: "دروس قصيرة، اختبارات فورية، تحديات برمجية، ومشاريع حقيقية — كل ذلك في واجهة عربية وإنجليزية سريعة.",
      points: ["مسارات منظمة من الصفر للاحتراف", "مصحّح تلقائي للتحديات والاختبارات", "تتبّع XP والمستويات والشارات"],
      foot: "نسخة تعليمية مفتوحة المصدر بواجهة HTML وCSS وJavaScript فقط.",
      disclaimer: "تسجيل الدخول محمي عبر Supabase Authentication.",
      continueAs: (name) => `متابعة باسم ${name}`,
      liveNote: "خدمة المصادقة غير متاحة: تعذر تحميل Supabase أو قراءة بيانات الاتصال.",
      notConfigured: "تسجيل الدخول غير متاح لتعذر تهيئة خدمة المصادقة.",
      msg: {
        name: "اكتب اسمك (حرفان على الأقل).",
        email: "بريد إلكتروني غير صالح.",
        password: "كلمة المرور 8 أحرف على الأقل.",
        wrong: "البريد أو كلمة المرور غير صحيحة.",
        confirm: "أكّد بريدك الإلكتروني أولاً.",
        taken: "هذا البريد مسجل بالفعل.",
        rate: "محاولات كثيرة، انتظر قليلاً.",
        network: "تعذر الاتصال، تحقق من الإنترنت.",
        failed: "تعذر تنفيذ الطلب: ",
        forgot: "إن كان البريد مسجلاً فستصلك رسالة.",
        checkEmail: "راجع بريدك لتأكيد الحساب.",
        expired: "الرابط منتهي أو غير صالح، اطلب رابطاً جديداً.",
        suspended: "هذا الحساب موقوف."
      }
    },
    en: {
      title: { login: "Sign in", register: "Create account", forgot: "Forgot password", reset: "New password", profile: "Set up your profile" },
      sub: { login: "Pick up where you left off.", register: "Start your coding journey today.", forgot: "Enter your email to receive a reset link.", reset: "Choose a strong new password.", profile: "Tell us your name." },
      label: { name: "Name", email: "Email", password: "Password" },
      submit: { login: "Sign in", register: "Create account", forgot: "Send link", reset: "Update password", profile: "Save" },
      links: { login: ["register", "forgot"], register: ["login"], forgot: ["login"], reset: ["login"], profile: ["login"] },
      linkText: { login: "Sign in", register: "Create account", forgot: "Forgot password?" },
      brandTitle: "Learn to code <em>interactively</em>.",
      brandSub: "Short lessons, instant quizzes, coding challenges and real projects — in a fast bilingual interface.",
      points: ["Structured paths from zero to pro", "Automatic grading for quizzes and challenges", "XP, levels, streaks and badges"],
      foot: "Open educational build using only HTML, CSS and vanilla JavaScript.",
      disclaimer: "Sign-in is protected by Supabase Authentication.",
      continueAs: (name) => `Continue as ${name}`,
      liveNote: "Authentication is unavailable: Supabase could not load or the connection details are missing.",
      notConfigured: "Sign-in is unavailable because the authentication service could not be initialised.",
      msg: {
        name: "Enter your name (at least 2 characters).",
        email: "Invalid email address.",
        password: "Password must be at least 8 characters.",
        wrong: "Wrong email or password.",
        confirm: "Confirm your email first.",
        taken: "This email is already registered.",
        rate: "Too many attempts, wait a moment.",
        network: "Connection failed, check your internet.",
        failed: "Request failed: ",
        forgot: "If the email is registered, a message is on its way.",
        checkEmail: "Check your email to confirm your account.",
        expired: "This link is invalid or expired. Request a new one.",
        suspended: "This account is suspended."
      }
    }
  };

  const lang = () => (CA.i18n?.get?.() === "en" ? "en" : "ar");
  const L = () => copy[lang()];
  const dir = () => (lang() === "ar" ? "rtl" : "ltr");
  const nextTarget = () => {
    const raw = params.get("next") || "";
    let value = raw;
    try { value = decodeURIComponent(raw); } catch { /* keep raw */ }
    if (value.startsWith("#/")) return `index.html${value}`;
    if (/^index\.html(#\/.*)?$/.test(value)) return value;
    // Allow safe same-origin standalone pages (e.g. playground.html?...) only.
    if (/^[a-z0-9_-]+\.html(?:[?#][a-zA-Z0-9_=&%.\-?#/+]*)?$/i.test(value)) return value;
    return "index.html";
  };

  function say(text, bad) {
    const node = $("#msg");
    node.textContent = text || "";
    node.className = `small ${text ? (bad ? "text-danger" : "text-success") : ""}`.trim();
  }

  function explain(error) {
    const m = error?.message || String(error || "");
    const M = L().msg;
    if (/invalid login/i.test(m)) return M.wrong;
    if (/not confirmed/i.test(m)) return M.confirm;
    if (/already registered/i.test(m)) return M.taken;
    if (/rate limit|security purposes/i.test(m)) return M.rate;
    if (/fetch|network/i.test(m)) return M.network;
    return M.failed + m;
  }

  /** Every auth/network call is bounded so the submit button can never stay disabled. */
  function request(promise, label) {
    const work = Promise.resolve(promise);
    return window.CAAsync?.timeout ? window.CAAsync.timeout(work, 15000, label) : work;
  }

  function paint() {
    const M = L();
    const canAuth = typeof CA.authReady === "function" && CA.authReady();
    document.documentElement.lang = lang();
    document.documentElement.dir = dir();

    document.querySelectorAll("[data-i18n-title]").forEach((n) => { n.innerHTML = M.brandTitle; });
    document.querySelectorAll("[data-i18n-sub]").forEach((n) => { n.textContent = M.brandSub; });
    const points = ["one", "two", "three"];
    document.querySelectorAll("[data-i18n-point]").forEach((n, i) => { n.textContent = M.points[points.indexOf(n.dataset.i18nPoint)] || ""; });
    document.querySelectorAll("[data-i18n-foot]").forEach((n) => { n.textContent = M.foot; });
    document.querySelectorAll("[data-i18n-disclaimer]").forEach((n) => { n.textContent = M.disclaimer; });
    document.querySelectorAll("[data-i18n-live-note]").forEach((n) => { n.textContent = M.liveNote; });
    document.querySelectorAll("[data-i18n-label]").forEach((n) => { n.textContent = M.label[n.dataset.i18nLabel] || ""; });

    $("#title").textContent = M.title[mode];
    $("#subtitle").textContent = M.sub[mode];
    $("#submit").textContent = M.submit[mode];
    $("#lang").textContent = lang() === "ar" ? "EN" : "AR";

    const fields = { login: ["email", "password"], register: ["name", "email", "password"], forgot: ["email"], reset: ["password"], profile: ["name"] }[mode];
    document.querySelectorAll("[data-f]").forEach((node) => { node.hidden = !fields.includes(node.dataset.f); });
    const pwd = $("[name=password]");
    if (pwd) pwd.autocomplete = mode === "login" ? "current-password" : "new-password";

    $("#live-note").hidden = canAuth;
    $("#submit").disabled = !canAuth;
    $("#links").innerHTML = (M.links[mode] || []).map((key) => `<a href="?mode=${key}">${M.linkText[key]}</a>`).join("");

    const current = CA.session?.current?.();
    const cont = $("#continue");
    cont.hidden = !current;
    if (current) cont.textContent = M.continueAs(current.name || current.email || "");

    say("");
  }

  async function submit(event) {
    event.preventDefault();
    if (!CA.authReady()) return say(L().notConfigured, true);
    const db = CA.supabaseClient();
    if (!db) return say(L().notConfigured, true);

    const fields = { login: ["email", "password"], register: ["name", "email", "password"], forgot: ["email"], reset: ["password"], profile: ["name"] }[mode];
    const data = Object.fromEntries(new FormData($("#form")));
    const M = L().msg;
    if (fields.includes("name") && String(data.name || "").trim().length < 2) return say(M.name, true);
    if (fields.includes("email") && !/^\S+@\S+\.\S+$/.test(String(data.email || ""))) return say(M.email, true);
    if (fields.includes("password") && String(data.password || "").length < (mode === "login" ? 1 : 8)) return say(M.password, true);

    $("#submit").disabled = true;
    const here = location.href.split(/[?#]/)[0];
    try {
      let res;
      if (mode === "login") res = await request(db.auth.signInWithPassword({ email: data.email, password: data.password }), "signin");
      if (mode === "register") res = await request(db.auth.signUp({ email: data.email, password: data.password, options: { data: { full_name: String(data.name).trim() }, emailRedirectTo: here + "?mode=profile" } }), "signup");
      if (mode === "forgot") res = await request(db.auth.resetPasswordForEmail(data.email, { redirectTo: here + "?mode=reset" }), "reset-request");
      if (mode === "reset") res = await request(db.auth.updateUser({ password: data.password }), "password-update");
      if (mode === "profile") {
        const { data: sessionData } = await request(db.auth.getSession(), "session");
        const user = sessionData?.session?.user;
        if (!user) throw new Error("not signed in");
        res = await request(db.from("profiles").upsert({ id: user.id, full_name: String(data.name).trim() }, { onConflict: "id" }).select().single(), "profile");
      }
      if (res?.error) throw res.error;
      if (mode === "forgot") say(M.forgot);
      else if (mode === "register" && !res.data.session) say(M.checkEmail);
      else location.replace(mode === "register" ? "?mode=profile" : nextTarget());
    } catch (error) {
      say(explain(error), true);
    } finally {
      $("#submit").disabled = false;
    }
  }

  $("#lang").addEventListener("click", () => {
    CA.i18n.set(lang() === "ar" ? "en" : "ar");
    paint();
  });
  $("#theme").addEventListener("click", () => {
    CA.theme.toggle();
    paint();
  });
  $("#form").addEventListener("submit", submit);

  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  CA.theme.apply();
  CA.i18n.apply();
  paint();

  // If an existing Supabase session is present, go straight in.
  if (CA.authReady()) {
    const db = CA.supabaseClient();
    request(db?.auth.getSession(), "session").then(({ data }) => {
      if (data?.session && (mode === "login" || mode === "register")) location.replace(nextTarget());
      if (!data?.session && mode === "profile") location.replace("?mode=login");
      if (!data?.session && mode === "reset") {
        say(L().msg.expired, true);
        $("#submit").disabled = true;
      }
      if (data?.session) CA.session?.ready?.().then(() => paint()).catch(() => {});
    }).catch((error) => {
      console.warn("Session check failed:", error);
      say(explain(error), true);
    });
  }
})();
