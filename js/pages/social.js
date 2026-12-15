/* Leaderboard, achievements, community and global search. */
CA.pages = CA.pages || {};

CA.pages.leaderboard = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view) {
    let period = "all";
    const user = CA.session.current();
    const body = el("div");

    async function draw() {
      body.replaceChildren(CA.ui.loading());
      try {
        const rows = await CA.api.leaderboard(period);
        const me = rows.find((r) => r.id === user.id);
        const top = rows.slice(0, 3);
        const rest = rows.slice(3);
        const labels = { all: t("كل الوقت", "All time"), month: t("هذا الشهر", "This month"), week: t("هذا الأسبوع", "This week") };
        const podium = el("div", { class: "podium" },
          top.map((person, index) => el("div", { class: `podium-card ${["first", "second", "third"][index] || ""}` },
            el("span", { class: "podium-medal", text: ["🥇", "🥈", "🥉"][index] }),
            CA.ui.avatar(person, index === 0 ? 58 : 46),
            el("strong", { text: person.name }),
            el("span", { text: `${CA.util.num(person.xp, CA.i18n.get())} XP · ${labels[period]}` }),
            el("span", { class: "badge badge-gold", text: `#${person.rank}` }))).filter(Boolean));
        body.replaceChildren(el("div", null,
          podium,
          el("section", { class: "card" },
            el("div", { class: "card-head" },
              el("div", null, el("span", { class: "kicker", text: t("الترتيب", "Ranking") }), el("h2", { text: labels[period] })),
              el("span", { class: "muted small", text: t(`${rows.length} متعلم`, `${rows.length} learners`) })),
            rest.length
              ? el("div", null, rest.map((person) => el("div", { class: `leader-row ${person.id === user.id ? "me" : ""}` },
                el("span", { class: "rank-num", text: `#${person.rank}` }),
                CA.ui.avatar(person, 32),
                el("div", { class: "leader-name" }, el("strong", { text: person.name }), el("span", { text: `${t("المستوى", "Level")} ${person.level}` })),
                el("span", { class: "leader-xp", text: `${CA.util.num(person.xp, CA.i18n.get())} XP` }))))
              : CA.ui.empty({ iconName: "trophy", title: t("الترتيب قصير جدًا", "The ranking is short"), text: t("أكمل دروسًا لتنضم إلى المنافسة.", "Complete lessons to join the competition.") })),
          !me ? el("p", { class: "muted small center", style: { marginBlockStart: "12px" }, text: t("أنت خارج الترتيب حتى الآن. أكمل أول درس أو تحدٍ.", "You are not ranked yet. Complete a lesson or challenge.") }) : null));
      } catch (error) { body.replaceChildren(CA.ui.errorState(error, draw)); }
    }

    const tabs = el("div");
    function drawTabs() {
      tabs.replaceChildren(CA.ui.tabs([
        { key: "all", label: t("كل الوقت", "All time") },
        { key: "month", label: t("هذا الشهر", "This month") },
        { key: "week", label: t("هذا الأسبوع", "This week") }
      ], period, (key) => { period = key; drawTabs(); draw(); }));
    }

    drawTabs();
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("المنافسة الشريفة", "Friendly competition"),
        title: t("لوحة المتصدرين", "Leaderboard"),
        subtitle: t("الترتيب يُحسب من سجل XP الفعلي، وليس من أرقام ثابتة.", "Ranking is derived from the actual XP ledger, not hard-coded numbers."),
        actions: el("a", { class: "btn btn-ghost", href: "#/achievements" }, icon("medal", 15), t("شاراتي", "My badges"))
      }),
      tabs,
      el("div", { style: { marginBlockStart: "16px" } }, body)));
    await draw();
  }

  return { render };
})();

