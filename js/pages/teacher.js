/* Teacher workspace: overview, courses, builder, students, submissions, reports. */
CA.pages = CA.pages || {};

CA.pages.teacher = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view) {
    const data = await CA.api.teacherOverview();
    const stats = el("div", { class: "stat-grid" },
      CA.ui.statCard({ label: t("كورساتي", "My courses"), value: String(data.courses), iconName: "book", sub: `${data.published} ${t("منشور", "published")}` }),
      CA.ui.statCard({ label: t("الطلاب", "Students"), value: String(data.students), iconName: "users", sub: t("عبر كل كورساتك", "across your courses") }),
      CA.ui.statCard({ label: t("متوسط الإكمال", "Avg. completion"), value: `${data.completion}%`, iconName: "target", accent: "xp" }),
      CA.ui.statCard({ label: t("متوسط الاختبارات", "Quiz average"), value: `${data.quizAverage}%`, iconName: "clipboard" }),
      CA.ui.statCard({ label: t("بانتظار المراجعة", "Pending reviews"), value: String(data.pending), iconName: "inbox", accent: "streak" }),
      CA.ui.statCard({ label: t("الدروس", "Lessons"), value: String(data.lessons), iconName: "file" }));

    const courseRows = data.coursesList.slice(0, 5).map((course) => el("a", { class: "list-item", href: `#/teacher/course/${course.id}` },
      el("span", { class: "state-icon", style: { width: "38px", height: "38px", borderRadius: "10px", margin: 0 } }, icon("book", 17)),
      el("div", { class: "list-item-main" }, el("strong", { text: CA.pick(course.title) }), el("span", { text: `${course.students} ${t("طالب", "students")} · ${course.lessonsCount} ${t("درس", "lessons")}` })),
      CA.ui.progress(course.progress, { class: "thin", style: { maxWidth: "120px" } }),
      el("span", { class: "muted tiny", text: `${course.progress}%` }),
      icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 15)));

    const actions = el("div", { class: "grid-auto" },
      el("a", { class: "category-card", href: "#/teacher/courses" }, el("span", { class: "category-ico" }, icon("plus", 18)), el("span", null, el("strong", { text: t("أنشئ كورسًا", "Create a course") }), el("span", { text: t("وحدات ودروس كاملة", "Full modules and lessons") }))),
      el("a", { class: "category-card", href: "#/teacher/submissions" }, el("span", { class: "category-ico" }, icon("inbox", 18)), el("span", null, el("strong", { text: t("راجع التسليمات", "Review submissions") }), el("span", { text: `${data.pending} ${t("بانتظارك", "waiting")}` }))),
      el("a", { class: "category-card", href: "#/teacher/students" }, el("span", { class: "category-ico" }, icon("users", 18)), el("span", null, el("strong", { text: t("طلابك", "Your students") }), el("span", { text: t("تقدم ونتائج", "Progress and results") }))),
      el("a", { class: "category-card", href: "#/teacher/reports" }, el("span", { class: "category-ico" }, icon("chart", 18)), el("span", null, el("strong", { text: t("التقارير", "Reports") }), el("span", { text: t("تصدير CSV", "CSV export") }))));

    const activity = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("سجل", "Log") }), el("h2", { text: t("آخر نشاطك", "Recent activity") }))),
      data.recent.length
        ? el("div", { class: "audit" }, data.recent.map((row) => el("div", { class: "audit-row" }, el("span", { class: "audit-dot" }),
          el("div", { class: "audit-copy" }, el("strong", { text: row.action }), el("p", { text: CA.pick(row.detail) }), el("small", { text: CA.util.relTime(row.createdAt, CA.i18n.get()) })))))
        : CA.ui.empty({ iconName: "activity", title: t("لا نشاط مسجل", "No logged activity"), text: t("ستظهر هنا تغييرات كورساتك.", "Your course changes will appear here.") }));

    const activityFeed = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("التنبيهات", "Alerts") }), el("h2", { text: t("إشعاراتك", "Your notifications") }))),
      data.activity.length
        ? el("div", { class: "list-stack" }, data.activity.map((n) => el("div", { class: "row gap-sm" },
          el("span", { class: "notif-type" }, icon("bell", 15)),
          el("div", { class: "list-item-main" }, el("strong", { text: CA.pick(n.title) }), el("span", { text: CA.pick(n.body) })))))
        : CA.ui.empty({ iconName: "bell", title: t("لا إشعارات", "No notifications") }));

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("مركز المدرّب", "Instructor hub"),
        title: t("أهلًا، " + CA.session.current().name.split(" ")[0], "Welcome, " + CA.session.current().name.split(" ")[0]),
        subtitle: t("تابع طلابك، حدّث محتواك، وراجع التسليمات من مكان واحد.", "Follow your students, update your content and review submissions from one place."),
        actions: el("div", { class: "row gap-sm" },
          el("a", { class: "btn btn-ghost", href: "#/teacher/reports" }, icon("download", 15), t("التقارير", "Reports")),
          el("a", { class: "btn btn-primary", href: "#/teacher/courses" }, icon("plus", 16), t("كورس جديد", "New course")))
      }),
      stats,
      el("div", { class: "teacher-grid" },
        el("div", null,
          el("section", { class: "card" },
            el("div", { class: "card-head" },
              el("div", null, el("span", { class: "kicker", text: t("محتواك", "Your content") }), el("h2", { text: t("الكورسات النشطة", "Active courses") })),
              el("a", { class: "text-link", href: "#/teacher/courses" }, t("إدارة", "Manage"))),
            courseRows.length ? el("div", { class: "list-stack" }, courseRows) : CA.ui.empty({ iconName: "book", title: t("لا كورسات بعد", "No courses yet"), text: t("ابدأ بإنشاء أول كورس.", "Create your first course.") })),
          el("section", { class: "card", style: { marginBlockStart: "16px" } },
            el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("اختصارات", "Shortcuts") }), el("h2", { text: t("مهام سريعة", "Quick tasks") }))),
            actions)),
        el("div", null, activity, el("div", { style: { height: "16px" } }), activityFeed))));
  }

  return { render };
})();

