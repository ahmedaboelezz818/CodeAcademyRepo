/* Lesson player, inline lesson quizzes and personal notes.
   Flow: lesson content -> "تم إكمال الدرس" (content completion) -> the lesson's
   own inline quiz(zes) -> persisted pass -> unlocked next lesson. */
CA.pages = CA.pages || {};

CA.pages.lesson = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  function renderLocked(view, error) {
    const courseId = error.courseId || "";
    const courseRef = error.courseTitle ? CA.pick(error.courseTitle) : t("الكورس", "Course");
    const blockingTitle = error.blockingLessonTitle ? CA.pick(error.blockingLessonTitle) : "";
    const nextId = error.nextUnlockedLessonId;
    const nextTitle = error.nextUnlockedLessonTitle ? CA.pick(error.nextUnlockedLessonTitle) : "";
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        back: { href: courseId ? `#/courses/${courseId}` : "#/courses", label: courseRef },
        kicker: t("الدرس", "Lesson"),
        title: error.lessonTitle ? CA.pick(error.lessonTitle) : t("درس مغلق", "Locked lesson")
      }),
      el("section", { class: "card state locked-state" },
        el("div", { class: "state-icon danger" }, icon("lock", 32)),
        el("h3", { text: t("هذا الدرس مغلق حاليًا", "This lesson is locked") }),
        el("p", {
          text: blockingTitle
            ? t(`أكمل الدرس السابق «${blockingTitle}» واجتز اختباره (إن وُجد) لفتح هذا الدرس.`, `Complete the previous lesson "${blockingTitle}" and pass its quiz (if any) to unlock this lesson.`)
            : t("أكمل الدروس السابقة واجتز اختباراتها لفتح هذا الدرس.", "Complete the earlier lessons and pass their quizzes to unlock this lesson.")
        }),
        el("div", { class: "row gap-sm wrap", style: { justifyContent: "center" } },
          nextId ? el("a", { class: "btn btn-primary", href: `#/lessons/${nextId}` }, icon("play", 15), t(`الانتقال إلى الدرس المتاح: ${nextTitle}`, `Go to unlocked lesson: ${nextTitle}`)) : null,
          courseId ? el("a", { class: "btn btn-ghost", href: `#/courses/${courseId}` }, icon("book", 15), t("العودة إلى الكورس", "Back to course")) : null))));
  }

  async function render(view, { params, onLeave }) {
    let data;
    try {
      data = await CA.api.getLesson(params[0]);
    } catch (error) {
      if (error?.message === "LESSON_LOCKED") { renderLocked(view, error); return; }
      throw error;
    }
    const { lesson, course } = data;
    const lessonTitle = CA.pick(lesson.title);
    const cleanups = [];
    const players = [];
    const register = (fn) => { if (typeof fn === "function") cleanups.push(fn); };
    onLeave?.(() => {
      for (const player of players.splice(0)) {
        try { player.destroy(); } catch (error) { console.warn("Quiz cleanup failed", error); }
      }
      for (const fn of cleanups.splice(0)) {
        try { fn(); } catch (error) { console.warn("Lesson cleanup failed", error); }
      }
    });

    /* ------------------------------------------------------------------ notes */
    let noteValue = data.note ? CA.pick(data.note.body) : "";
    const noteStatus = el("small", { class: "muted" });
    const noteArea = el("textarea", { class: "input", rows: "5", placeholder: t("اكتب ملاحظاتك عن الدرس هنا…", "Write your notes about this lesson here…") });
    noteArea.value = noteValue;

    async function saveNote(silent = false) {
      try {
        await CA.api.saveNote(lesson.id, noteArea.value);
        noteStatus.textContent = t("تم الحفظ", "Saved");
        if (!silent) CA.ui.toast(t("تم حفظ الملاحظة", "Note saved"));
      } catch (error) {
        noteStatus.textContent = "";
        if (!silent) CA.ui.toast(CA.ui.errorText(error.message), "error");
      }
    }

    const autosave = CA.util.debounce(() => { noteStatus.textContent = t("جارٍ الحفظ…", "Saving…"); saveNote(true); }, 900);
    noteArea.addEventListener("input", autosave);
    register(() => autosave.cancel());

    /* -------------------------------------------------------------- completion */
    const completeBox = el("div", { class: "complete-box", id: "lesson-complete-box" });
    const outlineHost = el("div", { class: "outline" });
    const navHost = el("div", { class: "lesson-nav" });
    const quizSection = el("section", { class: "lesson-quiz-section", id: "lesson-quizzes", "aria-label": t("اختبار الدرس", "Lesson quiz") });
    const quizSectionHost = el("div", { class: "stack-lg" });
    quizSection.append(quizSectionHost);
    let quizMounted = false;
    let showQuiz = !!data.contentCompleted && (data.quizzes || []).length > 0;
    quizSection.hidden = !showQuiz;

    function scrollToQuizzes() {
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      quizSection.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }

    function quizTitleFor(quiz) {
      return CA.pick(quiz.title);
    }

    function mountQuizzes() {
      if (quizMounted) return;
      quizMounted = true;
      const quizzes = data.quizzes || [];
      if (!quizzes.length) { quizSection.hidden = true; return; }
      quizSectionHost.replaceChildren();
      quizSection.hidden = false;
      quizzes.forEach((quiz, index) => {
        const card = el("article", { class: "card lesson-quiz-card", "data-quiz-card": quiz.id },
          quizzes.length > 1
            ? el("div", { class: "lesson-quiz-order" }, icon("clipboard", 14), el("span", { text: t(`اختبار ${index + 1} من ${quizzes.length}`, `Quiz ${index + 1} of ${quizzes.length}`) }))
            : null,
          el("div", { class: "quiz-mount" }));
        const mountNode = card.querySelector(".quiz-mount");
        const player = CA.quizPlayer.mount(mountNode, {
          quiz,
          variant: "inline",
          onPassed: async (result) => {
            await refreshState();
        await tryIssueCertificateIfComplete();
            syncCompleteBox(result);
            if (result.lessonPassed) CA.ui.toast(t("تم اجتياز الدرس وفتح الدرس التالي", "Lesson passed and next lesson unlocked"));
          },
          nextAction: (result) => nextActionFor(quiz, result)
        });
        players.push(player);
        quizSectionHost.append(card);
      });
    }

    function nextActionFor(quiz, result) {
      if (result.nextLesson) {
        return {
          label: t("الانتقال إلى الدرس التالي", "Go to the next lesson"),
          icon: CA.i18n.isAr() ? "arrowLeft" : "arrowRight",
          href: `#/lessons/${result.nextLesson.id}`
        };
      }
      if (!result.lessonPassed) {
        return {
          label: t("متابعة الاختبار التالي", "Continue to the next quiz"),
          icon: "clipboard",
          onClick: () => focusNextPendingQuiz(quiz.id)
        };
      }
      return {
        label: t("العودة إلى الكورس", "Back to course"),
        icon: "book",
        href: `#/courses/${course.id}`
      };
    }

    function focusNextPendingQuiz(passedQuizId) {
      const remaining = (data.quizzes || []).find((q) => q.id !== passedQuizId && !q.passed);
      const targetId = remaining?.id || passedQuizId;
      const card = view.querySelector(`[data-quiz-card="${targetId}"]`);
      if (card) {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        card.classList.add("ca-success-pulse");
        setTimeout(() => card.classList.remove("ca-success-pulse"), 900);
      }
    }

    function syncCompleteBox(result) {
      if (!result) { renderCompleteBox(); return; }
      if (result.passed) { renderCompleteBox(); return; }
      renderCompleteBox();
    }

    function renderCompleteBox() {
      const contentDone = !!data.contentCompleted;
      const lessonPassed = !!data.lessonPassed;
      const quizzes = data.quizzes || [];
      const required = quizzes.filter((q) => q.isRequired !== false);
      const pendingRequired = required.filter((q) => !q.passed);
      const passedAllQuizzes = quizzes.length > 0 && quizzes.every((q) => q.passed);

      let title;
      let subtitle;
      let badge;
      let iconName = "flag";
      let boxClass = "complete-box";
      if (lessonPassed) {
        title = t("تم إكمال الدرس واجتياز اختباره", "Lesson completed and quiz passed");
        subtitle = t("يمكنك الانتقال إلى الدرس التالي المتاح.", "You can move on to the next unlocked lesson.");
        badge = el("span", { class: "badge badge-success" }, icon("checkCircle", 13), t("مكتمل", "Completed"));
        iconName = "checkCircle";
        boxClass += " is-passed";
      } else if (contentDone && quizzes.length) {
        title = t("أكملت محتوى الدرس", "Lesson content completed");
        subtitle = pendingRequired.length
          ? t("أجب عن اختبار الدرس أدناه واجتزه لفتح الدرس التالي.", "Take and pass the lesson quiz below to unlock the next lesson.")
          : t("أكمل اختبار الدرس أدناه لفتح الدرس التالي.", "Complete the lesson quiz below to unlock the next lesson.");
        badge = el("span", { class: "badge badge-gold" }, icon("clipboard", 13), t("بانتظار الاختبار", "Quiz pending"));
        iconName = "clipboard";
        boxClass += " is-pending";
      } else if (contentDone) {
        title = t("تم إكمال الدرس", "Lesson completed");
        subtitle = t("سيُفتح الدرس التالي تلقائيًا.", "The next lesson unlocks automatically.");
        badge = el("span", { class: "badge badge-success" }, icon("checkCircle", 13), t("مكتمل", "Completed"));
        iconName = "checkCircle";
        boxClass += " is-passed";
      } else {
        title = t("أكملت قراءة الدرس؟", "Finished the lesson content?");
        subtitle = t("اضغط «تم إكمال الدرس» لتسجيل إكمال المحتوى، ثم يظهر اختبار الدرس إن وُجد.", "Press \"Mark lesson complete\" to record content completion; the lesson quiz appears next if one exists.");
        badge = null;
        iconName = "flag";
      }

      const actions = el("div", { class: "row gap-sm wrap" });
      actions.append(el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => saveNote() }, icon("save", 14), t("حفظ الملاحظة", "Save note")));
      if (!contentDone) {
        actions.append(el("button", {
          class: "btn btn-primary", type: "button",
          onclick: (event) => complete(event.currentTarget)
        }, icon("checkCircle", 16), t("تم إكمال الدرس", "Mark lesson complete")));
      } else if (quizzes.length && !passedAllQuizzes) {
        actions.append(el("button", {
          class: "btn btn-primary btn-sm", type: "button",
          onclick: () => scrollToQuizzes()
        }, icon("clipboard", 14), t("الانتقال إلى اختبار الدرس", "Go to lesson quiz")));
      } else if (data.next) {
        actions.append(el("a", { class: "btn btn-primary", href: `#/lessons/${data.next.id}` }, el("span", { text: t("الدرس التالي", "Next lesson") }), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 15)));
      }

      completeBox.className = boxClass;
      completeBox.replaceChildren(
        el("div", { class: "complete-copy" },
          el("span", { class: `state-icon ${lessonPassed ? "" : contentDone ? "gold" : "danger"}`, style: { width: "40px", height: "40px", borderRadius: "11px", flex: "none" } }, icon(iconName, 19)),
          el("div", null,
            el("div", { class: "row gap-sm wrap" },
              el("strong", { class: "small", text: title }),
              badge),
            el("p", { class: "muted tiny", style: { marginBlockStart: "3px" }, text: subtitle }))),
        actions);
    }

    async function tryIssueCertificateIfComplete() {
      try {
        const courseNow = await CA.api.getCourse(data.course.id);
        const computedModules = Array.isArray(courseNow?.instructions) ? courseNow.instructions : (Array.isArray(courseNow?.modules) ? courseNow.modules : []);
        const lessons = computedModules.flatMap(m => m.lessons || []) || [];
        const allDone = lessons.length > 0 && lessons.every(l => l.done);
        if (!allDone) return null;
        const client = window.CA?.supabase?.get?.();
        if (client && typeof client.rpc === 'function') {
          const { data: cert, error } = await client.rpc('issue_certificate', { p_course_id: Number(data.course.id) });
          if (!error && cert) {
            CA.ui.toast(CA.t('تم إصدار شهادتك بنجاح! اعرضها من صفحة شهاداتي.', 'Certificate issued! View it in My Certificates.'), 'success');
            return cert;
          }
        }
        const cert = await CA.api.issueCertificate(data.course.id);
        if (cert) CA.ui.toast(CA.t('تم إصدار شهادتك بنجاح! اعرضها من صفحة شهاداتي.', 'Certificate issued! View it in My Certificates.'), 'success');
        return cert;
      } catch (_) { return null; }
    }

    async function complete(button) {
      if (button) { button.disabled = true; button.classList.add("is-busy"); }
      try {
        const result = await CA.api.completeLesson(lesson.id);
        if (result.already) CA.ui.toast(t("محتوى الدرس مكتمل بالفعل", "Lesson content already completed"), "info");
        else CA.ui.toast(t(result.xpGained ? `أحسنت! +${result.xpGained} XP` : "تم تسجيل إكمال الدرس", result.xpGained ? `Well done! +${result.xpGained} XP` : "Lesson marked complete"));
        await refreshState();
        showQuiz = (data.quizzes || []).length > 0;
        if (showQuiz) {
          quizSection.hidden = false;
          mountQuizzes();
          if (result.quizPending) {
            quizSection.classList.add("ca-success-pulse");
            setTimeout(() => quizSection.classList.remove("ca-success-pulse"), 900);
            setTimeout(scrollToQuizzes, 180);
          }
        }
      } catch (error) {
        if (button) { button.disabled = false; button.classList.remove("is-busy"); }
        CA.ui.toast(CA.ui.errorText(error.message), "error");
      }
    }

    /* ------------------------------------------------------------------ video */
    const sections = [];
    const articleSections = [];
    let videoSection = null;

    if (lesson.videoUrl) {
      const player = CA.video
        ? CA.video.createPlayer(lesson.videoUrl, lesson.videoType || "auto", { title: lessonTitle })
        : legacyVideo(lesson.videoUrl, lessonTitle);
      videoSection = el("section", { class: "lesson-section lesson-media", id: "lesson-video", "data-lesson-section": "video" },
        sectionLabel(t("فيديو الدرس", "Lesson video"), "play"),
        player);
    } else if (lesson.type === "video") {
      videoSection = el("section", { class: "lesson-section lesson-media", id: "lesson-video", "data-lesson-section": "video" },
        sectionLabel(t("فيديو الدرس", "Lesson video"), "play"),
        el("div", { class: "video-empty" }, icon("play", 16), el("span", { text: t("لم يُضف فيديو لهذا الدرس بعد.", "No video has been added to this lesson yet.") })));
    }
    if (videoSection) { sections.push(videoSection); articleSections.push(videoSection); }

    function legacyVideo(url, title) {
      const embed = CA.util.youTubeEmbed(url);
      if (embed) return el("div", { class: "video-frame" }, el("iframe", { src: embed, title, allow: "accelerometer; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true, loading: "lazy" }));
      const safe = CA.util.safeUrl(url);
      return el("div", { class: "video-empty" },
        icon("alert", 16),
        el("span", { text: t("تعذر تشغيل هذا الرابط في المشغل الموحد.", "This link could not be opened in the unified player.") }),
        safe ? el("a", { class: "btn btn-ghost btn-sm", href: safe, target: "_blank", rel: "noopener noreferrer" }, icon("external", 13), t("فتح الرابط", "Open link")) : null);
    }

    /* --------------------------------------------------------------- rich content */
    const contentSource = CA.pick(lesson.content);
    const contentNode = CA.util.richText(contentSource, { lessonId: lesson.id });
    const contentSection = contentSource && contentSource.trim()
      ? el("section", { class: "lesson-section", id: "lesson-content", "data-lesson-section": "content" },
        sectionLabel(t("شرح الدرس", "Lesson content"), "book"),
        contentNode)
      : null;
    if (contentSection) { sections.push(contentSection); articleSections.push(contentSection); }

    /* --------------------------------------------------------------- code example */
    const lessonCode = lesson.code || lesson.starterCode;
    let codeSection = null;
    if (lessonCode && !String(contentSource).includes(":::code")) {
      const lang = CA.code ? CA.code.normalizeLang(course.language || "javascript") : "javascript";
      const codeNode = CA.code
        ? CA.code.createBlock({
          code: lessonCode,
          lang,
          filename: CA.code.defaultFile(lang),
          animate: true,
          autoStart: true,
          runnable: true
        })
        : el("div", { class: "code-block" },
          el("div", { class: "code-head" }, el("span", { text: lang }), el("button", {
            class: "btn btn-ghost btn-sm", type: "button",
            onclick: async () => {
              try { await CA.util.copy(lessonCode); CA.ui.toast(t("تم نسخ الكود", "Code copied")); }
              catch { CA.ui.toast(t("تعذر النسخ", "Could not copy"), "error"); }
            }
          }, icon("copy", 13), t("نسخ", "Copy"))),
          el("pre", { dir: "ltr" }, el("code", { text: lessonCode })));

      codeSection = el("section", { class: "lesson-section", id: "lesson-code", "data-lesson-section": "code" },
        sectionLabel(t("مثال الكود", "Code example"), "terminal"),
        el("p", { class: "muted tiny", style: { marginBlockEnd: "6px" }, text: t(
          "يُكتب المثال أمامك. يمكنك إيقاف الكتابة أو إعادتها أو نسخ الكود، ثم فتحه في معمل الأكواد الآمن.",
          "The example types itself. Pause, replay, copy it, or open it in the safe code lab."
        ) }),
        codeNode);
      sections.push(codeSection); articleSections.push(codeSection);
    }

    /* ------------------------------------------------------- lesson attachments */
    let attachmentsSection = null;
    if (CA.attachments?.studentPanel) {
      attachmentsSection = el("div", { class: "lesson-attachments", id: "lesson-attachments", "data-lesson-section": "attachments" },
        CA.attachments.studentPanel({
          target: { courseId: course.id, lessonId: lesson.id },
          label: t("مرفقات الدرس", "Lesson attachments"),
          iconName: "folder",
          emptyText: t("لا توجد مرفقات لهذا الدرس حاليًا.", "There are no attachments for this lesson yet.")
        }));
      sections.push(attachmentsSection);
    }

    /* ------------------------------------------------------------------- notes */
    const notesSection = el("section", { class: "lesson-section lesson-notes", id: "lesson-notes", "data-lesson-section": "notes" },
      sectionLabel(t("دفتر التعلّم", "Learning notebook"), "notebook"),
      el("div", { class: "lesson-notes-box" },
        el("div", { class: "lesson-notes-head" },
          el("span", { class: "muted tiny", text: t("تُحفظ الملاحظات تلقائيًا بعد التوقف عن الكتابة.", "Notes save automatically when you stop typing.") }),
          noteStatus),
        noteArea));
    sections.push(notesSection);

    /* ------------------------------------------------------------- outline / nav */
    function renderOutline() {
      const modules = data.outline || [];
      outlineHost.replaceChildren(...modules.map((module) => el("div", { class: "outline-module" },
        el("strong", { class: "outline-module-title", text: CA.pick(module.title) }),
        ...module.lessons.map((item) => {
          const active = item.id === lesson.id;
          const cls = `outline-link ${active ? "active" : ""} ${item.done ? "done" : ""} ${item.unlocked ? "" : "locked"}`;
          const inner = [
            icon(item.done ? "checkCircle" : !item.unlocked ? "lock" : item.quizPending ? "clipboard" : "play", 13),
            el("span", { class: "clamp-1", text: CA.pick(item.title) }),
            item.hasQuiz && !item.done ? el("span", { class: "outline-dot", title: t("يتضمن اختبارًا", "Includes a quiz"), "aria-label": t("يتضمن اختبارًا", "Includes a quiz") }) : null
          ];
          return item.unlocked
            ? el("a", { class: cls, href: `#/lessons/${item.id}`, "aria-current": active ? "page" : null }, inner)
            : el("span", { class: cls, "aria-disabled": "true" }, inner);
        }))));
    }

    function renderNav() {
      const prev = data.prev;
      const next = data.next;
      const nextMeta = data.nextLessonMeta;
      const arrowBack = CA.i18n.isAr() ? "arrowRight" : "arrowLeft";
      const arrowFwd = CA.i18n.isAr() ? "arrowLeft" : "arrowRight";
      const items = [];

      items.push(prev
        ? el("a", { class: "lesson-nav-card prev is-open", href: `#/lessons/${prev.id}` },
          icon(arrowBack, 16),
          el("span", { class: "lesson-nav-copy" },
            el("span", { class: "lesson-nav-kicker", text: t("الدرس السابق", "Previous lesson") }),
            el("strong", { class: "lesson-nav-title", text: CA.pick(prev.title) })))
        : el("span", { class: "lesson-nav-card prev is-disabled", "aria-disabled": "true" },
          el("span", { class: "lesson-nav-copy" },
            el("span", { class: "lesson-nav-kicker", text: t("الدرس السابق", "Previous lesson") }),
            el("strong", { class: "lesson-nav-title", text: t("بداية المسار", "Start of the path") }))));

      if (next) {
        items.push(el("a", { class: "lesson-nav-card next is-open", href: `#/lessons/${next.id}` },
          el("span", { class: "lesson-nav-copy" },
            el("span", { class: "lesson-nav-kicker", text: t("الدرس التالي", "Next lesson") }),
            el("strong", { class: "lesson-nav-title", text: CA.pick(next.title) }),
            el("span", { class: "lesson-nav-state is-available" }, icon("checkCircle", 12), t("متاح الآن", "Available now"))),
          icon(arrowFwd, 16)));
      } else if (data.lessonPassed) {
        items.push(el("a", { class: "lesson-nav-card next is-done", href: `#/courses/${course.id}` },
          el("span", { class: "lesson-nav-copy" },
            el("span", { class: "lesson-nav-kicker", text: t("اكتمل المسار", "Path complete") }),
            el("strong", { class: "lesson-nav-title", text: t("أنهيت الكورس 🎉", "Course finished 🎉") }),
            el("span", { class: "lesson-nav-state is-complete" }, icon("checkCircle", 12), t("مكتمل", "Completed"))),
          icon(arrowFwd, 16)));
      } else if (nextMeta) {
        const unlocked = !!nextMeta.unlocked;
        if (unlocked) {
          items.push(el("a", { class: "lesson-nav-card next is-open", href: `#/lessons/${nextMeta.id}` },
            el("span", { class: "lesson-nav-copy" },
              el("span", { class: "lesson-nav-kicker", text: t("الدرس التالي", "Next lesson") }),
              el("strong", { class: "lesson-nav-title", text: CA.pick(nextMeta.title) }),
              el("span", { class: "lesson-nav-state is-available" }, icon("checkCircle", 12), t("متاح الآن", "Available now"))),
            icon(arrowFwd, 16)));
        } else {
          items.push(el("span", { class: "lesson-nav-card next is-locked", "aria-disabled": "true" },
            el("span", { class: "lesson-nav-copy" },
              el("span", { class: "lesson-nav-kicker", text: t("الدرس التالي", "Next lesson") }),
              el("strong", { class: "lesson-nav-title", text: CA.pick(nextMeta.title) }),
              el("span", { class: "lesson-nav-state is-locked" }, icon("lock", 12), t("مقفل — يُفتح بعد اجتياز الاختبار", "Locked — unlocks after passing the quiz")))));
        }
      } else {
        items.push(el("span", { class: "lesson-nav-card next is-disabled", "aria-disabled": "true" },
          el("span", { class: "lesson-nav-copy" },
            el("span", { class: "lesson-nav-kicker", text: t("الدرس التالي", "Next lesson") }),
            el("strong", { class: "lesson-nav-title", text: t("نهاية الكورس", "End of course") }))));
      }
      navHost.replaceChildren(...items);
    }

    const unitProgress = data.moduleProgress || { completed: 0, total: 0, progress: 0 };
    const initialUnitPct = Number(unitProgress.progress) || 0;
    const unitProgressBadge = el("span", { class: "badge badge-soft", text: `${initialUnitPct}%` });
    const unitProgressFill = el("span", { style: { width: `${initialUnitPct}%` } });
    const unitProgressMeta = el("span", { class: "lesson-progress-meta" });
    const courseProgressBadge = el("span", { class: "lesson-course-pct", text: `${Number(course.progress) || 0}%` });
    const courseProgressFill = el("span", { style: { width: `${Number(course.progress) || 0}%` } });
    const sideStatusValue = el("span");

    function renderSide() {
      const unitP = data.moduleProgress || {};
      const cardData = data.course || {};
      const unitPct = Number(unitP.progress) || 0;
      const coursePct = Number(cardData.progress) || 0;
      unitProgressBadge.textContent = `${unitPct}%`;
      unitProgressFill.style.width = `${unitPct}%`;
      unitProgressMeta.textContent = `${unitP.completed ?? 0}/${unitP.total ?? 0} ${t("دروس مكتملة", "lessons done")}`;
      courseProgressBadge.textContent = `${coursePct}%`;
      courseProgressFill.style.width = `${coursePct}%`;
      if (stripFill) stripFill.style.width = `${unitPct}%`;
      if (stripPct) stripPct.textContent = `${unitPct}%`;
      if (stripTrack) stripTrack.setAttribute("aria-valuenow", String(unitPct));
      const statusLabel = data.lessonPassed
        ? t("مكتمل واجتاز الاختبار", "Completed & passed")
        : data.contentCompleted
          ? t("المحتوى مكتمل — بانتظار الاختبار", "Content complete — quiz pending")
          : t("قيد التعلّم", "In progress");
      sideStatusValue.textContent = statusLabel;
    }

    async function refreshState() {
      try {
        const fresh = await CA.api.getLesson(lesson.id);
        data = { ...data, ...fresh, note: data.note };
      } catch (error) {
        if (error?.message !== "LESSON_LOCKED" && error?.message !== "NOT_FOUND") {
          console.warn("Lesson state refresh failed", error);
        }
      }
      renderCompleteBox();
      renderOutline();
      renderNav();
      renderSide();
      renderFalseIntroHint();
    }

    function renderFalseIntroHint() {
      // Keep the page subtitle in sync when unit/course progress changes.
      const subtitleNode = view.querySelector(".page-head p");
      if (subtitleNode && data.course) {
        const unitPct = Number(data.moduleProgress?.progress) || 0;
        subtitleNode.textContent = `${lesson.minutes} ${t("دقيقة", "minutes")} · ${CA.pick(data.module.title)} · ${unitPct}% ${t("من الوحدة", "of unit")}`;
      }
    }

    const sideProgressCard = el("section", { class: "card lesson-progress-card" },
      el("div", { class: "lesson-progress-block" },
        el("div", { class: "row between gap-sm" },
          el("span", { class: "lesson-progress-label" }, icon("target", 14), t("تقدمك في الوحدة", "Unit progress")),
          unitProgressBadge),
        el("div", { class: "progress" }, unitProgressFill),
        el("div", { class: "lesson-progress-row" },
          unitProgressMeta,
          el("span", { class: "lesson-status-inline" }, el("span", { class: "muted", text: t("الحالة", "Status") }), sideStatusValue))),
      el("div", { class: "lesson-progress-block is-secondary" },
        el("div", { class: "row between gap-sm" },
          el("span", { class: "lesson-progress-label" }, icon("book", 14), t("تقدم الكورس", "Course progress")),
          courseProgressBadge),
        el("div", { class: "progress progress-sm" }, courseProgressFill)),
      el("div", { class: "lesson-progress-row is-meta" },
        el("span", { class: "muted", text: t("المدة", "Duration") }),
        el("span", { text: `${lesson.minutes} ${t("دقيقة", "min")}` })));

    const outlineCard = el("section", { class: "card lesson-outline-card" },
      el("div", { class: "row between gap-sm lesson-outline-head" },
        el("strong", { class: "lesson-side-title" }, icon("list", 14), t("محتوى الكورس", "Course outline")),
        el("a", { class: "text-link", href: `#/courses/${course.id}`, text: t("التفاصيل", "Details") })),
      outlineHost);

    const outline = el("aside", { class: "lesson-side" }, sideProgressCard, outlineCard);

    /* --------------------------------------------------------- reading progress */
    const readPercent = el("b", { text: "0%" });
    const readbar = el("div", {
      class: "lesson-readbar reveal-safe",
      role: "group",
      "aria-label": t("تقدم القراءة في الدرس", "Lesson reading progress")
    },
      el("span", { text: t("تقدم القراءة", "Reading progress") }),
      el("span", { class: "track" }, el("i")),
      readPercent);

    /* ----------------------------------------------------------- section anchors */
    const anchorInfo = [];
    if (videoSection) anchorInfo.push(["lesson-video", t("الفيديو", "Video"), "play"]);
    if (contentSection) anchorInfo.push(["lesson-content", t("الشرح", "Content"), "book"]);
    if (codeSection) anchorInfo.push(["lesson-code", t("الكود", "Code"), "terminal"]);
    if (attachmentsSection) anchorInfo.push(["lesson-attachments", t("المرفقات", "Files"), "folder"]);
    if ((data.quizzes || []).length) anchorInfo.push(["lesson-quizzes", t("الاختبار", "Quiz"), "clipboard"]);
    anchorInfo.push(["lesson-notes", t("ملاحظاتي", "Notes"), "notebook"]);

    const anchors = el("nav", { class: "lesson-anchors", "aria-label": t("أقسام الدرس", "Lesson sections") });
    const anchorButtons = new Map();
    for (const [id, label, iconName] of anchorInfo) {
      const button = el("button", {
        class: "lesson-anchor",
        type: "button",
        "data-target": id,
        onclick: () => {
          const target = view.querySelector(`#${id}`);
          if (target?.hidden) return;
          const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
          target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        }
      }, icon(iconName, 13), el("span", { text: label }));
      anchorButtons.set(id, button);
      anchors.append(button);
    }

    const article = el("article", { class: "lesson-content", id: "lesson-article" }, ...articleSections);

    const unitPctValue = Number(unitProgress.progress) || 0;
    const stripFill = el("span", { style: { width: `${unitPctValue}%` } });
    const stripPct = el("b", { text: `${unitPctValue}%` });
    const unitLabel = `${t("الوحدة", "Unit")} ${data.module.number ?? ""}`.trim() + " · " + CA.pick(data.module.title);
    const stripTrack = el("span", {
      class: "track",
      role: "progressbar",
      "aria-valuemin": "0",
      "aria-valuemax": "100",
      "aria-valuenow": String(unitPctValue),
      "aria-label": t("تقدمك في الوحدة", "Unit progress")
    }, stripFill);
    const unitStrip = el("div", { class: "lesson-unitstrip" },
      el("span", { class: "lesson-unitstrip-label" }, icon("flag", 13), el("span", { text: unitLabel })),
      stripTrack,
      stripPct);

    const pageHead = CA.ui.pageHead({
      back: { href: `#/courses/${course.id}`, label: CA.pick(course.title) },
      kicker: t("الدرس", "Lesson"),
      title: lessonTitle,
      subtitle: `${lesson.minutes} ${t("دقيقة", "minutes")} · ${CA.pick(data.module.title)} · ${unitPctValue}% ${t("من الوحدة", "of unit")}`,
      actions: el("div", { class: "lesson-toolbar" },
        el("span", { class: "badge badge-soft", text: lesson.type === "video" ? t("فيديو", "Video") : lesson.type === "code" ? t("عملي", "Hands-on") : lesson.type === "assignment" ? t("واجب", "Assignment") : t("قراءة", "Reading") }),
        lesson.type === "assignment" ? el("span", { class: "badge badge-gold", text: t("نشاط تسليم", "Submission task") }) : null,
        el("a", { class: "btn btn-ghost btn-sm", href: "playground.html", target: "_blank", rel: "noopener" }, icon("terminal", 14), t("معمل الأكواد", "Code lab")))
    });

    view.replaceChildren(el("div", { class: "lesson-shell" },
      el("div", { class: "lesson-body" },
        el("div", { class: "lesson-head-wrap" }, pageHead, unitStrip),
        readbar,
        anchors,
        article,
        attachmentsSection,
        quizSection,
        notesSection,
        completeBox,
        navHost),
      outline));

    renderCompleteBox();
    renderOutline();
    renderNav();
    renderSide();
    if (showQuiz) mountQuizzes();

    /* --------------------------------------------------------- progress plumbing */
    let scrollQueued = false;
    function updateReadingProgress() {
      scrollQueued = false;
      const rect = article.getBoundingClientRect();
      const viewport = window.innerHeight || 1;
      const offset = 100;
      const total = Math.max(1, rect.height - viewport + offset);
      const passed = Math.max(0, Math.min(total, offset - rect.top));
      const ratio = Math.max(0, Math.min(1, passed / total));
      readbar.style.setProperty("--read", ratio.toFixed(4));
      readPercent.textContent = `${Math.round(ratio * 100)}%`;
      readbar.classList.toggle("is-complete", ratio > 0.995);
    }
    function onScroll() {
      if (scrollQueued) return;
      scrollQueued = true;
      requestAnimationFrame(updateReadingProgress);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    register(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    });
    updateReadingProgress();

    // Highlight the anchor of the section currently being read.
    if ("IntersectionObserver" in window) {
      const visible = new Set();
      const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        let activeId = "";
        for (const [id] of anchorInfo) {
          if (visible.has(id)) { activeId = id; break; }
        }
        for (const [id, button] of anchorButtons) button.classList.toggle("active", id === activeId);
      }, { rootMargin: "-28% 0px -58% 0px", threshold: 0 });
      for (const section of sections) observer.observe(section);
      if ((data.quizzes || []).length) observer.observe(quizSection);
      register(() => observer.disconnect());
    }

    // Stop any code typing timers / video listener when this route is left.
    register(() => {
      view.querySelectorAll("[data-cw]").forEach((node) => node._cw?.destroy());
      view.querySelectorAll(".video-player").forEach((node) => node._vpDestroy?.());
      view.querySelectorAll(".attach-student").forEach((node) => node._dispose?.());
    });
  }

  function sectionLabel(label, iconName) {
    return el("div", { class: "lesson-section-label" }, icon(iconName, 14), el("span", { text: label }));
  }

  return { render };
})();

