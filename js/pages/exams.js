/* Academic record (general exams page) + standalone exam result/player routes.
   The general page only shows what the student actually started/attempted/submitted:
   it never lists unattempted or future quizzes and is not a quiz launchpad. */
CA.pages = CA.pages || {};

CA.pages.exams = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  const FILTERS = [
    { key: "all", label: { ar: "الكل", en: "All" }, icon: "list" },
    { key: "quiz", label: { ar: "الاختبارات", en: "Quizzes" }, icon: "clipboard" },
    { key: "assignment", label: { ar: "الواجبات", en: "Assignments" }, icon: "notebook" },
    { key: "in_progress", label: { ar: "قيد التنفيذ", en: "In progress" }, icon: "clock" },
    { key: "completed", label: { ar: "مكتمل", en: "Completed" }, icon: "checkCircle" },
    { key: "passed", label: { ar: "ناجح", en: "Passed" }, icon: "award" },
    { key: "failed", label: { ar: "يحتاج إعادة المحاولة", en: "Needs retry" }, icon: "refresh" }
  ];

  function matchesFilter(row, key) {
    if (key === "all") return true;
    if (key === "quiz") return row.kind === "quiz";
    if (key === "assignment") return row.kind === "assignment";
    if (key === "in_progress") return row.status === "in_progress" || row.status === "received";
    if (key === "completed") return row.kind === "quiz" ? !!row.submittedAt : row.status === "completed";
    if (key === "passed") return row.passed === true;
    if (key === "failed") return row.status === "failed";
    return true;
  }

  function dateLine(row) {
    const fmt = (value) => CA.util.dateFmt(value, CA.i18n.get(), { time: true });
    if (row.kind === "quiz") {
      if (row.status === "in_progress") return `${t("بدأت", "Started")} ${fmt(row.startedAt)}`;
      return `${t("سُلّم", "Submitted")} ${fmt(row.submittedAt)}`;
    }
    if (row.status === "completed") return `${t("اكتمل", "Completed")} ${fmt(row.submittedAt || row.startedAt || row.receivedAt)}`;
    if (row.status === "in_progress") return `${t("آخر نشاط", "Last activity")} ${fmt(row.startedAt)}`;
    return `${t("مُستلم", "Received")} ${fmt(row.receivedAt)}`;
  }

  function statusBadge(row) {
    if (row.kind === "quiz") {
      if (row.status === "passed") return el("span", { class: "badge badge-success" }, icon("checkCircle", 13), t("ناجح", "Passed"));
      if (row.status === "failed") return el("span", { class: "badge badge-danger" }, icon("refresh", 13), t("يحتاج إعادة المحاولة", "Needs retry"));
      return el("span", { class: "badge badge-gold" }, icon("clock", 13), t("قيد التنفيذ", "In progress"));
    }
    if (row.status === "completed") return el("span", { class: "badge badge-success" }, icon("checkCircle", 13), t("مكتمل", "Completed"));
    if (row.status === "in_progress") return el("span", { class: "badge badge-gold" }, icon("clock", 13), t("قيد التنفيذ", "In progress"));
    return el("span", { class: "badge badge-soft" }, icon("inbox", 13), t("مُستلم", "Received"));
  }

  function recordCard(row) {
    const isQuiz = row.kind === "quiz";
    const courseTitle = row.courseTitle ? CA.pick(row.courseTitle) : t("كورس", "Course");
    const lessonTitle = row.lessonTitle ? CA.pick(row.lessonTitle) : "";
    const meta = [];
    if (isQuiz) {
      meta.push(el("span", { class: "record-meta-item" }, icon("target", 13), `${Number(row.percentage) || 0}% (${t("النجاح", "pass")} ${row.passScore}%)`));
      if (row.submittedAt) meta.push(el("span", { class: "record-meta-item" }, icon("award", 13), `${row.score ?? 0}/${row.total ?? 0} ${t("نقاط", "pts")}`));
      const attemptsText = row.attemptsAllowed === null || row.attemptsAllowed === undefined
        ? `${row.attemptsUsed} ${t("محاولة", "attempts")}`
        : `${row.attemptsUsed}/${row.attemptsAllowed} ${t("محاولات", "attempts")}`;
      meta.push(el("span", { class: "record-meta-item" }, icon("refresh", 13), attemptsText));
    } else {
      if (row.hasQuiz) meta.push(el("span", { class: "record-meta-item" }, icon("clipboard", 13), row.quizPending ? t("اختبار الواجب معلّق", "Assignment quiz pending") : t("يتضمن اختبارًا", "Includes a quiz")));
    }
    meta.push(el("span", { class: "record-meta-item" }, icon("calendar", 13), dateLine(row)));

    const actions = el("div", { class: "record-actions" });
    if (isQuiz) {
      if (row.submittedAt) {
        actions.append(el("a", { class: "btn btn-ghost btn-sm", href: `#/exams/${row.quizId}/result/${row.attemptId}` }, icon("chart", 14), row.reviewAvailable ? t("عرض النتيجة والمراجعة", "View result & review") : t("عرض النتيجة", "View result")));
      }
      if (row.lessonId) {
        actions.append(el("a", { class: "btn btn-ghost btn-sm", href: `#/lessons/${row.lessonId}` }, icon("book", 14), row.status === "in_progress" ? t("استكمال في الدرس", "Resume in lesson") : t("فتح الدرس", "Open lesson")));
      } else if (row.status === "in_progress") {
        actions.append(el("a", { class: "btn btn-primary btn-sm", href: `#/exams/${row.quizId}` }, icon("play", 14), t("استكمال", "Resume")));
      }
    } else {
      actions.append(el("a", { class: "btn btn-ghost btn-sm", href: row.href || `#/lessons/${row.lessonId}` }, icon(row.status === "completed" ? "eye" : "play", 14), row.status === "completed" ? t("عرض الواجب", "View assignment") : t("فتح الواجب", "Open assignment")));
    }

    return el("article", { class: `card record-card record-${row.kind} record-${row.status}`, "data-record-id": row.id },
      el("div", { class: "record-head" },
        el("div", { class: "record-title-wrap" },
          el("div", { class: "row gap-sm wrap" },
            el("span", { class: `badge record-kind ${isQuiz ? "badge-soft" : "badge-gold"}` }, icon(isQuiz ? "clipboard" : "notebook", 13), isQuiz ? t("اختبار", "Quiz") : t("واجب", "Assignment")),
            statusBadge(row)),
          el("h3", { class: "record-title", text: CA.pick(row.title) }),
          el("p", { class: "muted tiny record-context", text: lessonTitle && !isQuiz ? courseTitle : `${courseTitle}${lessonTitle ? ` · ${lessonTitle}` : ""}` })),
        isQuiz && row.submittedAt
          ? el("div", { class: `record-score ${row.passed ? "is-pass" : "is-fail"}`, "aria-label": `${Number(row.percentage) || 0}%` }, el("strong", { text: `${Number(row.percentage) || 0}%` }))
          : null),
      el("div", { class: "record-meta" }, ...meta),
      actions);
  }

  function summaryCard(label, value, iconName, accent) {
    return el("div", { class: `record-summary ${accent || ""}` },
      el("span", { class: "record-summary-icon" }, icon(iconName, 17)),
      el("strong", { text: String(value) }),
      el("span", { text: label }));
  }

  async function render(view, { query }) {
    const data = await CA.api.getAcademicRecord();
    const validKeys = new Set(FILTERS.map((f) => f.key));
    let active = query.get("filter") || "all";
    if (!validKeys.has(active)) active = "all";

    const chipsHost = el("div", { class: "record-filters", role: "tablist", "aria-label": t("تصفية السجل الأكاديمي", "Filter academic record") });
    const listHost = el("div", { class: "record-list" });
    const countNote = el("span", { class: "muted small record-count" });

    function drawChips() {
      chipsHost.replaceChildren(...FILTERS.map((f) => {
        const count = data.counts[f.key] ?? 0;
        return el("button", {
          class: `record-chip ${active === f.key ? "active" : ""}`,
          type: "button", role: "tab", "aria-selected": active === f.key ? "true" : "false",
          onclick: () => {
            active = f.key;
            try { history.replaceState(null, "", `#/exams${f.key === "all" ? "" : `?filter=${f.key}`}`); } catch { /* ignore */ }
            drawChips();
            drawList();
          }
        }, icon(f.icon, 14), el("span", { text: CA.pick(f.label) }), el("b", { text: String(count) }));
      }));
    }

    function drawList() {
      const rows = data.rows.filter((row) => matchesFilter(row, active));
      const label = CA.pick(FILTERS.find((f) => f.key === active)?.label || { ar: "الكل", en: "All" });
      countNote.textContent = t(`عرض ${rows.length} من ${data.rows.length} عنصر`, `Showing ${rows.length} of ${data.rows.length} items`);
      if (!data.rows.length) {
        listHost.replaceChildren(CA.ui.empty({
          iconName: "graduation",
          title: t("سجلّك الأكاديمي فارغ حاليًا", "Your academic record is empty"),
          text: t("ابدأ أول درس وأكمل محتواه ثم اختباره، وستظهر نتائجك وواجباتك هنا.", "Start your first lesson, complete its content and quiz, and your results and assignments will appear here."),
          action: { label: t("تصفح الكورسات", "Browse courses"), icon: "book", onClick: () => { location.hash = "#/courses"; } }
        }));
        return;
      }
      if (!rows.length) {
        listHost.replaceChildren(CA.ui.empty({
          iconName: "filter",
          title: t(`لا عناصر في «${label}»`, `Nothing in "${label}"`),
          text: t("جرّب تصفية أخرى لعرض بقية سجلّك.", "Try another filter to see the rest of your record."),
          action: { label: t("عرض الكل", "Show all"), icon: "list", onClick: () => { active = "all"; drawChips(); drawList(); } }
        }));
        return;
      }
      listHost.replaceChildren(...rows.map(recordCard));
    }

    drawChips();
    drawList();

    view.replaceChildren(el("div", { class: "record-page" },
      CA.ui.pageHead({
        kicker: t("سجلّك الأكاديمي", "Your academic record"),
        title: t("الاختبارات والواجبات", "Exams & Assignments"),
        subtitle: t("كل ما بدأته أو سلّمته فعليًا: نتائج اختباراتك، محاولاتك الجارية، وواجباتك المستلمة. لا تظهر الاختبارات التي لم تحاولها بعد.", "Everything you actually started or submitted: quiz results, attempts in progress, and received assignments. Unattempted quizzes are never listed."),
        actions: el("div", { class: "row gap-sm wrap" },
          el("a", { class: "btn btn-ghost btn-sm", href: "#/achievements" }, icon("medal", 15), t("إنجازاتي", "Achievements")),
          el("a", { class: "btn btn-primary btn-sm", href: "#/courses" }, icon("book", 15), t("الكورسات", "Courses")))
      }),
      el("div", { class: "record-summary-grid" },
        summaryCard(t("متوسط الاختبارات", "Quiz average"), `${data.stats.average}%`, "chart", "accent-primary"),
        summaryCard(t("اختبارات ناجحة", "Quiz passes"), data.stats.passed, "award", "accent-success"),
        summaryCard(t("تحتاج إعادة المحاولة", "Needs retry"), data.stats.failed, "refresh", "accent-danger"),
        summaryCard(t("قيد التنفيذ", "In progress"), data.stats.inProgress, "clock", "accent-gold")),
      el("div", { class: "card record-panel" },
        el("div", { class: "record-panel-head" },
          el("div", { class: "record-panel-title" }, icon("filter", 15), el("strong", { text: t("تصفية السجل", "Filter record") })),
          countNote),
        chipsHost,
        listHost)));
  }

  return { render };
})();