CA.pages.teacherCourses = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function courseModal(course, categories, rerender) {
    const ar = el("input", { class: "input", value: course?.title?.ar || "", placeholder: "أساسيات JavaScript" });
    const en = el("input", { class: "input", value: course?.title?.en || "", placeholder: "JavaScript Fundamentals", dir: "ltr" });
    const descAr = el("textarea", { class: "input", rows: "3", text: course?.description?.ar || "" });
    const descEn = el("textarea", { class: "input", rows: "3", dir: "ltr", text: course?.description?.en || "" });
    const cat = el("select", { class: "input" }, categories.map((c) => new Option(CA.pick(c.name), c.id, false, course?.category === c.id)));
    const level = el("select", { class: "input" }, [["beginner", t("مبتدئ", "Beginner")], ["intermediate", t("متوسط", "Intermediate")], ["advanced", t("متقدم", "Advanced")]].map(([v, l]) => new Option(l, v, false, course?.level === v)));
    const language = el("input", { class: "input", value: course?.language || "JavaScript", dir: "ltr" });
    const price = el("input", { class: "input", type: "number", min: "0", step: "1", value: course?.price || 0 });
    const published = el("input", { type: "checkbox", checked: course?.published !== false });
    const value = await CA.ui.modal({
      title: course ? t("تعديل الكورس", "Edit course") : t("كورس جديد", "New course"),
      size: "lg",
      body: el("div", { class: "stack" },
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("العنوان بالعربية", "Title (Arabic)") }), ar),
          el("label", { class: "field" }, el("span", { text: t("العنوان بالإنجليزية", "Title (English)") }), en)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("الوصف بالعربية", "Description (Arabic)") }), descAr),
          el("label", { class: "field" }, el("span", { text: t("الوصف بالإنجليزية", "Description (English)") }), descEn)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("التصنيف", "Category") }), cat),
          el("label", { class: "field" }, el("span", { text: t("المستوى", "Level") }), level)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("اللغة/التقنية", "Language") }), language),
          el("label", { class: "field" }, el("span", { text: t("السعر (0 = مجاني)", "Price (0 = free)") }), price)),
        el("label", { class: "check" }, published, el("span", { text: t("نشر الكورس للطلاب", "Publish this course") }))),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true, onClick: () => {
        if (!ar.value.trim() && !en.value.trim()) { ar.focus(); CA.ui.toast(t("أدخل عنوانًا", "Enter a title"), "error"); return false; }
        return true;
      } }]
    });
    if (value !== "save") return;
    const payload = {
      id: course?.id,
      title: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
      description: { ar: descAr.value.trim(), en: descEn.value.trim() },
      category: cat.value, level: level.value, language: language.value.trim() || "JavaScript",
      price: Number(price.value) || 0, published: published.checked
    };
    try {
      const saved = await CA.api.saveCourse(payload);
      CA.ui.toast(course ? t("تم تحديث الكورس", "Course updated") : t("تم إنشاء الكورس", "Course created"));
      if (!course) location.hash = `#/teacher/course/${saved.id}`;
      else rerender();
    } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
  }

  async function challengeModal(challenge, rerender) {
    const ar = el("input", { class: "input", value: challenge?.title?.ar || "" });
    const en = el("input", { class: "input", value: challenge?.title?.en || "", dir: "ltr" });
    const desc = el("textarea", { class: "input", rows: "3", text: challenge?.description || "" });
    const diff = el("select", { class: "input" }, [["easy", t("سهل", "Easy")], ["medium", t("متوسط", "Medium")], ["hard", t("صعب", "Hard")]].map(([v, l]) => new Option(l, v, false, challenge?.difficulty === v)));
    const lang = el("select", { class: "input" }, ["JavaScript", "Python", "C++"].map((x) => new Option(x, x, false, challenge?.language === x)));
    const xp = el("input", { class: "input", type: "number", min: "10", max: "500", step: "5", value: challenge?.xp || 50 });
    const entry = el("input", { class: "input", value: challenge?.entry || "solve", dir: "ltr" });
    const starter = el("textarea", { class: "input", rows: "5", dir: "ltr", text: challenge?.starterCode || "function solve() {\n  // your code\n}\n" });
    const publicTests = el("textarea", { class: "input", rows: "4", dir: "ltr", text: JSON.stringify(challenge?.publicTests || [{ args: [], expected: null }], null, 2) });
    const hiddenTests = el("textarea", { class: "input", rows: "4", dir: "ltr", text: JSON.stringify(challenge?.hiddenTests || [], null, 2) });
    const published = el("input", { type: "checkbox", checked: challenge?.published === true });
    const manual = el("input", { type: "checkbox", checked: !!challenge?.manualReview });
    const value = await CA.ui.modal({
      title: challenge ? t("تعديل التحدي", "Edit challenge") : t("تحدٍ جديد", "New challenge"),
      size: "lg",
      body: el("div", { class: "stack" },
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("العنوان بالعربية", "Title (Arabic)") }), ar),
          el("label", { class: "field" }, el("span", { text: t("العنوان بالإنجليزية", "Title (English)") }), en)),
        el("label", { class: "field" }, el("span", { text: t("الوصف", "Description") }), desc),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("الصعوبة", "Difficulty") }), diff),
          el("label", { class: "field" }, el("span", { text: t("اللغة", "Language") }), lang),
          el("label", { class: "field" }, el("span", { text: "XP" }), xp)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("اسم الدالة", "Entry function") }), entry),
          el("label", { class: "field" }, el("span", { text: t("الكود الابتدائي", "Starter code") }), starter)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("اختبارات عامة (JSON)", "Public tests (JSON)") }), publicTests),
          el("label", { class: "field" }, el("span", { text: t("اختبارات مخفية (JSON)", "Hidden tests (JSON)") }), hiddenTests)),
        el("div", { class: "row gap-lg wrap" },
          el("label", { class: "check" }, published, el("span", { text: t("منشور", "Published") })),
          el("label", { class: "check" }, manual, el("span", { text: t("يحتاج مراجعة يدوية", "Manual review") })))),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true, onClick: () => {
        try {
          JSON.parse(publicTests.value || "[]"); JSON.parse(hiddenTests.value || "[]");
        } catch { CA.ui.toast(t("صيغة JSON غير صحيحة", "Invalid JSON"), "error"); return false; }
        return true;
      } }]
    });
    if (value !== "save") return;
    try {
      await CA.api.saveChallenge({
        id: challenge?.id, title: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
        description: desc.value.trim(), difficulty: diff.value, language: lang.value, xp: Number(xp.value) || 50,
        entry: entry.value.trim() || "solve", starterCode: starter.value, published: published.checked,
        manualReview: manual.checked, publicTests: JSON.parse(publicTests.value || "[]"), hiddenTests: JSON.parse(hiddenTests.value || "[]")
      });
      CA.ui.toast(t("تم حفظ التحدي", "Challenge saved"));
      rerender();
    } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
  }

  async function render(view) {
    let tab = "courses";
    const [overview, categories, challenges] = await Promise.all([CA.api.teacherOverview(), CA.api.getCategories(), CA.api.listChallengesForManager()]);
    const mine = overview.coursesList;
    const body = el("div");

    function draw() {
      if (tab === "courses") {
        body.replaceChildren(el("div", null,
          el("div", { class: "card" },
            el("div", { class: "card-head" },
              el("div", null, el("span", { class: "kicker", text: t("إدارة", "Manage") }), el("h2", { text: t("كورساتي", "My courses") })),
              el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: () => courseModal(null, categories, draw) }, icon("plus", 14), t("كورس جديد", "New course"))),
            el("div", { class: "table-wrap" }, el("table", { class: "data" },
              el("thead", null, el("tr", null, [t("الكورس", "Course"), t("الحالة", "Status"), t("الطلاب", "Students"), t("الدروس", "Lessons"), t("التقييم", "Rating"), ""].map((h) => el("th", { text: h })))),
              el("tbody", null, mine.map((course) => el("tr", null,
                el("td", null, el("div", { class: "cell-user" },
                  el("span", { class: "state-icon", style: { width: "32px", height: "32px", borderRadius: "8px", margin: 0 } }, icon("book", 14)),
                  el("div", null, el("strong", { text: CA.pick(course.title) }), el("span", { text: course.language })))),
                el("td", null, el("span", { class: `status-pill status-${course.status === "published" ? "accepted" : "draft"}`, text: course.status === "published" ? t("منشور", "Published") : t("مسودة", "Draft") })),
                el("td", { class: "num", text: String(course.students) }),
                el("td", { class: "num", text: String(course.lessonsCount) }),
                el("td", null, el("span", { class: "rating" }, icon("star", 12), Number(course.rating || 0).toFixed(1))),
                el("td", null, el("div", { class: "actions" },
                  el("a", { class: "btn btn-ghost btn-sm", href: `#/teacher/course/${course.id}` }, icon("edit", 13), t("تحرير", "Edit")),
                  el("a", { class: "btn btn-ghost btn-sm", href: `#/courses/${course.id}` }, icon("eye", 13))))))))))))
      } else {
        body.replaceChildren(el("div", { class: "card" },
          el("div", { class: "card-head" },
            el("div", null, el("span", { class: "kicker", text: t("بنك التحديات", "Challenge bank") }), el("h2", { text: t("تحدياتي", "My challenges") })),
            el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: () => challengeModal(null, draw) }, icon("plus", 14), t("تحدٍ جديد", "New challenge"))),
          challenges.length
            ? el("div", { class: "list-stack" }, challenges.map((c) => el("div", { class: "list-item" },
              el("span", { class: "state-icon", style: { width: "38px", height: "38px", borderRadius: "10px", margin: 0 } }, icon("swords", 16)),
              el("div", { class: "list-item-main" }, el("strong", { text: CA.pick(c.title) }), el("span", { text: `${c.language} · ${c.publicTests.length + c.hiddenTests.length} ${t("اختبار", "tests")} · ${c.xp} XP` })),
              el("span", { class: `difficulty ${c.difficulty}`, text: c.difficulty }),
              el("span", { class: `badge ${c.published ? "" : "badge-soft"}`, text: c.published ? t("منشور", "Published") : t("مسودة", "Draft") }),
              el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => challengeModal(c, draw) }, icon("edit", 13), t("تحرير", "Edit")))))
            : CA.ui.empty({ iconName: "swords", title: t("لا تحديات بعد", "No challenges yet"), text: t("أنشئ أول تحدٍ برمجي لطلابك.", "Create your first coding challenge.") })));
      }
    }

    let tabs = CA.ui.tabs([{ key: "courses", label: t("الكورسات", "Courses"), count: mine.length }, { key: "challenges", label: t("التحديات", "Challenges"), count: challenges.length }], tab, (key) => { tab = key; redrawTabs(); draw(); });
    function redrawTabs() {
      const replacement = CA.ui.tabs([{ key: "courses", label: t("الكورسات", "Courses"), count: mine.length }, { key: "challenges", label: t("التحديات", "Challenges"), count: challenges.length }], tab, (key) => { tab = key; redrawTabs(); draw(); });
      tabs.replaceWith(replacement); tabs = replacement;
    }
    draw();
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("إدارة المحتوى", "Content management"),
        title: t("كورساتي وتحدياتي", "My courses & challenges"),
        subtitle: t("كل ما تنشره هنا يخضع لصلاحياتك فقط؛ لا يمكنك تعديل محتوى مدرّب آخر.", "Everything here is limited to your own content; you cannot edit another instructor's work."),
        actions: el("a", { class: "btn btn-ghost", href: "#/teacher" }, icon("dashboard", 15), t("نظرة عامة", "Overview"))
      }),
      tabs,
      el("div", { style: { marginBlockStart: "14px" } }, body)));
  }

  return { render };
})();

