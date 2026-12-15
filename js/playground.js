/* Code Playground — enhanced editor, local drafts, sandboxed runner and preview.
 *
 * Security model:
 *  - Student JavaScript NEVER runs in this page. It runs inside a Worker that lives in
 *    a hidden iframe with sandbox="allow-scripts" (opaque origin: no DOM, no cookies,
 *    no localStorage, no Supabase client/keys) and is terminated after a timeout.
 *  - HTML/CSS previews render inside a sandboxed iframe with NO allow-scripts.
 *  - Python/C++/SQL clearly report that execution is unavailable.
 *  - This script text is self-contained (no dependency on CA.util/CA.icon/CA.api).
 */
(() => {
  "use strict";

  const LANGS = ["javascript", "html", "css", "python", "cpp", "sql"];
  const LANG_LABEL = { javascript: "JavaScript", html: "HTML", css: "CSS", python: "Python", cpp: "C++", sql: "SQL" };
  const MONACO_LANG = { javascript: "javascript", html: "html", css: "css", python: "python", cpp: "cpp", sql: "sql" };
  const SAMPLES = {
    javascript: 'console.log("Hello, Code Academy");',
    html: "<h1>Hello</h1>",
    css: "h1 { color: teal; }",
    python: 'for i in range(3):\n    print("Hello, Code Academy")',
    cpp: '#include <iostream>\n\nint main() {\n  std::cout << "Hello, Code Academy";\n  return 0;\n}',
    sql: "SELECT name, xp\nFROM profiles\nORDER BY xp DESC\nLIMIT 10;"
  };
  const LS = {
    draft: "ca-pg-draft:",
    lastLang: "ca-pg-last-lang",
    font: "ca-pg-fontsize",
    height: "ca-pg-height",
    localProjects: "ca-pg-local-projects",
    theme: "ca-theme"
  };
  const LIMITS = {
    fontSize: 14, minFont: 11, maxFont: 24,
    height: 340, minHeight: 160, maxHeightRatio: 0.78,
    execTimeout: 3000, initTimeout: 6000,
    maxOutputLines: 500, maxOutputChars: 4000
  };

  const $ = (selector, root = document) => root.querySelector(selector);

  /* --------------------------------------------------------------- storage */
  function lsGet(key) { try { return window.localStorage.getItem(key); } catch { return null; } }
  function lsSet(key, value) { try { window.localStorage.setItem(key, value); return true; } catch { return false; } }
  function lsRemove(key) { try { window.localStorage.removeItem(key); } catch { /* ignore */ } }
  function ssGet(key) { try { return window.sessionStorage.getItem(key); } catch { return null; } }
  function ssRemove(key) { try { window.sessionStorage.removeItem(key); } catch { /* ignore */ } }

  /* ----------------------------------------------------------------- state */
  let adapter = null;
  let currentLang = "javascript";
  let current = null;
  let projects = [];

  const WEB_TABS = ["html", "css", "javascript"];
  const WEB_DEFAULTS = {
    html: SAMPLES.html,
    css: SAMPLES.css,
    javascript: 'const btn = document.getElementById("btn");\nconst out = document.getElementById("out");\nif (btn && out) {\n  btn.addEventListener("click", () => {\n    out.textContent = "Hello from JavaScript! " + new Date().toLocaleTimeString();\n  });\n}\nconsole.log("Web preview ready");'
  };
  let web = { html: WEB_DEFAULTS.html, css: WEB_DEFAULTS.css, javascript: WEB_DEFAULTS.javascript, active: "html" };
  let previewConsoleVisible = false;
  let lastWebSrcdoc = "";

  function isWebMode(lang = currentLang) { return lang === "html" || lang === "css"; }
  function webDraftKey(tab) { return LS.draft + "web:" + tab; }
  function loadWebDrafts() {
    WEB_TABS.forEach((tab) => {
      const raw = lsGet(webDraftKey(tab));
      web[tab] = raw !== null ? raw : WEB_DEFAULTS[tab];
    });
  }
  function saveWebDraft(tab = web.active) {
    if (!isWebMode()) return false;
    if (!WEB_TABS.includes(tab)) return false;
    if (adapter) web[tab] = adapter.getValue();
    lsSet(webDraftKey(tab), web[tab]);
    return true;
  }
  function setWebTab(tab, options = {}) {
    if (!WEB_TABS.includes(tab)) return false;
    const prev = web.active;
    if (prev && adapter && isWebMode()) web[prev] = adapter.getValue();
    web.active = tab;
    currentLang = tab;
    if (adapter) adapter.language(tab);
    const value = web[tab] != null ? web[tab] : (WEB_DEFAULTS[tab] || "");
    if (adapter) adapter.setValue(value);
    baseCode = WEB_DEFAULTS[tab] || "";
    updateWebTabsUi();
    updateLangUi();
    if (!options.silent) saveWebDraft(tab);
    if (adapter) adapter.layout();
    return true;
  }
  function updateWebTabsUi() {
    const bar = $("#pg-web-tabs");
    const show = isWebMode();
    if (bar) bar.hidden = !show;
    if (!bar) return;
    bar.querySelectorAll("[data-web-tab]").forEach((btn) => {
      const on = btn.dataset.webTab === web.active;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }
  function buildWebSrcdoc() {
    const html = String(web.html || "");
    const css = String(web.css || "");
    const js = String(web.javascript || "");
    const bridge = `<script>(function(){
  function send(type,payload){try{parent.postMessage({__ca_preview:true,type:type,payload:payload},'*');}catch(e){}}
  function fmt(v){try{if(typeof v==='string') return v; if(v instanceof Error) return v.name+': '+v.message; return JSON.stringify(v);}catch(e){try{return String(v)}catch(_){return '[unprintable]'}}}
  ['log','info','warn','error'].forEach(function(k){var orig=console[k]; console[k]=function(){var args=[]; for(var i=0;i<arguments.length;i++) args.push(fmt(arguments[i])); send('console',{level:k,text:args.join(' ')}); try{orig&&orig.apply(console,arguments);}catch(e){} };});
  window.addEventListener('error',function(e){send('console',{level:'error',text:String((e&&e.message)||'Error') + ((e&&e.lineno)?(' (line '+e.lineno+')'):'')});});
  window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason; send('console',{level:'error',text:'Unhandled rejection: '+fmt(r)});});
})();<\/script>`;
    const style = `<style>\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`;
    const script = `<script>\ntry{\n${js.replace(/<\/script/gi, '<\\/script')}\n}catch(e){console.error(e&&e.name?e.name+': '+e.message:e);}\n<\/script>`;
    if (/<html[\s>]/i.test(html)) {
      let out = html;
      if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, style + "\n</head>");
      else out = style + "\n" + out;
      if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, bridge + "\n" + script + "\n</body>");
      else out = out + "\n" + bridge + "\n" + script;
      return out;
    }
    return `<!DOCTYPE html><html lang="ar"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">${style}</head><body>
${html}
${bridge}
${script}
</body></html>`;
  }
  let baseCode = "";
  let store = null;
  let projectMode = "local";
  let uiLang = lsGet("ca-language") === "en" ? "en" : "ar";
  const T = (ar, en) => (uiLang === "ar" ? ar : en);
  let draftTimer = 0;
  let runner = null;
  let initTimer = 0;
  let execTimer = 0;
  let runnerReady = false;
  let runnerDone = true;
  let runSeq = 0;
  let findState = { open: false, query: "", matches: [], index: -1 };
  let started = false;
  let isFullscreen = false;
  let resizeDrag = null;
  let readyResolve;
  let readyPromise = new Promise((resolve) => { readyResolve = resolve; });

  /* ---------------------------------------------------------- small helpers */
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function clampFont(value) {
    const n = parseInt(value, 10);
    return Number.isFinite(n) ? clamp(n, LIMITS.minFont, LIMITS.maxFont) : LIMITS.fontSize;
  }
  function clampHeight(value) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return LIMITS.height;
    const max = Math.max(LIMITS.minHeight, Math.round((window.innerHeight || 800) * LIMITS.maxHeightRatio));
    return clamp(n, LIMITS.minHeight, max);
  }
  function pulse(node, kind) {
    try { window.CAMotion?.feedback?.(node, kind); } catch { /* ignore */ }
  }
  function showRetry() {
    const status = $("#status");
    if (!status) return;
    let btn = document.getElementById("pg-retry-run");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "pg-retry-run";
      btn.type = "button";
      btn.className = "btn btn-outline btn-sm";
      btn.style.marginInlineStart = "8px";
      btn.style.marginTop = "6px";
      btn.addEventListener("click", () => { clearRetry(); runCode(); });
      status.insertAdjacentElement("afterend", btn);
    }
    btn.textContent = T("إعادة محاولة التشغيل", "Retry run");
    btn.hidden = false;
  }
  function clearRetry() {
    const btn = document.getElementById("pg-retry-run");
    if (btn) btn.hidden = true;
  }
  function say(text, kind) {
    const node = $("#status");
    if (!node) return;
    node.textContent = text || "";
    node.dataset.kind = kind || "";
    node.classList.toggle("is-ok", kind === "ok");
    node.classList.toggle("is-error", kind === "error");
    if (kind !== "error") clearRetry();
  }
  function setBusy(btn, busy) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.classList.toggle("is-busy", !!busy);
    btn.setAttribute("aria-busy", busy ? "true" : "false");
  }
  function unavailableMessage(type) {
    const label = LANG_LABEL[type] || String(type || "");
    return {
      ar: `تنفيذ ${label} غير متاح في المتصفح حاليًا. يمكنك كتابة الكود وتنسيقه وحفظه، وسيصبح التشغيل متاحًا عند ربط بيئة تنفيذ آمنة.`,
      en: `Running ${label} is not available in the browser yet. You can write, format and save code; execution will be enabled once a safe execution environment is connected.`
    }[uiLang];
  }

  /* ------------------------------------------------------ syntax highlighter */
  const HTML_ESCAPE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escapeHtml(text) { return String(text).replace(/[&<>"']/g, (c) => HTML_ESCAPE[c]); }

  const JS_TOKEN_RE = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`)|(\b(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b)|(\b(?:true|false|null|undefined|NaN|Infinity)\b)|(\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|default|break|continue|new|class|extends|super|this|typeof|instanceof|in|of|try|catch|finally|throw|async|await|yield|import|export|from|as|delete|void|with|debugger)\b)|([A-Za-z_$][\w$]*(?=\s*\())|([{}()\[\];,.:?+\-*\/%=<>!&|~^]+)/g;
  const HTML_TOKEN_RE = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z][\w:-]*|\/?>)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([A-Za-z_:@][\w:.-]*(?=\s*=))/g;
  const CSS_TOKEN_RE = /(\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(@[\w-]+)|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?\b)|(--[\w-]+|[A-Za-z-]+(?=\s*:))|([A-Za-z-]+(?=\s*\())|([{}();:,])/g;
  const PY_TOKEN_RE = /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?)\b)|(\b(?:True|False|None)\b)|(\b(?:def|class|return|if|elif|else|for|while|in|not|and|or|is|import|from|as|with|try|except|finally|raise|pass|break|continue|lambda|yield|async|await|global|nonlocal|assert|del)\b)|([A-Za-z_]\w*(?=\s*\())|([{}()\[\];,.:=+\-*\/%<>!&|^~]+)/g;
  const CPP_TOKEN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(#\s*(?:include|define|if|ifdef|ifndef|else|endif|pragma|using)[^\n]*)|(\b(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?[fFlLuU]*)\b)|(\b(?:true|false|nullptr|NULL)\b)|(\b(?:int|float|double|char|bool|void|long|short|unsigned|signed|const|static|struct|class|public|private|protected|return|if|else|for|while|do|switch|case|break|continue|new|delete|using|namespace|std|auto|template|typename|virtual|override|sizeof|try|catch|throw)\b)|([A-Za-z_]\w*(?=\s*\())|([{}()\[\];,.:?=+\-*\/%<>!&|^~]+)/g;
  const SQL_TOKEN_RE = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*')|(\b(?:SELECT|FROM|WHERE|ORDER|BY|GROUP|HAVING|LIMIT|OFFSET|JOIN|LEFT|RIGHT|INNER|OUTER|ON|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|ALTER|DROP|INDEX|VIEW|AS|AND|OR|NOT|NULL|IS|IN|LIKE|ILIKE|BETWEEN|DISTINCT|COUNT|SUM|AVG|MIN|MAX|CASE|WHEN|THEN|ELSE|END|ASC|DESC|UNION|ALL|EXISTS|PRIMARY|KEY|FOREIGN|REFERENCES|DEFAULT|CONSTRAINT|RETURNING)\b)|(\b\d+(?:\.\d+)?\b)|([{}()\[\];,.*=<>!+\-\/%]+)/gi;

  const TOKEN_CLASSES = {
    javascript: { re: JS_TOKEN_RE, flags: "g", cls: { 1: "tok-com", 2: "tok-str", 3: "tok-num", 4: "tok-bool", 5: "tok-key", 6: "tok-fn", 7: "tok-punct" } },
    html: { re: HTML_TOKEN_RE, flags: "g", cls: { 1: "tok-com", 2: "tok-tag", 3: "tok-str", 4: "tok-attr" } },
    css: { re: CSS_TOKEN_RE, flags: "g", cls: { 1: "tok-com", 2: "tok-str", 3: "tok-key", 4: "tok-num", 5: "tok-attr", 6: "tok-fn", 7: "tok-punct" } },
    python: { re: PY_TOKEN_RE, flags: "g", cls: { 1: "tok-com", 2: "tok-str", 3: "tok-num", 4: "tok-bool", 5: "tok-key", 6: "tok-fn", 7: "tok-punct" } },
    cpp: { re: CPP_TOKEN_RE, flags: "g", cls: { 1: "tok-com", 2: "tok-str", 3: "tok-key", 4: "tok-num", 5: "tok-bool", 6: "tok-key", 7: "tok-fn", 8: "tok-punct" } },
    sql: { re: SQL_TOKEN_RE, flags: "gi", cls: { 1: "tok-com", 2: "tok-str", 3: "tok-key", 4: "tok-num", 5: "tok-punct" } }
  };

  function highlightCode(code, lang) {
    const text = String(code == null ? "" : code);
    if (!text) return "";
    if (text.length > 120000) return escapeHtml(text);
    const config = TOKEN_CLASSES[lang] || TOKEN_CLASSES.javascript;
    let re;
    try { re = new RegExp(config.re.source, config.flags); } catch { return escapeHtml(text); }
    let out = "";
    let last = 0;
    let match;
    let guard = 0;
    while ((match = re.exec(text)) !== null && guard < 60000) {
      guard += 1;
      if (match[0].length === 0) { re.lastIndex += 1; continue; }
      if (match.index > last) out += escapeHtml(text.slice(last, match.index));
      let cls = "";
      for (let g = 1; g < match.length; g += 1) {
        if (match[g] !== undefined) { cls = config.cls[g] || ""; break; }
      }
      out += cls ? `<span class="${cls}">${escapeHtml(match[0])}</span>` : escapeHtml(match[0]);
      last = match.index + match[0].length;
    }
    if (last < text.length) out += escapeHtml(text.slice(last));
    return out;
  }

  /* ------------------------------------------------------- fallback editor */
  const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
  const CLOSERS = new Set([")", "]", "}"]);

  function createFallbackEditor(mount, options = {}) {
    const wrap = document.createElement("div");
    wrap.className = "pg-editor pg-fallback";
    const gutter = document.createElement("pre");
    gutter.className = "pg-gutter";
    gutter.setAttribute("aria-hidden", "true");
    gutter.dir = "ltr";
    const body = document.createElement("div");
    body.className = "pg-code";
    const overlay = document.createElement("pre");
    overlay.className = "pg-highlight";
    overlay.setAttribute("aria-hidden", "true");
    overlay.dir = "ltr";
    const codeEl = document.createElement("code");
    overlay.append(codeEl);
    const ta = document.createElement("textarea");
    ta.className = "pg-input";
    ta.dir = "ltr";
    ta.spellcheck = false;
    ta.setAttribute("autocapitalize", "off");
    ta.setAttribute("autocomplete", "off");
    ta.setAttribute("autocorrect", "off");
    ta.setAttribute("wrap", "off");
    ta.setAttribute("aria-label", "Code editor");
    body.append(overlay, ta);
    wrap.append(gutter, body);
    mount.replaceChildren(wrap);

    let lang = options.lang || "javascript";
    const onChange = typeof options.onChange === "function" ? options.onChange : () => {};
    let value = "";
    let composing = false;
    let destroyed = false;

    function syncScroll() {
      try {
        overlay.scrollTop = ta.scrollTop;
        overlay.scrollLeft = ta.scrollLeft;
        gutter.scrollTop = ta.scrollTop;
      } catch { /* ignore */ }
    }

    function render() {
      const lineCount = Math.max(1, String(value).split("\n").length);
      let numbers = "";
      for (let i = 1; i <= lineCount; i += 1) numbers += String(i) + (i < lineCount ? "\n" : "");
      gutter.textContent = numbers;
      gutter.style.width = `calc(${Math.max(2, String(lineCount).length)}ch + 22px)`;
      let html = highlightCode(value, lang);
      if (value === "" || value.endsWith("\n")) html += " ";
      codeEl.innerHTML = html;
      syncScroll();
    }

    function emit() { try { onChange(ta.value); } catch (error) { console.warn(error); } }

    function replaceRange(text, from, to) {
      if (typeof ta.setRangeText === "function") {
        try { ta.setRangeText(text, from, to, "end"); } catch { /* fall through */ }
      }
      const expected = String(value).slice(0, from) + text + String(value).slice(to);
      if (ta.value !== expected) ta.value = expected;
    }

    function caretAt(pos) {
      try { ta.setSelectionRange(pos, pos); } catch { /* ignore */ }
    }

    function afterEdit() {
      value = ta.value;
      render();
      emit();
    }

    function keyInsert(text, from, to, caret) {
      const start = from == null ? ta.selectionStart : from;
      const end = to == null ? ta.selectionEnd : to;
      const before = ta.value;
      replaceRange(text, start, end, "end");
      value = ta.value;
      const pos = caret == null ? start + text.length : caret;
      if (!(ta.value === before && start === end)) {
        try { ta.setSelectionRange(pos, pos); } catch { /* ignore */ }
      }
      render();
      emit();
    }

    function handleEnter() {
      const v = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start !== end) return false;
      const lineStart = v.lastIndexOf("\n", start - 1) + 1;
      const before = v.slice(lineStart, start);
      const indent = (before.match(/^[ \t]*/) || [""])[0];
      const prev = v.slice(start - 1, start);
      const next = v.slice(start, start + 1);
      const unit = "  ";
      if (PAIRS[prev] && PAIRS[prev] !== prev && PAIRS[prev] === next) {
        const text = "\n" + indent + unit + "\n" + indent;
        keyInsert(text, start, end, start + 1 + indent.length + unit.length);
        return true;
      }
      const wantsExtra = (lang === "python" && /:\s*$/.test(before)) || prev === "{";
      const text = "\n" + indent + (wantsExtra ? unit : "");
      keyInsert(text, start, end, start + text.length);
      return true;
    }

    function handleBackspace() {
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start !== end || start === 0) return false;
      const v = ta.value;
      const prev = v[start - 1];
      const next = v[start];
      if (PAIRS[prev] && PAIRS[prev] === next) {
        keyInsert("", start - 1, start + 1, start - 1);
        return true;
      }
      return false;
    }

    function handleTab(shift) {
      const v = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const unit = "  ";
      if (!shift && start === end) {
        keyInsert(unit, start, end, start + unit.length);
        return;
      }
      const firstLineStart = v.lastIndexOf("\n", start - 1) + 1;
      let lastIndex = end;
      if (end > start && v.slice(end - 1, end) === "\n") lastIndex = end - 1;
      let lastLineEnd = v.indexOf("\n", lastIndex);
      if (lastLineEnd === -1) lastLineEnd = v.length;
      const block = v.slice(firstLineStart, lastLineEnd);
      const lines = block.split("\n");
      const changed = shift
        ? lines.map((line) => line.replace(/^ {1,2}/, "").replace(/^\t/, ""))
        : lines.map((line) => unit + line);
      const nextText = changed.join("\n");
      if (nextText === block) return;
      replaceRange(nextText, firstLineStart, lastLineEnd, "end");
      value = ta.value;
      if (start === end) {
        const removed = shift ? block.length - nextText.length : 0;
        const added = shift ? 0 : unit.length;
        const caret = Math.max(firstLineStart, start - Math.min(removed, start - firstLineStart) + added);
        caretAt(caret);
      } else {
        try { ta.setSelectionRange(firstLineStart, firstLineStart + nextText.length); } catch { /* ignore */ }
      }
      render();
      emit();
    }

    function handleAutoPair(key) {
      const v = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (CLOSERS.has(key)) {
        if (start === end && v.slice(start, start + 1) === key) { caretAt(start + 1); return true; }
        return false;
      }
      const closing = PAIRS[key];
      if (!closing) return false;
      const isQuote = key === '"' || key === "'" || key === "`";
      const prev = v.slice(start - 1, start);
      const next = v.slice(start, start + 1);
      if (start !== end) {
        const selected = v.slice(start, end);
        keyInsert(key + selected + closing, start, end, start + 1 + selected.length + 1);
        try { ta.setSelectionRange(start + 1, start + 1 + selected.length); } catch { /* ignore */ }
        return true;
      }
      if (isQuote) {
        if (next === key) { caretAt(start + 1); return true; }
        if (/[\w]/.test(prev) || /[\w]/.test(next)) return false;
        keyInsert(key + closing, start, end, start + 1);
        return true;
      }
      if (next && !/[\s)\]},;:]/.test(next) && !CLOSERS.has(next)) return false;
      keyInsert(key + closing, start, end, start + 1);
      return true;
    }

    ta.addEventListener("input", () => {
      if (destroyed) return;
      value = ta.value;
      render();
      emit();
    });
    ta.addEventListener("scroll", syncScroll, { passive: true });
    ta.addEventListener("compositionstart", () => { composing = true; });
    ta.addEventListener("compositionend", () => {
      composing = false;
      value = ta.value;
      render();
      emit();
    });
    ta.addEventListener("keydown", (event) => {
      if (destroyed || composing || event.isComposing) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Tab") {
        event.preventDefault();
        handleTab(!!event.shiftKey);
        return;
      }
      if (event.key === "Enter") {
        if (handleEnter()) event.preventDefault();
        return;
      }
      if (event.key === "Backspace") {
        if (handleBackspace()) event.preventDefault();
        return;
      }
      if (event.key.length === 1 && (PAIRS[event.key] || CLOSERS.has(event.key))) {
        if (handleAutoPair(event.key)) event.preventDefault();
      }
    });

    function setValue(next) {
      value = next == null ? "" : String(next);
      if (ta.value !== value) ta.value = value;
      try { ta.scrollTop = 0; ta.scrollLeft = 0; } catch { /* ignore */ }
      render();
    }

    function selectRange(start, end) {
      const safeStart = clamp(start, 0, String(value).length);
      const safeEnd = clamp(end, safeStart, String(value).length);
      try { ta.setSelectionRange(safeStart, safeEnd); } catch { /* ignore */ }
      const before = String(value).slice(0, safeStart);
      const line = before.split("\n").length - 1;
      const col = safeStart - (before.lastIndexOf("\n") + 1);
      ta.scrollTop = Math.max(0, (line - 1) * 22);
      ta.scrollLeft = Math.max(0, (Math.min(col, 24) - 2) * 8.4);
      syncScroll();
    }

    function findMatches(query) {
      if (!query) return [];
      const hay = String(ta.value || "").toLowerCase();
      const needle = String(query).toLowerCase();
      const list = [];
      let from = 0;
      while (list.length < 2000) {
        const at = hay.indexOf(needle, from);
        if (at === -1) break;
        list.push({ start: at, end: at + String(query).length });
        from = at + Math.max(1, needle.length);
      }
      return list;
    }

    ta.value = options.value == null ? "" : String(options.value);
    value = ta.value;
    render();

    return {
      kind: "fallback",
      wrap,
      textarea: ta,
      getValue: () => ta.value,
      setValue,
      language(next) { lang = LANGS.includes(next) ? next : "javascript"; render(); },
      setFontSize(px) { wrap.style.setProperty("--pg-font-size", clampFont(px) + "px"); },
      setTheme() { /* CSS variables handle the fallback theme */ },
      layout() { syncScroll(); },
      focus() { try { ta.focus(); } catch { /* ignore */ } },
      findMatches,
      selectRange,
      destroy() {
        destroyed = true;
        try { wrap.remove(); } catch { /* ignore */ }
      }
    };
  }

  /* --------------------------------------------------------- Monaco adapter */
  function defineMonacoThemes(monaco) {
    try {
      monaco.editor.defineTheme("ca-dark", {
        base: "vs-dark", inherit: true,
        rules: [
          { token: "comment", foreground: "64877a", fontStyle: "italic" },
          { token: "keyword", foreground: "7dd3fc" },
          { token: "string", foreground: "a7f3d0" },
          { token: "number", foreground: "fbbf24" },
          { token: "type", foreground: "f0abfc" },
          { token: "tag", foreground: "f9a8d4" },
          { token: "attribute.name", foreground: "fcd34d" },
          { token: "delimiter", foreground: "9ec2b2" }
        ],
        colors: {
          "editor.background": "#0a1c17",
          "editor.foreground": "#e8f6ef",
          "editorLineNumber.foreground": "#4f6d60",
          "editorLineNumber.activeForeground": "#b7d7c8",
          "editorCursor.foreground": "#00e6a0",
          "editor.selectionBackground": "#1f4d3d",
          "editor.lineHighlightBackground": "#0f2a22",
          "editorIndentGuide.background1": "#16352c",
          "editorGutter.background": "#0a1c17"
        }
      });
      monaco.editor.defineTheme("ca-light", {
        base: "vs", inherit: true,
        rules: [
          { token: "comment", foreground: "6f877a", fontStyle: "italic" },
          { token: "keyword", foreground: "0b6bcb" },
          { token: "string", foreground: "0f7a54" },
          { token: "number", foreground: "b45309" },
          { token: "type", foreground: "9333ea" },
          { token: "tag", foreground: "b91c1c" },
          { token: "attribute.name", foreground: "9a5b00" },
          { token: "delimiter", foreground: "476357" }
        ],
        colors: {
          "editor.background": "#ffffff",
          "editor.foreground": "#17372a",
          "editorLineNumber.foreground": "#8aa095",
          "editorLineNumber.activeForeground": "#29503f",
          "editorCursor.foreground": "#008b62",
          "editor.selectionBackground": "#cdebe0",
          "editor.lineHighlightBackground": "#f3f8f5",
          "editorIndentGuide.background1": "#dcebe4",
          "editorGutter.background": "#ffffff"
        }
      });
    } catch (error) { console.warn("Could not define Monaco themes", error); }
  }

  function createMonacoEditor(monaco, host, options = {}) {
    const lang = options.lang || "javascript";
    defineMonacoThemes(monaco);
    const model = monaco.editor.createModel(String(options.value || ""), MONACO_LANG[lang] || "javascript");
    const editor = monaco.editor.create(host, {
      model,
      theme: options.light ? "ca-light" : "ca-dark",
      automaticLayout: true,
      fontSize: clampFont(options.fontSize),
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "JetBrains Mono", "Courier New", monospace',
      fontLigatures: false,
      minimap: { enabled: false },
      tabSize: 2,
      insertSpaces: true,
      autoIndent: "full",
      autoClosingBrackets: "always",
      autoClosingQuotes: "always",
      autoClosingOvertype: "auto",
      formatOnPaste: false,
      formatOnType: false,
      scrollBeyondLastLine: false,
      wordWrap: "off",
      lineNumbers: "on",
      renderLineHighlight: "line",
      smoothScrolling: false,
      fixedOverflowWidgets: true,
      scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 }
    });
    const onChange = typeof options.onChange === "function" ? options.onChange : () => {};
    const sub = editor.onDidChangeModelContent(() => onChange(editor.getValue()));

    return {
      kind: "monaco",
      wrap: host,
      textarea: null,
      getValue: () => editor.getValue(),
      setValue(next) {
        const text = next == null ? "" : String(next);
        if (editor.getValue() !== text) editor.setValue(text);
      },
      language(next) {
        try { monaco.editor.setModelLanguage(model, MONACO_LANG[next] || "javascript"); } catch { /* ignore */ }
      },
      setFontSize(px) { try { editor.updateOptions({ fontSize: clampFont(px) }); } catch { /* ignore */ } },
      setTheme(light) { try { monaco.editor.setTheme(light ? "ca-light" : "ca-dark"); } catch { /* ignore */ } },
      layout() { try { editor.layout(); } catch { /* ignore */ } },
      focus() { try { editor.focus(); } catch { /* ignore */ } },
      findMatches(query) {
        if (!query) return [];
        try {
          return model.findMatches(String(query), false, false, false, null, false).slice(0, 2000).map((m) => ({
            start: model.getOffsetAt(m.range.getStartPosition()),
            end: model.getOffsetAt(m.range.getEndPosition())
          }));
        } catch { return []; }
      },
      selectRange(start, end) {
        try {
          const a = model.getPositionAt(start);
          const b = model.getPositionAt(end);
          const range = new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column);
          editor.setSelection(range);
          editor.revealRangeInCenter(range);
        } catch { /* ignore */ }
      },
      destroy() {
        try { sub.dispose(); } catch { /* ignore */ }
        try { editor.dispose(); } catch { /* ignore */ }
        try { model.dispose(); } catch { /* ignore */ }
      }
    };
  }

  /* --------------------------------------------------------------- formatter */
  function scanJsLine(line, state) {
    let inBlock = !!state.inBlockComment;
    let inTemplate = !!state.inTemplate;
    const result = { opens: 0, closes: 0, leadingCloses: 0, inBlockComment: inBlock, inTemplate };
    let i = 0;
    let seenContent = false;
    while (i < line.length) {
      const ch = line[i];
      const next = line[i + 1];
      if (inBlock) {
        if (ch === "*" && next === "/") { inBlock = false; i += 2; continue; }
        i += 1; continue;
      }
      if (inTemplate) {
        if (ch === "\\") { i += 2; continue; }
        if (ch === "`") inTemplate = false;
        i += 1; continue;
      }
      if (ch === "/" && next === "/") break;
      if (ch === "/" && next === "*") { inBlock = true; seenContent = true; i += 2; continue; }
      if (ch === '"' || ch === "'") {
        seenContent = true;
        const quote = ch;
        i += 1;
        while (i < line.length) {
          if (line[i] === "\\") { i += 2; continue; }
          if (line[i] === quote) { i += 1; break; }
          i += 1;
        }
        continue;
      }
      if (ch === "`") { inTemplate = true; seenContent = true; i += 1; continue; }
      if (ch === "{" || ch === "(" || ch === "[") {
        result.opens += 1; seenContent = true;
      } else if (ch === "}" || ch === ")" || ch === "]") {
        result.closes += 1;
        if (!seenContent) result.leadingCloses += 1;
      } else if (!/\s/.test(ch)) {
        seenContent = true;
      }
      i += 1;
    }
    result.inBlockComment = inBlock;
    result.inTemplate = inTemplate;
    return result;
  }

  function formatJs(code) {
    const rawLines = String(code).replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let depth = 0;
    const state = { inBlockComment: false, inTemplate: false };
    for (const raw of rawLines) {
      const line = raw.replace(/[ \t]+$/g, "");
      if (!line.trim()) {
        if (out.length && out[out.length - 1] !== "") out.push("");
        continue;
      }
      const scan = scanJsLine(line, state);
      state.inBlockComment = scan.inBlockComment;
      state.inTemplate = scan.inTemplate;
      depth = Math.max(0, depth - scan.leadingCloses);
      out.push("  ".repeat(depth) + line.trim());
      depth = Math.max(0, depth + scan.opens - scan.closes);
    }
    while (out.length && out[out.length - 1] === "") out.pop();
    return out.join("\n") + "\n";
  }

  const HTML_VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

  function formatHtml(code) {
    const text = String(code).replace(/\r\n?/g, "\n");
    const tokens = text.match(/<!--[\s\S]*?-->|<![^>]*>|<\/?[A-Za-z][^>]*>|[^<]+/g) || [];
    const out = [];
    let depth = 0;
    for (const token of tokens) {
      if (token.startsWith("<!--")) {
        out.push("  ".repeat(depth) + token.trim());
        continue;
      }
      if (token.startsWith("<")) {
        const closing = /^<\//.test(token);
        const selfClosing = /\/>$/.test(token) || /^<![^>]*>$/.test(token);
        const nameMatch = token.match(/^<\/?\s*([A-Za-z][\w:-]*)/);
        const name = nameMatch ? nameMatch[1].toLowerCase() : "";
        const isVoid = HTML_VOID.has(name) || selfClosing;
        if (closing) depth = Math.max(0, depth - 1);
        out.push("  ".repeat(depth) + token.replace(/\s+/g, " ").trim());
        if (!closing && !isVoid && name) depth += 1;
        continue;
      }
      const content = token.replace(/\s+/g, " ").trim();
      if (content) out.push("  ".repeat(depth) + content);
    }
    return out.join("\n") + "\n";
  }

  function formatCss(code) {
    const rawLines = String(code).replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let depth = 0;
    for (const raw of rawLines) {
      const line = raw.trim();
      if (!line) {
        if (out.length && out[out.length - 1] !== "") out.push("");
        continue;
      }
      const simpleRule = line.match(/^([^{}@]+?)\s*\{([^{}]*;[^{}]*)\}$/);
      if (simpleRule) {
        out.push("  ".repeat(depth) + simpleRule[1].trim() + " {");
        depth += 1;
        simpleRule[2].split(";").map((part) => part.trim()).filter(Boolean).forEach((decl) => {
          out.push("  ".repeat(depth) + decl + ";");
        });
        depth = Math.max(0, depth - 1);
        out.push("  ".repeat(depth) + "}");
        continue;
      }
      let lead = 0;
      while (lead < line.length && line[lead] === "}") lead += 1;
      depth = Math.max(0, depth - lead);
      out.push("  ".repeat(depth) + line);
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;
      depth = Math.max(0, depth + opens - closes);
    }
    while (out.length && out[out.length - 1] === "") out.pop();
    return out.join("\n") + "\n";
  }

  function formatCodeText(code, lang) {
    const text = String(code == null ? "" : code).replace(/\r\n?/g, "\n");
    if (!text.trim()) return text;
    if (lang === "javascript") return formatJs(text);
    if (lang === "html") return formatHtml(text);
    if (lang === "css") return formatCss(text);
    return text.split("\n").map((line) => line.replace(/[ \t]+$/g, "")).join("\n").replace(/\n*$/, "\n");
  }

  /* ---------------------------------------------------------- sandbox runner */
  function workerMain() {
    var stdin = "";
    var stdinPos = 0;
    function readLine() {
      if (stdinPos >= stdin.length) return null;
      var nl = stdin.indexOf("\n", stdinPos);
      if (nl === -1) { var rest = stdin.slice(stdinPos); stdinPos = stdin.length; return rest; }
      var line = stdin.slice(stdinPos, nl);
      stdinPos = nl + 1;
      return line;
    }
    function fmt(x) {
      if (typeof x === "string") return x;
      if (x === undefined) return "undefined";
      if (x === null) return "null";
      if (typeof x === "number" || typeof x === "boolean" || typeof x === "bigint") return String(x);
      if (typeof x === "function") return "[Function " + (x.name || "anonymous") + "]";
      if (typeof x === "symbol") return x.toString();
      if (x instanceof Error) return (x.name || "Error") + ": " + (x.message || "");
      try { return JSON.stringify(x); } catch (e) { try { return String(x); } catch (e2) { return "[Object]"; } }
    }
    function send(level, args) {
      try {
        var parts = [];
        for (var i = 0; i < args.length; i += 1) parts.push(fmt(args[i]));
        self.postMessage({ type: "console", level: level, text: parts.join(" ") });
      } catch (e) { /* ignore */ }
    }
    self.onmessage = function (event) {
      var data = event.data || {};
      stdin = String(data.stdin || "").replace(/\r\n/g, "\n");
      stdinPos = 0;
      console.log = function () { send("log", arguments); };
      console.info = function () { send("info", arguments); };
      console.warn = function () { send("warn", arguments); };
      console.error = function () { send("error", arguments); };
      self.readline = readLine;
      self.prompt = function () { return readLine(); };
      try {
        (0, eval)(String(data.code || ""));
        self.postMessage({ type: "done", ok: true });
      } catch (err) {
        var name = "Error";
        var message = "";
        var line = null;
        try {
          name = err && err.name ? String(err.name) : "Error";
          message = err && err.message !== undefined ? String(err.message) : String(err);
        } catch (e) { message = "Error"; }
        try {
          var stack = String(err && err.stack || "");
          var match = stack.match(/<anonymous>:(\d+):(\d+)/) || stack.match(/:(\d+):(\d+)/);
          if (match) line = parseInt(match[1], 10) || null;
        } catch (e2) { line = null; }
        self.postMessage({ type: "error", name: name, message: message, line: line });
        self.postMessage({ type: "done", ok: false });
      }
    };
  }

  function runnerFrameMain(workerFactory) {
    var worker = null;
    function send(payload) {
      try { parent.postMessage({ type: "capg", payload: payload }, "*"); } catch (e) { /* ignore */ }
    }
    function startWorker() {
      var source = "(" + workerFactory.toString() + ")();";
      var attempts = [];
      // Prefer blob: URL (clean). Fallback to data: URL for browsers that block blob: in opaque sandboxes.
      try {
        worker = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
        return worker;
      } catch (err) { attempts.push("blob:" + String(err && err.message || err)); }
      try {
        worker = new Worker("data:text/javascript;charset=utf-8," + encodeURIComponent(source));
        return worker;
      } catch (err) { attempts.push("data:" + String(err && err.message || err)); }
      throw new Error(attempts.join(" | ") || "Worker unavailable");
    }
    try {
      startWorker();
    } catch (err) {
      send({ type: "sandbox-error", message: String(err && err.message || err) });
      return;
    }
    worker.onmessage = function (event) {
      var p = event.data || {};
      if (p.type === "console") send({ type: "console", level: String(p.level || "log"), text: String(p.text || "").slice(0, 4000) });
      else if (p.type === "error") send({ type: "error", name: String(p.name || "Error"), message: String(p.message || "").slice(0, 1000), line: p.line || null });
      else if (p.type === "done") send({ type: "done", ok: !!p.ok });
    };
    worker.onerror = function (event) {
      send({ type: "error", name: "Error", message: String(event && event.message || "Worker error").slice(0, 1000), line: null });
      send({ type: "done", ok: false });
    };
    self.addEventListener("error", function (event) {
      try { send({ type: "sandbox-error", message: String(event && (event.message || (event.error && event.error.message)) || "Sandbox script error") }); } catch (e) { /* ignore */ }
    });
    self.addEventListener("unhandledrejection", function (event) {
      try { var r = event && event.reason; send({ type: "sandbox-error", message: String((r && r.message) || r || "Unhandled rejection") }); } catch (e) { /* ignore */ }
    });
    self.addEventListener("message", function (event) {
      var data = event.data || {};
      if (data && data.type === "run" && worker) worker.postMessage({ code: String(data.code || ""), stdin: String(data.stdin || "") });
      else if (data && data.type === "stop" && worker) { try { worker.terminate(); } catch (e) { /* ignore */ } }
    });
    send({ type: "sandbox-ready" });
  }

  function buildRunnerDoc() {
    const boot = "try{(" + runnerFrameMain.toString() + ")(" + workerMain.toString() + ");}catch(e){try{parent.postMessage({type:'capg',payload:{type:'sandbox-error',message:String((e&&e.message)||e||'Sandbox boot error')}},'*');}catch(_){}}";
    // Prevent accidental </script> termination when embedding serialized source.
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body><script>" + boot.replace(/<\//g, "<\\/") + "<\/script></body></html>";
  }

  function clearAllRunnerTimers() {
    if (initTimer) { clearTimeout(initTimer); initTimer = 0; }
    if (execTimer) { clearTimeout(execTimer); execTimer = 0; }
  }

  function stopRunner() {
    clearAllRunnerTimers();
    const frame = runner;
    runner = null;
    runnerReady = false;
    runnerDone = true;
    if (frame) {
      try { if (frame.contentWindow) frame.contentWindow.postMessage({ type: "stop" }, "*"); } catch { /* ignore */ }
      try { frame.remove(); } catch { /* ignore */ }
    }
  }

  function getOutput() { return $("#output"); }

  function appendOutput(level, text) {
    const out = getOutput();
    if (!out) return;
    const kind = ["error", "warn", "ok", "info", "system"].indexOf(level) !== -1 ? level : "log";
    let safeText = String(text == null ? "" : text);
    if (safeText.length > LIMITS.maxOutputChars) safeText = safeText.slice(0, LIMITS.maxOutputChars) + "…";
    while (out.childNodes.length >= LIMITS.maxOutputLines * 2) out.removeChild(out.firstChild);
    const span = document.createElement("span");
    span.className = "pg-out-line pg-out-" + kind;
    span.textContent = safeText;
    out.append(span, document.createTextNode("\n"));
    try { out.scrollTop = out.scrollHeight; } catch { /* ignore */ }
  }

  function clearOutputDom() {
    const out = getOutput();
    if (out) out.replaceChildren();
  }

  function updatePreviewConsoleUi() {
    const consolePanel = $("#pg-console");
    const toggle = $("#pg-preview-console");
    const wrap = $("#pg-preview-wrap");
    const inPreview = wrap && !wrap.hidden;
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(previewConsoleVisible));
      toggle.classList.toggle("is-active", previewConsoleVisible);
      toggle.hidden = !inPreview;
    }
    // In preview mode, console is optional (for JS errors/logs). In normal mode it's the main panel.
    if (consolePanel) {
      if (inPreview) consolePanel.hidden = !previewConsoleVisible;
      else consolePanel.hidden = false;
    }
  }
  function showPanel(kind) {
    const consolePanel = $("#pg-console");
    const out = getOutput();
    const previewWrap = $("#pg-preview-wrap");
    const preview = $("#preview");
    if (kind === "preview") {
      if (previewWrap) previewWrap.hidden = false;
      if (preview) preview.hidden = false;
      if (out) out.hidden = false;
      previewConsoleVisible = false;
      updatePreviewConsoleUi();
      return;
    }
    if (previewWrap) previewWrap.hidden = true;
    if (preview) preview.hidden = true;
    if (consolePanel) consolePanel.hidden = false;
    if (out) out.hidden = false;
  }
  function refreshPreview() {
    if (!isWebMode()) {
      // For non-web preview state, just re-run.
      runCode();
      return;
    }
    // Rebuild from current editor buffers without reloading the whole app.
    saveWebDraft(web.active);
    const srcdoc = buildWebSrcdoc();
    lastWebSrcdoc = srcdoc;
    const preview = $("#preview");
    if (preview) {
      preview.setAttribute("sandbox", "allow-scripts");
      preview.setAttribute("referrerpolicy", "no-referrer");
      try { preview.srcdoc = srcdoc; } catch { preview.setAttribute("srcdoc", srcdoc); }
    }
    showPanel("preview");
    say(T("تم تحديث المعاينة", "Preview refreshed"), "ok");
  }
  function setPreviewFullscreen(force) {
    const wrap = $("#pg-preview-wrap");
    if (!wrap) return false;
    const next = typeof force === "boolean" ? force : !wrap.classList.contains("is-fullscreen");
    wrap.classList.toggle("is-fullscreen", next);
    const btn = $("#pg-preview-fullscreen");
    if (btn) { btn.setAttribute("aria-pressed", String(next)); btn.classList.toggle("is-active", next); }
    return next;
  }

  function armExecTimer(seq) {
    if (execTimer) clearTimeout(execTimer);
    execTimer = setTimeout(() => {
      execTimer = 0;
      if (seq !== runSeq || runnerDone) return;
      stopRunner();
      appendOutput("error", T("توقف التنفيذ بعد 3 ثوانٍ. تحقق من الحلقات اللانهائية أو الانتظار غير المنتهي.", "Stopped after 3 seconds. Check for infinite loops or unresolved waits."));
      say(T("انتهت مهلة التنفيذ", "Execution timed out"), "error");
      pulse($("#run"), "fail");
    }, LIMITS.execTimeout);
  }

  function handleRunnerMessage(payload) {
    if (!payload || typeof payload !== "object" || !runner || runnerDone) return false;
    if (!runnerReady || initTimer) {
      if (initTimer) { clearTimeout(initTimer); initTimer = 0; }
      runnerReady = true;
      armExecTimer(runSeq);
      // Send the pending run once the sandbox signals readiness.
      const pending = runner && runner._pendingRun;
      if (pending && runner._runSeq === runSeq) {
        runner._pendingRun = null;
        try { runner.contentWindow.postMessage({ type: "run", code: pending.code, stdin: pending.stdin }, "*"); }
        catch (error) { handleRunnerMessage({ type: "sandbox-error", message: String(error && error.message || error) }); return true; }
      }
    }
    const type = payload.type;
    if (type === "sandbox-ready") return true;
    if (type === "console") {
      appendOutput(payload.level || "log", payload.text == null ? "" : payload.text);
      return true;
    }
    if (type === "error") {
      const name = String(payload.name || "Error");
      const message = String(payload.message || "");
      const suffix = payload.line ? " (line " + payload.line + ")" : "";
      appendOutput("error", name + ": " + message + suffix);
      say(T("حدث خطأ أثناء التنفيذ", "An error occurred while running"), "error");
      return true;
    }
    if (type === "sandbox-error") {
      appendOutput("error", T("تعذر بدء بيئة التشغيل الآمنة: ", "Could not start the safe execution environment: ") + String(payload.message || T("سبب غير معروف", "Unknown reason")));
      appendOutput("system", T("اضغط \"Run\" لإعادة المحاولة بدون إعادة تحميل الصفحة. كودك ما زال في المحرر.", "Press \"Run\" to retry without reloading the page. Your code is still in the editor."));
      say(T("فشل بدء بيئة التشغيل — أعد المحاولة", "Sandbox failed to start ? retry"), "error");
      showRetry();
      stopRunner();
      return true;
    }
    if (type === "done") {
      const ok = payload.ok !== false;
      if (ok) say(T("تم التنفيذ", "Finished"), "ok");
      stopRunner();
      return true;
    }
    return false;
  }


  /* ---------------------------------------------------------------------- SQL */
  const SQL_EXAMPLES = {
    basic: "CREATE TABLE students (\n  id INTEGER PRIMARY KEY,\n  name TEXT,\n  age INTEGER\n);\n\nINSERT INTO students VALUES (1, 'Ahmed', 18);\nINSERT INTO students VALUES (2, 'Ali', 19);\nINSERT INTO students VALUES (3, 'Sara', 20);\n\nSELECT * FROM students ORDER BY id;",
    join: "CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT);\nCREATE TABLE grades (id INTEGER PRIMARY KEY, student_id INTEGER, course TEXT, score INTEGER);\n\nINSERT INTO students VALUES (1,'Ahmed'),(2,'Ali'),(3,'Sara');\nINSERT INTO grades VALUES (1,1,'Math',95),(2,1,'JS',88),(3,2,'Math',78),(4,3,'JS',92);\n\nSELECT s.name, g.course, g.score\nFROM students s\nJOIN grades g ON g.student_id = s.id\nORDER BY g.score DESC;",
    update: "CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, age INTEGER);\nINSERT INTO students VALUES (1,'Ahmed',18),(2,'Ali',19);\n\nUPDATE students SET age = 20 WHERE name = 'Ahmed';\nDELETE FROM students WHERE id = 2;\n\nSELECT * FROM students;",
    group: "CREATE TABLE sales (id INTEGER PRIMARY KEY, city TEXT, amount INTEGER);\nINSERT INTO sales VALUES (1,'Cairo',100),(2,'Cairo',150),(3,'Alex',80),(4,'Alex',120),(5,'Giza',90);\n\nSELECT city, COUNT(*) AS orders, SUM(amount) AS total, AVG(amount) AS avg_amount\nFROM sales\nGROUP BY city\nORDER BY total DESC;",
    schema: "CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT);\nALTER TABLE courses ADD COLUMN level TEXT;\nINSERT INTO courses VALUES (1,'JavaScript Basics','Beginner');\nINSERT INTO courses VALUES (2,'SQL Intro','Beginner');\nSELECT * FROM courses;\nPRAGMA table_info(courses);"
  };

  let sqlDb = null;
  let sqlSandboxFrame = null;
  let sqlPending = null;
  let sqlReady = false;
  let sqlRunSeq = 0;

  function syncSqlUi() {
    const controls = document.getElementById('pg-sql-controls');
    const result = document.getElementById('pg-sql-result');
    const stdinWrap = document.getElementById('pg-stdin-wrap');
    const isSql = currentLang === 'sql' && !isWebMode();
    if (controls) controls.hidden = !isSql;
    if (result && !isSql) { result.hidden = true; result.innerHTML = ''; }
    if (stdinWrap) stdinWrap.hidden = isSql ? true : (currentLang !== 'javascript');
    const note = document.querySelector('.pg-console-note');
    if (note) note.textContent = isSql ? T('قاعدة بيانات تعليمية معزولة (SQLite/WASM) — منفصلة عن بيانات المنصة', 'Isolated educational database (SQLite/WASM) — separate from platform data') : T('المحرر منفصل عن المخرجات', 'Editor is separate from output');
  }

  function renderSqlResult(payload) {
    const box = document.getElementById('pg-sql-result');
    const meta = document.getElementById('pg-sql-meta');
    if (meta) {
      const ms = typeof payload.durationMs === 'number' ? payload.durationMs.toFixed(1) + ' ms' : '';
      const rows = typeof payload.rowsAffected === 'number' ? (T('صفوف متأثرة: ', 'Rows affected: ') + payload.rowsAffected) : '';
      const count = typeof payload.rowCount === 'number' ? (T('صفوف: ', 'Rows: ') + payload.rowCount) : '';
      meta.textContent = [ms, count || rows].filter(Boolean).join(' · ');
    }
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '';
    const sets = Array.isArray(payload.results) ? payload.results : [];
    if (!sets.length) {
      const p = document.createElement('div');
      p.className = 'pg-sql-empty';
      p.textContent = payload.message || T('تم التنفيذ بدون نتائج جدول.', 'Executed with no table results.');
      box.appendChild(p);
      return;
    }
    sets.forEach((set, idx) => {
      const title = document.createElement('div');
      title.className = 'pg-sql-empty';
      title.textContent = (sets.length > 1 ? (T('نتيجة ', 'Result ') + (idx + 1) + ' — ') : '') + (set.columns?.length ? (T('صفوف: ', 'Rows: ') + (set.values?.length || 0)) : T('بدون صفوف', 'No rows'));
      box.appendChild(title);
      const table = document.createElement('table');
      table.className = 'pg-sql-table';
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      (set.columns || []).forEach((c) => { const th = document.createElement('th'); th.textContent = String(c); hr.appendChild(th); });
      thead.appendChild(hr);
      table.appendChild(thead);
      const tbody = document.createElement('tbody');
      (set.values || []).slice(0, 200).forEach((row) => {
        const tr = document.createElement('tr');
        row.forEach((v) => { const td = document.createElement('td'); td.textContent = v == null ? 'NULL' : String(v); tr.appendChild(td); });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      box.appendChild(table);
      if ((set.values || []).length > 200) {
        const more = document.createElement('div');
        more.className = 'pg-sql-empty';
        more.textContent = T('تم عرض أول 200 صف فقط.', 'Showing first 200 rows only.');
        box.appendChild(more);
      }
    });
  }

  function clearSqlResult() {
    const box = document.getElementById('pg-sql-result');
    const meta = document.getElementById('pg-sql-meta');
    if (box) { box.hidden = true; box.innerHTML = ''; }
    if (meta) meta.textContent = '';
  }

  function buildSqlRunnerDoc() {
    return `<!doctype html><html><head><meta charset="UTF-8">
<script src="https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js"></script>
</head><body>
<script>
let SQLMod = null;
let db = null;
async function ensureDb(reset) {
  if (!SQLMod) {
    SQLMod = await initSqlJs({ locateFile: f => 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/' + f });
  }
  if (!db || reset) {
    if (db) try { db.close(); } catch (e) {}
    db = new SQLMod.Database();
  }
  return db;
}
function runSql(code) {
  const started = performance.now();
  const results = db.exec(code);
  let rowsAffected = 0;
  try {
    const r = db.exec("SELECT changes() AS rowsAffected");
    if (r && r[0] && r[0].values && r[0].values[0]) rowsAffected = Number(r[0].values[0][0] || 0);
  } catch (e) {}
  const durationMs = performance.now() - started;
  return { results, rowsAffected, durationMs, rowCount: results.reduce((n,s)=>n+(s.values?s.values.length:0),0) };
}
window.addEventListener('message', async (e) => {
  const d = e.data || {};
  try {
    if (d.type === 'reset') {
      await ensureDb(true);
      parent.postMessage({ type: 'reset-ok' }, '*');
      return;
    }
    if (d.type === 'run') {
      await ensureDb(false);
      const out = runSql(String(d.code || ''));
      parent.postMessage({ type: 'result', payload: out }, '*');
      return;
    }
  } catch (err) {
    parent.postMessage({ type: 'error', message: String(err && err.message || err) }, '*');
  }
});
parent.postMessage({ type: 'ready' }, '*');
</script></body></html>`;
  }

  function ensureSqlSandbox() {
    if (sqlSandboxFrame && sqlReady) return Promise.resolve();
    if (sqlSandboxFrame && !sqlReady) {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('SQL sandbox timeout')), 20000);
        const onMsg = (ev) => {
          if (!sqlSandboxFrame || ev.source !== sqlSandboxFrame.contentWindow) return;
          const d = ev.data && ev.data.__sql ? ev.data.payload : null;
          if (!d) return;
          if (d.type === 'ready') { clearTimeout(t); window.removeEventListener('message', onMsg); sqlReady = true; resolve(); }
          if (d.type === 'error') { clearTimeout(t); window.removeEventListener('message', onMsg); reject(new Error(d.message || 'SQL sandbox error')); }
        };
        window.addEventListener('message', onMsg);
      });
    }
    return new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('aria-hidden', 'true');
      frame.className = 'pg-runner';
      const src = buildSqlRunnerDoc();
      frame.srcdoc = src;
      sqlSandboxFrame = frame;
      sqlReady = false;
      const timeout = setTimeout(() => { cleanup(); reject(new Error(T('تعذر تحميل محرك SQL المعزول (sql.js). تحقق من الاتصال بالإنترنت.', 'Could not load isolated SQL engine (sql.js). Check your internet connection.'))); }, 20000);
      function cleanup(){ window.removeEventListener('message', onReady); clearTimeout(timeout); }
      function onReady(ev){
        if (ev.source !== frame.contentWindow) return;
        const d = ev.data || {};
        // sql runner uses direct postMessage (not capg wrapper)
        if (d && d.type === 'ready') { sqlReady = true; cleanup(); resolve(); }
        if (d && d.type === 'error') { cleanup(); reject(new Error(d.message || 'SQL sandbox error')); }
      }
      window.addEventListener('message', onReady);
      frame.onload = () => { /* wait for ready message */ };
      document.body.appendChild(frame);
    });
  }

  function postToSqlSandbox(msg) {
    if (!sqlSandboxFrame || !sqlSandboxFrame.contentWindow) throw new Error('SQL sandbox unavailable');
    sqlSandboxFrame.contentWindow.postMessage(msg, '*');
  }

  async function resetSqlDb(showMsg = true) {
    try {
      await ensureSqlSandbox();
      const p = new Promise((resolve, reject) => {
        const t = setTimeout(() => { window.removeEventListener('message', onMsg); reject(new Error(T('انتهت مهلة إعادة تعيين قاعدة البيانات.', 'Database reset timed out.'))); }, 10000);
        function onMsg(ev){
          if (!sqlSandboxFrame || ev.source !== sqlSandboxFrame.contentWindow) return;
          const d = ev.data || {};
          if (d.type === 'reset-ok') { clearTimeout(t); window.removeEventListener('message', onMsg); resolve(); }
          if (d.type === 'error') { clearTimeout(t); window.removeEventListener('message', onMsg); reject(new Error(d.message || 'SQL reset error')); }
        }
        window.addEventListener('message', onMsg);
      });
      postToSqlSandbox({ type: 'reset' });
      await p;
      clearSqlResult();
      if (showMsg) { appendOutput('system', T('تمت إعادة تعيين قاعدة البيانات التجريبية (فارغة ومعزولة).', 'Sample database reset (empty isolated DB).')); say(T('تمت إعادة تعيين قاعدة البيانات', 'Database reset'), 'ok'); }
      return true;
    } catch (err) {
      appendOutput('error', T('تعذر إعادة تعيين قاعدة البيانات: ', 'Could not reset database: ') + String(err.message || err));
      say(T('تعذر إعادة تعيين قاعدة البيانات', 'Could not reset database'), 'error');
      return false;
    }
  }

  async function runSqlCode() {
    if (!adapter) return false;
    clearRetry();
    stopRunner();
    clearOutputDom();
    clearSqlResult();
    const runBtn = document.getElementById('run');
    saveDraftNow();
    const code = adapter.getValue();
    showPanel('console');
    syncSqlUi();
    if (!String(code || '').trim()) {
      appendOutput('error', T('اكتب كود SQL أولاً.', 'Write SQL code first.'));
      say(T('لا يوجد كود SQL', 'No SQL code'), 'error');
      pulse(runBtn, 'fail');
      return false;
    }
    say(T('جارٍ تشغيل SQL...', 'Running SQL...'));
    const seq = ++sqlRunSeq;
    let timer = 0;
    try {
      await ensureSqlSandbox();
      const result = await new Promise((resolve, reject) => {
        timer = setTimeout(() => { cleanup(); reject(new Error(T('انتهى وقت تنفيذ SQL (المهلة 5 ثوانٍ).', 'SQL execution timed out (5s limit).'))); }, 5000);
        function cleanup(){ clearTimeout(timer); window.removeEventListener('message', onMsg); }
        function onMsg(ev){
          if (!sqlSandboxFrame || ev.source !== sqlSandboxFrame.contentWindow) return;
          const d = ev.data || {};
          if (d.type === 'result') { cleanup(); resolve(d.payload); }
          if (d.type === 'error') { cleanup(); reject(new Error(d.message || 'SQL error')); }
        }
        window.addEventListener('message', onMsg);
        postToSqlSandbox({ type: 'run', code });
      });
      if (seq !== sqlRunSeq) return false;
      renderSqlResult(result || {});
      appendOutput('system', T('تم تنفيذ SQL داخل قاعدة بيانات تعليمية معزولة (لا تصل إلى بيانات المنصة).', 'SQL executed in an isolated educational database (no access to platform data).'));
      say(T('اكتمل تنفيذ SQL بنجاح', 'SQL executed successfully'), 'ok');
      pulse(runBtn, 'ok');
      return true;
    } catch (err) {
      if (timer) clearTimeout(timer);
      const msg = String(err && err.message || err);
      appendOutput('error', msg);
      appendOutput('system', T('تم الإبقاء على الكود كما هو. يمكنك تعديله ثم إعادة التشغيل.', 'Your code was kept. You can edit and run again.'));
      say(T('خطأ أثناء تنفيذ SQL', 'SQL execution error'), 'error');
      pulse(runBtn, 'fail');
      return false;
    }
  }

  function bindSqlUi() {
    const example = document.getElementById('pg-sql-example');
    const resetBtn = document.getElementById('pg-sql-reset');
    if (example && !example.dataset.bound) {
      example.dataset.bound = '1';
      example.addEventListener('change', () => {
        const v = example.value;
        if (!v || !SQL_EXAMPLES[v] || !adapter) return;
        if (isDirty() && !confirm(T('سيتم استبدال كود SQL الحالي بالمثال. هل تريد المتابعة؟', 'This will replace the current SQL code with the example. Continue?'))) { example.value = ''; return; }
        adapter.setValue(SQL_EXAMPLES[v]);
        saveDraftNow();
        clearSqlResult();
        clearOutputDom();
        say(T('تم تحميل مثال SQL.', 'SQL example loaded.'), 'ok');
        example.value = '';
      });
    }
    if (resetBtn && !resetBtn.dataset.bound) {
      resetBtn.dataset.bound = '1';
      resetBtn.addEventListener('click', () => { resetSqlDb(true); });
    }
  }


  async function runRemoteCode(type, code, runBtn) {
    const runnerUrl = String(window.CA_CONFIG?.codeRunnerUrl || window.CODE_RUNNER_URL || "").trim();
    saveDraftNow();
    if (!String(code || '').trim()) {
      appendOutput('error', T('اكتب الكود أولاً.', 'Write code first.'));
      say(T('لا يوجد كود', 'No code'), 'error');
      pulse(runBtn, 'fail');
      return false;
    }
    say(T('جارٍ تشغيل الكود...', 'Running code...'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(runnerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: type, code, stdin: String(document.getElementById('pg-stdin')?.value || '') }),
        signal: controller.signal
      });
      clearTimeout(timer);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = String(data.error || data.message || ('HTTP ' + res.status));
        let diagnosis = '';
        if (res.status === 404) diagnosis = T('التشخيص: Endpoint غير موجود/غير منشور (404). تأكد من نشر code-runner وصحة رابط codeRunnerUrl.', 'Diagnosis: endpoint not found/not deployed (404). Check code-runner deployment and codeRunnerUrl.');
        else if (res.status === 401 || res.status === 403) diagnosis = T('التشخيص: رفض وصول/مصادقة أو Origin غير مسموح (401/403). راجع ALLOWED_ORIGINS وإعدادات الدالة.', 'Diagnosis: auth/origin rejected (401/403). Check ALLOWED_ORIGINS and function settings.');
        else if (res.status === 429) diagnosis = T('التشخيص: تم تجاوز حد الطلبات (429).', 'Diagnosis: rate limit exceeded (429).');
        else if (res.status >= 500) diagnosis = T('التشخيص: خطأ من الدالة أو مزود التنفيذ (5xx).', 'Diagnosis: function/provider error (5xx).');
        else diagnosis = T('التشخيص: استجابة غير ناجحة من Endpoint.', 'Diagnosis: unsuccessful endpoint response.');
        appendOutput('error', T('HTTP ', 'HTTP ') + res.status + ' — ' + msg);
        appendOutput('system', diagnosis);
        if (data.detail) appendOutput('system', String(data.detail));
        appendOutput('system', T('تم الإبقاء على الكود كما هو.', 'Your code was kept.'));
        const timeout = res.status === 504 || !!data.timedOut;
        say(timeout ? T('انتهى وقت التنفيذ', 'Execution timed out') : (res.status === 429 ? T('تم تجاوز حد الطلبات', 'Rate limit exceeded') : T('تعذر الاتصال ببيئة التنفيذ', 'Could not reach execution environment')), 'error');
        pulse(runBtn, 'fail');
        return false;
      }
      const stdout = String(data.stdout || '');
      const stderr = String(data.stderr || '');
      if (stdout) appendOutput('log', stdout);
      if (stderr) appendOutput('error', stderr);
      if (!stdout && !stderr) appendOutput('system', T('اكتمل التنفيذ بدون مخرجات.', 'Execution finished with no output.'));
      const meta = [];
      if (data.durationMs != null) meta.push(data.durationMs + ' ms');
      if (data.exitCode != null) meta.push(T('رمز الخروج: ', 'Exit code: ') + data.exitCode);
      if (data.timedOut) meta.push(T('انتهت المهلة', 'Timed out'));
      if (meta.length) appendOutput('system', meta.join(' · '));
      const ok = !data.timedOut && !stderr && (data.exitCode === 0 || data.exitCode == null);
      say(data.timedOut ? T('انتهى وقت التنفيذ', 'Execution timed out') : (ok ? T('اكتمل التنفيذ بنجاح', 'Execution completed successfully') : T('انتهى التنفيذ مع أخطاء', 'Execution finished with errors')), data.timedOut ? 'error' : (ok ? 'ok' : 'error'));
      pulse(runBtn, ok ? 'ok' : 'fail');
      return true;
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err && err.name === 'AbortError';
      if (isAbort) {
        appendOutput('error', T('انتهى وقت التنفيذ قبل اكتمال الطلب.', 'Execution timed out before completion.'));
        appendOutput('system', T('التشخيص: timeout من الشبكة/الواجهة أو استغرق التنفيذ وقتًا أطول من الحد.', 'Diagnosis: network/UI timeout or execution exceeded limit.'));
      } else {
        appendOutput('error', T('تعذر الاتصال ببيئة التنفيذ: ', 'Could not reach execution environment: ') + String(err && err.message || err));
        appendOutput('system', T('التشخيص: فشل شبكة/CORS أو endpoint غير منشور/غير reachable. إذا كان endpoint منشورًا، تحقق من CORS و ALLOWED_ORIGINS واسم الدالة.', 'Diagnosis: network/CORS failure or endpoint not deployed/not reachable. If deployed, check CORS, ALLOWED_ORIGINS, and function name.'));
      }
      appendOutput('system', T('تم الإبقاء على الكود كما هو.', 'Your code was kept.'));
      say(isAbort ? T('انتهى وقت التنفيذ', 'Execution timed out') : T('تعذر الاتصال ببيئة التنفيذ', 'Could not reach execution environment'), 'error');
      pulse(runBtn, 'fail');
      return false;
    }
  }
  /* ----------------------------------------------------------------- running */
  function runCode() {
    if (!adapter) return false;
    clearRetry();
    stopRunner();
    clearOutputDom();
    say("");
    const runBtn = $("#run");
    const type = currentLang;
    if (isWebMode()) saveWebDraft(web.active); else saveDraftNow();

    // Web project (HTML/CSS/JS together) ? real browser preview in isolated iframe.
    if (isWebMode()) {
      showPanel("preview");
      const preview = $("#preview");
      const srcdoc = buildWebSrcdoc();
      lastWebSrcdoc = srcdoc;
      if (preview) {
        // allow-scripts for interactivity; NO allow-same-origin => opaque origin (no platform cookies/storage/Supabase access).
        preview.setAttribute("sandbox", "allow-scripts");
        preview.setAttribute("referrerpolicy", "no-referrer");
        try { preview.srcdoc = srcdoc; } catch { preview.setAttribute("srcdoc", srcdoc); }
      }
      previewConsoleVisible = false;
      updatePreviewConsoleUi();
      say(T("تم تحديث المعاينة (تعمل داخل iframe معزول)", "Preview updated (runs inside an isolated iframe)"), "ok");
      pulse(runBtn, "ok");
      return true;
    }

    const code = adapter.getValue();
    if (type === "sql") {
      showPanel("console");
      return runSqlCode();
    }
    if (type !== "javascript") {
      // Python/C++: configurable secure remote runner (server-side). No fake execution.
      const runnerUrl = String(window.CA_CONFIG?.codeRunnerUrl || window.CODE_RUNNER_URL || "").trim();
      if (runnerUrl) {
        showPanel("console");
        appendOutput("system", T("Endpoint مضبوط: ", "Configured endpoint: ") + runnerUrl);
        return runRemoteCode(type, code, runBtn);
      }
      showPanel("console");
      appendOutput("error", T("التشخيص: codeRunnerUrl غير مضبوط (فارغ) في js/config.js.", "Diagnosis: codeRunnerUrl is not configured (empty) in js/config.js."));
      appendOutput("system", T("السبب: الواجهة لا تعرف رابط Edge Function للتنفيذ، لذلك لا يتم إرسال أي طلب تشغيل.", "Cause: the frontend does not know the execution Edge Function URL, so no run request is sent."));
      appendOutput("system", T("الحل: انشر supabase/functions/code-runner ثم ضع رابط الدالة في js/config.js (codeRunnerUrl).", "Fix: deploy supabase/functions/code-runner then set its URL in js/config.js (codeRunnerUrl)."));
      say(T(`تشغيل ${LANG_LABEL[type] || type} غير متاح حالياً`, `Running ${LANG_LABEL[type] || type} is unavailable`), "error");
      pulse(runBtn, "fail");
      return false;
    }

    showPanel("console");
    const stdinEl = $("#pg-stdin");
    const stdin = stdinEl ? String(stdinEl.value || "") : "";
    const seq = ++runSeq;
    runnerReady = false;
    runnerDone = false;
    say(T("جارٍ التشغيل...", "Running?"));
    let frame;
    const pendingRun = { code, stdin };
    try {
      frame = document.createElement("iframe");
      frame.hidden = true;
      frame.className = "pg-runner";
      frame.setAttribute("aria-hidden", "true");
      frame.setAttribute("tabindex", "-1");
      frame.setAttribute("sandbox", "allow-scripts");
      frame.srcdoc = buildRunnerDoc();
      frame.onload = () => {
        // Sandbox will announce readiness via postMessage; run is sent once ready.
        // (Onload alone is not proof the sandbox script executed.)
      };
      runner = frame;
      runner._pendingRun = pendingRun;
      runner._runSeq = seq;
      document.body.append(frame);
    } catch (error) {
      handleRunnerMessage({ type: "sandbox-error", message: String(error && error.message || error) });
      return false;
    }
    initTimer = setTimeout(() => {
      initTimer = 0;
      if (seq !== runSeq || runnerDone) return;
      stopRunner();
      appendOutput("error", T("تعذر بدء بيئة التشغيل الآمنة (لم يصل رد من sandbox ضمن المهلة). سبب محتمل: المتصفح/الإضافة منع Worker داخل iframe المعزول.", "Could not start the safe execution environment (no response from the sandbox within the timeout). Possible cause: the browser/extension blocked the Worker inside the isolated iframe."));
      appendOutput("system", T("اضغط \"Run\" لإعادة المحاولة بدون إعادة تحميل الصفحة. كودك ما زال في المحرر.", "Press \"Run\" to retry without reloading the page. Your code is still in the editor."));
      say(T("فشل بدء بيئة التشغيل الآمنة — يمكنك إعادة المحاولة", "Sandbox failed to start ? you can retry"), "error");
      showRetry();
      pulse($("#run"), "fail");
    }, LIMITS.initTimeout);
    return true;
  }
  /* ----------------------------------------------------------------- drafts */
  function getDraft(lang) {
    const raw = lsGet(LS.draft + (lang || currentLang));
    return raw === null ? null : raw;
  }
  function clearDraft(lang) { lsRemove(LS.draft + (lang || currentLang)); }
  function saveDraftNow() {
    if (!adapter) return false;
    if (draftTimer) { clearTimeout(draftTimer); draftTimer = 0; }
    if (isWebMode()) {
      web[web.active] = adapter.getValue();
      lsSet(webDraftKey(web.active), web[web.active]);
      // Persist the selector mode (html/css) so web mode restores.
      lsSet(LS.lastLang, (currentLang === "css" ? "css" : "html"));
      return true;
    }
    const ok = lsSet(LS.draft + currentLang, adapter.getValue());
    lsSet(LS.lastLang, currentLang);
    return ok;
  }
  function scheduleDraftSave() {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(() => { draftTimer = 0; saveDraftNow(); }, 220);
  }
  function handleEditorChange() {
    scheduleDraftSave();
    if (findState.open && findState.query) refreshFindCount();
  }

  /* --------------------------------------------------------------- projects */
  function createLocalStore() {
    const KEY = LS.localProjects;
    function read() {
      try {
        const raw = lsGet(KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch { return []; }
    }
    function write(list) {
      if (!lsSet(KEY, JSON.stringify(list))) throw new Error("STORAGE_WRITE_FAILED");
    }
    function sorted(list) {
      return list.slice().sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")));
    }
    return {
      async list() { return sorted(read()); },
      async insert(row) {
        const list = read();
        const now = new Date().toISOString();
        const record = {
          id: "local-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
          name: String(row.name || ""), language: String(row.language || "javascript"), code: String(row.code || ""),
          created_at: now, updated_at: row.updated_at || now
        };
        list.push(record);
        write(list);
        return record;
      },
      async update(id, row) {
        const list = read();
        const idx = list.findIndex((p) => String(p.id) === String(id));
        if (idx === -1) throw new Error("NOT_FOUND");
        const next = Object.assign({}, list[idx], row, { id: list[idx].id, updated_at: row.updated_at || new Date().toISOString() });
        list[idx] = next;
        write(list);
        return next;
      },
      async remove(id) {
        write(read().filter((p) => String(p.id) !== String(id)));
        return true;
      }
    };
  }

  function createSupabaseStore(client) {
    return {
      async list() {
        const { data, error } = await client.from("student_projects").select("id,name,language,code").order("updated_at", { ascending: false });
        if (error) throw error;
        return data || [];
      },
      async insert(row) {
        const { data, error } = await client.from("student_projects").insert(row).select().single();
        if (error) throw error;
        return data;
      },
      async update(id, row) {
        const { data, error } = await client.from("student_projects").update(row).eq("id", id).select().single();
        if (error) throw error;
        return data;
      },
      async remove(id) {
        const { error } = await client.from("student_projects").delete().eq("id", id);
        if (error) throw error;
        return true;
      }
    };
  }

  function updateProjectsUi() {
    const sel = $("#projects");
    if (!sel) return;
    const options = [new Option(T("مشروع جديد", "New project"), "")];
    projects.forEach((project) => {
      options.push(new Option(project.name || T("بدون اسم", "Untitled"), String(project.id)));
    });
    sel.replaceChildren(...options);
    sel.value = current ? String(current.id) : "";
    const removeBtn = $("#remove");
    if (removeBtn) removeBtn.disabled = !current;
  }

  async function refreshProjects() {
    if (!store) { projects = []; updateProjectsUi(); return []; }
    try {
      const rows = await store.list();
      projects = Array.isArray(rows) ? rows : [];
      if (current) {
        const fresh = projects.find((p) => String(p.id) === String(current.id));
        if (fresh) current = fresh;
      }
      updateProjectsUi();
      return projects;
    } catch (error) {
      console.warn("Could not load projects", error);
      say(T("تعذر تحميل المشاريع", "Could not load projects"), "error");
      return null;
    }
  }

  function discardChanges() {
    if (!adapter) return true;
    if (adapter.getValue() === baseCode) return true;
    try {
      return !!window.confirm(T("توجد تغييرات غير محفوظة في المشروع الحالي. تجاهلها؟", "You have unsaved changes in this project. Discard them?"));
    } catch { return false; }
  }

  function updateLangUi() {
    const stdinWrap = $("#pg-stdin-wrap");
    if (stdinWrap) stdinWrap.hidden = currentLang !== "javascript";
    const sel = $("#language");
    if (sel && sel.value !== currentLang && LANGS.includes(currentLang)) sel.value = currentLang;
    updateWebTabsUi();
  }

  function load(project, typeOverride) {
    if (!adapter) return false;
    stopRunner();
    clearOutputDom();
    say("");
    const type = LANGS.includes(typeOverride)
      ? typeOverride
      : (project && LANGS.includes(project.language) ? project.language : currentLang);
    currentLang = type;
    current = project || null;
    const sel = $("#language");
    if (sel) sel.value = type;
    const nameEl = $("#name");
    if (nameEl) nameEl.value = project && project.name ? project.name : "";
    baseCode = project && project.code !== undefined && project.code !== null ? String(project.code) : SAMPLES[type];
    adapter.language(type);
    adapter.setValue(baseCode);
    updateLangUi();
    saveDraftNow();
    updateProjectsUi();
    closeFind();
    showPanel("console");
    return true;
  }

  function loadInitialCode() {
    loadWebDrafts();
    let type = lsGet(LS.lastLang);
    if (!LANGS.includes(type)) type = "javascript";
    currentLang = type;
    const sel = $("#language");
    if (sel) sel.value = type;

    const practice = ssGet("ca-practice");
    if (practice !== null) {
      const practiceLang = ssGet("ca-practice-lang");
      if (practiceLang && LANGS.includes(practiceLang)) {
        currentLang = practiceLang;
        if (sel) sel.value = practiceLang;
      }
      const code = practice;
      ssRemove("ca-practice");
      ssRemove("ca-practice-lang");
      current = null;
      if (isWebMode()) {
        web.active = currentLang;
        web[currentLang] = code;
        baseCode = WEB_DEFAULTS[currentLang] || SAMPLES[currentLang] || "";
        adapter.language(currentLang);
        adapter.setValue(code);
        saveWebDraft(currentLang);
      } else {
        baseCode = SAMPLES[currentLang];
        adapter.language(currentLang);
        adapter.setValue(code);
        saveDraftNow();
      }
      updateWebTabsUi();
      updateLangUi();
      updateProjectsUi();
      return;
    }

    current = null;
    if (isWebMode()) {
      web.active = currentLang;
      baseCode = WEB_DEFAULTS[currentLang] || SAMPLES[currentLang] || "";
      adapter.language(currentLang);
      adapter.setValue(web[currentLang] != null ? web[currentLang] : baseCode);
      saveWebDraft(currentLang);
    } else {
      baseCode = SAMPLES[currentLang];
      adapter.language(currentLang);
      const draft = getDraft(currentLang);
      adapter.setValue(draft !== null ? draft : baseCode);
      saveDraftNow();
    }
    updateWebTabsUi();
    updateLangUi();
    updateProjectsUi();
  }

  function changeLanguage(next) {
    if (!adapter || !LANGS.includes(next)) return false;
    // Save current state.
    if (isWebMode()) saveWebDraft(web.active); else saveDraftNow();
    stopRunner();
    clearOutputDom();
    say("");
    const prevWeb = isWebMode();
    current = null;
    const nameEl = $("#name");
    if (nameEl) nameEl.value = "";

    if (next === "html" || next === "css") {
      // Web project mode: HTML/CSS/JS tabs (single project).
      if (!prevWeb) loadWebDrafts();
      web.active = next;
      currentLang = next;
      const sel = $("#language");
      // Keep the selector on "html" for web mode to represent the project, unless css chosen.
      if (sel) sel.value = next;
      baseCode = WEB_DEFAULTS[next] || SAMPLES[next] || "";
      adapter.language(next);
      adapter.setValue(web[next] != null ? web[next] : baseCode);
      updateWebTabsUi();
      updateLangUi();
      updateProjectsUi();
      closeFind();
      showPanel("console");
      return true;
    }

    // Non-web language.
    web.active = "html";
    currentLang = next;
    const sel = $("#language");
    if (sel) sel.value = next;
    baseCode = SAMPLES[next];
    adapter.language(next);
    const draft = getDraft(next);
    adapter.setValue(draft !== null ? draft : baseCode);
    updateWebTabsUi();
    updateLangUi();
    saveDraftNow();
    updateProjectsUi();
    syncSqlUi();
    bindSqlUi();
    closeFind();
    showPanel("console");
    return true;
  }

  function resetCode() {
    if (!adapter) return false;
    if (!discardChanges()) return false;
    if (isWebMode()) {
      const tab = web.active;
      baseCode = WEB_DEFAULTS[tab] || "";
      web[tab] = baseCode;
      adapter.setValue(baseCode);
      saveWebDraft(tab);
      closeFind();
      say(T("تم إعادة ضبط الكود", "Code reset"), "ok");
      return true;
    }
    const base = current && String(current.language) === currentLang && current.code != null
      ? String(current.code)
      : SAMPLES[currentLang];
    baseCode = base;
    adapter.setValue(base);
    saveDraftNow();
    closeFind();
    say(T("تم إعادة ضبط الكود", "Code reset"), "ok");
    return true;
  }
  function selectProject(id) {
    if (!adapter) return false;
    const project = id ? projects.find((p) => String(p.id) === String(id)) || null : null;
    if (!discardChanges()) { updateProjectsUi(); return false; }
    if (!project) return load(null, currentLang);
    return load(project);
  }

  async function saveProject() {
    if (!adapter) return false;
    const nameEl = $("#name");
    const name = nameEl ? String(nameEl.value || "").trim() : "";
    if (!name) {
      say(T("اكتب اسم المشروع أولًا", "Name your project first"), "error");
      pulse(nameEl, "fail");
      try { nameEl.focus(); } catch { /* ignore */ }
      return false;
    }
    if (!store) { say(T("الحفظ غير متاح حاليًا", "Saving is unavailable right now"), "error"); return false; }
    const saveBtn = $("#save");
    const code = adapter.getValue();
    const payload = { name, language: currentLang, code };
    if (current) payload.updated_at = new Date().toISOString();
    setBusy(saveBtn, true);
    try {
      const row = current ? await store.update(current.id, payload) : await store.insert(payload);
      current = row && row.id !== undefined ? row : Object.assign({ id: "local-temp", name, language: currentLang, code }, payload);
      baseCode = code;
      saveDraftNow();
      say(projectMode === "local"
        ? T("تم الحفظ محليًا في هذا المتصفح", "Saved locally in this browser")
        : T("تم الحفظ", "Saved"), "ok");
      pulse(saveBtn, "ok");
      await refreshProjects();
      updateProjectsUi();
      return true;
    } catch (error) {
      console.warn("Could not save project", error);
      say(T("تعذر الحفظ. تحقق من الاتصال وحاول مرة أخرى.", "Could not save. Check your connection and try again."), "error");
      pulse(saveBtn, "fail");
      return false;
    } finally {
      setBusy(saveBtn, false);
    }
  }

  async function deleteProject() {
    if (!current || !store) return false;
    let confirmed = false;
    try { confirmed = !!window.confirm(T("حذف هذا المشروع؟", "Delete this project?")); } catch { confirmed = false; }
    if (!confirmed) return false;
    const removeBtn = $("#remove");
    setBusy(removeBtn, true);
    try {
      await store.remove(current.id);
      projects = projects.filter((p) => String(p.id) !== String(current.id));
      current = null;
      load(null, currentLang);
      say(T("تم حذف المشروع", "Project deleted"), "ok");
      pulse(removeBtn, "ok");
      await refreshProjects();
      return true;
    } catch (error) {
      console.warn("Could not delete project", error);
      say(T("تعذر حذف المشروع", "Could not delete the project"), "error");
      pulse(removeBtn, "fail");
      return false;
    } finally {
      setBusy(removeBtn, false);
      updateProjectsUi();
    }
  }

  /* ------------------------------------------------------------ copy / format */
  async function copyCode() {
    if (!adapter) return false;
    const text = adapter.getValue();
    const btn = $("#pg-copy");
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch { ok = false; }
    if (!ok) {
      try {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        helper.style.pointerEvents = "none";
        document.body.append(helper);
        helper.select();
        ok = typeof document.execCommand === "function" && !!document.execCommand("copy");
        helper.remove();
      } catch { ok = false; }
    }
    if (ok) { say(T("تم نسخ الكود", "Code copied"), "ok"); pulse(btn, "ok"); }
    else { say(T("تعذر النسخ من المتصفح", "Could not copy from the browser"), "error"); pulse(btn, "fail"); }
    return !!ok;
  }

  function formatCurrentCode() {
    if (!adapter) return false;
    const btn = $("#pg-format");
    try {
      const before = adapter.getValue();
      const formatted = formatCodeText(before, currentLang);
      if (formatted !== before) {
        const ta = adapter.textarea;
        const pos = ta ? ta.selectionStart : null;
        adapter.setValue(formatted);
        if (ta && pos != null) {
          const next = Math.min(pos, formatted.length);
          try { ta.setSelectionRange(next, next); } catch { /* ignore */ }
        }
        saveDraftNow();
      }
      say(T("تم تنسيق الكود", "Code formatted"), "ok");
      pulse(btn, "ok");
      if (findState.open && findState.query) refreshFindCount();
      return true;
    } catch (error) {
      console.warn("Format failed", error);
      say(T("تعذر تنسيق الكود", "Could not format the code"), "error");
      pulse(btn, "fail");
      return false;
    }
  }

  /* -------------------------------------------------------------------- font */
  function getFontSize() { return clampFont(lsGet(LS.font) == null ? LIMITS.fontSize : lsGet(LS.font)); }
  function setFontSize(px) {
    const size = clampFont(px);
    lsSet(LS.font, String(size));
    if (adapter) adapter.setFontSize(size);
    return size;
  }
  function zoomFont(delta) { return setFontSize(getFontSize() + Number(delta || 0)); }

  /* ------------------------------------------------------------------ height */
  function getHeight() {
    const editor = $("#editor");
    const raw = editor ? editor.style.getPropertyValue("--pg-height") : "";
    const n = parseInt(raw, 10);
    return Number.isFinite(n) ? n : LIMITS.height;
  }
  function applyHeight(px, persist) {
    const height = clampHeight(px);
    const editor = $("#editor");
    if (editor) editor.style.setProperty("--pg-height", height + "px");
    if (persist) lsSet(LS.height, String(height));
    if (adapter) adapter.layout();
    return height;
  }
  function setHeight(px) { return applyHeight(px, true); }

  function bindResize() {
    const handle = $("#pg-resize");
    const editor = $("#editor");
    if (!handle || !editor) return;
    const startDrag = (event) => {
      if (event.button != null && event.button !== 0) return;
      if (typeof event.preventDefault === "function") event.preventDefault();
      let startH = LIMITS.height;
      try {
        const rect = editor.getBoundingClientRect();
        if (rect && rect.height) startH = rect.height;
        else {
          const computed = parseFloat(window.getComputedStyle(editor).height);
          if (Number.isFinite(computed) && computed > 0) startH = computed;
          else startH = getHeight();
        }
      } catch { startH = getHeight(); }
      resizeDrag = { startY: Number(event.clientY) || 0, startH };
      handle.classList.add("is-dragging");
      try { if (handle.setPointerCapture && event.pointerId != null) handle.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    };
    const onMove = (event) => {
      if (!resizeDrag) return;
      const delta = (Number(event.clientY) || 0) - resizeDrag.startY;
      const base = resizeDrag.startH || LIMITS.height;
      applyHeight(base + delta, false);
    };
    const endDrag = () => {
      if (!resizeDrag) return;
      resizeDrag = null;
      handle.classList.remove("is-dragging");
      lsSet(LS.height, String(clampHeight(getHeight())));
      if (adapter) adapter.layout();
    };
    handle.addEventListener("pointerdown", startDrag);
    handle.addEventListener("mousedown", (event) => { if (!resizeDrag && !("PointerEvent" in window)) startDrag(event); });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    window.addEventListener("mousemove", (event) => { if (resizeDrag && !("PointerEvent" in window)) onMove(event); });
    window.addEventListener("mouseup", () => { if (resizeDrag && !("PointerEvent" in window)) endDrag(); });
    handle.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setHeight(getHeight() + (event.key === "ArrowDown" ? 24 : -24));
      }
    });
    handle.addEventListener("dblclick", () => {
      editor.style.removeProperty("--pg-height");
      lsRemove(LS.height);
      if (adapter) adapter.layout();
    });
  }

  /* -------------------------------------------------------------- fullscreen */
  function setFullscreen(force) {
    const app = $("#pg-app");
    if (!app) return false;
    isFullscreen = typeof force === "boolean" ? force : !isFullscreen;
    app.classList.toggle("is-fullscreen", isFullscreen);
    document.body.classList.toggle("pg-lock", isFullscreen);
    const btn = $("#pg-fullscreen");
    if (btn) {
      btn.setAttribute("aria-pressed", String(isFullscreen));
      btn.classList.toggle("is-active", isFullscreen);
    }
    if (adapter) adapter.layout();
    return isFullscreen;
  }

  /* ------------------------------------------------------------------- theme */
  function isLightTheme() { return document.body.classList.contains("light-theme"); }
  function applyTheme(light) {
    const isLight = !!light;
    document.body.classList.toggle("light-theme", isLight);
    lsSet(LS.theme, isLight ? "light" : "dark");
    if (adapter) adapter.setTheme(isLight);
    const btn = $("#pg-theme");
    if (btn) {
      btn.setAttribute("aria-pressed", String(isLight));
      btn.classList.toggle("is-active", isLight);
    }
  }
  function toggleTheme(force) {
    const next = typeof force === "boolean" ? force : !isLightTheme();
    applyTheme(next);
    return next;
  }

  /* -------------------------------------------------------------------- find */
  function updateFindCount() {
    const count = $("#pg-find-count");
    if (!count) return;
    const total = findState.matches.length;
    count.textContent = total ? `${Math.max(0, findState.index) + 1}/${total}` : "0/0";
  }
  function refreshFindCount() {
    const input = $("#pg-find-input");
    const query = input ? String(input.value || "") : "";
    findState.query = query;
    let matches = [];
    if (query && adapter) {
      try { matches = adapter.findMatches(query) || []; } catch { matches = []; }
    }
    findState.matches = matches;
    findState.index = matches.length ? 0 : -1;
    if (matches.length && adapter) {
      try { adapter.selectRange(matches[0].start, matches[0].end); } catch { /* ignore */ }
    }
    updateFindCount();
    return matches;
  }
  function stepFind(direction) {
    const matches = findState.matches;
    if (!matches.length) { refreshFindCount(); return false; }
    const total = matches.length;
    const dir = direction === -1 || direction === "prev" ? -1 : 1;
    const currentIndex = findState.index < 0 ? (dir === 1 ? -1 : 0) : findState.index;
    const next = ((currentIndex + dir) % total + total) % total;
    findState.index = next;
    if (adapter) {
      try { adapter.selectRange(matches[next].start, matches[next].end); } catch { /* ignore */ }
    }
    updateFindCount();
    return true;
  }
  function openFind(force) {
    const bar = $("#pg-find");
    const btn = $("#pg-search");
    const input = $("#pg-find-input");
    if (!bar) return false;
    const open = typeof force === "boolean" ? force : !findState.open;
    findState.open = open;
    bar.hidden = !open;
    if (btn) {
      btn.setAttribute("aria-pressed", String(open));
      btn.classList.toggle("is-active", open);
    }
    if (open) {
      if (input) {
        try { input.focus(); input.select(); } catch { /* ignore */ }
      }
      refreshFindCount();
    } else {
      if (input) {
        input.value = "";
      }
      findState.query = "";
      findState.matches = [];
      findState.index = -1;
      const count = $("#pg-find-count");
      if (count) count.textContent = "0/0";
    }
    return open;
  }
  function closeFind() {
    if (!findState.open) {
      const bar = $("#pg-find");
      if (bar) bar.hidden = true;
      return;
    }
    openFind(false);
  }
  function searchCode(query, direction) {
    if (!findState.open) openFind(true);
    const input = $("#pg-find-input");
    if (typeof query === "string" && input) input.value = query;
    const matches = refreshFindCount();
    if (matches.length && (direction === "next" || direction === 1 || direction === "prev" || direction === -1)) {
      stepFind(direction);
    }
    return { count: findState.matches.length, index: findState.index };
  }

  /* --------------------------------------------------------------- translation */
  function updateStatusLabel() {
    /* Status messages are short-lived; clearing avoids showing a stale language. */
    const status = $("#status");
    if (status && status.textContent) say("");
  }
  function applyTranslations() {
    const html = document.documentElement;
    html.lang = uiLang;
    html.dir = uiLang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-ar]").forEach((node) => {
      const text = uiLang === "ar" ? node.dataset.ar : node.dataset.en;
      if (text !== undefined && text !== null) node.textContent = text;
    });
    document.querySelectorAll("[data-aria-ar]").forEach((node) => {
      node.setAttribute("aria-label", uiLang === "ar" ? node.dataset.ariaAr : node.dataset.ariaEn);
    });
    document.querySelectorAll("[data-title-ar]").forEach((node) => {
      node.setAttribute("title", uiLang === "ar" ? node.dataset.titleAr : node.dataset.titleEn);
    });
    document.querySelectorAll("[data-ph-ar]").forEach((node) => {
      node.setAttribute("placeholder", uiLang === "ar" ? node.dataset.phAr : node.dataset.phEn);
    });
    const langBtn = $("#lang");
    if (langBtn) langBtn.textContent = T("EN", "AR");
    updateProjectsUi();
  }
  function toggleUiLang() {
    uiLang = uiLang === "ar" ? "en" : "ar";
    lsSet("ca-language", uiLang);
    updateStatusLabel();
    applyTranslations();
    if (adapter) adapter.layout();
    return uiLang;
  }

  /* ---------------------------------------------------------- Monaco upgrade */
  function attemptMonacoUpgrade() {
    if (typeof window.require !== "function") return;
    try {
      window.require.config({ paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs" } });
      window.require(["vs/editor/editor.main"], () => {
        try {
          const monaco = window.monaco;
          if (!monaco || !monaco.editor || !adapter || adapter.kind !== "fallback") return;
          const mount = $("#editor");
          if (!mount) return;
          const fallback = adapter;
          const previousCode = adapter.getValue();
          const fontSize = getFontSize();
          const light = isLightTheme();
          const host = document.createElement("div");
          host.className = "pg-monaco-host";
          host.dir = "ltr";
          try {
            mount.replaceChildren(host);
            const next = createMonacoEditor(monaco, host, {
              lang: currentLang, value: previousCode, light, fontSize, onChange: handleEditorChange
            });
            adapter = next;
            mount.classList.add("is-monaco");
            fallback.destroy();
            adapter.layout();
            if (findState.open && findState.query) refreshFindCount();
          } catch (error) {
            console.warn("Monaco failed to start, keeping the built-in editor", error);
            adapter = fallback;
            try { mount.replaceChildren(fallback.wrap); } catch { /* ignore */ }
          }
        } catch (error) { console.warn("Monaco upgrade failed", error); }
      }, () => { /* keep the built-in editor */ });
    } catch (error) { console.warn("Monaco loader unavailable", error); }
  }

  /* -------------------------------------------------------------------- bind */
  function bindControls() {
    const on = (selector, event, handler) => {
      const node = $(selector);
      if (node) node.addEventListener(event, handler);
    };
    on("#run", "click", () => { runCode(); });
    on("#clear", "click", () => {
      stopRunner();
      clearOutputDom();
      const preview = $("#preview");
      if (preview) {
        preview.hidden = true;
        try { preview.srcdoc = ""; } catch { /* ignore */ }
        preview.removeAttribute("srcdoc");
      }
      showPanel("console");
      say("");
    });
    on("#reset", "click", () => { resetCode(); });
    on("#expand", "click", () => {
      const editor = $("#editor");
      if (!editor) return;
      const expanded = editor.classList.toggle("tall");
      const btn = $("#expand");
      if (btn) {
        btn.setAttribute("aria-pressed", String(expanded));
        btn.classList.toggle("is-active", expanded);
      }
      if (adapter) adapter.layout();
    });
    on("#lang", "click", () => { toggleUiLang(); });
    on("#language", "change", (event) => {
      const next = event.target.value;
      if (!changeLanguage(next)) {
        const sel = $("#language");
        if (sel) sel.value = currentLang;
      }
    });
    on("#projects", "change", (event) => { selectProject(event.target.value); });
    // Web project tabs (HTML/CSS/JS)
    const tabBar = $("#pg-web-tabs");
    if (tabBar) {
      tabBar.addEventListener("click", (event) => {
        const btn = event.target && event.target.closest ? event.target.closest("[data-web-tab]") : null;
        if (!btn) return;
        const tab = btn.dataset.webTab;
        if (!tab || !WEB_TABS.includes(tab)) return;
        if (isWebMode()) {
          saveWebDraft(web.active);
          setWebTab(tab);
        } else {
          // If somehow visible, switch into web mode.
          changeLanguage(tab === "javascript" ? "html" : tab);
          setWebTab(tab);
        }
      });
    }
    on("#pg-preview-refresh", "click", () => { refreshPreview(); });
    on("#pg-preview-fullscreen", "click", () => { setPreviewFullscreen(); });
    on("#pg-preview-console", "click", () => {
      previewConsoleVisible = !previewConsoleVisible;
      // If user opens console before running, keep panel visible.
      const wrap = $("#pg-preview-wrap");
      if (wrap && wrap.hidden) showPanel("console");
      updatePreviewConsoleUi();
    });
    on("#pg-console-toggle", "click", () => {
      previewConsoleVisible = !previewConsoleVisible;
      updatePreviewConsoleUi();
    });
    on("#save", "click", () => { saveProject(); });
    on("#remove", "click", () => { deleteProject(); });
    on("#pg-format", "click", () => { formatCurrentCode(); });
    on("#pg-copy", "click", () => { copyCode(); });
    on("#pg-search", "click", () => { openFind(); });
    on("#pg-font-dec", "click", () => { zoomFont(-1); });
    on("#pg-font-inc", "click", () => { zoomFont(1); });
    on("#pg-theme", "click", () => { toggleTheme(); });
    on("#pg-fullscreen", "click", () => { setFullscreen(); });
    on("#pg-find-input", "input", () => { refreshFindCount(); });
    on("#pg-find-input", "keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); stepFind(event.shiftKey ? -1 : 1); }
      else if (event.key === "Escape") { event.preventDefault(); closeFind(); }
    });
    on("#pg-find-next", "click", () => { stepFind(1); });
    on("#pg-find-prev", "click", () => { stepFind(-1); });
    on("#pg-find-close", "click", () => { closeFind(); });
    if (adapter && adapter.textarea) {
      adapter.textarea.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && findState.open) closeFind();
      });
    }
    bindResize();
    window.addEventListener("keydown", (event) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && !event.altKey && (event.key === "f" || event.key === "F")) {
        event.preventDefault();
        openFind(true);
      } else if (mod && !event.altKey && (event.key === "s" || event.key === "S")) {
        event.preventDefault();
        saveProject();
      } else if (mod && event.key === "Enter") {
        const active = document.activeElement;
        if (!active || active.id !== "pg-stdin") { event.preventDefault(); runCode(); }
      } else if (event.key === "Escape") {
        if (findState.open) closeFind();
        else if (isFullscreen) setFullscreen(false);
        else {
          const pw = document.getElementById('pg-preview-wrap');
          if (pw && pw.classList.contains('is-fullscreen')) setPreviewFullscreen(false);
        }
      }
    });
    window.addEventListener("pagehide", () => { saveDraftNow(); stopRunner(); });
    window.addEventListener("beforeunload", () => { saveDraftNow(); });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveDraftNow();
    });
    window.addEventListener("message", (event) => {
      const data = event.data;
      // Runner (JS sandbox) messages
      if (runner && event.source === runner.contentWindow) {
        if (data && data.type === "capg" && data.payload) handleRunnerMessage(data.payload);
        return;
      }
      // Preview (web project) console bridge
      const preview = $("#preview");
      if (preview && event.source === preview.contentWindow && data && data.__ca_preview) {
        if (data.type === "console" && data.payload) {
          appendOutput(data.payload.level || "log", data.payload.text == null ? "" : data.payload.text);
          // Auto-show console on errors so the user sees them.
          if ((data.payload.level === "error" || data.payload.level === "warn") && isWebMode()) {
            previewConsoleVisible = true;
            updatePreviewConsoleUi();
          }
        }
      }
    });
  }

  /* ------------------------------------------------------------------- auth */
  function showProjectBar(show) {
    const bar = $("#projectBar");
    if (bar) bar.hidden = !show;
  }
  async function initProjectsAndAuth() {
    showProjectBar(true);
    let client = null;
    try {
      if (window.CodeAcademyService && typeof window.CodeAcademyService.getClient === "function") {
        client = window.CodeAcademyService.getClient();
      }
    } catch { client = null; }
    if (!client) {
      projectMode = "local";
      store = createLocalStore();
      await refreshProjects();
      return;
    }
    try {
      const session = window.CALegacy && typeof window.CALegacy.session === "function"
        ? await window.CALegacy.session(client)
        : null;
      if (!session) {
        store = null;
        try {
          if (typeof window.location.replace === "function") {
            const next = "playground.html" + (location.search || "") + (location.hash || "");
            window.location.replace("auth.html?next=" + encodeURIComponent(next));
          }
        } catch { /* ignore */ }
        return;
      }
    } catch (error) {
      console.warn("Session check failed", error);
      projectMode = "local";
      store = createLocalStore();
      say(T("تعذر التحقق من الجلسة؛ المشاريع محفوظة محليًا الآن.", "Could not verify your session; projects are saved locally now."), "error");
      await refreshProjects();
      return;
    }
    projectMode = "supabase";
    store = createSupabaseStore(client);
    await refreshProjects();
  }

  /* -------------------------------------------------------------------- init */
  async function init() {
    if (started) return readyPromise;
    started = true;
    try {
      applyTranslations();
      const light = lsGet(LS.theme) === "light";
      document.body.classList.toggle("light-theme", light);
      let type = lsGet(LS.lastLang);
      if (!LANGS.includes(type)) type = "javascript";
      const practice = ssGet("ca-practice");
      if (practice !== null) {
        const practiceLang = ssGet("ca-practice-lang");
        if (practiceLang && LANGS.includes(practiceLang)) type = practiceLang;
      }
      currentLang = type;
      const sel = $("#language");
      if (sel) sel.value = type;
      const mount = $("#editor");
      if (!mount) throw new Error("Playground editor container is missing");
      adapter = createFallbackEditor(mount, { lang: currentLang, onChange: handleEditorChange });
      adapter.setFontSize(getFontSize());
      const storedHeight = lsGet(LS.height);
      applyHeight(storedHeight != null ? storedHeight : LIMITS.height, false);
      loadInitialCode();
      applyTheme(light);
      bindControls();
      try { window.CALegacy?.onLeave?.(() => { saveDraftNow(); stopRunner(); }); } catch { /* ignore */ }
      attemptMonacoUpgrade();
    } catch (error) {
      console.error("Playground failed to start:", error);
      say(T("تعذر تشغيل المحرر. أعد تحميل الصفحة.", "Could not start the editor. Reload the page."), "error");
    }
    try { await initProjectsAndAuth(); } catch (error) { console.warn("Playground projects setup failed", error); }
    readyResolve(true);
    return true;
  }

  /* ------------------------------------------------------------- public API */
  window.CAPlayground = {
    whenReady: () => readyPromise,
    get code() { return adapter ? adapter.getValue() : ""; },
    setCode(value) {
      if (!adapter) return;
      adapter.setValue(value);
      saveDraftNow();
    },
    getLanguage: () => currentLang,
    setLanguage: (type) => changeLanguage(type),
    getEditorKind: () => (adapter ? adapter.kind : null),
    editorHandle: () => adapter,
    isDirty: () => !!(adapter && adapter.getValue() !== baseCode),
    getBaseCode: () => baseCode,
    getDraft, saveDraftNow, clearDraft,
    run: runCode,
    stop: stopRunner,
    clearOutput() {
      stopRunner();
      clearOutputDom();
      try { clearSqlResult(); } catch (_) {}
      showPanel("console");
      say("");
      const preview = $("#preview");
      if (preview) {
        preview.hidden = true;
        try { preview.srcdoc = ""; } catch { /* ignore */ }
        preview.removeAttribute("srcdoc");
      }
    },
    handleRunnerMessage,
    getRunnerFrame: () => runner,
    buildRunnerDoc,
    unavailableMessage,
    showPanel, appendOutput,
    formatCode: formatCurrentCode,
    copyCode,
    search: searchCode,
    toggleFind: openFind,
    closeFind,
    stepFind,
    setFontSize, zoomFont, getFontSize,
    setHeight, getHeight,
    toggleFullscreen: setFullscreen,
    isFullscreen: () => isFullscreen,
    toggleTheme, isLightTheme,
    saveProject, deleteProject, refreshProjects, selectProject, resetCode,
    getProjects: () => projects.slice(),
    getMode: () => projectMode,
    translate: applyTranslations,
    toggleLanguage: toggleUiLang,
    formatCodeText,
    highlightCode,
    _internals: { SAMPLES, LIMITS, LANGS, PAIRS }
  };

  async function bootPlayground(){ try { await init(); } finally { try { syncSqlUi(); bindSqlUi(); } catch (_) {} } }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { bootPlayground(); }, { once: true });
  } else {
    bootPlayground();
  }
})();
