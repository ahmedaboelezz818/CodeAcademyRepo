/* ============================================================
   CODEVERSE — Code Academy immersive layer.
   Adds (without touching existing motion/design):
   - CA Assistant (rule-based helper interface; no fake AI claims)
   - Learning World Map page (#/world) built from the curriculum data
   - Daily Missions page (#/daily)
   - Dashboard extensions (System Status + widgets)
   - Developer Identity card + customization (saved, no fake rewards)
   - Sidebar navigation entries for the Codeverse world
   ============================================================ */
window.CA = window.CA || {};

(function () {
  "use strict";

  function esc(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function $(sel, root) { return (root || document).querySelector(sel); }

  /* ------------------------------------------------------------ CA Assistant */
  function ensureCA() {
    if (document.getElementById("cv-ca-fab")) return;
    const btn = document.createElement("button");
    btn.id = "cv-ca-fab";
    btn.className = "cv-ca-fab";
    btn.title = "CA Assistant";
    btn.setAttribute("aria-label", "CA Assistant");
    btn.setAttribute("aria-expanded", "false");
    btn.textContent = "🤖";
    btn.addEventListener("click", function () {
      const panel = document.getElementById("cv-ca-panel");
      if (!panel) return;
      panel.hidden = !panel.hidden;
      btn.setAttribute("aria-expanded", String(!panel.hidden));
    });
    document.body.appendChild(btn);

    const panel = document.createElement("div");
    panel.id = "cv-ca-panel";
    panel.className = "cv-ca-panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "CA Assistant");
    const head = document.createElement("div");
    head.className = "cv-ca-head";
    const headTitle = document.createElement("strong");
    headTitle.textContent = "CA Assistant";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "cv-muted";
    close.textContent = "✕";
    close.addEventListener("click", function () { panel.hidden = true; btn.setAttribute("aria-expanded", "false"); });
    head.appendChild(headTitle);
    head.appendChild(close);
    panel.appendChild(head);

    const body = document.createElement("div");
    body.className = "cv-ca-body";
    body.appendChild(message("bot", "AI integration is not configured. This is a rule-based assistant that gives gradual hints only."));
    panel.appendChild(body);

    const form = document.createElement("form");
    form.className = "cv-ca-form";
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Ask about a concept, error, or hint…";
    input.setAttribute("aria-label", "Message CA Assistant");
    const send = document.createElement("button");
    send.type = "button";
    send.textContent = "Send";
    form.appendChild(input);
    form.appendChild(send);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      body.appendChild(message("user", q));
      input.value = "";
      setTimeout(function () {
        body.appendChild(message("bot", answerQuestion(q)));
        body.scrollTop = body.scrollHeight;
      }, 350);
    });
    panel.appendChild(form);
    document.body.appendChild(panel);
  }

  function message(role, text) {
    const node = document.createElement("div");
    node.className = "cv-ca-msg " + role;
    node.textContent = text;
    return node;
  }

  function answerQuestion(question) {
    const q = question.toLowerCase();
    if (/error|خطأ|wrong|bug|fail/.test(q)) {
      return "If code fails, first read the Console/Output. Then check the line number, the expected input, and retry. I can explain the cause step by step once you paste the code or the error text.";
    }
    if (/hint|help|stuck|where (do|to) (i|start)/.test(q)) {
      return "Hint: re-read the lesson objectives, try the interactive example, then attempt the challenge. I will not give the answer directly.";
    }
    if (/explain|شرح|what is|what does|how/.test(q)) {
      return "I can explain a concept step by step: (1) the idea, (2) a small example from the lesson, (3) a check question. Which concept do you want?";
    }
    if (/quiz/.test(q)) {
      return "Quizzes stay inside the lesson. Complete the lesson quiz to record your attempt through the real data layer.";
    }
    if (/code|output/.test(q)) {
      return "I cannot run code unless a secure Code Runner is configured. Paste the code and I will explain its structure line by line without claiming it was executed.";
    }
    if (/mission|xp|reward/.test(q)) {
      return "Missions and XP come from the data layer. I can show the current Daily Missions page and the World Map status, but I do not invent rewards.";
    }
    return "Please ask about a concept, an error, a hint, a lesson, a mission, or XP. I will give gradual hints only.";
  }

  /* ------------------------------------------------------------ data helpers */
  function rankForXp(xp) {
    const ranks = [
      { min: 0, name: "Code Rookie" },
      { min: 300, name: "Junior Developer" },
      { min: 800, name: "Code Explorer" },
      { min: 1500, name: "Problem Solver" },
      { min: 3000, name: "Advanced Developer" },
      { min: 6000, name: "Code Master" },
      { min: 10000, name: "Elite Architect" }
    ];
    let name = ranks[0].name;
    ranks.forEach((r) => { if (xp >= r.min) name = r.name; });
    return name;
  }

  async function safeApi(fn) {
    try {
      if (typeof CA.api !== "undefined" && CA.api && typeof fn === "function") return await fn();
    } catch (error) { /* data layer unavailable */ }
    return null;
  }

  /* ------------------------------------------------------------ world map data */
  function zoneForUnitTitle(title) {
    const s = String(title || "");
    if (/متغير|variables/i.test(s)) return { en: "Variables Zone", icon: "{}" };
    if (/شرط|condition/i.test(s)) return { en: "Conditions Zone", icon: "?" };
    if (/حلقة|تكرار|loops|iteration/i.test(s)) return { en: "Loops Zone", icon: "↻" };
    if (/دال|function|procedur/i.test(s)) return { en: "Functions Zone", icon: "ƒ" };
    if (/خوارزم|algorithm/i.test(s)) return { en: "Algorithms Zone", icon: "⌬" };
    if (/هيكل|بنية|structure|بيانات|data structure/i.test(s)) return { en: "Data Structures Zone", icon: "▦" };
    if (/ذكاء|تحليل|ai|machine learning/i.test(s)) return { en: "AI Zone", icon: "◈" };
    return { en: "Programming Zone", icon: "</>" };
  }

  function getCurriculumUnits() {
    const units = (window.CA_CURRICULUM && Array.isArray(window.CA_CURRICULUM.units)) ? window.CA_CURRICULUM.units : [];
    return units.map(function (u, i) {
      const lessons = Array.isArray(u.lessons) ? u.lessons : [];
      return {
        index: i,
        id: u.id || ("unit-" + (i + 1)),
        num: u.num || (i + 1),
        title: u.title || ("Unit " + (i + 1)),
        desc: (u.lessons && u.lessons[0] && u.lessons[0].title) ? u.lessons[0].title : "",
        lessons: lessons.map(function (l, li) {
          return { id: l.id, num: l.num || (li + 1), title: l.title || ("Lesson " + (li + 1)), minutes: l.minutes || 0 };
        })
      };
    });
  }

  async function loadWorldCourse() {
    // Use real course data when available; fallback to curriculum-only mode.
    try {
      if (!CA.api) return null;
      if (typeof CA.api.listCourses === "function") {
        const courses = await CA.api.listCourses({});
        
        const list = Array.isArray(courses) ? courses : (courses && Array.isArray(courses.items) ? courses.items : []);
        const pick = list.find(function (c) { return c && c.enrolled; }) || list.find(function (c) { return c && c.published; }) || list[0];
        if (pick && pick.id && typeof CA.api.getCourse === "function") {
          const full = await CA.api.getCourse(pick.id);
          
          if (full) {
            // Demo API exposes computed lesson state in `instructions`; live API
            // may expose the same shape directly in `modules`. Prefer whichever
            // carries the per-lesson state so stations never show stale locks.
            const computed = Array.isArray(full.instructions) ? full.instructions : null;
            const raw = Array.isArray(full.modules) ? full.modules : null;
            const modules = computed || raw;
            if (modules && modules.length) return { ...full, modules };
          }
        }
      }
    } catch (e) { /* fallback below */ }
    return null;
  }

  function flattenCourseLessons(course) {
    const map = new Map();
    if (!course || !Array.isArray(course.modules)) return map;
    course.modules.forEach(function (m, mi) {
      const lessons = Array.isArray(m.lessons) ? m.lessons : [];
      lessons.forEach(function (l, li) {
        if (!l || !l.id) return;
        map.set(l.id, {
          id: l.id,
          title: l.title || "",
          done: !!l.done,
          unlocked: !!l.unlocked,
          status: l.status || (l.done ? "completed" : (l.unlocked ? "available" : "locked")),
          hasQuiz: !!l.hasQuiz,
          quizPassed: l.quizPassed === true,
          duration: l.duration || 0,
          moduleIndex: mi,
          lessonIndex: li
        });
      });
    });
    return map;
  }

  function buildWorldModel(curriculumUnits, course, dashboard) {
    const lessonMap = flattenCourseLessons(course);
    const dashStats = (dashboard && dashboard.stats) || {};
    let fallbackCompleted = Number(dashStats.lessons) || 0;
    let fallbackCursor = 0;

    const units = curriculumUnits.map(function (unit, i) {
      const lessons = unit.lessons.map(function (l, li) {
        const real = lessonMap.get(l.id);
        let done = false, unlocked = false, status = "locked", hasQuiz = false, quizPassed = null;
        if (real) {
          done = !!real.done;
          unlocked = !!real.unlocked;
          status = real.status || (done ? "completed" : (unlocked ? "available" : "locked"));
          hasQuiz = !!real.hasQuiz;
          quizPassed = real.quizPassed;
        } else {
          // Fallback: sequential by total completed lessons count (real dashboard stat, coarse).
          done = fallbackCursor < fallbackCompleted;
          unlocked = done || fallbackCursor === fallbackCompleted;
          status = done ? "completed" : (unlocked ? "available" : "locked");
          fallbackCursor += 1;
        }
        return {
          id: l.id,
          num: l.num || (li + 1),
          title: l.title,
          minutes: l.minutes || 0,
          done: done,
          unlocked: unlocked,
          status: status,
          hasQuiz: hasQuiz,
          quizPassed: quizPassed
        };
      });
      const doneCount = lessons.filter(function (l) { return l.done; }).length;
      const total = lessons.length;
      const progress = total ? Math.round((doneCount / total) * 100) : 0;
      const allDone = total > 0 && doneCount === total;
      const anyDone = doneCount > 0;
      const anyUnlocked = lessons.some(function (l) { return l.unlocked && !l.done; });
      const firstUnlocked = lessons.find(function (l) { return l.unlocked && !l.done; }) || lessons.find(function (l) { return l.unlocked; }) || null;
      let state = "locked";
      if (allDone) state = "completed";
      else if (anyDone || anyUnlocked) state = "current";
      else if (i === 0) state = "available";
      // if previous unit complete but no lesson marked unlocked by coarse fallback, mark available
      if (state === "locked" && i > 0) {
        // leave locked; real unlock rules come from lesson data
      }
      const meta = zoneForUnitTitle(unit.title);
      return {
        index: i,
        id: unit.id,
        num: unit.num || (i + 1),
        title: unit.title,
        desc: unit.desc || "",
        zoneName: meta.en,
        icon: meta.icon,
        lessons: lessons,
        doneCount: doneCount,
        total: total,
        progress: progress,
        state: state,
        nextLesson: firstUnlocked
      };
    });

    // Mark first non-completed unlocked/current as "current", others available/locked.
    let currentFound = false;
    units.forEach(function (u) {
      if (u.state === "completed") return;
      const hasOpen = u.lessons.some(function (l) { return l.unlocked && !l.done; });
      const hasAnyUnlocked = u.lessons.some(function (l) { return l.unlocked; });
      if (hasOpen || (hasAnyUnlocked && !currentFound)) {
        u.state = "current";
        currentFound = true;
      } else if (hasAnyUnlocked) {
        u.state = "available";
      } else {
        u.state = "locked";
      }
    });
    // Ensure sequential availability doesn't look broken when data is coarse.
    for (let i = 1; i < units.length; i++) {
      if (units[i].state === "locked" && units[i - 1].state === "completed") {
        // keep locked unless a lesson is actually unlocked; coarse fallback handled above
      }
    }

    const totalUnits = units.length;
    const completedUnits = units.filter(function (u) { return u.state === "completed"; }).length;
    const totalLessons = units.reduce(function (s, u) { return s + u.total; }, 0);
    const completedLessons = units.reduce(function (s, u) { return s + u.doneCount; }, 0);
    const overallProgress = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;
    const currentUnit = units.find(function (u) { return u.state === "current"; }) || units.find(function (u) { return u.state === "available"; }) || units[units.length - 1] || null;

    return {
      units: units,
      stats: {
        totalUnits: totalUnits,
        completedUnits: completedUnits,
        totalLessons: totalLessons,
        completedLessons: completedLessons,
        overallProgress: overallProgress,
        currentTitle: currentUnit ? currentUnit.title : "—"
      },
      courseId: course && course.id ? course.id : null
    };
  }

  /* ------------------------------------------------------------ world map page */
  CA.pages = CA.pages || {};
  CA.pages.worldmap = (() => {
    function statCard(label, value, sub) {
      return '<div class="wm-stat"><span class="wm-stat-label">' + esc(label) + '</span><strong class="wm-stat-value">' + esc(value) + '</strong>' + (sub ? '<span class="wm-stat-sub">' + esc(sub) + '</span>' : '') + '</div>';
    }

    function stateLabel(state) {
      if (state === "completed") return "مكتملة";
      if (state === "current") return "قيد التقدم";
      if (state === "available") return "متاحة";
      return "مقفولة";
    }
    function stateLabelEn(state) {
      if (state === "completed") return "Completed";
      if (state === "current") return "In progress";
      if (state === "available") return "Available";
      return "Locked";
    }

    function nodeMarkup(unit) {
      const pct = unit.progress;
      const locked = unit.state === "locked";
      const current = unit.state === "current";
      const done = unit.state === "completed";
      const stateText = (window.CA && CA.i18n && CA.i18n.isAr && CA.i18n.isAr()) ? stateLabel(unit.state) : stateLabelEn(unit.state);
      const btnLabel = locked ? ((CA.i18n && CA.i18n.isAr && CA.i18n.isAr()) ? "مقفولة" : "Locked")
        : done ? ((CA.i18n && CA.i18n.isAr && CA.i18n.isAr()) ? "مراجعة" : "Review")
        : ((CA.i18n && CA.i18n.isAr && CA.i18n.isAr()) ? "دخول" : "Enter");
      const desc = unit.desc ? esc(unit.desc) : '';
      return '' +
        '<button type="button" class="wm-node ' + esc(unit.state) + (current ? ' is-current' : '') + '" data-unit-index="' + unit.index + '" aria-label="' + esc(unit.title) + '" aria-pressed="false">' +
          '<span class="wm-node-glow" aria-hidden="true"></span>' +
          '<span class="wm-node-top">' +
            '<span class="wm-node-badge">' + esc(String(unit.num).padStart(2, "0")) + '</span>' +
            '<span class="wm-node-icon" aria-hidden="true">' + esc(unit.icon) + '</span>' +
            '<span class="wm-pill ' + esc(unit.state) + '">' + esc(stateText) + '</span>' +
          '</span>' +
          '<span class="wm-node-title">' + esc(unit.title) + '</span>' +
          (desc ? '<span class="wm-node-desc">' + desc + '</span>' : '') +
          '<span class="wm-node-meta">' +
            '<span>' + esc(unit.doneCount + "/" + unit.total) + ' ' + ((CA.i18n && CA.i18n.isAr && CA.i18n.isAr()) ? 'درس' : 'lessons') + '</span>' +
            '<span>' + esc(pct + "%") + '</span>' +
          '</span>' +
          '<span class="wm-progress" aria-hidden="true"><span class="wm-progress-fill" style="width:' + pct + '%"></span></span>' +
          '<span class="wm-node-cta">' + (locked ? '<svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg>' : '') + '<span>' + esc(btnLabel) + '</span></span>' +
        '</button>';
    }

    function connectorMarkup(index, state, nextState) {
      const active = (state === "completed" || (state === "current" && nextState !== "locked"));
      const dim = (state === "locked" && nextState === "locked");
      return '<div class="wm-connector ' + (active ? 'active' : '') + (dim ? ' dim' : '') + '" aria-hidden="true"><span class="wm-connector-line"></span><span class="wm-connector-dot"></span></div>';
    }

    function lessonsPanel(unit) {
      const isAr = !!(CA.i18n && CA.i18n.isAr && CA.i18n.isAr());
      const stateText = isAr ? stateLabel(unit.state) : stateLabelEn(unit.state);
      const next = unit.nextLesson;
      const ctaHref = next ? ('#/lessons/' + next.id) : (unit.lessons[0] ? '#/lessons/' + unit.lessons[0].id : '#/courses');
      const ctaLabel = next ? (isAr ? 'متابعة الدرس التالي' : 'Continue next lesson') : (isAr ? 'فتح الوحدة' : 'Open unit');
      const ctaDisabled = unit.state === "locked" || !next;
      const lessonsHtml = unit.lessons.map(function (l) {
        const st = l.done ? 'done' : (l.unlocked ? 'open' : 'locked');
        const icon = l.done ? '✓' : (l.unlocked ? '●' : '🔒');
        const label = l.done ? (isAr ? 'مكتمل' : 'Done') : (l.unlocked ? (isAr ? 'متاح' : 'Available') : (isAr ? 'مقفل' : 'Locked'));
        const row = '<span class="wm-lesson-status ' + st + '">' + icon + '</span>' +
          '<span class="wm-lesson-num">' + esc(l.num) + '</span>' +
          '<span class="wm-lesson-title">' + esc(l.title) + '</span>' +
          '<span class="wm-lesson-badge ' + st + '">' + esc(label) + '</span>';
        if (l.unlocked) return '<a class="wm-lesson ' + st + '" href="#/lessons/' + esc(l.id) + '">' + row + '</a>';
        return '<div class="wm-lesson ' + st + '" aria-disabled="true">' + row + '</div>';
      }).join('');

      return '' +
        '<div class="wm-panel-head">' +
          '<div>' +
            '<span class="wm-kicker">' + (isAr ? 'المنطقة ' : 'Zone ') + esc(unit.num) + '</span>' +
            '<h3 class="wm-panel-title">' + esc(unit.title) + '</h3>' +
            '<p class="wm-panel-sub">' + esc(unit.zoneName) + ' · <span class="wm-pill ' + esc(unit.state) + '">' + esc(stateText) + '</span></p>' +
          '</div>' +
          '<button type="button" class="wm-panel-close" data-wm-close aria-label="' + (isAr ? 'إغلاق' : 'Close') + '">✕</button>' +
        '</div>' +
        '<div class="wm-panel-progress">' +
          '<div class="wm-panel-progress-row"><span>' + (isAr ? 'التقدم' : 'Progress') + '</span><strong>' + esc(unit.doneCount + '/' + unit.total) + ' · ' + esc(unit.progress + '%') + '</strong></div>' +
          '<div class="wm-progress lg" aria-hidden="true"><span class="wm-progress-fill" style="width:' + unit.progress + '%"></span></div>' +
        '</div>' +
        '<div class="wm-panel-lessons">' +
          '<div class="wm-panel-lessons-head"><span>' + (isAr ? 'الدروس' : 'Lessons') + '</span><span class="muted">' + esc(unit.total) + '</span></div>' +
          '<div class="wm-lesson-list">' + lessonsHtml + '</div>' +
        '</div>' +
        '<div class="wm-panel-actions">' +
          (ctaDisabled
            ? '<button type="button" class="btn btn-ghost" disabled>' + (isAr ? 'الوحدة مقفولة' : 'Unit locked') + '</button>'
            : '<a class="btn btn-primary" href="' + esc(ctaHref) + '">' + esc(ctaLabel) + '</a>') +
        '</div>';
    }

    function buildMapHtml(model, options) {
      const isAr = !!(CA.i18n && CA.i18n.isAr && CA.i18n.isAr());
      const s = model.stats;
      const opts = options || {};
      const stats = [
        statCard(isAr ? 'الوحدات' : 'Units', s.completedUnits + '/' + s.totalUnits, isAr ? 'مكتملة' : 'done'),
        statCard(isAr ? 'الدروس' : 'Lessons', s.completedLessons + '/' + s.totalLessons, isAr ? 'مكتملة' : 'done'),
        statCard(isAr ? 'التقدم الكلي' : 'Overall', s.overallProgress + '%', isAr ? 'من المسار' : 'of path'),
        statCard(isAr ? 'المنطقة الحالية' : 'Current zone', s.currentTitle || '—', '')
      ].join('');

      const states = ['completed', 'current', 'available', 'locked'];
      const legend = states.map(function (state) {
        const label = isAr ? stateLabel(state) : stateLabelEn(state);
        return '<span class="wm-legend-item"><i class="wm-legend-dot ' + state + '" aria-hidden="true"></i>' + esc(label) + '</span>';
      }).join('');

      const notice = opts.progressError
        ? '<div class="wm-notice" role="status"><span>' +
            (isAr ? 'تعذر تحميل تقدمك الحقيقي الآن، وقد لا تعكس حالة الوحدات تقدمك الفعلي.' : 'Could not load your real progress right now; unit states may not reflect your actual progress.') +
          '</span><button type="button" class="btn btn-ghost btn-sm" data-wm-retry>' +
            (isAr ? 'إعادة المحاولة' : 'Retry') +
          '</button></div>'
        : '';

      const nodes = model.units.map(function (u, i) {
        const next = model.units[i + 1];
        return '<div class="wm-node-wrap" style="--wm-i:' + i + ';">' + nodeMarkup(u) + '</div>' + (next ? connectorMarkup(i, u.state, next.state) : '');
      }).join('');

      return '' +
        '<section class="wm-page">' +
          '<header class="wm-hero">' +
            '<div class="wm-hero-copy">' +
              '<span class="wm-eyebrow">CODEVERSE</span>' +
              '<h2 class="wm-title">' + (isAr ? 'خريطة عالم البرمجة' : 'Programming World Map') + '</h2>' +
              '<p class="wm-sub">' + (isAr ? 'تابع رحلتك التعليمية عبر مناطق CODEVERSE. كل منطقة تمثل وحدة حقيقية من المنهج.' : 'Follow your learning journey across CODEVERSE zones. Each zone represents a real curriculum unit.') + '</p>' +
            '</div>' +
            '<div class="wm-overall">' +
              '<div class="wm-overall-ring" style="--wm-pct:' + s.overallProgress + '"><span>' + esc(s.overallProgress + '%') + '</span></div>' +
              '<div class="wm-overall-meta"><strong>' + esc(s.completedLessons + '/' + s.totalLessons) + '</strong><span>' + (isAr ? 'درس مكتمل' : 'lessons completed') + '</span></div>' +
            '</div>' +
          '</header>' +
          '<div class="wm-stats" aria-label="' + (isAr ? 'إحصائيات الخريطة' : 'Map stats') + '">' + stats + '</div>' +
          '<div class="wm-toolbar">' +
            '<div class="wm-toolbar-left">' +
              '<span class="wm-toolbar-hint">' + (isAr ? 'اسحب الخريطة للتنقل، واضغط على أي محطة لعرض دروسها.' : 'Drag the map to explore, and tap any station to view its lessons.') + '</span>' +
              '<div class="wm-legend" aria-label="' + (isAr ? 'دليل حالات المناطق' : 'Zone state legend') + '">' + legend + '</div>' +
            '</div>' +
            '<div class="wm-controls" aria-label="' + (isAr ? 'أدوات الخريطة' : 'Map controls') + '">' +
              '<button type="button" class="wm-ctrl" data-wm-zoom="out" aria-label="' + (isAr ? 'تصغير' : 'Zoom out') + '" title="' + (isAr ? 'تصغير' : 'Zoom out') + '">−</button>' +
              '<span class="wm-zoom-badge" data-wm-zoom-badge aria-label="' + (isAr ? 'نسبة التكبير' : 'Zoom level') + '">100%</span>' +
              '<button type="button" class="wm-ctrl" data-wm-zoom="in" aria-label="' + (isAr ? 'تكبير' : 'Zoom in') + '" title="' + (isAr ? 'تكبير' : 'Zoom in') + '">+</button>' +
              '<button type="button" class="wm-ctrl" data-wm-zoom="reset" aria-label="' + (isAr ? 'إعادة الضبط' : 'Reset view') + '" title="' + (isAr ? 'إعادة الضبط' : 'Reset view') + '">⟲</button>' +
              '<button type="button" class="wm-ctrl wide" data-wm-center aria-label="' + (isAr ? 'توسيط المنطقة الحالية' : 'Center current') + '" title="' + (isAr ? 'توسيط المنطقة الحالية' : 'Center current') + '">' + (isAr ? 'المنطقة الحالية' : 'Current') + '</button>' +
              '<button type="button" class="wm-ctrl wide" data-wm-fit aria-label="' + (isAr ? 'ملاءمة الشاشة' : 'Fit to screen') + '" title="' + (isAr ? 'ملاءمة الشاشة' : 'Fit to screen') + '">' + (isAr ? 'ملاءمة' : 'Fit') + '</button>' +
            '</div>' +
          '</div>' +
          notice +
          '<div class="wm-shell">' +
            '<div class="wm-viewport" id="wm-viewport" tabindex="0" aria-label="' + (isAr ? 'خريطة الوحدات' : 'Units map') + '">' +
              '<div class="wm-canvas" id="wm-canvas">' +
                '<div class="wm-canvas-bg" aria-hidden="true"><span class="wm-grid"></span><span class="wm-orbit a"></span><span class="wm-orbit b"></span><span class="wm-orbit c"></span><span class="wm-glow a"></span><span class="wm-glow b"></span></div>' +
                '<div class="wm-path" id="wm-path">' + nodes + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="wm-backdrop" data-wm-backdrop hidden></div>' +
            '<aside class="wm-panel" id="wm-panel" aria-label="' + (isAr ? 'تفاصيل المنطقة' : 'Zone details') + '" aria-hidden="true" hidden>' +
              '<div class="wm-panel-empty">' +
                '<span class="wm-panel-empty-icon">⌬</span>' +
                '<strong>' + (isAr ? 'اختر منطقة' : 'Select a zone') + '</strong>' +
                '<p>' + (isAr ? 'اضغط على أي منطقة لعرض الدروس والتقدم والانتقال المباشر.' : 'Click a zone to see lessons, progress, and continue learning.') + '</p>' +
              '</div>' +
            '</aside>' +
          '</div>' +
        '</section>';
    }

    function attachMapBehavior(root, model) {
      const viewport = root.querySelector('#wm-viewport');
      const canvas = root.querySelector('#wm-canvas');
      const panel = root.querySelector('#wm-panel');
      if (!viewport || !canvas || !panel) return;

      const pathLayer = root.querySelector('#wm-path');
      const shell = root.querySelector('.wm-shell');
      const backdrop = root.querySelector('[data-wm-backdrop]');
      const zoomBadge = root.querySelector('[data-wm-zoom-badge]');
      const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const finePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
      const mobileQuery = window.matchMedia ? window.matchMedia('(max-width: 980px)') : { matches: false };
      const SVG_NS = 'http://www.w3.org/2000/svg';
      const lifecycle = new AbortController();
      const signal = lifecycle.signal;
      let linksQueued = false;
      let mapObserver = null;

      function unlockSheet() {
        document.body.classList.remove('wm-sheet-open');
      }
      signal.addEventListener('abort', function () {
        unlockSheet();
        if (mapObserver) { mapObserver.disconnect(); mapObserver = null; }
      });

      function drawLinks() {
        if (!pathLayer) return;
        if (!root.isConnected) {
          lifecycle.abort();
          if (mapObserver) mapObserver.disconnect();
          return;
        }
        const nodes = Array.from(root.querySelectorAll('.wm-node'));
        if (nodes.length < 2) return;
        const pr = pathLayer.getBoundingClientRect();
        if (pr.width < 2 || pr.height < 2) return;
        const sc = scale || 1;
        const points = nodes.map(function (n) {
          const r = n.getBoundingClientRect();
          return { x: (r.left + r.width / 2 - pr.left) / sc, y: (r.top + r.height / 2 - pr.top) / sc };
        });
        let svg = pathLayer.querySelector('.wm-links');
        if (!svg) {
          svg = document.createElementNS(SVG_NS, 'svg');
          svg.setAttribute('class', 'wm-links');
          svg.setAttribute('aria-hidden', 'true');
          pathLayer.prepend(svg);
        }
        let markup = '';
        for (let i = 0; i < points.length - 1; i++) {
          const a = points[i], b = points[i + 1];
          const mid = (a.y + b.y) / 2;
          const d = 'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
            ' C ' + a.x.toFixed(1) + ' ' + mid.toFixed(1) + ', ' + b.x.toFixed(1) + ' ' + mid.toFixed(1) +
            ', ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
          const unit = model.units[i];
          const state = unit ? unit.state : 'locked';
          const cls = state === 'completed' ? 'seg-done' : (state === 'current' ? 'seg-current' : 'seg-dim');
          markup += '<path class="' + cls + '" d="' + d + '"/>';
        }
        svg.innerHTML = markup;
      }
      function queueLinks() {
        if (linksQueued) return;
        linksQueued = true;
        requestAnimationFrame(function () { linksQueued = false; drawLinks(); });
      }

      function bindNodeTilt() {
        if (!finePointer || reduceMotion) return;
        root.querySelectorAll('.wm-node').forEach(function (node) {
          let frame = 0;
          let evt = null;
          function paint() {
            frame = 0;
            if (!evt) return;
            const r = node.getBoundingClientRect();
            const px = Math.max(0, Math.min(1, (evt.clientX - r.left) / Math.max(1, r.width)));
            const py = Math.max(0, Math.min(1, (evt.clientY - r.top) / Math.max(1, r.height)));
            node.style.setProperty('--wm-rx', ((0.5 - py) * 5).toFixed(2) + 'deg');
            node.style.setProperty('--wm-ry', ((px - 0.5) * 6).toFixed(2) + 'deg');
            node.style.setProperty('--wm-mx', (px * 100).toFixed(1) + '%');
            node.style.setProperty('--wm-my', (py * 100).toFixed(1) + '%');
          }
          node.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse') return;
            evt = e;
            if (frame) return;
            frame = requestAnimationFrame(paint);
          }, { passive: true });
          node.addEventListener('pointerleave', function () {
            evt = null;
            node.style.removeProperty('--wm-rx');
            node.style.removeProperty('--wm-ry');
            node.style.removeProperty('--wm-mx');
            node.style.removeProperty('--wm-my');
          }, { passive: true });
        });
      }

      let scale = 1, tx = 0, ty = 0;
      let dragging = false, startX = 0, startY = 0, startTx = 0, startTy = 0, moved = false;
      let activeIndex = null;

      function clampScale(v) { return Math.max(0.6, Math.min(1.8, v)); }
      function applyTransform() {
        canvas.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + scale.toFixed(3) + ')';
        if (zoomBadge) zoomBadge.textContent = Math.round(scale * 100) + '%';
        queueLinks();
      }
      function setScale(next, cx, cy) {
        const prev = scale;
        scale = clampScale(next);
        if (typeof cx === 'number' && typeof cy === 'number') {
          const rect = viewport.getBoundingClientRect();
          const ox = cx - rect.left - rect.width / 2;
          const oy = cy - rect.top - rect.height / 2;
          tx = ox - (ox - tx) * (scale / prev);
          ty = oy - (oy - ty) * (scale / prev);
        }
        applyTransform();
      }
      function resetView() { scale = 1; tx = 0; ty = 0; applyTransform(); }
      function fitView() {
        applyTransform();
        const vr = viewport.getBoundingClientRect();
        if (!vr.width || !vr.height) return;
        const baseW = canvas.clientWidth || vr.width;
        const baseH = canvas.clientHeight || vr.height;
        const cw = Math.max(baseW, pathLayer ? pathLayer.scrollWidth : baseW);
        const ch = Math.max(baseH, pathLayer ? pathLayer.scrollHeight : baseH);
        if (!cw || !ch) { resetView(); return; }
        const pad = vr.width < 520 ? 18 : 32;
        const s = clampScale(Math.min((vr.width - pad) / cw, (vr.height - pad) / ch, 1));
        scale = s;
        tx = s * (vr.width - cw) / 2;
        ty = s * (vr.height - ch) / 2;
        applyTransform();
      }
      function centerCurrent() {
        const current = root.querySelector('.wm-node.is-current') || root.querySelector('.wm-node.current') || root.querySelector('.wm-node.available');
        if (!current) { resetView(); return; }
        const vr = viewport.getBoundingClientRect();
        const nr = current.getBoundingClientRect();
        const dx = (vr.left + vr.width / 2) - (nr.left + nr.width / 2);
        const dy = (vr.top + vr.height / 2) - (nr.top + nr.height / 2);
        tx += dx; ty += dy; applyTransform();
      }

      viewport.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        if (e.target.closest('.wm-node')) return;
        dragging = true; moved = false; startX = e.clientX; startY = e.clientY; startTx = tx; startTy = ty;
        viewport.classList.add('dragging');
        try { viewport.setPointerCapture(e.pointerId); } catch (_) {}
      });
      viewport.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        tx = startTx + dx; ty = startTy + dy;
        applyTransform();
      });
      function endDrag(e) {
        if (!dragging) return;
        dragging = false;
        viewport.classList.remove('dragging');
        try { viewport.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      viewport.addEventListener('pointerup', endDrag);
      viewport.addEventListener('pointercancel', endDrag);

      viewport.addEventListener('wheel', function (e) {
        if (!e.ctrlKey && !e.metaKey) return; // don't hijack normal page scroll
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.08 : 0.08;
        setScale(scale + delta, e.clientX, e.clientY);
      }, { passive: false });

      viewport.addEventListener('dblclick', function (e) {
        if (e.target.closest('.wm-node')) return;
        e.preventDefault();
        setScale(scale + 0.15, e.clientX, e.clientY);
      });

      root.querySelectorAll('[data-wm-zoom]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const action = btn.getAttribute('data-wm-zoom');
          if (action === 'in') setScale(scale + 0.12);
          else if (action === 'out') setScale(scale - 0.12);
          else resetView();
        });
      });
      const centerBtn = root.querySelector('[data-wm-center]');
      if (centerBtn) centerBtn.addEventListener('click', centerCurrent);
      const fitBtn = root.querySelector('[data-wm-fit]');
      if (fitBtn) fitBtn.addEventListener('click', fitView);

      let lastSelectedNode = null;
      function openPanel(unit) {
        activeIndex = unit.index;
        lastSelectedNode = null;
        root.querySelectorAll('.wm-node').forEach(function (n) {
          const on = Number(n.getAttribute('data-unit-index')) === unit.index;
          n.classList.toggle('selected', on);
          n.setAttribute('aria-pressed', on ? 'true' : 'false');
          if (on) lastSelectedNode = n;
        });
        panel.innerHTML = lessonsPanel(unit);
        panel.hidden = false;
        panel.classList.add('open');
        panel.setAttribute('aria-hidden', 'false');
        if (shell) shell.classList.add('has-selection');
        if (mobileQuery.matches) {
          document.body.classList.add('wm-sheet-open');
          if (backdrop) {
            backdrop.hidden = false;
            requestAnimationFrame(function () {
              if (backdrop && panel.classList.contains('open')) backdrop.classList.add('open');
            });
          }
        } else if (backdrop) {
          backdrop.classList.remove('open');
          backdrop.hidden = true;
        }
        const close = panel.querySelector('[data-wm-close]');
        if (close) {
          close.addEventListener('click', closePanel);
          if (mobileQuery.matches) {
            try { close.focus({ preventScroll: true }); } catch (_) {}
          }
        }
        queueLinks();
      }
      function closePanel() {
        if (activeIndex === null && !panel.classList.contains('open')) return;
        activeIndex = null;
        root.querySelectorAll('.wm-node.selected').forEach(function (n) {
          n.classList.remove('selected');
          n.setAttribute('aria-pressed', 'false');
        });
        panel.classList.remove('open');
        panel.hidden = true;
        panel.setAttribute('aria-hidden', 'true');
        if (shell) shell.classList.remove('has-selection');
        if (backdrop) {
          backdrop.classList.remove('open');
          backdrop.hidden = true;
        }
        unlockSheet();
        const nodeToFocus = lastSelectedNode;
        lastSelectedNode = null;
        if (mobileQuery.matches && nodeToFocus && nodeToFocus.isConnected) {
          try { nodeToFocus.focus({ preventScroll: true }); } catch (_) {}
        }
        queueLinks();
      }

      if (backdrop) backdrop.addEventListener('click', closePanel);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && panel.classList.contains('open')) {
          e.preventDefault();
          closePanel();
        }
      }, { signal });
      if (typeof mobileQuery.addEventListener === 'function') {
        mobileQuery.addEventListener('change', function (e) {
          if (!e.matches) {
            unlockSheet();
            if (backdrop) { backdrop.classList.remove('open'); backdrop.hidden = true; }
          } else if (panel.classList.contains('open')) {
            document.body.classList.add('wm-sheet-open');
            if (backdrop) { backdrop.hidden = false; backdrop.classList.add('open'); }
          }
        }, { signal });
      }

      root.querySelectorAll('[data-wm-retry]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (typeof root._wmRefresh === 'function') root._wmRefresh();
        });
      });

      root.querySelectorAll('.wm-node').forEach(function (node) {
        node.addEventListener('click', function () {
          if (moved) { moved = false; return; }
          const idx = Number(node.getAttribute('data-unit-index'));
          const unit = model.units[idx];
          if (!unit) return;
          openPanel(unit);
        });
      });

      // Initial view: fit on small screens, center current on larger.
      bindNodeTilt();
      requestAnimationFrame(function () {
        if (!root.isConnected) return;
        if (mobileQuery.matches) fitView();
        else { resetView(); centerCurrent(); }
        queueLinks();
      });
      if (window.ResizeObserver) {
        mapObserver = new ResizeObserver(function () { queueLinks(); });
        if (pathLayer) mapObserver.observe(pathLayer);
        mapObserver.observe(viewport);
      }
      window.addEventListener('resize', queueLinks, { passive: true, signal: lifecycle.signal });

      function cleanup() {
        if (lifecycle.signal.aborted) return;
        try { lifecycle.abort(); } catch (_) {}
        if (mapObserver) { mapObserver.disconnect(); mapObserver = null; }
        unlockSheet();
        if (backdrop) { backdrop.classList.remove('open'); backdrop.hidden = true; }
        panel.classList.remove('open');
        panel.hidden = true;
        panel.setAttribute('aria-hidden', 'true');
      }
      return cleanup;
    }

    function renderEmpty(view) {
      const isAr = !!(CA.i18n && CA.i18n.isAr && CA.i18n.isAr());
      const root = document.createElement("div");
      root.className = "wm-root wm-empty-root";
      if (CA.ui && typeof CA.ui.empty === "function") {
        root.appendChild(CA.ui.empty({
          iconName: "book",
          title: isAr ? "لا توجد وحدات متاحة الآن" : "No units available right now",
          text: isAr ? "تعذر تحميل بيانات المنهج الحقيقية. حاول إعادة المحاولة." : "Could not load the real curriculum data. Please try again.",
          action: {
            label: isAr ? "إعادة المحاولة" : "Retry",
            icon: "refresh",
            onClick: function () {
              if (CA.router && typeof CA.router.renderCurrent === "function") CA.router.renderCurrent(true);
            }
          }
        }));
      } else {
        const p = document.createElement("p");
        p.textContent = isAr ? "لا توجد وحدات متاحة الآن. حاول إعادة المحاولة." : "No units available right now. Please try again.";
        root.appendChild(p);
      }
      view.replaceChildren(root);
    }

    async function loadWorldState() {
      let dashboard = null;
      let course = null;
      let progressError = false;
      try { dashboard = await CA.api.dashboard(); } catch (_) { progressError = true; }
      try { course = await loadWorldCourse(); } catch (_) { /* curriculum-only fallback */ }
      if (!dashboard && !course) progressError = true;
      return { dashboard, course, progressError };
    }

    return {
      async render(view, ctx = {}) {
        const onLeave = typeof ctx?.onLeave === "function" ? ctx.onLeave : null;
        const curriculumUnits = getCurriculumUnits();
        if (!curriculumUnits.length) { renderEmpty(view); return; }

        const loaded = await loadWorldState();
        const model = buildWorldModel(curriculumUnits, loaded.course, loaded.dashboard);

        const wrap = document.createElement('div');
        wrap.className = 'wm-root';
        wrap.innerHTML = buildMapHtml(model, { progressError: loaded.progressError });
        view.replaceChildren(wrap);
        let cleanup = attachMapBehavior(wrap, model);
        if (onLeave) onLeave(function () { try { if (cleanup) cleanup(); } catch (_) {} cleanup = null; });

        // Expose refresh hook for progress updates.
        wrap._wmRefresh = async function () {
          try {
            const next = await loadWorldState();
            const m = buildWorldModel(curriculumUnits, next.course, next.dashboard);
            const newWrap = document.createElement('div');
            newWrap.className = 'wm-root';
            newWrap.innerHTML = buildMapHtml(m, { progressError: next.progressError });
            if (cleanup) { try { cleanup(); } catch (_) {} }
            view.replaceChildren(newWrap);
            cleanup = attachMapBehavior(newWrap, m);
            newWrap._wmRefresh = wrap._wmRefresh;
          } catch (_) { /* keep current view */ }
        };
      }
    };
  })();
  /* ------------------------------------------------------------ daily missions page */
  CA.pages.daily = (() => {
    function missionHtml(m) {
      let cls = "cv-pill";
      if (m.done) cls += " ok"; else if (!m.available) cls += " locked";
      return '<div class="cv-mission"><div class="cv-m-title">' + esc(m.title) + ' <span class="' + cls + '">' + (m.done ? "DONE" : m.available ? "AVAILABLE" : "LOCKED") + "</span></div><p class='cv-m-sub'>" + esc(m.desc) + "</p><div class='cv-m-foot'><span class='cv-muted'>Reward: XP</span><span class='cv-muted'>" + (m.done ? "✔" : m.available ? "Start" : "Locked") + "</span></div></div>";
    }
    return {
      async render(view) {
        const dashboard = await safeApi(function () { return CA.api.dashboard(); });
        const stats = (dashboard && dashboard.stats) || {};
        const missions = [
          { title: "Complete One Lesson", desc: "Finish one lesson in the Learning World.", available: (Number(stats.lessons) || 0) >= 1, done: (Number(stats.lessons) || 0) >= 1 },
          { title: "Solve One Challenge", desc: "Accept one challenge solution.", available: (Number(stats.challenges) || 0) >= 1, done: (Number(stats.challenges) || 0) >= 1 },
          { title: "Review Previous Concept", desc: "Revisit a completed lesson.", available: (Number(stats.lessons) || 0) >= 1, done: (Number(stats.lessons) || 0) >= 1 },
          { title: "Write a Small Program", desc: "Create and save a project in Code Lab.", available: true, done: false },
          { title: "Debug a Code Snippet", desc: "Fix one failing snippet in Code Lab.", available: true, done: false }
        ];
        const wrap = document.createElement("section");
        wrap.className = "cv-world";
        wrap.innerHTML = '<h2>DAILY MISSIONS</h2>';
        missions.forEach(function (m) { wrap.insertAdjacentHTML("beforeend", missionHtml(m)); });
        view.replaceChildren(wrap);
      }
    };
  })();

  /* ------------------------------------------------------------ dashboard extension */
  async function enhanceDashboard() {
    const view = document.getElementById("view");
    if (!view || view.querySelector(".cv-dash-ext")) return;
    const dash = view.querySelector(".dashboard");
    if (!dash) return;
    const data = await safeApi(function () { return CA.api.dashboard(); });
    if (!data) return;
    const stats = data.stats || {};
    const section = document.createElement("section");
    section.className = "cv-dash-ext";
    section.innerHTML =
      '<div class="cv-panel"><span class="cv-kicker">SYSTEM STATUS</span><h3>Developer System Status</h3>' +
      "<ul style='margin:0;padding-inline-start:16px;font-size:10px;color:var(--muted);line-height:1.9'>" +
      "<li>Connection: " + (CA.isLive && CA.isLive() ? "Connected (Supabase)" : "Offline mode (local data)") + "</li>" +
      "<li>Data loading: Ready</li>" +
      "<li>Environment: " + (CA.isLive && CA.isLive() ? "Live" : "Local") + "</li>" +
      "<li>Last sync: " + new Date().toLocaleTimeString() + "</li>" +
      "</ul></div>" +
      '<div class="cv-panel"><span class="cv-kicker">WIDGETS</span><h3>Codeverse Widgets</h3>' +
      (data.continueCourses && data.continueCourses.length
        ? "<ul style='margin:0;padding-inline-start:16px;font-size:10px;color:var(--muted);line-height:1.9'>" + data.continueCourses.slice(0, 3).map(function (c) { return "<li>" + esc(c.title) + " — " + esc(c.progress + "%") + "</li>"; }).join("") + "</ul>"
        : "<p class='cv-muted'>No courses yet.</p>") +
      (data.upcoming && data.upcoming.length
        ? "<ul style='margin:0;padding-inline-start:16px;font-size:10px;color:var(--muted);line-height:1.9'>" + data.upcoming.slice(0, 3).map(function (t) { return "<li>" + esc(t.title) + "</li>"; }).join("") + "</ul>"
        : "") +
      (data.badges && data.badges.length
        ? "<p class='cv-muted'>" + data.badges.length + " achievements earned.</p>"
        : "<p class='cv-muted'>No achievements yet.</p>") +
      "</div>";
    dash.appendChild(section);
  }

  function scheduleDashboardEnhance() {
    const tick = setInterval(function () {
      const view = document.getElementById("view");
      if (!view || !view.querySelector(".dashboard")) return;
      enhanceDashboard().then(function () {
        clearInterval(tick);
      }).catch(function () { /* retry on next tick */ });
    }, 900);
  }

  /* ------------------------------------------------------------ identity */
  function applyIdentity(prefs) {
    if (!prefs) return;
    const root = document.documentElement;
    if (prefs.avatar) root.style.setProperty("--cv-avatar", prefs.avatar);
    if (prefs.frame) root.classList.toggle("cv-frame-glow", prefs.frame === "glow");
    if (prefs.background) root.classList.toggle("cv-bg-grid", prefs.background === "grid");
    if (prefs.accent) root.style.setProperty("--cv-accent", prefs.accent);
  }

  function loadIdentityPrefs() {
    try {
      return JSON.parse(localStorage.getItem("cv-identity") || "null");
    } catch (error) {
      return null;
    }
  }

  async function enhanceProfile() {
    if (!/^#\/profile/.test(location.hash || "")) return;
    const view = document.getElementById("view");
    if (!view || view.querySelector(".cv-identity")) return;
    if (!view.querySelector(".profile, .account, .card, section, .dashboard")) return;
    const user = (window.CA && CA.session && CA.session.current()) || null;
    const data = await safeApi(function () { return CA.api.dashboard(); });
    if (!data || !user) return;
    const stats = data.stats || {};
    const prefs = loadIdentityPrefs() || {};
    const section = document.createElement("section");
    section.className = "cv-identity";
    section.innerHTML =
      '<div class="cv-panel"><span class="cv-kicker">DEVELOPER IDENTITY</span><h3>' + esc(user.name || "Developer") + '</h3>' +
      "<ul style='margin:0;padding-inline-start:16px;font-size:10px;color:var(--muted);line-height:1.9'>" +
      "<li>Rank: " + esc(rankForXp(Number(stats.xp) || 0)) + "</li>" +
      "<li>XP: " + esc(Number(stats.xp) || 0) + "</li>" +
      "<li>Level: " + esc((data.level || 1)) + "</li>" +
      "<li>Completed missions: " + esc(Number(stats.lessons) || 0) + "</li>" +
      "<li>Learning stats: " + esc((data.week ? (data.week.reduce(function (s, d) { return s + d.minutes; }, 0) / 60).toFixed(1) : "0") + " hours") + "</li>" +
      "</ul>" +
      "<div class='cv-row'><span class='cv-muted'>Avatar:</span>" +
      ["🧑‍💻", "👩‍💻", "🧠", "🚀", "⚡", "🎯"].map(function (a) {
        return "<button type='button' class='cv-avatar-opt" + (prefs.avatar === a ? " on" : "") + "'>" + a + "</button>";
      }).join("") + "</div>" +
      "<div class='cv-row'><span class='cv-muted'>Frame:</span>" +
      ["outline", "glow"].map(function (f) { return "<button type='button' class='cv-frame-opt" + (prefs.frame === f ? " on" : "") + "'>" + f + "</button>"; }).join("") +
      "</div>" +
      '<div class=\'cv-row\'><span class="cv-muted">Background:</span><button type="button" class="cv-bg-opt' + (prefs.background === "grid" ? " on" : "") + '">grid</button><button type="button" class="cv-bg-opt' + (prefs.background === "fade" ? " on" : "") + '">fade</button></div>' +
      "<p class='cv-muted'>Identity preferences are saved locally and do not grant rewards.</p></div>";
    section.appendChild(document.createElement("div"));
    section.querySelectorAll(".cv-avatar-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        prefs.avatar = b.textContent;
        applyIdentity(prefs);
        try { localStorage.setItem("cv-identity", JSON.stringify(prefs)); } catch (error) { /* storage unavailable */ }
      });
    });
    section.querySelectorAll(".cv-frame-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        prefs.frame = b.textContent;
        applyIdentity(prefs);
        try { localStorage.setItem("cv-identity", JSON.stringify(prefs)); } catch (error) { /* storage unavailable */ }
      });
    });
    section.querySelectorAll(".cv-bg-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        prefs.background = b.textContent;
        applyIdentity(prefs);
        try { localStorage.setItem("cv-identity", JSON.stringify(prefs)); } catch (error) { /* storage unavailable */ }
      });
    });
    view.appendChild(section);
    applyIdentity(prefs);
  }

  /* ------------------------------------------------------------ shell nav injection */
  function ensureSidebarLinks() {
    const nav = document.querySelector(".sidebar-nav");
    if (!nav || nav.querySelector(".cv-nav-group")) return;
    const group = document.createElement("div");
    group.className = "nav-group cv-nav-group";
    const label = document.createElement("p");
    label.className = "nav-label";
    label.textContent = "CODEVERSE";
    group.appendChild(label);
    const add = function (route, labelText, href) {
      const a = document.createElement("a");
      a.className = "nav-link";
      a.href = href || route;
      a.dataset.route = route;
      a.setAttribute("aria-label", labelText);
      const span = document.createElement("span");
      span.className = "nav-label-text";
      span.textContent = labelText;
      a.appendChild(span);
      group.appendChild(a);
    };
    add("#/world", "World Map");
    add("#/daily", "Daily Missions");
    nav.appendChild(group);
  }

  /* ------------------------------------------------------------ boot / init */
  function boot() {
    ensureCA();
    ensureSidebarLinks();
    scheduleDashboardEnhance();
    setTimeout(function () {
      const view = document.getElementById("view");
      if (view && view.querySelector(".profile, .account, .card, section, .dashboard")) enhanceProfile();
    }, 2500);
    const poll = setInterval(function () {
      ensureSidebarLinks();
      enhanceProfile();
      if (document.querySelector(".dashboard")) clearInterval(poll);
    }, 700);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  window.CA.codeverse = {
    answerQuestion: answerQuestion,
    VERSION: "1.1"
  };
})();
