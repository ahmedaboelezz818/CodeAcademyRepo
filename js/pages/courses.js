/* Courses catalogue and course details. */
CA.pages = CA.pages || {};

CA.pages.courses = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  function courseCard(course) {
    const enrolled = course.enrolled;
    const courseTitle = CA.pick(course.title);
    return el("article", { class: "course-card" },
      el("a", { href: `#/courses/${course.id}`, "aria-label": courseTitle }, CA.ui.courseCover(course)),
      el("div", { class: "course-card-body" },
        el("div", { class: "course-meta" },
          el("span", null, icon("book", 13), `${course.lessonsCount} ${t("درس", "lessons")}`),
          el("span", null, icon("clock", 13), `${course.duration} ${t("دقيقة", "min")}`),
          el("span", { class: "rating" }, icon("star", 12), Number(course.rating || 0).toFixed(1))),
        el("h3", null, el("a", { href: `#/courses/${course.id}` }, courseTitle)),
        el("p", { class: "muted small clamp-2", text: CA.pick(course.description) }),
        el("div", { class: "row wrap gap-sm" },
          el("span", { class: "pill", text: CA.pick(course.instructor?.name || "") }),
          el("span", { class: "pill", text: CA.ui.levelLabel(course.level) }),
          course.students ? el("span", { class: "pill" }, icon("users", 11), String(course.students)) : null),
        enrolled ? el("div", { class: "course-progress-line" },
          el("div", { class: "row between" }, el("span", { text: t("تقدمك", "Your progress") }), el("strong", { text: `${course.progress}%` })),
          CA.ui.progress(course.progress, { class: "thin" })) : null),
      el("div", { class: "course-card-foot" },
        el("span", { class: `course-price ${course.price ? "" : "free"}`, text: course.price ? `$${course.price}` : t("مجاني", "Free") }),
        enrolled
          ? el("a", { class: "btn btn-primary btn-sm", href: course.progress === 100 ? `#/courses/${course.id}` : `#/lessons/${course.nextLesson?.id || ""}` }, course.progress === 100 ? t("مراجعة", "Review") : t("متابعة", "Continue"), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 14))
          : el("a", { class: "btn btn-soft btn-sm", href: `#/courses/${course.id}` }, t("التفاصيل", "Details"), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 14))));
  }

  async function render(view, { query }) {
    const state = {
      q: query.get("q") || "",
      category: query.get("category") || "all",
      level: query.get("level") || "all",
      status: query.get("status") || "all",
      sort: query.get("sort") || "newest",
      page: 1
    };
    const [categories, featured] = await Promise.all([CA.api.getCategories(), CA.api.featuredCourse()]);

    const grid = el("div", { class: "course-grid", id: "courseGrid" });
    const count = el("span", { class: "filter-count" });
    const moreWrap = el("div", { class: "row center", style: { marginBlockStart: "20px" } });

    async function load(append = false) {
      if (!append) {
        state.page = 1;
        grid.replaceChildren(...Array.from({ length: 3 }, () => el("div", { class: "course-card", style: { minHeight: "310px" } }, CA.ui.skeleton(5))));
        moreWrap.replaceChildren();
      }
      try {
        const data = await CA.api.listCourses({ ...state, pageSize: 9 });
        if (!append) grid.replaceChildren();
        data.items.forEach((course) => grid.append(courseCard(course)));
        count.textContent = t(`${data.total} كورس`, `${data.total} courses`);
        if (!data.total) {
          grid.replaceChildren(CA.ui.empty({
            iconName: "search", title: t("لا نتائج مطابقة", "No matching courses"),
            text: t("جرّب تغيير كلمات البحث أو الفلاتر.", "Try a different search or filter."),
            action: { label: t("مسح الفلاتر", "Clear filters"), icon: "refresh", onClick: clearFilters }
          }));
        }
        moreWrap.replaceChildren();
        if (data.hasMore) {
          moreWrap.append(el("button", { class: "btn btn-ghost", type: "button", onclick: async (event) => {
            event.currentTarget.disabled = true;
            state.page += 1;
            await load(true);
          } }, icon("plus", 15), t("تحميل المزيد", "Load more")));
        }
      } catch (error) {
        if (!append) grid.replaceChildren(CA.ui.errorState(error, () => load()));
      }
    }

    function applyQuery() {
      const params = new URLSearchParams();
      if (state.q) params.set("q", state.q);
      if (state.category !== "all") params.set("category", state.category);
      if (state.level !== "all") params.set("level", state.level);
      if (state.status !== "all") params.set("status", state.status);
      if (state.sort !== "newest") params.set("sort", state.sort);
      const qs = params.toString();
      history.replaceState(null, "", `#/courses${qs ? `?${qs}` : ""}`);
    }

    function clearFilters() {
      state.q = ""; state.category = "all"; state.level = "all"; state.status = "all"; state.sort = "newest";
      searchInput.value = "";
      [catSelect, levelSelect, statusSelect, sortSelect].forEach((select) => { select.value = select === sortSelect ? "newest" : "all"; });
      applyQuery(); load();
    }

    const searchInput = el("input", { class: "input", type: "search", value: state.q, placeholder: t("ابحث بالاسم، اللغة أو المدرس…", "Search by title, language or instructor…"), "aria-label": t("بحث", "Search") });
    const debounced = CA.util.debounce(() => { state.q = searchInput.value.trim(); applyQuery(); load(); }, 280);
    searchInput.addEventListener("input", debounced);

    const catSelect = el("select", { class: "select", "aria-label": t("التصنيف", "Category") },
      el("option", { value: "all", text: t("كل التصنيفات", "All categories") }),
      categories.map((c) => new Option(CA.pick(c.name), c.id, false, state.category === c.id)));
    const levelSelect = el("select", { class: "select", "aria-label": t("المستوى", "Level") },
      new Option(t("كل المستويات", "All levels"), "all", false, state.level === "all"),
      new Option(t("مبتدئ", "Beginner"), "beginner", false, state.level === "beginner"),
      new Option(t("متوسط", "Intermediate"), "intermediate", false, state.level === "intermediate"),
      new Option(t("متقدم", "Advanced"), "advanced", false, state.level === "advanced"));
    const statusSelect = el("select", { class: "select", "aria-label": t("الحالة", "Status") },
      new Option(t("الكل", "All"), "all", false, state.status === "all"),
      new Option(t("كورساتي", "My courses"), "enrolled", false, state.status === "enrolled"),
      new Option(t("قيد التقدم", "In progress"), "progress", false, state.status === "progress"),
      new Option(t("مكتملة", "Completed"), "completed", false, state.status === "completed"),
      new Option(t("لم أبدأها", "Not started"), "not", false, state.status === "not"));
    const sortSelect = el("select", { class: "select", "aria-label": t("الترتيب", "Sort") },
      new Option(t("الأحدث", "Newest"), "newest", false, state.sort === "newest"),
      new Option(t("الأكثر شعبية", "Most popular"), "popular", false, state.sort === "popular"),
      new Option(t("الأعلى تقييماً", "Top rated"), "rating", false, state.sort === "rating"),
      new Option(t("الأقصر", "Shortest"), "shortest", false, state.sort === "shortest"));

    [catSelect, levelSelect, statusSelect, sortSelect].forEach((select) => {
      select.addEventListener("change", () => {
        state.category = catSelect.value; state.level = levelSelect.value;
        state.status = statusSelect.value; state.sort = sortSelect.value;
        applyQuery(); load();
      });
    });

    const featuredPanel = featured ? el("section", { class: "featured" },
      el("a", { href: `#/courses/${featured.id}`, "aria-label": CA.pick(featured.title) }, CA.ui.courseCover(featured, { class: "tall" })),
      el("div", { class: "featured-body" },
        el("span", { class: "eyebrow" }, icon("sparkles", 14), t("كورس مختار لك", "Featured for you")),
        el("h2", null, el("a", { href: `#/courses/${featured.id}` }, CA.pick(featured.title))),
        el("p", { text: CA.pick(featured.description) }),
        el("div", { class: "featured-stats" },
          el("span", null, icon("users", 13), `${featured.students} ${t("طالب", "students")}`),
          el("span", null, icon("star", 13), `${Number(featured.rating || 0).toFixed(1)} (${featured.ratingCount || 0})`),
          el("span", null, icon("book", 13), `${featured.lessonsCount} ${t("درس", "lessons")}`),
          el("span", null, icon("clock", 13), `${featured.duration} ${t("دقيقة", "min")}`)),
        el("div", { class: "featured-actions" },
          el("a", { class: "btn btn-primary", href: featured.enrolled && featured.nextLesson ? `#/lessons/${featured.nextLesson.id}` : `#/courses/${featured.id}` }, icon("play", 16), featured.enrolled ? t("استكمل", "Continue") : t("ابدأ الآن", "Start now")),
          el("a", { class: "btn btn-ghost", href: "#/challenges" }, icon("zap", 16), t("جرّب تحديًا", "Try a challenge"))))) : null;

    const categoriesStrip = el("section", { class: "section-cards", "aria-label": t("التصنيفات", "Categories") },
      categories.filter((c) => c.courses).map((c) => el("button", { class: "category-card", type: "button", onclick: () => {
        state.category = c.id; catSelect.value = c.id; applyQuery(); load();
      } },
        el("span", { class: "category-ico", style: { color: c.color, background: `${c.color}18` } }, icon(c.icon || "tag", 17)),
        el("span", null, el("strong", { text: CA.pick(c.name) }), el("span", { text: t(`${c.courses} كورس`, `${c.courses} courses`) }))))); 

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("مكتبة التعلّم", "Learning library"),
        title: t("الكورسات", "Courses"),
        subtitle: t("مسارات منظمة من الصفر إلى الاحتراف، مع تمارين وتحديات بعد كل درس.", "Structured paths from zero to mastery, with exercises and challenges after every lesson.")
      }),
      featuredPanel,
      el("div", { class: "section-title" }, el("h2", { text: t("استكشف حسب اللغة", "Browse by language") })),
      categoriesStrip,
      el("div", { class: "section-title" }, el("h2", { text: t("كل الكورسات", "All courses") }), count),
      el("div", { class: "filter-bar" },
        el("div", { class: "search-field" }, icon("search", 16), searchInput),
        catSelect, levelSelect, statusSelect, sortSelect,
        el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: clearFilters }, icon("refresh", 14), t("مسح", "Clear"))),
      grid, moreWrap));
    await load();
  }

  return { render };
})();

