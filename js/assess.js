(() => {
  const db = window.CodeAcademyService.getClient();
  const view = document.querySelector("#view");
  let lang = localStorage.getItem("ca-language") || "ar", timer, screen = list;
  const T = (ar, en) => lang === "ar" ? ar : en;
  const el = (tag, text = "", props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
  const button = (text, onclick, cls = "btn btn-outline btn-sm") => el("button", text, { onclick, className: cls });
  const must = async (query, label = "query") => {
    const request = Promise.resolve(query);
    const result = window.CAAsync?.timeout ? await window.CAAsync.timeout(request, 15000, label) : await request;
    if (result && result.error) throw result.error;
    return result ? result.data : null;
  };

  async function show(next) {
    screen = next; clearInterval(timer);
    document.documentElement.lang = lang;
    document.documentElement.dir = T("rtl", "ltr");
    document.querySelector("#lang").textContent = T("EN", "AR");
    document.querySelector("#home").textContent = T("لوحة التحكم", "Dashboard");
    window.CALegacy.loading(view);
    try { await next(); }
    catch (error) { console.error(error); window.CALegacy.error(view, error, () => show(next)); }
  }

  async function list() {
    const quizzes = await must(db.from("quizzes").select("id,title,minutes").eq("published", true));
    const attempts = await must(db.from("quiz_attempts").select("*").order("id", { ascending: false }));
    const challenges = await must(db.from("challenges").select("*").eq("published", true).order("id"));
    const out = [el("h1", T("الاختبارات", "Exams"))];
    for (const z of quizzes) {
      out.push(button(`${z.title} · ${z.minutes} ${T("دقائق", "min")}`, () => show(() => take(z)), "row-link btn"));
      attempts.filter(a => a.quiz_id === z.id && a.submitted_at).forEach(a =>
        out.push(button(`${T("مراجعة محاولة", "Review attempt")}: ${a.score}/${a.total}`, () => show(() => review(a)))));
    }
    out.push(el("h1", T("التحديات", "Challenges")));
    for (const level of ["easy", "medium", "hard"])
      for (const c of challenges.filter(c => c.difficulty === level))
        out.push(button(`${c.title} · ${level}`, () => show(() => challenge(c)), "row-link btn"));
    view.replaceChildren(...out);
  }

  async function take(quiz) {
    const attempt = await must(db.rpc("start_quiz", { p_quiz: quiz.id }));
    const questions = await must(db.from("questions").select("*").eq("quiz_id", quiz.id).order("position"));
    const answers = { ...attempt.answers };
    let index = 0, sending = false, queue = Promise.resolve(), failed = false;
    const clock = el("strong"), note = el("p", "", { className: "bad" }), body = el("div");
    const save = () => queue = queue.then(async () => {
      const { error } = await db.rpc("save_answers", { p_attempt: attempt.id, p_answers: answers });
      failed = !!error;
      note.textContent = error ? T("لم تُحفظ آخر إجابة، تحقق من الإنترنت", "Last answer not saved, check your connection") : "";
    });
    const submit = async auto => {
      if (sending || (!auto && !confirm(T("تسليم الاختبار؟", "Submit the exam?")))) return;
      sending = true;
      if (failed) save();
      await queue;
      if (failed && !auto) { sending = false; return; }
      const { data, error } = await db.rpc("submit_quiz", { p_attempt: attempt.id });
      if (error) { sending = false; note.textContent = T("تعذر التسليم، أعد المحاولة", "Could not submit, try again"); return; }
      show(() => review(data));
    };
    function draw() {
      const q = questions[index], key = String(q.id), value = answers[key];
      const set = v => { answers[key] = v; save(); draw(); };
      const nav = el("div", "", { className: "play-bar" });
      questions.forEach((x, i) => nav.append(button(`${i + 1}${answers[x.id] !== undefined ? " ✓" : ""}`, () => { index = i; draw(); }, i === index ? "btn btn-primary btn-sm" : "btn btn-outline btn-sm")));
      const parts = [nav, el("h2", q.prompt)];
      if (q.code) parts.push(el("pre", q.code, { dir: "ltr" }));
      if (q.type === "order") {
        const picked = value || [];
        q.options.forEach((o, i) => parts.push(button(`${picked.includes(i) ? picked.indexOf(i) + 1 + ". " : ""}${o}`,
          () => set(picked.includes(i) ? picked.filter(p => p !== i) : [...picked, i]), "row-link btn")));
      } else if (q.options.length) {
        q.options.forEach((o, i) => parts.push(button(`${value === String(i) ? "● " : "○ "}${o}`, () => set(String(i)), "row-link btn")));
      } else {
        const input = el("input", "", { value: value || "", maxLength: 200, dir: "auto" });
        input.onchange = () => { answers[key] = input.value; save(); };
        parts.push(input);
      }
      body.replaceChildren(...parts);
    }
    view.replaceChildren(el("h1", quiz.title), clock, note, body, button(T("تسليم", "Submit"), () => submit(false), "btn btn-primary"));
    draw();
    const tick = () => {
      const left = Math.max(0, Math.ceil((new Date(attempt.expires_at) - Date.now()) / 1000));
      clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (!left) submit(true);
    };
    timer = setInterval(tick, 1000); tick();
  }

  async function review(a) {
    const rows = await must(db.rpc("quiz_review", { p_attempt: a.id }));
    const questions = await must(db.from("questions").select("*").eq("quiz_id", a.quiz_id));
    const seconds = Math.round((new Date(a.submitted_at) - new Date(a.started_at)) / 1000);
    const out = [button(T("رجوع", "Back"), () => show(list)),
      el("h1", `${a.score}/${a.total} · ${a.total ? Math.round(100 * a.score / a.total) : 0}%`),
      el("p", `${T("صحيحة", "Correct")}: ${a.score} · ${T("خاطئة أو متروكة", "Wrong or blank")}: ${a.total - a.score} · ${T("الوقت", "Time")}: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`)];
    for (const r of rows) {
      const q = questions.find(x => x.id === r.question_id);
      const right = q.type === "order" ? r.answer.map(i => q.options[i]).join(" ← ") : q.options.length ? q.options[r.answer] : r.answer.join(" / ");
      out.push(el("h2", `${r.correct ? "✓" : "✗"} ${q.prompt}`), el("p", `${T("الإجابة الصحيحة", "Correct answer")}: ${right}`), el("p", r.explanation));
    }
    view.replaceChildren(...out);
  }

  async function challenge(c) {
    const past = await must(db.from("challenge_submissions").select("id,status,created_at").eq("challenge_id", c.id).order("id", { ascending: false }).limit(5));
    const code = el("textarea", "", { className: "trace-input", dir: "ltr", maxLength: 20000 });
    const note = el("p");
    const send = button(T("إرسال الحل", "Submit"), async () => {
      if (!code.value.trim()) return void (note.textContent = T("اكتب الحل أولاً", "Write your solution first"));
      send.disabled = true;
      const { error } = await db.from("challenge_submissions").insert({ challenge_id: c.id, code: code.value });
      if (error) { send.disabled = false; note.textContent = T("تعذر الإرسال", "Could not send"); }
      else show(() => challenge(c));
    }, "btn btn-primary");
    const status = { pending: T("بانتظار التقييم", "Awaiting grading"), passed: T("ناجح", "Passed"), failed: T("لم ينجح", "Failed") };
    view.replaceChildren(button(T("رجوع", "Back"), () => show(list)), el("h1", c.title), el("p", c.description), el("pre", c.examples, { dir: "ltr" }), el("p", c.limits),
      el("p", `${c.language} · ${T("التقييم الآلي غير مفعّل بعد؛ حلك يُحفظ فقط", "Automatic grading is not connected yet; your solution is only saved")}`),
      code, send, note, ...past.map(s => el("p", `${new Date(s.created_at).toLocaleString(T("ar-EG", "en-US"))}: ${status[s.status]}`)));
  }

  document.querySelector("#lang").onclick = () => {
    lang = T("en", "ar"); localStorage.setItem("ca-language", lang);
    show(screen);
  };
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  window.CALegacy.onLeave(() => clearInterval(timer));
  if (!db) { location.replace("auth.html"); return; }
  window.CALegacy.loading(view, T("جارٍ التحقق من الجلسة…", "Checking your session…"));
  window.CALegacy.session(db).then((session) => {
    if (!session) { location.replace("auth.html"); return; }
    show(list);
  }).catch((error) => window.CALegacy.error(view, error, () => location.reload(), T("تعذر التحقق من الجلسة", "Could not verify your session")));
})();