/* Standalone quiz route: for lesson quizzes the lesson page is the canonical
   place, but the route still renders the shared player directly (never the list). */
CA.pages.exam = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view, { params, onLeave }) {
    const quiz = await CA.api.getQuiz(params[0]);
    const lessonId = quiz.lessonId || null;
    let player = null;
    onLeave?.(() => player?.destroy?.());
    const mountNode = el("div", { class: "qp-page-mount" });
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        back: lessonId ? { href: `#/lessons/${lessonId}`, label: t("الدرس", "Lesson") } : { href: "#/exams", label: t("السجل الأكاديمي", "Academic record") },
        kicker: CA.pick(quiz.courseTitle || t("اختبار", "Quiz")),
        title: CA.pick(quiz.title),
        actions: lessonId ? el("a", { class: "btn btn-ghost btn-sm", href: `#/lessons/${lessonId}` }, icon("book", 15), t("فتح الدرس", "Open lesson")) : null
      }),
      el("section", { class: "card quiz-full-card" }, mountNode)));
    player = CA.quizPlayer.mount(mountNode, {
      quiz,
      variant: "page",
      nextAction: (result) => result.nextLesson
        ? { label: t("الانتقال إلى الدرس التالي", "Go to the next lesson"), icon: CA.i18n.isAr() ? "arrowLeft" : "arrowRight", href: `#/lessons/${result.nextLesson.id}` }
        : { label: t("العودة إلى السجل الأكاديمي", "Back to academic record"), icon: "clipboard", href: "#/exams" },
      backAction: { label: t("العودة إلى السجل الأكاديمي", "Back to academic record"), href: "#/exams" }
    });
  }

  return { render };
})();