CA.pages.course = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  function stars(rating) {
    return el("span", { class: "stars", "aria-label": `${rating} / 5` },
      [1, 2, 3, 4, 5].map((n) => el("span", { class: n <= Math.round(rating) ? "" : "off" }, icon("star", 13))));
  }

  function enrollAction(course) {
    return async (button) => {
      button.disabled = true;
      try {
        const result = await CA.api.enroll(course.id);
        if (result.pendingPayment) {
          button.disabled = false;
          CA.ui.modal({
            title: t("الدفع غير مفعّل في النسخة التجريبية", "Payments are disabled in this demo"),
            body: el("div", { class: "stack" },
              el("p", { text: t(`هذا الكورس مدفوع (${result.price}$). في النسخة التجريبية المحلية لا تتم أي عملية دفع حقيقية.`, `This course costs $${result.price}. No real payment happens in the local demo.`) }),
              el("div", { class: "callout" }, t("في الإنتاج يتم تفعيل الدفع عبر مزود آمن ثم تُنشأ العضوية من الخادم فقط.", "In production, a secure provider confirms payment and enrollment is created server-side only."))),
            actions: [{ label: t("فهمت", "Got it"), value: true, primary: true }]
          });
          return;
        }
        CA.ui.toast(t("تم تسجيلك في الكورس", "You are enrolled"));
        CA.router.renderCurrent(true);
      } catch (error) {
        button.disabled = false;
        CA.ui.toast(CA.ui.errorText(error.message), "error");
      }
    };
  }

  async function reviewModal(course, rerender) {
    const select = el("select", { class: "input" }, [5, 4, 3, 2, 1].map((n) => new Option(`${"★".repeat(n)} (${n})`, String(n))));
    const text = el("textarea", { class: "input", rows: "4", maxlength: "500", placeholder: t("شاركنا تجربتك…", "Share your experience…") });
    const value = await CA.ui.modal({
      title: t("تقييم الكورس", "Review this course"),
      body: el("div", { class: "stack" },
        el("p", { class: "muted", text: t("تقييمك يساعد طلابًا آخرين على اختيار الكورس المناسب.", "Your review helps other students choose the right course.") }),
        el("label", { class: "field" }, el("span", { text: t("التقييم", "Rating") }), select),
        el("label", { class: "field" }, el("span", { text: t("تعليق (اختياري)", "Comment (optional)") }), text)),
      actions: [
        { label: t("إلغاء", "Cancel"), value: null },
        { label: t("إرسال التقييم", "Submit review"), value: "save", primary: true }
      ]
    });
    if (value !== "save") return;
    try {
      await CA.api.reviewCourse(course.id, Number(select.value), text.value.trim());
      CA.ui.toast(t("شكرًا لتقييمك", "Thanks for your review"));
      rerender();
    } catch (error) {
      CA.ui.toast(CA.ui.errorText(error.message), "error");
    }
  }

  async function render(view, { params }) {
    const course = await CA.api.getCourse(params[0]);
    const category = (await CA.api.getCategories()).find((c) => c.id === course.category);

    const sidebar = el("aside", { class: "side-sticky detail-side" },
      el("section", { class: "card buy-card" },
        el("div", { class: "row between" },
          el("span", { class: "buy-price", text: course.price ? `$${course.price}` : t("مجاني", "Free") }),
          course.enrolled ? el("span", { class: "badge", text: t("مسجل", "Enrolled") }) : null),
        course.enrolled
          ? el("div", { class: "course-progress-line" },
            el("div", { class: "row between small" }, el("span", { text: t("تقدمك", "Your progress") }), el("strong", { text: `${course.progress}%` })),
            CA.ui.progress(course.progress))
          : null,
        course.enrolled
          ? el("a", { class: "btn btn-primary full-width", href: course.nextLesson ? `#/lessons/${course.nextLesson.id}` : `#/exams` }, icon("play", 16), course.nextLesson ? t("استكمل التعلّم", "Continue learning") : t("راجع الاختبارات", "Review exams"))
          : el("button", { class: "btn btn-primary full-width", type: "button", onclick: (event) => enrollAction(course)(event.currentTarget) }, icon("graduation", 16), t("سجّل في الكورس", "Enroll now")),
        course.canManage ? el("a", { class: "btn btn-ghost full-width", href: `#/teacher/course/${course.id}` }, icon("edit", 15), t("إدارة الكورس", "Manage course")) : null,
        el("div", { class: "buy-list" },
          el("span", null, icon("book", 14), t(`${course.lessonsCount} درسًا في ${course.modulesCount} وحدات`, `${course.lessonsCount} lessons in ${course.modulesCount} modules`)),
          el("span", null, icon("clock", 14), t(`${course.duration} دقيقة من المحتوى`, `${course.duration} minutes of content`)),
          el("span", null, icon("infinity", 14) || icon("refresh", 14), t("وصول دائم بعد التسجيل", "Lifetime access after enrollment")),
          el("span", null, icon("shield", 14), t("شهادة عند إكمال 80%+", "Certificate at 80%+")),
          el("span", null, icon("terminal", 14), t("تحديات واختبارات تفاعلية", "Interactive challenges and quizzes")))),
      el("section", { class: "card" },
        el("div", { class: "instructor-line" },
          CA.ui.avatar(course.instructor, 42),
          el("div", null, el("strong", { text: CA.pick(course.instructor?.name) }), el("span", { text: CA.pick(course.instructor?.title || { ar: "مدرّب", en: "Instructor" }) }))),
        el("p", { class: "muted small", style: { marginBlockStart: "8px" }, text: CA.pick(course.instructor?.bio || "") })),
      course.instructorsOtherCourses?.length ? el("section", { class: "card" },
        el("div", { class: "card-head" }, el("h2", { text: t("كورسات أخرى للمدرّب", "More from this instructor") })),
        el("div", { class: "list-stack" }, course.instructorsOtherCourses.map((c) => el("a", { class: "row gap-sm", href: `#/courses/${c.id}` },
          CA.ui.courseCover(c, { class: "small", style: { width: "52px" } }),
          el("span", { class: "small clamp-2", text: CA.pick(c.title) }))))) : null);

    const curriculum = el("section", { class: "card" },
      el("div", { class: "card-head" },
        el("div", null, el("span", { class: "kicker", text: t("خطة التعلم", "Curriculum") }), el("h2", { text: t("محتوى الكورس", "Course content") })),
        el("span", { class: "muted small", text: t(`${course.modulesCount} وحدات · ${course.lessonsCount} درس`, `${course.modulesCount} modules · ${course.lessonsCount} lessons`) })),
      el("div", { class: "curriculum" }, course.instructions.map((module, index) => el("details", { class: "module-block", open: index === 0 },
        el("summary", { class: "module-head" },
          el("strong", null, icon(module.done ? "checkCircle" : "layers", 15), CA.pick(module.title)),
          el("span", { text: t(`${module.count} دروس · ${module.minutes} د`, `${module.count} lessons · ${module.minutes} min`) })),
        module.lessons.map((lesson) => {
          const unlocked = lesson.unlocked;
          const quizPending = !!lesson.quizPending;
          const stateIcon = lesson.done ? "checkCircle" : lesson.preview ? "eye" : !unlocked ? "lock" : quizPending ? "clipboard" : "unlock";
          const stateText = lesson.done
            ? t("مكتمل", "Done")
            : lesson.preview
              ? t("معاينة", "Preview")
              : !unlocked
                ? t("مقفل", "Locked")
                : quizPending
                  ? t("اختبار معلّق", "Quiz pending")
                  : `${lesson.minutes} ${t("د", "m")}`;
          const body = el("div", { class: `lesson-row ${lesson.done ? "done" : ""} ${unlocked ? "" : "locked"} ${quizPending ? "quiz-pending" : ""}` },
            el("span", { class: "lesson-ico" }, icon(lesson.done ? "check" : lesson.type === "video" ? "play" : lesson.type === "code" ? "terminal" : lesson.type === "assignment" ? "notebook" : "file", 13)),
            el("span", { class: "flex-1 clamp-1", text: CA.pick(lesson.title) }),
            lesson.hasQuiz && unlocked ? el("span", { class: "lesson-quiz-tag", title: t("يتضمن اختبارًا", "Includes a quiz") }, icon("clipboard", 12)) : null,
            el("span", { class: "lesson-state" }, icon(stateIcon, 12), stateText));
          return unlocked ? el("a", { href: `#/lessons/${lesson.id}` }, body) : body;
        }),
        (course.enrolled || course.canManage) && CA.attachments?.studentPanel ? CA.attachments.studentPanel({
          target: { courseId: course.id, moduleId: module.id },
          label: t("ملفات الوحدة", "Module files"),
          compact: true,
          iconName: "folder",
          emptyText: t("لا توجد ملفات مرفقة بهذه الوحدة.", "No files attached to this module.")
        }) : null))));

    const outcomesList = CA.util.pickLang(course.outcomes) || [];
    const outcomeItems = outcomesList.map((item) => el("span", { class: "outcome" }, icon("checkCircle", 15), el("span", { text: item })));
    const outcomesHead = el("div", { class: "card-head" }, el("h2", { text: t("ماذا ستتعلم؟", "What you'll learn") }));
    const outcomesBody = el("div", { class: "outcomes" }, outcomeItems);
    const outcomes = (outcomesList.length ? el("section", { class: "card" }, outcomesHead, outcomesBody) : null);

    const requirementsList = CA.util.pickLang(course.requirements) || [];
    const requirementItems = requirementsList.map((item) => el("li", { text: item }));
    const requirementsHead = el("div", { class: "card-head" }, el("h2", { text: t("المتطلبات", "Requirements") }));
    const requirementsBody = el("ul", { class: "muted small" }, requirementItems);
    const requirements = (requirementsList.length ? el("section", { class: "card" }, requirementsHead, requirementsBody) : null);

    const reviews = el("section", { class: "card" },
      el("div", { class: "card-head" },
        el("div", null, el("span", { class: "kicker", text: t("آراء الطلاب", "Student reviews") }), el("h2", { text: t("التقييمات", "Reviews") })),
        el("div", { class: "row gap-sm" }, el("span", { class: "rating" }, icon("star", 14), `${Number(course.rating || 0).toFixed(1)}`), el("span", { class: "muted small", text: `(${course.ratingCount || 0})` }))),
      course.canReview ? el("button", { class: "btn btn-soft btn-sm", type: "button", style: { marginBlockEnd: "10px" }, onclick: () => reviewModal(course, () => CA.router.renderCurrent(true)) }, icon("star", 14), t("أضف تقييمك", "Write a review")) : null,
      course.reviews.length ? course.reviews.map((review) => el("article", { class: "review" },
        CA.ui.avatar(review.user, 34),
        el("div", { class: "review-copy" },
          el("div", { class: "row between" }, el("strong", { text: review.user?.name || t("طالب", "Student") }), stars(review.rating)),
          el("p", { text: CA.pick(review.comment) }),
          el("small", { class: "muted", text: CA.util.dateFmt(review.createdAt, CA.i18n.get()) })))) : CA.ui.empty({ iconName: "star", title: t("لا تقييمات بعد", "No reviews yet"), text: t("كن أول من يشارك رأيه بعد إكمال الدرس الأول.", "Be the first to review after completing a lesson.") }));

    view.replaceChildren(el("div", null,
      el("div", { class: "detail-hero" },
        CA.ui.courseCover(course, { class: "tall" }),
        el("div", { class: "detail-hero-copy" },
          el("div", { class: "row wrap gap-sm" },
            el("span", { class: "badge", text: CA.pick(category?.name || { ar: "كورس", en: "Course" }) }),
            el("span", { class: "badge badge-soft", text: CA.ui.levelLabel(course.level) }),
            course.featured ? el("span", { class: "badge badge-gold" }, icon("sparkles", 12), t("مميز", "Featured")) : null),
          el("h1", { text: CA.pick(course.title) }),
          el("p", { text: CA.pick(course.description) }),
          el("div", { class: "detail-hero-meta" },
            el("span", null, icon("user", 13), CA.pick(course.instructor?.name || "")),
            el("span", null, icon("star", 13), `${Number(course.rating || 0).toFixed(1)} (${course.ratingCount || 0})`),
            el("span", null, icon("users", 13), `${course.students} ${t("طالب", "students")}`),
            el("span", null, icon("book", 13), `${course.lessonsCount} ${t("درس", "lessons")}`),
            el("span", null, icon("clock", 13), `${course.duration} ${t("دقيقة", "min")}`)))),
      el("div", { class: "detail-layout" },
        el("div", { class: "detail-main" }, outcomes, curriculum, requirements, reviews),
        sidebar)));
  }

  return { render };
})();


