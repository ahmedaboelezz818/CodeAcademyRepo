(() => {
  const $ = s => document.querySelector(s);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lang = localStorage.getItem("ca-language") || "ar";
  function translate() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-ar]").forEach(e => e.textContent = e.dataset[lang]);
    $("#lang").textContent = lang === "ar" ? "EN" : "AR";
  }
  $("#lang").onclick = () => { lang = lang === "ar" ? "en" : "ar"; localStorage.setItem("ca-language", lang); translate(); };
  $("#theme").onclick = () => localStorage.setItem("ca-theme", document.body.classList.toggle("light-theme") ? "light" : "dark");
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  translate();

  const code = 'const student = "you";\nlet xp = 0;\n\nfunction learn(lesson) {\n  xp += 20;\n  return `${student}: ${xp} XP`;\n}\n\nlearn("JavaScript"); // 🚀';
  let n = still ? code.length : 0;
  let typing = true;
  window.CALegacy.onLeave(() => { typing = false; });
  (function type() {
    if (!typing) return;
    $("#typed").textContent = code.slice(0, n);
    n = n > code.length + 40 ? 0 : n + 1;
    if (!still) setTimeout(type, 55);
  })();

  if (!still) ["{ }", "</>", "=>", "01", "if", "[ ]", "&&", "++", "fn", ";"].forEach((s, i) => {
    const span = Object.assign(document.createElement("span"), { textContent: s });
    Object.assign(span.style, { left: `${i * 10 + 3}%`, animationDuration: `${11 + (i % 5) * 3}s`, animationDelay: `${-i * 2}s` });
    $(".rain").append(span);
  });
  const watch = "IntersectionObserver" in window
    ? new IntersectionObserver(list => list.forEach(x => x.isIntersecting && x.target.classList.add("seen")), { threshold: .15 })
    : null;
  document.querySelectorAll(".reveal").forEach(e => watch ? watch.observe(e) : e.classList.add("seen"));
  window.CALegacy.onLeave(() => watch?.disconnect());

  const db = window.CodeAcademyService?.getClient?.() || null;
  const bound = (builder, label) => {
    const request = Promise.resolve(builder);
    return window.CAAsync?.timeout ? window.CAAsync.timeout(request, 12000, label) : request;
  };
  if (db) {
    bound(db.from("settings").select("platform_name,announcement").eq("id", 1).maybeSingle(), "settings")
      .then(({ data, error }) => {
        if (error || !data) return;
        $("header strong").textContent = "</> " + data.platform_name;
        if (data.announcement) $("header").after(Object.assign(document.createElement("section"), { textContent: "📣 " + data.announcement }));
      })
      .catch((error) => console.warn("Landing settings unavailable:", error));

    bound(db.from("courses").select("title,description").eq("published", true), "courses")
      .then(({ data, error }) => {
        if (error || !data?.length) return;
        $("#courses").hidden = false;
        $("#courseList").replaceChildren(...data.map(c => {
          const card = document.createElement("article");
          card.className = "panel";
          card.append(Object.assign(document.createElement("h3"), { textContent: c.title }), Object.assign(document.createElement("p"), { textContent: c.description }));
          return card;
        }));
        window.CAMotion?.enhance?.(document);
      })
      .catch((error) => console.warn("Landing courses unavailable:", error));
  }
})();