CA.pages.courseEditor = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  function moduleModal(mod, rerender) {
    const ar = el("input", { class: "input", value: mod?.title?.ar || "" });
    const en = el("input", { class: "input", value: mod?.title?.en || "", dir: "ltr" });
    const desc = el("textarea", { class: "input", rows: "2", text: mod?.description?.ar || "" });
    let value;
    const close = CA.ui.modal({
      title: mod ? t("تعديل الوحدة", "Edit module") : t("وحدة جديدة", "New module"),
      body: el("div", { class: "stack" },
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("العنوان بالعربية", "Title (Arabic)") }), ar),
          el("label", { class: "field" }, el("span", { text: t("العنوان بالإنجليزية", "Title (English)") }), en)),
        el("label", { class: "field" }, el("span", { text: t("وصف مختصر", "Short description") }), desc)),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true }]
    });
    close.then(async (result) => {
      if (result !== "save") return;
      const title = { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() };
      if (!title.ar) { CA.ui.toast(t("أدخل عنوانًا", "Enter a title"), "error"); return; }
      try {
        await CA.api.saveModule(rerender.courseId, { id: mod?.id, title, description: { ar: desc.value.trim(), en: desc.value.trim() } });
        CA.ui.toast(t("تم حفظ الوحدة", "Module saved"));
        rerender();
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    });
  }

  function lessonModal(course, lesson, moduleId, rerender) {
    const module = course.modules.find((m) => m.id === moduleId) || course.modules.find((m) => (m.lessons || []).some((l) => l.id === moduleId));
    const maxPos = course.modules.flatMap((m) => m.lessons || []).reduce((m, l) => Math.max(m, Number(l?.position) || 0), 0);
    const ar = el("input", { class: "input", value: lesson?.title?.ar || "" });
    const en = el("input", { class: "input", value: lesson?.title?.en || "", dir: "ltr" });
    const type = el("select", { class: "input" }, [["video", t("فيديو", "Video")], ["text", t("نص", "Text")], ["code", t("كود", "Code")], ["interactive", t("مختلط", "Interactive")]].map(([v, l]) => new Option(l, v, false, lesson?.type === v)));
    if (lesson?.type && ["video", "text", "code", "interactive"].includes(lesson.type)) type.value = lesson.type;
    else type.value = "text";
    const descAr = el("input", { class: "input", value: lesson?.description?.ar || "" });
    const descEn = el("input", { class: "input", value: lesson?.description?.en || "", dir: "ltr" });
    const minutes = el("input", { class: "input", type: "number", min: "1", max: "600", value: lesson?.minutes || 10 });
    const positionValue = lesson ? (Number(lesson.position) || (module.lessons.findIndex((l) => l.id === lesson.id) + 1)) : (maxPos + 1);
    const position = el("input", { class: "input", type: "number", min: 1, value: positionValue });
    const bodyAr = el("textarea", { class: "input", rows: "7", text: lesson?.content?.ar || "" });
    const bodyEn = el("textarea", { class: "input", rows: "7", dir: "ltr", text: lesson?.content?.en || "" });
    const code = el("textarea", { class: "input", rows: "4", dir: "ltr", text: lesson?.code || "" });
    const video = el("input", {
      class: "input",
      dir: "ltr",
      value: lesson?.videoUrl || lesson?.video_url || "",
      placeholder: "https://www.youtube.com/watch?v=…  ·  https://cdn.example.com/lesson.mp4"
    });
    const videoTypeChoices = CA.video?.TYPES || [
      { value: "auto", ar: "اكتشاف تلقائي", en: "Auto Detect" },
      { value: "direct", ar: "رابط فيديو مباشر", en: "Direct Video URL" },
      { value: "embed", ar: "رابط Embed", en: "Embed URL" }
    ];
    const currentVideoType = lesson?.videoType || lesson?.video_type || "auto";
    const videoType = el("select", { class: "input" },
      videoTypeChoices.map((item) => new Option(t(item.ar, item.en), item.value, false, item.value === currentVideoType)));
    if (!videoType.value) videoType.value = "auto";
    const videoHint = el("small", { class: "muted tiny", dir: "auto", "aria-live": "polite" });
    function updateVideoHint() {
      if (!CA.video?.describe) { videoHint.textContent = ""; return; }
      const info = CA.video.describe(video.value, videoType.value);
      videoHint.textContent = info.text;
      videoHint.dataset.tone = info.tone || "";
      videoHint.style.color = info.tone === "error" ? "var(--red)" : info.tone === "warn" ? "var(--gold)" : "";
    }
    video.addEventListener("input", updateVideoHint);
    videoType.addEventListener("change", updateVideoHint);
    updateVideoHint();
    const videoField = el("div", { class: "field" },
      el("div", { class: "form-row" },
        el("label", { class: "field" }, el("span", { text: t("نوع الفيديو", "Video type") }), videoType),
        el("label", { class: "field" }, el("span", { text: t("رابط الفيديو", "Video URL") }), video)),
      videoHint);
    const preview = el("input", { type: "checkbox", checked: !!lesson?.preview });
    const published = el("input", { type: "checkbox", checked: lesson?.published !== false });
    function syncFields() {
      const isVideo = type.value === "video";
      const isCode = type.value === "code";
      const isText = type.value === "text" || type.value === "interactive";
      bodyAr.hidden = !isText;
      bodyEn.hidden = !isText;
      code.hidden = !isCode;
      videoField.hidden = !isVideo;
    }
    type.addEventListener("change", syncFields);
    syncFields();
    CA.ui.modal({
      title: lesson ? t("تعديل الدرس", "Edit lesson") : t("درس جديد", "New lesson"),
      size: "lg",
      body: el("div", { class: "stack" },
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("العنوان بالعربية", "Title (Arabic)") }), ar),
          el("label", { class: "field" }, el("span", { text: t("العنوان بالإنجليزية", "Title (English)") }), en)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("النوع", "Type") }), type),
          el("label", { class: "field" }, el("span", { text: t("المدة بالدقائق", "Minutes") }), minutes),
          el("label", { class: "field" }, el("span", { text: t("الترتيب داخل الوحدة", "Position in module") }), position)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("الوصف المختصر بالعربية", "Short description (Arabic)") }), descAr),
          el("label", { class: "field" }, el("span", { text: t("Short description (English)", "Short description (English)") }), descEn)),
        el("label", { class: "field" }, el("span", { text: t("المحتوى بالعربية (Markdown)", "Content (Arabic, Markdown)") }), bodyAr),
        el("label", { class: "field" }, el("span", { text: t("المحتوى بالإنجليزية (Markdown)", "Content (English, Markdown)") }), bodyEn),
        el("label", { class: "field" }, el("span", { text: t("مثال كود", "Code sample") }), code),
        videoField,
        el("div", { class: "row gap-lg wrap" },
          el("label", { class: "check" }, preview, el("span", { text: t("معاينة مجانية", "Free preview") })),
          el("label", { class: "check" }, published, el("span", { text: t("منشور", "Published") })))),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ الدرس", "Save lesson"), value: "save", primary: true, onClick: () => {
        if (!ar.value.trim() && !en.value.trim()) { ar.focus(); CA.ui.toast(t("أدخل عنوانًا", "Enter a title"), "error"); return false; }
        const pos = Number(position.value);
        if (!Number.isInteger(pos) || pos < 1) { position.focus(); CA.ui.toast(t("الترتيب يجب أن يكون عددًا صحيحًا أكبر من صفر", "Position must be a whole number greater than zero"), "error"); return false; }
        if (type.value === "video" && video.value.trim() && CA.video?.describe) {
          const info = CA.video.describe(video.value, videoType.value);
          if (!info.ok) {
            video.focus();
            CA.ui.toast(info.text, "error");
            return false;
          }
        }
        return true;
      } }]
    }).then(async (result) => {
      if (result !== "save") return;
      try {
        await CA.api.saveLesson(course.id, {
          id: lesson?.id, moduleId, title: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
          description: { ar: descAr.value.trim(), en: descEn.value.trim() },
          position: Number(position.value) || 1,
          type: type.value, minutes: Number(minutes.value) || 10,
          content: (type.value === "text" || type.value === "interactive") ? { ar: bodyAr.value, en: bodyEn.value } : undefined,
          body: (type.value === "text" || type.value === "interactive") ? bodyAr.value : undefined,
          code: type.value === "code" ? code.value : undefined,
          videoUrl: type.value === "video" ? video.value.trim() : undefined,
          videoType: type.value === "video" ? videoType.value : undefined,
          preview: preview.checked, published: published.checked
        });
        CA.ui.toast(t("تم حفظ الدرس", "Lesson saved"));
        rerender();
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    });
  }

  function moveLessonModal(course, lesson, rerender) {
    const currentId = lesson.moduleId ?? course.modules.find((m) => (m.lessons || []).some((l) => l.id === lesson.id))?.id;
    const options = course.modules.filter((m) => m.id !== currentId).map((m) => [String(m.id), CA.pick(m.title)]);
    if (options.length === 0) {
      CA.ui.toast(t("لا توجد وحدات أخرى لتعيين الدرس عليها", "There are no other modules to move the lesson to"), "error");
      return;
    }
    const sel = el("select", { class: "input" }, options.map(([id, label]) => new Option(label, id)));
    CA.ui.modal({
      title: t("نقل الدرس", "Move lesson"),
      body: el("div", { class: "stack" },
        el("label", { class: "field" }, el("span", { text: t("الوحدة المستهدفة", "Target module") }), sel)),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("نقل", "Move"), value: "move", primary: true, onClick: () => true }]
    }).then(async (result) => {
      if (result !== "move") return;
      const targetId = sel.value;
      try {
        await CA.api.saveLesson(course.id, { id: lesson.id, moduleId: targetId });
        CA.ui.toast(t("تم نقل الدرس", "Lesson moved"));
        rerender();
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    });
  }

  function quizModal(quiz, courseId, rerender) {
    const ar = el("input", { class: "input", value: quiz?.title?.ar || "" });
    const en = el("input", { class: "input", value: quiz?.title?.en || "", dir: "ltr" });
    const minutes = el("input", { class: "input", type: "number", min: "1", max: "180", value: quiz?.minutes || 10 });
    const attempts = el("input", { class: "input", type: "number", min: "1", max: "10", value: quiz?.attemptsAllowed || 1 });
    const pass = el("input", { class: "input", type: "number", min: "0", max: "100", value: quiz?.passScore ?? 60 });
    const deadline = el("input", { class: "input", type: "date", value: quiz?.deadline ? new Date(quiz.deadline).toISOString().slice(0, 10) : "" });
    const published = el("input", { type: "checkbox", checked: quiz?.published === true });
    CA.ui.modal({
      title: quiz ? t("تعديل الاختبار", "Edit quiz") : t("اختبار جديد", "New quiz"),
      body: el("div", { class: "stack" },
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("العنوان بالعربية", "Title (Arabic)") }), ar),
          el("label", { class: "field" }, el("span", { text: t("العنوان بالإنجليزية", "Title (English)") }), en)),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("المدة", "Minutes") }), minutes),
          el("label", { class: "field" }, el("span", { text: t("المحاولات", "Attempts") }), attempts),
          el("label", { class: "field" }, el("span", { text: t("درجة النجاح %", "Pass %") }), pass)),
        el("label", { class: "field" }, el("span", { text: t("آخر موعد (اختياري)", "Deadline (optional)") }), deadline),
        el("label", { class: "check" }, published, el("span", { text: t("نشر الاختبار", "Publish quiz") }))),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true }]
    }).then(async (result) => {
      if (result !== "save") return;
      try {
        await CA.api.saveQuiz({
          id: quiz?.id, courseId, title: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
          minutes: Number(minutes.value) || 10, attemptsAllowed: Number(attempts.value) || 1,
          passScore: Number(pass.value) || 60, published: published.checked,
          deadline: deadline.value ? new Date(`${deadline.value}T23:59:00`).toISOString() : null
        });
        CA.ui.toast(t("تم حفظ الاختبار", "Quiz saved"));
        rerender();
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    });
  }

  function questionModal(quiz, rerender) {
    const type = el("select", { class: "input" }, [["mcq", t("اختيار من متعدد", "Multiple choice")], ["tf", t("صح/خطأ", "True/False")], ["short", t("إجابة قصيرة", "Short answer")], ["output", t("ناتج كود", "Code output")], ["order", t("ترتيب", "Ordering")]].map(([v, l]) => new Option(l, v)));
    const ar = el("input", { class: "input", placeholder: t("نص السؤال بالعربية", "Question (Arabic)") });
    const en = el("input", { class: "input", dir: "ltr", placeholder: t("نص السؤال بالإنجليزية", "Question (English)") });
    const options = el("textarea", { class: "input", rows: "4", placeholder: t("خيار في كل سطر", "One option per line"), dir: "ltr" });
    const answer = el("input", { class: "input", dir: "ltr", placeholder: t("الإجابة الصحيحة أو رقم الخيار (يبدأ من 1)", "Correct answer or option number (1-based)") });
    const explanation = el("input", { class: "input", placeholder: t("شرح الإجابة (اختياري)", "Explanation (optional)") });
    const points = el("input", { class: "input", type: "number", min: "1", max: "20", value: "1" });
    const optionsField = el("label", { class: "field" }, el("span", { text: t("الخيارات", "Options") }), options);
    const answerField = el("label", { class: "field" }, el("span", { text: t("الإجابة", "Answer") }), answer);
    const hint = el("p", { class: "muted tiny" });
    function sync() {
      const isChoice = ["mcq", "tf", "order"].includes(type.value);
      optionsField.hidden = !isChoice;
      answerField.hidden = type.value === "order" || type.value === "tf";
      if (type.value === "tf") { options.value = t("صح", "True") + "\n" + t("خطأ", "False"); }
      hint.textContent = type.value === "order" ? t("سيُطلب من الطالب ترتيب الخيارات بالترتيب المكتوب.", "Students will order the options as written.") : type.value === "mcq" ? t("اكتب رقم الخيار الصحيح (1 للأول).", "Enter the correct option number (1 for first).") : type.value === "tf" ? t("اكتب 1 لصح أو 2 لخطأ.", "Enter 1 for True or 2 for False.") : t("يمكن وضع عدة إجابات مقبولة في سطور منفصلة.", "Multiple accepted answers can be added on separate lines.");
    }
    type.addEventListener("change", sync); sync();
    CA.ui.modal({
      title: t("سؤال جديد", "New question"),
      size: "lg",
      body: el("div", { class: "stack" },
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("النوع", "Type") }), type),
          el("label", { class: "field" }, el("span", { text: t("النقاط", "Points") }), points)),
        el("label", { class: "field" }, el("span", { text: t("السؤال بالعربية", "Question (Arabic)") }), ar),
        el("label", { class: "field" }, el("span", { text: t("السؤال بالإنجليزية", "Question (English)") }), en),
        optionsField, answerField, hint,
        el("label", { class: "field" }, el("span", { text: t("الشرح", "Explanation") }), explanation)),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("إضافة", "Add"), value: "save", primary: true, onClick: () => {
        if (!ar.value.trim() && !en.value.trim()) { ar.focus(); return false; }
        if (["mcq", "tf"].includes(type.value) && !options.value.trim()) { options.focus(); return false; }
        return true;
      } }]
    }).then(async (result) => {
      if (result !== "save") return;
      const optionList = type.value === "tf" ? [{ ar: "صح", en: "True" }, { ar: "خطأ", en: "False" }] : options.value.split("\n").map((s) => s.trim()).filter(Boolean);
      let correct = answer.value.trim();
      if (type.value === "mcq") {
        const index = Number(correct) - 1;
        if (!Number.isInteger(index) || index < 0 || index >= optionList.length) { CA.ui.toast(t("رقم الخيار غير صحيح", "Invalid option number"), "error"); return; }
        correct = index;
      } else if (type.value === "tf") {
        correct = correct === "1" || /true|صح/i.test(correct) ? 0 : 1;
      } else if (type.value === "order") {
        correct = optionList.map((_, i) => i);
      }
      try {
        await CA.api.addQuestion(quiz.id, {
          type: type.value, prompt: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
          options: optionList, answer: correct, explanation: { ar: explanation.value, en: explanation.value }, points: Number(points.value) || 1
        });
        CA.ui.toast(t("تمت إضافة السؤال", "Question added"));
        rerender();
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    });
  }

  async function render(view, { params }) {
    const course = await CA.api.getManagerCourse(params[0]);
    const categories = await CA.api.getCategories();
    let tab = "content";

    async function drawContent() {
      const fresh = await CA.api.getManagerCourse(course.id);
      Object.assign(course, fresh);
      const panel = el("div", { class: "grid-2", style: { alignItems: "start" } },
        el("section", { class: "card" },
          el("div", { class: "card-head" },
            el("div", null, el("span", { class: "kicker", text: t("المنهج", "Curriculum") }), el("h2", { text: t("الوحدات والدروس", "Modules & lessons") })),
            el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: () => moduleModal(null, Object.assign(() => drawContent(), { courseId: course.id })) }, icon("plus", 13), t("وحدة", "Module"))),
          course.modules.length
            ? course.modules.map((module, index) => el("div", { class: "builder-module" },
              el("div", { class: "builder-module-head" },
                el("span", { class: "rank-num", text: String(index + 1) }),
                el("div", null, el("strong", { text: CA.pick(module.title) }), el("span", { text: `${module.lessons.length} ${t("دروس", "lessons")}` })),
                el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => lessonModal(course, null, module.id, drawContent) }, icon("plus", 13), t("إضافة درس", "Add lesson")),
                el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => moduleModal(module, Object.assign(() => drawContent(), { courseId: course.id })) }, icon("edit", 13)),
                el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
                  if (!await CA.ui.confirm({ title: t("حذف الوحدة", "Delete module"), message: t("سيتم حذف دروسها وملاحظات تقدمها.", "Its lessons and progress records will be deleted."), confirmText: t("حذف", "Delete"), danger: true })) return;
                  try { await CA.api.deleteModule(course.id, module.id); CA.ui.toast(t("تم حذف الوحدة", "Module deleted")); drawContent(); }
                  catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
                } }, icon("trash", 13))),
              CA.attachments?.adminPanel ? CA.attachments.adminPanel({
                target: { courseId: course.id, moduleId: module.id },
                label: t("مرفقات الوحدة", "Module attachments")
              }) : null,
              module.lessons.map((lesson) => el("div", { class: "builder-lesson-wrap" },
                el("div", { class: "builder-lesson" },
                  el("span", { class: "lesson-ico" }, icon(lesson.type === "video" ? "play" : lesson.type === "code" ? "terminal" : "file", 12)),
                  el("div", null, el("strong", { text: CA.pick(lesson.title) }), el("span", { text: `${lesson.minutes} ${t("د", "m")} · ${lesson.published ? t("منشور", "published") : t("مسودة", "draft")}` })),
                  lesson.preview ? el("span", { class: "badge badge-soft", text: t("معاينة", "Preview") }) : null,
                  el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => lessonModal(course, lesson, module.id, drawContent) }, icon("edit", 13)),
                  el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => moveLessonModal(course, lesson, drawContent) }, icon("arrowRight", 13), t("نقل", "Move")),
                  el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
                    if (!await CA.ui.confirm({ title: t("حذف الدرس", "Delete lesson"), message: t("سيُحذف الدرس وكل تقدم الطلاب فيه.", "The lesson and all student progress will be deleted."), confirmText: t("حذف", "Delete"), danger: true })) return;
                    try { await CA.api.deleteLesson(course.id, lesson.id); CA.ui.toast(t("تم حذف الدرس", "Lesson deleted")); drawContent(); }
                    catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
                  } }, icon("trash", 13))),
                CA.attachments?.adminPanel ? CA.attachments.adminPanel({
                  target: { courseId: course.id, lessonId: lesson.id },
                  label: t("مرفقات الدرس", "Lesson attachments")
                }) : null))))
            : CA.ui.empty({ iconName: "layers", title: t("لا وحدات بعد", "No modules yet"), text: t("ابدأ بإضافة وحدة ثم أضف الدروس داخلها.", "Add a module, then add lessons inside it.") })),
        el("section", { class: "card" },
          el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("نظرة سريعة", "At a glance") }), el("h2", { text: t("حالة الكورس", "Course status") }))),
          el("div", { class: "stat-inline" },
            el("div", null, el("strong", { text: String(course.students) }), el("span", { text: t("طالب", "students") })),
            el("div", null, el("strong", { text: String(course.lessonsCount || course.modules.reduce((s, m) => s + m.lessons.length, 0)) }), el("span", { text: t("درس", "lessons") })),
            el("div", null, el("strong", { text: String(course.modules.length) }), el("span", { text: t("وحدة", "modules") }))),
          el("div", { class: "hairline" }),
          el("p", { class: "muted small", text: t("لإظهار الدرس للطلاب: اجعله منشورًا ثم انشر الكورس من تبويب التفاصيل.", "To show a lesson to students: publish it, then publish the course from the Details tab.") }),
          el("a", { class: "btn btn-ghost full-width", href: `#/courses/${course.id}` }, icon("eye", 14), t("معاينة كطالب", "Preview as student"))));
      return panel;
    }

    function drawDetails() {
      const form = el("form", { class: "card stack" });
      const field = (label, input) => el("label", { class: "field" }, el("span", { text: label }), input);
      const ar = el("input", { class: "input", value: course.title?.ar || "" });
      const en = el("input", { class: "input", dir: "ltr", value: course.title?.en || "" });
      const descAr = el("textarea", { class: "input", rows: "3", text: course.description?.ar || "" });
      const descEn = el("textarea", { class: "input", rows: "3", dir: "ltr", text: course.description?.en || "" });
      const outcomesAr = el("textarea", { class: "input", rows: "4", text: (course.outcomes?.ar || []).join("\n") });
      const outcomesEn = el("textarea", { class: "input", rows: "4", dir: "ltr", text: (course.outcomes?.en || []).join("\n") });
      const reqAr = el("textarea", { class: "input", rows: "3", text: (course.requirements?.ar || []).join("\n") });
      const reqEn = el("textarea", { class: "input", rows: "3", dir: "ltr", text: (course.requirements?.en || []).join("\n") });
      const cat = el("select", { class: "input" }, categories.map((c) => new Option(CA.pick(c.name), c.id, false, course.category === c.id)));
      const level = el("select", { class: "input" }, [["beginner", t("مبتدئ", "Beginner")], ["intermediate", t("متوسط", "Intermediate")], ["advanced", t("متقدم", "Advanced")]].map(([v, l]) => new Option(l, v, false, course.level === v)));
      const language = el("input", { class: "input", dir: "ltr", value: course.language });
      const price = el("input", { class: "input", type: "number", min: "0", value: course.price || 0 });
      const published = el("input", { type: "checkbox", checked: course.published });
      const featured = el("input", { type: "checkbox", checked: course.featured, disabled: CA.session.role() !== "admin" });
      form.append(
        el("div", { class: "form-row" }, field(t("العنوان بالعربية", "Title (Arabic)"), ar), field(t("العنوان بالإنجليزية", "Title (English)"), en)),
        el("div", { class: "form-row" }, field(t("الوصف بالعربية", "Description (Arabic)"), descAr), field(t("الوصف بالإنجليزية", "Description (English)"), descEn)),
        el("div", { class: "form-row" }, field(t("المخرجات بالعربية (سطر لكل عنصر)", "Outcomes AR (one per line)"), outcomesAr), field(t("المخرجات بالإنجليزية", "Outcomes EN"), outcomesEn)),
        el("div", { class: "form-row" }, field(t("المتطلبات بالعربية", "Requirements AR"), reqAr), field(t("المتطلبات بالإنجليزية", "Requirements EN"), reqEn)),
        el("div", { class: "form-row" }, field(t("التصنيف", "Category"), cat), field(t("المستوى", "Level"), level)),
        el("div", { class: "form-row" }, field(t("اللغة", "Language"), language), field(t("السعر", "Price"), price)),
        el("div", { class: "row gap-lg wrap" },
          el("label", { class: "check" }, published, el("span", { text: t("منشور للطلاب", "Published") })),
          CA.session.role() === "admin" ? el("label", { class: "check" }, featured, el("span", { text: t("كورس مميز", "Featured") })) : null),
        el("button", { class: "btn btn-primary", type: "submit" }, icon("save", 15), t("حفظ التفاصيل", "Save details")));
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          await CA.api.saveCourse({
            id: course.id, title: { ar: ar.value.trim(), en: en.value.trim() }, description: { ar: descAr.value, en: descEn.value },
            category: cat.value, level: level.value, language: language.value, price: Number(price.value) || 0,
            published: published.checked, featured: featured.checked,
            outcomes: { ar: outcomesAr.value.split("\n").map((s) => s.trim()).filter(Boolean), en: outcomesEn.value.split("\n").map((s) => s.trim()).filter(Boolean) },
            requirements: { ar: reqAr.value.split("\n").map((s) => s.trim()).filter(Boolean), en: reqEn.value.split("\n").map((s) => s.trim()).filter(Boolean) }
          });
          CA.ui.toast(t("تم حفظ تفاصيل الكورس", "Course details saved"));
          CA.router.renderCurrent(true);
        } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      });
      return form;
    }

    async function drawQuizzes() {
      const quizzes = (await CA.api.listQuizzesForManager()).filter((q) => q.courseId === course.id);
      let selected = quizzes[0]?.id || null;
      const wrap = el("div", { class: "grid-2", style: { alignItems: "start" } });
      function drawList() {
        const detail = quizzes.find((q) => q.id === selected);
        wrap.replaceChildren(
          el("section", { class: "card" },
            el("div", { class: "card-head" },
              el("div", null, el("span", { class: "kicker", text: t("التقييم", "Assessment") }), el("h2", { text: t("اختبارات الكورس", "Course quizzes") })),
              el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: () => quizModal(null, course.id, drawQuizzes) }, icon("plus", 13), t("اختبار", "Quiz"))),
            quizzes.length ? el("div", { class: "list-stack" }, quizzes.map((quiz) => el("button", { class: `list-item ${selected === quiz.id ? "selected" : ""}`, type: "button", style: { textAlign: "start", cursor: "pointer", borderColor: selected === quiz.id ? "var(--primary)" : "" }, onclick: () => { selected = quiz.id; drawList(); } },
              el("span", { class: "notif-type" }, icon("clipboard", 15)),
              el("div", { class: "list-item-main" }, el("strong", { text: CA.pick(quiz.title) }), el("span", { text: `${quiz.questions.length} ${t("أسئلة", "questions")} · ${quiz.minutes} ${t("دقيقة", "min")}` })),
              el("span", { class: `badge ${quiz.published ? "" : "badge-soft"}`, text: quiz.published ? t("منشور", "Published") : t("مسودة", "Draft") })))) : CA.ui.empty({ iconName: "clipboard", title: t("لا اختبارات", "No quizzes"), text: t("أضف اختبارًا لتقييم طلابك.", "Add a quiz to assess your students.") })),
          el("section", { class: "card" },
            detail ? el("div", null,
              el("div", { class: "card-head" },
                el("div", null, el("span", { class: "kicker", text: t("بنك الأسئلة", "Question bank") }), el("h2", { text: CA.pick(detail.title) })),
                el("div", { class: "row gap-sm" },
                  el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => quizModal(detail, course.id, drawQuizzes) }, icon("settings", 13)),
                  el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: () => questionModal(detail, drawQuizzes) }, icon("plus", 13), t("سؤال", "Question")))),
              detail.questions.length
                ? el("div", { class: "stack" }, detail.questions.map((q, index) => el("div", { class: "list-item" },
                  el("b", { class: "rank-num", text: String(index + 1) }),
                  el("div", { class: "list-item-main" }, el("strong", { text: CA.pick(q.prompt) }), el("span", { text: `${q.type} · ${q.points || 1} ${t("نقطة", "pt")} · ${t("الإجابة", "Answer")}: ${Array.isArray(q.answer) ? q.answer.join(", ") : q.answer}` })),
                  el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
                    if (!await CA.ui.confirm({ title: t("حذف السؤال", "Delete question"), message: t("حذف هذا السؤال من الاختبار؟", "Delete this question from the quiz?"), confirmText: t("حذف", "Delete"), danger: true })) return;
                    await CA.api.deleteQuestion(detail.id, q.id); CA.ui.toast(t("تم حذف السؤال", "Question deleted")); drawQuizzes();
                  } }, icon("trash", 13)))))
                : CA.ui.empty({ iconName: "list", title: t("لا أسئلة بعد", "No questions yet"), text: t("أضف أول سؤال لهذا الاختبار.", "Add the first question.") }))
              : CA.ui.empty({ iconName: "clipboard", title: t("اختر اختبارًا", "Select a quiz"), text: t("اختر اختبارًا من القائمة لإدارة أسئلته.", "Choose a quiz from the list to manage its questions.") })));
      }
      drawList();
      return wrap;
    }

    const tabs = el("div");
    async function drawTab() {
      tabs.replaceChildren(CA.ui.tabs([
        { key: "content", label: t("المحتوى", "Content") },
        { key: "details", label: t("التفاصيل", "Details") },
        { key: "quizzes", label: t("الاختبارات", "Quizzes") }
      ], tab, (key) => { tab = key; drawTab(); }));
      body.replaceChildren(CA.ui.loading());
      const node = tab === "content" ? await drawContent() : tab === "details" ? drawDetails() : await drawQuizzes();
      body.replaceChildren(node);
    }

    const body = el("div");
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        back: { href: "#/teacher/courses", label: t("كورساتي", "My courses") },
        kicker: `${course.language} · ${course.students} ${t("طالب", "students")}`,
        title: CA.pick(course.title),
        subtitle: t("حرّر التفاصيل والمنهج والاختبارات. كل تغيير يُحفظ في قاعدة البيانات التجريبية المحلية.", "Edit details, curriculum and quizzes. Every change is saved to the local demo database."),
        actions: el("div", { class: "row gap-sm" },
          el("a", { class: "btn btn-ghost btn-sm", href: `#/courses/${course.id}` }, icon("eye", 14), t("معاينة", "Preview")),
          el("span", { class: `status-pill status-${course.published ? "accepted" : "draft"}`, text: course.published ? t("منشور", "Published") : t("مسودة", "Draft") }))
      }),
      tabs,
      el("div", { style: { marginBlockStart: "14px" } }, body)));
    await drawTab();
  }

  return { render };
})();

