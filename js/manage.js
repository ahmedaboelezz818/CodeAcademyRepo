(() => {
  const db = window.CodeAcademyService.getClient();
  const view = document.querySelector("#view");
  let lang = localStorage.getItem("ca-language") || "ar", role, screen = home;
  const T = (ar, en) => lang === "ar" ? ar : en;
  const el = (tag, text = "", props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
  const btn = (text, onclick, cls = "btn btn-outline btn-sm") => el("button", text, { type: "button", onclick, className: cls });
  const must = async (query, label = "query") => {
    const request = Promise.resolve(query);
    const result = window.CAAsync?.timeout ? await window.CAAsync.timeout(request, 15000, label) : await request;
    if (result && result.error) throw result.error;
    return result ? result.data : null;
  };
  const fail = error => { console.error(error); alert(T("تعذر تنفيذ العملية: ", "Operation failed: ") + error.message); };
  const names = { courses: ["الكورسات","Courses"], lessons: ["الدروس","Lessons"], quizzes: ["الاختبارات","Quizzes"], challenges: ["التحديات","Challenges"], resources: ["المكتبة","Library"] };
  const fields = {
    courses: { title: "text", description: "area", level: ["beginner","intermediate","advanced"], language: "text", price: "number", sequential: "check", published: "check" },
    lessons: { module_title: "text", position: "number", title: "text", video_url: "text", body: "area", code: "area" },
    quizzes: { title: "text", lesson_id: "number", minutes: "number", show_answers: "check", published: "check" },
    resources: { title: "text", url: "text", published: "check" },
    challenges: { title: "text", description: "area", difficulty: ["easy","medium","hard"], examples: "area", limits: "text", published: "check" }
  };

  async function show(next) {
    screen = next;
    document.documentElement.lang = lang;
    document.documentElement.dir = T("rtl", "ltr");
    document.querySelector("#lang").textContent = T("EN", "AR");
    document.querySelector("#home").textContent = T("لوحة التحكم", "Dashboard");
    window.CALegacy.loading(view);
    try { await next(); }
    catch (error) { console.error(error); window.CALegacy.error(view, error, () => show(next)); }
  }

  function form(spec, values, save) {
    const box = el("form"), inputs = {};
    for (const [key, type] of Object.entries(spec)) {
      const input = Array.isArray(type) ? el("select") : el(type === "area" ? "textarea" : "input");
      if (Array.isArray(type)) input.append(...type.map(o => new Option(o)));
      else if (type !== "area") input.type = type === "check" ? "checkbox" : type;
      if (type === "check") input.checked = !!values[key]; else if (values[key] !== undefined) input.value = values[key];
      const label = el("label", key + " ");
      label.append(input); box.append(label); inputs[key] = input;
    }
    const submit = el("button", T("حفظ", "Save"), { className: "btn btn-primary btn-sm" });
    box.append(submit);
    box.onsubmit = async event => {
      event.preventDefault(); submit.disabled = true;
      const row = Object.fromEntries(Object.entries(spec).map(([k, t]) => [k, t === "check" ? inputs[k].checked : t === "number" ? Number(inputs[k].value) : inputs[k].value.trim()]));
      try { await save(row); } catch (error) { fail(error); submit.disabled = false; }
    };
    return box;
  }

  async function home() {
    const out = [el("h1", role === "admin" ? T("لوحة المدير", "Admin") : T("لوحة المدرس", "Teacher"))];
    for (const t of ["courses", "quizzes", "challenges", "resources"]) out.push(btn(T(...names[t]), () => show(() => items(t)), "row-link btn"));
    if (role === "admin") out.push(btn(T("المستخدمون", "Users"), () => show(() => users("")), "row-link btn"), btn(T("الإحصائيات وسجل العمليات", "Analytics and audit log"), () => show(stats), "row-link btn"));
    view.replaceChildren(...out);
  }

  async function items(table, parent) {
    let query = db.from(table).select("*").order(table === "lessons" ? "position" : "id");
    if (parent) query = query.eq("course_id", parent.id);
    else if (role !== "admin") { const s = await window.CALegacy.session(db); if (!s) throw new Error("NOT_AUTHENTICATED"); query = query.eq("owner_id", s.user.id); }
    const rows = await must(query);
    view.replaceChildren(btn(T("رجوع", "Back"), () => show(parent ? () => edit("courses", parent) : home)), el("h1", T(...names[table])),
      btn("+ " + T("جديد", "New"), () => show(() => edit(table, {}, parent)), "btn btn-primary btn-sm"),
      ...rows.map(r => btn((table === "lessons" ? `#${r.id} ` : "") + r.title + (r.published === false ? T(" (مخفي)", " (hidden)") : ""), () => show(() => edit(table, r, parent)), "row-link btn")));
  }

  async function edit(table, row, parent) {
    const back = () => show(() => items(table, parent));
    const out = [btn(T("رجوع", "Back"), back), form(fields[table], row, async values => {
      if (!values.title) throw new Error("title");
      if (table === "quizzes") values.lesson_id ||= null;
      if (parent && !row.id) values.course_id = parent.id;
      await must((row.id ? db.from(table).update(values).eq("id", row.id) : db.from(table).insert(values)).select().single());
      back();
    })];
    if (row.id && ["courses", "lessons", "resources"].includes(table)) out.push(btn(T("حذف", "Delete"), async () => {
      if (!confirm(T("حذف نهائي، متأكد؟", "Delete permanently?"))) return;
      const { error } = await db.from(table).delete().eq("id", row.id);
      error ? fail(error) : back();
    }));
    if (row.id && table === "courses") out.push(btn(T("الدروس", "Lessons"), () => show(() => items("lessons", row))));
    if (row.id && table === "quizzes") out.push(btn(T("إضافة سؤال", "Add question"), () => show(() => question(row))));
    if (row.id && table === "quizzes") {
      const asked = await must(db.from("questions").select("id,prompt").eq("quiz_id", row.id).order("position"));
      out.push(el("h2", T("الأسئلة (للتعديل: احذف وأضف)", "Questions (to edit: delete and add again)")), ...asked.map(q =>
        btn(`✕ ${q.prompt}`, async () => {
          if (!confirm(T("حذف السؤال؟", "Delete this question?"))) return;
          const { error } = await db.from("questions").delete().eq("id", q.id);
          error ? fail(error) : show(() => edit(table, row, parent));
        }, "row-link btn")));
    }
    if (row.id && (table === "courses" || table === "quizzes")) {
      const report = await must(db.rpc("report", { p_kind: table, p_id: row.id }));
      out.push(el("h2", table === "courses" ? T("الطلاب (دروس مكتملة)", "Students (lessons done)") : T("النتائج", "Results")), ...report.map(r => el("p", `${r.student || "—"}: ${r.result}`)));
    }
    view.replaceChildren(...out);
  }

  async function question(quiz) {
    const back = () => show(() => edit("quizzes", quiz));
    view.replaceChildren(btn(T("رجوع", "Back"), back),
      el("p", T("اكتب كل خيار في سطر. الإجابة: رقم الخيار الصحيح، أو للترتيب مثل 2,3,1، أو للأسئلة الكتابية كل إجابة مقبولة في سطر.", "One option per line. Answer: the correct option number; for order e.g. 2,3,1; for written questions one accepted answer per line.")),
      form({ type: ["mcq","tf","bug","short","output","complete","order"], prompt: "text", code: "area", options: "area", answer: "area", explanation: "text" }, {}, async v => {
        const lines = s => s.split("\n").map(x => x.trim()).filter(Boolean);
        const written = ["short","output","complete"].includes(v.type), options = written ? [] : lines(v.options);
        const picks = v.answer.split(",").map(n => Number(n) - 1);
        const answer = written ? lines(v.answer).map(x => x.toLowerCase()) : v.type === "order" ? picks : String(picks[0]);
        const valid = v.prompt && lines(v.answer).length && (written || (options.length > 1 && picks.every(i => Number.isInteger(i) && options[i] !== undefined) && (v.type !== "order" || new Set(picks).size === options.length)));
        if (!valid) throw new Error(T("راجع السؤال والإجابة", "Check the question and answer"));
        await must(db.rpc("add_question", { p_quiz: quiz.id, p_type: v.type, p_prompt: v.prompt, p_code: v.code, p_options: options, p_answer: answer, p_explanation: v.explanation }));
        back();
      }));
  }

  async function users(search) {
    const rows = await must(db.rpc("admin_users", { p_search: search }));
    const s = await window.CALegacy.session(db); if (!s) throw new Error("NOT_AUTHENTICATED"); const me = s.user.id;
    const find = el("input", "", { value: search, placeholder: T("بحث بالاسم أو البريد ثم Enter", "Search name or email, then Enter") });
    find.onchange = () => show(() => users(find.value.trim()));
    view.replaceChildren(btn(T("رجوع", "Back"), () => show(home)), find, ...rows.map(u => {
      const line = el("div", "", { className: "play-bar row-link" });
      const pick = el("select", "", { disabled: u.id === me });
      pick.append(...["student","teacher","admin"].map(r => new Option(r, r, false, r === u.role)));
      const set = async (p_role, p_disabled) => {
        if (confirm(T("تأكيد التغيير؟", "Confirm change?"))) { const { error } = await db.rpc("admin_set_user", { p_user: u.id, p_role, p_disabled }); if (error) fail(error); }
        show(() => users(search));
      };
      pick.onchange = () => set(pick.value, u.disabled);
      const toggle = btn(u.disabled ? T("تفعيل", "Enable") : T("تعطيل", "Disable"), () => set(u.role, !u.disabled));
      toggle.disabled = u.id === me;
      line.append(el("span", `${u.name || "—"} · ${u.email}`), pick, toggle);
      return line;
    }));
  }

  async function stats() {
    const data = await must(db.rpc("admin_stats"));
    const logs = await must(db.from("audit_logs").select("*").order("id", { ascending: false }).limit(30));
    view.replaceChildren(btn(T("رجوع", "Back"), () => show(home)), ...Object.entries(data).map(([k, v]) => el("p", `${k}: ${v ?? "—"}`)),
      el("h2", "Audit Log"), ...logs.map(l => el("p", `${new Date(l.created_at).toLocaleString()} · ${l.action} · ${l.target}`, { dir: "ltr" })));
  }

  document.querySelector("#lang").onclick = () => { lang = T("en", "ar"); localStorage.setItem("ca-language", lang); show(screen); };
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  if (!db) {
    location.replace("auth.html");
    return;
  } else {
    window.CALegacy.loading(view);
    window.CALegacy.session(db).then(async (session) => {
      if (!session) { location.replace("auth.html"); return; }
      try {
        role = await must(db.rpc("my_role"));
        if (role === "teacher" || role === "admin") show(home);
        else location.replace("index.html");
      } catch (error) {
        window.CALegacy.error(view, error, () => location.reload());
      }
    }).catch((error) => window.CALegacy.error(view, error, () => location.reload()));
  }
})();
