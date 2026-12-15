(() => {
  const db = window.CodeAcademyService.getClient();
  const view = document.querySelector("#view");
  const params = new URLSearchParams(location.search);
  const tab = params.get("tab") || "notifications";
  let lang = localStorage.getItem("ca-language") || "ar";
  const T = (ar, en) => lang === "ar" ? ar : en;
  const el = (tag, text = "", props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
  const must = async (query, label = "query") => {
    const request = Promise.resolve(query);
    const result = window.CAAsync?.timeout ? await window.CAAsync.timeout(request, 15000, label) : await request;
    if (result && result.error) throw result.error;
    return result ? result.data : null;
  };

  const tabs = {
    async notifications() {
      const rows = await must(db.from("notifications").select("*").order("id", { ascending: false }).limit(30));
      const mark = async ids => { if (ids.length) await must(db.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids)); render(); };
      const unread = rows.filter(n => !n.read_at);
      return [el("h1", `${T("الإشعارات", "Notifications")} (${unread.length} ${T("غير مقروء", "unread")})`),
        el("button", T("تحديد الكل كمقروء", "Mark all as read"), { className: "btn btn-outline btn-sm", disabled: !unread.length, onclick: () => mark(unread.map(n => n.id)) }),
        ...rows.map(n => el("button", `${n.read_at ? "" : "● "}${T(n.title_ar, n.title_en)}`, { className: "btn row-link", onclick: () => mark(n.read_at ? [] : [n.id]) })),
        ...(rows.length ? [] : [el("p", T("لا توجد إشعارات", "No notifications"))])];
    },
    async search() {
      const box = el("input", "", { value: params.get("q") || "", placeholder: T("ابحث ثم Enter", "Search, then Enter"), type: "search" });
      box.onchange = () => { params.set("q", box.value.trim()); history.replaceState(null, "", "?" + params); render(); };
      const q = (params.get("q") || "").slice(0, 60);
      const rows = q ? await must(db.rpc("search_content", { q })) : [];
      return [el("h1", T("البحث", "Search")), box, ...rows.map(r => el("a", `${r.title} · ${r.kind}`, { href: r.url, className: "row-link" })),
        ...(q && !rows.length ? [el("p", T("لا توجد نتائج", "No results"))] : [])];
    },
    async notes() {
      const rows = await must(db.from("notes").select("*").order("id", { ascending: false }).limit(50));
      const box = el("textarea", "", { className: "trace-input", maxLength: 5000, dir: "auto" });
      const add = el("button", T("حفظ الملاحظة", "Save note"), { className: "btn btn-primary btn-sm" });
      add.onclick = async () => {
        if (!box.value.trim()) return;
        add.disabled = true;
        const { error } = await db.from("notes").insert({ body: box.value.trim() });
        if (error) { add.disabled = false; alert(T("تعذر الحفظ", "Could not save")); } else render();
      };
      return [el("h1", T("ملاحظاتي", "My notes")), box, add, ...rows.map(n => {
        const item = el("div", "", { className: "row-link" });
        item.append(el("p", n.body, { dir: "auto" }), el("button", T("حذف", "Delete"), { className: "btn btn-outline btn-sm", onclick: async () => {
          if (!confirm(T("حذف الملاحظة؟", "Delete this note?"))) return;
          const { error } = await db.from("notes").delete().eq("id", n.id);
          if (error) alert(T("تعذر الحذف", "Could not delete")); else render();
        } }));
        return item;
      })];
    },
    async library() {
      const rows = await must(db.from("resources").select("title,url").eq("published", true).order("id"));
      return [el("h1", T("المكتبة", "Library")), ...rows.map(r => el("a", r.title, { href: r.url, target: "_blank", rel: "noopener", className: "row-link" })),
        ...(rows.length ? [] : [el("p", T("لا توجد ملفات بعد", "Nothing here yet"))])];
    },
    async profile() {
      const session = await window.CALegacy.session(db);
      if (!session) throw new Error("NOT_AUTHENTICATED");
      const me = await must(db.from("profiles").select("*").eq("id", session.user.id).single());
      const d = await must(db.rpc("my_dashboard"));
      const log = await must(db.from("notifications").select("*").order("id", { ascending: false }).limit(10));
      const picture = el("img", "", { src: me.avatar_url || "", alt: "", width: 80, height: 80, hidden: !me.avatar_url });
      const file = el("input", "", { type: "file", accept: "image/png,image/jpeg,image/webp" });
      file.onchange = async () => {
        const image = file.files[0];
        if (!image) return;
        if (image.size > 1048576) return alert(T("الصورة أكبر من 1 ميجابايت", "Image is larger than 1 MB"));
        const path = `${session.user.id}/avatar`;
        const store = db.storage.from("avatars");
        let { error } = await store.upload(path, image, { upsert: true, contentType: image.type });
        if (!error) ({ error } = await db.from("profiles").update({ avatar_url: `${store.getPublicUrl(path).data.publicUrl}?v=${Date.now()}` }).eq("id", session.user.id));
        if (error) alert(T("تعذر رفع الصورة", "Upload failed")); else render();
      };
      return [picture, file, el("h1", me.full_name || T("طالب", "Student")), el("p", session.user.email, { dir: "ltr" }),
        el("a", T("تعديل الاسم", "Edit name"), { href: "auth.html?mode=profile" }),
        el("p", `${T("المستوى", "Level")} ${d.me.level} · ${d.me.xp} XP · ${T("السلسلة", "Streak")} ${d.me.streak} · ${T("دروس مكتملة", "Lessons done")} ${d.lessons_done}/${d.lessons_total}`),
        el("h2", T("الشارات", "Badges")), ...d.badges.map(b => el("p", `${b.earned ? "🏅" : "🔒"} ${T(b.ar, b.en)}`)),
        el("h2", T("سجل النشاط", "Activity")), ...log.map(n => el("p", `${new Date(n.created_at).toLocaleDateString()} · ${T(n.title_ar, n.title_en)}`))];
    },
    async leaderboard() {
      const d = await must(db.rpc("my_dashboard"));
      return [el("h1", T("لوحة الأوائل", "Leaderboard")), el("p", `${T("مركزك", "Your rank")}: ${d.me.rank ?? "—"}`),
        ...d.leaders.map(p => el("p", `#${p.pos} ${p.full_name || T("طالب", "Student")} · ${T("المستوى", "Level")} ${p.level} · ${p.xp} XP`, { className: "row-link" }))];
    }
  };

  async function render() {
    document.documentElement.lang = lang;
    document.documentElement.dir = T("rtl", "ltr");
    document.querySelector("#lang").textContent = T("EN", "AR");
    document.querySelector("#home").textContent = T("لوحة التحكم", "Dashboard");
    window.CALegacy.loading(view, T("جارٍ تحميل المحتوى…", "Loading content…"));
    try { view.replaceChildren(...await (tabs[tab] || tabs.notifications)()); }
    catch (error) {
      console.error(error);
      window.CALegacy.error(view, error, render, T("تعذر تحميل البيانات", "Could not load data"));
    }
  }

  document.querySelector("#lang").onclick = () => { lang = T("en", "ar"); localStorage.setItem("ca-language", lang); render(); };
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  if (!db) {
    location.replace("auth.html");
    return;
  } else {
    window.CALegacy.loading(view, T("جارٍ التحقق من الجلسة…", "Checking your session…"));
    window.CALegacy.session(db).then((session) => {
      if (!session) { location.replace("auth.html"); return; }
      render();
      if (tab === "notifications") {
        const channel = db.channel("notes").on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${session.user.id}` }, render).subscribe();
        window.CALegacy.onLeave(() => { try { db.removeChannel(channel); } catch { /* already closed */ } });
      }
    }).catch((error) => window.CALegacy.error(view, error, () => location.reload(), T("تعذر التحقق من الجلسة", "Could not verify your session")));
  }
})();