CA.pages.teacherStudents = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view) {
    const rows = await CA.api.teacherStudents();
    const body = el("div");
    function draw(filtered) {
      body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
        el("thead", null, el("tr", null, ["الطالب", "الكورسات", "التقدم", "متوسط الاختبارات", "الدروس"].map((h) => el("th", { text: h })))),
        el("tbody", null, filtered.map((student) => el("tr", null,
          el("td", null, el("div", { class: "cell-user" }, CA.ui.avatar(student, 32), el("div", null, el("strong", { text: student.name }), el("span", { text: student.email })))),
          el("td", null, el("span", { class: "small", text: student.courseNames || "—" })),
          el("td", { style: { minWidth: "140px" } }, el("div", { class: "row gap-sm" }, CA.ui.progress(student.progress, { class: "thin", style: { width: "80px" } }), el("span", { class: "num tiny", text: `${student.progress}%` }))),
          el("td", { class: "num", text: `${student.quizAverage}%` }),
          el("td", { class: "num", text: String(student.completedLessons) })))))));
      if (!filtered.length) body.replaceChildren(CA.ui.empty({ iconName: "users", title: t("لا طلاب", "No students"), text: t("عندما يسجل الطلاب في كورساتك سيظهرون هنا.", "Students appear when they enroll in your courses.") }));
    }
    const search = el("input", { class: "input", type: "search", placeholder: t("ابحث باسم الطالب أو البريد…", "Search by name or email…") });
    search.addEventListener("input", CA.util.debounce(() => {
      const q = search.value.trim().toLowerCase();
      draw(rows.filter((s) => `${s.name} ${s.email} ${s.courseNames}`.toLowerCase().includes(q)));
    }, 220));
    draw(rows);
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("متابعة", "Follow up"), title: t("الطلاب", "Students"),
        subtitle: t("تقدم ونتائج الطلاب في كورساتك فقط.", "Progress and results for students in your courses only."),
        actions: el("span", { class: "badge badge-soft", text: t(`${rows.length} طالب`, `${rows.length} students`) })
      }),
      el("div", { class: "toolbar" }, el("div", { class: "search-field" }, icon("search", 16), search)),
      body));
  }

  return { render };
})();

