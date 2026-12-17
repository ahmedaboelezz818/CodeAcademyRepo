/* Live code presentation engine (typing, syntax highlighting, line numbers).
   No external library, no eval and no innerHTML for user code.

   Features used by the lesson viewer and the course content:
   - character-by-character typing with a blinking cursor;
   - line-by-line reveal mode and an instant mode;
   - pause / resume / replay / show-all / adjustable speed;
   - one-shot auto start when the block scrolls into view (IntersectionObserver);
   - copy, and an optional "open in the safe code lab" action;
   - full prefers-reduced-motion support.

   Syntax highlighting is token based and every token is inserted with textContent, so a
   pasted code sample can never execute or inject markup. */
window.CA = window.CA || {};

CA.code = (() => {
  const T = (ar, en) => {
    try {
      if (window.CA && typeof window.CA.t === "function") return window.CA.t(ar, en);
    } catch { /* noop */ }
    return document.documentElement.lang === "en" ? en : ar;
  };

  const reduceMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  /* Student-facing preferences (shared across every lesson code block):
     - ca-code-typing: "off" shows code statically instead of auto-typing;
     - ca-code-speed: preferred typing speed multiplier. */
  const TYPING_KEY = "ca-code-typing";
  const SPEED_KEY = "ca-code-speed";
  const MAX_AUTO = 8000;
  const SPEEDS = [0.5, 1, 1.5, 2, 3];

  function storageGet(key) {
    try { return window.localStorage?.getItem(key) ?? null; } catch { return null; }
  }
  function storageSet(key, value) {
    try { window.localStorage?.setItem(key, value); } catch { /* storage disabled */ }
  }
  function typingEnabled() { return storageGet(TYPING_KEY) !== "off"; }
  function setTypingEnabled(enabled) { storageSet(TYPING_KEY, enabled ? "on" : "off"); }
  function preferredSpeed() {
    const value = Number(storageGet(SPEED_KEY));
    return SPEEDS.includes(value) ? value : 1;
  }
  function setPreferredSpeed(value) {
    if (SPEEDS.includes(value)) storageSet(SPEED_KEY, String(value));
  }

  const KEYWORDS = {
    javascript: "const let var function return if else for while do switch case break continue new class extends super this typeof instanceof in of try catch finally throw async await yield delete void static get set import from export default",
    typescript: "const let var function return if else for while do switch case break continue new class extends super this typeof instanceof in of try catch finally throw async await yield delete void static get set import from export default interface type enum implements public private protected readonly as keyof namespace declare",
    python: "def return if elif else for while in not and or is None True False class import from try except finally raise with as lambda yield global nonlocal pass break continue del assert async await",
    java: "public private protected class interface extends implements static final void int long double float boolean char String new return if else for while do switch case break continue try catch finally throw throws import package this super null true false abstract synchronized volatile transient native enum record",
    cpp: "int long short double float char bool void class struct union enum public private protected static const constexpr auto return if else for while do switch case break continue new delete try catch throw namespace using template typename virtual override final nullptr true false include define ifndef endif",
    c: "int long short double float char bool void struct union enum public private protected static const auto return if else for while do switch case break continue new delete try catch throw typedef sizeof include define ifndef endif NULL true false",
    csharp: "using namespace public private protected internal class interface struct enum static readonly const void int long double float decimal bool string var new return if else for foreach while do switch case break continue try catch finally throw async await override virtual abstract sealed record null true false",
    sql: "select from where insert into values update set delete create alter drop table join left right inner outer full on group by order having limit offset as and or not null is in like between distinct count sum avg min max case when then else end primary key foreign references index view begin commit rollback cascade exists",
    json: "true false null",
    bash: "if then else elif fi for while until do done case esac function echo export local readonly cd ls mkdir rm cp mv cat grep sed awk return exit",
    php: "function return if else elseif for foreach while do switch case break continue class extends implements public private protected static new echo print include require try catch finally throw use namespace as null true false",
    ruby: "def end if elsif else unless while until for in do class module begin rescue ensure raise return yield self nil true false and or not",
    go: "package import func return if else for range switch case break continue defer go chan map struct interface type var const nil true false",
    rust: "fn let mut return if else for while loop match struct enum impl trait pub use mod crate self super where async await move ref const static true false",
    kotlin: "fun val var return if else for while do when class object interface data sealed enum import package this super null true false override open private public protected internal companion",
    swift: "func let var return if else for while repeat switch case break continue class struct enum protocol extension import public private fileprivate internal static self nil true false guard"
  };

  const BOOL = new Set("true false null undefined none nil nullptr".split(" "));
  const LANG_META = {
    javascript: { label: "JavaScript", file: "main.js" },
    typescript: { label: "TypeScript", file: "main.ts" },
    html: { label: "HTML", file: "index.html" },
    css: { label: "CSS", file: "styles.css" },
    python: { label: "Python", file: "main.py" },
    java: { label: "Java", file: "Main.java" },
    cpp: { label: "C++", file: "main.cpp" },
    c: { label: "C", file: "main.c" },
    csharp: { label: "C#", file: "Program.cs" },
    sql: { label: "SQL", file: "query.sql" },
    json: { label: "JSON", file: "data.json" },
    bash: { label: "Bash", file: "script.sh" },
    php: { label: "PHP", file: "index.php" },
    ruby: { label: "Ruby", file: "main.rb" },
    go: { label: "Go", file: "main.go" },
    rust: { label: "Rust", file: "main.rs" },
    kotlin: { label: "Kotlin", file: "Main.kt" },
    swift: { label: "Swift", file: "main.swift" },
    text: { label: "Text", file: "snippet.txt" }
  };

  const ALIASES = {
    js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript", node: "javascript",
    ts: "typescript", tsx: "typescript",
    htm: "html", xml: "html", svg: "html", vue: "html",
    scss: "css", sass: "css", less: "css",
    py: "python", python3: "python",
    jvm: "java",
    "c++": "cpp", cxx: "cpp", cc: "cpp", hpp: "cpp", h: "c",
    "c#": "csharp", cs: "csharp", dotnet: "csharp",
    psql: "sql", postgres: "sql", mysql: "sql", sqlite: "sql",
    sh: "bash", shell: "bash", zsh: "bash", console: "bash",
    rb: "ruby", golang: "go", rs: "rust", kt: "kotlin", kts: "kotlin", swift5: "swift",
    plain: "text", txt: "text"
  };

  const EXT = {
    js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript",
    ts: "typescript", tsx: "typescript",
    html: "html", htm: "html", xml: "html", svg: "html", vue: "html",
    css: "css", scss: "css", sass: "css", less: "css",
    py: "python", java: "java", cpp: "cpp", cxx: "cpp", cc: "cpp", c: "c", h: "c", hpp: "cpp",
    cs: "csharp", sql: "sql", json: "json", sh: "bash", bash: "bash",
    php: "php", rb: "ruby", go: "go", rs: "rust", kt: "kotlin", kts: "kotlin", swift: "swift",
    txt: "text", md: "text"
  };

  const RUN_LANGUAGES = new Set(["javascript", "html", "css", "python", "cpp"]);
  let blockSeq = 0;

  const KW_SETS = {};
  for (const [key, value] of Object.entries(KEYWORDS)) {
    KW_SETS[key] = new Set(value.split(/\s+/).filter(Boolean));
  }

  /* ------------------------------------------------------------------ helpers */

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class" || key === "className") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "dataset") Object.assign(node.dataset, value);
      else if (key === "style" && typeof value === "object") Object.assign(node.style, value);
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value === true) node.setAttribute(key, "");
      else node.setAttribute(key, value);
    }
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false || child === "") continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  function normalizeLang(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (!raw) return "javascript";
    if (LANG_META[raw]) return raw;
    if (ALIASES[raw]) return ALIASES[raw];
    const dot = raw.lastIndexOf(".");
    if (dot >= 0) {
      const ext = raw.slice(dot + 1);
      if (EXT[ext]) return EXT[ext];
    }
    return "text";
  }

  function langLabel(lang) {
    return (LANG_META[normalizeLang(lang)] || LANG_META.text).label;
  }

  function defaultFile(lang) {
    return (LANG_META[normalizeLang(lang)] || LANG_META.text).file;
  }

  /* -------------------------------------------------------------- tokenizers */

  function pushToken(tokens, text, cls) {
    if (!text) return;
    tokens.push(cls ? { text, cls } : { text });
  }

  function lineCommentTokens(lang) {
    if (lang === "python" || lang === "ruby" || lang === "bash") return ["#"];
    if (lang === "php") return ["//", "#"];
    if (lang === "sql") return ["--"];
    if (lang === "json") return [];
    return ["//"];
  }

  function supportsBlockComments(lang) {
    return !["python", "ruby", "bash", "json"].includes(lang);
  }

  function tokenizeGeneric(text, lang, state) {
    const tokens = [];
    const keywords = KW_SETS[lang] || KW_SETS.javascript;
    const comments = lineCommentTokens(lang);
    const blockComments = supportsBlockComments(lang);
    const templates = lang === "javascript" || lang === "typescript";
    let i = 0;
    let block = !!state.block;

    while (i < text.length) {
      if (block) {
        const end = text.indexOf("*/", i);
        if (end === -1) {
          pushToken(tokens, text.slice(i), "com");
          i = text.length;
        } else {
          pushToken(tokens, text.slice(i, end + 2), "com");
          i = end + 2;
          block = false;
        }
        continue;
      }

      const ch = text[i];
      const rest = text.slice(i);

      if (/\s/.test(ch)) {
        const match = rest.match(/^\s+/);
        pushToken(tokens, match[0]);
        i += match[0].length;
        continue;
      }

      if (blockComments && rest.startsWith("/*")) {
        const end = text.indexOf("*/", i + 2);
        if (end === -1) {
          pushToken(tokens, text.slice(i), "com");
          i = text.length;
          block = true;
        } else {
          pushToken(tokens, text.slice(i, end + 2), "com");
          i = end + 2;
        }
        continue;
      }

      if (comments.some((marker) => rest.startsWith(marker))) {
        pushToken(tokens, text.slice(i), "com");
        i = text.length;
        continue;
      }

      if (ch === '"' || ch === "'" || (ch === "`" && templates)) {
        const triple = lang === "python" && (rest.startsWith('"""') || rest.startsWith("'''"));
        const quote = triple ? text.slice(i, i + 3) : ch;
        let j = i + quote.length;
        while (j < text.length) {
          if (!triple && text[j] === "\\") { j += 2; continue; }
          if (text.startsWith(quote, j)) { j += quote.length; break; }
          j += 1;
        }
        pushToken(tokens, text.slice(i, Math.min(j, text.length)), "str");
        i = Math.min(j, text.length);
        continue;
      }

      if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(text[i + 1] || ""))) {
        let j = i + 1;
        while (j < text.length && /[0-9a-fA-F._xX]/.test(text[j])) j += 1;
        if (text[j] === "e" || text[j] === "E") {
          j += 1;
          if (text[j] === "+" || text[j] === "-") j += 1;
          while (j < text.length && /[0-9]/.test(text[j])) j += 1;
        }
        if (/^[A-Za-z]/.test(text.slice(i, j))) {
          // "1st" / "3rd" should stay a plain word, not a number + word.
          while (j < text.length && /[A-Za-z]/.test(text[j])) j += 1;
        }
        pushToken(tokens, text.slice(i, j), "num");
        i = j;
        continue;
      }

      if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1;
        while (j < text.length && /[A-Za-z0-9_$]/.test(text[j])) j += 1;
        const word = text.slice(i, j);
        const lower = word.toLowerCase();
        let cls = "";
        if (keywords.has(word) || keywords.has(lower)) cls = "key";
        else if (BOOL.has(lower)) cls = "bool";
        else {
          let k = j;
          while (k < text.length && /\s/.test(text[k])) k += 1;
          if (text[k] === "(") cls = "fn";
        }
        pushToken(tokens, word, cls);
        i = j;
        continue;
      }

      const punct = rest.match(/^[{}()[\];,.<>+\-*/%=!&|?:~^@#]+/);
      if (punct) {
        pushToken(tokens, punct[0], "punct");
        i += punct[0].length;
        continue;
      }

      pushToken(tokens, ch);
      i += 1;
    }

    if (lang === "json") {
      for (let index = 0; index < tokens.length; index += 1) {
        if (tokens[index].cls !== "str") continue;
        let next = index + 1;
        while (next < tokens.length && !tokens[next].text.trim()) next += 1;
        if (next < tokens.length && tokens[next].text.trim() === ":") tokens[index].cls = "attr";
      }
    }

    state.block = block;
    return { tokens, state };
  }

  function tokenizeHtml(text, state) {
    const tokens = [];
    let i = 0;
    let block = !!state.block;

    while (i < text.length) {
      if (block) {
        const end = text.indexOf("-->", i);
        if (end === -1) {
          pushToken(tokens, text.slice(i), "com");
          i = text.length;
        } else {
          pushToken(tokens, text.slice(i, end + 3), "com");
          i = end + 3;
          block = false;
        }
        continue;
      }
      if (text.startsWith("<!--", i)) {
        const end = text.indexOf("-->", i + 4);
        if (end === -1) {
          pushToken(tokens, text.slice(i), "com");
          i = text.length;
          block = true;
        } else {
          pushToken(tokens, text.slice(i, end + 3), "com");
          i = end + 3;
        }
        continue;
      }
      if (text[i] === "<") {
        const rest = text.slice(i);
        const opening = rest.match(/^<\/?[A-Za-z][\w:-]*/);
        const special = rest.match(/^<[!?][^>]*>?/);
        if (opening) {
          const raw = opening[0];
          const lead = raw.startsWith("</") ? "</" : "<";
          pushToken(tokens, lead, "punct");
          pushToken(tokens, raw.slice(lead.length), "tag");
          i += raw.length;
          while (i < text.length && text[i] !== ">") {
            if (/\s/.test(text[i])) {
              const match = text.slice(i).match(/^\s+/);
              pushToken(tokens, match[0]);
              i += match[0].length;
              continue;
            }
            if (text[i] === '"' || text[i] === "'") {
              const quote = text[i];
              let j = i + 1;
              while (j < text.length && text[j] !== quote) j += 1;
              j = Math.min(text.length, j + 1);
              pushToken(tokens, text.slice(i, j), "str");
              i = j;
              continue;
            }
            if (text.startsWith("/>", i)) {
              pushToken(tokens, "/>", "punct");
              i += 2;
              break;
            }
            const attr = text.slice(i).match(/^[A-Za-z_:@][\w:.\-]*/);
            if (attr) {
              pushToken(tokens, attr[0], "attr");
              i += attr[0].length;
              continue;
            }
            pushToken(tokens, text[i], "punct");
            i += 1;
          }
          if (text[i] === ">") {
            pushToken(tokens, ">", "punct");
            i += 1;
          }
          continue;
        }
        if (special) {
          pushToken(tokens, special[0], "tag");
          i += special[0].length;
          continue;
        }
      }
      let j = text.indexOf("<", i);
      if (j === -1) j = text.length;
      pushToken(tokens, text.slice(i, j));
      i = j;
    }

    state.block = block;
    return { tokens, state };
  }

  function tokenizeCss(text, state) {
    const tokens = [];
    let i = 0;
    let block = !!state.block;

    while (i < text.length) {
      if (block) {
        const end = text.indexOf("*/", i);
        if (end === -1) {
          pushToken(tokens, text.slice(i), "com");
          i = text.length;
        } else {
          pushToken(tokens, text.slice(i, end + 2), "com");
          i = end + 2;
          block = false;
        }
        continue;
      }
      const ch = text[i];
      const rest = text.slice(i);

      if (/\s/.test(ch)) {
        const match = rest.match(/^\s+/);
        pushToken(tokens, match[0]);
        i += match[0].length;
        continue;
      }
      if (rest.startsWith("/*")) {
        const end = text.indexOf("*/", i + 2);
        if (end === -1) {
          pushToken(tokens, text.slice(i), "com");
          i = text.length;
          block = true;
        } else {
          pushToken(tokens, text.slice(i, end + 2), "com");
          i = end + 2;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < text.length && text[j] !== ch) {
          if (text[j] === "\\") j += 1;
          j += 1;
        }
        j = Math.min(text.length, j + 1);
        pushToken(tokens, text.slice(i, j), "str");
        i = j;
        continue;
      }
      if (ch === "@") {
        const match = rest.match(/^@[\w-]+/);
        pushToken(tokens, match[0], "key");
        i += match[0].length;
        continue;
      }
      if (ch === "#" || ch === ".") {
        const match = rest.match(/^[#.][\w-]+/);
        if (match) {
          pushToken(tokens, match[0], "tag");
          i += match[0].length;
          continue;
        }
      }
      if (ch === ":" && (text[i + 1] === ":" || /[A-Za-z-]/.test(text[i + 1] || ""))) {
        const match = rest.match(/^::?[\w-]+/);
        pushToken(tokens, match[0], "tag");
        i += match[0].length;
        continue;
      }
      if (/[A-Za-z-]/.test(ch)) {
        const match = rest.match(/^[A-Za-z-][\w-]*/);
        const word = match[0];
        const after = text.slice(i + word.length);
        let cls = "";
        if (/^\s*:/.test(after)) cls = "attr";
        else if (/^\s*[,{]/.test(after)) cls = "tag";
        else if (word === "important") cls = "key";
        pushToken(tokens, word, cls);
        i += word.length;
        continue;
      }
      if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(text[i + 1] || ""))) {
        const match = rest.match(/^\d*\.?\d+(?:[a-zA-Z%]+)?/);
        pushToken(tokens, match[0], "num");
        i += match[0].length;
        continue;
      }
      const punct = rest.match(/^[{}();,>+~*=/!]+/);
      if (punct) {
        pushToken(tokens, punct[0], "punct");
        i += punct[0].length;
        continue;
      }
      pushToken(tokens, ch);
      i += 1;
    }

    state.block = block;
    return { tokens, state };
  }

  function tokenizeLine(text, lang, state) {
    if (lang === "html") return tokenizeHtml(text, state);
    if (lang === "css") return tokenizeCss(text, state);
    return tokenizeGeneric(text, lang, state);
  }

  function appendTokens(node, tokens) {
    for (const token of tokens) {
      if (!token.text) continue;
      if (token.cls) node.append(el("span", { class: `tok-${token.cls}`, text: token.text }));
      else node.append(document.createTextNode(token.text));
    }
  }

  /* ------------------------------------------------------------------- block */

  function createBlock(options = {}) {
    const code = String(options.code ?? "").replace(/\r\n?/g, "\n");
    const lang = normalizeLang(options.lang || options.filename || "javascript");
    const lines = code.length ? code.split("\n") : [""];
    const longCode = code.length > MAX_AUTO;
    const animate = options.animate !== false && code.length > 0 && !longCode;
    const autoStart = options.autoStart !== false;
    const filename = String(options.filename || options.file || defaultFile(lang));
    const canRun = options.runnable === true && RUN_LANGUAGES.has(lang);
    const reduce = reduceMotion();
    const explanations = Array.isArray(options.lines) ? options.lines.map((line) => String(line ?? "")) : [];
    const expectedOutput = String(options.output ?? "").replace(/\r\n?/g, "\n").trim();
    const hasDetail = explanations.length > 0 || !!expectedOutput;
    blockSeq += 1;
    const detailId = `cw-detail-${blockSeq}`;
    let activeIndex = 0;

    let speed = Number(options.speed) > 0 ? Number(options.speed) : preferredSpeed();
    let mode = ["type", "line"].includes(options.mode) ? options.mode : "type";
    let blockState = { block: false };
    let lineIndex = 0;
    let col = 0;
    let lineNodes = [];
    let playing = false;
    let finished = false;
    let timer = 0;
    let observer = null;
    let destroyed = false;

    const gutter = el("div", { class: "cw-gutter", "aria-hidden": "true" });
    const codeEl = el("code", { class: "cw-code", dir: "ltr" });
    const pre = el("pre", { class: "cw-pre", dir: "ltr", tabindex: "0" }, codeEl);
    const scroller = el("div", { class: "cw-scroll" }, gutter, pre);
    const stateBadge = el("span", { class: "cw-state", role: "status", "aria-live": "polite" });

    const playBtn = el("button", {
      class: "cw-btn cw-play",
      type: "button",
      "aria-label": T("تشغيل الكتابة", "Play typing"),
      title: T("تشغيل / إيقاف", "Play / pause")
    }, icon("play"));
    const replayBtn = el("button", {
      class: "cw-btn",
      type: "button",
      "aria-label": T("إعادة تشغيل الكتابة", "Replay typing"),
      title: T("إعادة", "Replay")
    }, icon("replay"));
    const allBtn = el("button", {
      class: "cw-btn",
      type: "button",
      "aria-label": T("إظهار الكود كاملًا", "Show all code"),
      title: T("إظهار الكل", "Show all")
    }, icon("all"));
    const copyBtn = el("button", {
      class: "cw-btn",
      type: "button",
      "aria-label": T("نسخ الكود", "Copy code"),
      title: T("نسخ", "Copy")
    }, icon("copy"));
    const typingBtn = el("button", {
      class: "cw-btn cw-typing",
      type: "button",
      "aria-pressed": "true",
      "aria-label": T("إيقاف الكتابة التلقائية", "Turn off auto typing"),
      title: T("إيقاف الكتابة التلقائية", "Turn off auto typing")
    }, icon("typing"));

    const modeSelect = el("select", {
      class: "cw-select cw-mode",
      "aria-label": T("طريقة العرض", "Reveal mode")
    },
      new Option(T("كتابة", "Typing"), "type", false, mode === "type"),
      new Option(T("سطر بسطر", "Line by line"), "line", false, mode === "line"),
      new Option(T("فوري", "Instant"), "instant", false, false));

    const speedSelect = el("select", {
      class: "cw-select cw-speed",
      "aria-label": T("سرعة الكتابة", "Typing speed")
    }, SPEEDS.map((rate) => new Option(`${rate}×`, String(rate), false, rate === speed)));
    speedSelect.value = String(SPEEDS.includes(speed) ? speed : 1);

    const detailToggle = hasDetail ? el("button", {
      class: "cw-btn cw-detail-toggle",
      type: "button",
      "aria-expanded": "true",
      "aria-controls": detailId,
      "aria-label": T("إخفاء الشرح والناتج", "Hide explanation and output"),
      title: T("إخفاء الشرح والناتج", "Hide explanation and output")
    }, icon("info"), el("span", { class: "cw-toggle-label", text: T("إخفاء الشرح", "Hide details") })) : null;

    const tools = el("div", { class: "cw-tools", role: "group", "aria-label": T("أدوات الكود", "Code tools") },
      stateBadge,
      modeSelect,
      speedSelect,
      playBtn,
      replayBtn,
      allBtn,
      typingBtn,
      copyBtn,
      detailToggle,
      canRun ? el("button", {
        class: "cw-btn cw-run",
        type: "button",
        "aria-label": T("تشغيل في معمل الأكواد", "Run in code lab"),
        title: T("تشغيل في معمل آمن", "Run in the safe code lab")
      }, icon("run"), el("span", { text: T("تشغيل", "Run") })) : null);

    const head = el("div", { class: "cw-head" },
      el("div", { class: "cw-title" },
        el("span", { class: "cw-dots", "aria-hidden": "true" }, el("i"), el("i"), el("i")),
        el("span", { class: "cw-file", text: filename }),
        el("span", { class: "cw-lang", text: langLabel(lang) })),
      tools);

    const explainText = el("p", { class: "cw-explain-text" });
    const explainPanel = explanations.length
      ? el("section", { class: "cw-explain", "aria-live": "polite" },
          el("div", { class: "cw-detail-head" },
            el("span", { class: "cw-detail-title", text: T("شرح السطر", "Line explanation") }),
            el("span", { class: "cw-explain-num", text: "1" })),
          explainText)
      : null;
    const outputPanel = expectedOutput
      ? el("section", { class: "cw-output" },
          el("div", { class: "cw-detail-head" },
            el("span", { class: "cw-detail-title", text: T("الناتج المتوقع", "Expected output") })),
          el("pre", { class: "cw-output-pre", dir: "ltr" }, el("code", { text: expectedOutput })))
      : null;
    const detail = (explainPanel || outputPanel)
      ? el("div", { class: "cw-detail", id: detailId, hidden: false }, outputPanel, explainPanel)
      : null;

    const root = el("div", {
      class: "cw",
      "data-cw": "1",
      "data-lang": lang,
      "aria-label": `${filename} — ${langLabel(lang)}`
    }, head, scroller, detail);

    function setDetailOpen(open) {
      if (!detail || !detailToggle) return;
      detail.hidden = !open;
      root.classList.toggle("is-detail-collapsed", !open);
      detailToggle.setAttribute("aria-expanded", open ? "true" : "false");
      const label = open ? T("إخفاء الشرح", "Hide details") : T("عرض الشرح", "Show details");
      detailToggle.setAttribute("aria-label", label);
      detailToggle.title = label;
      const textNode = detailToggle.querySelector(".cw-toggle-label");
      if (textNode) textNode.textContent = label;
      detailToggle.classList.toggle("is-off", !open);
    }
    if (detailToggle) detailToggle.addEventListener("click", () => {
      setDetailOpen(!!detail?.hidden);
    });

    /* ------------------------------------------------------------- rendering */

    function addLine(index) {
      const line = el("span", { class: "cw-line", "data-line": String(index + 1) });
      const number = el("span", { class: "cw-num", text: String(index + 1) });
      lineNodes[index] = line;
      codeEl.append(line);
      gutter.append(number);
      // Light entrance effect for newly revealed lines.
      line.classList.add("is-new");
      line.addEventListener("animationend", () => line.classList.remove("is-new"), { once: true });
      line.addEventListener("click", () => setActive(index));
      return line;
    }

    function renderLine(index, partial) {
      const line = lineNodes[index];
      if (!line) return;
      const text = lines[index] || "";
      const visible = partial ? text.slice(0, col) : text;
      const state = { block: blockState.block };
      const result = tokenizeLine(visible, lang, state);
      line.replaceChildren();
      appendTokens(line, result.tokens);
      if (partial) line.append(el("span", { class: "cw-cursor", "aria-hidden": "true" }));
      if (!partial) blockState = result.state;
    }

    function renderAll() {
      codeEl.replaceChildren();
      gutter.replaceChildren();
      lineNodes = [];
      const state = { block: false };
      for (let index = 0; index < lines.length; index += 1) {
        addLine(index);
        const line = lineNodes[index];
        const result = tokenizeLine(lines[index] || "", lang, state);
        line.replaceChildren();
        appendTokens(line, result.tokens);
        line.classList.remove("is-new");
      }
      setActive(activeIndex);
    }

    function setActive(index) {
      if (!lines.length) return;
      const next = Math.max(0, Math.min(lines.length - 1, Number(index) || 0));
      activeIndex = next;
      lineNodes.forEach((node, i) => node?.classList.toggle("is-active", i === next));
      if (explainPanel) {
        explainText.textContent = explanations[next] || T("لا يوجد شرح لهذا السطر.", "No explanation for this line.");
        const badge = explainPanel.querySelector(".cw-explain-num");
        if (badge) badge.textContent = String(next + 1);
      }
    }

    function setState(text, tone) {
      stateBadge.textContent = text;
      stateBadge.dataset.tone = tone || "";
    }

    function setPlayIcon(isPlaying) {
      playBtn.replaceChildren(icon(isPlaying ? "pause" : "play"));
      playBtn.setAttribute("aria-label", isPlaying ? T("إيقاف الكتابة", "Pause typing") : T("تشغيل الكتابة", "Play typing"));
    }

    function syncTypingButton() {
      const on = typingEnabled();
      typingBtn.setAttribute("aria-pressed", on ? "true" : "false");
      typingBtn.classList.toggle("is-off", !on);
      const label = on ? T("إيقاف الكتابة التلقائية", "Turn off auto typing") : T("تشغيل الكتابة التلقائية", "Turn on auto typing");
      typingBtn.setAttribute("aria-label", label);
      typingBtn.title = label;
    }

    function clearTimer() {
      clearTimeout(timer);
      timer = 0;
    }

    function scrollActive() {
      const line = lineNodes[lineIndex];
      if (!line || !scroller.isConnected) return;
      requestAnimationFrame(() => {
        if (!line.isConnected) return;
        const top = line.offsetTop;
        const height = line.offsetHeight || 20;
        if (top < scroller.scrollTop || top + height + 8 > scroller.scrollTop + scroller.clientHeight) {
          scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2 + height);
        }
      });
    }

    function resetState() {
      clearTimer();
      observer?.disconnect();
      observer = null;
      codeEl.replaceChildren();
      gutter.replaceChildren();
      lineNodes = [];
      blockState = { block: false };
      lineIndex = 0;
      col = 0;
      playing = false;
      finished = false;
      setPlayIcon(false);
      if (lines.length) addLine(0);
      scroller.scrollTop = 0;
      setActive(0);
      setState(T("جاهز", "Ready"), "ready");
    }

    function delayForTyping() {
      return Math.max(4, Math.round(16 / speed));
    }

    function charStep(text) {
      const base = Math.max(1, Math.round(speed));
      if (text.length > 120) return Math.max(base, Math.ceil(text.length / 55));
      const char = text[col] || "";
      if (char === " " || char === "\t") return base + 1;
      return base;
    }

    function finish() {
      clearTimer();
      playing = false;
      finished = true;
      renderAll();
      setPlayIcon(false);
      setState(T("مكتمل", "Complete"), "done");
    }

    function completeLine() {
      renderLine(lineIndex, false);
      lineIndex += 1;
      col = 0;
      if (lineIndex >= lines.length) {
        finish();
        return;
      }
      addLine(lineIndex);
      setActive(lineIndex);
      scrollActive();
      timer = setTimeout(tick, Math.max(25, Math.round((mode === "line" ? 100 : 80) / speed)));
    }

    function tick() {
      if (!playing || destroyed) return;
      if (!root.isConnected) {
        playing = false;
        clearTimer();
        return;
      }
      if (lineIndex >= lines.length) {
        finish();
        return;
      }
      const text = lines[lineIndex] || "";
      if (mode === "line") col = text.length;
      else col = Math.min(text.length, col + charStep(text));
      renderLine(lineIndex, true);
      setActive(lineIndex);
      if (col >= text.length) {
        completeLine();
        return;
      }
      timer = setTimeout(tick, delayForTyping());
    }

    function play() {
      if (destroyed) return;
      if (finished) {
        resetState();
      }
      if (reduce) {
        finish();
        return;
      }
      if (!lineNodes.length) {
        resetState();
      }
      playing = true;
      observer?.disconnect();
      observer = null;
      setPlayIcon(true);
      setState(T("يكتب…", "Typing…"), "typing");
      clearTimer();
      timer = setTimeout(tick, 30);
    }

    function pause() {
      if (!playing) return;
      playing = false;
      clearTimer();
      setPlayIcon(false);
      setState(T("متوقف", "Paused"), "paused");
    }

    function replay() {
      if (destroyed) return;
      resetState();
      if (!animate || reduce) {
        finish();
        return;
      }
      play();
    }

    function showAll() {
      if (destroyed) return;
      clearTimer();
      observer?.disconnect();
      observer = null;
      playing = false;
      finished = true;
      lineIndex = lines.length;
      col = 0;
      renderAll();
      setPlayIcon(false);
      setState(T("مكتمل", "Complete"), "done");
    }

    async function copyCode() {
      try {
        if (window.CA?.util?.copy) await window.CA.util.copy(code);
        else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
        else {
          const area = el("textarea", { style: { position: "fixed", opacity: "0" } });
          area.value = code;
          document.body.append(area);
          area.select();
          const ok = document.execCommand("copy");
          area.remove();
          if (!ok) throw new Error("copy failed");
        }
        copyBtn.classList.add("is-ok");
        setTimeout(() => copyBtn.classList.remove("is-ok"), 900);
        if (window.CA?.ui?.toast) CA.ui.toast(T("تم نسخ الكود", "Code copied"));
      } catch {
        copyBtn.classList.add("is-fail");
        setTimeout(() => copyBtn.classList.remove("is-fail"), 900);
        if (window.CA?.ui?.toast) CA.ui.toast(T("تعذر النسخ", "Could not copy"), "error");
      }
    }

    function runCode() {
      if (typeof options.onRun === "function") {
        options.onRun({ code, lang });
        return;
      }
      try {
        sessionStorage.setItem("ca-practice", code);
        sessionStorage.setItem("ca-practice-lang", lang);
      } catch { /* storage may be disabled */ }
      location.href = "playground.html";
    }

    playBtn.addEventListener("click", () => {
      if (playing) pause();
      else if (finished) replay();
      else play();
    });
    replayBtn.addEventListener("click", replay);
    allBtn.addEventListener("click", showAll);
    copyBtn.addEventListener("click", copyCode);
    typingBtn.addEventListener("click", () => {
      const next = !typingEnabled();
      setTypingEnabled(next);
      document.querySelectorAll("[data-cw]").forEach((node) => {
        const ctrl = node._cw;
        if (!ctrl) return;
        if (!next) ctrl.showAll();
        ctrl.syncTyping();
      });
      if (window.CA?.ui?.toast) {
        CA.ui.toast(next
          ? T("تم تشغيل الكتابة التلقائية", "Auto typing enabled")
          : T("تم إيقاف الكتابة التلقائية وعرض الكود كاملًا", "Auto typing disabled — showing full code"));
      }
    });
    tools.querySelector(".cw-run")?.addEventListener("click", runCode);
    modeSelect.addEventListener("change", () => {
      if (modeSelect.value === "instant") {
        showAll();
        return;
      }
      mode = modeSelect.value === "line" ? "line" : "type";
      replay();
    });
    speedSelect.addEventListener("change", () => {
      const next = Number(speedSelect.value);
      if (Number.isFinite(next) && next > 0) {
        speed = next;
        setPreferredSpeed(next);
      }
    });
    syncTypingButton();

    // Auto start exactly once when the example enters the viewport. Scrolling back
    // never restarts the animation; the observer is disconnected after the first hit.
    if (!animate || reduce || !typingEnabled()) {
      showAll();
      if (longCode) setState(T("عرض كامل (كود طويل)", "Full view (long code)"), "done");
    } else if (autoStart) {
      resetState();
      if ("IntersectionObserver" in window) {
        observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer?.disconnect();
            observer = null;
            if (!typingEnabled()) showAll();
            else if (!playing && !finished) play();
          }
        }, { threshold: 0.2 });
        observer.observe(root);
      } else {
        play();
      }
    } else {
      resetState();
      renderLine(0, true);
    }

    root._cw = {
      play,
      pause,
      replay,
      showAll,
      syncTyping: syncTypingButton,
      destroy() {
        destroyed = true;
        playing = false;
        clearTimer();
        observer?.disconnect();
        observer = null;
        setPlayIcon(false);
      },
      get playing() { return playing; },
      get finished() { return finished; },
      get speed() { return speed; },
      get mode() { return mode; }
    };
    return root;
  }

  /* ------------------------------------------------------------------- icons */

  const PATHS = {
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    replay: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    all: '<polyline points="4 17 10 11 4 5"/><polyline points="12 17 18 11 12 5"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    run: '<polygon points="5 3 19 12 5 21 5 3"/>',
    typing: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
  };

  function icon(name) {
    const span = el("span", { class: "cw-ico", "aria-hidden": "true" });
    span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${PATHS[name] || PATHS.play}</svg>`;
    return span;
  }

  return {
    createBlock,
    normalizeLang,
    langLabel,
    defaultFile,
    runLanguages: [...RUN_LANGUAGES],
    tokenizeLine: (text, lang) => tokenizeLine(String(text || ""), normalizeLang(lang), { block: false }).tokens
  };
})();
