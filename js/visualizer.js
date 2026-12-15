(() => {
  const $ = s => document.querySelector(s);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  let lang = localStorage.getItem("ca-language") || "ar";
  const T = (ar, en) => lang === "ar" ? ar : en;
  let result = null, at = 0, timer = null, source = [];
  const examples = [
    ["المتغيرات وأنواع البيانات", "Variables and types", 'let age = 17;\nconst name = "Ali";\nlet passed = true;\nage = age + 1;\nconsole.log(name, age);'],
    ["الشروط", "Conditions", 'let score = 72;\nif (score >= 50) {\n  console.log("passed");\n} else {\n  console.log("failed");\n}'],
    ["الحلقات", "Loops", 'let sum = 0;\nfor (let i = 1; i <= 3; i++) {\n  sum += i;\n}\nconsole.log(sum);'],
    ["الدوال", "Functions", 'function square(n) {\n  return n * n;\n}\nlet x = square(4);\nconsole.log(x);'],
    ["المصفوفات", "Arrays", 'let marks = [5, 8];\nmarks.push(10);\nfor (const m of marks) {\n  console.log(m);\n}']
  ];

  function describe(n) {
    if (n.condition) return `${n.turn ? T(`اللفة ${n.turn}: `, `Iteration ${n.turn}: `) : ""}${T("الشرط", "Condition")} ${n.condition} → ${n.result ? T("صحيح", "true") : T("خطأ", "false")}`;
    if (n.set) return `${n.set}${n.type ? ` (${n.type})` : ""}`;
    if (n.call) return T("استدعاء ", "Call ") + n.call;
    if ("returns" in n) return T("إرجاع ", "Return ") + n.returns;
    if (n.end) return T("انتهى البرنامج", "Program finished");
    return T("تنفيذ ", "Run ") + n.run;
  }
  function draw() {
    const step = result?.steps[at], last = result && at === result.steps.length - 1;
    $("#prev").disabled = !step || at === 0;
    $("#next").disabled = $("#play").disabled = !step || last;
    $("#reset").disabled = !step;
    if (last || !step) stop();
    $("#play").textContent = timer ? T("إيقاف مؤقت", "Pause") : T("تشغيل", "Play");
    const error = result?.error && (!step || last) ? `${T("سطر", "Line")} ${result.error.line}: ${result.error.message}` : "";
    $("#note").textContent = error || (step ? `${at + 1}/${result.steps.length} · ${describe(step.note)}` : "");
    $("#lines").replaceChildren(...source.map((text, i) => {
      const row = el("div", `${i + 1}  ${text}`);
      if (step?.line === i + 1) row.className = "current";
      return row;
    }));
    $("#stack").replaceChildren(...(step?.frames ?? []).slice().reverse().map(f => {
      const box = el("section", "");
      box.append(el("strong", f.name), ...Object.entries(f.vars).map(([k, v]) => el("code", `${k}: ${v}`)));
      return box;
    }));
    $("#output").textContent = step?.output.join("\n") ?? "";
  }
  function stop() { clearInterval(timer); timer = null; }
  function start() {
    stop(); at = 0;
    const code = $("#code").value.slice(0, 5000);
    source = code.split("\n");
    if (!window.acorn) return void ($("#note").textContent = T("تعذر تحميل المحلل، تحقق من الإنترنت", "Parser did not load, check your internet"));
    result = trace(code, window.acorn);
    draw();
  }
  function play() {
    if (timer) { stop(); return draw(); }
    timer = setInterval(() => { at++; draw(); }, Number($("#speed").value));
    draw();
  }
  function translate() {
    document.documentElement.lang = lang;
    document.documentElement.dir = T("rtl", "ltr");
    document.querySelectorAll("[data-ar]").forEach(e => e.textContent = e.dataset[lang]);
    $("#lang").textContent = T("EN", "AR");
    const picked = Math.max($("#example").selectedIndex, 0);
    $("#example").replaceChildren(...examples.map((x, i) => new Option(T(x[0], x[1]), i)));
    $("#example").selectedIndex = picked;
    draw();
  }
  const reset = () => { stop(); at = 0; draw(); };
  $("#start").onclick = start;
  $("#prev").onclick = () => { stop(); at--; draw(); };
  $("#next").onclick = () => { stop(); at++; draw(); };
  $("#play").onclick = play;
  $("#reset").onclick = reset;
  $("#speed").onchange = () => { if (timer) { stop(); play(); } };
  $("#code").oninput = () => { stop(); result = null; source = []; draw(); };
  $("#example").onchange = () => { $("#code").value = examples[$("#example").value][2]; start(); };
  $("#lang").onclick = () => { lang = T("en", "ar"); localStorage.setItem("ca-language", lang); translate(); };
  if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");
  $("#code").value = examples[0][2];
  translate();
})();
