/* Challenges: catalogue and isolated-judge workspace. */
CA.pages = CA.pages || {};

CA.pages.challenges = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  const diffClass = (d) => d === "hard" ? "hard" : d === "medium" ? "medium" : "easy";
  const diffLabel = (d) => d === "hard" ? t("صعب", "Hard") : d === "medium" ? t("متوسط", "Medium") : t("سهل", "Easy");

  function row(challenge, user) {
    return el("a", { class: "list-item", href: `#/challenges/${challenge.id}` },
      el("span", { class: "state-icon", style: { width: "38px", height: "38px", borderRadius: "11px", margin: 0 } }, icon(challenge.solved ? "checkCircle" : "swords", 18)),
      el("div", { class: "list-item-main" },
        el("strong", { text: CA.pick(challenge.title) }),
        el("span", { text: `${challenge.language} · ${challenge.testCount} ${t("اختبار", "tests")} · ${challenge.attempts} ${t("محاولة", "attempts")}` })),
      el("span", { class: `difficulty ${diffClass(challenge.difficulty)}`, text: diffLabel(challenge.difficulty) }),
      el("span", { class: "xp-chip", text: `+${challenge.xp} XP` }),
      challenge.solved ? el("span", { class: "badge", text: t("محلول", "Solved") }) : challenge.lastStatus ? el("span", { class: `status-pill status-${challenge.lastStatus}`, text: challenge.lastStatus === "pending" ? t("قيد المراجعة", "Pending") : t("لم يُحل", "Unsolved") }) : el("span", { class: "badge badge-soft", text: t("جديد", "New") }));
  }

  async function render(view) {
    const state = { difficulty: "all", language: "all", status: "all", q: "" };
    const list = el("div", { class: "list-stack" });
    const stats = el("div", { class: "stat-grid" });
    const count = el("span", { class: "filter-count" });
    let all = [];

    const search = el("input", { class: "input", type: "search", placeholder: t("ابحث في التحديات…", "Search challenges…"), "aria-label": t("بحث", "Search") });
    const diff = el("select", { class: "select", "aria-label": t("الصعوبة", "Difficulty") },
      new Option(t("كل الصعوبات", "All difficulties"), "all"),
      new Option(t("سهل", "Easy"), "easy"),
      new Option(t("متوسط", "Medium"), "medium"),
      new Option(t("صعب", "Hard"), "hard"));
    const lang = el("select", { class: "select", "aria-label": t("اللغة", "Language") },
      new Option(t("كل اللغات", "All languages"), "all"),
      ["JavaScript", "Python", "C++"].map((x) => new Option(x, x)));
    const status = el("select", { class: "select", "aria-label": t("الحالة", "Status") },
      new Option(t("الكل", "All"), "all"),
      new Option(t("محلولة", "Solved"), "solved"),
      new Option(t("غير محلولة", "Unsolved"), "unsolved"));

    function drawStats() {
      const solved = all.filter((c) => c.solved).length;
      const xp = all.filter((c) => c.solved).reduce((s, c) => s + c.xp, 0);
      stats.replaceChildren(
        CA.ui.statCard({ label: t("إجمالي التحديات", "Total challenges"), value: String(all.length), iconName: "swords" }),
        CA.ui.statCard({ label: t("محلولة", "Solved"), value: String(solved), iconName: "checkCircle", sub: t("حلول مقبولة", "accepted solutions") }),
        CA.ui.statCard({ label: t("XP من التحديات", "XP from challenges"), value: String(xp), iconName: "sparkles", accent: "xp" }),
        CA.ui.statCard({ label: t("نسبة الإنجاز", "Completion"), value: `${all.length ? Math.round((solved / all.length) * 100) : 0}%`, iconName: "target" }));
    }

    async function load() {
      try {
        all = await CA.api.listChallenges(state);
        drawStats();
        count.textContent = t(`${all.length} تحدي`, `${all.length} challenges`);
        list.replaceChildren();
        if (!all.length) {
          list.append(CA.ui.empty({ iconName: "swords", title: t("لا تحديات مطابقة", "No matching challenges"), text: t("غيّر الفلاتر أو ابحث بكلمة أخرى.", "Change the filters or try another search.") }));
          return;
        }
        const groups = ["easy", "medium", "hard"];
        groups.forEach((level) => {
          const rows = all.filter((c) => c.difficulty === level);
          if (!rows.length) return;
          list.append(el("section", { class: "card" },
            el("div", { class: "card-head" },
              el("div", null, el("span", { class: `difficulty ${level}`, text: diffLabel(level) }), el("h2", { text: t(`${rows.length} تحديات`, `${rows.length} challenges`) })),
              el("span", { class: "muted small", text: t(`${rows.filter((c) => c.solved).length} محلولة`, `${rows.filter((c) => c.solved).length} solved`) })),
            el("div", { class: "challenge-list" }, rows.map((c) => row(c)))));
        });
      } catch (error) {
        list.replaceChildren(CA.ui.errorState(error, load));
      }
    }

    function changed() {
      state.difficulty = diff.value; state.language = lang.value; state.status = status.value; state.q = search.value.trim();
      load();
    }
    search.addEventListener("input", CA.util.debounce(changed, 250));
    [diff, lang, status].forEach((node) => node.addEventListener("change", changed));

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("تدرّب على التفكير البرمجي", "Practice problem solving"),
        title: t("التحديات", "Challenges"),
        subtitle: t("اكتب حلولًا حقيقية، شغّلها في بيئة معزولة، واحصل على XP عند اجتياز كل الاختبارات.", "Write real solutions, run them in an isolated sandbox, and earn XP when every test passes."),
        actions: el("a", { class: "btn btn-ghost", href: "playground.html" }, icon("terminal", 15), t("معمل حر", "Free code lab"))
      }),
      stats,
      el("div", { class: "filter-bar" },
        el("div", { class: "search-field" }, icon("search", 16), search), diff, lang, status,
        el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => { search.value = ""; diff.value = lang.value = status.value = "all"; changed(); } }, icon("refresh", 14), t("مسح", "Clear")),
        count),
      list));
    await load();
  }

  return { render };
})();

