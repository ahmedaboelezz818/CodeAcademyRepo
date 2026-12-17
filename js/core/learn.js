/* Interactive lesson widgets: short quiz with answer correction and an applied
   activity notebook. Everything is created with textContent; no innerHTML and no
   eval, so lesson content can never inject markup or run code. */
window.CA = window.CA || {};

CA.learn = (() => {
  const T = (ar, en) => {
    try {
      if (window.CA && typeof window.CA.t === "function") return window.CA.t(ar, en);
    } catch { /* noop */ }
    return document.documentElement.lang === "en" ? en : ar;
  };

  const el = (tag, props = {}, ...children) => {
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
  };

  const STORE_KEY = "ca-activity-notes";
  let widgetSeq = 0;

  function readNotes() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {}; } catch { return {}; }
  }

  function writeNotes(notes) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(notes)); return true; } catch { return false; }
  }

  function activity(text, options = {}) {
    const key = String(options.lessonId || options.key || "lesson");
    const widgetKey = `${key}-${widgetSeq += 1}`;
    const notes = readNotes();
    const wrap = el("div", { class: "learn-activity", "data-learn": "activity" });
    wrap.append(el("div", { class: "learn-head" },
      el("span", { class: "learn-kicker", text: T("نشاط تطبيقي", "Applied activity") }),
      el("span", { class: "learn-count", text: T("اكتب إجابتك", "Write your answer") })));
    wrap.append(el("p", { class: "learn-activity-text", text: String(text || "").trim() }));

    const guideSteps = [
      T("حدد المطلوب: ما الذي يجب أن تنتجه في هذه المهمة؟", "Identify the goal: what should you produce for this task?"),
      T("قسّم المهمة إلى خطوات صغيرة مرتبة.", "Break the task into a few ordered, small steps."),
      T("اكتب إجابتك أو ملاحظاتك بوضوح ثم راجعها قبل الحفظ.", "Write your answer or notes clearly, then review them before saving."),
      T("احفظ إجابتك؛ ستبقى محفوظة على هذا الجهاز للرجوع إليها.", "Save your answer; it stays on this device for you to revisit.")
    ];
    const guideList = el("ol", { class: "learn-steps-list" });
    const guideItems = guideSteps.map((step) => {
      const li = el("li", { class: "learn-step", hidden: true, text: step });
      guideList.append(li);
      return li;
    });
    let guideShown = 0;
    const guideCount = el("span", { class: "learn-count", text: `0/${guideSteps.length}` });
    const guideNext = el("button", {
      class: "btn btn-ghost btn-sm learn-step-btn",
      type: "button",
      text: T("إظهار خطوة", "Show step")
    });
    const guide = el("div", { class: "learn-guide" },
      el("div", { class: "learn-head" },
        el("span", { class: "learn-kicker", text: T("خطوات مقترحة", "Suggested steps") }),
        guideCount),
      guideList,
      el("div", { class: "learn-actions" }, guideNext));
    guideNext.addEventListener("click", () => {
      if (guideShown >= guideSteps.length) return;
      guideItems[guideShown].hidden = false;
      guideShown += 1;
      guideCount.textContent = `${guideShown}/${guideSteps.length}`;
      guideNext.disabled = guideShown >= guideSteps.length;
      if (guideNext.disabled) guideNext.textContent = T("اكتملت الخطوات", "All steps shown");
    });
    wrap.append(guide);

    const area = el("textarea", {
      class: "learn-note",
      rows: "4",
      placeholder: T("اكتب خطوات حلّك أو ملاحظاتك هنا…", "Write your solution or notes here…"),
      "aria-label": T("إجابة النشاط", "Activity answer")
    });
    area.value = notes[widgetKey] || "";
    const status = el("span", { class: "learn-save-state", role: "status", "aria-live": "polite" });
    const save = el("button", {
      class: "btn btn-primary btn-sm",
      type: "button",
      text: T("حفظ إجابتي", "Save my answer")
    });
    save.addEventListener("click", () => {
      const all = readNotes();
      if (area.value.trim()) all[widgetKey] = area.value;
      else delete all[widgetKey];
      const ok = writeNotes(all);
      status.textContent = ok
        ? T("تم الحفظ على هذا الجهاز.", "Saved on this device.")
        : T("تعذر الحفظ؛ قد تكون مساحة التخزين ممتلئة.", "Could not save; storage may be full.");
      status.className = `learn-save-state ${ok ? "is-ok" : "is-warn"}`;
    });
    const clear = el("button", {
      class: "btn btn-ghost btn-sm",
      type: "button",
      text: T("مسح", "Clear")
    });
    clear.addEventListener("click", () => {
      area.value = "";
      const all = readNotes();
      delete all[widgetKey];
      writeNotes(all);
      status.textContent = T("تم المسح.", "Cleared.");
      status.className = "learn-save-state";
    });

    wrap.append(area, el("div", { class: "learn-actions" }, save, clear, status));
    return wrap;
  }

  return { activity };
})();
