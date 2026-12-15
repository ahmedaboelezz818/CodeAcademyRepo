/* Shared UI primitives: toasts, dialogs, states, avatars, progress. */
window.CA = window.CA || {};

CA.ui = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;
  let toastBox = null;

  function ensureToastBox() {
    if (!toastBox) {
      toastBox = el("div", { class: "toast-stack", role: "status", "aria-live": "polite" });
      document.body.append(toastBox);
    }
    return toastBox;
  }

  function toast(message, type = "success", timeout = 3600) {
    const box = ensureToastBox();
    const glyph = type === "error" ? "alert" : type === "info" ? "info" : "checkCircle";
    const node = el("div", { class: `toast toast-${type}`, role: type === "error" ? "alert" : "status" }, icon(glyph, 18), el("span", { text: message }),
      el("button", { class: "toast-x", "aria-label": t("إغلاق", "Dismiss"), onclick: () => node.remove() }, icon("close", 14)));
    box.append(node);
    while (box.children.length > 4) box.firstElementChild.remove();
    requestAnimationFrame(() => node.classList.add("show"));
    const hide = () => { node.classList.remove("show"); setTimeout(() => node.remove(), 250); };
    const timer = setTimeout(hide, timeout);
    node.addEventListener("mouseenter", () => clearTimeout(timer), { once: true });
    return node;
  }

  let openModals = 0;

  function modal({ title, body, actions = [], size = "normal", onClose }) {
    return new Promise((resolve) => {
      const previous = document.activeElement;
      const backdrop = el("div", { class: "modal-backdrop", role: "presentation" });
      openModals += 1;
      document.body.classList.add("modal-open");
      let closed = false;
      const close = (value) => {
        if (closed) return;
        closed = true;
        document.removeEventListener("keydown", onKey);
        backdrop.classList.remove("show");
        setTimeout(() => backdrop.remove(), 200);
        openModals = Math.max(0, openModals - 1);
        if (!openModals) document.body.classList.remove("modal-open");
        if (previous?.isConnected) previous.focus?.();
        onClose?.(value);
        resolve(value);
      };
      requestAnimationFrame(() => backdrop.classList.add("show"));
      const card = el("div", { class: `modal-card modal-${size}`, role: "dialog", "aria-modal": "true", "aria-label": String(title || "") });
      const head = el("div", { class: "modal-head" },
        el("h2", { text: title || "" }),
        el("button", { class: "btn btn-ghost btn-icon", type: "button", "aria-label": t("إغلاق", "Close"), onclick: () => close(null) }, icon("close", 18)));
      const content = el("div", { class: "modal-body" });
      if (body instanceof Node) content.append(body);
      else if (Array.isArray(body)) content.append(...body);
      else if (body) content.append(el("p", { text: body }));
      const footer = el("div", { class: "modal-actions" });
      if (!actions.length) actions = [{ label: t("حسناً", "OK"), value: true, primary: true }];
      actions.forEach((action) => {
        footer.append(el("button", {
          class: `btn ${action.danger ? "btn-danger" : action.primary ? "btn-primary" : "btn-ghost"}`,
          type: "button", onclick: async () => {
            if (action.onClick) {
              const result = await action.onClick();
              if (result === false) return;
            }
            close(action.value);
          }
        }, action.icon ? icon(action.icon, 16) : null, action.label));
      });
      card.append(head, content, footer);
      backdrop.append(card);
      backdrop.addEventListener("click", (event) => { if (event.target === backdrop) close(null); });
      const onKey = (event) => {
        if (event.key === "Escape") { event.preventDefault(); close(null); }
        if (event.key === "Tab") {
          const focusable = [...card.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((n) => !n.disabled && n.offsetParent);
          if (!focusable.length) return;
          const first = focusable[0], last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      };
      document.addEventListener("keydown", onKey);
      document.body.append(backdrop);
      requestAnimationFrame(() => {
        const focusable = card.querySelector("input, textarea, select, button.btn-primary, button");
        focusable?.focus();
      });
    });
  }

  function confirm({ title, message, confirmText, cancelText, danger = false }) {
    return modal({
      title: title || t("تأكيد العملية", "Confirm action"),
      body: el("p", { class: "modal-text", text: message || "" }),
      actions: [
        { label: cancelText || t("إلغاء", "Cancel"), value: false },
        { label: confirmText || t("تأكيد", "Confirm"), value: true, primary: !danger, danger }
      ]
    }).then((value) => value === true);
  }

  function avatar(profile, size = 40, extraClass = "") {
    const name = profile?.name || profile?.full_name || "?";
    const node = el("span", {
      class: `avatar ${extraClass}`,
      style: { width: `${size}px`, height: `${size}px`, fontSize: `${Math.max(11, Math.round(size * 0.36))}px`, "--avatar": profile?.avatarColor || CA.util.colorFor(name) },
      title: name, "aria-label": name
    }, CA.util.initials(name));
    if (profile?.avatarUrl) {
      const img = el("img", { src: profile.avatarUrl, alt: "" });
      img.onerror = () => img.remove();
      node.append(img);
    }
    return node;
  }

  function progress(value, options = {}) {
    const pct = CA.util.clamp(Math.round(Number(value) || 0), 0, 100);
    return el("div", {
      class: `progress ${options.class || ""}`, role: "progressbar", "aria-valuenow": pct,
      "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": options.label || t("نسبة التقدم", "Progress")
    }, el("span", { style: { width: `${pct}%` } }));
  }

  function courseCover(course, options = {}) {
    const cover = course?.cover || {};
    const node = el("div", {
      class: `course-cover ${options.class || ""}`,
      style: {
        "--cover-from": cover.from || "#0d4436",
        "--cover-to": cover.to || "#071c18"
      },
      "aria-hidden": "true"
    },
      el("span", { class: "cover-grid" }),
      el("span", { class: "cover-glyph", text: cover.glyph || "</>" }),
      el("span", { class: "cover-code", text: course?.language || "" }));
    if (course?.level) node.append(el("span", { class: "cover-level", text: levelLabel(course.level) }));
    return node;
  }

  function levelLabel(level) {
    return level === "advanced" ? t("متقدم", "Advanced") : level === "intermediate" ? t("متوسط", "Intermediate") : t("مبتدئ", "Beginner");
  }

  function levelRing({ level, xpIntoLevel = 0, levelSize = 250, size = 138 }) {
    const pct = CA.util.clamp(Math.round((xpIntoLevel / levelSize) * 100), 0, 100);
    return el("div", { class: "level-ring", style: { "--ring": `${pct * 3.6}deg`, width: `${size}px`, height: `${size}px` }, role: "img", "aria-label": `${t("المستوى", "Level")} ${level} · ${xpIntoLevel}/${levelSize} XP` },
      el("div", { class: "level-ring-inner" },
        el("small", { text: t("المستوى", "LEVEL") }),
        el("strong", { text: String(level).padStart(2, "0") }),
        el("span", { text: `${xpIntoLevel} / ${levelSize} XP` })));
  }

  function loading(label) {
    return el("div", { class: "state loading-state", role: "status", "aria-live": "polite", "aria-busy": "true" },
      el("div", { class: "spinner", "aria-hidden": "true" }),
      el("p", { text: label || t("جارٍ التحميل…", "Loading…") }));
  }

  function skeleton(lines = 3) {
    const wrap = el("div", { class: "skeleton-wrap", "aria-hidden": "true" });
    for (let i = 0; i < lines; i += 1) wrap.append(el("div", { class: `skeleton line-${(i % 3) + 1}` }));
    return wrap;
  }

  function skeletonCard(lines = 4) {
    return el("div", { class: "skeleton-card", "aria-hidden": "true" },
      el("div", { class: "skeleton-thumb" }), skeleton(lines));
  }

  function pageSkeleton(title) {
    return el("div", { class: "page-skeleton", role: "status", "aria-live": "polite", "aria-busy": "true" },
      el("div", { class: "skeleton-head" },
        el("div", { class: "skeleton-line w-30" }),
        el("div", { class: "skeleton-line thick w-60" }),
        el("div", { class: "skeleton-line w-90" })),
      el("div", { class: "skeleton-grid" }, Array.from({ length: 6 }, () => skeletonCard(3))),
      el("p", { class: "skeleton-note", text: title || t("جارٍ تحميل المحتوى…", "Loading content…") }),
      el("p", { class: "skeleton-note slow-note", hidden: true, text: t("يستغرق التحميل وقتًا أطول من المعتاد…", "This is taking longer than usual…") }));
  }

  function inlineLoading(label) {
    return el("span", { class: "inline-loading", role: "status", "aria-live": "polite" },
      el("span", { class: "spinner", "aria-hidden": "true" }),
      el("span", { text: label || t("جارٍ التحميل…", "Loading…") }));
  }

  function empty({ iconName = "inbox", title, text, action } = {}) {
    const node = el("div", { class: "state empty-state" },
      el("div", { class: "state-icon" }, icon(iconName, 30)),
      el("h3", { text: title || t("لا توجد بيانات بعد", "Nothing here yet") }),
      text ? el("p", { text }) : null);
    if (action) {
      node.append(el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: action.onClick }, action.icon ? icon(action.icon, 16) : null, action.label));
    }
    return node;
  }

  function errorState(error, retry) {
    const code = typeof error === "string" ? error : error?.code || error?.message || "";
    const message = errorText(code);
    const actions = el("div", { class: "row gap-sm", style: { marginBlockStart: "6px" } });
    if (retry) {
      actions.append(el("button", {
        class: "btn btn-primary btn-sm", type: "button", onclick: async (event) => {
          const button = event.currentTarget;
          if (button.disabled) return;
          button.disabled = true;
          button.classList.add("is-busy");
          try { await retry(); }
          finally { button.disabled = false; button.classList.remove("is-busy"); }
        }
      }, icon("refresh", 16), t("إعادة المحاولة", "Try again")));
    }
    if (!navigator.onLine) {
      actions.append(el("button", {
        class: "btn btn-ghost btn-sm", type: "button", onclick: () => location.reload()
      }, icon("refresh", 15), t("إعادة تحميل الصفحة", "Reload page")));
    }
    return el("div", { class: "state error-state", role: "alert" },
      el("div", { class: "state-icon" }, icon("alert", 28)),
      el("h3", { text: t("تعذر تحميل الصفحة", "Could not load this page") }),
      el("p", { text: message }),
      actions.childElementCount ? actions : null,
      el("p", { class: "state-hint", text: t("إذا استمرت المشكلة، تحقق من اتصالك أو أعد تحميل الصفحة.", "If the problem continues, check your connection or reload the page.") }));
  }

  function errorText(code) {
    const map = {
      NOT_AUTHENTICATED: t("جلستك انتهت. سجّل الدخول من جديد.", "Your session ended. Sign in again."),
      ACCOUNT_SUSPENDED: t("هذا الحساب موقوف.", "This account is suspended."),
      FORBIDDEN: t("لا تملك صلاحية تنفيذ هذه العملية.", "You do not have permission for this action."),
      NOT_FOUND: t("العنصر المطلوب غير موجود.", "The requested item was not found."),
      LESSON_LOCKED: t("هذا الدرس مغلق. يجب إنهاء الدرس السابق واجتياز اختباره أولًا.", "This lesson is locked. You must complete the previous lesson and pass its quiz first."),
      QUIZ_REQUIRED: t("يجب اجتياز اختبار الدرس أولًا قبل إتمام الدرس.", "You must pass the lesson quiz before completing this lesson."),
      LESSON_NOT_COMPLETED: t("أكمل محتوى الدرس أولًا (زر «تم إكمال الدرس») ثم ابدأ اختبار الدرس.", "Complete the lesson content first (\"Mark lesson complete\") before starting the lesson quiz."),
      QUIZ_EMPTY: t("هذا الاختبار لا يحتوي على أسئلة بعد.", "This quiz has no questions yet."),
      NOT_READY: t("هذه المحاولة لم تُسلَّم بعد.", "This attempt has not been submitted yet."),
      INVALID_QUESTION: t("تحقق من بيانات السؤال والخيارات والإجابة الصحيحة.", "Check the question text, options, and correct answer."),
      NOT_ENROLLED: t("سجّل في الكورس أولاً.", "Enroll in the course first."),
      QUIZ_NOT_OPEN: t("الاختبار لم يُفتح بعد.", "This quiz is not open yet."),
      QUIZ_CLOSED: t("انتهى موعد هذا الاختبار.", "The quiz deadline has passed."),
      ATTEMPTS_EXHAUSTED: t("استهلكت جميع المحاولات المسموحة.", "You have used all allowed attempts."),
      ATTEMPT_CLOSED: t("تم تسليم هذه المحاولة بالفعل.", "This attempt is already submitted."),
      ATTEMPT_EXPIRED: t("انتهى وقت المحاولة.", "The attempt time is over."),
      EMPTY_CODE: t("اكتب حلاً قبل الإرسال.", "Write a solution before submitting."),
      HAS_ENROLLMENTS: t("لا يمكن حذف/أرشفة كورس عليه طلاب مسجلون.", "This course has enrolled students."),
      LAST_ADMIN: t("لا يمكن إزالة دور آخر مدير.", "You cannot remove the last admin."),
      CANNOT_MODIFY_SELF: t("لا يمكنك تعديل حسابك من هنا.", "You cannot modify your own account here."),
      PROJECT_LOCKED: t("المشروع قيد المراجعة أو مقبول.", "The project is under review or accepted."),
      EMAIL_TAKEN: t("هذا البريد مستخدم بالفعل.", "This email is already in use."),
      INVALID_EMAIL: t("البريد الإلكتروني غير صالح.", "Invalid email address."),
      PLACEHOLDER_CONFIG: t("وضع Supabase الحقيقي غير مضبوط بعد. راجع js/config.js.", "Live Supabase is not configured yet. See js/config.js."),
      TIMEOUT: t("استغرق الطلب وقتًا أطول من المتوقع. تحقق من الاتصال وأعد المحاولة.", "The request took too long. Check your connection and try again."),
      OFFLINE: t("لا يوجد اتصال بالإنترنت. تحقق من الشبكة ثم أعد المحاولة.", "You are offline. Check your connection and try again."),
      ABORTED: t("تم إلغاء الطلب.", "The request was cancelled."),
      NETWORK: t("تعذر الاتصال بالخادم. تحقق من الشبكة.", "Could not reach the server. Check your connection."),
      LIVE_MODE_NOT_IMPLEMENTED: t("محوّل البيانات الحقيقي غير مكتمل في هذه النسخة. تُستخدم البيانات المحلية بعد تسجيل الدخول.", "The live data adapter is not implemented in this build. Local data is used after sign-in."),
      NOT_AVAILABLE: t("هذا العنصر غير متاح حاليًا.", "This item is not available right now."),
      EMPTY: t("لا يمكن إرسال محتوى فارغ.", "You cannot submit empty content."),
      EMPTY_PROJECT: t("أضف محتوى قبل التسليم.", "Add some content before submitting."),
      FILE_TYPE_NOT_ALLOWED: t("نوع الملف غير مسموح به. الأنواع المسموحة: PDF، DOC، DOCX، PPT، PPTX، XLS، XLSX، TXT، ZIP، PNG، JPG، JPEG، WEBP.", "This file type is not allowed. Allowed: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, ZIP, PNG, JPG, JPEG, WEBP."),
      FILE_TOO_LARGE: t("حجم الملف يتجاوز الحد المسموح (25 م.ب).", "The file exceeds the 25 MB limit."),
      EMPTY_FILE: t("الملف فارغ ولا يمكن رفعه.", "The file is empty and cannot be uploaded."),
      INVALID_FILE_NAME: t("اسم الملف غير صالح.", "Invalid file name."),
      TOO_MANY_FILES: t("يمكنك رفع 10 ملفات كحد أقصى في المرة الواحدة.", "You can upload up to 10 files at once."),
      NO_FILES: t("اختر ملفًا واحدًا على الأقل.", "Choose at least one file."),
      STORAGE_DELETE_FAILED: t("تعذر حذف الملف من التخزين، لذلك لم تُحذف بياناته. حاول مرة أخرى.", "Could not delete the file from storage, so its record was kept. Try again."),
      STORAGE_UPLOAD_FAILED: t("تعذر حفظ الملف في التخزين. حاول مرة أخرى.", "Could not save the file to storage. Try again."),
      INVALID_ATTACHMENT_TARGET: t("الهدف المحدد للمرفقات غير صالح.", "Invalid attachment target.")
    };
    const raw = String(code || "");
    if (map[raw]) return map[raw];
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) return map.NETWORK;
    return raw ? `${t("حدث خطأ:", "Something went wrong:")} ${raw}` : t("حدث خطأ غير متوقع.", "An unexpected error occurred.");
  }

  function pageHead({ kicker, title, subtitle, actions, back }) {
    const head = el("header", { class: "page-head" },
      el("div", { class: "page-head-copy" },
        back ? el("a", { class: "back-link", href: back.href }, icon(CA.i18n.isAr() ? "arrowRight" : "arrowLeft", 15), back.label) : null,
        kicker ? el("span", { class: "kicker", text: kicker }) : null,
        el("h1", { text: title }),
        subtitle ? el("p", { text: subtitle }) : null),
      actions ? el("div", { class: "page-head-actions" }, actions) : null);
    return head;
  }

  function tabs(items, active, onPick, extraClass = "") {
    const wrap = el("div", { class: `tabs ${extraClass}`, role: "tablist" });
    items.forEach((item) => {
      const btn = el("button", {
        class: `tab ${item.key === active ? "active" : ""}`, role: "tab", type: "button",
        "aria-selected": item.key === active ? "true" : "false", onclick: () => onPick(item.key)
      }, item.icon ? icon(item.icon, 15) : null, el("span", { text: item.label }), item.count !== undefined ? el("b", { text: item.count }) : null);
      wrap.append(btn);
    });
    return wrap;
  }

  function iconBtn(name, label, onClick, extra = "") {
    return el("button", { class: `btn btn-ghost btn-icon ${extra}`, type: "button", "aria-label": label, title: label, onclick: onClick }, icon(name, 18));
  }

  function statCard({ label, value, sub, iconName, trend, accent }) {
    return el("article", { class: `stat ${accent ? `stat-${accent}` : ""}` },
      el("div", { class: "stat-head" },
        el("span", { class: "stat-icon" }, icon(iconName || "chart", 18)),
        trend ? el("span", { class: `trend ${trend.positive ? "up" : "down"}`, text: trend.label }) : null),
      el("strong", { class: "stat-value", text: value }),
      el("span", { class: "stat-label", text: label }),
      sub ? el("small", { class: "stat-sub", text: sub }) : null);
  }

  function field({ label, name, type = "text", value = "", placeholder, hint, required, min, max, step, options, rows, dir, disabled, autocomplete }) {
    const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
    const control = type === "textarea"
      ? el("textarea", { id, name, rows: rows || 4, placeholder: placeholder || "", required: !!required, disabled: !!disabled, dir: dir || null })
      : type === "select"
        ? el("select", { id, name, required: !!required, disabled: !!disabled })
        : el("input", { id, name, type, placeholder: placeholder || "", required: !!required, min: min ?? null, max: max ?? null, step: step ?? null, dir: dir || null, disabled: !!disabled, autocomplete: autocomplete || null });
    if (type === "select") (options || []).forEach((o) => control.append(new Option(o.label, o.value, false, String(o.value) === String(value))));
    else control.value = value ?? "";
    return el("div", { class: "field" },
      el("label", { for: id }, el("span", { text: label }), required ? el("b", { class: "req", text: "*" }) : null),
      control, hint ? el("small", { class: "field-hint", text: hint }) : null);
  }

  function formError(message) {
    return el("p", { class: "form-error", role: "alert", text: message });
  }

  function readForm(form) {
    return Object.fromEntries(new FormData(form).entries());
  }

  function withBusy(button, task) {
    return async (...args) => {
      if (!button || button.disabled) return;
      const spinner = el("span", { class: "btn-spinner", "aria-hidden": "true" });
      button.disabled = true;
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
      if (!button.querySelector(".btn-spinner")) button.prepend(spinner);
      let result;
      try {
        result = await task(...args);
        button.classList.add("is-ok");
        setTimeout(() => button.classList.remove("is-ok"), 650);
      } catch (error) {
        if (CA.async?.isAbort?.(error)) return;
        button.classList.add("is-fail");
        setTimeout(() => button.classList.remove("is-fail"), 450);
        CA.ui.toast(errorText(error?.message || String(error)), "error");
        console.warn("withBusy:", error);
      } finally {
        spinner.remove();
        button.disabled = false;
        button.classList.remove("is-busy");
        button.removeAttribute("aria-busy");
      }
      return result;
    };
  }

  return { toast, modal, confirm, avatar, progress, loading, skeleton, skeletonCard, pageSkeleton, inlineLoading, empty, errorState, errorText, pageHead, tabs, iconBtn, statCard, field, formError, readForm, withBusy, courseCover, levelLabel, levelRing };
})();
