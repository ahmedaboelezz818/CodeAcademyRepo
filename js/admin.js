(() => {
  const db = window.CodeAcademyService.getClient();
  const $ = s => document.querySelector(s);
  let lang = localStorage.getItem("ca-language") || "ar", page = "overview", me;
  const T = (ar, en) => lang === "ar" ? ar : en;
  const el = (tag, text = "", props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), { textContent: text, ...props }); n.append(...kids); return n; };
  const must = async (query, label = "query") => {
    const request = Promise.resolve(query);
    const result = window.CAAsync?.timeout ? await window.CAAsync.timeout(request, 15000, label) : await request;
    if (result && result.error) throw result.error;
    return result ? result.data : null;
  };
  const call = async (name, args) => await must(db.rpc(name, args));
  const btn = (text, action, cls = "btn btn-outline btn-sm") => el("button", text, { className: cls, onclick: async e => {
    e.target.disabled = true;
    try { await action(); } catch (error) { console.error(error); alert(T("تعذر التنفيذ: ", "Failed: ") + error.message); }
    e.target.disabled = false;
  } });

  const pages = {
    overview: ["📊 نظرة عامة", "📊 Overview", async () => {
      const [s, o] = [await call("admin_stats"), await call("admin_overview")];
      const cards = [[T("المستخدمون","Users"), s.users], [T("نشطون هذا الأسبوع","Active this week"), s.active_7d], [T("الكورسات","Courses"), s.courses],
        [T("دروس مكتملة","Lessons completed"), s.completed_lessons], [T("متوسط الدرجات %","Average score %"), s.average_score_pct ?? 0],
        [T("الإيرادات","Revenue"), o.revenue], [T("طلبات دفع معلقة","Pending payments"), o.pending]];
      const max = Math.max(1, ...o.signups.map(d => d.count));
      return [el("div", "", { className: "stats" }, ...cards.map(([label, value]) => {
          const number = el("b", "0"), start = performance.now();
          requestAnimationFrame(function step(now) { const p = Math.min(1, (now - start) / 700); number.textContent = Math.round(value * p); if (p < 1) requestAnimationFrame(step); });
          return el("article", "", { className: "panel" }, number, el("span", label));
        })),
        el("h2", T("التسجيلات آخر 7 أيام", "Sign-ups, last 7 days")),
        el("div", "", { className: "bars" }, ...o.signups.map(d => el("div", "", {}, el("b", d.count), el("i", "", { style: `height:${100 * d.count / max}px` }), el("small", d.day.slice(5))))),
        el("h2", T("أعلى الطلاب", "Top students")), ...o.top.map((t, i) => el("p", `#${i + 1} ${t.name || "—"} · ${t.xp} XP`))];
    }],
    students: ["👥 المستخدمون", "👥 Users", async (search = "") => {
      const rows = await call("admin_users", { p_search: search });
      const find = el("input", "", { value: search, placeholder: T("اسم أو بريد ثم Enter", "Name or email, then Enter") });
      find.onchange = () => show(find.value.trim());
      return [find, ...rows.map(u => {
        const role = el("select", "", { disabled: u.id === me }, ...["student","teacher","admin"].map(r => new Option(r, r, false, r === u.role)));
        const set = async (p_role, p_disabled) => { if (confirm(T("تأكيد؟", "Confirm?"))) await call("admin_set_user", { p_user: u.id, p_role, p_disabled }); show(search); };
        role.onchange = () => set(role.value, u.disabled).catch(e => alert(e.message));
        const off = btn(u.disabled ? T("تفعيل", "Enable") : T("تعطيل", "Disable"), () => set(u.role, !u.disabled));
        off.disabled = u.id === me;
        return el("div", "", { className: "item" }, el("span", `${u.name || "—"} · ${u.email}`), role, off,
          btn(T("إنذار", "Warn"), async () => {
            const text = prompt(T("نص الإنذار", "Warning text"));
            if (text?.trim()) { await call("admin_notify", { p_user: u.id, p_message: "⚠ " + text.trim() }); alert(T("تم الإرسال", "Sent")); }
          }));
      })];
    }],
    payments: ["💳 المدفوعات", "💳 Payments", async () => {
      const rows = await must(db.from("payments").select("*,courses(title)").order("id", { ascending: false }).limit(100));
      const users = await call("admin_users", { p_search: "" });
      return rows.length ? rows.map(y => el("div", "", { className: "item" },
        el("span", `${users.find(u => u.id === y.user_id)?.email || y.user_id} · ${y.courses?.title} · ${y.amount} · ${y.reference} · ${y.status}`),
        ...(y.status === "pending" ? [true, false].map(ok => btn(ok ? T("قبول", "Approve") : T("رفض", "Reject"), async () => {
          if (confirm(T("تأكيد؟", "Confirm?"))) { await call("admin_review_payment", { p_id: y.id, p_ok: ok }); show(); }
        })) : []))) : [el("p", T("لا توجد طلبات", "No requests"))];
    }],
    notify: ["🔔 الإشعارات", "🔔 Broadcast", async () => {
      const text = el("textarea", "", { maxLength: 300, rows: 4 });
      return [el("label", T("رسالة لكل الطلاب", "Message to all students"), {}, text), btn(T("إرسال", "Send"), async () => {
        if (!text.value.trim() || !confirm(T("إرسال لكل الطلاب؟", "Send to all students?"))) return;
        await call("admin_notify", { p_user: null, p_message: text.value }); text.value = ""; alert(T("تم الإرسال", "Sent"));
      }, "btn btn-primary")];
    }],
    settings: ["⚙ الإعدادات", "⚙ Settings", async () => {
      const s = await must(db.from("settings").select("*").eq("id", 1).single());
      const inputs = { platform_name: el("input", "", { value: s.platform_name }), announcement: el("textarea", "", { value: s.announcement }),
        payment_instructions: el("textarea", "", { value: s.payment_instructions }) };
      const names = { platform_name: T("اسم المنصة","Platform name"), announcement: T("إعلان الصفحة الرئيسية","Landing announcement"), payment_instructions: T("تعليمات الدفع","Payment instructions") };
      return [...Object.entries(inputs).map(([k, input]) => el("label", names[k], {}, input)), btn(T("حفظ", "Save"), async () => {
        await must(db.from("settings").update(Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value.trim()]))).eq("id", 1).select().single());
        alert(T("تم الحفظ", "Saved"));
      }, "btn btn-primary")];
    }],
    audit: ["🧾 سجل العمليات", "🧾 Audit log", async () => await must(db.from("audit_logs").select("*").order("id", { ascending: false }).limit(50))
      .map(l => el("p", `${new Date(l.created_at).toLocaleString()} · ${l.action} · ${l.target ?? ""}`, { className: "item", dir: "ltr" }))]
  };

  let ticket = 0;
  async function show(arg) {
    const mine = ++ticket;
    document.documentElement.lang = lang;
    document.documentElement.dir = T("rtl", "ltr");
    $("#lang").textContent = T("EN", "AR");
    $("#menu").replaceChildren(...Object.entries(pages).map(([key, p]) => el("button", T(p[0], p[1]), { className: key === page ? "on" : "", onclick: () => { page = key; show(); } })),
      el("a", T("📚 المحتوى", "📚 Content"), { href: "manage.html" }), el("a", T("💬 المجتمع", "💬 Community"), { href: "community.html" }), el("a", T("🏠 لوحة الطالب", "🏠 Student view"), { href: "index.html" }));
    window.CALegacy.loading($("#view"));
    let out;
    try { out = [el("h1", T(pages[page][0], pages[page][1])), ...await pages[page][2](arg)]; }
    catch (error) { console.error(error); out = [el("p", T("تعذر التحميل", "Could not load")), btn(T("إعادة المحاولة", "Retry"), () => show())]; }
    if (mine === ticket) $("#view").replaceChildren(...out);
  }
  $("#lang").onclick = () => { lang = T("en", "ar"); localStorage.setItem("ca-language", lang); show(); };
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  if (!db) {
    location.replace("auth.html");
    return;
  } else {
    window.CALegacy.loading($("#view"));
    window.CALegacy.session(db).then(async (session) => {
      if (!session) { location.replace("auth.html"); return; }
      me = session.user.id;
      try {
        const userRole = await must(db.rpc("my_role"));
        if (userRole === "admin") show();
        else location.replace("index.html");
      } catch (error) {
        window.CALegacy.error($("#view"), error, () => location.reload());
      }
    }).catch((error) => window.CALegacy.error($("#view"), error, () => location.reload()));
  }
})();
