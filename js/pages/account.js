/* Profile, notifications and settings. */
CA.pages = CA.pages || {};

CA.pages.profile = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function editProfile(profile, rerender) {
    const name = el("input", { class: "input", value: profile.name, maxlength: "80" });
    const bio = el("textarea", { class: "input", rows: "3", maxlength: "500", text: CA.pick(profile.bio) });
    const interests = el("input", { class: "input", value: (profile.interests || []).join(", "), placeholder: "JavaScript, Python" });
    const skills = el("input", { class: "input", value: (profile.skills || []).join(", "), placeholder: "HTML, CSS" });
    const goal = el("input", { class: "input", type: "number", min: "10", max: "500", step: "10", value: profile.dailyGoal || 30 });
    const color = el("input", { class: "input", type: "color", value: profile.avatarColor || "#06D6A0", style: { minHeight: "42px", padding: "4px" } });
    const value = await CA.ui.modal({
      title: t("تعديل الملف الشخصي", "Edit profile"),
      size: "lg",
      body: el("div", { class: "stack" },
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("الاسم", "Name") }), name),
          el("label", { class: "field" }, el("span", { text: t("لون الصورة", "Avatar color") }), color)),
        el("label", { class: "field" }, el("span", { text: t("نبذة", "Bio") }), bio),
        el("div", { class: "form-row" },
          el("label", { class: "field" }, el("span", { text: t("الاهتمامات (بفاصلة)", "Interests (comma separated)") }), interests),
          el("label", { class: "field" }, el("span", { text: t("المهارات (بفاصلة)", "Skills (comma separated)") }), skills)),
        el("label", { class: "field" }, el("span", { text: t("هدف XP اليومي", "Daily XP goal") }), goal)),
      actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ", "Save"), value: "save", primary: true, onClick: () => {
        if (name.value.trim().length < 2) { name.focus(); CA.ui.toast(t("الاسم قصير جدًا", "Name is too short"), "error"); return false; }
        return true;
      } }]
    });
    if (value !== "save") return;
    const split = (input) => input.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
    try {
      await CA.api.updateProfile({
        name: name.value.trim(), bio: { ar: bio.value.trim(), en: bio.value.trim() },
        interests: split(interests), skills: split(skills),
        dailyGoal: CA.util.clamp(Number(goal.value) || 30, 10, 500),
        avatarColor: color.value
      });
      CA.ui.toast(t("تم تحديث الملف", "Profile updated"));
      CA.shell.render(CA.session.current());
      rerender();
    } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
  }

  async function render(view, { user }) {
    const profile = await CA.api.getProfile(user.id);
    const achievements = await CA.api.achievements();
    const recent = profile.achievements.slice(-4).reverse();
    const xpPct = Math.round((profile.xpIntoLevel / profile.nextLevelXp) * 100);

    const hero = el("section", { class: "profile-hero" },
      CA.ui.avatar(profile, 84),
      el("div", { class: "profile-copy" },
        el("span", { class: "kicker", text: profile.role === "teacher" ? t("مدرّب", "Instructor") : profile.role === "admin" ? t("إدارة المنصة", "Platform admin") : t("طالب", "Student") }),
        el("h1", { text: profile.name }),
        el("p", { text: CA.pick(profile.bio) || t("لا نبذة بعد. أضف سطرًا يعرّف بك.", "No bio yet. Add a line about yourself.") }),
        el("div", { class: "profile-meta" },
          el("span", null, icon("mail", 13) || icon("message", 13), profile.email),
          el("span", null, icon("calendar", 13), `${t("انضم", "Joined")} ${CA.util.dateFmt(profile.joinedAt, CA.i18n.get())}`),
          profile.rank ? el("span", null, icon("trophy", 13), `${t("المركز", "Rank")} #${profile.rank}`) : null,
          el("span", null, icon("flame", 13), `${profile.streak || 0} ${t("يوم متتالي", "day streak")}`)),
        el("div", { class: "skill-tags", style: { marginBlockStart: "9px" } },
          (profile.skills || []).map((skill) => el("span", { class: "pill", text: skill })),
          (profile.interests || []).filter((i) => !(profile.skills || []).includes(i)).map((interest) => el("span", { class: "pill chip-primary", text: interest })))),
      el("div", { class: "stack", style: { alignItems: "center" } },
        el("button", { class: "btn btn-primary", type: "button", onclick: () => editProfile(profile, () => CA.router.renderCurrent(true)) }, icon("edit", 15), t("تعديل الملف", "Edit profile")),
        el("a", { class: "btn btn-ghost btn-sm", href: "#/achievements" }, icon("medal", 14), t("الشارات", "Badges"))));

    const stats = el("div", { class: "stat-grid" },
      CA.ui.statCard({ label: t("إجمالي XP", "Total XP"), value: CA.util.num(profile.xp, CA.i18n.get()), iconName: "sparkles", accent: "xp", sub: `${t("المستوى", "Level")} ${profile.level}` }),
      CA.ui.statCard({ label: t("دروس مكتملة", "Lessons completed"), value: String(profile.lessonsCompleted), iconName: "checkCircle" }),
      CA.ui.statCard({ label: t("كورسات مكتملة", "Courses completed"), value: String(profile.coursesCompleted), iconName: "graduation" }),
      CA.ui.statCard({ label: t("شارات", "Badges"), value: String(profile.achievements.length), iconName: "medal", accent: "streak" }));

    const levelCard = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("التقدم", "Progress") }), el("h2", { text: t("المستوى", "Level") })),
        el("span", { class: "badge", text: `${profile.xpIntoLevel}/${profile.nextLevelXp} XP` })),
      el("div", { class: "row gap-lg wrap" },
        CA.ui.levelRing({ level: profile.level, xpIntoLevel: profile.xpIntoLevel, levelSize: profile.nextLevelXp, size: 112 }),
        el("div", { style: { flex: 1, minWidth: "180px" } },
          el("p", { class: "muted small", text: t(`تحتاج ${profile.nextLevelXp - profile.xpIntoLevel} XP للوصول إلى المستوى ${profile.level + 1}.`, `${profile.nextLevelXp - profile.xpIntoLevel} XP to reach level ${profile.level + 1}.`) }),
          CA.ui.progress(xpPct),
          el("div", { class: "row between small", style: { marginBlockStart: "5px" } },
            el("span", { class: "muted", text: `${t("الهدف اليومي", "Daily goal")}: ${profile.dailyGoal || 30} XP` }),
            el("span", { class: "muted", text: t(`${achievements.badges.filter((b) => b.earned).length} شارة`, `${achievements.badges.filter((b) => b.earned).length} badges`) })))));

    const badgesCard = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("محطات", "Milestones") }), el("h2", { text: t("أحدث الشارات", "Recent badges") })),
        el("a", { class: "text-link", href: "#/achievements" }, t("الكل", "All"))),
      recent.length
        ? el("div", { class: "badge-row" }, recent.map((entry) => el("div", { class: "badge-chip" },
          el("span", { class: "badge-ico" }, icon(entry.badge?.icon || "medal", 16)),
          el("span", null, el("strong", { text: CA.pick(entry.badge?.name) }), el("span", { text: CA.util.dateFmt(entry.earnedAt, CA.i18n.get()) })))))
        : CA.ui.empty({ iconName: "medal", title: t("لا شارات بعد", "No badges yet"), text: t("أكمل درسًا لتبدأ.", "Complete a lesson to start.") }));

    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("حسابك", "Your account"),
        title: t("الملف الشخصي", "Profile"),
        subtitle: t("بياناتك وتقدمك وشاراتك في مكان واحد.", "Your details, progress and badges in one place."),
        actions: el("a", { class: "btn btn-ghost", href: "#/settings" }, icon("settings", 15), t("الإعدادات", "Settings"))
      }),
      hero, stats,
      el("div", { class: "grid-2", style: { alignItems: "start" } }, levelCard, badgesCard)));
  }

  return { render };
})();