CA.pages.notes = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view) {
    const notes = await CA.api.listNotes();
    const search = el("input", { class: "input", type: "search", placeholder: t("ابحث في ملاحظاتك…", "Search your notes…"), "aria-label": t("بحث", "Search") });
    const list = el("div", { class: "list-stack" });

    function draw(rows) {
      if (!rows.length) {
        list.replaceChildren(CA.ui.empty({ iconName: "notebook", title: t("لا ملاحظات بعد", "No notes yet"), text: t("افتح أي درس واكتب ملاحظة، ستظهر هنا.", "Open any lesson and write a note; it will appear here."), action: { label: t("تصفح الكورسات", "Browse courses"), icon: "book", onClick: () => { location.hash = "#/courses"; } } }));
        return;
      }
      list.replaceChildren(...rows.map((note) => el("article", { class: "list-item" },
        el("span", { class: "stat-icon" }, icon("notebook", 16)),
        el("div", { class: "list-item-main" },
          el("strong", { text: CA.pick(note.title) }),
          el("span", { text: CA.pick(note.body) }),
          el("small", { class: "muted", text: CA.util.dateFmt(note.createdAt, CA.i18n.get(), { time: true }) })),
        el("div", { class: "row gap-sm" },
          note.lessonId ? el("a", { class: "btn btn-ghost btn-sm", href: `#/lessons/${note.lessonId}` }, icon("play", 13), t("الدرس", "Lesson")) : null,
          CA.ui.iconBtn("trash", t("حذف", "Delete"), async () => {
            if (!await CA.ui.confirm({ title: t("حذف الملاحظة", "Delete note"), message: t("هل تريد حذف هذه الملاحظة نهائيًا؟", "Delete this note permanently?"), confirmText: t("حذف", "Delete"), danger: true })) return;
            await CA.api.deleteNote(note.id);
            CA.ui.toast(t("تم حذف الملاحظة", "Note deleted"));
            CA.router.renderCurrent(true);
          })))));
    }

    draw(notes);
    search.addEventListener("input", CA.util.debounce(() => {
      const q = search.value.trim().toLowerCase();
      draw(notes.filter((n) => (CA.pick(n.title) + CA.pick(n.body)).toLowerCase().includes(q)));
    }, 200));

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("مساحتك الشخصية", "Your workspace"),
        title: t("ملاحظاتي", "My notes"),
        subtitle: t("كل ما تكتبه أثناء الدروس محفوظ هنا، مع رابط سريع للدرس.", "Everything you write during lessons is saved here with a quick link back.")
      }),
      el("div", { class: "filter-bar" }, el("div", { class: "search-field" }, icon("search", 16), search),
        el("span", { class: "filter-count", text: t(`${notes.length} ملاحظة`, `${notes.length} notes`) })),
      list));
  }

  return { render };
})();
