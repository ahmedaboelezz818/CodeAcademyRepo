/* Shared utilities. No framework, no build step. */
window.CA = window.CA || {};

CA.util = (() => {
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

  /** Create an element. props: class, text, html (static only), dataset, on*, aria-*, everything else as attribute. */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class" || key === "className") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "html") node.innerHTML = value;
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (key === "style" && typeof value === "object") Object.assign(node.style, value);
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value === true) node.setAttribute(key, "");
      else node.setAttribute(key, value);
    }
    append(node, children);
    return node;
  }

  function append(node, children) {
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === "") continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function frag(...children) {
    const f = document.createDocumentFragment();
    append(f, children);
    return f;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  const num = (n, lang) => {
    const value = Number(n);
    if (!Number.isFinite(value)) return "0";
    return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 1 }).format(value);
  };

  const dateFmt = (value, lang, options = {}) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-US", {
      year: options.year ?? "numeric", month: options.month ?? "short", day: options.day ?? "numeric",
      ...(options.time ? { hour: "2-digit", minute: "2-digit" } : {})
    }).format(date);
  };

  const relTime = (value, lang) => {
    const ms = new Date(value).getTime() - Date.now();
    if (Number.isNaN(ms)) return "—";
    const abs = Math.abs(ms);
    const units = [["year", 31536e6], ["month", 2592e6], ["week", 6048e5], ["day", 864e5], ["hour", 36e5], ["minute", 6e4]];
    const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar-EG" : "en-US", { numeric: "auto" });
    for (const [unit, size] of units) {
      if (abs >= size) return rtf.format(Math.round(ms / size), unit);
    }
    return rtf.format(Math.round(ms / 1000), "second");
  };

  const pick = (value, lang) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string" || typeof value === "number") return String(value);
    return String(value[lang] ?? value.en ?? value.ar ?? "");
  };

  /** Pick a localized value (object of { ar, en } or plain array) without stringifying arrays. */
  const pickLang = (value, lang) => {
    if (value === null || value === undefined) return null;
    if (Array.isArray(value)) return value;
    if (typeof value === "object") return value[lang] ?? value.en ?? value.ar ?? null;
    return value;
  };

  const debounce = (fn, wait = 250) => {
    let id;
    const wrapped = (...args) => {
      clearTimeout(id);
      id = setTimeout(() => fn(...args), wait);
    };
    wrapped.cancel = () => clearTimeout(id);
    return wrapped;
  };

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const pct = (value, total) => (total ? clamp(Math.round((value / total) * 100), 0, 100) : 0);
  const sum = (rows, key = (r) => r) => rows.reduce((acc, row) => acc + Number(key(row) || 0), 0);

  let seq = 0;
  const uid = (prefix = "id") => {
    seq += 1;
    return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  };

  const initials = (name = "") => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
  };

  const COLORS = ["#06D6A0", "#00E5FF", "#F4C15D", "#B89BFF", "#FF8C73", "#5BA8FF", "#20C997", "#F17D7D"];
  const colorFor = (seed = "") => {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    return COLORS[hash % COLORS.length];
  };

  function download(filename, content, type = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = el("a", { href: url, download: filename, hidden: true });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function copy(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    const area = el("textarea", { value: text, style: { position: "fixed", opacity: "0" } });
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) throw new Error("copy failed");
  }

  function csv(rows) {
    return rows.map((row) => row.map((cell) => {
      const text = String(cell ?? "");
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }).join(",")).join("\r\n");
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const T = (ar, en) => {
    try {
      if (window.CA && typeof window.CA.t === "function") return window.CA.t(ar, en);
    } catch { /* noop */ }
    return document.documentElement.lang === "en" ? en : ar;
  };

  /** Safe inline markdown: **bold**, ==mark==, `code`, [label](url).
      Built with DOM APIs only (never innerHTML). */
  function appendInline(parent, text) {
    const src = String(text ?? "");
    const pattern = /(\*\*[^*\n]+\*\*|==[^=\n]+==|`[^`\n]+`|\[[^\]\n]+\]\([^)\n]+\))/g;
    let last = 0;
    let match;
    while ((match = pattern.exec(src))) {
      if (match.index > last) parent.append(document.createTextNode(src.slice(last, match.index)));
      const token = match[0];
      if (token.startsWith("**")) {
        const strong = el("strong", { class: "rt-strong" });
        appendInline(strong, token.slice(2, -2));
        parent.append(strong);
      } else if (token.startsWith("==")) {
        parent.append(el("mark", { class: "rt-mark", text: token.slice(2, -2) }));
      } else if (token.startsWith("`")) {
        parent.append(el("code", { class: "rt-inline-code", dir: "ltr", text: token.slice(1, -1) }));
      } else {
        const parts = token.match(/^\[([^\]]+)\]\(([^)\n]+)\)$/);
        const label = parts ? parts[1] : token;
        const rawHref = parts ? parts[2].trim() : "";
        const href = rawHref.startsWith("#") ? rawHref : safeUrl(rawHref);
        if (href) {
          const link = el("a", { class: "rt-link", href });
          if (!href.startsWith("#")) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
          appendInline(link, label);
          parent.append(link);
        } else {
          parent.append(document.createTextNode(label));
        }
      }
      last = match.index + token.length;
    }
    if (last < src.length) parent.append(document.createTextNode(src.slice(last)));
  }

  function inlineEl(tag, props, text) {
    const node = el(tag, { dir: "auto", ...props });
    appendInline(node, text);
    return node;
  }

  /** Parse a deliberately small, safe subset of markdown into DOM. Never uses innerHTML. */
  function richText(source, options = {}) {
    const wrap = el("div", { class: "rich" });
    const lines = String(source || "").replace(/\r/g, "").split("\n");
    const lessonKey = options.lessonId || options.key || "";
    let i = 0;
    let list = null;

    function readRawBlock() {
      const body = [];
      while (i < lines.length && !lines[i].startsWith(":::end")) { body.push(lines[i]); i += 1; }
      if (lines[i]?.startsWith(":::end")) i += 1;
      return body;
    }

    while (i < lines.length) {
      const line = lines[i];
      if (line.startsWith(":::code")) {
        const lang = line.slice(7).trim();
        const code = [];
        i += 1;
        while (i < lines.length && !lines[i].startsWith(":::lines") && !lines[i].startsWith(":::output") && !lines[i].startsWith(":::end")) {
          code.push(lines[i]);
          i += 1;
        }
        const explanations = [];
        if (lines[i]?.startsWith(":::lines")) {
          i += 1;
          while (i < lines.length && !lines[i].startsWith(":::output") && !lines[i].startsWith(":::end")) {
            const match = lines[i].match(/^\s*\d+\|(.*)$/);
            explanations.push(match ? match[1] : lines[i]);
            i += 1;
          }
        }
        const output = [];
        if (lines[i]?.startsWith(":::output")) {
          i += 1;
          while (i < lines.length && !lines[i].startsWith(":::end")) {
            output.push(lines[i]);
            i += 1;
          }
        }
        if (lines[i]?.startsWith(":::end")) i += 1;
        const codeText = code.join("\n");
        if (window.CA?.code?.createBlock) {
          wrap.append(CA.code.createBlock({
            code: codeText,
            lang: lang || "javascript",
            lines: explanations,
            output: output.join("\n"),
            runnable: true,
            animate: true,
            autoStart: true
          }));
        } else {
          wrap.append(el("pre", { class: "code-block", dir: "ltr" }, el("code", { text: codeText })));
        }
        list = null;
        continue;
      }
      if (line.startsWith(":::")) {
        const header = line.slice(3).trim();
        const kind = (header.split(/\s+/)[0] || "").toLowerCase();
        const title = header.slice(kind.length).trim();
        i += 1;
        const body = readRawBlock();
        list = null;
        if (kind === "quiz") {
          // Inline "quick check" quizzes are intentionally not rendered on
          // lesson pages (removed per product decision). The block is still
          // consumed so parsing continues correctly.
        } else if (kind === "activity") {
          if (window.CA?.learn?.activity) wrap.append(CA.learn.activity(body.join("\n"), { lessonId: lessonKey }));
          else wrap.append(el("p", { class: "callout", text: body.join(" ") }));
        } else if (["note", "info", "tip", "warn", "warning", "example"].includes(kind)) {
          const tone = kind === "warning" ? "warn" : kind;
          const labels = {
            note: T("ملاحظة", "Note"),
            info: T("معلومة", "Info"),
            tip: T("نصيحة", "Tip"),
            warn: T("تحذير", "Warning"),
            example: T("مثال", "Example")
          };
          const box = el("aside", { class: `rt-callout rt-${tone}`, role: "note" });
          box.append(el("div", { class: "rt-callout-head" }, el("span", { class: "rt-callout-title", text: title || labels[tone] })));
          box.append(richText(body.join("\n"), options));
          wrap.append(box);
        } else if (kind === "details" || kind === "hint" || kind === "solution") {
          const details = el("details", { class: `rt-details rt-${kind}` });
          const defaultTitle = kind === "hint"
            ? T("إظهار التلميح", "Show hint")
            : kind === "solution"
              ? T("إظهار الحل", "Show solution")
              : T("شرح إضافي", "More explanation");
          const summary = el("summary", { class: "rt-details-summary" });
          appendInline(summary, title || defaultTitle);
          details.append(summary, richText(body.join("\n"), options));
          wrap.append(details);
        } else if (kind === "steps") {
          const steps = body.map((row) => row.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").trim()).filter(Boolean);
          if (steps.length) {
            const box = el("div", { class: "rt-steps", "data-rt-steps": "1" });
            const countEl = el("span", { class: "rt-steps-count", text: `0/${steps.length}` });
            box.append(el("div", { class: "rt-steps-head" },
              el("span", { class: "rt-steps-title", text: title || T("خطوات الحل", "Solution steps") }),
              countEl));
            const listEl = el("ol", { class: "rt-steps-list" });
            const nodes = steps.map((step) => {
              const li = inlineEl("li", { class: "rt-step", hidden: true }, step);
              listEl.append(li);
              return li;
            });
            let shown = 0;
            const nextBtn = el("button", { class: "btn btn-ghost btn-sm rt-steps-next", type: "button", text: T("إظهار الخطوة التالية", "Show next step") });
            const allBtn = el("button", { class: "btn btn-ghost btn-sm rt-steps-all", type: "button", text: T("إظهار الكل", "Show all") });
            function reveal(next) {
              shown = Math.max(0, Math.min(steps.length, next));
              nodes.forEach((li, idx) => { li.hidden = idx >= shown; });
              countEl.textContent = `${shown}/${steps.length}`;
              nextBtn.disabled = shown >= steps.length;
              allBtn.disabled = shown >= steps.length;
              if (shown >= steps.length) nextBtn.textContent = T("اكتملت الخطوات", "All steps shown");
            }
            nextBtn.addEventListener("click", () => reveal(shown + 1));
            allBtn.addEventListener("click", () => reveal(steps.length));
            box.append(listEl, el("div", { class: "rt-steps-actions" }, nextBtn, allBtn));
            reveal(0);
            wrap.append(box);
          }
        }
        continue;
      }
      if (line.startsWith("```")) {
        const lang = line.slice(3).trim();
        const code = [];
        i += 1;
        while (i < lines.length && !lines[i].startsWith("```")) { code.push(lines[i]); i += 1; }
        i += 1;
        const codeText = code.join("\n");
        if (window.CA?.code?.createBlock) {
          // Live typed example with highlighting, line numbers, speed and copy controls.
          wrap.append(CA.code.createBlock({ code: codeText, lang: lang || "javascript", runnable: true, animate: true, autoStart: true }));
        } else {
          wrap.append(el("div", { class: "code-block" },
            el("div", { class: "code-head" }, el("span", { text: lang || "code" }), el("button", {
              class: "btn btn-ghost btn-sm", type: "button",
              onclick: async (event) => {
                try { await copy(codeText); CA.ui?.toast(CA.t("تم نسخ الكود", "Code copied")); }
                catch { CA.ui?.toast(CA.t("تعذر النسخ", "Could not copy"), "error"); }
              }
            }, CA.icon?.("copy", 14), CA.t("نسخ", "Copy"))),
            el("pre", { dir: "ltr" }, el("code", { text: codeText }))));
        }
        list = null;
        continue;
      }
      if (/^###\s/.test(line)) { wrap.append(inlineEl("h3", {}, line.slice(4))); list = null; i += 1; continue; }
      if (/^##\s/.test(line)) { wrap.append(inlineEl("h2", {}, line.slice(3))); list = null; i += 1; continue; }
      if (/^#\s/.test(line)) { wrap.append(inlineEl("h2", {}, line.slice(2))); list = null; i += 1; continue; }
      if (/^>\s?/.test(line)) { wrap.append(inlineEl("p", { class: "callout" }, line.replace(/^>\s?/, ""))); list = null; i += 1; continue; }
      if (/^[-*]\s/.test(line)) {
        if (!list || list.tagName !== "UL") { list = el("ul"); wrap.append(list); }
        list.append(inlineEl("li", {}, line.slice(2)));
        i += 1;
        continue;
      }
      if (/^\d+\.\s/.test(line)) {
        if (!list || list.tagName !== "OL") { list = el("ol"); wrap.append(list); }
        list.append(inlineEl("li", {}, line.replace(/^\d+\.\s/, "")));
        i += 1;
        continue;
      }
      if (line.trim() === "") { list = null; i += 1; continue; }
      if (/^---+$/.test(line.trim())) { wrap.append(el("hr", { class: "rt-hr" })); list = null; i += 1; continue; }
      wrap.append(inlineEl("p", {}, line));
      list = null;
      i += 1;
    }
    return wrap;
  }

  function safeUrl(url) {
    try {
      const u = new URL(url, location.href);
      return ["http:", "https:"].includes(u.protocol) ? u.href : "";
    } catch { return ""; }
  }

  function youTubeEmbed(url) {
    const safe = safeUrl(url);
    const m = safe.match(/^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/);
    return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : "";
  }

  return { esc, el, append, frag, clear, num, dateFmt, relTime, pick, pickLang, debounce, clamp, pct, sum, uid, initials, colorFor, download, copy, csv, sleep, richText, safeUrl, youTubeEmbed };
})();