CA.pages.notifications = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  const typeIcon = (type) => ({ lesson: "book", project: "folder", badge: "medal", exam: "clipboard", course: "graduation", challenge: "swords", submission: "inbox", admin: "shield" }[type] || "bell");

  async function render(view) {
    let rows = await CA.api.listNotifications();
    let filter = "all";
    const list = el("div", { class: "card", style: { padding: 0, overflow: "hidden" } });
    const tabsWrap = el("div");

    function draw() {
      const filtered = filter === "unread" ? rows.filter((n) => !n.readAt) : rows;
      tabsWrap.replaceChildren(CA.ui.tabs([
        { key: "all", label: t("الكل", "All"), count: rows.length },
        { key: "unread", label: t("غير مقروء", "Unread"), count: rows.filter((n) => !n.readAt).length }
      ], filter, (key) => { filter = key; draw(); }));
      if (!filtered.length) {
        list.replaceChildren(CA.ui.empty({ iconName: "bell", title: filter === "unread" ? t("لا إشعارات غير مقروءة", "No unread notifications") : t("لا إشعارات", "No notifications"), text: t("ستظهر هنا تحديثات دروسك ومشاريعك ونتائج الاختبارات.", "Updates about lessons, projects and exam results appear here.") }));
        return;
      }
      list.replaceChildren(...filtered.map((n) => el("div", { class: `notice-item ${n.readAt ? "" : "unread"}` },
        el("span", { class: "notif-type" }, icon(typeIcon(n.type), 17)),
        el("div", { class: "notice-body" },
          el("strong", { text: CA.pick(n.title) }),
          el("p", { text: CA.pick(n.body) }),
          el("small", { text: CA.util.relTime(n.createdAt, CA.i18n.get()) })),
        el("div", { class: "notice-actions" },
          n.link ? el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
            if (!n.readAt) { await CA.api.markNotification(n.id); refreshUnread(); }
            location.hash = n.link.replace(/^#/, "");
          } }, t("فتح", "Open")) : null,
          CA.ui.iconBtn("trash", t("حذف", "Delete"), async () => {
            await CA.api.deleteNotification(n.id);
            rows = rows.filter((x) => x.id !== n.id);
            refreshUnread();
            draw();
          })))));
    }

    async function refreshUnread() {
      try { CA.shell.setUnread(await CA.api.unreadCount()); } catch { /* ignore */ }
    }

    draw();
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("مركز التنبيهات", "Notification center"),
        title: t("الإشعارات", "Notifications"),
        subtitle: t("كل ما يهمك: دروس، تسليمات، شارات ونتائج.", "Everything that matters: lessons, submissions, badges and results."),
        actions: el("div", { class: "row gap-sm" },
          el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
            await CA.api.markAllNotifications(); rows = rows.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })); refreshUnread(); draw(); CA.ui.toast(t("تم تحديد الكل كمقروء", "All marked read"));
          } }, icon("check", 14), t("تحديد الكل", "Mark all read")),
          el("a", { class: "btn btn-ghost btn-sm", href: "#/settings" }, icon("settings", 14), t("الإعدادات", "Settings")))
      }),
      tabsWrap,
      el("div", { style: { marginBlockStart: "12px" } }, list)));
  }

  return { render };
})();