CA.pages.achievements = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view) {
    const data = await CA.api.achievements();
    const earned = data.badges.filter((b) => b.earned).length;
    const levelProgress = data.levelSize ? Math.round((data.xpIntoLevel / data.levelSize) * 100) : 0;

    const card = el("section", { class: "card", style: { background: "linear-gradient(150deg, var(--surface-2), var(--surface))" } },
      el("div", { class: "row gap-lg wrap" },
        CA.ui.levelRing({ level: data.level, xpIntoLevel: data.xpIntoLevel, levelSize: data.levelSize, size: 120 }),
        el("div", { style: { flex: 1, minWidth: "200px" } },
          el("span", { class: "kicker", text: t("مستواك", "Your level") }),
          el("h2", { text: t(`المستوى ${data.level}`, `Level ${data.level}`) }),
          el("p", { class: "muted small", text: t(`${data.xpIntoLevel}/${data.levelSize} XP في هذا المستوى · إجمالي ${CA.util.num(data.xp, CA.i18n.get())} XP`, `${data.xpIntoLevel}/${data.levelSize} XP into this level · ${data.xp} XP total`) }),
          CA.ui.progress(levelProgress, { class: "thin" }),
          el("div", { class: "row gap-sm", style: { marginBlockStart: "9px" } },
            el("span", { class: "badge", text: t(`${earned}/${data.badges.length} شارة`, `${earned}/${data.badges.length} badges`) }),
            el("span", { class: "badge badge-soft", text: `${data.counts.lessons} ${t("درس", "lessons")}` }),
            el("span", { class: "badge badge-soft", text: `${data.counts.challenges} ${t("تحدٍ", "challenges")}` })))));

    const counts = el("div", { class: "stat-grid" },
      CA.ui.statCard({ label: t("دروس مكتملة", "Lessons"), value: String(data.counts.lessons), iconName: "book" }),
      CA.ui.statCard({ label: t("اختبارات", "Quizzes"), value: String(data.counts.quizzes), iconName: "clipboard", sub: `${data.counts.perfect} ${t("كاملة", "perfect")}` }),
      CA.ui.statCard({ label: t("تحديات محلولة", "Challenges"), value: String(data.counts.challenges), iconName: "swords" }),
      CA.ui.statCard({ label: t("مشاريع", "Projects"), value: String(data.counts.projects), iconName: "folder" }),
      CA.ui.statCard({ label: t("أفضل ترتيب", "Best rank"), value: data.counts.rank <= 99 ? `#${data.counts.rank}` : "—", iconName: "trophy", accent: "streak" }),
      CA.ui.statCard({ label: t("سلسلة الأيام", "Streak"), value: String(data.counts.streak), iconName: "flame", accent: "xp" }));

    const grid = el("div", { class: "badge-grid" }, data.badges.map((badge) => el("article", { class: `badge-card ${badge.earned ? "earned" : "locked"}` },
      el("span", { class: "badge-big" }, icon(badge.icon || "medal", 25)),
      el("strong", { text: CA.pick(badge.name) }),
      el("p", { text: CA.pick(badge.description) }),
      badge.earned
        ? el("span", { class: "badge badge-gold", text: `${t("فتُحت", "Earned")} ${CA.util.dateFmt(badge.earnedAt, CA.i18n.get())}` })
        : el("div", { style: { width: "100%" } }, CA.ui.progress(badge.progress, { class: "thin" }), el("small", { text: `${badge.current} / ${badge.target}` })))));

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("محطاتك", "Milestones"),
        title: t("الإنجازات والشارات", "Achievements & badges"),
        subtitle: t("كل شارة مرتبطة بشرط حقيقي يُحتسب من نشاطك، وتُمنح مرة واحدة فقط.", "Every badge is tied to a real condition computed from your activity and awarded once."),
        actions: el("a", { class: "btn btn-ghost", href: "#/leaderboard" }, icon("trophy", 15), t("الترتيب", "Leaderboard"))
      }),
      card, counts,
      el("div", { class: "section-title" }, el("h2", { text: t("كل الشارات", "All badges") }), el("span", { class: "muted small", text: t(`${earned} مفتوحة`, `${earned} earned`) })),
      grid));
  }

  return { render };
})();

