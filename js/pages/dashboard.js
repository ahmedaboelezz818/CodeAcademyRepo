/* Student dashboard — every number is derived from the data layer. */
CA.pages = CA.pages || {};

CA.pages.dashboard = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  let _greetedKey = "";
  let _greetTimer = 0;

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 12) return t("صباح الخير", "Good morning");
    if (hour < 18) return t("مساء الخير", "Good afternoon");
    return t("مساء الخير", "Good evening");
  }

  function runTypewriter(nodes, parts, cursor) {
    if (_greetTimer) { clearTimeout(_greetTimer); _greetTimer = 0; }
    nodes.forEach((n) => { n.textContent = ""; });
    cursor.classList.remove("done");
    const total = parts.join("");
    let i = 0;
    const step = () => {
      if (!cursor.isConnected) { _greetTimer = 0; return; } // re-rendered/replaced: stop
      if (i >= total.length) { cursor.classList.add("done"); _greetTimer = 0; return; }
      i += 1;
      let remaining = i;
      for (let p = 0; p < parts.length; p++) {
        const take = Math.min(parts[p].length, Math.max(0, remaining));
        nodes[p].textContent = parts[p].slice(0, take);
        remaining -= take;
      }
      const ch = total[i - 1] || "";
      const delay = ch === " " ? 28 : (ch === "," || ch === "،" || ch === "؛") ? 140 : 42;
      _greetTimer = setTimeout(step, delay);
    };
    _greetTimer = setTimeout(step, 220);
  }

  function activityIcon(type) {
    return { lesson: "book", quiz: "clipboard", challenge: "swords", badge: "medal", project: "folder", manual: "sparkles" }[type] || "activity";
  }

  function activityLabel(type) {
    return {
      lesson: t("درس مكتمل", "Lesson completed"), quiz: t("اختبار", "Quiz"), challenge: t("تحدٍ", "Challenge"),
      badge: t("شارة", "Badge"), project: t("مشروع", "Project"), manual: t("مكافأة", "Bonus")
    }[type] || t("نشاط", "Activity");
  }

  function weeklyChart(week) {
    const totalMinutes = week.reduce((s, d) => s + d.minutes, 0);
    const max = Math.max(30, ...week.map((d) => d.minutes));
    const wrap = el("div", { class: "week-chart", role: "img", "aria-label": t("نشاط التعلّم خلال آخر 7 أيام", "Learning activity over the last 7 days") });
    week.forEach((day, index) => {
      const date = new Date(day.label);
      const height = Math.max(6, Math.round((day.minutes / max) * 120));
      const isToday = index === week.length - 1;
      const column = el("div", { class: `week-col ${isToday ? "today" : ""}`, title: `${CA.util.dateFmt(date, CA.i18n.get())} · ${day.minutes} ${t("دقيقة", "min")}` },
        el("span", { class: "week-value", text: day.minutes ? `${day.minutes}` : "" }),
        el("div", { class: "week-bar-wrap" }, el("div", { class: "week-bar", style: { height: `${height}px` } })),
        el("span", { class: "week-day", text: new Intl.DateTimeFormat(CA.i18n.get() === "ar" ? "ar-EG" : "en-US", { weekday: "short" }).format(date) }),
        el("span", { class: "week-sub", text: `${day.lessons} ${t("درس", "L")}` }));
      wrap.append(column);
    });
    return {
      node: wrap,
      summary: el("div", { class: "chart-summary" },
        el("div", null, el("strong", { text: `${(totalMinutes / 60).toFixed(1)}` }), el("span", { text: t("ساعة تعلّم", "hours learned") })),
        el("div", null, el("strong", { text: week.reduce((s, d) => s + d.lessons, 0) }), el("span", { text: t("درس مكتمل", "lessons done") })),
        el("div", null, el("strong", { text: week.reduce((s, d) => s + d.challenges, 0) }), el("span", { text: t("تجربة تحدٍ", "challenge runs") })))
    };
  }

  async function editGoal(current) {
    const input = el("input", { class: "input", type: "number", min: "10", max: "500", step: "10", value: current, required: true });
    const value = await CA.ui.modal({
      title: t("هدف التعلّم اليومي", "Daily learning goal"),
      body: el("div", { class: "stack" },
        el("p", { class: "muted", text: t("حدد عدد نقاط XP التي تريد تحقيقها يوميًا. الهدف يظهر في لوحتك ويحفزك على الاستمرار.", "Set how many XP you want to earn each day. It appears on your dashboard and keeps you consistent.") }),
        el("label", { class: "field" }, el("span", { text: t("هدف XP اليومي", "Daily XP goal") }), input)),
      actions: [
        { label: t("إلغاء", "Cancel"), value: null },
        { label: t("حفظ الهدف", "Save goal"), value: "save", primary: true, onClick: () => {
          const n = Number(input.value);
          if (!Number.isFinite(n) || n < 10 || n > 500) { input.focus(); CA.ui.toast(t("اختر قيمة بين 10 و500", "Choose a value between 10 and 500"), "error"); return false; }
          return true;
        } }
      ]
    });
    if (value !== "save") return;
    await CA.api.updateProfile({ dailyGoal: Number(input.value) });
    CA.ui.toast(t("تم تحديث هدفك اليومي", "Daily goal updated"));
    CA.router.renderCurrent(true);
  }

  async function render(view, { user }) {
    const [data, leaders] = await Promise.all([CA.api.dashboard(), CA.api.leaderboard("all")]);
    const nextLesson = data.continueCourses[0]?.nextLesson;
    const todayPct = data.stats.dailyGoal ? CA.util.clamp(Math.round((data.stats.todayXp / data.stats.dailyGoal) * 100), 0, 100) : 0;
    const myRank = leaders.find((l) => l.id === user.id)?.rank;
    const chart = weeklyChart(data.week);

    const firstName = String((data.user.name || "").trim().split(/\s+/)[0] || data.user.name || t("صديقي", "friend"));
    const greet = greeting();
    const greetSep = CA.i18n.isAr() ? " يا " : ", ";
    const fullGreeting = greet + greetSep + firstName;
    const greetKey = CA.i18n.get() + "|" + greet + "|" + firstName;
    const greetSpan = el("span", { class: "tw-greet" });
    const yaSpan = el("span", { class: "tw-ya" });
    const nameSpan = el("span", { class: "tw-name" });
    const cursor = el("span", { class: "tw-cursor", "aria-hidden": "true" });
    const heroTitle = el("h1", { class: "hero-greeting", "aria-label": fullGreeting },
      el("span", { class: "tw-prompt", "aria-hidden": "true", text: CA.i18n.isAr() ? "› " : "> " }),
      el("span", { class: "tw-text", "aria-hidden": "true" }, greetSpan, yaSpan, nameSpan),
      cursor,
      el("span", { class: "wave", text: " ✦" }));
    const reduce = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const alreadyTyped = _greetedKey === greetKey;
    if (alreadyTyped || reduce) {
      greetSpan.textContent = greet;
      yaSpan.textContent = greetSep;
      nameSpan.textContent = firstName;
      cursor.classList.add("done");
      if (!alreadyTyped) _greetedKey = greetKey;
    } else {
      _greetedKey = greetKey;
      runTypewriter([greetSpan, yaSpan, nameSpan], [greet, greetSep, firstName], cursor);
    }

    const hero = el("section", { class: "welcome-hero" },
      el("div", { class: "hero-decor", "aria-hidden": "true" },
        el("span", { class: "hero-orb a" }), el("span", { class: "hero-orb b" }),
        el("code", { text: "const future = await learn();" }), el("code", { text: "while (curious) { grow(); }" })),
      el("div", { class: "hero-copy" },
        el("span", { class: "eyebrow" }, el("i", { class: "live-dot" }), t("مساحة تعلّمك جاهزة", "Your learning space is ready")),
        heroTitle,
        el("p", { text: t("رحلتك في البرمجة مستمرة. خطوة صغيرة اليوم تصنع فرقًا كبيرًا غدًا.", "Your coding journey continues. A small step today makes a big difference tomorrow.") }),
        el("div", { class: "hero-actions" },
          nextLesson
            ? el("a", { class: "btn btn-primary", href: `#/lessons/${nextLesson.id}` }, icon("play", 16), t("استكمل التعلّم", "Continue learning"))
            : el("a", { class: "btn btn-primary", href: "#/courses" }, icon("book", 16), t("اكتشف كورسًا", "Explore courses")),
          el("a", { class: "btn btn-ghost", href: "#/challenges" }, icon("zap", 16), t("تحدي اليوم", "Daily challenge"))),
        el("div", { class: "hero-meta" },
          el("span", null, icon("flame", 15), `${data.stats.streak} ${t("يوم متتالي", "day streak")}`),
          el("span", null, icon("trophy", 15), myRank ? `${t("المركز", "Rank")} #${myRank}` : t("ابدأ لتظهر في الترتيب", "Start to join the ranking")),
          el("span", null, icon("target", 15), `${t("هدف اليوم", "Today")}: ${data.stats.todayXp}/${data.stats.dailyGoal} XP`))),
      el("div", { class: "hero-side" },
        CA.ui.levelRing({ level: data.level, xpIntoLevel: data.xpIntoLevel, levelSize: data.levelSize, size: 150 }),
        el("p", { class: "hero-side-note", text: t(`تبقّى ${data.levelSize - data.xpIntoLevel} XP للمستوى ${data.level + 1}`, `${data.levelSize - data.xpIntoLevel} XP to level ${data.level + 1}`) }),
        el("div", { class: "hero-goal" },
          el("div", { class: "row between" }, el("span", { text: t("هدف اليوم", "Daily goal") }), el("strong", { text: `${data.stats.todayXp} / ${data.stats.dailyGoal} XP` })),
          CA.ui.progress(todayPct, { class: "thin" }),
          el("button", { class: "text-btn", type: "button", onclick: () => editGoal(data.stats.dailyGoal) }, icon("edit", 13), t("تعديل الهدف", "Edit goal")))));

    const stats = el("section", { class: "stat-grid", "aria-label": t("إحصائياتك", "Your statistics") },
      CA.ui.statCard({ label: t("كورسات مسجلة", "Enrolled courses"), value: CA.util.num(data.stats.courses, CA.i18n.get()), iconName: "book", sub: `${data.completedCourses.length} ${t("مكتمل", "completed")}` }),
      CA.ui.statCard({ label: t("دروس مكتملة", "Lessons completed"), value: CA.util.num(data.stats.lessons, CA.i18n.get()), iconName: "checkCircle", sub: t("عبر جميع كورساتك", "across all courses") }),
      CA.ui.statCard({ label: t("إجمالي XP", "Total XP"), value: CA.util.num(data.stats.xp, CA.i18n.get()), iconName: "sparkles", sub: `${t("المستوى", "Level")} ${data.level}`, accent: "xp" }),
      CA.ui.statCard({ label: t("سلسلة الأيام", "Day streak"), value: `${CA.util.num(data.stats.streak, CA.i18n.get())}`, iconName: "flame", sub: t("حافظ على العادة", "Keep the habit"), accent: "streak" }),
      CA.ui.statCard({ label: t("تحديات محلولة", "Challenges solved"), value: CA.util.num(data.stats.challenges, CA.i18n.get()), iconName: "swords", sub: t("حلول مقبولة", "accepted solutions") }),
      CA.ui.statCard({ label: t("متوسط الاختبارات", "Quiz average"), value: `${data.stats.quizAverage}%`, iconName: "target", sub: t("آخر المحاولات", "recent attempts") }));

    const continueSection = el("section", { class: "card span-2" },
      el("div", { class: "card-head" },
        el("div", null, el("span", { class: "kicker", text: t("تابع من حيث توقفت", "Pick up where you left off") }), el("h2", { text: t("استكمل رحلتك", "Continue your journey") })),
        el("a", { class: "text-link", href: "#/courses?status=progress" }, t("عرض الكل", "View all"), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 14))),
      data.continueCourses.length
        ? el("div", { class: "continue-list" }, data.continueCourses.map((course) => el("article", { class: "continue-card" },
          el("a", { href: `#/courses/${course.id}`, class: "continue-cover-link", "aria-label": CA.pick(course.title) }, CA.ui.courseCover(course, { class: "small" })),
          el("div", { class: "continue-body" },
            el("div", { class: "row wrap between gap-sm" },
              el("span", { class: "pill", text: CA.pick(course.instructor?.name || "") }),
              el("span", { class: "muted small", text: `${course.completedLessons}/${course.lessonsCount} ${t("درس", "lessons")}` })),
            el("h3", null, el("a", { href: `#/courses/${course.id}` }, CA.pick(course.title))),
            el("p", { class: "muted small clamp-2", text: CA.pick(course.description) }),
            el("div", { class: "row between small" }, el("span", { text: t("التقدّم", "Progress") }), el("strong", { text: `${course.progress}%` })),
            CA.ui.progress(course.progress, { class: "thin" }),
            el("div", { class: "continue-foot" },
              el("span", { class: "muted small" }, icon("play", 13), course.nextLesson ? `${t("التالي", "Next")}: ${CA.pick(course.nextLesson.title)}` : t("مكتمل", "Completed")),
              el("a", { class: "btn btn-primary btn-sm", href: course.nextLesson ? `#/lessons/${course.nextLesson.id}` : `#/courses/${course.id}` }, t("متابعة", "Continue"), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 14)))))))
        : CA.ui.empty({ iconName: "book", title: t("لم تبدأ أي كورس بعد", "You have not started a course yet"), text: t("اختر كورسًا يناسب مستواك وابدأ أول درس.", "Pick a course that fits your level and start your first lesson."), action: { label: t("اكتشف الكورسات", "Explore courses"), icon: "search", onClick: () => { location.hash = "#/courses"; } } }));

    const goalPanel = el("section", { class: "card goal-card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("عادة يومية", "Daily habit") }), el("h2", { text: t("هدفك اليومي", "Daily goal") })),
        CA.ui.iconBtn("edit", t("تعديل الهدف", "Edit goal"), () => editGoal(data.stats.dailyGoal))),
      el("div", { class: "goal-ring", style: { "--pct": `${todayPct * 3.6}deg` } },
        el("div", { class: "goal-ring-inner" }, el("strong", { text: `${todayPct}%` }), el("span", { text: t("مكتمل", "complete") }))),
      el("p", { class: "center muted" }, `${data.stats.todayXp} / ${data.stats.dailyGoal} XP`),
      todayPct >= 100 ? el("p", { class: "success-note" }, icon("checkCircle", 16), t("أنجزت هدف اليوم! 🎉", "You hit today's goal! 🎉")) : el("p", { class: "muted small center", text: t(`تحتاج ${data.stats.dailyGoal - data.stats.todayXp} XP لإكمال هدف اليوم.`, `${data.stats.dailyGoal - data.stats.todayXp} XP left to reach today's goal.`) }));

    const activityPanel = el("section", { class: "card span-2" },
      el("div", { class: "card-head" },
        el("div", null, el("span", { class: "kicker", text: t("الاستمرارية تصنع الفرق", "Consistency builds mastery") }), el("h2", { text: t("نشاط آخر 7 أيام", "Last 7 days") })),
        el("span", { class: "badge badge-soft", text: t("وقت فعلي", "Real time") })),
      el("div", { class: "activity-layout" }, chart.node),
      chart.summary);

    const upcomingPanel = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("قادم", "Coming up") }), el("h2", { text: t("مهامك القادمة", "Upcoming tasks") })),
        el("a", { class: "text-link", href: "#/exams" }, t("الاختبارات", "Exams"))),
      data.upcoming.length
        ? el("div", { class: "task-list" }, data.upcoming.map((task) => {
          const days = Math.max(0, Math.ceil((new Date(task.at) - Date.now()) / 864e5));
          return el("a", { class: `task ${days <= 2 ? "urgent" : ""}`, href: task.href || "#/exams" },
            el("span", { class: "task-icon" }, icon("clipboard", 17)),
            el("span", { class: "task-copy" }, el("strong", { text: CA.pick(task.title) }), el("span", { text: task.meta })),
            el("span", { class: "task-time" }, days ? `${days} ${t("يوم", "d")}` : t("اليوم", "Today")));
        }))
        : CA.ui.empty({ iconName: "calendar", title: t("لا مواعيد قادمة", "No upcoming deadlines"), text: t("عندما يفتح اختبار أو مهمة ستظهر هنا.", "When a quiz opens it will appear here.") }));

    const recentPanel = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("سجل النشاط", "Activity log") }), el("h2", { text: t("آخر أنشطتك", "Recent activity") }))),
      data.recent.length
        ? el("div", { class: "recent-list" }, data.recent.map((item) => el("div", { class: "recent-item" },
          el("span", { class: `recent-icon ${item.type}` }, icon(activityIcon(item.type), 16)),
          el("div", { class: "recent-copy" }, el("strong", { text: CA.pick(item.title) }), el("span", { text: `${activityLabel(item.type)} · ${CA.util.relTime(item.at, CA.i18n.get())}` })),
          item.xp ? el("span", { class: "xp-chip", text: `+${item.xp} XP` }) : null)))
        : CA.ui.empty({ iconName: "activity", title: t("لا نشاط بعد", "No activity yet"), text: t("أكمل درسًا لتظهر أول نقطة هنا.", "Complete a lesson to see your first activity.") }));

    const topThree = leaders.slice(0, 3);
    const leaderPanel = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("المجتمع", "Community") }), el("h2", { text: t("أفضل المتعلمين", "Top learners") })), el("a", { class: "text-link", href: "#/leaderboard" }, t("الترتيب", "Ranking"))
      ),
      el("div", { class: "mini-leaders" }, topThree.map((p) => el("a", { class: "mini-leader", href: "#/leaderboard" },
        el("span", { class: `rank-num rank-${p.rank}` }, `#${p.rank}`), CA.ui.avatar(p, 32), el("span", { class: "mini-leader-copy" }, el("strong", { text: p.name }), el("span", { text: `${p.xp} XP` })), el("span", { class: "muted small", text: `L${p.level}` })))),
      el("div", { class: "your-rank" }, el("span", { class: "rank-num", text: myRank ? `#${myRank}` : "—" }), CA.ui.avatar(user, 32, "you"),
        el("span", { class: "mini-leader-copy" }, el("strong", { text: t("أنت", "You") }), el("span", { text: t("ترتيبك الحالي", "Your current rank") })), el("strong", { class: "small", text: `${data.stats.xp} XP` })));

    const badgesPanel = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("محطاتك المميزة", "Your milestones") }), el("h2", { text: t("أحدث الشارات", "Newest badges") })), el("a", { class: "text-link", href: "#/achievements" }, t("عرض الكل", "View all"))),
      data.badges.length
        ? el("div", { class: "badge-row" }, data.badges.map((b) => el("div", { class: "badge-chip", title: CA.pick(b.badge?.description) },
          el("span", { class: "badge-ico" }, icon(b.badge?.icon || "medal", 18)),
          el("span", null, el("strong", { text: CA.pick(b.badge?.name) }), el("span", { text: CA.util.dateFmt(b.earnedAt, CA.i18n.get()) })))))
        : CA.ui.empty({ iconName: "medal", title: t("لا شارات بعد", "No badges yet"), text: t("أكمل أول درس لفتح «أول خطوة».", "Complete your first lesson to unlock First Steps.") }));

    view.replaceChildren(el("div", { class: "dashboard" },
      hero, stats,
      el("div", { class: "dash-grid" }, continueSection, goalPanel, activityPanel, upcomingPanel, recentPanel, leaderPanel, badgesPanel)));
  }

  return { render };
})();