CA.pages.teacherSubmissions = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  function reviewChallenge(sub, rerender) {
    const status = el("select", { class: "input" }, new Option(t("قبول", "Accept"), "passed"), new Option(t("رفض", "Reject"), "failed"));
    const note = el("textarea", { class: "input", rows: "3", placeholder: t("ملاحظة للطالب…", "Note for the student…") });
    CA.ui.modal({
      title: t("مراجعة حل التحدي", "Review challenge solution"),
      size: "lg",
      body: el("div", { class: "stack" },
        el("div", { class: "row gap-sm" }, CA.ui.avatar(sub.owner, 34), el("div", null, el("strong", { text: sub.owner?.name || "" }), el("p", { class: "muted tiny", text: CA.pick(sub.challenge?.title || "") }))),
        el("pre", { class: "code-preview", text: sub.code }),
        el("div", { class: "form-row" }, el("label", { class: "field" }, el("span", { text: t("القرار", "Decision") }), status)),
        el("label", { class: "field" }, el("span", { text: t("ملاحظات", "Note") }), note)),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true }]
    }).then(async (result) => {
      if (result !== "save") return;
      try { await CA.api.reviewChallengeSubmission(sub.id, status.value, note.value.trim()); CA.ui.toast(t("تم حفظ المراجعة", "Review saved")); rerender(); }
      catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    });
  }

  async function render(view) {
    const rows = await CA.api.teacherSubmissions();
    const body = el("div");
    function draw() {
      if (!rows.length) {
        body.replaceChildren(CA.ui.empty({ iconName: "inbox", title: t("لا تسليمات معلقة", "No pending submissions"), text: t("كل شيء تمت مراجعته. عمل رائع!", "Everything has been reviewed. Great work!") }));
        return;
      }
      body.replaceChildren(el("div", { class: "list-stack" }, rows.map((sub) => el("article", { class: "review-card" },
        el("div", { class: "review-card-head" },
          CA.ui.avatar(sub.owner, 36),
          el("div", null, el("strong", { text: sub.kind === "project" ? CA.pick(sub.name) : CA.pick(sub.challenge?.title || "") }), el("span", { text: `${sub.owner?.name || ""} · ${sub.kind === "project" ? t("مشروع", "Project") : t("تحدٍ", "Challenge")} · ${CA.util.relTime(sub.updatedAt || sub.createdAt, CA.i18n.get())}` })),
          el("span", { class: `status-pill status-${sub.status || "pending"}`, text: sub.status === "needs_changes" ? t("يحتاج تعديلات", "Needs changes") : t("قيد المراجعة", "Pending") })),
        sub.kind === "challenge" ? el("pre", { class: "code-preview", text: sub.code }) : el("p", { class: "muted small", text: CA.pick(sub.description) }),
        el("div", { class: "row between" },
          el("div", { class: "project-files" }, sub.kind === "project" ? (sub.files || []).map((f) => el("span", { class: "file-chip", text: f.name })) : null),
          el("div", { class: "row gap-sm" },
            sub.kind === "project" ? el("a", { class: "btn btn-primary btn-sm", href: `#/projects/${sub.id}` }, icon("eye", 13), t("فتح ومراجعة", "Open & review")) : el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: () => reviewChallenge(sub, () => CA.router.renderCurrent(true)) }, icon("checkCircle", 13), t("مراجعة الحل", "Review solution"))))))));
    }
    draw();
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("جودة المحتوى", "Quality control"), title: t("التسليمات", "Submissions"),
        subtitle: t("مشاريع الطلاب وحلول التحديات التي تحتاج قرارك.", "Student projects and challenge solutions awaiting your decision."),
        actions: el("span", { class: "badge badge-soft", text: t(`${rows.length} بانتظارك`, `${rows.length} pending`) })
      }),
      body));
  }

  return { render };
})();