CA.pages.community = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view, { user }) {
    const posts = await CA.api.listCommunity();
    const list = el("div");

    function draw(rows) {
      if (!rows.length) {
        list.replaceChildren(CA.ui.empty({ iconName: "message", title: t("المجتمع هادئ اليوم", "The community is quiet today"), text: t("اكتب أول سؤال أو شارك إنجازك.", "Ask the first question or share your win.") }));
        return;
      }
      list.replaceChildren(...rows.map((post) => {
        const canDelete = post.userId === user.id || user.role === "admin";
        const replyInput = el("input", { class: "input", placeholder: t("اكتب ردًا…", "Write a reply…"), "aria-label": t("رد", "Reply") });
        const send = async () => {
          const text = replyInput.value.trim();
          if (!text) return;
          try { await CA.api.createPost(text, post.id); CA.ui.toast(t("تم إضافة الرد", "Reply added")); CA.router.renderCurrent(true); }
          catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
        };
        replyInput.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); send(); } });
        return el("article", { class: "post", id: post.id },
          el("div", { class: "post-head" },
            CA.ui.avatar(post.author, 34),
            el("div", null, el("strong", { text: post.author?.name || t("مستخدم", "User") }), el("span", { text: `${post.author?.role === "teacher" ? t("مدرّب", "Instructor") : post.author?.role === "admin" ? t("إدارة", "Admin") : t("طالب", "Student")} · ${CA.util.relTime(post.createdAt, CA.i18n.get())}` })),
            canDelete ? CA.ui.iconBtn("trash", t("حذف", "Delete"), async () => {
              if (!await CA.ui.confirm({ title: t("حذف المنشور", "Delete post"), message: t("سيُحذف المنشور وردوده.", "The post and its replies will be deleted."), confirmText: t("حذف", "Delete"), danger: true })) return;
              try { await CA.api.deletePost(post.id); CA.ui.toast(t("تم الحذف", "Deleted")); CA.router.renderCurrent(true); }
              catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
            }) : null),
          el("p", { class: "post-body", text: CA.pick(post.body) }),
          post.replies?.length ? el("div", { class: "post-replies" }, post.replies.map((reply) => el("div", { class: "reply" },
            CA.ui.avatar(reply.author, 26),
            el("div", null, el("strong", { text: reply.author?.name || t("مستخدم", "User") }), el("span", { class: "muted tiny", text: ` · ${CA.util.relTime(reply.createdAt, CA.i18n.get())}` }), el("p", { text: CA.pick(reply.body) }))))) : null,
          el("div", { class: "reply-form" }, CA.ui.avatar(user, 26), replyInput, el("button", { class: "btn btn-soft btn-sm", type: "button", onclick: send, "aria-label": t("إرسال", "Send") }, icon("send", 14))));
      }));
    }

    const composerText = el("textarea", { class: "input", rows: "3", maxlength: "600", placeholder: t("شارك سؤالًا، ملاحظة أو إنجازًا…", "Share a question, tip or win…") });
    const postBtn = el("button", { class: "btn btn-primary", type: "button" }, icon("send", 15), t("نشر", "Post"));
    postBtn.addEventListener("click", async () => {
      const text = composerText.value.trim();
      if (!text) { composerText.focus(); return; }
      postBtn.disabled = true;
      try { await CA.api.createPost(text); composerText.value = ""; CA.ui.toast(t("تم النشر", "Posted")); CA.router.renderCurrent(true); }
      catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); postBtn.disabled = false; }
    });

    draw(posts);
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("تعلّم مع الآخرين", "Learn together"),
        title: t("مجتمع الطلاب", "Community"),
        subtitle: t("اسأل، أجب، وشارك ما تتعلمه. احترم الجميع وحافظ على تركيز النقاش.", "Ask, answer and share what you learn. Keep it respectful and focused."),
      }),
      el("div", { class: "community-layout" },
        el("div", null,
          el("div", { class: "composer" }, CA.ui.avatar(user, 36), composerText, postBtn),
          list),
        el("aside", { class: "side-sticky" },
          el("section", { class: "card" },
            el("div", { class: "card-head" }, el("h2", { text: t("قواعد المجتمع", "Community rules") })),
            el("ul", { class: "muted small stack", style: { paddingInlineStart: "17px" } },
              el("li", { text: t("ابحث قبل أن تسأل.", "Search before asking.") }),
              el("li", { text: t("لا تشارك معلومات شخصية.", "Do not share personal information.") }),
              el("li", { text: t("اشرح ما جربته وما توقعت.", "Explain what you tried and expected.") }),
              el("li", { text: t("اللغة المهينة تُحذف.", "Abusive language is removed.") }))),
          el("section", { class: "card", style: { marginBlockStart: "12px" } },
            el("span", { class: "kicker", text: t("نصيحة", "Tip") }),
            el("p", { class: "muted small", text: t("أفضل سؤال يتضمن الكود المتعلق بالمشكلة ورسالة الخطأ كاملة.", "The best question includes the relevant code and the full error message.") }))))));
  }

  return { render };
})();