CA.pages.settings = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  async function render(view, { user }) {
    const profile = await CA.api.getProfile(user.id);
    const prefs = { lesson: true, exam: true, project: true, badge: true, marketing: false, ...(profile.prefs || {}) };
    let section = "appearance";
    const panel = el("div", { class: "settings-panel" });
    const nav = el("nav", { class: "settings-nav", "aria-label": t("أقسام الإعدادات", "Settings sections") });

    const items = [
      { key: "appearance", label: t("المظهر واللغة", "Appearance"), icon: "sun" },
      { key: "learning", label: t("التعلّم", "Learning"), icon: "book" },
      { key: "notifications", label: t("الإشعارات", "Notifications"), icon: "bell" },
      { key: "account", label: t("الحساب", "Account"), icon: "user" }
    ];

    function drawNav() {
      nav.replaceChildren(...items.map((item) => el("button", { class: item.key === section ? "active" : "", type: "button", onclick: () => { section = item.key; drawNav(); drawPanel(); } }, icon(item.icon, 15), item.label)));
    }

    async function saveProfile(patch, message) {
      try { await CA.api.updateProfile(patch); CA.ui.toast(message || t("تم الحفظ", "Saved")); CA.shell.render(CA.session.current()); }
      catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    }

    function drawPanel() {
      const saveNote = el("small", { class: "muted" });
      if (section === "appearance") {
        panel.replaceChildren(el("section", { class: "card" },
          el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("التخصيص", "Personalisation") }), el("h2", { text: t("المظهر واللغة", "Appearance & language") }))),
          el("div", { class: "setting-row" },
            el("div", null, el("strong", { text: t("الوضع الداكن", "Dark mode") }), el("p", { text: t("الوضع الافتراضي مصمم للتركيز الطويل.", "The default mode is designed for long focus sessions.") })),
            el("label", { class: "switch" }, el("input", { type: "checkbox", checked: CA.theme.get() === "dark", onchange: (e) => { CA.theme.set(e.target.checked ? "dark" : "light"); CA.shell.render(CA.session.current()); CA.router.renderCurrent(true); } }), el("span"))),
          el("div", { class: "setting-row" },
            el("div", null, el("strong", { text: t("اللغة", "Language") }), el("p", { text: t("واجهة كاملة بالعربية والإنجليزية مع اتجاه صحيح.", "A fully bilingual interface with correct direction.") })),
            el("div", { class: "row gap-sm" },
              el("button", { class: `btn btn-sm ${CA.i18n.get() === "ar" ? "btn-primary" : "btn-ghost"}`, type: "button", onclick: () => { CA.i18n.set("ar"); CA.shell.render(CA.session.current()); CA.router.renderCurrent(true); } }, "العربية"),
              el("button", { class: `btn btn-sm ${CA.i18n.get() === "en" ? "btn-primary" : "btn-ghost"}`, type: "button", onclick: () => { CA.i18n.set("en"); CA.shell.render(CA.session.current()); CA.router.renderCurrent(true); } }, "English")))));
      } else if (section === "learning") {
        const goal = el("input", { class: "input", type: "number", min: "10", max: "500", step: "10", value: profile.dailyGoal || 30, style: { maxWidth: "140px" } });
        panel.replaceChildren(el("section", { class: "card" },
          el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("الروتين", "Routine") }), el("h2", { text: t("إعدادات التعلّم", "Learning settings") }))),
          el("div", { class: "setting-row" },
            el("div", null, el("strong", { text: t("هدف XP اليومي", "Daily XP goal") }), el("p", { text: t("يظهر في لوحة التحكم ويحفزك على الاستمرار.", "Shown on your dashboard to keep you consistent.") })),
            el("div", { class: "row gap-sm" }, goal, el("button", { class: "btn btn-primary btn-sm", type: "button", onclick: async () => { await saveProfile({ dailyGoal: CA.util.clamp(Number(goal.value) || 30, 10, 500) }); saveNote.textContent = t("تم الحفظ", "Saved"); } }, t("حفظ", "Save")))),
          el("div", { class: "setting-row" },
            el("div", null, el("strong", { text: t("تنزيل بياناتي", "Export my data") }), el("p", { text: t("ملف JSON بملفك وتقدمك وملاحظاتك (نسخة تجريبية محلية).", "A JSON file with your profile, progress and notes (local demo).") })),
            el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: async () => {
              const notes = await CA.api.listNotes();
              CA.util.download("code-academy-profile.json", JSON.stringify({ profile, notes }, null, 2), "application/json");
              CA.ui.toast(t("تم تنزيل الملف", "File downloaded"));
            } }, icon("download", 14), t("تنزيل", "Download"))),
          saveNote));
      } else if (section === "notifications") {
        panel.replaceChildren(el("section", { class: "card" },
          el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("التنبيهات", "Alerts") }), el("h2", { text: t("تفضيلات الإشعارات", "Notification preferences") }))),
          el("p", { class: "muted small", text: t("هذه التفضيلات تُحفظ في ملفك وتُستخدم عند إنشاء الإشعارات.", "These preferences are stored on your profile and are used when generating notifications.") }),
          [["lesson", t("دروس جديدة", "New lessons")], ["exam", t("الاختبارات والنتائج", "Exams and results")], ["project", t("مراجعة المشاريع", "Project reviews")], ["badge", t("الشارات", "Badges")], ["marketing", t("رسائل المنصة", "Platform announcements")]].map(([key, label]) => {
            const input = el("input", { type: "checkbox", checked: prefs[key] !== false });
            input.addEventListener("change", async () => {
              prefs[key] = input.checked;
              await saveProfile({ prefs }, t("تم تحديث التفضيلات", "Preferences updated"));
            });
            return el("div", { class: "setting-row" }, el("div", null, el("strong", { text: label })), el("label", { class: "switch" }, input, el("span")));
          })));
      } else {
        panel.replaceChildren(
          el("section", { class: "card" },
            el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("الهوية", "Identity") }), el("h2", { text: t("بيانات الحساب", "Account details") }))),
            el("div", { class: "setting-row" }, el("div", null, el("strong", { text: t("الاسم", "Name") }), el("p", { text: profile.name }))),
            el("div", { class: "setting-row" }, el("div", null, el("strong", { text: t("البريد", "Email") }), el("p", { class: "ltr", text: profile.email }))),
            el("div", { class: "setting-row" }, el("div", null, el("strong", { text: t("الدور", "Role") }), el("p", { text: profile.role }))),
            el("p", { class: "muted tiny", text: t("تغيير الدور أو الحالة يتم من إدارة المنصة فقط، وتفرضه قاعدة البيانات.", "Role and status changes are admin-only and enforced by the database.") })),
          el("section", { class: "card danger-zone" },
            el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("منطقة حساسة", "Danger zone") }), el("h2", { text: t("البيانات والجلسة", "Data & session") }))),
            CA.isLive()
              ? el("p", { class: "muted small", text: t("أنت متصل بـ Supabase. تسجيل الخروج ينهي الجلسة.", "You are connected to Supabase. Signing out ends the session.") })
              : el("div", { class: "stack" },
                el("p", { class: "muted small", text: t("النسخة التجريبية تحفظ بياناتك في هذا المتصفح فقط. إعادة الضبط تحذف تغييراتك.", "The demo stores your data in this browser only. Reset removes your changes.") }),
                el("button", { class: "btn btn-danger btn-sm", type: "button", style: { width: "fit-content" }, onclick: async () => {
                  if (!await CA.ui.confirm({ title: t("إعادة ضبط البيانات", "Reset demo data"), message: t("سيتم حذف كل التغييرات المحلية واستعادة البيانات الأصلية.", "All local changes will be deleted and seed data restored."), confirmText: t("إعادة الضبط", "Reset"), danger: true })) return;
                  CA.store.reset(); location.reload();
                } }, icon("refresh", 14), t("إعادة ضبط البيانات التجريبية", "Reset demo data"))),
            el("button", { class: "btn btn-ghost btn-sm", type: "button", style: { width: "fit-content", marginBlockStart: "8px" }, onclick: async () => {
              try { await CA.session.signOut(); } catch (error) { console.warn(error); }
              location.replace("auth.html");
            } }, icon("logout", 14), t("تسجيل الخروج", "Sign out"))));
      }
    }

    drawNav(); drawPanel();
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("تحكم كامل", "Stay in control"),
        title: t("الإعدادات", "Settings"),
        subtitle: t("المظهر، اللغة، أهدافك وتفضيلات الإشعارات. كل شيء يُحفظ فورًا.", "Appearance, language, goals and notifications. Everything saves immediately.")
      }),
      el("div", { class: "settings-layout" }, nav, panel)));
  }

  return { render };
})();
