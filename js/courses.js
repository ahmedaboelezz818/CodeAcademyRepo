(() => {
  const db = window.CodeAcademyService.getClient();
  const view = document.querySelector("#view");
  let lang = localStorage.getItem("ca-language") || "ar";
  const T = (ar, en) => lang === "ar" ? ar : en;
  // textContent only: course content is never parsed as HTML
  const el = (tag, text = "", props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
  const must = async (query, label = "query") => {
    const request = Promise.resolve(query);
    const result = window.CAAsync?.timeout ? await window.CAAsync.timeout(request, 15000, label) : await request;
    if (result && result.error) throw result.error;
    return result ? result.data : null;
  };
  let run = 0;

  async function render() {
    const ticket = ++run;
    document.documentElement.lang = lang;
    document.documentElement.dir = T("rtl", "ltr");
    document.querySelector("#lang").textContent = T("EN", "AR");
    document.querySelector("#home").textContent = T("لوحة التحكم", "Dashboard");
    window.CALegacy.loading(view);
    const q = new URLSearchParams(location.search);
    const course = Number(q.get("course")), lesson = Number(q.get("lesson"));
    const out = [];
    try {
      if (!course) {
        const list = await must(db.from("courses").select("id,title,description,language,level").eq("published", true).order("id"));
        out.push(el("h1", T("الكورسات", "Courses")));
        const levels = { beginner: T("المستوى المبتدئ", "Beginner"), intermediate: T("المستوى المتوسط", "Intermediate"), advanced: T("المستوى المتقدم", "Advanced") };
        const order = Object.keys(levels);
        list.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
        for (const c of list) {
          if (c.level !== list[list.indexOf(c) - 1]?.level) out.push(el("h2", levels[c.level]));
          const rows = await must(db.rpc("course_outline", { p_course: c.id }));
          const pct = rows.length ? Math.round(100 * rows.filter(r => r.done).length / rows.length) : 0;
          out.push(el("a", `${c.title} (${c.language}) ${pct}%`, { href: `?course=${c.id}`, className: "row-link" }), el("p", c.description));
        }
        if (!list.length) out.push(el("p", T("لا توجد كورسات منشورة بعد", "No published courses yet")));
      } else {
        const rows = await must(db.rpc("course_outline", { p_course: course }));
        const index = rows.findIndex(r => r.id === lesson);
        if (index < 0) {
          out.push(el("a", T("كل الكورسات", "All courses"), { href: "courses.html" }));
          const joined = await must(db.from("enrollments").select("course_id").eq("course_id", course));
          const join = el("button", joined.length ? T("أنت مسجّل ✓", "Enrolled ✓") : T("سجّل في الكورس", "Enroll"), { className: "btn btn-outline btn-sm", disabled: !!joined.length });
          join.onclick = async () => {
            join.disabled = true;
            const { error } = await db.from("enrollments").insert({ course_id: course });
            if (error) { join.disabled = false; join.textContent = T("تعذر التسجيل، أعد المحاولة", "Could not enroll, try again"); }
            else render();
          };
          out.push(join);
          const info = await must(db.from("courses").select("price").eq("id", course).maybeSingle());
          if (info?.price > 0) {
            const paid = await must(db.from("payments").select("status").eq("course_id", course).order("id", { ascending: false }).limit(1))[0];
            if (paid?.status === "pending") out.push(el("p", T("طلب الدفع قيد المراجعة", "Your payment is under review")));
            else if (paid?.status !== "approved") {
              const setting = await must(db.from("settings").select("payment_instructions").eq("id", 1).single());
              const ref = el("input", "", { placeholder: T("رقم عملية التحويل", "Transfer reference"), maxLength: 60 });
              const send = el("button", T("إرسال طلب الاشتراك", "Request subscription"), { className: "btn btn-primary btn-sm" });
              send.onclick = async () => {
                send.disabled = true;
                const { error } = await db.from("payments").insert({ course_id: course, reference: ref.value.trim() });
                if (error) { send.disabled = false; send.textContent = T("تعذر الإرسال، راجع الرقم", "Could not send, check the reference"); }
                else render();
              };
              out.push(el("p", `${T("سعر الكورس", "Price")}: ${info.price}`), el("p", setting.payment_instructions), ref, send);
            }
          }
          const next = rows.find(r => !r.done && r.unlocked);
          if (next) out.push(el("a", T("استكمل التعلّم: ", "Continue: ") + next.title, { href: `?course=${course}&lesson=${next.id}`, className: "btn btn-primary" }));
          rows.forEach((r, i) => {
            if (r.module_title !== rows[i - 1]?.module_title) out.push(el("h2", r.module_title));
            const mark = r.done ? "✓ " : r.unlocked ? "" : "🔒 ";
            out.push(el(r.unlocked ? "a" : "span", mark + r.title, { className: "row-link", ...(r.unlocked && { href: `?course=${course}&lesson=${r.id}` }) }));
          });
          if (!rows.length) out.push(el("p", T("لا توجد دروس", "No lessons")));
        } else {
          out.push(el("a", T("محتويات الكورس", "Course contents"), { href: `?course=${course}` }));
          const data = await must(db.from("lessons").select("title,body,code,video_url").eq("id", lesson).maybeSingle());
          if (!data) out.push(el("p", T("أكمل الدروس السابقة أولاً", "Finish the earlier lessons first")));
          else {
            const pre = el("pre", data.code, { dir: "ltr" });
            const done = el("button", rows[index].done ? T("مكتمل ✓", "Completed ✓") : T("تحديد كمكتمل", "Mark as complete"), { className: "btn btn-primary", disabled: rows[index].done });
            done.onclick = async () => {
              done.disabled = true;
              const { error } = await db.rpc("complete_lesson", { p_lesson: lesson });
              if (error) { done.disabled = false; done.textContent = T("تعذر الحفظ، أعد المحاولة", "Could not save, try again"); }
              else render();
            };
            const practice = el("button", T("طبّق في المحرر", "Practice in the editor"), { className: "btn btn-outline", onclick: () => {
              sessionStorage.setItem("ca-practice", data.code);
              location.href = "playground.html";
            } });
            // The shared player understands YouTube, Vimeo, Dailymotion, Drive, direct media
            // files and official embed URLs. It is loaded on this page in courses.html.
            let media = el("span");
            if (data.video_url) {
              if (window.CA?.video?.createPlayer) {
                media = CA.video.createPlayer(data.video_url, "auto", { title: data.title });
              } else {
                const youtube = data.video_url.match(/^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/);
                media = youtube
                  ? el("iframe", "", { src: `https://www.youtube-nocookie.com/embed/${youtube[1]}`, title: data.title, allowFullscreen: true, style: "width:100%;aspect-ratio:16/9;border:0" })
                  : data.video_url.startsWith("https://") ? el("a", T("فتح الفيديو", "Open video"), { href: data.video_url, target: "_blank", rel: "noopener" }) : el("span");
              }
            }
            out.push(el("h1", data.title), media, el("p", data.body), pre, practice, done);
            const linked = await must(db.from("quizzes").select("title").eq("lesson_id", lesson).eq("published", true));
            linked.forEach(z => out.push(el("a", T("أسئلة الدرس: ", "Lesson questions: ") + z.title, { href: "assess.html", className: "row-link" })));
            const nav = el("nav");
            [[rows[index - 1], T("السابق", "Previous")], [rows[index + 1], T("التالي", "Next")]].forEach(([r, label]) =>
              nav.append(r?.unlocked ? el("a", label, { href: `?course=${course}&lesson=${r.id}` }) : el("span")));
            out.push(nav);
          }
        }
      }
      if (ticket === run) view.replaceChildren(...out);
    } catch (error) {
      console.error(error);
      const retry = el("button", T("إعادة المحاولة", "Retry"), { className: "btn btn-outline", onclick: render });
      if (ticket === run) view.replaceChildren(el("p", T("تعذر تحميل البيانات", "Could not load data")), retry);
    }
  }

  document.querySelector("#lang").onclick = () => { lang = T("en", "ar"); localStorage.setItem("ca-language", lang); render(); };
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  if (!db) {
    location.replace("auth.html");
    return;
  } else {
    window.CALegacy.loading(view, T("جارٍ التحقق من الجلسة…", "Checking your session…"));
    window.CALegacy.session(db)
      .then((session) => {
        if (!session) { location.replace("auth.html"); return; }
        render();
      })
      .catch((error) => window.CALegacy.error(view, error, () => location.reload(), T("تعذر التحقق من الجلسة", "Could not verify your session")));
  }
})();
