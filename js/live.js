/* With Supabase configured, replace every demo number on the dashboard with real data. */
(() => {
  const service = window.CodeAcademyService;
  if (!service.isConfigured()) return;
  const $ = s => document.querySelector(s);
  const el = (tag, className = "", text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
  let data;
  const T = (ar, en) => document.documentElement.lang === "en" ? en : ar;

  function draw() {
    const set = (s, text) => { const n = $(s); if (n) n.textContent = text; };
    document.querySelectorAll(".stat-trend,.nav-count,.notification-dot").forEach(n => n.hidden = true);
    if (!data) {
      ["#xpValue","#levelValue","#lessonsValue","#streakValue"].forEach(s => set(s, "—"));
      [".leaderboard-list",".your-rank",".chart",".activity-summary",".achievement-grid",".course-feature"].forEach(s => $(s).hidden = true);
      return;
    }
    [".leaderboard-list",".your-rank",".chart",".activity-summary",".achievement-grid",".course-feature"].forEach(s => $(s).hidden = false);
    const { me, leaders, badges, week } = data;
    set("#xpValue", me.xp); set("#levelValue", me.level); set("#lessonsValue", data.lessons_done); set("#streakValue", me.streak);
    $(".mini-progress span").style.width = `${(me.xp % 250) / 2.5}%`;
    set('[data-i18n="levelCaption"]', T(`${250 - me.xp % 250} نقطة للمستوى التالي`, `${250 - me.xp % 250} XP to the next level`));
    set('[data-i18n="lessonsCaption"]', T(`من أصل ${data.lessons_total}`, `Out of ${data.lessons_total}`));
    $(".leaderboard-list").replaceChildren(...leaders.slice(0, 3).map(p => {
      const row = el("div", "leader-row"), name = el("div", "leader-name");
      name.append(el("strong", "", p.full_name || T("طالب", "Student")), el("span", "", `${T("المستوى", "Level")} ${p.level}`));
      row.append(el("span", "leader-position", p.pos), name, el("strong", "leader-points", `${p.xp} XP`));
      return row;
    }));
    set(".your-rank .rank-number", me.rank ? `#${me.rank}` : "—"); set(".rank-xp", `${me.xp} XP`);
    const max = Math.max(1, ...week.map(d => d.count));
    $(".chart").replaceChildren(...week.map(d => {
      const column = el("div", "chart-column"), bar = el("div", "bar");
      bar.style.height = `${Math.max(4, 100 * d.count / max)}px`;
      column.append(el("b", "", d.count), bar, el("span", "", new Date(d.date + "T12:00").toLocaleDateString(T("ar-EG", "en-US"), { weekday: "short" })));
      return column;
    }));
    $(".activity-summary").replaceChildren(el("span", "", T("الإنجازات المكتسبة للنقاط يومياً", "XP-earning activities per day")));
    $(".achievement-grid").replaceChildren(...badges.map(b => {
      const item = el("div", b.earned ? "achievement-item" : "achievement-item locked");
      item.append(el("strong", "", `${b.earned ? "🏅" : "🔒"} ${T(b.ar, b.en)}`));
      return item;
    }));
    const link = el("a", "btn btn-primary", T("افتح كورساتك", "Open your courses"));
    link.href = "courses.html";
    $(".course-feature").replaceChildren(link);
  }

  addEventListener("DOMContentLoaded", async () => {
    draw();
    const library = el("a", "nav-link", "📚 Library");
    library.href = "more.html?tab=library";
    $(".sidebar-scroll")?.append(library);
    const community = el("a", "nav-link", "💬 Community");
    community.href = "community.html";
    $(".sidebar-scroll")?.append(community);
    service.getClient().rpc("my_role").then(({ data: role }) => {
      if (role !== "teacher" && role !== "admin") return;
      const link = el("a", "nav-link", "⚙ Manage");
      link.href = role === "admin" ? "admin.html" : "manage.html";
      $(".sidebar-scroll")?.append(link);
    });
    $("#languageToggle").addEventListener("click", () => setTimeout(draw));
    const { data: result, error } = await service.getClient().rpc("my_dashboard");
    if (error) return console.warn(error);
    data = result; draw();
    setTimeout(draw, 1500); // after app.js finishes its own profile render
  });
})();

/* Bell, profile and search open their pages (capture phase, before the demo handlers). */
if (window.CodeAcademyService.isConfigured()) {
  const go = (event, url) => { event.preventDefault(); event.stopImmediatePropagation(); location.href = url; };
  addEventListener("click", e => {
    if (e.target.closest("#notificationButton")) go(e, "more.html?tab=notifications");
    else if (e.target.closest("#profileButton")) go(e, "more.html?tab=profile");
  }, true);
  addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.id === "globalSearch" && e.target.value.trim()) go(e, "more.html?tab=search&q=" + encodeURIComponent(e.target.value.trim()));
  }, true);
}
