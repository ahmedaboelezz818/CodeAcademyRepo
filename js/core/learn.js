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

  /** Parse one quiz row: question | option | option ... | answerIndex | explanation */
  function parseRow(row) {
    const parts = String(row || "").split("|");
    if (parts.length < 4) return null;
    const answer = Number(parts[parts.length - 2]);
    const explanation = parts[parts.length - 1];
    const options = parts.slice(1, -2);
    if (!parts[0].trim() || options.length < 2 || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return null;
    return { question: parts[0], options, answer, explanation };
  }

  function quiz(rows, options = {}) {
    const items = (Array.isArray(rows) ? rows : []).map(parseRow).filter(Boolean);
    const wrap = el("div", { class: "learn-quiz", "data-learn": "quiz" });
    wrap.append(el("div", { class: "learn-head" },
      el("span", { class: "learn-kicker", text: T("اختبار قصير", "Quick check") }),
      el("span", { class: "learn-count", text: T(`${items.length} أسئلة`, `${items.length} questions`) })));

    if (!items.length) {
      wrap.append(el("p", { class: "learn-empty", text: T("لا توجد أسئلة في هذا الاختبار.", "No questions in this quiz.") }));
      return wrap;
    }

    let correctCount = 0;
    const scoreEl = el("span", { class: "learn-score", text: T("0 إجابات صحيحة", "0 correct") });

    items.forEach((item, index) => {
      widgetSeq += 1;
      const name = `lq-${Date.now().toString(36)}-${widgetSeq}`;
      const feedback = el("div", { class: "learn-feedback", role: "status", "aria-live": "polite", hidden: true });
      const card = el("div", { class: "learn-question" });
      card.append(el("p", { class: "learn-q" }, el("span", { class: "learn-qnum", text: `${index + 1}.` }), " ", item.question));

      const optionsWrap = el("div", { class: "learn-options" });
      const inputs = [];
      item.options.forEach((option, optionIndex) => {
        const id = `${name}-${optionIndex}`;
        const input = el("input", { type: "radio", name, id, value: String(optionIndex) });
        inputs.push(input);
        optionsWrap.append(el("label", { class: "learn-option", for: id }, input, el("span", { text: option })));
      });
      card.append(optionsWrap);

      const check = el("button", {
        class: "btn btn-primary btn-sm learn-check",
        type: "button",
        text: T("تحقق من الإجابة", "Check answer")
      });
      check.addEventListener("click", () => {
        const selected = inputs.find((input) => input.checked);
        if (!selected) {
          feedback.hidden = false;
          feedback.className = "learn-feedback is-warn";
          feedback.textContent = T("اختر إجابة أولًا.", "Choose an answer first.");
          return;
        }
        const chosen = Number(selected.value);
        const isCorrect = chosen === item.answer;
        inputs.forEach((input, optionIndex) => {
          input.disabled = true;
          const label = input.closest(".learn-option");
          if (optionIndex === item.answer) label?.classList.add("is-correct");
          else if (optionIndex === chosen) label?.classList.add("is-wrong");
        });
        feedback.hidden = false;
        feedback.className = `learn-feedback ${isCorrect ? "is-correct" : "is-wrong"}`;
        feedback.replaceChildren(
          el("strong", { text: isCorrect ? T("إجابة صحيحة. ", "Correct. ") : T("إجابة غير صحيحة. ", "Not correct. ") }),
          el("span", { text: item.explanation })
        );
        if (isCorrect) {
          correctCount += 1;
          scoreEl.textContent = T(`${correctCount} إجابات صحيحة`, `${correctCount} correct`);
        }
        card.classList.add("is-answered");
      });

      card.append(el("div", { class: "learn-actions" }, check), feedback);
      wrap.append(card);
    });

    wrap.append(el("div", { class: "learn-foot" }, scoreEl));
    return wrap;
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

  return { quiz, activity };
})();