CA.pages.examResult = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view, { params }) {
    const data = await CA.api.reviewAttempt(params[1]);
    const { attempt, quiz, results, passed } = data;
    const pct = Number(data.percentage ?? 0);
    const backHref = data.lessonId ? `#/lessons/${data.lessonId}` : "#/exams";

    const answerLabel = (question, value) => {
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) return t("لم تُجب", "No answer");
      const opts = question.options || [];
      if (question.type === "order") return (Array.isArray(value) ? value : []).map((v) => CA.pick(opts[Number(v)] ?? v)).join(" ← ");
      if (question.type === "multi") {
        const list = Array.isArray(value) ? value : [value];
        return list.map((v) => CA.pick(opts[Number(v)] ?? v)).join("، ");
      }
      if (question.type === "mcq" || question.type === "tf") return CA.pick(opts[Number(value)] ?? value);
      if (Array.isArray(value)) return value.join(" / ");
      return String(value);
    };

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        back: { href: "#/exams", label: t("السجل الأكاديمي", "Academic record") },
        kicker: CA.pick(data.courseTitle || quiz.courseTitle || t("اختبار", "Quiz")),
        title: t("نتيجة الاختبار", "Quiz result"),
        actions: el("div", { class: "row gap-sm wrap" },
          data.lessonId ? el("a", { class: "btn btn-primary btn-sm", href: backHref }, icon("book", 15), t("فتح الدرس", "Open lesson")) : null,
          el("a", { class: "btn btn-ghost btn-sm", href: "#/exams" }, icon("clipboard", 15), t("السجل الأكاديمي", "Academic record")))
      }),
      el("section", { class: `card result-hero ${passed ? "is-pass" : "is-fail"}`, style: { borderColor: passed ? "rgba(6,214,160,.35)" : "rgba(241,125,125,.3)" } },
        el("div", { class: "result-score", style: { "--score": pct } },
          el("div", { class: "result-score-inner" }, el("strong", { text: `${pct}%` }), el("span", { text: t("النتيجة", "Score") }))),
        el("div", { class: "result-copy" },
          el("span", { class: `badge ${passed ? "badge-success" : "badge-danger"}`, text: passed ? t("ناجح", "Passed") : t("يحتاج إعادة المحاولة", "Needs retry") }),
          el("h1", { class: passed ? "ca-celebrate" : "", text: CA.pick(data.lessonTitle || quiz.title) }),
          el("p", {
            text: passed
              ? t("ممتاز! لقد اجتزت الاختبار بنجاح.", "Excellent! You passed the quiz successfully.")
              : t(`درجة النجاح ${data.passScore}%. راجع الشرح وحاول مرة أخرى من صفحة الدرس.`, `Pass mark is ${data.passScore}%. Review the explanations and try again from the lesson page.`)
          }),
          el("div", { class: "result-stats" },
            el("div", null, el("strong", { text: `${attempt.score ?? 0}/${attempt.total ?? 0}` }), el("span", { text: t("نقاط", "points") })),
            el("div", null, el("strong", { text: `${data.passScore}%` }), el("span", { text: t("درجة النجاح", "pass mark") })),
            el("div", null, el("strong", { text: CA.util.dateFmt(attempt.submittedAt, CA.i18n.get(), { time: true }) }), el("span", { text: t("تاريخ التسليم", "Submitted") }))))),
      results
        ? el("section", { class: "card", style: { marginBlockStart: "18px" } },
          el("div", { class: "card-head" },
            el("div", null, el("span", { class: "kicker", text: t("مراجعة", "Review") }), el("h2", { text: t("الإجابات والشرح", "Answers & explanations") })),
            el("span", { class: "muted small", text: `${results.filter((r) => r.correct).length}/${results.length} ${t("صحيحة", "correct")}` })),
          quiz.questions.map((question, index) => {
            const result = results.find((r) => r.questionId === question.id) || {};
            return el("div", { class: `answer-row ${result.correct ? "is-correct" : "is-wrong"}` },
              el("span", { class: `answer-mark ${result.correct ? "ok" : "bad"}` }, icon(result.correct ? "check" : "close", 13)),
              el("div", { class: "answer-copy" },
                el("strong", { text: `${index + 1}. ${CA.pick(question.prompt)}` }),
                el("p", null, t("إجابتك: ", "Your answer: "), el("span", { class: result.correct ? "right" : "given", text: answerLabel(question, result.given) })),
                !result.correct ? el("p", null, t("الإجابة الصحيحة: ", "Correct answer: "), el("span", { class: "right", text: answerLabel(question, question.answer) })) : null,
                question.explanation && CA.pick(question.explanation)?.trim() ? el("p", { text: CA.pick(question.explanation) }) : null));
          }))
        : el("div", { class: "card", style: { marginBlockStart: "18px" } },
          CA.ui.empty({ iconName: "eyeOff", title: t("المراجعة غير متاحة", "Review unavailable"), text: t("هذا الاختبار لا يعرض الإجابات بعد التسليم.", "This quiz does not reveal answers after submission.") }))));
  }

  return { render };
})();
