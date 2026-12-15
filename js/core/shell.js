/* Application shell: sidebar, topbar, navigation, search, notifications, theme/lang. */
window.CA = window.CA || {};

CA.shell = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;
  let root = null;
  let currentRoute = "#/dashboard";
  let langHandler = null;
  let notifOpen = false;
  let profileOpen = false;
  let outsideHandler = null;

  const NAV = {
    student: [
      { label: { ar: "التعلّم", en: "LEARNING" }, items: [
        { route: "#/dashboard", icon: "dashboard", label: { ar: "لوحة التحكم", en: "Dashboard" } },
        { route: "#/courses", icon: "book", label: { ar: "الكورسات", en: "Courses" } },
        { route: "#/exams", icon: "clipboard", label: { ar: "الاختبارات", en: "Exams" } },
        { route: "#/challenges", icon: "swords", label: { ar: "التحديات", en: "Challenges" } },
        { route: "#/projects", icon: "folder", label: { ar: "مشاريعي", en: "Projects" } },
        { route: "#/notes", icon: "notebook", label: { ar: "ملاحظاتي", en: "Notes" } }
      ] },
      { label: { ar: "التقدّم", en: "PROGRESS" }, items: [
        { route: "#/leaderboard", icon: "trophy", label: { ar: "لوحة المتصدرين", en: "Leaderboard" } },
        { route: "#/achievements", icon: "medal", label: { ar: "الإنجازات", en: "Achievements" } },
        { route: "#/certificates", icon: "award", label: { ar: "شهاداتي", en: "My Certificates" } }
      ] },
      { label: { ar: "المجتمع", en: "COMMUNITY" }, items: [
        { route: "#/community", icon: "message", label: { ar: "مجتمع الطلاب", en: "Community" } },
        { route: "#/playground", icon: "terminal", label: { ar: "معمل الأكواد", en: "Code Lab" }, href: "playground.html" }
      ] },
      { label: { ar: "الحساب", en: "ACCOUNT" }, items: [
        { route: "#/profile", icon: "user", label: { ar: "ملفي الشخصي", en: "Profile" } },
        { route: "#/notifications", icon: "bell", label: { ar: "الإشعارات", en: "Notifications" }, badge: true },
        { route: "#/settings", icon: "settings", label: { ar: "الإعدادات", en: "Settings" } }
      ] }
    ],
    teacher: [
      { label: { ar: "لوحة المدرس", en: "TEACHING" }, items: [
        { route: "#/teacher", icon: "dashboard", label: { ar: "نظرة عامة", en: "Overview" } },
        { route: "#/teacher/courses", icon: "book", label: { ar: "كورساتي", en: "My courses" } },
        { route: "#/teacher/students", icon: "users", label: { ar: "الطلاب", en: "Students" } },
        { route: "#/teacher/submissions", icon: "inbox", label: { ar: "التسليمات", en: "Submissions" } },
        { route: "#/teacher/reports", icon: "chart", label: { ar: "التقارير", en: "Reports" } }
      ] },
      { label: { ar: "الاستكشاف", en: "EXPLORE" }, items: [
        { route: "#/courses", icon: "graduation", label: { ar: "عرض الطالب", en: "Student view" } },
        { route: "#/leaderboard", icon: "trophy", label: { ar: "المتصدرون", en: "Leaderboard" } },
        { route: "#/playground", icon: "terminal", label: { ar: "معمل الأكواد", en: "Code Lab" }, href: "playground.html" }
      ] },
      { label: { ar: "الحساب", en: "ACCOUNT" }, items: [
        { route: "#/profile", icon: "user", label: { ar: "ملفي", en: "Profile" } },
        { route: "#/notifications", icon: "bell", label: { ar: "الإشعارات", en: "Notifications" }, badge: true },
        { route: "#/settings", icon: "settings", label: { ar: "الإعدادات", en: "Settings" } }
      ] }
    ],
    admin: [
      { label: { ar: "الإدارة", en: "ADMIN" }, items: [
        { route: "#/admin", icon: "dashboard", label: { ar: "نظرة عامة", en: "Overview" } },
        { route: "#/admin/users", icon: "users", label: { ar: "المستخدمون", en: "Users" } },
        { route: "#/admin/courses", icon: "book", label: { ar: "الكورسات", en: "Courses" } },
        { route: "#/admin/categories", icon: "tag", label: { ar: "التصنيفات", en: "Categories" } },
        { route: "#/admin/content", icon: "layers", label: { ar: "المحتوى", en: "Content" } },
        { route: "#/admin/questions", icon: "clipboard", label: { ar: "بنك الأسئلة", en: "Questions" } },
        { route: "#/admin/challenges", icon: "swords", label: { ar: "التحديات", en: "Challenges" } },
        { route: "#/admin/rewards", icon: "award", label: { ar: "المكافآت", en: "Rewards" } },
        { route: "#/admin/notifications", icon: "bell", label: { ar: "إرسال إشعار", en: "Notifications" } },
        { route: "#/admin/settings", icon: "settings", label: { ar: "إعدادات المنصة", en: "Settings" } },
        { route: "#/admin/certificates", icon: "award", label: { ar: "الشهادات", en: "Certificates" } },
        { route: "#/admin/audit", icon: "shield", label: { ar: "سجل التدقيق", en: "Audit log" } }
      ] },
      { label: { ar: "أدوات", en: "TOOLS" }, items: [
        { route: "#/teacher", icon: "graduation", label: { ar: "لوحة المدرس", en: "Teacher view" } },
        { route: "#/courses", icon: "book", label: { ar: "عرض الطالب", en: "Student view" } }
      ] },
      { label: { ar: "الحساب", en: "ACCOUNT" }, items: [
        { route: "#/profile", icon: "user", label: { ar: "ملفي", en: "Profile" } },
        { route: "#/notifications", icon: "bell", label: { ar: "الإشعارات", en: "Notifications" }, badge: true },
        { route: "#/settings", icon: "settings", label: { ar: "الإعدادات", en: "Settings" } }
      ] }
    ]
  };

  const CRUMBS = {
    "#/dashboard": { ar: "لوحة التحكم", en: "Dashboard" },
    "#/courses": { ar: "الكورسات", en: "Courses" },
    "#/exams": { ar: "الاختبارات", en: "Exams" },
    "#/challenges": { ar: "التحديات", en: "Challenges" },
    "#/projects": { ar: "المشاريع", en: "Projects" },
    "#/notes": { ar: "ملاحظاتي", en: "Notes" },
    "#/leaderboard": { ar: "لوحة المتصدرين", en: "Leaderboard" },
    "#/achievements": { ar: "الإنجازات", en: "Achievements" },
    "#/profile": { ar: "الملف الشخصي", en: "Profile" },
    "#/notifications": { ar: "الإشعارات", en: "Notifications" },
    "#/settings": { ar: "الإعدادات", en: "Settings" },
    "#/community": { ar: "المجتمع", en: "Community" },
    "#/teacher": { ar: "لوحة المدرس", en: "Teacher" },
    "#/teacher/courses": { ar: "كورساتي", en: "My courses" },
    "#/teacher/students": { ar: "الطلاب", en: "Students" },
    "#/teacher/submissions": { ar: "التسليمات", en: "Submissions" },
    "#/teacher/reports": { ar: "التقارير", en: "Reports" },
    "#/admin": { ar: "لوحة الإدارة", en: "Admin" },
    "#/admin/users": { ar: "المستخدمون", en: "Users" },
    "#/admin/courses": { ar: "إدارة الكورسات", en: "Courses" },
    "#/admin/categories": { ar: "التصنيفات", en: "Categories" },
    "#/admin/content": { ar: "إدارة المحتوى", en: "Content" },
    "#/admin/questions": { ar: "بنك الأسئلة", en: "Questions" },
    "#/admin/challenges": { ar: "إدارة التحديات", en: "Challenges" },
    "#/admin/rewards": { ar: "المكافآت وXP", en: "Rewards & XP" },
    "#/admin/notifications": { ar: "إدارة الإشعارات", en: "Notifications" },
    "#/admin/settings": { ar: "إعدادات المنصة", en: "Platform settings" },
    "#/admin/audit": { ar: "سجل التدقيق", en: "Audit log" },
    "#/search": { ar: "البحث", en: "Search" }
  };

  function navItem(item, user) {
    const isLink = !!item.href;
    const label = CA.pick(item.label);
    const node = el(isLink ? "a" : "a", {
      class: "nav-link", href: isLink ? item.href : item.route,
      dataset: { route: item.route },
      title: label,
      "aria-label": label,
      "data-tooltip": label
    }, icon(item.icon, 18), el("span", { class: "nav-label-text", text: label }),
      item.badge ? el("b", { class: "nav-badge", dataset: { navBadge: "unread" }, hidden: true }) : null);
    return node;
  }

  function render(user) {
    closeMenus();
    const previousFocus = document.activeElement;
    const existing = document.getElementById("app-shell");
    const activeRoute = currentRoute;
    const nav = NAV[user?.role] || NAV.student;
    const collapsed = localStorage.getItem("ca-nav-collapsed") === "true";

    const collapseLabel = collapsed ? t("توسيع القائمة الجانبية", "Expand sidebar") : t("طي القائمة الجانبية", "Collapse sidebar");
    const sidebar = el("aside", { class: "sidebar", id: "sidebar", "aria-label": t("التنقل الرئيسي", "Main navigation") },
      el("div", { class: "brand" },
        el("a", { class: "brand-mark", href: "#/dashboard", "aria-label": "Code Academy", title: "Code Academy" }, el("img", { class: "brand-logo", src: "assets/logo-icon.svg", alt: "Code Academy", width: 36, height: 36, draggable: "false" })),
        el("div", { class: "brand-copy" }, el("strong", { text: "Code Academy" }), el("span", { text: t("تعلّم. ابنِ. أتقن.", "Learn. Build. Master.") })),
        el("button", {
          class: "btn btn-ghost btn-icon sidebar-collapse-btn", type: "button",
          "aria-label": collapseLabel, title: collapseLabel, "aria-pressed": collapsed ? "true" : "false",
          onclick: toggleCollapse
        }, icon("panelRight", 18))),
      el("nav", { class: "sidebar-nav", "aria-label": t("روابط التنقل", "Navigation links") }, nav.map((group) =>
        el("div", { class: "nav-group" }, el("p", { class: "nav-label", text: CA.pick(group.label) }), group.items.map((item) => navItem(item, user))))),
      el("div", { class: "sidebar-bottom" },
        el("div", { class: "user-mini" },
          el("button", { class: "user-mini-btn", type: "button", onclick: () => location.hash = "#/profile", title: t("ملفي الشخصي", "My profile") },
            CA.ui.avatar(user, 38), el("span", { class: "user-mini-copy" },
              el("strong", { text: user?.name || t("زائر", "Guest") }),
              el("span", { text: t("حساب ", "Account: ") + roleLabel(user?.role) }))),
          CA.ui.iconBtn("logout", t("تسجيل الخروج", "Sign out"), signOut, "logout-btn"))
      ));

    const search = el("form", { class: "top-search", role: "search", onsubmit: (event) => {
      event.preventDefault();
      const q = input.value.trim();
      if (q) location.hash = `#/search?q=${encodeURIComponent(q)}`;
    } }, icon("search", 16),
      el("input", { id: "globalSearch", type: "search", placeholder: t("ابحث عن كورس، درس، تحدي…", "Search courses, lessons, challenges…"), "aria-label": t("بحث", "Search"), autocomplete: "off" }),
      el("kbd", { text: "Ctrl K" }));
    const input = search.querySelector("input");
    search.addEventListener("click", () => input.focus());

    const unreadBadge = el("span", { class: "notif-dot", hidden: true });
    const notifBtn = el("button", { class: "btn btn-ghost btn-icon notif-btn", type: "button", "aria-label": t("الإشعارات", "Notifications"), "aria-expanded": "false", onclick: (event) => { event.stopPropagation(); toggleNotifications(); } }, icon("bell", 19), unreadBadge);
    const profileBtn = el("button", { class: "top-profile", type: "button", "aria-expanded": "false", onclick: (event) => { event.stopPropagation(); toggleProfile(); } }, CA.ui.avatar(user, 34), el("span", { class: "top-profile-name", text: user?.name || "" }), icon("chevronDown", 14));

    const topbar = el("header", { class: "topbar" },
      el("div", { class: "topbar-start" },
        el("button", { class: "btn btn-ghost btn-icon mobile-menu", type: "button", "aria-label": t("فتح القائمة", "Open menu"), "aria-expanded": "false", "aria-controls": "sidebar", onclick: openMobile }, icon("menu", 20)),
        el("div", { class: "crumbs" }, el("a", { href: "#/dashboard", text: t("مساحة التعلّم", "Workspace") }), icon(CA.i18n.isAr() ? "chevronLeft" : "chevronRight", 13), el("strong", { text: CA.pick(CRUMBS[activeRoute] || { ar: "صفحة", en: "Page" }) }))),
      el("div", { class: "topbar-actions" }, search,
        el("button", { class: "btn btn-ghost btn-icon", type: "button", "aria-label": t("تبديل المظهر", "Toggle theme"), title: t("تبديل المظهر", "Toggle theme"), onclick: toggleTheme }, icon(CA.theme.get() === "light" ? "moon" : "sun", 18)),
        el("button", { class: "btn btn-soft btn-sm lang-btn", type: "button", onclick: toggleLang, "aria-label": t("تغيير اللغة", "Change language") }, t("EN", "عربي")),
        notifBtn, profileBtn));

    const main = el("main", { class: "main", id: "main" }, topbar,
      el("div", { class: "page", id: "view", tabindex: "-1" }, CA.ui.loading()));

    sidebar.addEventListener("click", (event) => {
      if (event.target.closest("a.nav-link, .brand-mark")) {
        if (window.matchMedia?.("(max-width: 900px)").matches || document.body.classList.contains("nav-open")) closeMobile(false);
      }
    });

    const shell = el("div", { class: `shell ${collapsed ? "nav-collapsed" : ""}`, id: "app-shell" },
      el("div", { class: "mobile-backdrop", id: "mobileBackdrop", onclick: () => closeMobile(true) }),
      sidebar, main);

    if (existing) existing.replaceWith(shell);
    else root.append(shell);
    document.body.classList.toggle("nav-collapsed", collapsed);
    document.body.classList.remove("nav-open");

    if (user) {
      const unread = CA.api.unreadCount();
      const guarded = CA.async?.timeout ? CA.async.timeout(unread, 6000, "unread").catch(() => 0) : unread.catch(() => 0);
      guarded.then((count) => setUnread(count)).catch(() => {});
    }
    setActive(activeRoute);
    if (previousFocus && previousFocus !== document.body) {
      const isSearch = previousFocus.id === "globalSearch";
      if (isSearch) input.focus();
    }
    return document.getElementById("view");
  }

  function roleLabel(role) {
    return role === "admin" ? t("مدير", "Admin") : role === "teacher" ? t("مدرس", "Teacher") : t("طالب", "Student");
  }

  function setActive(route) {
    currentRoute = route;
    document.querySelectorAll(".nav-link[data-route]").forEach((link) => {
      const target = link.dataset.route;
      const active = route === target || (target !== "#/dashboard" && route.startsWith(target + "/")) ||
        (target === "#/courses" && (route.startsWith("#/courses") || route.startsWith("#/lessons/"))) ||
        (target === "#/teacher/courses" && route.startsWith("#/course-editor"));
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    const crumb = document.querySelector(".crumbs strong");
    if (crumb) {
      let label = CRUMBS[route];
      if (!label) {
        if (route.startsWith("#/courses/")) label = { ar: "تفاصيل الكورس", en: "Course" };
        else if (route.startsWith("#/lessons/")) label = { ar: "الدرس", en: "Lesson" };
        else if (route.startsWith("#/exams")) label = { ar: "الاختبارات", en: "Exams" };
        else if (route.startsWith("#/challenges/")) label = { ar: "التحدي", en: "Challenge" };
        else if (route.startsWith("#/projects/")) label = { ar: "المشروع", en: "Project" };
        else if (route.startsWith("#/teacher")) label = { ar: "لوحة المدرس", en: "Teacher" };
        else if (route.startsWith("#/admin")) label = { ar: "لوحة الإدارة", en: "Admin" };
        else label = { ar: "صفحة", en: "Page" };
      }
      crumb.textContent = CA.pick(label);
    }
  }

  function setUnread(count) {
    document.querySelectorAll('[data-nav-badge="unread"]').forEach((n) => { n.textContent = count > 99 ? "99+" : String(count); n.hidden = !count; });
    const dot = document.querySelector(".notif-dot");
    if (dot) dot.hidden = !count;
  }

  function toggleTheme() {
    CA.theme.toggle();
    render(CA.session.current());
    CA.router?.renderCurrent(true);
  }

  function toggleLang() {
    CA.i18n.toggle();
    render(CA.session.current());
    CA.router?.renderCurrent(true);
  }

  let mobileTrigger = null;
  let drawerKeyHandler = null;

  function toggleCollapse() {
    const shell = document.getElementById("app-shell");
    if (!shell) return;
    const collapsed = shell.classList.toggle("nav-collapsed");
    document.body.classList.toggle("nav-collapsed", collapsed);
    try { localStorage.setItem("ca-nav-collapsed", String(collapsed)); } catch { /* storage unavailable */ }
    const btn = shell.querySelector(".sidebar-collapse-btn");
    if (btn) {
      const label = collapsed ? t("توسيع القائمة الجانبية", "Expand sidebar") : t("طي القائمة الجانبية", "Collapse sidebar");
      btn.setAttribute("aria-label", label);
      btn.title = label;
      btn.setAttribute("aria-pressed", collapsed ? "true" : "false");
    }
  }

  function openMobile(event) {
    const sidebar = document.getElementById("sidebar");
    if (!sidebar || sidebar.classList.contains("open")) return;
    mobileTrigger = (event?.currentTarget instanceof HTMLElement ? event.currentTarget : null) || document.querySelector(".mobile-menu") || document.activeElement;
    sidebar.classList.add("open");
    sidebar.setAttribute("aria-hidden", "false");
    document.getElementById("mobileBackdrop")?.classList.add("show");
    document.body.classList.add("nav-open");
    document.querySelector(".mobile-menu")?.setAttribute("aria-expanded", "true");
    if (!drawerKeyHandler) {
      drawerKeyHandler = (ev) => {
        if (ev.key === "Escape" && document.body.classList.contains("nav-open")) {
          ev.preventDefault();
          closeMobile(true);
        }
      };
      document.addEventListener("keydown", drawerKeyHandler);
    }
    setTimeout(() => sidebar.querySelector(".nav-link, .sidebar-collapse-btn, .user-mini-btn")?.focus?.(), 30);
  }

  function closeMobile(restoreFocus = false) {
    const sidebar = document.getElementById("sidebar");
    const wasOpen = !!sidebar?.classList.contains("open") || document.body.classList.contains("nav-open");
    if (drawerKeyHandler) { document.removeEventListener("keydown", drawerKeyHandler); drawerKeyHandler = null; }
    if (!wasOpen) return;
    sidebar?.classList.remove("open");
    sidebar?.setAttribute("aria-hidden", "true");
    document.getElementById("mobileBackdrop")?.classList.remove("show");
    document.body.classList.remove("nav-open");
    document.querySelector(".mobile-menu")?.setAttribute("aria-expanded", "false");
    if (restoreFocus) {
      const target = mobileTrigger && mobileTrigger.isConnected ? mobileTrigger : document.querySelector(".mobile-menu");
      target?.focus?.();
    }
    mobileTrigger = null;
  }

  async function toggleNotifications() {
    const open = notifOpen;
    closeMenus();
    if (open) return;
    notifOpen = true;
    const btn = document.querySelector(".notif-btn");
    btn?.setAttribute("aria-expanded", "true");
    const panel = el("div", { class: "dropdown notif-panel", role: "menu" });
    panel.append(el("div", { class: "dropdown-head" },
      el("strong", { text: t("الإشعارات", "Notifications") }),
      el("button", { class: "text-btn", type: "button", onclick: async () => { await CA.api.markAllNotifications(); setUnread(0); closeMenus(); CA.router?.renderCurrent(true); } }, t("تحديد الكل كمقروء", "Mark all read"))));
    panel.append(el("div", { class: "dropdown-body" }, CA.ui.loading(t("جارٍ التحميل…", "Loading…"))));
    panel.append(el("a", { class: "dropdown-foot", href: "#/notifications", onclick: closeMenus }, t("عرض كل الإشعارات", "View all notifications"), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 14)));
    document.body.append(panel);
    positionDropdown(panel, btn);
    try {
      const request = CA.api.listNotifications();
      const rows = CA.async?.timeout ? await CA.async.timeout(request, 8000, "notifications") : await request;
      const body = panel.querySelector(".dropdown-body");
      body.replaceChildren();
      if (!rows.length) body.append(CA.ui.empty({ iconName: "bell", title: t("لا توجد إشعارات", "No notifications") }));
      else rows.slice(0, 5).forEach((n) => {
        const item = el("button", { class: `notif-item ${n.readAt ? "" : "unread"}`, type: "button", onclick: async () => {
          if (!n.readAt) { await CA.api.markNotification(n.id); setUnread(Math.max(0, (Number(document.querySelector('.notif-dot')?.textContent) || 1) - 1)); }
          closeMenus();
          if (n.link) location.hash = n.link.replace(/^#/, "");
          else CA.router?.renderCurrent(true);
        } }, el("span", { class: "notif-type" }, icon(notifIcon(n.type), 15)),
          el("span", { class: "notif-copy" }, el("strong", { text: CA.pick(n.title) }), el("span", { text: CA.pick(n.body) }), el("small", { text: CA.util.relTime(n.createdAt, CA.i18n.get()) })));
        body.append(item);
      });
    } catch (error) {
      panel.querySelector(".dropdown-body").replaceChildren(CA.ui.errorState(error));
    }
    const handler = (event) => { if (!panel.contains(event.target) && !btn?.contains(event.target)) closeMenus(); };
    outsideHandler = handler;
    setTimeout(() => document.addEventListener("click", handler), 0);
  }

  function notifIcon(type) {
    return { lesson: "book", project: "folder", badge: "medal", exam: "clipboard", course: "graduation", challenge: "swords", submission: "inbox", admin: "shield" }[type] || "bell";
  }

  function toggleProfile() {
    const open = profileOpen;
    closeMenus();
    if (open) return;
    profileOpen = true;
    const user = CA.session.current();
    const btn = document.querySelector(".top-profile");
    btn?.setAttribute("aria-expanded", "true");
    const panel = el("div", { class: "dropdown profile-menu", role: "menu" },
      el("div", { class: "dropdown-profile" }, CA.ui.avatar(user, 42),
        el("div", null, el("strong", { text: user?.name || "" }), el("span", { text: user?.email || "" })),
        el("span", { class: `role-pill role-${user?.role}`, text: roleLabel(user?.role) })),
      el("a", { class: "dropdown-item", href: "#/profile", onclick: closeMenus }, icon("user", 16), t("ملفي الشخصي", "My profile")),
      el("a", { class: "dropdown-item", href: "#/achievements", onclick: closeMenus }, icon("medal", 16), t("إنجازاتي", "Achievements")),
      el("a", { class: "dropdown-item", href: "#/settings", onclick: closeMenus }, icon("settings", 16), t("الإعدادات", "Settings")),
      el("hr"),
      el("button", { class: "dropdown-item danger", type: "button", onclick: signOut }, icon("logout", 16), t("تسجيل الخروج", "Sign out")));
    document.body.append(panel);
    positionDropdown(panel, btn);
    const handler = (event) => { if (!panel.contains(event.target) && !btn?.contains(event.target)) closeMenus(); };
    outsideHandler = handler;
    setTimeout(() => document.addEventListener("click", handler), 0);
  }

  function positionDropdown(panel, anchor) {
    const rect = anchor.getBoundingClientRect();
    panel.style.position = "fixed";
    const width = 340;
    const rtl = CA.i18n.isAr();
    let left = rtl ? rect.left : rect.right - width;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
    panel.style.width = `${Math.min(width, window.innerWidth - 24)}px`;
    panel.style.top = `${Math.min(rect.bottom + 8, window.innerHeight - 120)}px`;
    panel.style.left = `${left}px`;
  }

  async function showModeInfo() {
    const live = CA.isLive();
    await CA.ui.modal({
      title: live ? t("متصل بـ Supabase", "Connected to Supabase") : t("بيانات محلية + مصادقة Supabase", "Local data + Supabase authentication"),
      body: el("div", { class: "stack" },
        el("p", { text: live
          ? t("تتم القراءة والكتابة عبر Supabase Auth وRLS.", "Reads and writes go through Supabase Auth and RLS.")
          : t("كل البيانات في هذه النسخة محلية وتُحفظ في متصفحك فقط. المصادقة نفسها جاءت من Supabase Authentication ولا يوجد تسجيل دخول بدون حساب.", "All data in this build is local and stored only in your browser. Authentication itself comes from Supabase Auth; there is no sign-in without a real account.") }),
        live ? null : el("div", { class: "callout" }, t("تأكد من وجود حساب في Supabase Auth لتسجيل الدخول.", "Make sure you have a Supabase Auth account to sign in.")),
        live ? null : el("button", { class: "btn btn-danger btn-sm", type: "button", onclick: async () => {
          if (await CA.ui.confirm({ title: t("إعادة ضبط البيانات المحلية", "Reset local data"), message: t("سيتم حذف كل التغييرات المحلية واستعادة البيانات الأصلية.", "All local changes will be lost and the seed data restored."), confirmText: t("إعادة الضبط", "Reset"), danger: true })) {
            CA.store.reset(); location.reload();
          }
        } }, icon("refresh", 15), t("إعادة ضبط البيانات المحلية", "Reset local data"))),
      actions: [{ label: t("فهمت", "Got it"), value: true, primary: true }]
    });
  }

  async function signOut() {
    closeMenus();
    const ok = await CA.ui.confirm({ title: t("تسجيل الخروج", "Sign out"), message: t("هل تريد تسجيل الخروج من الحساب؟", "Do you want to sign out?"), confirmText: t("خروج", "Sign out"), danger: true });
    if (!ok) return;
    try { await CA.session.signOut(); } catch (error) { console.warn(error); }
    location.replace("auth.html");
  }

  function closeMenus() {
    document.querySelectorAll(".dropdown").forEach((node) => {
      if (node.classList.contains("closing")) return;
      node.classList.add("closing");
      setTimeout(() => node.remove(), 170);
    });
    notifOpen = false;
    profileOpen = false;
    document.querySelectorAll('[aria-expanded="true"]').forEach((n) => n.setAttribute("aria-expanded", "false"));
    if (outsideHandler) { document.removeEventListener("click", outsideHandler); outsideHandler = null; }
  }

  function mount(route, user) {
    currentRoute = route;
    root = root || document.getElementById("shell-root") || document.body;
    if (!document.getElementById("app-shell") && root.id === "shell-root") root.replaceChildren();
    return render(user);
  }

  function shortcut() {
    document.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const input = document.getElementById("globalSearch");
        if (input) { input.focus(); input.select(); }
        else { location.hash = "#/search"; setTimeout(() => document.getElementById("searchInput")?.focus(), 400); }
      }
      if (event.key === "Escape") { closeMenus(); closeMobile(true); }
    });
    window.addEventListener("resize", () => {
      closeMenus();
      if (window.innerWidth > 900) closeMobile(false);
    });
  }

  return { mount, render: (user) => render(user), setActive, setUnread, closeMenus, toggleCollapse, openMobile, closeMobile, order: 1, currentRoute: () => currentRoute, bindShortcuts: shortcut, showModeInfo };
})();