CA.pages.search = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view, { query }) {
    let q = query.get("q") || "";
    const input = el("input", { id: "searchInput", class: "input", type: "search", value: q, placeholder: t("ابحث عن كورس، درس، تحدٍ أو مشروع…", "Search courses, lessons, challenges or projects…"), "aria-label": t("بحث", "Search") });
    const results = el("div");

    async function run(value) {
      q = value.trim();
      history.replaceState(null, "", `#/search${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      if (!q) { results.replaceChildren(CA.ui.empty({ iconName: "search", title: t("ابدأ بالبحث", "Start searching"), text: t("جرّب «JavaScript» أو «Flexbox» أو اسم تحدي.", "Try \"JavaScript\", \"Flexbox\" or a challenge name.") })); return; }
      results.replaceChildren(CA.ui.loading());
      try {
        const data = await CA.api.search(q);
        const total = data.courses.length + data.lessons.length + data.challenges.length + data.projects.length;
        if (!total) { results.replaceChildren(CA.ui.empty({ iconName: "search", title: t("لا نتائج", "No results"), text: t(`لم نجد شيئًا لـ «${q}».`, `Nothing found for "${q}".`) })); return; }
        results.replaceChildren(
          section(t("الكورسات", "Courses"), data.courses.map((course) => resultLink(`#/courses/${course.id}`, icon("book", 16),
            CA.pick(course.title), `${course.language} · ${course.duration} ${t("دقيقة", "min")}`))),
          section(t("الدروس", "Lessons"), data.lessons.map((row) => resultLink(`#/lessons/${row.lesson.id}`, icon("file", 16),
            CA.pick(row.lesson.title), CA.pick(row.course.title)))),
          section(t("التحديات", "Challenges"), data.challenges.map((challenge) => resultLink(`#/challenges/${challenge.id}`, icon("swords", 16),
            CA.pick(challenge.title), `${challenge.language} · ${challenge.xp} XP`))),
          section(t("مشاريعي", "My projects"), data.projects.map((project) => resultLink(`#/projects/${project.id}`, icon("folder", 16),
            CA.pick(project.name), CA.pick(project.description)))));
      } catch (error) { results.replaceChildren(CA.ui.errorState(error, () => run(q))); }
    }

    function section(title, rows) {
      if (!rows.length) return document.createDocumentFragment();
      return el("section", { class: "search-section" }, el("h2", null, title, el("b", { class: "badge badge-soft", text: String(rows.length) })), rows);
    }
    function resultLink(href, glyph, title, sub) {
      return el("a", { class: "search-result", href }, el("span", { class: "state-icon", style: { width: "34px", height: "34px", borderRadius: "9px", margin: 0 } }, glyph),
        el("div", null, el("strong", { text: title }), el("span", { text: sub })), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 15));
    }

    input.addEventListener("input", CA.util.debounce(() => run(input.value), 320));
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); run(input.value); } });

    view.replaceChildren(el("div", null,
      el("section", { class: "search-hero" },
        el("span", { class: "kicker", text: t("بحث شامل", "Global search") }),
        el("h1", { text: t("ابحث في Code Academy", "Search Code Academy") }),
        el("p", { class: "muted", text: t("الكورسات، الدروس، التحديات ومشاريعك في مكان واحد.", "Courses, lessons, challenges and your projects in one place.") }),
        el("div", { class: "search-big" }, el("div", { class: "search-field" }, icon("search", 16), input),
          el("button", { class: "btn btn-primary", type: "button", onclick: () => run(input.value) }, t("بحث", "Search")))),
      results));
    await run(q);
  }

  return { render };
})();