CA.pages.teacherReports = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view) {
    const rows = await CA.api.teacherReports();
    const exportCsv = () => {
      const header = ["course_id", "course", "students", "lessons", "average_progress", "quiz_average", "rating", "published"];
      const body = rows.map((r) => [r.id, CA.pick(r.title), r.students, r.lessons, r.averageProgress, r.quizAverage, r.rating || 0, r.published]);
      CA.util.download("teacher-report.csv", CA.util.csv([header, ...body]), "text/csv;charset=utf-8");
      CA.ui.toast(t("تم تصدير التقرير", "Report exported"));
    };
    const totals = rows.reduce((acc, r) => ({ students: acc.students + r.students, lessons: acc.lessons + r.lessons }), { students: 0, lessons: 0 });
    const avgProgress = rows.length ? Math.round(rows.reduce((s, r) => s + r.averageProgress, 0) / rows.length) : 0;
    const avgQuiz = rows.length ? Math.round(rows.reduce((s, r) => s + r.quizAverage, 0) / rows.length) : 0;

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("بيانات قابلة للتصدير", "Exportable data"), title: t("التقارير", "Reports"),
        subtitle: t("أداء كل كورس: التسجيلات، الإكمال، الاختبارات والتقييم.", "Per-course performance: enrollments, completion, quizzes and rating."),
        actions: el("button", { class: "btn btn-primary", type: "button", onclick: exportCsv }, icon("download", 15), t("تصدير CSV", "Export CSV"))
      }),
      el("div", { class: "stat-grid" },
        CA.ui.statCard({ label: t("كورسات", "Courses"), value: String(rows.length), iconName: "book" }),
        CA.ui.statCard({ label: t("طلاب", "Students"), value: String(totals.students), iconName: "users" }),
        CA.ui.statCard({ label: t("متوسط الإكمال", "Avg. completion"), value: `${avgProgress}%`, iconName: "target", accent: "xp" }),
        CA.ui.statCard({ label: t("متوسط الاختبارات", "Quiz average"), value: `${avgQuiz}%`, iconName: "clipboard", accent: "streak" })),
      el("div", { class: "report-grid" }, rows.map((row) => el("section", { class: "card" },
        el("div", { class: "card-head" },
          el("div", null, el("span", { class: "kicker", text: row.published ? t("منشور", "Published") : t("مسودة", "Draft") }), el("h3", { text: CA.pick(row.title) })),
          el("span", { class: "rating" }, icon("star", 12), Number(row.rating || 0).toFixed(1))),
        el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: t("الطلاب", "Students") }), el("strong", { class: "num", text: String(row.students) })),
        el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: t("متوسط الإكمال", "Avg. completion") }), CA.ui.progress(row.averageProgress, { class: "thin" }), el("strong", { class: "num", text: `${row.averageProgress}%` })),
        el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: t("الاختبارات", "Quizzes") }), CA.ui.progress(row.quizAverage, { class: "thin" }), el("strong", { class: "num", text: `${row.quizAverage}%` })),
        el("div", { class: "hint muted tiny", style: { marginBlockStart: "7px" }, text: `${row.lessons} ${t("درس", "lessons")} · ${row.ratingCount || 0} ${t("تقييم", "reviews")}` })))),
      rows.length === 0 ? CA.ui.empty({ iconName: "chart", title: t("لا بيانات", "No data"), text: t("ستظهر التقارير بعد إنشاء كورسات.", "Reports appear once you create courses.") }) : null));
  }

  return { render };
})();