CA.pages.challenge = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;
  const STORE = "ca-challenge-code";

  function editorFor(challenge, initial) {
    const textarea = el("textarea", { spellcheck: "false", "aria-label": t("محرر الكود", "Code editor") });
    textarea.value = initial;
    textarea.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        const { selectionStart, selectionEnd, value } = textarea;
        textarea.value = `${value.slice(0, selectionStart)}  ${value.slice(selectionEnd)}`;
        textarea.selectionStart = textarea.selectionEnd = selectionStart + 2;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") submit();
    });
    return textarea;
  }

  async function render(view, { params, onLeave }) {
    const challenge = await CA.api.getChallenge(params[0]);
    const saved = (() => { try { return JSON.parse(localStorage.getItem(`${STORE}-${challenge.id}`) || "null"); } catch { return null; } })();
    const starter = saved || challenge.starterCode;
    let results = null;
    let running = false;

    const textarea = editorFor(challenge, starter);
    const persist = CA.util.debounce(() => {
      try { localStorage.setItem(`${STORE}-${challenge.id}`, JSON.stringify(textarea.value)); } catch { /* ignore quota */ }
    }, 300);
    textarea.addEventListener("input", persist);
    onLeave?.(() => persist.cancel());

    const resultBox = el("div", { class: "test-list" });
    const runBtn = el("button", { class: "btn btn-soft btn-sm", type: "button" }, icon("play", 14), t("تشغيل الأمثلة", "Run examples"));
    const submitBtn = el("button", { class: "btn btn-primary", type: "button" }, icon("send", 15), t("إرسال الحل", "Submit"));

    function busy(button, on) {
      if (!button) return;
      button.classList.toggle("is-busy", !!on);
      let spinner = button.querySelector(".btn-spinner");
      if (on && !spinner) {
        spinner = el("span", { class: "btn-spinner", "aria-hidden": "true" });
        button.prepend(spinner);
      } else if (!on && spinner) {
        spinner.remove();
      }
    }

    function showResults(outcome, full = false) {
      results = outcome;
      resultBox.replaceChildren();
      if (outcome.error) {
        resultBox.append(el("div", { class: "test-row fail" }, icon("alert", 14), el("span", { text: t("خطأ في التشغيل: ", "Runtime error: ") + outcome.error })));
        return;
      }
      if (!outcome.results.length) {
        resultBox.append(el("div", { class: "test-row" }, icon("info", 14), el("span", { text: t("لا اختبارات معروضة.", "No tests to show.") })));
        return;
      }
      outcome.results.forEach((r) => {
        resultBox.append(el("div", { class: `test-row ${r.pass ? "pass" : "fail"}` },
          icon(r.pass ? "checkCircle" : "close", 14),
          el("span", { text: r.pass ? t("نجح", "Passed") : r.hidden ? t("اختبار مخفي فشل", "Hidden test failed") : t("فشل", "Failed") }),
          !r.pass && r.actual !== undefined ? el("code", { text: JSON.stringify(r.actual) }) : null,
          el("small", { class: "muted", text: `${r.ms || 0}ms` })));
      });
      resultBox.append(el("div", { class: "row between small", style: { marginBlockStart: "6px" } },
        el("span", { class: "muted", text: t(`نجح ${outcome.passed} من ${outcome.total}`, `${outcome.passed}/${outcome.total} passed`) }),
        el("span", { class: "muted", text: `${outcome.runtime || 0}ms` })));
    }

    async function submit() {
      if (running) return;
      const code = textarea.value.trim();
      if (!code) { CA.ui.toast(t("اكتب حلًا أولًا", "Write a solution first"), "error"); return; }
      if (challenge.manualReview || challenge.language !== "JavaScript") {
        const ok = await CA.ui.confirm({ title: t("إرسال للمراجعة", "Submit for review"), message: t("هذا التحدي يدوي التصحيح. سيُراجع حلّك من قبل مدرّب.", "This challenge is manually reviewed by an instructor."), confirmText: t("إرسال", "Submit") });
        if (!ok) return;
        submitBtn.disabled = true;
        busy(submitBtn, true);
        try {
          await CA.api.submitChallenge(challenge.id, textarea.value);
          CA.ui.toast(t("تم إرسال الحل للمراجعة", "Solution submitted for review"));
          CA.router.renderCurrent(true);
        } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); submitBtn.disabled = false; busy(submitBtn, false); }
        return;
      }
      running = true;
      submitBtn.disabled = true;
      busy(submitBtn, true);
      try {
        const { result } = await CA.api.submitChallenge(challenge.id, textarea.value);
        if (result) showResults({ passed: result.passed, total: result.total, runtime: result.runtime, results: [], error: result.passed === result.total ? "" : (result.failures?.length ? t("بعض الاختبارات لم تنجح", "Some tests failed") : "") }, true);
        if (result && result.passed === result.total) {
          CA.ui.toast(t("تم قبول الحل! +XP", "Accepted! +XP"));
          resultBox.classList.add("ca-celebrate");
          CA.router.renderCurrent(true);
        } else {
          CA.ui.toast(t("الحل لم يجتز كل الاختبارات", "Solution did not pass all tests"), "error");
        }
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      finally { running = false; submitBtn.disabled = false; busy(submitBtn, false); }
    }

    runBtn.addEventListener("click", async () => {
      if (running) return;
      if (challenge.manualReview || challenge.language !== "JavaScript") {
        CA.ui.toast(t("التشغيل الفوري متاح لتحديات JavaScript فقط", "Instant run is available for JavaScript challenges only"), "info");
        return;
      }
      running = true; runBtn.disabled = true; busy(runBtn, true);
      resultBox.replaceChildren(CA.ui.inlineLoading(t("جارٍ تشغيل الأمثلة…", "Running examples…")));
      try {
        const outcome = await CA.judge.run({ code: textarea.value, entry: challenge.entry, tests: challenge.publicTests, timeout: 4000 });
        showResults(outcome);
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      finally { running = false; runBtn.disabled = false; busy(runBtn, false); }
    });
    submitBtn.addEventListener("click", submit);

    const status = challenge.solved ? el("span", { class: "badge" }, icon("checkCircle", 13), t("محلول", "Solved")) : challenge.submissions.some((s) => s.status === "pending") ? el("span", { class: "badge badge-gold", text: t("قيد المراجعة", "Pending review") }) : null;

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        back: { href: "#/challenges", label: t("التحديات", "Challenges") },
        kicker: `${challenge.language} · ${t("تحدٍ برمجي", "Coding challenge")}`,
        title: CA.pick(challenge.title),
        actions: el("div", { class: "row gap-sm" }, status,
          el("span", { class: `difficulty ${challenge.difficulty}`, text: challenge.difficulty === "hard" ? t("صعب", "Hard") : challenge.difficulty === "medium" ? t("متوسط", "Medium") : t("سهل", "Easy") }),
          el("span", { class: "xp-chip", text: `+${challenge.xp} XP` }))
      }),
      el("div", { class: "challenge-layout" },
        el("div", { class: "challenge-statement" },
          el("section", { class: "card stack" },
            el("p", { text: CA.pick(challenge.description) }),
            challenge.constraints ? el("div", { class: "callout" }, el("strong", { text: t("القيود: ", "Constraints: ") }), CA.pick(challenge.constraints)) : null,
            el("div", { class: "grid-2" },
              el("div", { class: "card flat" }, el("strong", { class: "small", text: t("المدخل", "Input") }), el("p", { class: "muted small mono ltr", text: challenge.inputFormat || "—" })),
              el("div", { class: "card flat" }, el("strong", { class: "small", text: t("المخرج", "Output") }), el("p", { class: "muted small mono ltr", text: challenge.outputFormat || "—" }))),
            challenge.examples?.length ? el("div", { class: "stack" }, el("strong", { class: "small", text: t("أمثلة", "Examples") }),
              challenge.examples.map((ex) => el("div", { class: "example-box" }, el("span", { text: `input: ${ex.input}` }), el("span", { text: `output: ${ex.output}` })))) : null,
            el("p", { class: "muted tiny", text: t("التقييم في هذه النسخة يتم داخل متصفحك في بيئة iframe معزولة. في الإنتاج يجب أن يتم على خادم معزول.", "Evaluation in this build runs in an isolated iframe in your browser. Production must run it on an isolated server.") })),
          el("section", { class: "card", style: { padding: 0, overflow: "hidden" } },
            el("div", { class: "editor-wrap" },
              el("div", { class: "editor-head" },
                el("strong", null, icon("terminal", 14), `${challenge.entry}.js`),
                el("div", { class: "row gap-sm" }, runBtn, submitBtn)),
              textarea),
            el("div", { style: { padding: "12px" } },
              el("div", { class: "row between" },
                el("strong", { class: "small", text: t("نتيجة التشغيل", "Run output") }),
                el("span", { class: "muted tiny", text: t("Ctrl+Enter للإرسال", "Ctrl+Enter to submit") })),
              resultBox))),
        el("aside", { class: "challenge-side" },
          el("section", { class: "card" },
            el("div", { class: "card-head" }, el("h2", { text: t("محاولاتك", "Your attempts") })),
            challenge.submissions.length
              ? el("div", { class: "challenge-list" }, challenge.submissions.slice(0, 6).map((s) => el("div", { class: "challenge-row" },
                el("span", { class: "solved-check" }, icon(s.status === "passed" ? "checkCircle" : s.status === "failed" ? "close" : "clock", 16)),
                el("div", { class: "challenge-row-copy" }, el("strong", { text: s.status === "passed" ? t("مقبول", "Accepted") : s.status === "failed" ? t("مرفوض", "Failed") : t("قيد المراجعة", "Pending") }), el("span", { text: CA.util.relTime(s.createdAt, CA.i18n.get()) })),
                s.result ? el("span", { class: "muted tiny", text: `${s.result.passed}/${s.result.total}` }) : null)))
              : el("p", { class: "muted small", text: t("لم ترسل أي حل بعد.", "You have not submitted a solution yet.") })),
          el("section", { class: "card" },
            el("strong", { class: "small", text: t("اختبارات عامة", "Public tests") }),
            el("div", { class: "test-list" }, challenge.publicTests.map((test, index) => el("div", { class: "test-row" },
              el("b", { text: String(index + 1) }),
              el("code", { text: JSON.stringify(test.args) }),
              el("span", { class: "muted", text: "→" }),
              el("code", { text: JSON.stringify(test.expected) })))),
            el("p", { class: "muted tiny", style: { marginBlockStart: "8px" }, text: t(`${challenge.hiddenCount} اختبار مخفي يُستخدم عند التسليم ولا يُعرض.`, `${challenge.hiddenCount} hidden tests run on submit and are never exposed.`) }))))));
  }

  return { render };
})();
