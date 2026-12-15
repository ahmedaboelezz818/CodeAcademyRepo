/* Admin workspace: overview, users, courses, categories, content, questions,
   challenges, rewards/XP, notifications, platform settings and audit log.
   Every destructive action calls CA.api, which re-checks the admin role. */
CA.pages = CA.pages || {};

(() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  const roleLabel = (role) => role === "admin" ? t("مدير", "Admin")
    : role === "teacher" ? t("مدرّس", "Teacher") : t("طالب", "Student");
  const statusPill = (status) => {
    const map = {
      active: ["accepted", t("نشط", "Active")],
      suspended: ["failed", t("موقوف", "Suspended")],
      published: ["accepted", t("منشور", "Published")],
      draft: ["draft", t("مسودة", "Draft")],
      archived: ["draft", t("مؤرشف", "Archived")]
    };
    const [kind, label] = map[status] || ["draft", status || "—"];
    return el("span", { class: `status-pill status-${kind}`, text: label });
  };
  const typeLabel = (type) => {
    const map = {
      text: t("قراءة", "Reading"), video: t("فيديو", "Video"), code: t("عملي", "Hands-on"),
      mcq: t("اختيار متعدد", "MCQ"), tf: t("صح/خطأ", "True/False"), short: t("قصيرة", "Short"),
      output: t("ناتج كود", "Output"), order: t("ترتيب", "Ordering")
    };
    return map[type] || type || "—";
  };
  const sourceLabel = (source) => {
    const map = {
      lesson: t("درس", "Lesson"), quiz: t("اختبار", "Quiz"), challenge: t("تحدٍ", "Challenge"),
      project: t("مشروع", "Project"), manual: t("يدوي", "Manual"), badge: t("شارة", "Badge")
    };
    return map[source] || source || "—";
  };

  function exportCsv(filename, header, rows) {
    CA.util.download(filename, CA.util.csv([header, ...rows]), "text/csv;charset=utf-8");
    CA.ui.toast(t("تم تصدير الملف", "File exported"));
  }

  function searchField(placeholder, onInput) {
    const input = el("input", { class: "input", type: "search", placeholder });
    input.addEventListener("input", CA.util.debounce(() => onInput(input.value.trim()), 180));
    return el("div", { class: "search-field" }, icon("search", 16), input);
  }

  function emptyCard(options) {
    return el("section", { class: "card" }, CA.ui.empty(options));
  }

  function chart(rows) {
    const max = Math.max(1, ...rows.map((r) => Math.max(r.users, r.enrollments)));
    return el("div", { class: "week-chart" }, rows.map((row, index) => {
      const date = new Date(row.label);
      const isToday = index === rows.length - 1;
      return el("div", { class: `week-col ${isToday ? "today" : ""}` },
        el("span", { class: "week-value", text: String(row.users) }),
        el("div", { class: "week-bar-wrap", title: `${row.users} ${t("مستخدم", "users")} · ${row.enrollments} ${t("تسجيل", "enrollments")}` },
          el("div", { class: "week-bar", style: { height: `${Math.max(5, Math.round((row.users / max) * 100))}%` } })),
        el("span", { class: "week-day", text: new Intl.DateTimeFormat(CA.i18n.get() === "ar" ? "ar-EG" : "en-US", { weekday: "short" }).format(date) }),
        el("span", { class: "week-sub", text: `+${row.enrollments}` }));
    }));
  }

  function auditList(rows, compact = false) {
    if (!rows.length) return CA.ui.empty({ iconName: "activity", title: t("لا نشاط بعد", "No activity yet") });
    return el("div", { class: "audit" }, rows.map((row) => el("div", { class: "audit-row" },
      el("span", { class: "audit-dot" }),
      el("div", { class: "audit-copy" },
        el("strong", { text: row.action }),
        el("p", { text: CA.pick(row.detail) }),
        el("small", { text: `${row.actor ? row.actor.name + " · " : ""}${CA.util.relTime(row.createdAt, CA.i18n.get())}` })))));
  }

  function userCell(profile, size = 32) {
    if (!profile) return el("span", { class: "muted", text: "—" });
    return el("div", { class: "cell-user" },
      CA.ui.avatar(profile, size),
      el("div", null, el("strong", { text: profile.name }), el("span", { text: profile.email || roleLabel(profile.role) })));
  }

  /* ------------------------------- overview ------------------------------- */
  CA.pages.admin = (() => {
    async function render(view) {
      const data = await CA.api.adminOverview();
      const s = data.stats;
      const topRows = data.topCourses.map((course) => el("tr", null,
        el("td", null, el("div", { class: "cell-user" },
          el("span", { class: "state-icon", style: { width: "32px", height: "32px", borderRadius: "8px", margin: 0 } }, icon("book", 14)),
          el("div", null, el("strong", { text: CA.pick(course.title) }), el("span", { text: course.instructor?.name || "—" })))),
        el("td", { class: "num", text: String(course.students) }),
        el("td", null, el("span", { class: "rating" }, icon("star", 12), Number(course.rating || 0).toFixed(1))),
        el("td", null, statusPill(course.status))));

      const quick = el("div", { class: "grid-auto" },
        [["#/admin/users", "users", t("المستخدمون", "Users"), t("الأدوار والحسابات", "Roles & accounts")],
         ["#/admin/courses", "book", t("الكورسات", "Courses"), t("المراجعة والنشر", "Review & publish")],
         ["#/admin/categories", "tag", t("التصنيفات", "Categories"), t("تنظيم المحتوى", "Organize content")],
         ["#/admin/questions", "clipboard", t("بنك الأسئلة", "Question bank"), t("كل أسئلة المنصة", "All platform questions")],
         ["#/admin/rewards", "award", t("المكافآت", "Rewards"), t("XP والشارات", "XP & badges")],
         ["#/admin/audit", "shield", t("سجل التدقيق", "Audit log"), t("كل العمليات", "Every action")]]
          .map(([href, iconName, title, sub]) => el("a", { class: "category-card", href },
            el("span", { class: "category-ico" }, icon(iconName, 18)),
            el("span", null, el("strong", { text: title }), el("span", { text: sub })))));

      const exportSummary = () => exportCsv("platform-summary.csv",
        ["metric", "value"],
        [["users", s.users], ["students", s.students], ["teachers", s.teachers], ["admins", s.admins],
         ["courses", s.courses], ["published_courses", s.published], ["lessons", s.lessons],
         ["enrollments", s.enrollments], ["quiz_average", s.quizAverage], ["active_today", s.activeToday],
         ["challenge_submissions", s.challengeSubmissions]]);

      const head = CA.ui.pageHead({
        kicker: t("مركز القيادة", "Command center"),
        title: t("نظرة عامة على المنصة", "Platform overview"),
        subtitle: t("صحة المنصة، النمو، المحتوى والنشاط في لوحة واحدة. كل الإجراءات تُسجَّل في سجل التدقيق.", "Platform health, growth, content and activity in one place. Every action is written to the audit log."),
        actions: el("div", { class: "row gap-sm" },
          el("button", { class: "btn btn-ghost", type: "button", onclick: exportSummary }, icon("download", 15), t("تصدير CSV", "Export CSV")),
          el("a", { class: "btn btn-primary", href: "#/admin/notifications" }, icon("send", 15), t("إشعار عام", "Broadcast")))
      });

      const stats = el("div", { class: "stat-grid" },
        CA.ui.statCard({ label: t("المستخدمون", "Users"), value: CA.util.num(s.users), iconName: "users", sub: `${s.students} ${t("طالب", "students")}` }),
        CA.ui.statCard({ label: t("الكورسات", "Courses"), value: CA.util.num(s.courses), iconName: "book", sub: `${s.published} ${t("منشور", "published")}`, accent: "xp" }),
        CA.ui.statCard({ label: t("التسجيلات", "Enrollments"), value: CA.util.num(s.enrollments), iconName: "graduation" }),
        CA.ui.statCard({ label: t("نشط اليوم", "Active today"), value: CA.util.num(s.activeToday), iconName: "activity", accent: "streak" }),
        CA.ui.statCard({ label: t("متوسط الاختبارات", "Quiz average"), value: `${s.quizAverage}%`, iconName: "clipboard" }),
        CA.ui.statCard({ label: t("التسليمات", "Submissions"), value: CA.util.num(s.submissions), iconName: "inbox" }));

      const growth = el("section", { class: "card" },
        el("div", { class: "card-head" },
          el("div", null, el("span", { class: "kicker", text: t("النمو", "Growth") }), el("h2", { text: t("تسجيلات آخر 7 أيام", "Signups, last 7 days") })),
          el("span", { class: "badge badge-soft", text: t("مستخدمون", "Users") })),
        chart(data.signups),
        el("div", { class: "chart-summary" },
          el("div", null, el("strong", { text: String(s.students) }), el("span", { text: t("إجمالي الطلاب", "Total students") })),
          el("div", null, el("strong", { text: String(s.teachers) }), el("span", { text: t("المدرّسون", "Teachers") })),
          el("div", null, el("strong", { text: `${s.completionRate}%` }), el("span", { text: t("تقدّم تقريبي", "Approx. completion") }))));

      const topCourses = el("section", { class: "card", style: { marginBlockStart: "16px" } },
        el("div", { class: "card-head" },
          el("div", null, el("span", { class: "kicker", text: t("المحتوى", "Content") }), el("h2", { text: t("الكورسات الأعلى تسجيلًا", "Most enrolled courses") })),
          el("a", { class: "text-link", href: "#/admin/courses" }, t("إدارة", "Manage"))),
        el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("الكورس", "Course"), t("الطلاب", "Students"), t("التقييم", "Rating"), t("الحالة", "Status")].map((h) => el("th", { text: h })))),
          el("tbody", null, topRows))));

      const quickCard = el("section", { class: "card", style: { marginBlockStart: "16px" } },
        el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("أدوات", "Tools") }), el("h2", { text: t("إدارة سريعة", "Quick management") }))),
        quick);

      const auditCard = el("section", { class: "card" },
        el("div", { class: "card-head" },
          el("div", null, el("span", { class: "kicker", text: t("التدقيق", "Audit") }), el("h2", { text: t("آخر العمليات", "Recent activity") })),
          el("a", { class: "text-link", href: "#/admin/audit" }, t("الكل", "All"))),
        auditList(data.recent));

      const summaryCard = el("section", { class: "card", style: { marginBlockStart: "16px" } },
        el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("البنية", "Structure") }), el("h2", { text: t("ملخص المحتوى", "Content summary") }))),
        el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: t("الدروس", "Lessons") }), el("strong", { class: "num", text: String(s.lessons) })),
        el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: t("الكورسات المنشورة", "Published courses") }), el("strong", { class: "num", text: `${s.published}/${s.courses}` })),
        el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: t("حلول التحديات", "Challenge solutions") }), el("strong", { class: "num", text: String(s.challengeSubmissions) })),
        el("div", { class: "hint muted tiny", style: { marginBlockStart: "10px" }, text: t("ملاحظة: هذه بيانات تجريبية محلية وليست متصلة بـ Supabase.", "Note: this is local demo data, not connected to Supabase.") }));

      view.replaceChildren(el("div", null,
        head,
        stats,
        el("div", { class: "teacher-grid" },
          el("div", null, growth, topCourses, quickCard),
          el("div", null, auditCard, summaryCard))));
    }
    return { render };
  })();

  /* --------------------------------- users -------------------------------- */
  CA.pages.adminUsers = (() => {
    async function editUser(row, redraw) {
      const name = el("input", { class: "input", value: row.name, maxlength: "80" });
      const role = el("select", { class: "input" }, ["student", "teacher", "admin"].map((r) => new Option(roleLabel(r), r, false, row.role === r)));
      const status = el("select", { class: "input" }, [["active", t("نشط", "Active")], ["suspended", t("موقوف", "Suspended")]].map(([v, l]) => new Option(l, v, false, (row.status || "active") === v)));
      const value = await CA.ui.modal({
        title: t("تعديل مستخدم", "Edit user"),
        body: el("div", { class: "stack" },
          el("div", { class: "row gap-sm" }, CA.ui.avatar(row, 42), el("div", null, el("strong", { text: row.name }), el("p", { class: "muted tiny", text: row.email }))),
          el("label", { class: "field" }, el("span", { text: t("الاسم", "Name") }), name),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("الدور", "Role") }), role),
            el("label", { class: "field" }, el("span", { text: t("الحالة", "Status") }), status)),
          el("p", { class: "hint muted tiny", text: t("لا يمكن منح دور مدير لحسابك أو تعديل حسابك من هذه الشاشة. التغييرات تُسجَّل في سجل التدقيق.", "You cannot grant admin to yourself or edit your own account here. Changes are written to the audit log.") })),
        actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true }]
      });
      if (value !== "save") return;
      try {
        await CA.api.adminUpdateUser(row.id, { name: name.value.trim(), role: role.value, status: status.value });
        CA.ui.toast(t("تم تحديث المستخدم", "User updated"));
        redraw();
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    }

    async function render(view) {
      let rows = await CA.api.adminUsers();
      let needle = "";
      let role = "all";
      const body = el("div");
      const self = CA.session.userId();

      function draw() {
        const filtered = rows.filter((row) => {
          const hay = `${row.name} ${row.email}`.toLowerCase();
          return (!needle || hay.includes(needle)) && (role === "all" || row.role === role);
        });
        if (!filtered.length) { body.replaceChildren(CA.ui.empty({ iconName: "users", title: t("لا نتائج", "No users found"), text: t("جرّب بحثًا أو دورًا مختلفًا.", "Try a different search or role.") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("المستخدم", "User"), t("الدور", "Role"), t("الحالة", "Status"), t("XP", "XP"), t("انضم", "Joined"), t("آخر نشاط", "Last active"), ""].map((h) => el("th", { text: h })))),
          el("tbody", null, filtered.map((row) => el("tr", null,
            el("td", null, el("div", { class: "cell-user" }, CA.ui.avatar(row, 34),
              el("div", null, el("strong", { text: row.name }), el("span", { text: row.email })))),
            el("td", null, el("span", { class: `badge ${row.role === "admin" ? "" : "badge-soft"}`, text: roleLabel(row.role) })),
            el("td", null, statusPill(row.status || "active")),
            el("td", { class: "num", text: row.role === "student" ? CA.util.num(row.xp) : "—" }),
            el("td", { class: "small", text: CA.util.dateFmt(row.joinedAt, CA.i18n.get()) }),
            el("td", { class: "small", text: row.lastActive ? CA.util.relTime(row.lastActive, CA.i18n.get()) : "—" }),
            el("td", null, el("div", { class: "actions" },
              row.id === self
                ? el("span", { class: "badge badge-soft", text: t("أنت", "You") })
                : el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => editUser(row, async () => { rows = await CA.api.adminUsers(); draw(); }) }, icon("edit", 13), t("تعديل", "Edit"))))))))));
      }

      const roleFilter = el("select", { class: "input select", style: { maxWidth: "170px" } },
        [["all", t("كل الأدوار", "All roles")], ["student", roleLabel("student")], ["teacher", roleLabel("teacher")], ["admin", roleLabel("admin")]]
          .map(([v, l]) => new Option(l, v)));
      roleFilter.addEventListener("change", () => { role = roleFilter.value; draw(); });
      const search = searchField(t("ابحث بالاسم أو البريد…", "Search by name or email…"), (value) => { needle = value.toLowerCase(); draw(); });
      const exportRows = () => exportCsv("users.csv",
        ["id", "name", "email", "role", "status", "xp", "joined", "last_active"],
        rows.map((r) => [r.id, r.name, r.email, r.role, r.status || "active", r.xp || 0, r.joinedAt || "", r.lastActive || ""]));

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("الأشخاص", "People"),
          title: t("المستخدمون", "Users"),
          subtitle: t("الأدوار تُفرض في طبقة البيانات. لا يمكن تعديل حسابك أو إزالة آخر مدير.", "Roles are enforced at the data layer. You cannot edit your own account or remove the last admin."),
          actions: el("button", { class: "btn btn-primary", type: "button", onclick: exportRows }, icon("download", 15), t("تصدير CSV", "Export CSV"))
        }),
        el("div", { class: "toolbar" }, search, roleFilter),
        body));
    }
    return { render };
  })();

  /* -------------------------------- courses ------------------------------- */
  CA.pages.adminCourses = (() => {
    async function createCourse(categories, instructors) {
      const ar = el("input", { class: "input", placeholder: t("أساسيات JavaScript", "JavaScript Fundamentals") });
      const en = el("input", { class: "input", dir: "ltr", placeholder: "JavaScript Fundamentals" });
      const cat = el("select", { class: "input" }, categories.map((c) => new Option(CA.pick(c.name), c.id)));
      const level = el("select", { class: "input" }, [["beginner", t("مبتدئ", "Beginner")], ["intermediate", t("متوسط", "Intermediate")], ["advanced", t("متقدم", "Advanced")]].map(([v, l]) => new Option(l, v)));
      const lang = el("input", { class: "input", dir: "ltr", value: "JavaScript" });
      const owner = el("select", { class: "input" }, instructors.map((p) => new Option(p.name, p.id)));
      const price = el("input", { class: "input", type: "number", min: "0", value: "0" });
      const published = el("input", { type: "checkbox", checked: true });
      const value = await CA.ui.modal({
        title: t("كورس جديد", "New course"),
        size: "lg",
        body: el("div", { class: "stack" },
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("العنوان بالعربية", "Title (Arabic)") }), ar),
            el("label", { class: "field" }, el("span", { text: t("العنوان بالإنجليزية", "Title (English)") }), en)),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("التصنيف", "Category") }), cat),
            el("label", { class: "field" }, el("span", { text: t("المستوى", "Level") }), level)),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("اللغة/التقنية", "Language") }), lang),
            el("label", { class: "field" }, el("span", { text: t("السعر", "Price") }), price)),
          el("label", { class: "field" }, el("span", { text: t("المدرّب المسؤول", "Assigned instructor") }), owner),
          el("label", { class: "check" }, published, el("span", { text: t("نشر الكورس مباشرة", "Publish immediately") }))),
        actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("إنشاء", "Create"), value: "save", primary: true, onClick: () => {
          if (!ar.value.trim() && !en.value.trim()) { ar.focus(); CA.ui.toast(t("أدخل عنوانًا", "Enter a title"), "error"); return false; }
          return true;
        } }]
      });
      if (value !== "save") return;
      try {
        const saved = await CA.api.saveCourse({
          title: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
          category: cat.value, level: level.value, language: lang.value.trim() || "JavaScript",
          instructorId: owner.value, price: Number(price.value) || 0, published: published.checked
        });
        CA.ui.toast(t("تم إنشاء الكورس", "Course created"));
        location.hash = `#/teacher/course/${saved.id}`;
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    }

    async function render(view) {
      let rows = await CA.api.adminCourses();
      const [categories, instructors] = await Promise.all([CA.api.getCategories(), CA.api.listInstructors()]);
      let needle = "";
      let status = "all";
      const body = el("div");
      const catName = (id) => CA.pick(categories.find((c) => c.id === id)?.name || id);

      function draw() {
        const filtered = rows.filter((row) => {
          const hay = `${CA.pick(row.title)} ${row.instructor?.name || ""} ${row.language} ${catName(row.category)}`.toLowerCase();
          return (!needle || hay.includes(needle)) && (status === "all" || row.status === status);
        });
        if (!filtered.length) { body.replaceChildren(CA.ui.empty({ iconName: "book", title: t("لا كورسات", "No courses"), text: t("جرّب تغيير الفلاتر أو أنشئ كورسًا.", "Change filters or create a course.") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("الكورس", "Course"), t("المدرّب", "Instructor"), t("التصنيف", "Category"), t("الطلاب", "Students"), t("الدروس", "Lessons"), t("الحالة", "Status"), ""].map((h) => el("th", { text: h })))),
          el("tbody", null, filtered.map((row) => el("tr", null,
            el("td", null, el("div", { class: "cell-user" },
              el("span", { class: "state-icon", style: { width: "32px", height: "32px", borderRadius: "8px", margin: 0 } }, icon("book", 14)),
              el("div", null, el("strong", { text: CA.pick(row.title) }), el("span", { text: `${row.language} · ${CA.ui.levelLabel(row.level)}` })))),
            el("td", { class: "small", text: row.instructor?.name || "—" }),
            el("td", { class: "small", text: catName(row.category) }),
            el("td", { class: "num", text: String(row.students) }),
            el("td", { class: "num", text: String(row.lessonsCount) }),
            el("td", null, statusPill(row.status)),
            el("td", null, el("div", { class: "actions" },
              el("button", { class: "btn btn-ghost btn-sm", type: "button", title: t("تمييز", "Feature"), onclick: async () => {
                try { await CA.api.saveCourse({ id: row.id, featured: !row.featured }); rows = await CA.api.adminCourses(); draw(); }
                catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
              } }, icon("star", 13)),
              el("button", { class: "btn btn-ghost btn-sm", type: "button", title: t("نشر/إخفاء", "Publish/hide"), onclick: async () => {
                try { await CA.api.saveCourse({ id: row.id, published: !row.published }); rows = await CA.api.adminCourses(); draw(); }
                catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
              } }, icon(row.published ? "eyeOff" : "eye", 13)),
              el("a", { class: "btn btn-ghost btn-sm", href: `#/teacher/course/${row.id}` }, icon("edit", 13), t("تحرير", "Edit")),
              el("a", { class: "btn btn-ghost btn-sm", href: `#/courses/${row.id}` }, icon("external", 13))))))))));
      }

      const statusFilter = el("select", { class: "input select", style: { maxWidth: "170px" } },
        [["all", t("كل الحالات", "All statuses")], ["published", t("منشور", "Published")], ["draft", t("مسودة", "Draft")], ["archived", t("مؤرشف", "Archived")]]
          .map(([v, l]) => new Option(l, v)));
      statusFilter.addEventListener("change", () => { status = statusFilter.value; draw(); });
      const search = searchField(t("ابحث في الكورسات…", "Search courses…"), (value) => { needle = value.toLowerCase(); draw(); });
      const exportRows = () => exportCsv("courses.csv",
        ["id", "title", "instructor", "category", "level", "language", "students", "lessons", "status", "featured", "rating"],
        rows.map((r) => [r.id, CA.pick(r.title), r.instructor?.name || "", catName(r.category), r.level, r.language, r.students, r.lessonsCount, r.status, r.featured, r.rating]));

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("إدارة المحتوى", "Content management"),
          title: t("الكورسات", "Courses"),
          subtitle: t("راجع كل الكورسات، غيّر النشر أو التمييز، وافتح محرر أي كورس. حذف/أرشفة كورس عليه طلاب ممنوع.", "Review every course, toggle publishing or featuring, and open any course editor. Archiving a course with students is blocked."),
          actions: el("div", { class: "row gap-sm" },
            el("button", { class: "btn btn-ghost", type: "button", onclick: exportRows }, icon("download", 15), t("CSV", "CSV")),
            el("button", { class: "btn btn-primary", type: "button", onclick: () => createCourse(categories, instructors) }, icon("plus", 15), t("كورس جديد", "New course")))
        }),
        el("div", { class: "toolbar" }, search, statusFilter),
        body));
    }
    return { render };
  })();

  /* ------------------------------- categories ----------------------------- */
  CA.pages.adminCategories = (() => {
    const ICONS = ["tag", "code", "layers", "zap", "terminal", "grid", "database", "cpu", "bag", "globe", "book", "graduation"];

    function categoryModal(category, redraw) {
      const ar = el("input", { class: "input", value: category?.name?.ar || "" });
      const en = el("input", { class: "input", dir: "ltr", value: category?.name?.en || "" });
      const iconPick = el("select", { class: "input" }, ICONS.map((name) => new Option(name, name, false, (category?.icon || "tag") === name)));
      const color = el("input", { class: "input", type: "color", value: category?.color || "#06D6A0" });
      CA.ui.modal({
        title: category ? t("تعديل التصنيف", "Edit category") : t("تصنيف جديد", "New category"),
        body: el("div", { class: "stack" },
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("الاسم بالعربية", "Name (Arabic)") }), ar),
            el("label", { class: "field" }, el("span", { text: t("الاسم بالإنجليزية", "Name (English)") }), en)),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("الأيقونة", "Icon") }), iconPick),
            el("label", { class: "field" }, el("span", { text: t("اللون", "Color") }), color)),
          el("div", { class: "row gap-sm" }, el("span", { class: "category-ico", style: { "--primary": color.value } }, icon(iconPick.value, 18)), el("span", { class: "muted tiny", text: t("معاينة الأيقونة", "Icon preview") }))),
        actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true, onClick: () => {
          if (!ar.value.trim() && !en.value.trim()) { ar.focus(); CA.ui.toast(t("أدخل اسمًا", "Enter a name"), "error"); return false; }
          return true;
        } }]
      }).then(async (value) => {
        if (value !== "save") return;
        try {
          await CA.api.saveCategory({
            id: category?.id,
            name: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
            icon: iconPick.value, color: color.value
          });
          CA.ui.toast(t("تم حفظ التصنيف", "Category saved"));
          redraw();
        } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      });
    }

    async function render(view) {
      let rows = await CA.api.adminCategories();
      let needle = "";
      const body = el("div");

      function draw() {
        const filtered = rows.filter((row) => !needle || CA.pick(row.name).toLowerCase().includes(needle));
        if (!filtered.length) { body.replaceChildren(CA.ui.empty({ iconName: "tag", title: t("لا تصنيفات", "No categories"), text: t("أنشئ تصنيفًا لتنظيم الكورسات.", "Create a category to organize courses.") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("التصنيف", "Category"), t("الكورسات", "Courses"), t("المعرّف", "ID"), ""].map((h) => el("th", { text: h })))),
          el("tbody", null, filtered.map((row) => el("tr", null,
            el("td", null, el("div", { class: "cell-user" },
              el("span", { class: "category-ico", style: { width: "34px", height: "34px", color: row.color, background: `${row.color}22` } }, icon(row.icon || "tag", 16)),
              el("div", null, el("strong", { text: CA.pick(row.name) }), el("span", { text: row.name?.en && row.name?.ar ? `${row.name.ar} · ${row.name.en}` : "" })))),
            el("td", { class: "num", text: String(row.courses) }),
            el("td", null, el("code", { class: "tiny ltr", text: row.id })),
            el("td", null, el("div", { class: "actions" },
              el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => categoryModal(row, async () => { rows = await CA.api.adminCategories(); draw(); }) }, icon("edit", 13), t("تعديل", "Edit")),
              el("button", { class: "btn btn-ghost btn-sm", type: "button", disabled: row.courses > 0, title: row.courses ? t("التصنيف مستخدم", "Category in use") : t("حذف", "Delete"), onclick: async () => {
                if (!await CA.ui.confirm({ title: t("حذف التصنيف", "Delete category"), message: t("لا يمكن التراجع عن هذا الإجراء.", "This cannot be undone."), confirmText: t("حذف", "Delete"), danger: true })) return;
                try { await CA.api.deleteCategory(row.id); CA.ui.toast(t("تم حذف التصنيف", "Category deleted")); rows = await CA.api.adminCategories(); draw(); }
                catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
              } }, icon("trash", 13))))))))));
      }

      const search = searchField(t("ابحث في التصنيفات…", "Search categories…"), (value) => { needle = value.trim().toLowerCase(); draw(); });
      const exportRows = () => exportCsv("categories.csv", ["id", "name_ar", "name_en", "icon", "color", "courses"],
        rows.map((r) => [r.id, r.name?.ar || "", r.name?.en || "", r.icon, r.color, r.courses]));

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("التنظيم", "Taxonomy"),
          title: t("التصنيفات", "Categories"),
          subtitle: t("تصنيفات الكورسات تُستخدم في الفلاتر والصفحة الرئيسية. لا يمكن حذف تصنيف مرتبط بكورسات.", "Course categories power filters and the landing page. A category linked to courses cannot be deleted."),
          actions: el("div", { class: "row gap-sm" },
            el("button", { class: "btn btn-ghost", type: "button", onclick: exportRows }, icon("download", 15), t("CSV", "CSV")),
            el("button", { class: "btn btn-primary", type: "button", onclick: () => categoryModal(null, async () => { rows = await CA.api.adminCategories(); draw(); }) }, icon("plus", 15), t("تصنيف جديد", "New category")))
        }),
        el("div", { class: "toolbar" }, search),
        body));
    }
    return { render };
  })();

  /* --------------------------------- content ------------------------------ */
  CA.pages.adminContent = (() => {
    async function render(view) {
      const [rows, courses] = await Promise.all([CA.api.adminContent(), CA.api.adminCourses()]);
      let needle = "";
      let courseId = "all";
      const body = el("div");

      function draw() {
        const filtered = rows.filter((row) => {
          const hay = `${CA.pick(row.lesson.title)} ${CA.pick(row.course.title)} ${CA.pick(row.module.title)}`.toLowerCase();
          return (!needle || hay.includes(needle)) && (courseId === "all" || row.course.id === courseId);
        });
        if (!filtered.length) { body.replaceChildren(CA.ui.empty({ iconName: "layers", title: t("لا دروس", "No lessons"), text: t("غيّر الفلاتر أو أضف دروسًا من محرر الكورس.", "Change filters or add lessons in the course editor.") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("الدرس", "Lesson"), t("الكورس", "Course"), t("الوحدة", "Module"), t("النوع", "Type"), t("المدة", "Minutes"), t("الحالة", "Status"), ""].map((h) => el("th", { text: h })))),
          el("tbody", null, filtered.map((row) => el("tr", null,
            el("td", null, el("div", { class: "cell-user" },
              el("span", { class: "state-icon", style: { width: "30px", height: "30px", borderRadius: "8px", margin: 0 } }, icon(row.lesson.type === "video" ? "play" : row.lesson.type === "code" ? "terminal" : "file", 13)),
              el("div", null, el("strong", { text: CA.pick(row.lesson.title) }), el("span", { text: row.lesson.preview ? t("معاينة مجانية", "Free preview") : "" })))),
            el("td", { class: "small", text: CA.pick(row.course.title) }),
            el("td", { class: "small", text: CA.pick(row.module.title) }),
            el("td", null, el("span", { class: "badge badge-soft", text: typeLabel(row.lesson.type) })),
            el("td", { class: "num", text: `${row.lesson.minutes} ${t("د", "m")}` }),
            el("td", null, statusPill(row.lesson.published ? "published" : "draft")),
            el("td", null, el("div", { class: "actions" },
              el("a", { class: "btn btn-ghost btn-sm", href: `#/teacher/course/${row.course.id}` }, icon("edit", 13), t("تحرير", "Edit")),
              el("a", { class: "btn btn-ghost btn-sm", href: `#/lessons/${row.lesson.id}` }, icon("eye", 13))))))))));
      }

      const courseFilter = el("select", { class: "input select", style: { maxWidth: "230px" } },
        [["all", t("كل الكورسات", "All courses")], ...courses.map((c) => [c.id, CA.pick(c.title)])].map(([v, l]) => new Option(l, v)));
      courseFilter.addEventListener("change", () => { courseId = courseFilter.value; draw(); });
      const search = searchField(t("ابحث في الدروس…", "Search lessons…"), (value) => { needle = value.trim().toLowerCase(); draw(); });
      const exportRows = () => exportCsv("lessons.csv", ["lesson_id", "lesson", "course", "course_id", "module", "type", "minutes", "published", "preview"],
        rows.map((r) => [r.lesson.id, CA.pick(r.lesson.title), CA.pick(r.course.title), r.course.id, CA.pick(r.module.title), r.lesson.type, r.lesson.minutes, r.lesson.published, r.lesson.preview]));
      const published = rows.filter((r) => r.lesson.published).length;

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("كل الدروس", "Every lesson"),
          title: t("إدارة المحتوى", "Content library"),
          subtitle: t("عرض شامل لكل الدروس عبر الكورسات؛ التحرير يتم من محرر الكورس مع فحص ملكية المدرّب.", "A cross-course lesson index. Editing happens in the course editor with instructor ownership checks."),
          actions: el("button", { class: "btn btn-primary", type: "button", onclick: exportRows }, icon("download", 15), t("تصدير CSV", "Export CSV"))
        }),
        el("div", { class: "stat-grid" },
          CA.ui.statCard({ label: t("الدروس", "Lessons"), value: String(rows.length), iconName: "layers" }),
          CA.ui.statCard({ label: t("منشورة", "Published"), value: String(published), iconName: "eye", accent: "xp" }),
          CA.ui.statCard({ label: t("كورسات", "Courses"), value: String(courses.length), iconName: "book" })),
        el("div", { class: "toolbar" }, search, courseFilter),
        body));
    }
    return { render };
  })();

  /* -------------------------------- questions ----------------------------- */
  CA.pages.adminQuestions = (() => {
    async function render(view) {
      const [rows, quizzes] = await Promise.all([CA.api.adminQuestions(), CA.api.adminQuizList()]);
      let needle = "";
      let quizId = "all";
      const body = el("div");

      function answerText(q) {
        if (Array.isArray(q.answer)) {
          if (q.type === "order") return q.options.map((o, i) => `${i + 1}. ${CA.pick(o)}`).join(" → ");
          return q.answer.join(" | ");
        }
        if (["mcq", "tf"].includes(q.type) && q.options?.[q.answer]) return `${Number(q.answer) + 1}. ${CA.pick(q.options[q.answer])}`;
        return String(q.answer ?? "—");
      }

      function draw() {
        const filtered = rows.filter((row) => {
          const hay = `${CA.pick(row.prompt)} ${CA.pick(row.quiz?.title)} ${row.type}`.toLowerCase();
          return (!needle || hay.includes(needle)) && (quizId === "all" || String(row.quiz?.id) === quizId);
        });
        if (!filtered.length) { body.replaceChildren(CA.ui.empty({ iconName: "clipboard", title: t("لا أسئلة", "No questions"), text: t("أنشئ الأسئلة من محرر الكورس أو جرّب فلترًا آخر.", "Create questions in the course editor or try another filter.") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("السؤال", "Question"), t("الاختبار", "Quiz"), t("النوع", "Type"), t("الإجابة", "Answer key"), t("النقاط", "Points"), ""].map((h) => el("th", { text: h })))),
          el("tbody", null, filtered.map((row) => el("tr", null,
            el("td", { style: { minWidth: "220px" } }, el("div", null, el("strong", { text: CA.pick(row.prompt) }), el("span", { class: "muted tiny", text: row.explanation ? CA.pick(row.explanation) : "" }))),
            el("td", null, el("div", null, el("strong", { class: "small", text: CA.pick(row.quiz?.title || "") }), el("span", { class: "muted tiny", text: row.quiz?.course ? CA.pick(row.quiz.course.title) : "" }))),
            el("td", null, el("span", { class: "badge badge-soft", text: typeLabel(row.type) })),
            el("td", null, el("code", { class: "tiny ltr", text: answerText(row) })),
            el("td", { class: "num", text: String(row.points || 1) }),
            el("td", null, el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
              if (!await CA.ui.confirm({ title: t("حذف السؤال", "Delete question"), message: t("سيُحذف السؤال من الاختبار نهائيًا.", "The question will be permanently removed from the quiz."), confirmText: t("حذف", "Delete"), danger: true })) return;
              try { await CA.api.deleteQuestion(row.quiz.id, row.id); CA.ui.toast(t("تم حذف السؤال", "Question deleted")); rows = await CA.api.adminQuestions(); draw(); }
              catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
            } }, icon("trash", 13)))))))));
      }

      const quizFilter = el("select", { class: "input select", style: { maxWidth: "230px" } },
        [["all", t("كل الاختبارات", "All quizzes")], ...quizzes.map((q) => [String(q.id), CA.pick(q.title)])].map(([v, l]) => new Option(l, v)));
      quizFilter.addEventListener("change", () => { quizId = quizFilter.value; draw(); });
      const search = searchField(t("ابحث في الأسئلة…", "Search questions…"), (value) => { needle = value.trim().toLowerCase(); draw(); });
      const exportRows = () => exportCsv("question-bank.csv", ["question_id", "quiz", "course", "type", "prompt", "answer_key", "points"],
        rows.map((r) => [r.id, CA.pick(r.quiz?.title || ""), r.quiz?.course ? CA.pick(r.quiz.course.title) : "", r.type, CA.pick(r.prompt), answerText(r), r.points || 1]));

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("التقييم", "Assessment"),
          title: t("بنك الأسئلة", "Question bank"),
          subtitle: t("مفاتيح الإجابة ظاهرة للمدير فقط. الطلاب لا يستلمون الإجابات قبل التصحيح.", "Answer keys are visible to admins only. Students never receive keys before grading."),
          actions: el("button", { class: "btn btn-primary", type: "button", onclick: exportRows }, icon("download", 15), t("تصدير CSV", "Export CSV"))
        }),
        el("div", { class: "toolbar" }, search, quizFilter),
        body));
    }
    return { render };
  })();

  /* -------------------------------- challenges ---------------------------- */
  CA.pages.adminChallenges = (() => {
    function challengeModal(challenge, redraw) {
      const ar = el("input", { class: "input", value: challenge?.title?.ar || "" });
      const en = el("input", { class: "input", dir: "ltr", value: challenge?.title?.en || "" });
      const desc = el("textarea", { class: "input", rows: "3", text: challenge?.description || "" });
      const difficulty = el("select", { class: "input" }, [["easy", t("سهل", "Easy")], ["medium", t("متوسط", "Medium")], ["hard", t("صعب", "Hard")]].map(([v, l]) => new Option(l, v, false, challenge?.difficulty === v)));
      const language = el("select", { class: "input" }, ["JavaScript", "Python", "C++"].map((l) => new Option(l, l, false, challenge?.language === l)));
      const xp = el("input", { class: "input", type: "number", min: "10", max: "500", step: "5", value: challenge?.xp || 50 });
      const entry = el("input", { class: "input", dir: "ltr", value: challenge?.entry || "solve" });
      const starter = el("textarea", { class: "input", rows: "5", dir: "ltr", text: challenge?.starterCode || "function solve() {\n  // your code\n}\n" });
      const publicTests = el("textarea", { class: "input", rows: "4", dir: "ltr", text: JSON.stringify(challenge?.publicTests || [{ args: [], expected: null }], null, 2) });
      const hiddenTests = el("textarea", { class: "input", rows: "4", dir: "ltr", text: JSON.stringify(challenge?.hiddenTests || [], null, 2) });
      const published = el("input", { type: "checkbox", checked: challenge?.published === true });
      const manual = el("input", { type: "checkbox", checked: !!challenge?.manualReview });
      CA.ui.modal({
        title: challenge ? t("تعديل التحدي", "Edit challenge") : t("تحدٍ جديد", "New challenge"),
        size: "lg",
        body: el("div", { class: "stack" },
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("العنوان بالعربية", "Title (Arabic)") }), ar),
            el("label", { class: "field" }, el("span", { text: t("العنوان بالإنجليزية", "Title (English)") }), en)),
          el("label", { class: "field" }, el("span", { text: t("الوصف", "Description") }), desc),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("الصعوبة", "Difficulty") }), difficulty),
            el("label", { class: "field" }, el("span", { text: t("اللغة", "Language") }), language),
            el("label", { class: "field" }, el("span", { text: "XP" }), xp)),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("دالة الدخول", "Entry function") }), entry),
            el("label", { class: "field" }, el("span", { text: t("الكود الابتدائي", "Starter code") }), starter)),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("اختبارات عامة (JSON)", "Public tests (JSON)") }), publicTests),
            el("label", { class: "field" }, el("span", { text: t("اختبارات مخفية (JSON)", "Hidden tests (JSON)") }), hiddenTests)),
          el("div", { class: "row gap-lg wrap" },
            el("label", { class: "check" }, published, el("span", { text: t("منشور", "Published") })),
            el("label", { class: "check" }, manual, el("span", { text: t("يحتاج مراجعة يدوية", "Manual review") }))),
          el("p", { class: "hint muted tiny", text: t("الاختبارات المخفية لا تُرسل إلى واجهة الطالب إطلاقًا.", "Hidden tests are never sent to the student client.") })),
        actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true, onClick: () => {
          try { JSON.parse(publicTests.value || "[]"); JSON.parse(hiddenTests.value || "[]"); }
          catch { CA.ui.toast(t("صيغة JSON غير صحيحة", "Invalid JSON"), "error"); return false; }
          if (!ar.value.trim() && !en.value.trim()) { ar.focus(); return false; }
          return true;
        } }]
      }).then(async (value) => {
        if (value !== "save") return;
        try {
          await CA.api.saveChallenge({
            id: challenge?.id,
            title: { ar: ar.value.trim() || en.value.trim(), en: en.value.trim() || ar.value.trim() },
            description: desc.value.trim(), difficulty: difficulty.value, language: language.value,
            xp: Number(xp.value) || 50, entry: entry.value.trim() || "solve", starterCode: starter.value,
            published: published.checked, manualReview: manual.checked,
            publicTests: JSON.parse(publicTests.value || "[]"), hiddenTests: JSON.parse(hiddenTests.value || "[]")
          });
          CA.ui.toast(t("تم حفظ التحدي", "Challenge saved"));
          redraw();
        } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      });
    }

    async function render(view) {
      let rows = await CA.api.adminChallenges();
      let needle = "";
      let difficulty = "all";
      const body = el("div");

      function draw() {
        const filtered = rows.filter((row) => {
          const hay = `${CA.pick(row.title)} ${row.language} ${row.description}`.toLowerCase();
          return (!needle || hay.includes(needle)) && (difficulty === "all" || row.difficulty === difficulty);
        });
        if (!filtered.length) { body.replaceChildren(CA.ui.empty({ iconName: "swords", title: t("لا تحديات", "No challenges"), text: t("أنشئ أول تحدٍ برمجي.", "Create the first coding challenge.") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("التحدي", "Challenge"), t("الصعوبة", "Difficulty"), t("XP", "XP"), t("الاختبارات", "Tests"), t("التسليمات", "Submissions"), t("الحالة", "Status"), ""].map((h) => el("th", { text: h })))),
          el("tbody", null, filtered.map((row) => el("tr", null,
            el("td", null, el("div", null, el("strong", { text: CA.pick(row.title) }), el("span", { class: "muted tiny", text: `${row.language} · ${row.entry}` }))),
            el("td", null, el("span", { class: `difficulty ${row.difficulty}`, text: row.difficulty })),
            el("td", { class: "num", text: `${row.xp} XP` }),
            el("td", { class: "num", text: String((row.publicTests?.length || 0) + (row.hiddenTests?.length || 0)) }),
            el("td", { class: "num", text: `${row.submissions} · ${row.solvedBy} ${t("حل", "solved")}` }),
            el("td", null, statusPill(row.published ? "published" : "draft")),
            el("td", null, el("div", { class: "actions" },
              el("a", { class: "btn btn-ghost btn-sm", href: `#/challenges/${row.id}` }, icon("eye", 13)),
              el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => challengeModal(row, async () => { rows = await CA.api.adminChallenges(); draw(); }) }, icon("edit", 13), t("تحرير", "Edit"))))))))));
      }

      const diffFilter = el("select", { class: "input select", style: { maxWidth: "170px" } },
        [["all", t("كل الصعوبات", "All difficulties")], ["easy", t("سهل", "Easy")], ["medium", t("متوسط", "Medium")], ["hard", t("صعب", "Hard")]].map(([v, l]) => new Option(l, v)));
      diffFilter.addEventListener("change", () => { difficulty = diffFilter.value; draw(); });
      const search = searchField(t("ابحث في التحديات…", "Search challenges…"), (value) => { needle = value.trim().toLowerCase(); draw(); });
      const exportRows = () => exportCsv("challenges.csv", ["id", "title", "difficulty", "language", "xp", "tests", "submissions", "solved_by", "published"],
        rows.map((r) => [r.id, CA.pick(r.title), r.difficulty, r.language, r.xp, (r.publicTests?.length || 0) + (r.hiddenTests?.length || 0), r.submissions, r.solvedBy, r.published]));

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("التدريب", "Practice"),
          title: t("إدارة التحديات", "Challenges"),
          subtitle: t("أنشئ وحرّر التحديات. مفاتيح الاختبارات المخفية تبقى خارج استجابة واجهة الطالب.", "Create and edit challenges. Hidden test keys stay out of the student client response."),
          actions: el("div", { class: "row gap-sm" },
            el("button", { class: "btn btn-ghost", type: "button", onclick: exportRows }, icon("download", 15), t("CSV", "CSV")),
            el("button", { class: "btn btn-primary", type: "button", onclick: () => challengeModal(null, async () => { rows = await CA.api.adminChallenges(); draw(); }) }, icon("plus", 15), t("تحدٍ جديد", "New challenge")))
        }),
        el("div", { class: "toolbar" }, search, diffFilter),
        body));
    }
    return { render };
  })();

  /* --------------------------------- rewards ------------------------------ */
  CA.pages.adminRewards = (() => {
    async function adjustModal(students, redraw) {
      if (!students.length) { CA.ui.toast(t("لا طلاب متاحون", "No students available"), "error"); return; }
      const userSelect = el("select", { class: "input" }, students.map((s) => new Option(`${s.name} — ${s.email}`, s.id)));
      const amount = el("input", { class: "input", type: "number", step: "5", placeholder: "+50 / -20" });
      const reason = el("input", { class: "input", placeholder: t("سبب التعديل (إلزامي)", "Reason (required)") });
      CA.ui.modal({
        title: t("تعديل XP يدوي", "Manual XP adjustment"),
        body: el("div", { class: "stack" },
          el("div", { class: "callout" }, icon("info", 16), el("span", { text: t("كل تعديل يُكتب في سجل XP غير القابل للتكرار وسجل التدقيق.", "Every adjustment is written to the idempotent XP ledger and the audit log.") })),
          el("label", { class: "field" }, el("span", { text: t("الطالب", "Student") }), userSelect),
          el("label", { class: "field" }, el("span", { text: t("الكمية (سالب للخصم)", "Amount (negative to deduct)") }), amount),
          el("label", { class: "field" }, el("span", { text: t("السبب", "Reason") }), reason)),
        actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("تطبيق", "Apply"), value: "save", primary: true, onClick: () => {
          if (!Number(amount.value)) { amount.focus(); CA.ui.toast(t("أدخل قيمة غير صفرية", "Enter a non-zero amount"), "error"); return false; }
          if (!reason.value.trim()) { reason.focus(); CA.ui.toast(t("السبب مطلوب", "Reason is required"), "error"); return false; }
          return true;
        } }]
      }).then(async (value) => {
        if (value !== "save") return;
        try {
          await CA.api.adminAdjustXp(userSelect.value, Number(amount.value), reason.value.trim());
          CA.ui.toast(t("تم تعديل XP", "XP adjusted"));
          redraw();
        } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      });
    }

    async function render(view) {
      let data = await CA.api.adminRewards();
      const users = await CA.api.adminUsers();
      const students = users.filter((u) => u.role === "student");
      const body = el("div");
      const userName = (id) => users.find((u) => u.id === id)?.name || id;

      function draw() {
        const ledger = data.ledger;
        const badges = data.badges;
        body.replaceChildren(el("div", { class: "grid-2", style: { alignItems: "start" } },
          el("section", { class: "card" },
            el("div", { class: "card-head" },
              el("div", null, el("span", { class: "kicker", text: t("السجل", "Ledger") }), el("h2", { text: t("آخر معاملات XP", "Recent XP transactions") })),
              el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: () => adjustModal(students, refresh) }, icon("plus", 13), t("تعديل XP", "Adjust XP"))),
            ledger.length
              ? el("div", { class: "table-wrap" }, el("table", { class: "data" },
                el("thead", null, el("tr", null, [t("المستخدم", "User"), t("المصدر", "Source"), t("المقدار", "Amount"), t("السبب", "Reason"), t("التاريخ", "Date")].map((h) => el("th", { text: h })))),
                el("tbody", null, ledger.slice(0, 30).map((row) => el("tr", null,
                  el("td", { class: "small", text: userName(row.userId) }),
                  el("td", null, el("span", { class: "badge badge-soft", text: sourceLabel(row.source) })),
                  el("td", { class: "num", style: { color: row.amount >= 0 ? "var(--primary)" : "var(--red)" }, text: `${row.amount > 0 ? "+" : ""}${row.amount}` }),
                  el("td", { class: "small", text: CA.pick(row.reason) }),
                  el("td", { class: "small", text: CA.util.dateFmt(row.createdAt, CA.i18n.get()) }))))))
              : CA.ui.empty({ iconName: "award", title: t("لا معاملات", "No transactions"), text: t("ستظهر معاملات XP هنا.", "XP transactions will appear here.") })),
          el("section", { class: "card" },
            el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("الشارات", "Badges") }), el("h2", { text: t("توزيع الشارات", "Badge distribution") }))),
            el("div", { class: "list-stack" }, badges.map((badge) => el("div", { class: "list-item" },
              el("span", { class: "notif-type" }, icon(badge.icon || "award", 15)),
              el("div", { class: "list-item-main" }, el("strong", { text: CA.pick(badge.name) }), el("span", { text: CA.pick(badge.description) })),
              el("span", { class: "badge badge-gold", text: `${badge.earned} ${t("حصلوا عليها", "earned")}` })))))));
      }

      async function refresh() {
        data = await CA.api.adminRewards();
        draw();
      }

      const exportRows = () => exportCsv("xp-ledger.csv", ["id", "user", "source", "amount", "reason", "created_at"],
        data.ledger.map((r) => [r.id, userName(r.userId), r.source, r.amount, CA.pick(r.reason), r.createdAt]));
      const total = data.ledger.reduce((sum, row) => sum + Number(row.amount || 0), 0);

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("التحفيز", "Motivation"),
          title: t("المكافآت وXP", "Rewards & XP"),
          subtitle: t("XP يُمنح عبر سجل غير قابل للتكرار؛ التعديل اليدوي يتطلب سببًا ويُسجَّل علنًا.", "XP is granted through an idempotent ledger; manual changes require a reason and are audited."),
          actions: el("button", { class: "btn btn-primary", type: "button", onclick: exportRows }, icon("download", 15), t("تصدير السجل", "Export ledger"))
        }),
        el("div", { class: "stat-grid" },
          CA.ui.statCard({ label: t("معاملات", "Transactions"), value: String(data.ledger.length), iconName: "award" }),
          CA.ui.statCard({ label: t("صافي XP (آخر 80)", "Net XP (last 80)"), value: `${total > 0 ? "+" : ""}${CA.util.num(total)}`, iconName: "zap", accent: "xp" }),
          CA.ui.statCard({ label: t("شارات", "Badges"), value: String(data.badges.length), iconName: "medal", accent: "streak" })),
        body));
    }
    return { render };
  })();

  /* ------------------------------ notifications --------------------------- */
  CA.pages.adminNotifications = (() => {
    async function render(view) {
      let rows = await CA.api.adminNotifications();
      const [courses, users] = await Promise.all([CA.api.adminCourses(), CA.api.adminUsers()]);
      const audience = el("select", { class: "input" },
        [["all", t("الجميع", "Everyone")], ["students", t("كل الطلاب", "All students")], ["teachers", t("كل المدرّسين", "All teachers")], ["course", t("طلاب كورس", "Course students")], ["user", t("مستخدم محدد", "One user")]]
          .map(([v, l]) => new Option(l, v)));
      const courseWrap = el("label", { class: "field", hidden: true }, el("span", { text: t("الكورس", "Course") }),
        el("select", { class: "input" }, courses.map((c) => new Option(CA.pick(c.title), c.id))));
      const userWrap = el("label", { class: "field", hidden: true }, el("span", { text: t("المستخدم", "User") }),
        el("select", { class: "input" }, users.map((u) => new Option(`${u.name} — ${u.email}`, u.id))));
      audience.addEventListener("change", () => {
        courseWrap.hidden = audience.value !== "course";
        userWrap.hidden = audience.value !== "user";
      });
      const title = el("input", { class: "input", placeholder: t("عنوان الإشعار", "Notification title") });
      const message = el("textarea", { class: "input", rows: "4", placeholder: t("نص الإشعار…", "Notification body…") });
      const body = el("div");

      function draw() {
        if (!rows.length) { body.replaceChildren(CA.ui.empty({ iconName: "bell", title: t("لا إشعارات", "No notifications") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("المستلم", "Recipient"), t("النوع", "Type"), t("العنوان", "Title"), t("الحالة", "Read"), t("التاريخ", "Date")].map((h) => el("th", { text: h })))),
          el("tbody", null, rows.slice(0, 50).map((row) => {
            const recipient = users.find((u) => u.id === row.userId);
            return el("tr", null,
              el("td", null, userCell(recipient, 28)),
              el("td", null, el("span", { class: "badge badge-soft", text: row.type || "system" })),
              el("td", { class: "small", text: CA.pick(row.title) }),
              el("td", null, row.readAt ? el("span", { class: "status-pill status-accepted", text: t("مقروء", "Read") }) : el("span", { class: "status-pill status-draft", text: t("جديد", "New") })),
              el("td", { class: "small", text: CA.util.relTime(row.createdAt, CA.i18n.get()) }));
          })))));
      }

      const send = el("button", { class: "btn btn-primary", type: "button" }, icon("send", 15), t("إرسال", "Send"));
      send.addEventListener("click", CA.ui.withBusy(send, async () => {
        if (!title.value.trim() || !message.value.trim()) { CA.ui.toast(t("العنوان والنص مطلوبان", "Title and body are required"), "error"); return; }
        try {
          const count = await CA.api.sendNotification({
            audience: audience.value, courseId: courseWrap.querySelector("select").value,
            userId: userWrap.querySelector("select").value, title: title.value.trim(), body: message.value.trim()
          });
          CA.ui.toast(t(`${count} إشعار مرسل`, `${count} notification(s) sent`));
          title.value = ""; message.value = "";
          rows = await CA.api.adminNotifications();
          draw();
        } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      }));

      const exportRows = () => exportCsv("notifications.csv", ["id", "recipient", "email", "type", "title", "read", "created_at"],
        rows.map((r) => { const u = users.find((x) => x.id === r.userId); return [r.id, u?.name || r.userId, u?.email || "", r.type || "", CA.pick(r.title), !!r.readAt, r.createdAt]; }));

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("التواصل", "Communication"),
          title: t("إدارة الإشعارات", "Notifications"),
          subtitle: t("أرسل إشعارًا لجمهور محدد. كل إرسال يُسجَّل بعدد المستلمين في سجل التدقيق.", "Broadcast to a specific audience. Each send is recorded with a recipient count in the audit log."),
          actions: el("button", { class: "btn btn-ghost", type: "button", onclick: exportRows }, icon("download", 15), t("تصدير CSV", "Export CSV"))
        }),
        el("div", { class: "grid-2", style: { alignItems: "start" } },
          el("section", { class: "card" },
            el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("إنشاء", "Compose") }), el("h2", { text: t("إشعار جديد", "New notification") }))),
            el("div", { class: "stack" },
              el("label", { class: "field" }, el("span", { text: t("الجمهور", "Audience") }), audience),
              courseWrap, userWrap,
              el("label", { class: "field" }, el("span", { text: t("العنوان", "Title") }), title),
              el("label", { class: "field" }, el("span", { text: t("النص", "Body") }), message),
              el("div", { class: "row" }, send))),
          el("section", { class: "card" },
            el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("السجل", "History") }), el("h2", { text: t("آخر الإشعارات", "Recent notifications") }))),
            body))));
    }
    return { render };
  })();

  /* -------------------------------- settings ------------------------------ */
  CA.pages.adminSettings = (() => {
    async function render(view) {
      const settings = await CA.api.adminSettings();
      const form = el("form", { class: "stack" });
      const field = (label, input, hint) => el("label", { class: "field" }, el("span", { text: label }), input, hint ? el("small", { class: "field-hint", text: hint }) : null);
      const name = el("input", { class: "input", value: settings.platformName || "" });
      const taglineAr = el("input", { class: "input", value: settings.tagline?.ar || "" });
      const taglineEn = el("input", { class: "input", dir: "ltr", value: settings.tagline?.en || "" });
      const descAr = el("textarea", { class: "input", rows: "3", text: settings.description?.ar || "" });
      const descEn = el("textarea", { class: "input", rows: "3", dir: "ltr", text: settings.description?.en || "" });
      const email = el("input", { class: "input", type: "email", dir: "ltr", value: settings.email || "" });
      const support = el("input", { class: "input", dir: "ltr", value: settings.supportUrl || "" });
      const lang = el("select", { class: "input" }, [["ar", "العربية"], ["en", "English"]].map(([v, l]) => new Option(l, v, false, settings.defaultLanguage === v)));
      const theme = el("select", { class: "input" }, [["dark", t("داكن", "Dark")], ["light", t("فاتح", "Light")]].map(([v, l]) => new Option(l, v, false, settings.defaultTheme === v)));
      const xp = el("input", { class: "input", type: "number", min: "1", max: "500", value: settings.xpPerLesson || 20 });
      const levelSize = el("input", { class: "input", type: "number", min: "50", max: "5000", value: settings.levelSize || 250 });
      const certificate = el("input", { class: "input", type: "number", min: "0", max: "100", value: settings.certificateScore || 80 });
      const registration = el("input", { type: "checkbox", checked: settings.registrationOpen !== false });
      form.append(
        el("div", { class: "form-row" }, field(t("اسم المنصة", "Platform name"), name), field(t("البريد الرسمي", "Official email"), email)),
        el("div", { class: "form-row" }, field(t("الشعار بالعربية", "Tagline (Arabic)"), taglineAr), field(t("الشعار بالإنجليزية", "Tagline (English)"), taglineEn)),
        el("div", { class: "form-row" }, field(t("الوصف بالعربية", "Description (Arabic)"), descAr), field(t("الوصف بالإنجليزية", "Description (English)"), descEn)),
        el("div", { class: "form-row" }, field(t("اللغة الافتراضية", "Default language"), lang), field(t("الثيم الافتراضي", "Default theme"), theme)),
        el("div", { class: "form-row" },
          field(t("XP لكل درس", "XP per lesson"), xp),
          field(t("حجم المستوى (XP)", "Level size (XP)"), levelSize),
          field(t("درجة الشهادة %", "Certificate score %"), certificate)),
        field(t("رابط الدعم", "Support URL"), support),
        el("label", { class: "check" }, registration, el("span", { text: t("السماح بالتسجيل الجديد", "Allow new registrations") })),
        el("div", { class: "row between" },
          el("p", { class: "hint muted tiny", text: t("هذه الإعدادات محلية للعرض التجريبي ولا تغيّر إعدادات Supabase الحقيقية.", "These settings are local to the demo and do not change real Supabase settings.") }),
          el("button", { class: "btn btn-primary", type: "submit" }, icon("save", 15), t("حفظ الإعدادات", "Save settings"))));
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          await CA.api.saveSettings({
            platformName: name.value.trim() || "Code Academy",
            tagline: { ar: taglineAr.value.trim(), en: taglineEn.value.trim() },
            description: { ar: descAr.value.trim(), en: descEn.value.trim() },
            email: email.value.trim(), supportUrl: support.value.trim(),
            defaultLanguage: lang.value, defaultTheme: theme.value,
            xpPerLesson: Number(xp.value) || 20, levelSize: Number(levelSize.value) || 250,
            certificateScore: Number(certificate.value) || 80, registrationOpen: registration.checked
          });
          CA.ui.toast(t("تم حفظ الإعدادات", "Settings saved"));
          CA.router.renderCurrent(true);
        } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      });

      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("التهيئة", "Configuration"),
          title: t("إعدادات المنصة", "Platform settings"),
          subtitle: t("الهوية، قواعد XP، منح الشهادات والتسجيل. التغييرات تُسجَّل في سجل التدقيق.", "Identity, XP rules, certification and registration. Changes are written to the audit log."),
          actions: el("a", { class: "btn btn-ghost", href: "#/admin/audit" }, icon("shield", 15), t("سجل التدقيق", "Audit log"))
        }),
        el("div", { class: "grid-2", style: { alignItems: "start" } },
          el("section", { class: "card" }, el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("عام", "General") }), el("h2", { text: t("هوية المنصة والقواعد", "Identity and rules") }))), form),
          el("div", null,
            el("section", { class: "card" },
              el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("الوضع", "Mode") }), el("h2", { text: t("حالة الاتصال", "Connection status") }))),
              el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: t("الوضع الحالي", "Current mode") }), el("strong", { class: "small", text: CA.modeLabel() })),
              el("div", { class: "analytics-row" }, el("span", { class: "muted small", text: "Supabase URL", }), el("code", { class: "tiny ltr", text: CA.isLive() ? t("مضبوط", "configured") : t("غير مضبوط", "not configured") })),
              el("p", { class: "hint muted tiny", style: { marginBlockStart: "10px" }, text: t("لا تُكتب أي بيانات في Supabase من هذا الوضع. راجع README لخطوات الربط الحقيقي و RLS.", "No data is written to Supabase from this mode. See README for live setup and RLS.") })),
            el("section", { class: "card", style: { marginBlockStart: "16px" } },
              el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("بيانات", "Data") }), el("h2", { text: t("إدارة قاعدة العرض", "Demo database") }))),
              el("p", { class: "muted small", text: t("إعادة التهيئة تعيد بيانات العرض الأصلية فقط. لا تمس أي قاعدة إنتاج.", "Reset restores the original demo data only. It never touches a production database.") }),
              el("button", { class: "btn btn-danger btn-sm", type: "button", style: { marginBlockStart: "10px" }, onclick: async () => {
                if (!await CA.ui.confirm({ title: t("إعادة تهيئة البيانات", "Reset demo data"), message: t("سيتم حذف كل تغييراتك التجريبية.", "All your demo changes will be removed."), confirmText: t("إعادة تهيئة", "Reset"), danger: true })) return;
                CA.store.reset();
                CA.ui.toast(t("تمت إعادة التهيئة", "Demo data reset"));
                location.reload();
              } }, icon("refresh", 14), t("إعادة تهيئة", "Reset demo data")))))));
    }
    return { render };
  })();

  /* ---------------------------------- audit ------------------------------- */
  CA.pages.adminAudit = (() => {
    async function render(view) {
      let rows = await CA.api.adminAudit();
      let needle = "";
      let action = "all";
      const body = el("div");
      const actions = [...new Set(rows.map((r) => r.action))].sort();

      function draw() {
        const filtered = rows.filter((row) => {
          const hay = `${row.action} ${row.actor?.name || ""} ${row.target} ${CA.pick(row.detail)}`.toLowerCase();
          return (!needle || hay.includes(needle)) && (action === "all" || row.action === action);
        });
        if (!filtered.length) { body.replaceChildren(CA.ui.empty({ iconName: "shield", title: t("لا سجلات", "No log entries"), text: t("جرّب فلترًا آخر.", "Try another filter.") })); return; }
        body.replaceChildren(el("div", { class: "table-wrap" }, el("table", { class: "data" },
          el("thead", null, el("tr", null, [t("المنفّذ", "Actor"), t("العملية", "Action"), t("الهدف", "Target"), t("التفاصيل", "Detail"), t("الوقت", "Time")].map((h) => el("th", { text: h })))),
          el("tbody", null, filtered.map((row) => el("tr", null,
            el("td", null, row.actor ? userCell(row.actor, 28) : el("span", { class: "muted small", text: "system" })),
            el("td", null, el("code", { class: "tiny", text: row.action })),
            el("td", null, el("span", { class: "tiny ltr", text: row.target || "—" })),
            el("td", { class: "small", text: CA.pick(row.detail) }),
            el("td", { class: "small nowrap", text: CA.util.dateFmt(row.createdAt, CA.i18n.get(), { time: true }) })))))));
      }

      const actionFilter = el("select", { class: "input select", style: { maxWidth: "210px" } },
        [["all", t("كل العمليات", "All actions")], ...actions.map((a) => [a, a])].map(([v, l]) => new Option(l, v)));
      actionFilter.addEventListener("change", () => { action = actionFilter.value; draw(); });
      const search = searchField(t("ابحث في السجل…", "Search the log…"), (value) => { needle = value.trim().toLowerCase(); draw(); });
      const exportRows = () => exportCsv("audit-log.csv", ["id", "actor", "actor_id", "action", "target", "detail", "created_at"],
        rows.map((r) => [r.id, r.actor?.name || "system", r.actorId || "", r.action, r.target || "", CA.pick(r.detail), r.createdAt]));

      draw();
      view.replaceChildren(el("div", null,
        CA.ui.pageHead({
          kicker: t("الشفافية", "Transparency"),
          title: t("سجل التدقيق", "Audit log"),
          subtitle: t("كل عملية إدارية أو تعديل على المحتوى والصلاحيات يُسجَّل هنا.", "Every admin action and content or permission change is recorded here."),
          actions: el("button", { class: "btn btn-primary", type: "button", onclick: exportRows }, icon("download", 15), t("تصدير CSV", "Export CSV"))
        }),
        el("div", { class: "toolbar" }, search, actionFilter),
        body));
    }
    return { render };
  })();
})();
