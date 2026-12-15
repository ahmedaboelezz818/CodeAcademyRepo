(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const demo = window.CodeAcademyDemo;
  const service = window.CodeAcademyService;
  let currentLang = localStorage.getItem("ca-language") || "ar";
  let student = { ...demo.student };

  const translations = {
    ar: {
      learning:"التعلّم",dashboard:"لوحة التحكم",myCourses:"كورساتي",learningPaths:"مسارات التعلّم",myNotes:"ملاحظاتي",
      practice:"التطبيق والتدريب",playground:"معمل الأكواد",challenges:"التحديات",exams:"الاختبارات",competition:"المنافسة",
      leaderboard:"لوحة الأوائل",achievements:"إنجازاتي",streak:"سلسلة التعلّم",account:"الحساب",profile:"ملفي الشخصي",
      settings:"الإعدادات",keepGoing:"استمر في التعلّم!",tipText:"كل سطر كود تكتبه يقربك من هدفك.",studentAccount:"حساب طالب",
      workspace:"مساحة التعلّم",searchPlaceholder:"ابحث عن كورس أو درس...",yourLearningSpace:"مساحة تعلّمك جاهزة",
      welcome:"أهلاً بعودتك،",heroSubtitle:"رحلتك في البرمجة مستمرة. خطوة صغيرة اليوم تصنع فرقاً كبيراً غداً.",
      continueLearning:"استكمل التعلّم",dailyChallenge:"تحدي اليوم",motto:"LEARN SOMETHING. BUILD SOMETHING.",
      totalXp:"إجمالي النقاط",xpCaption:"واصل التقدّم للمستوى التالي",currentLevel:"المستوى الحالي",yourLevel:"مستواك",
      level:"المستوى",levelCaption:"250 نقطة للوصول للمستوى 6",completed:"مكتمل",completedLessons:"الدروس المكتملة",
      lessonUnit:"درس",lessonsCaption:"من أصل 24 درساً في مساراتك",dayStreak:"سلسلة الأيام",days:"أيام",
      onFire:"نشاط ممتاز",streakCaption:"حافظ على عادتك اليومية!",pickUpWhere:"تابع من حيث توقفت",
      continueTitle:"استكمل رحلتك",viewAll:"عرض الكل",beginner:"مبتدئ",hours:"ساعات",courseDescription:"تعلّم أساسيات JavaScript وابدأ في بناء تفاعلات حقيقية على الويب.",
      courseProgress:"تقدم الكورس",nextLesson:"الدرس التالي: Functions",continue:"متابعة",dailyMission:"مهمة يومية",
      challengeTitle:"تحدي اليوم",easyChallenge:"سهل · 10 دقائق",challengeQuestion:"هل تستطيع عكس ترتيب النص؟",
      challengeDescription:"اكتب دالة تستقبل نصاً وتعيده بترتيب معكوس.",oneAttempt:"محاولة مفتوحة",solveChallenge:"ابدأ التحدي",
      community:"مجتمع الأكاديمية",topStudents:"لوحة الأوائل",allRanks:"كل الترتيب",you:"أنت",yourRank:"ترتيبك الحالي",
      consistency:"الاستمرارية تصنع الفرق",learningActivity:"نشاط التعلّم",thisWeek:"هذا الأسبوع",hoursShort:"س",
      learningHours:"ساعات تعلّم",lessonsDone:"درس مكتمل",activeDays:"أيام نشطة",milestones:"محطاتك المميزة",
      recentAchievements:"إنجازاتك الأخيرة",firstSteps:"أول خطوة",firstStepsDesc:"أكملت أول درس",weekWarrior:"محارب الأسبوع",
      weekWarriorDesc:"7 أيام متتالية",codeMaster:"سيد الأكواد",codeMasterDesc:"حل 25 تحدياً",
      footerText:"صُنع بشغف للمبرمجين القادمين ✦"
    },
    en: {
      learning:"LEARNING",dashboard:"Dashboard",myCourses:"My Courses",learningPaths:"Learning Paths",myNotes:"My Notes",
      practice:"PRACTICE",playground:"Code Playground",challenges:"Challenges",exams:"Exams",competition:"COMPETITION",
      leaderboard:"Leaderboard",achievements:"Achievements",streak:"My Streak",account:"ACCOUNT",profile:"My Profile",
      settings:"Settings",keepGoing:"Keep Learning!",tipText:"Every line of code brings you closer to your goal.",studentAccount:"Student account",
      workspace:"Learning Space",searchPlaceholder:"Search courses or lessons...",yourLearningSpace:"YOUR LEARNING SPACE IS READY",
      welcome:"Welcome back,",heroSubtitle:"Your coding journey continues. A small step today makes a big difference tomorrow.",
      continueLearning:"Continue Learning",dailyChallenge:"Daily Challenge",motto:"LEARN SOMETHING. BUILD SOMETHING.",
      totalXp:"TOTAL EXPERIENCE",xpCaption:"Keep progressing to the next level",currentLevel:"CURRENT LEVEL",yourLevel:"YOUR LEVEL",
      level:"LEVEL",levelCaption:"250 XP to reach level 6",completed:"COMPLETED",completedLessons:"COMPLETED LESSONS",
      lessonUnit:"lessons",lessonsCaption:"Out of 24 lessons in your paths",dayStreak:"DAY STREAK",days:"days",
      onFire:"On fire",streakCaption:"Keep your daily learning habit!",pickUpWhere:"PICK UP WHERE YOU LEFT OFF",
      continueTitle:"Continue your journey",viewAll:"View all",beginner:"Beginner",hours:"hours",courseDescription:"Learn JavaScript fundamentals and start building real web interactions.",
      courseProgress:"Course progress",nextLesson:"Next lesson: Functions",continue:"Continue",dailyMission:"DAILY MISSION",
      challengeTitle:"Today's challenge",easyChallenge:"Easy · 10 min",challengeQuestion:"Can you reverse a string?",
      challengeDescription:"Write a function that receives a string and returns it reversed.",oneAttempt:"Attempt available",solveChallenge:"Start challenge",
      community:"ACADEMY COMMUNITY",topStudents:"Leaderboard",allRanks:"Full ranking",you:"You",yourRank:"Your current rank",
      consistency:"CONSISTENCY BUILDS MASTERY",learningActivity:"Learning activity",thisWeek:"This week",hoursShort:"h",
      learningHours:"Learning hours",lessonsDone:"Lessons done",activeDays:"Active days",milestones:"YOUR MILESTONES",
      recentAchievements:"Recent achievements",firstSteps:"First Steps",firstStepsDesc:"Completed your first lesson",weekWarrior:"Week Warrior",
      weekWarriorDesc:"7-day streak",codeMaster:"Code Master",codeMasterDesc:"Solve 25 challenges",
      footerText:"Made with passion for the next generation of developers ✦"
    }
  };

  const tr = (ar, en) => currentLang === "ar" ? ar : en;

  function applyLanguage() {
    const dict = translations[currentLang];
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
    $$("[data-i18n]").forEach(el => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });
    $$("[data-i18n-placeholder]").forEach(el => {
      const key = el.dataset.i18nPlaceholder;
      if (dict[key]) el.placeholder = dict[key];
    });
    $("#languageToggle").textContent = currentLang === "ar" ? "EN" : "AR";
    $("#currentDate").textContent = new Intl.DateTimeFormat(currentLang === "ar" ? "ar-EG" : "en-US", { weekday:"long", day:"numeric", month:"long" }).format(new Date());
    const days = { sat:"Sa", sun:"Su", mon:"Mo", tue:"Tu", wed:"We", thu:"Th", fri:"Fr" };
    $$("[data-day]").forEach(el => { el.dataset.ar ||= el.textContent; el.textContent = tr(el.dataset.ar, days[el.dataset.day]); });
    $$(".chart-y span").forEach(el => { el.dataset.ar ||= el.textContent; el.textContent = tr(el.dataset.ar, el.dataset.ar.replace("س","h")); });
    renderLeaderboard();
  }

  function renderStudent() {
    const name = student.full_name || "أحمد";
    $("#welcomeName").textContent = name;
    $("#topName").textContent = name;
    $("#sidebarName").textContent = name;
    $("#xpValue").textContent = Number(student.xp || 0).toLocaleString(currentLang === "ar" ? "ar-EG" : "en-US");
    $("#levelValue").textContent = String(student.level || 1).padStart(2, "0");
    $("#lessonsValue").textContent = student.completed_lessons ?? 0;
    $("#streakValue").textContent = String(student.streak_days ?? 0).padStart(2, "0");
    $$(".avatar").forEach(el => {
      if (!el.classList.contains("avatar-you")) el.textContent = name.trim().charAt(0) || "ع";
    });
  }

  function renderLeaderboard() {
    const rows = demo.leaderboard;
    const list = $("#leaderboardList");
    list.innerHTML = rows.map((person, index) => `
      <div class="leader-row">
        <span class="leader-position ${index===0?"top-one":index===1?"top-two":"top-three"}">${String(index+1).padStart(2,"0")}</span>
        <div class="leader-avatar">${escapeHtml(person.initials)}</div>
        <div class="leader-name"><strong>${escapeHtml(person.name)}</strong><span>${escapeHtml(person.title)}</span></div>
        <strong class="leader-points">${person.xp.toLocaleString()} XP</strong>
      </div>`).join("");
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[char]));
  }

  function toast(message, icon = "check-circle-2") {
    const node = document.createElement("div");
    node.className = "toast";
    node.innerHTML = `<i data-lucide="${icon}"></i><span>${escapeHtml(message)}</span>`;
    $("#toastContainer").appendChild(node);
    if (window.lucide) lucide.createIcons();
    setTimeout(() => node.remove(), 3200);
  }

  function showModal(title, text) {
    $("#modalTitle").textContent = title;
    $("#modalText").textContent = text;
    $("#modalBackdrop").classList.add("show");
  }

  function closeModal() { $("#modalBackdrop").classList.remove("show"); }

  function setActivePage(page, label) {
    if (page === "paths" && service.isConfigured()) return void (location.href = "courses.html");
    const tabs = { notes: "notes", leaderboard: "leaderboard", profile: "profile", achievements: "profile", streak: "profile", settings: "profile" };
    if (tabs[page] && service.isConfigured()) return void (location.href = "more.html?tab=" + tabs[page]);
    if ((page === "exams" || page === "challenges") && service.isConfigured()) return void (location.href = "assess.html");
    if (page === "playground") return void (location.href = "playground.html");
    if (page === "courses" && service.isConfigured()) return void (location.href = "courses.html");
    $$(".nav-link").forEach(link => link.classList.toggle("active", link.dataset.page === page));
    if (page !== "dashboard") showModal(label || tr("قريباً","Coming soon"), tr("هذه الصفحة لم تُبنَ بعد.","This page is not built yet."));
  }

  function bindEvents() {
    $("#collapseSidebar").addEventListener("click", () => {
      document.body.classList.toggle("sidebar-collapsed");
      localStorage.setItem("ca-sidebar-collapsed", document.body.classList.contains("sidebar-collapsed"));
    });
    if (localStorage.getItem("ca-sidebar-collapsed") === "true") document.body.classList.add("sidebar-collapsed");

    $("#mobileMenu").addEventListener("click", () => {
      $("#sidebar").classList.add("mobile-open");
      $("#sidebarBackdrop").classList.add("show");
    });
    $("#sidebarBackdrop").addEventListener("click", closeMobileSidebar);
    function closeMobileSidebar() {
      $("#sidebar").classList.remove("mobile-open");
      $("#sidebarBackdrop").classList.remove("show");
    }

    $$(".nav-link,[data-page]").forEach(link => link.addEventListener("click", event => {
      event.preventDefault();
      const page = link.dataset.page;
      const text = link.querySelector("span")?.textContent || link.textContent.trim();
      setActivePage(page, text);
      closeMobileSidebar();
    }));

    $("#languageToggle").addEventListener("click", () => {
      currentLang = currentLang === "ar" ? "en" : "ar";
      localStorage.setItem("ca-language", currentLang);
      applyLanguage();
      renderStudent();
      toast(currentLang === "ar" ? "تم تغيير اللغة إلى العربية" : "Language changed to English", "languages");
    });

    $("#themeToggle").addEventListener("click", () => {
      document.body.classList.toggle("light-theme");
      localStorage.setItem("ca-theme", document.body.classList.contains("light-theme") ? "light" : "dark");
      toast(document.body.classList.contains("light-theme") ? tr("تم تفعيل المظهر الفاتح","Light theme on") : tr("تم تفعيل المظهر الداكن","Dark theme on"), "sun-moon");
    });
    if (localStorage.getItem("ca-theme") === "light") document.body.classList.add("light-theme");

    $("#continueLearning").addEventListener("click", () => service.isConfigured() ? location.href = "courses.html" : showModal("JavaScript Fundamentals", tr("صفحة الدرس لم تُبنَ بعد.","The lesson page is not built yet.")));
    $("#openCourse").addEventListener("click", () => service.isConfigured() ? location.href = "courses.html" : showModal(tr("استكمال الكورس","Continue course"), tr("مشغّل الدروس لم يُبنَ بعد.","The lesson player is not built yet.")));
    $("#dailyChallenge").addEventListener("click", () => service.isConfigured() ? location.href = "assess.html" : showModal(tr("تحدي اليوم","Daily challenge"), tr("اكتب دالة تعكس النص. المكافأة: 50 XP.","Write a function that reverses a string. Reward: 50 XP.")));
    $("#solveChallenge").addEventListener("click", () => service.isConfigured() ? location.href = "assess.html" : showModal(tr("تحدي عكس النص","Reverse a string"), tr("اكتب reverseText(text). واجهة الحل لم تُبنَ بعد.","Write reverseText(text). The solving screen is not built yet.")));
    $("#notificationButton").addEventListener("click", () => toast(tr("الإشعارات لم تُفعّل بعد","Notifications are not set up yet"), "bell"));
    $("#profileButton").addEventListener("click", () => showModal(tr("الملف الشخصي","Profile"), tr("صفحة الملف الشخصي لم تُبنَ بعد.","The profile page is not built yet.")));
    $("#topProfile").addEventListener("click", () => showModal(tr("حساب الطالب","Student account"), tr("صفحة الملف الشخصي لم تُبنَ بعد.","The profile page is not built yet.")));
    $("#activityPeriod").addEventListener("click", () => toast(tr("يعرض الرسم نشاط الأسبوع الحالي","The chart shows this week"), "calendar-days"));
    $("#globalSearch").addEventListener("keydown", event => {
      if (event.key === "Enter" && event.target.value.trim()) toast(tr("البحث لم يُبنَ بعد","Search is not built yet"), "search");
    });
    $("#modalClose").addEventListener("click", closeModal);
    $("#modalOk").addEventListener("click", closeModal);
    $("#modalBackdrop").addEventListener("click", event => { if (event.target === $("#modalBackdrop")) closeModal(); });
    document.addEventListener("keydown", event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); $("#globalSearch").focus();
      }
      if (event.key === "Escape") { closeModal(); closeMobileSidebar(); }
    });
  }

  async function loadDashboard() {
    const configured = service && service.isConfigured();
    if (configured) {
      try {
        const live = await service.getStudentDashboard();
        if (live?.student) {
          student = { ...student, ...live.student };
          $("#connectionStatus").textContent = currentLang === "ar" ? "متصل بـ Supabase" : "Connected to Supabase";
          renderStudent();
          return;
        }
      } catch (error) {
        console.warn("Supabase dashboard load failed; using local data.", error);
        $("#connectionStatus").textContent = currentLang === "ar" ? "بيانات محلية · تعذر الاتصال" : "Local data · connection issue";
      }
    }
    $("#connectionStatus").textContent = currentLang === "ar" ? "بيانات محلية" : "Local data";
    renderStudent();
  }

  // With Supabase configured, the dashboard needs a session. Data itself is protected by RLS.
  async function requireSession() {
    if (!service.isConfigured()) return true;
    const db = service.getClient();
    const { data } = await db.auth.getSession();
    if (!data.session) { location.replace("home.html"); return false; }
    db.auth.onAuthStateChange(event => { if (event === "SIGNED_OUT") location.replace("home.html"); });
    const button = $("#logoutButton");
    const label = () => button.querySelector("span").textContent = tr("تسجيل الخروج","Sign out");
    button.hidden = false;
    label();
    $("#languageToggle").addEventListener("click", () => setTimeout(label));
    button.addEventListener("click", async () => {
      button.disabled = true;
      try { await service.signOut(); }
      catch { button.disabled = false; toast(tr("تعذر تسجيل الخروج","Sign out failed"), "circle-alert"); }
    });
    return true;
  }

  async function init() {
    document.body.style.visibility = "hidden";
    let allowed = false;
    try { allowed = await requireSession(); }
    catch { location.replace("home.html"); }
    if (!allowed) return;
    document.body.style.visibility = "";
    if (window.lucide) lucide.createIcons();
    applyLanguage();
    renderStudent();
    renderLeaderboard();
    bindEvents();
    loadDashboard();
  }
  document.addEventListener("DOMContentLoaded", init);
})();
