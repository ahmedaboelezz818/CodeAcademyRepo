/* Shared quiz player used inline inside lessons (and for any standalone quiz).
   Flow: intro -> active (question navigation, autosave, confirm submit) -> result
   (pass with exact success message + next action, or fail with review + retry).
   Every result/unlock decision comes from persisted server/API data. */
window.CA = window.CA || {};

CA.quizPlayer = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  const PASS_MESSAGE = { ar: "ممتاز! لقد اجتزت الاختبار بنجاح.", en: "Excellent! You passed the quiz successfully." };

  function mount(container, options = {}) {
    const quizId = options.quizId || options.quiz?.id;
    let quiz = options.quiz || null;
    let attempt = null;
    let answers = {};
    let phase = "loading";
    let result = null;
    let currentIndex = 0;
    let busy = false;
    let saving = false;
    let destroyed = false;
    let timerId = null;
    let saveDebounced = null;
    let loadError = null;

    const RTL = () => (CA.i18n?.isAr ? CA.i18n.isAr() : true);
    const arrowNext = () => (RTL() ? "arrowLeft" : "arrowRight");
    const arrowPrev = () => (RTL() ? "arrowRight" : "arrowLeft");

    function quizQuestions() {
      return (quiz?.questions || []).slice();
    }
    function isAnswered(question) {
      const value = answers[question.id];
      if (Array.isArray(value)) return value.length > 0;
      return value !== undefined && value !== null && String(value).trim() !== "";
    }
    function answeredCount() {
      return quizQuestions().filter(isAnswered).length;
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (timerId) clearInterval(timerId);
      timerId = null;
      saveDebounced?.cancel?.();
      container.replaceChildren();
    }

    /* ----------------------------------------------------------- data loading */
    async function load() {
      phase = "loading";
      loadError = null;
      render();
      try {
        quiz = await CA.api.getQuiz(quizId);
        if (destroyed) return;
        if (quiz.openAttempt) {
          attempt = quiz.openAttempt;
          answers = { ...(attempt.answers || {}) };
          prepareAnswers();
          phase = "active";
          currentIndex = firstUnansweredIndex();
        } else {
          phase = "intro";
        }
        render();
      } catch (error) {
        if (destroyed) return;
        loadError = error;
        phase = "error";
        render();
      }
    }

    function prepareAnswers() {
      for (const q of quizQuestions()) {
        if (q.type === "order" && !Array.isArray(answers[q.id])) {
          answers[q.id] = (q.options || []).map((_, i) => i);
        }
      }
    }
    function firstUnansweredIndex() {
      const qs = quizQuestions();
      const idx = qs.findIndex((q) => !isAnswered(q));
      return idx >= 0 ? idx : 0;
    }

    /* ----------------------------------------------------------- save / submit */
    async function persistAnswers() {
      if (!attempt || saving || destroyed) return;
      saving = true;
      try {
        await CA.api.saveQuizAnswers(attempt.id, answers);
      } catch (error) {
        if (error?.message === "ATTEMPT_EXPIRED") {
          saving = false;
          await submit(true);
          return;
        }
        if (error?.message !== "ATTEMPT_CLOSED") CA.ui.toast(CA.ui.errorText(error.message), "error");
      } finally {
        saving = false;
      }
    }
    function scheduleSave() {
      if (!saveDebounced) saveDebounced = CA.util.debounce(persistAnswers, 350);
      saveDebounced();
    }

    async function start(button) {
      if (busy) return;
      busy = true;
      if (button) button.disabled = true;
      try {
        attempt = await CA.api.startQuiz(quiz.id);
        answers = { ...(attempt.answers || {}) };
        result = null;
        prepareAnswers();
        phase = "active";
        currentIndex = firstUnansweredIndex();
        render();
      } catch (error) {
        if (button) button.disabled = false;
        CA.ui.toast(CA.ui.errorText(error.message), "error");
        load();
      } finally {
        busy = false;
      }
    }

    async function submit(auto = false, button = null) {
      if (!attempt || busy || destroyed) return;
      if (!auto) {
        const total = quizQuestions().length;
        const answered = answeredCount();
        const ok = await CA.ui.confirm({
          title: t("تسليم الاختبار", "Submit quiz"),
          message: t(
            `أجبت على ${answered} من ${total} أسئلة. لا يمكن تعديل الإجابات بعد التسليم.`,
            `You answered ${answered} of ${total} questions. Answers cannot be changed after submission.`
          ),
          confirmText: t("تسليم الاختبار", "Submit quiz"),
          cancelText: t("متابعة الحل", "Keep answering")
        });
        if (!ok || destroyed) return;
      }
      busy = true;
      if (button) { button.disabled = true; button.classList.add("is-busy"); }
      if (timerId) { clearInterval(timerId); timerId = null; }
      saveDebounced?.cancel?.();
      try {
        if (!auto) await CA.api.saveQuizAnswers(attempt.id, answers);
        else await CA.api.saveQuizAnswers(attempt.id, answers).catch(() => {});
        const res = await CA.api.submitQuiz(attempt.id);
        if (destroyed) return;
        result = res;
        attempt = null;
        phase = "result";
        render();
        options.onResult?.(res);
        if (res.passed) {
          options.onPassed?.(res);
          CA.ui.toast(t("تم اجتياز الاختبار", "Quiz passed"));
        } else {
          CA.ui.toast(t("لم تحقق درجة النجاح", "Below the pass mark"), "info");
        }
      } catch (error) {
        if (destroyed) return;
        busy = false;
        const message = error?.message || "";
        if (message === "ATTEMPT_CLOSED") {
          try {
            const res = await CA.api.submitQuiz(attempt.id);
            if (destroyed) return;
            result = res; attempt = null; phase = "result"; render();
            options.onResult?.(res);
            if (res.passed) options.onPassed?.(res);
            return;
          } catch (inner) {
            CA.ui.toast(CA.ui.errorText(inner.message), "error");
          }
        } else {
          CA.ui.toast(CA.ui.errorText(message), "error");
        }
        if (phase === "active" && timerId === null) startTimer();
      } finally {
        busy = false;
      }
    }

    /* ---------------------------------------------------------------- timer */
    function startTimer() {
      if (timerId) clearInterval(timerId);
      timerId = null;
      if (!attempt || attempt.untimed) return;
      const deadline = new Date(attempt.expiresAt).getTime();
      if (!Number.isFinite(deadline)) return;
      const tick = () => {
        if (destroyed || phase !== "active" || !attempt) { clearInterval(timerId); timerId = null; return; }
        const left = Math.max(0, deadline - Date.now());
        const node = container.querySelector("[data-qp-timer]");
        if (node) {
          const mins = Math.floor(left / 60000);
          const secs = Math.floor((left % 60000) / 1000);
          node.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
          node.closest(".qp-timer")?.classList.toggle("warn", left < 60000);
        }
        if (left <= 0) { clearInterval(timerId); timerId = null; submit(true); }
      };
      timerId = setInterval(tick, 500);
      tick();
    }

    /* ------------------------------------------------------------- rendering */
    function render() {
      if (destroyed) return;
      if (timerId && phase !== "active") { clearInterval(timerId); timerId = null; }
      if (phase === "loading") {
        container.replaceChildren(el("div", { class: "qp-state" }, CA.ui.inlineLoading(t("جارٍ تحميل الاختبار…", "Loading quiz…"))));
        return;
      }
      if (phase === "error") {
        container.replaceChildren(CA.ui.errorState(loadError, () => load()));
        return;
      }
      if (phase === "intro") { container.replaceChildren(renderIntro()); return; }
      if (phase === "active") { container.replaceChildren(renderActive()); startTimer(); return; }
      if (phase === "result") { container.replaceChildren(renderResult()); }
    }

    function statusBadge() {
      if (quiz.passed) return el("span", { class: "badge badge-success qp-badge" }, icon("checkCircle", 13), t("تم الاجتياز", "Passed"));
      if (quiz.best !== null && quiz.best !== undefined) return el("span", { class: "badge badge-danger qp-badge" }, icon("refresh", 13), t("يحتاج إعادة المحاولة", "Needs retry"));
      if (quiz.openAttempt) return el("span", { class: "badge badge-gold qp-badge" }, icon("clock", 13), t("قيد التنفيذ", "In progress"));
      return el("span", { class: "badge badge-soft qp-badge" }, icon("clipboard", 13), t("اختبار الدرس", "Lesson quiz"));
    }

    function metaChips() {
      const qCount = quiz.questionCount ?? quizQuestions().length;
      const chips = [
        el("span", { class: "qp-meta-chip" }, icon("list", 13), `${qCount} ${t("سؤال", "questions")}`),
        el("span", { class: "qp-meta-chip" }, icon("target", 13), `${t("درجة النجاح", "Pass mark")} ${quiz.passScore}%`)
      ];
      if (Number(quiz.minutes || 0) > 0) chips.push(el("span", { class: "qp-meta-chip" }, icon("clock", 13), `${quiz.minutes} ${t("دقيقة", "min")}`));
      const allowed = quiz.isUnlimitedAttempts ? t("محاولات غير محدودة", "Unlimited attempts") : `${t("المحاولات", "Attempts")} ${quiz.attemptsUsed}/${quiz.attemptsAllowed}`;
      chips.push(el("span", { class: "qp-meta-chip" }, icon("refresh", 13), allowed));
      return el("div", { class: "qp-meta" }, ...chips);
    }

    function renderIntro() {
      const best = quiz.best;
      const noAttemptsLeft = quiz.state === "used";
      let startLabel = quiz.passed ? t("إعادة الاختبار", "Retake quiz") : t("ابدأ الاختبار", "Start quiz");
      let startDisabled = false;
      let hint = "";
      if (quiz.state === "upcoming") { startLabel = t("لم يُفتح بعد", "Not open yet"); startDisabled = true; hint = t("سيُفتح الاختبار في موعده المحدد.", "This quiz opens at its scheduled time."); }
      else if (quiz.state === "closed") { startLabel = t("انتهى الموعد", "Closed"); startDisabled = true; hint = t("انتهى موعد هذا الاختبار.", "The deadline for this quiz has passed."); }
      else if (noAttemptsLeft && !quiz.passed) { startLabel = t("استُهلكت المحاولات", "Attempts used"); startDisabled = true; hint = t("لم يتبقَّ محاولات. راجع الشرح أو تواصل مع المدرّب.", "No attempts remain. Review the explanations or contact your instructor."); }
      else if (noAttemptsLeft && quiz.passed) { startLabel = t("تم الاجتياز", "Passed"); startDisabled = true; hint = t("لقد اجتزت هذا الاختبار بالفعل.", "You have already passed this quiz."); }
      else if (quiz.passed) hint = t("يمكنك إعادة المحاولة إن رغبت، لكن النجاح محفوظ.", "You may retake it if you wish; your pass is already saved.");
      else hint = t("اقرأ الأسئلة بهدوء. تُحفظ إجاباتك تلقائيًا أثناء الحل.", "Read each question carefully. Your answers save automatically.");

      const passText = best !== null && best !== undefined
        ? (quiz.passed
          ? t(`أفضل نتيجة: ${best}%`, `Best score: ${best}%`)
          : t(`آخر نتيجة: ${best}% — حاول مرة أخرى`, `Last score: ${best}% — try again`))
        : "";

      return el("div", { class: "qp-intro" },
        el("div", { class: "qp-head" },
          el("div", { class: "qp-title-wrap" },
            el("div", { class: "qp-title-row" },
              el("h3", { class: "qp-title", text: CA.pick(quiz.title) }),
              statusBadge()),
            (quiz.description && CA.pick(quiz.description)?.trim())
              ? el("p", { class: "muted small qp-desc", text: CA.pick(quiz.description) })
              : null),
          null),
        metaChips(),
        passText ? el("p", { class: `qp-last ${quiz.passed ? "is-pass" : "is-fail"}`, text: passText }) : null,
        hint ? el("p", { class: "muted tiny qp-hint", text: hint }) : null,
        el("div", { class: "qp-actions" },
          el("button", {
            class: "btn btn-primary", type: "button", disabled: startDisabled,
            onclick: (event) => start(event.currentTarget)
          }, icon(quiz.passed ? "refresh" : "play", 15), startLabel)));
    }

    function findQuestionIndex(id) { return quizQuestions().findIndex((q) => q.id === id); }

    function renderActive() {
      const qs = quizQuestions();
      const total = qs.length || 1;
      if (currentIndex < 0) currentIndex = 0;
      if (currentIndex > qs.length - 1) currentIndex = qs.length - 1;
      const question = qs[currentIndex];
      const isLast = currentIndex === qs.length - 1;

      const mapButtons = qs.map((q, index) => el("button", {
        class: `qmap-btn ${isAnswered(q) ? "answered" : ""} ${index === currentIndex ? "current" : ""}`,
        type: "button",
        "data-qmap": q.id,
        "aria-label": t(`السؤال ${index + 1}`, `Question ${index + 1}`),
        "aria-current": index === currentIndex ? "true" : null,
        text: String(index + 1),
        onclick: () => goTo(index)
      }));

      const progressBar = el("span", { "data-qp-bar": "1" });
      const progressText = el("span", { class: "qp-progress-count", "data-qp-count": "1" });
      const timerChip = (!attempt.untimed && Number(quiz.minutes || 0) > 0 || (!attempt.untimed && quiz.minutes === undefined))
        ? el("span", { class: "qp-timer" }, icon("clock", 14), el("b", { "data-qp-timer": "1", text: "--:--" }))
        : null;

      const navPrev = el("button", {
        class: "btn btn-ghost", type: "button", disabled: currentIndex === 0,
        onclick: () => goTo(currentIndex - 1)
      }, icon(arrowPrev(), 15), t("السابق", "Previous"));

      const navNext = el("button", {
        class: "btn btn-ghost", type: "button", disabled: isLast,
        onclick: () => goTo(currentIndex + 1)
      }, t("التالي", "Next"), icon(arrowNext(), 15));

      const submitBtn = el("button", {
        class: "btn btn-primary", type: "button",
        onclick: (event) => submit(false, event.currentTarget)
      }, icon("send", 15), t("تسليم الاختبار", "Submit quiz"));

      const wrap = el("div", { class: "qp-active" },
        el("div", { class: "qp-active-head" },
          el("div", { class: "qp-title-wrap" },
            el("span", { class: "kicker", text: t("اختبار الدرس", "Lesson quiz") }),
            el("h3", { class: "qp-title", text: CA.pick(quiz.title) })),
          timerChip),
        el("div", { class: "qp-progress" },
          el("div", { class: "qp-progress-row" },
            el("span", { class: "qp-progress-label", text: `${t("السؤال", "Question")} ${currentIndex + 1} ${t("من", "of")} ${qs.length}` }),
            progressText),
          el("div", { class: "qp-progress-track" }, el("div", { class: "qp-progress-fill", "data-qp-fill": "1", style: { width: "0%" } })),
          el("div", { class: "qp-map-wrap" },
            el("span", { class: "muted tiny", text: t("خريطة الأسئلة", "Question map") }),
            el("div", { class: "question-map qp-map" }, mapButtons))),
        el("div", { class: "qp-question-wrap" }, buildQuestion(question, currentIndex)),
        el("div", { class: "qp-nav" },
          el("div", { class: "row gap-sm wrap" }, navPrev, navNext),
          submitBtn));

      // Fill dynamic progress after mount (render() inserts wrap into container).
      queueMicrotask(() => { if (!destroyed && phase === "active") updateDynamicProgress(qs); });
      return wrap;
    }

    function updateDynamicProgress(qs) {
      const list = qs || quizQuestions();
      const total = list.length || 1;
      const answered = answeredCount();
      const countNode = container.querySelector("[data-qp-count]");
      if (countNode) countNode.textContent = `${answered} ${t("مُجابة", "answered")} / ${total}`;
      const fill = container.querySelector("[data-qp-fill]");
      if (fill) fill.style.width = `${Math.round(((currentIndex + 1) / total) * 100)}%`;
      container.querySelectorAll("[data-qmap]").forEach((btn) => {
        const q = list.find((item) => item.id === btn.dataset.qmap);
        if (!q) return;
        btn.classList.toggle("answered", isAnswered(q));
        btn.classList.toggle("current", q.id === list[currentIndex]?.id);
      });
    }

    function updateOptionState(question) {
      container.querySelectorAll(`[data-qid="${question.id}"] .option`).forEach((label) => {
        const input = label.querySelector("input");
        if (input) label.classList.toggle("selected", !!input.checked);
      });
      updateDynamicProgress();
    }

    function buildQuestion(question, index) {
      const card = el("article", { class: "question-card qp-question", "data-qid": question.id },
        el("span", { class: "question-count", text: `${t("سؤال", "Question")} ${index + 1} · ${question.points || 1} ${t("نقطة", "pt")}` }),
        el("h4", { class: "qp-prompt", text: CA.pick(question.prompt) }));
      if (question.code) card.append(el("pre", { class: "code-preview", dir: "ltr", text: question.code }));

      if (question.type === "mcq" || question.type === "tf") {
        const group = el("div", { class: "options qp-options", role: "radiogroup" });
        (question.options || []).forEach((option, optionIndex) => {
          const input = el("input", { type: "radio", name: `qp-${attempt.id}-${question.id}`, value: String(optionIndex) });
          input.checked = String(answers[question.id]) === String(optionIndex);
          const label = el("label", { class: `option ${input.checked ? "selected" : ""}` }, input, el("span", { text: CA.pick(option) }));
          input.addEventListener("change", () => {
            answers[question.id] = String(optionIndex);
            container.querySelectorAll(`[data-qid="${question.id}"] .option`).forEach((n) => n.classList.remove("selected"));
            label.classList.add("selected");
            scheduleSave();
            updateDynamicProgress();
          });
          group.append(label);
        });
        card.append(group);
      } else if (question.type === "multi") {
        const group = el("div", { class: "options qp-options", role: "group" });
        const current = new Set((Array.isArray(answers[question.id]) ? answers[question.id] : []).map(Number));
        (question.options || []).forEach((option, optionIndex) => {
          const input = el("input", { type: "checkbox", name: `qp-${attempt.id}-${question.id}-${optionIndex}`, value: String(optionIndex) });
          input.checked = current.has(optionIndex);
          const label = el("label", { class: `option ${input.checked ? "selected" : ""}` }, input, el("span", { text: CA.pick(option) }));
          input.addEventListener("change", () => {
            if (input.checked) current.add(optionIndex); else current.delete(optionIndex);
            answers[question.id] = [...current].sort((a, b) => a - b);
            label.classList.toggle("selected", input.checked);
            scheduleSave();
            updateDynamicProgress();
          });
          group.append(label);
        });
        card.append(el("p", { class: "muted tiny qp-hint", text: t("اختر كل الإجابات الصحيحة.", "Select all correct answers.") }), group);
      } else if (["short", "output", "complete"].includes(question.type)) {
        const input = el("input", {
          class: "input qp-text-input", type: "text", dir: "ltr",
          placeholder: t("اكتب الإجابة…", "Type your answer…"),
          "aria-label": t("إجابتك", "Your answer")
        });
        input.value = answers[question.id] ?? "";
        input.addEventListener("input", () => {
          answers[question.id] = input.value;
          scheduleSave();
          updateDynamicProgress();
        });
        card.append(input);
      } else if (question.type === "order") {
        const order = Array.isArray(answers[question.id])
          ? answers[question.id].map(Number)
          : (question.options || []).map((_, i) => i);
        answers[question.id] = order.slice();
        const list = el("div", { class: "order-list qp-order-list" });
        const drawOrder = () => {
          list.replaceChildren(...order.map((optionIndex, position) => el("div", { class: "order-item" },
            el("span", { class: "grip" }, icon("grip", 15)),
            el("b", { text: String(position + 1) }),
            el("span", { class: "qp-order-text", text: CA.pick(question.options?.[optionIndex] ?? optionIndex) }),
            el("span", { class: "order-actions" },
              el("button", {
                type: "button", "aria-label": t("أعلى", "Move up"), disabled: position === 0,
                onclick: () => {
                  [order[position - 1], order[position]] = [order[position], order[position - 1]];
                  answers[question.id] = order.slice();
                  drawOrder(); scheduleSave(); updateDynamicProgress();
                }
              }, "↑"),
              el("button", {
                type: "button", "aria-label": t("أسفل", "Move down"), disabled: position === order.length - 1,
                onclick: () => {
                  [order[position + 1], order[position]] = [order[position], order[position + 1]];
                  answers[question.id] = order.slice();
                  drawOrder(); scheduleSave(); updateDynamicProgress();
                }
              }, "↓")))));
        };
        drawOrder();
        card.append(el("p", { class: "muted tiny qp-hint", text: t("رتّب الخطوات بالترتيب الصحيح.", "Arrange the steps in the correct order.") }), list);
      } else {
        const input = el("input", { class: "input qp-text-input", type: "text", dir: "ltr", "aria-label": t("إجابتك", "Your answer") });
        input.value = answers[question.id] ?? "";
        input.addEventListener("input", () => { answers[question.id] = input.value; scheduleSave(); updateDynamicProgress(); });
        card.append(input);
      }
      return card;
    }

    function goTo(index) {
      const qs = quizQuestions();
      if (index < 0 || index >= qs.length) return;
      currentIndex = index;
      persistAnswers();
      render();
    }

    function answerLabel(question, value) {
      if (value === undefined || value === null || value === "") return t("لم تُجب", "No answer");
      const opts = question.options || [];
      if (question.type === "order") {
        return (Array.isArray(value) ? value : []).map((v) => CA.pick(opts[Number(v)] ?? v)).join(" ← ");
      }
      if (question.type === "multi") {
        const list = Array.isArray(value) ? value : [value];
        return list.length ? list.map((v) => CA.pick(opts[Number(v)] ?? v)).join("، ") : t("لم تُجب", "No answer");
      }
      if (question.type === "mcq" || question.type === "tf") {
        return CA.pick(opts[Number(value)] ?? value);
      }
      if (Array.isArray(value)) return value.join(" / ");
      return String(value);
    }

    function renderReview() {
      if (!result.reviewAvailable || !Array.isArray(result.results)) {
        return el("div", { class: "qp-review-unavailable" },
          icon("eyeOff", 16),
          el("span", { text: t("المراجعة غير متاحة حسب إعدادات هذا الاختبار.", "Review is unavailable according to this quiz's settings.") }));
      }
      const questions = result.quiz?.questions || [];
      return el("div", { class: "qp-review" },
        el("div", { class: "qp-review-head" },
          el("h4", { text: t("مراجعة الإجابات والشرح", "Answers & explanations") }),
          el("span", { class: "muted small", text: `${result.results.filter((r) => r.correct).length}/${result.results.length} ${t("صحيحة", "correct")}` })),
        ...result.results.map((row, index) => {
          const question = questions.find((q) => q.id === row.questionId) || { prompt: "", options: [], type: "short" };
          return el("div", { class: `answer-row ${row.correct ? "is-correct" : "is-wrong"}` },
            el("span", { class: `answer-mark ${row.correct ? "ok" : "bad"}` }, icon(row.correct ? "check" : "close", 13)),
            el("div", { class: "answer-copy" },
              el("strong", { text: `${index + 1}. ${CA.pick(question.prompt)}` }),
              el("p", null, t("إجابتك: ", "Your answer: "), el("span", { class: row.correct ? "right" : "given", text: answerLabel(question, row.given) })),
              !row.correct ? el("p", null, t("الإجابة الصحيحة: ", "Correct answer: "), el("span", { class: "right", text: answerLabel(question, row.answer) })) : null,
              row.explanation && CA.pick(row.explanation)?.trim() ? el("p", { class: "qp-explanation", text: CA.pick(row.explanation) }) : null));
        }));
    }

    function renderResult() {
      const pct = Number(result.percentage ?? 0);
      const passed = !!result.passed;
      const nextAction = passed ? options.nextAction?.(result) : null;
      const actions = el("div", { class: "qp-result-actions" });

      if (passed && nextAction) {
        if (nextAction.href) {
          actions.append(el("a", { class: "btn btn-primary btn-lg qp-next-btn", href: nextAction.href }, el("span", { text: nextAction.label }), icon(nextAction.icon || arrowNext(), 16)));
        } else {
          actions.append(el("button", { class: "btn btn-primary btn-lg qp-next-btn", type: "button", onclick: nextAction.onClick }, icon(nextAction.icon || "check", 16), el("span", { text: nextAction.label })));
        }
      }
      if (!passed) {
        if (result.canRetry) {
          actions.append(el("button", {
            class: "btn btn-primary", type: "button",
            onclick: (event) => start(event.currentTarget)
          }, icon("refresh", 15), t("إعادة المحاولة", "Try again")));
        } else {
          actions.append(el("span", { class: "badge badge-danger", text: t("استُهلكت المحاولات المسموحة", "No attempts remaining") }));
        }
        if (options.backAction) actions.append(el("a", { class: "btn btn-ghost", href: options.backAction.href }, icon("arrowRight", 15), options.backAction.label));
      }

      const iconWrap = el("div", { class: `qp-result-icon ${passed ? "is-pass ca-celebrate" : "is-fail"}` }, icon(passed ? "checkCircle" : "alert", 38));

      const head = passed
        ? el("div", { class: "qp-result-copy ca-success-pulse" },
          el("span", { class: "kicker", text: t("نتيجة الاختبار", "Quiz result") }),
          el("h3", { class: "qp-result-title is-pass", text: CA.pick(PASS_MESSAGE) }),
          el("p", { class: "muted small", text: t(`حصلت على ${pct}% (درجة النجاح ${result.passScore}%).`, `You scored ${pct}% (pass mark ${result.passScore}%).`) }))
        : el("div", { class: "qp-result-copy" },
          el("span", { class: "kicker", text: t("نتيجة الاختبار", "Quiz result") }),
          el("h3", { class: "qp-result-title is-fail", text: t("لم تجتز الاختبار بعد", "Not passed yet") }),
          el("p", { class: "muted small", text: t(`حصلت على ${pct}% ودرجة النجاح ${result.passScore}%. راجع الشرح ثم أعد المحاولة.`, `You scored ${pct}% and the pass mark is ${result.passScore}%. Review the explanations, then try again.`) }));

      const stats = el("div", { class: "qp-result-stats" },
        el("div", { class: "qp-result-score" },
          el("strong", { text: `${pct}%` }),
          el("span", { text: t("النتيجة", "Score") })),
        el("div", null,
          el("strong", { text: `${result.attempt?.score ?? 0}/${result.attempt?.total ?? 0}` }),
          el("span", { text: t("نقاط", "points") })),
        el("div", null,
          el("strong", { text: `${result.passScore}%` }),
          el("span", { text: t("درجة النجاح", "pass mark") })));

      return el("div", { class: `qp-result ${passed ? "is-pass" : "is-fail"}`, role: "status", "aria-live": "polite" },
        el("div", { class: "qp-result-head" }, iconWrap, head),
        stats,
        actions.childElementCount ? actions : null,
        el("div", { class: "qp-result-review" }, renderReview()));
    }

    load();

    return {
      destroy,
      reload: load,
      getQuiz: () => quiz
    };
  }

  return { mount, PASS_MESSAGE };
})();
