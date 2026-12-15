(() => {
  const db = window.CodeAcademyService.getClient();
  const view = document.querySelector("#view");
  let lang = localStorage.getItem("ca-language") || "ar", me, admin;
  const T = (ar, en) => lang === "ar" ? ar : en;
  const el = (tag, text = "", props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
  const must = async (query, label = "query") => {
    const request = Promise.resolve(query);
    const result = window.CAAsync?.timeout ? await window.CAAsync.timeout(request, 15000, label) : await request;
    if (result && result.error) throw result.error;
    return result ? result.data : null;
  };

  function composer(parent, label) {
    const box = el("textarea", "", { className: "trace-input", maxLength: 2000, dir: "auto", placeholder: label, style: parent ? "height:60px" : "height:100px" });
    const send = el("button", T("نشر", "Post"), { className: "btn btn-primary btn-sm" });
    send.onclick = async () => {
      if (!box.value.trim()) return;
      send.disabled = true;
      const { error } = await db.from("posts").insert({ body: box.value.trim(), parent_id: parent });
      if (error) { send.disabled = false; alert(T("تعذر النشر", "Could not post")); } else render();
    };
    const wrap = el("div"); wrap.append(box, send); return wrap;
  }
  function card(post) {
    const node = el("article", "", { className: "row-link" });
    node.append(el("strong", post.author_name || T("طالب", "Student")), el("small", " · " + new Date(post.created_at).toLocaleString(T("ar-EG", "en-US"))), el("p", post.body, { dir: "auto" }));
    if (admin || post.author_id === me) node.append(el("button", T("حذف", "Delete"), { className: "btn btn-outline btn-sm", onclick: async () => {
      if (!confirm(T("حذف؟", "Delete?"))) return;
      const { error } = await db.from("posts").delete().eq("id", post.id);
      if (error) alert(T("تعذر الحذف", "Could not delete")); else render();
    } }));
    return node;
  }
  async function render() {
    document.documentElement.lang = lang;
    document.documentElement.dir = T("rtl", "ltr");
    document.querySelector("#lang").textContent = T("EN", "AR");
    document.querySelector("#home").textContent = T("لوحة التحكم", "Dashboard");
    window.CALegacy.loading(view, T("جارٍ تحميل المجتمع…", "Loading the community…"));
    try {
      const posts = await must(db.from("posts").select("*").is("parent_id", null).order("id", { ascending: false }).limit(30));
      const replies = posts.length ? await must(db.from("posts").select("*").in("parent_id", posts.map(p => p.id)).order("id")) : [];
      view.replaceChildren(el("h1", T("مجتمع الطلاب", "Community")), composer(null, T("اسأل أو شارك فكرة…", "Ask or share something…")), ...posts.map(p => {
        const node = card(p), thread = el("details");
        const own = replies.filter(r => r.parent_id === p.id);
        thread.append(el("summary", `${T("الردود", "Replies")} (${own.length})`), ...own.map(card), composer(p.id, T("اكتب رداً", "Write a reply")));
        node.append(thread); return node;
      }));
    } catch (error) {
      console.error(error);
      window.CALegacy.error(view, error, render, T("تعذر تحميل المجتمع", "Could not load the community"));
    }
  }
  document.querySelector("#lang").onclick = () => { lang = T("en", "ar"); localStorage.setItem("ca-language", lang); render(); };
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  if (!db) {
    location.replace("auth.html");
    return;
  } else {
    window.CALegacy.loading(view, T("جارٍ التحقق من الجلسة…", "Checking your session…"));
    window.CALegacy.session(db).then(async (session) => {
      if (!session) { location.replace("auth.html"); return; }
      me = session.user.id;
      try { admin = (await must(db.rpc("my_role"))) === "admin"; }
      catch (error) { console.warn("Role lookup failed, assuming student:", error); admin = false; }
      render();
    }).catch((error) => window.CALegacy.error(view, error, () => location.reload(), T("تعذر التحقق من الجلسة", "Could not verify your session")));
  }
})();
