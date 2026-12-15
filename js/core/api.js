/* Unified data API.
   Demo implementation: local, deterministic, enforces the same business rules as the SQL layer.
   Live implementation: js/core/api-live.js (only used when real Supabase credentials are configured). */
window.CA = window.CA || {};

CA.demoApi = (() => {
  const db = () => CA.store.get();
  const save = () => CA.store.save();
  const T = (ar, en) => ({ ar, en });
  const now = () => new Date().toISOString();
  const localDay = (value = Date.now()) => {
    const d = new Date(value);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const today = () => localDay();
  const isSuspended = (p) => p?.status === "suspended";

  function currentUser() {
    const id = CA.session?.userId?.();
    return db().profiles.find((p) => p.id === id) || null;
  }
  function requireUser() {
    const user = currentUser();
    if (!user) throw new Error("NOT_AUTHENTICATED");
    if (isSuspended(user)) throw new Error("ACCOUNT_SUSPENDED");
    return user;
  }
  function requireRole(...roles) {
    const user = requireUser();
    if (!roles.includes(user.role)) throw new Error("FORBIDDEN");
    return user;
  }
  function instructorOf(course) {
    const found = db().profiles.find((p) => p.id === course.instructorId) || null;
    // Platform policy: instructor display name is always Code Academy Administration.
    return { ...(found || {}), id: course.instructorId || found?.id || null, name: "إدارة Code Academy", full_name: "إدارة Code Academy" };
  }
  function courseById(id) {
    return db().courses.find((c) => c.id === id) || null;
  }
  function lessonById(id) {
    const data = db();
    for (const course of data.courses) {
      const lesson = course.modules.flatMap((m) => m.lessons).find((l) => l.id === id);
      if (lesson) return { lesson, course, module: course.modules.find((m) => m.lessons.some((l) => l.id === id)) };
    }
    return null;
  }
  function lessonsOf(course) {
    return (course.modules || []).flatMap((m) => m.lessons || [])
      .filter((l) => l.published !== false)
      .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
  }
  function progressOf(userId, lessonId) {
    return db().progress.find((p) => p.userId === userId && p.lessonId === lessonId);
  }
  /* All published quizzes attached to one lesson. A lesson may own several
     quizzes; `order`/`position` wins when provided, otherwise insertion order. */
  function lessonQuizzesOf(lessonId, includeUnpublished = false) {
    if (!lessonId) return [];
    return (db().quizzes || [])
      .map((quiz, index) => ({ quiz, index }))
      .filter(({ quiz }) => quiz.lessonId === lessonId && (includeUnpublished || quiz.published !== false))
      .sort((a, b) => {
        const ao = Number(a.quiz.order ?? a.quiz.position ?? a.index);
        const bo = Number(b.quiz.order ?? b.quiz.position ?? b.index);
        return ao - bo || a.index - b.index;
      })
      .map(({ quiz }) => quiz);
  }
  function lessonQuizOf(lessonId, includeUnpublished = false) {
    return lessonQuizzesOf(lessonId, includeUnpublished)[0] || null;
  }
  function isRequiredQuiz(quiz) {
    return !!quiz && quiz.published !== false && quiz.isRequired !== false && Array.isArray(quiz.questions) && quiz.questions.length > 0;
  }
  function attemptPercentage(attempt) {
    if (!attempt) return 0;
    if (attempt.percentage !== undefined && attempt.percentage !== null) return Number(attempt.percentage);
    return attempt.total ? Math.round((Number(attempt.score || 0) / Number(attempt.total)) * 100) : 100;
  }
  /* Pass verification always reads the persisted submitted attempt result
     (percentage vs pass mark). A `passed` flag may only deny a pass, never grant one. */
  function attemptPassed(attempt, quiz) {
    if (!attempt || !attempt.submittedAt) return false;
    const passMark = Number(attempt.passScore ?? quiz?.passScore ?? 60);
    const pct = attemptPercentage(attempt);
    if (attempt.passed === false) return false;
    return pct >= passMark && attempt.passed !== false;
  }
  function hasPassedQuiz(userId, quiz) {
    if (!userId || !quiz) return false;
    return db().attempts.some((a) =>
      a.userId === userId && a.quizId === quiz.id && attemptPassed(a, quiz)
    );
  }
  function requiredQuizzesOf(lessonId) {
    return lessonQuizzesOf(lessonId).filter(isRequiredQuiz);
  }
  function lessonContentCompleted(userId, lesson) {
    if (!userId || !lesson) return false;
    return progressOf(userId, lesson.id)?.status === "completed";
  }
  /* Canonical pass rule: lesson content completed AND every required quiz of
     that lesson has a persisted passing attempt. Used for progress, next-lesson
     unlocking and course completion. */
  function isLessonCompleted(userId, lesson) {
    if (!userId || !lesson) return false;
    if (!lessonContentCompleted(userId, lesson)) return false;
    return requiredQuizzesOf(lesson.id).every((quiz) => hasPassedQuiz(userId, quiz));
  }
  function lessonPassed(userId, lesson) { return isLessonCompleted(userId, lesson); }
  function completedSet(userId, course) {
    return new Set(lessonsOf(course).filter((l) => isLessonCompleted(userId, l)).map((l) => l.id));
  }
  function enrolled(userId, courseId) {
    return db().enrollments.some((e) => e.userId === userId && e.courseId === courseId);
  }
  function isManager(user, course) {
    return !!user && (user.role === "admin" || (user.role === "teacher" && course.instructorId === user.id));
  }
  /* THE unified unlock check (mirrors public.can_open_lesson in SQL):
     a lesson opens when it is a preview, the course is not sequential, or every
     earlier published lesson in order is passed (content + required quizzes). */
  function lessonUnlocked(course, lesson, userId) {
    if (lesson.preview || course.sequential === false) return true;
    const flat = lessonsOf(course);
    const idx = flat.findIndex((l) => l.id === lesson.id);
    if (idx <= 0) return true;
    return flat.slice(0, idx).every((l) => isLessonCompleted(userId, l));
  }
  function canOpen(course, lesson, user) {
    if (!user) return false;
    if (isManager(user, course)) return true;
    if (!enrolled(user.id, course.id)) return !!lesson.preview;
    return lessonUnlocked(course, lesson, user.id);
  }
  /* Server-side entry point for route guards/UI: reads persisted progress + attempts. */
  function canOpenLesson(lessonId, userId = CA.session?.userId?.()) {
    const found = lessonById(lessonId);
    if (!found) return false;
    const user = (db().profiles || []).find((p) => p.id === userId) || null;
    return canOpen(found.course, found.lesson, user);
  }
  function lessonState(course, lesson, user) {
    if (!canOpen(course, lesson, user)) return "locked";
    if (user && isLessonCompleted(user.id, lesson)) return "completed";
    const row = user ? progressOf(user.id, lesson.id) : null;
    if (row?.status === "completed") return "quiz_pending";
    if (user) {
      const quizzes = lessonQuizzesOf(lesson.id).filter((q) => (q.questions || []).length > 0);
      const hasAttempt = quizzes.some((q) => db().attempts.some((a) => a.userId === user.id && a.quizId === q.id));
      if (row?.status === "started" || hasAttempt) return "in_progress";
    }
    return "available";
  }
  function levelFor(xp) {
    return Math.max(1, Math.floor(Number(xp || 0) / Number(db().settings.levelSize || 250)) + 1);
  }
  function xpIntoLevel(xp) {
    const size = Number(db().settings.levelSize || 250);
    return Number(xp || 0) % size;
  }
  function notify(userId, type, title, body, link = "") {
    const notification = { id: CA.store.nextId("nt"), userId, type, title, body, link, readAt: null, createdAt: now() };
    db().notifications.unshift(notification);
    return notification;
  }
  function audit(actor, action, target, detail) {
    db().audit.unshift({ id: CA.store.nextId("a"), actorId: actor?.id || null, action, target, detail, createdAt: now() });
  }

  function giveBadge(userId, code) {
    const data = db();
    if (data.userBadges.some((b) => b.userId === userId && b.code === code)) return false;
    const badge = data.badges.find((b) => b.code === code);
    if (!badge) return false;
    data.userBadges.push({ userId, code, earnedAt: now() });
    const user = data.profiles.find((p) => p.id === userId);
    const notifyUser = user && user.prefs?.badge !== false;
    if (notifyUser) notify(userId, "badge", T("شارة جديدة: ", "New badge: ").ar + CA.pick(badge.name), T("أحسنت! تم فتح شارة جديدة.", "Great work! You unlocked a new badge."), "#/achievements");
    return true;
  }

  function countCompletedLessons(userId) {
    return db().progress.filter((p) => p.userId === userId && p.status === "completed").length;
  }
  function passedChallenges(userId) {
    return [...new Set(db().submissions.filter((s) => s.userId === userId && s.status === "passed").map((s) => s.challengeId))];
  }
  function completedCourses(userId) {
    return db().courses.filter((c) => enrolled(userId, c.id) && lessonsOf(c).length && lessonsOf(c).every((l) => isLessonCompleted(userId, l)));
  }
  function quizAverage(userId) {
    const attempts = db().attempts.filter((a) => a.userId === userId && a.submittedAt);
    if (!attempts.length) return 0;
    const total = attempts.reduce((s, a) => s + (a.total ? (a.score / a.total) * 100 : 0), 0);
    return Math.round(total / attempts.length);
  }

  function checkBadges(userId) {
    const data = db();
    const user = data.profiles.find((p) => p.id === userId);
    if (!user) return;
    const lessons = countCompletedLessons(userId);
    const quizzes = data.attempts.filter((a) => a.userId === userId && a.submittedAt);
    const challenges = passedChallenges(userId);
    const projects = data.projects.filter((p) => p.ownerId === userId);
    const courses = completedCourses(userId);
    const rank = ranking("all").find((r) => r.id === userId)?.rank;
    const rules = {
      first_lesson: lessons >= 1,
      first_quiz: quizzes.length >= 1,
      first_challenge: challenges.length >= 1,
      perfect: quizzes.some((a) => a.total && a.score === a.total),
      streak_7: (user.streak || 0) >= 7,
      project_builder: projects.length >= 1,
      course_master: courses.length >= 1,
      top_ten: !!rank && rank <= 10,
      code_master: challenges.length >= 25,
      night_owl: data.progress.some((p) => p.userId === userId && p.status === "completed" && new Date(p.updatedAt).getHours() < 5)
    };
    Object.entries(rules).forEach(([code, earned]) => { if (earned) giveBadge(userId, code); });
  }

  /** Idempotent XP award. One award per (source, ref). */
  function award(userId, source, ref, amount, reason) {
    const data = db();
    const value = Math.max(0, Math.round(Number(amount) || 0));
    if (!value) return false;
    if (data.xpLedger.some((x) => x.userId === userId && x.source === source && String(x.ref) === String(ref))) return false;
    data.xpLedger.unshift({ id: CA.store.nextId("xp"), userId, source, ref: String(ref), amount: value, reason, createdAt: now() });
    const profile = data.profiles.find((p) => p.id === userId);
    if (!profile) return false;
    profile.xp = Number(profile.xp || 0) + value;
    profile.level = levelFor(profile.xp);
    const day = today();
    const last = profile.lastActive ? localDay(profile.lastActive) : null;
    if (last !== day) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      profile.streak = last === localDay(yesterday) ? Number(profile.streak || 0) + 1 : 1;
      profile.lastActive = now();
    }
    checkBadges(userId);
    return true;
  }

  function ranking(period = "all") {
    const data = db();
    const size = { week: 7, month: 30 }[period];
    const since = size ? Date.now() - size * 864e5 : 0;
    return data.profiles
      .filter((p) => p.role === "student" && p.status !== "suspended")
      .map((p) => {
        const xp = size
          ? data.xpLedger.filter((x) => x.userId === p.id && new Date(x.createdAt).getTime() >= since).reduce((s, x) => s + x.amount, 0)
          : p.xp;
        return { id: p.id, name: p.name, avatarColor: p.avatarColor, level: p.level || levelFor(p.xp), xp };
      })
      .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name))
      .map((p, i) => ({ ...p, rank: i + 1 }));
  }

  function courseCard(course, user) {
    const lessons = lessonsOf(course);
    const done = user ? completedSet(user.id, course) : new Set();
    const completed = lessons.filter((l) => done.has(l.id)).length;
    const isEnrolled = user ? enrolled(user.id, course.id) : false;
    const next = lessons.find((l) => !done.has(l.id));
    return {
      ...course,
      instructor: instructorOf(course),
      students: db().enrollments.filter((e) => e.courseId === course.id).length,
      lessonsCount: lessons.length,
      modulesCount: course.modules.length,
      progress: lessons.length ? Math.round((completed / lessons.length) * 100) : 0,
      completedLessons: completed,
      enrolled: isEnrolled,
      nextLesson: next || null,
      canManage: isManager(user, course),
      status: course.archived ? "archived" : course.published ? "published" : "draft"
    };
  }

  async function listCourses(options = {}) {
    const user = currentUser();
    const { q = "", category = "all", level = "all", status = "all", sort = "newest", page = 1, pageSize = 9 } = options;
    let rows = db().courses.filter((c) => c.published && !c.archived);
    const needle = q.trim().toLowerCase();
    let cards = rows.map((c) => courseCard(c, user));
    if (needle) {
      cards = cards.filter((c) => {
        const hay = [CA.pick(c.title), CA.pick(c.description), c.language, c.instructor?.name, CA.pick(db().categories.find((x) => x.id === c.category)?.name)].join(" ").toLowerCase();
        return hay.includes(needle);
      });
    }
    if (category !== "all") cards = cards.filter((c) => c.category === category);
    if (level !== "all") cards = cards.filter((c) => c.level === level);
    if (status === "enrolled") cards = cards.filter((c) => c.enrolled);
    if (status === "not") cards = cards.filter((c) => !c.enrolled);
    if (status === "progress") cards = cards.filter((c) => c.enrolled && c.progress > 0 && c.progress < 100);
    if (status === "completed") cards = cards.filter((c) => c.progress === 100);
    const sorters = {
      newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      popular: (a, b) => b.students - a.students,
      rating: (a, b) => (b.rating || 0) - (a.rating || 0),
      shortest: (a, b) => a.duration - b.duration,
      longest: (a, b) => b.duration - a.duration
    };
    cards.sort(sorters[sort] || sorters.newest);
    const total = cards.length;
    const start = (Math.max(1, page) - 1) * pageSize;
    return { items: cards.slice(start, start + pageSize), total, page, pageSize, hasMore: start + pageSize < total };
  }

  async function featuredCourse() {
    const user = currentUser();
    const course = db().courses.find((c) => c.featured && c.published && !c.archived) || db().courses.find((c) => c.published);
    return course ? courseCard(course, user) : null;
  }

  async function getCategories() {
    return db().categories.map((c) => ({ ...c, courses: db().courses.filter((x) => x.published && x.category === c.id).length }));
  }

  async function getCourse(id) {
    const user = currentUser();
    const course = courseById(id);
    if (!course) throw new Error("NOT_FOUND");
    if (!course.published && !isManager(user, course)) throw new Error("FORBIDDEN");
    const done = user ? completedSet(user.id, course) : new Set();
    const modules = course.modules.map((m) => {
      const lessons = (m.lessons || []).filter((l) => l.published !== false)
        .slice().sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))
        .map((l) => {
          const quizzes = lessonQuizzesOf(l.id).filter((q) => Array.isArray(q.questions) && q.questions.length > 0);
          const requiredQuizzes = quizzes.filter(isRequiredQuiz);
          const quizPassed = requiredQuizzes.every((q) => user && hasPassedQuiz(user.id, q));
          const contentDone = user ? lessonContentCompleted(user.id, l) : false;
          const st = user ? lessonState(course, l, user) : (l.preview ? "available" : "locked");
          const firstQuiz = requiredQuizzes[0] || quizzes[0] || null;
          return {
            ...l,
            done: done.has(l.id),
            unlocked: canOpen(course, l, user),
            status: st,
            contentDone,
            hasQuiz: quizzes.length > 0,
            quizCount: quizzes.length,
            quizRequired: requiredQuizzes.length > 0,
            quizPassed: requiredQuizzes.length > 0 ? quizPassed : false,
            quizPending: contentDone && requiredQuizzes.length > 0 && !quizPassed,
            passScore: firstQuiz ? Number(firstQuiz.passScore ?? 60) : null
          };
        });
      const completedInMod = lessons.filter((l) => l.done).length;
      return {
        ...m,
        lessons,
        done: lessons.length > 0 && completedInMod === lessons.length,
        completedCount: completedInMod,
        progress: lessons.length ? Math.round((completedInMod / lessons.length) * 100) : 0,
        count: lessons.length,
        minutes: lessons.reduce((s, l) => s + l.minutes, 0)
      };
    });
    const lessons = modules.flatMap((m) => m.lessons);
    const completed = lessons.filter((l) => l.done).length;
    const isEnrolled = user ? enrolled(user.id, course.id) : false;
    const review = user ? db().reviews.find((r) => r.courseId === id && r.userId === user.id) : null;
    const userDone = completed === lessons.length && lessons.length > 0;
    return {
      ...courseCard(course, user),
      instructions: modules,
      completedLessons: completed,
      lessonsCount: lessons.length,
      progress: lessons.length ? Math.round((completed / lessons.length) * 100) : 0,
      enrolled: isEnrolled,
      reviews: db().reviews.filter((r) => r.courseId === id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map((r) => ({ ...r, user: db().profiles.find((p) => p.id === r.userId) })),
      review,
      canReview: !!user && isEnrolled && completed > 0 && !review,
      canManage: isManager(user, course),
      instructorsOtherCourses: user ? db().courses.filter((c) => c.instructorId === course.instructorId && c.id !== id && c.published).slice(0, 3).map((c) => courseCard(c, user)) : []
    };
  }

  async function enroll(courseId) {
    const user = requireUser();
    const course = courseById(courseId);
    if (!course || !course.published) throw new Error("NOT_AVAILABLE");
    if (enrolled(user.id, courseId)) return { enrolled: true };
    if (course.price > 0) {
      return { pendingPayment: true, price: course.price };
    }
    db().enrollments.push({ id: CA.store.nextId("e"), userId: user.id, courseId, enrolledAt: now() });
    save();
    return { enrolled: true };
  }

  function sanitizeQuizForStudent(quiz, user) {
    if (!quiz) return null;
    const status = quizStatus(quiz, user);
    const activeIds = status.open && Array.isArray(status.open.questionIds) && status.open.questionIds.length
      ? new Set(status.open.questionIds)
      : null;
    const safeQuestions = (quiz.questions || [])
      .filter((q) => !activeIds || activeIds.has(q.id))
      .map(({ answer, explanation, ...q }) => q);
    const unlimited = isUnlimitedAttempts(quiz);
    const allowed = unlimited ? null : Number(quiz.attemptsAllowed);
    const lastAttempt = status.last || null;
    const lastReview = lastAttempt && quiz.showAnswersAfter !== false ? reviewRows(lastAttempt, quiz) : null;
    return {
      ...quiz,
      questions: safeQuestions,
      allQuestionCount: (quiz.questions || []).length,
      questionCount: activeIds ? safeQuestions.length : (quiz.questionLimit ? Math.min(Number(quiz.questionLimit), (quiz.questions || []).length) : (quiz.questions || []).length),
      totalPoints: safeQuestions.reduce((s, x) => s + (x.points || 1), 0),
      state: status.state,
      attemptsUsed: status.submitted.length,
      attemptsAllowed: allowed,
      isUnlimitedAttempts: unlimited,
      attemptsRemaining: unlimited ? null : Math.max(0, allowed - status.submitted.length),
      passScore: Number(quiz.passScore ?? 60),
      isRequired: quiz.isRequired !== false,
      best: status.best,
      passed: hasPassedQuiz(user.id, quiz),
      openAttempt: status.open || null,
      lastAttempt,
      lastReview,
      attempts: status.submitted
    };
  }

  async function getLesson(id) {
    const user = requireUser();
    const found = lessonById(id);
    if (!found) throw new Error("NOT_FOUND");
    const { lesson, course, module } = found;
    if (!course.published && !isManager(user, course)) throw new Error("FORBIDDEN");
    if (!canOpen(course, lesson, user)) {
      if (!enrolled(user.id, course.id)) throw new Error("NOT_ENROLLED");
      const flat = lessonsOf(course);
      const idx = flat.findIndex((l) => l.id === lesson.id);
      const blocking = flat.slice(0, Math.max(0, idx)).find((l) => !isLessonCompleted(user.id, l)) || null;
      const nextOpen = flat.find((l) => canOpen(course, l, user) && !isLessonCompleted(user.id, l)) || flat[0] || null;
      const err = new Error("LESSON_LOCKED");
      err.courseId = course.id;
      err.courseTitle = course.title;
      err.lessonTitle = lesson.title;
      err.blockingLessonId = blocking?.id || null;
      err.blockingLessonTitle = blocking?.title || null;
      err.nextUnlockedLessonId = nextOpen?.id || null;
      err.nextUnlockedLessonTitle = nextOpen?.title || null;
      throw err;
    }

    if (enrolled(user.id, course.id) && !progressOf(user.id, lesson.id)) {
      db().progress.push({ userId: user.id, lessonId: lesson.id, status: "started", updatedAt: now() });
      save();
    }

    const outline = course.modules.filter((m) => m.lessons.some((l) => l.published !== false)).map((m) => {
      const mLessons = m.lessons.filter((l) => l.published !== false)
        .slice().sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))
        .map((l) => {
          const lQuizzes = lessonQuizzesOf(l.id).filter((q) => (q.questions || []).length > 0);
          const lRequired = lQuizzes.filter(isRequiredQuiz);
          const contentDone = lessonContentCompleted(user.id, l);
          return {
            id: l.id, title: l.title, type: l.type, minutes: l.minutes,
            done: isLessonCompleted(user.id, l),
            unlocked: canOpen(course, l, user),
            status: lessonState(course, l, user),
            hasQuiz: lQuizzes.length > 0,
            quizCount: lQuizzes.length,
            contentDone,
            quizPending: contentDone && lRequired.some((q) => !hasPassedQuiz(user.id, q)),
            quizRequired: lRequired.length > 0,
            quizPassed: lQuizzes.length > 0 ? lRequired.every((q) => hasPassedQuiz(user.id, q)) : false
          };
        });
      const mDone = mLessons.filter((l) => l.done).length;
      return {
        ...m,
        lessons: mLessons,
        completedCount: mDone,
        progress: mLessons.length ? Math.round((mDone / mLessons.length) * 100) : 0
      };
    });
    const modEntry = outline.find((m) => m.id === module.id);
    const flat = lessonsOf(course);
    const index = flat.findIndex((l) => l.id === lesson.id);
    const prev = flat[index - 1] || null;
    const next = flat[index + 1] || null;
    const lessonQuizzes = lessonQuizzesOf(lesson.id)
      .filter((q) => (q.questions || []).length > 0)
      .map((q) => sanitizeQuizForStudent(q, user));
    const requiredQuizzes = lessonQuizzesOf(lesson.id).filter(isRequiredQuiz);
    const progressRow = progressOf(user.id, lesson.id) || null;
    return {
      lesson,
      course: courseCard(course, user),
      module,
      moduleProgress: {
        completed: modEntry?.completedCount || 0,
        total: modEntry?.lessons.length || 0,
        progress: modEntry?.progress || 0
      },
      outline,
      progress: progressRow,
      contentCompleted: lessonContentCompleted(user.id, lesson),
      lessonPassed: isLessonCompleted(user.id, lesson),
      lessonStatus: lessonState(course, lesson, user),
      requiresQuizToComplete: requiredQuizzes.length > 0,
      requiredQuizCount: requiredQuizzes.length,
      quizPending: lessonContentCompleted(user.id, lesson) && requiredQuizzes.some((q) => !hasPassedQuiz(user.id, q)),
      quiz: lessonQuizzes[0] || null,
      quizzes: lessonQuizzes,
      prev: prev && canOpen(course, prev, user) ? { id: prev.id, title: prev.title } : null,
      next: next && canOpen(course, next, user) ? { id: next.id, title: next.title } : null,
      nextLessonMeta: next ? { id: next.id, title: next.title, unlocked: canOpen(course, next, user) } : null,
      note: db().notes.find((n) => n.userId === user.id && n.lessonId === id) || null,
      canManage: isManager(user, course)
    };
  }

  /* Next published lesson in order, returned only when it is actually openable now. */
  function nextLessonFor(user, lessonId) {
    const found = lessonById(lessonId);
    if (!found) return null;
    const flat = lessonsOf(found.course);
    const idx = flat.findIndex((l) => l.id === lessonId);
    const next = flat[idx + 1] || null;
    if (!next || !canOpen(found.course, next, user)) return null;
    return { id: next.id, title: next.title };
  }

  /* Records content completion only. Quizzes attached to the lesson are then
     answered inline and gate lesson pass/next unlock through persisted attempts. */
  async function completeLesson(id) {
    const user = requireUser();
    const found = lessonById(id);
    if (!found) throw new Error("NOT_FOUND");
    const { lesson, course } = found;
    if (!enrolled(user.id, course.id) && !isManager(user, course)) throw new Error("NOT_ENROLLED");
    if (!canOpen(course, lesson, user)) throw new Error("LESSON_LOCKED");
    let row = progressOf(user.id, id);
    const already = row?.status === "completed";
    let xpGained = 0;
    if (!already) {
      if (!row) {
        row = { userId: user.id, lessonId: id, status: "completed", completedAt: now(), updatedAt: now() };
        db().progress.push(row);
      } else {
        row.status = "completed";
        row.completedAt = row.completedAt || now();
        row.updatedAt = now();
      }
      save();
      const lessonXp = Number(db().settings.xpPerLesson || 20);
      if (award(user.id, "lesson", id, lessonXp, T("إكمال درس: ", "Completed lesson: ").ar)) xpGained = lessonXp;
      checkBadges(user.id);
    }
    const flat = lessonsOf(course);
    const total = flat.length;
    const done = flat.filter((l) => isLessonCompleted(user.id, l)).length;
    const required = requiredQuizzesOf(id);
    const pendingQuiz = required.some((q) => !hasPassedQuiz(user.id, q));
    const quizzes = lessonQuizzesOf(id)
      .filter((q) => (q.questions || []).length > 0)
      .map((q) => sanitizeQuizForStudent(q, user));
    const nextInfo = nextLessonFor(user, id);
    const idx = flat.findIndex((l) => l.id === id);
    const nextRaw = flat[idx + 1] || null;
    return {
      already,
      contentCompleted: true,
      quizPending: pendingQuiz,
      quizRequired: required.length > 0,
      quizzes,
      lessonPassed: isLessonCompleted(user.id, lesson),
      progress: total ? Math.round((done / total) * 100) : 0,
      xpGained,
      nextLesson: nextInfo,
      nextLessonMeta: nextRaw ? { id: nextRaw.id, title: nextRaw.title, unlocked: !!nextInfo } : null
    };
  }

  async function saveNote(lessonId, body) {
    const user = requireUser();
    const data = db();
    const title = { ar: "ملاحظة درس", en: "Lesson note" };
    let note = data.notes.find((n) => n.userId === user.id && n.lessonId === lessonId);
    if (!String(body || "").trim()) {
      if (note) { data.notes = data.notes.filter((n) => n !== note); save(); }
      return null;
    }
    if (note) { note.body = { ar: body, en: body }; note.createdAt = now(); }
    else {
      note = { id: CA.store.nextId("n"), userId: user.id, title, body: { ar: body, en: body }, lessonId, createdAt: now() };
      data.notes.unshift(note);
    }
    save();
    return note;
  }

  async function listNotes() {
    const user = requireUser();
    return db().notes.filter((n) => n.userId === user.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  async function deleteNote(id) {
    const user = requireUser();
    db().notes = db().notes.filter((n) => !(n.id === id && n.userId === user.id));
    save();
  }

  /* ------------------------------- quizzes ------------------------------- */
  function isUnlimitedAttempts(quiz) {
    return quiz?.attemptsAllowed === null || quiz?.attemptsAllowed === undefined || Number(quiz.attemptsAllowed) <= 0;
  }

  function quizStatus(quiz, user) {
    const attempts = db().attempts.filter((a) => a.quizId === quiz.id && a.userId === user.id);
    const submitted = attempts.filter((a) => a.submittedAt).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
    const open = attempts.find((a) => !a.submittedAt);
    const from = quiz.availableFrom ? new Date(quiz.availableFrom) : null;
    const until = quiz.deadline ? new Date(quiz.deadline) : null;
    const unlimited = isUnlimitedAttempts(quiz);
    let state = "available";
    if (from && from > new Date()) state = "upcoming";
    else if (!unlimited && submitted.length >= Number(quiz.attemptsAllowed)) state = "used";
    else if (until && until < new Date()) state = "closed";
    return { attempts, submitted, open, state, best: submitted.length ? Math.max(...submitted.map((a) => attemptPercentage(a))) : null, last: submitted[0] || null };
  }

  /* Only quizzes the student actually started or submitted are returned here.
     Unattempted/future quizzes are never listed and this endpoint is not a
     launchpad: lesson quizzes are answered inline inside their lesson page. */
  async function listQuizzes() {
    const user = requireUser();
    const quizzes = db().quizzes.filter((q) => q.published).map((q) => {
      const status = quizStatus(q, user);
      const course = courseById(q.courseId);
      const unlimited = isUnlimitedAttempts(q);
      const last = status.last || null;
      return {
        ...q,
        courseTitle: course?.title || null,
        questionCount: (q.questions || []).length,
        totalPoints: (q.questions || []).reduce((s, x) => s + (x.points || 1), 0),
        status: status.state,
        best: status.best,
        last,
        attemptsUsed: status.submitted.length,
        attemptsAllowed: unlimited ? null : Number(q.attemptsAllowed),
        isUnlimitedAttempts: unlimited,
        passed: hasPassedQuiz(user.id, q),
        openAttempt: status.open || null,
        lastResult: status.open ? "in_progress" : last ? (attemptPassed(last, q) ? "passed" : "failed") : null
      };
    }).filter((q) => q.attemptsUsed > 0 || q.openAttempt);
    return {
      attempted: quizzes,
      available: [],
      upcoming: [],
      inProgress: quizzes.filter((q) => q.openAttempt),
      completed: quizzes.filter((q) => q.best !== null),
      passed: quizzes.filter((q) => q.passed),
      failed: quizzes.filter((q) => q.best !== null && !q.passed)
    };
  }

  async function getQuiz(id) {
    const user = requireUser();
    const quiz = db().quizzes.find((q) => q.id === id);
    if (!quiz || !quiz.published || !Array.isArray(quiz.questions) || !quiz.questions.length) throw new Error("NOT_FOUND");
    if (quiz.lessonId) {
      const found = lessonById(quiz.lessonId);
      if (!found || !canOpen(found.course, found.lesson, user)) throw new Error("LESSON_LOCKED");
    }
    const course = courseById(quiz.courseId);
    return {
      ...sanitizeQuizForStudent(quiz, user),
      courseTitle: course?.title || null
    };
  }

  async function startQuiz(id) {
    const user = requireUser();
    const quiz = db().quizzes.find((q) => q.id === id);
    if (!quiz || !quiz.published) throw new Error("NOT_FOUND");
    if (!Array.isArray(quiz.questions) || !quiz.questions.length) throw new Error("QUIZ_EMPTY");
    if (quiz.lessonId) {
      const found = lessonById(quiz.lessonId);
      if (!found || !canOpen(found.course, found.lesson, user)) throw new Error("LESSON_LOCKED");
      /* A lesson quiz opens only after the lesson content has been completed. */
      if (!lessonContentCompleted(user.id, found.lesson)) throw new Error("LESSON_NOT_COMPLETED");
    }
    const status = quizStatus(quiz, user);
    if (status.state === "upcoming") throw new Error("QUIZ_NOT_OPEN");
    if (status.state === "closed") throw new Error("QUIZ_CLOSED");
    if (status.open) return status.open;
    const unlimited = isUnlimitedAttempts(quiz);
    if (!unlimited && status.submitted.length >= Number(quiz.attemptsAllowed)) throw new Error("ATTEMPTS_EXHAUSTED");

    const allQuestions = quiz.questions || [];
    let pickedIds = allQuestions.map((q) => q.id);
    const limit = Number(quiz.questionLimit);
    if (Number.isInteger(limit) && limit > 0 && limit < allQuestions.length) {
      const indices = allQuestions.map((_, i) => i);
      for (let i = indices.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      const chosen = new Set(indices.slice(0, limit));
      pickedIds = allQuestions.filter((_, i) => chosen.has(i)).map((q) => q.id);
    }

    const mins = Number(quiz.minutes || 0);
    const attempt = {
      id: CA.store.nextId("at"),
      userId: user.id,
      quizId: id,
      lessonId: quiz.lessonId || null,
      questionIds: pickedIds,
      answers: {},
      startedAt: now(),
      submittedAt: null,
      score: null,
      total: null,
      percentage: null,
      passScore: Number(quiz.passScore ?? 60),
      passed: null,
      untimed: mins <= 0,
      expiresAt: mins > 0
        ? new Date(Date.now() + mins * 60000).toISOString()
        : new Date(Date.now() + 365 * 864e5).toISOString()
    };
    db().attempts.push(attempt);
    save();
    return attempt;
  }

  async function saveQuizAnswers(attemptId, answers) {
    const user = requireUser();
    const attempt = db().attempts.find((a) => a.id === attemptId && a.userId === user.id);
    if (!attempt || attempt.submittedAt) throw new Error("ATTEMPT_CLOSED");
    if (!attempt.untimed && new Date(attempt.expiresAt).getTime() + 10000 < Date.now()) throw new Error("ATTEMPT_EXPIRED");
    attempt.answers = answers && typeof answers === "object" ? { ...answers } : {};
    save();
    return true;
  }

  function isCorrect(question, given) {
    if (!question) return false;
    if (question.type === "multi") {
      const norm = (arr) => [...new Set((Array.isArray(arr) ? arr : []).map(Number).filter(Number.isInteger))].sort((a, b) => a - b);
      const g = norm(given);
      const a = norm(question.answer);
      return a.length > 0 && g.length === a.length && g.every((v, i) => v === a[i]);
    }
    if (question.type === "order") {
      return Array.isArray(given) && Array.isArray(question.answer) && given.length === question.answer.length && given.every((v, i) => Number(v) === Number(question.answer[i]));
    }
    if (["short", "output", "complete"].includes(question.type)) {
      const accepted = (Array.isArray(question.answer) ? question.answer : [question.answer]).map((x) => String(x).trim().toLowerCase());
      return accepted.includes(String(given ?? "").trim().toLowerCase());
    }
    return given !== undefined && given !== null && String(given).trim() !== "" && String(given) === String(question.answer);
  }

  function attemptQuestions(attempt, quiz) {
    const all = quiz?.questions || [];
    if (Array.isArray(attempt?.questionIds) && attempt.questionIds.length) {
      const set = new Set(attempt.questionIds);
      const filtered = all.filter((q) => set.has(q.id));
      if (filtered.length) return filtered;
    }
    return all;
  }

  function gradeAndFinalizeAttempt(attempt, quiz) {
    const questions = attemptQuestions(attempt, quiz);
    const results = questions.map((q) => ({
      questionId: q.id,
      correct: isCorrect(q, attempt.answers?.[q.id]),
      given: attempt.answers?.[q.id] ?? null,
      answer: q.answer,
      explanation: q.explanation,
      points: q.points || 1
    }));
    attempt.total = questions.reduce((s, q) => s + (q.points || 1), 0);
    attempt.score = results.filter((r) => r.correct).reduce((s, r) => s + r.points, 0);
    attempt.percentage = attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 100;
    attempt.passScore = Number(quiz.passScore ?? 60);
    attempt.passed = attempt.percentage >= attempt.passScore;
    attempt.lessonId = attempt.lessonId || quiz.lessonId || null;
    attempt.submittedAt = now();
    return { results, questions };
  }

  async function submitQuiz(attemptId) {
    const user = requireUser();
    const attempt = db().attempts.find((a) => a.id === attemptId && a.userId === user.id);
    if (!attempt) throw new Error("NOT_FOUND");
    const quiz = db().quizzes.find((q) => q.id === attempt.quizId);
    if (!quiz) throw new Error("NOT_FOUND");

    if (attempt.submittedAt) {
      /* Stale/retry submit: recompute everything from persisted state. */
      const payload = submitPayload(attempt, quiz, undefined, user);
      return { ...payload, alreadySubmitted: true, xpGained: 0 };
    }

    const { results } = gradeAndFinalizeAttempt(attempt, quiz);
    const passed = attemptPassed(attempt, quiz);
    attempt.passed = passed;
    let xpGained = 0;
    const found = quiz.lessonId ? lessonById(quiz.lessonId) : null;

    if (found) {
      let row = progressOf(user.id, quiz.lessonId);
      if (!row) {
        row = {
          userId: user.id,
          lessonId: quiz.lessonId,
          status: "started",
          quizPassed: false,
          bestQuizScore: attempt.percentage,
          updatedAt: now()
        };
        db().progress.push(row);
      }
      row.bestQuizScore = Math.max(Number(row.bestQuizScore || 0), attempt.percentage);
      if (passed) {
        row.quizPassed = true;
        row.passedAttemptId = row.passedAttemptId || attempt.id;
      }
      /* Content completion is recorded only by completeLesson. Passing a quiz
         never forces status="completed"; progression goes through the unified
         check (content completed AND every required quiz passed). */
      row.updatedAt = now();
    }

    save();
    if (attempt.score > 0) {
      const quizXp = attempt.score * 10;
      if (award(user.id, "quiz", quiz.id, quizXp, T("نتيجة اختبار: ", "Quiz result: ").ar + CA.pick(quiz.title))) {
        xpGained += quizXp;
      }
    }
    checkBadges(user.id);
    const pct = attemptPercentage(attempt);
    notify(
      user.id,
      "exam",
      T("نتيجة اختبار: ", "Quiz result: ") + CA.pick(quiz.title),
      passed
        ? T(`ناجح بنسبة ${pct}%.`, `Passed with ${pct}%.`)
        : T(`حصلت على ${pct}% (درجة النجاح ${attempt.passScore}%).`, `You scored ${pct}% (pass mark ${attempt.passScore}%).`),
      quiz.lessonId ? `#/lessons/${quiz.lessonId}` : `#/exams/${quiz.id}/result/${attempt.id}`
    );
    save();
    const payload = submitPayload(attempt, quiz, quiz.showAnswersAfter !== false ? results : null, user);
    return { ...payload, xpGained };
  }

  /* Shared response builder for submit/retry: pass/fail, lesson pass and next
     lesson all come from persisted attempts + the unified unlock check. */
  function submitPayload(attempt, quiz, results, user) {
    const passed = attemptPassed(attempt, quiz);
    const found = quiz.lessonId ? lessonById(quiz.lessonId) : null;
    const lessonPassed = found ? isLessonCompleted(user.id, found.lesson) : false;
    const nextLesson = passed && found ? nextLessonFor(user, quiz.lessonId) : null;
    const unlimited = isUnlimitedAttempts(quiz);
    const attemptsUsed = db().attempts.filter((a) => a.userId === user.id && a.quizId === quiz.id && a.submittedAt).length;
    const safeQuiz = quiz.showAnswersAfter !== false
      ? quiz
      : { ...quiz, questions: attemptQuestions(attempt, quiz).map(({ answer, explanation, ...q }) => q) };
    return {
      attempt,
      quiz: safeQuiz,
      results: results !== undefined ? results : (quiz.showAnswersAfter !== false ? reviewRows(attempt, quiz) : null),
      reviewAvailable: quiz.showAnswersAfter !== false,
      passed,
      percentage: attemptPercentage(attempt),
      passScore: Number(attempt.passScore ?? quiz.passScore ?? 60),
      lessonPassed,
      lessonId: quiz.lessonId || null,
      nextLesson,
      canRetry: passed ? false : (unlimited || attemptsUsed < Number(quiz.attemptsAllowed || 0)),
      attemptsUsed,
      attemptsAllowed: unlimited ? null : Number(quiz.attemptsAllowed)
    };
  }

  function reviewRows(attempt, quiz) {
    return attemptQuestions(attempt, quiz).map((q) => ({
      questionId: q.id, correct: isCorrect(q, attempt.answers?.[q.id]),
      given: attempt.answers?.[q.id] ?? null, answer: q.answer, explanation: q.explanation, points: q.points || 1
    }));
  }

  async function reviewAttempt(attemptId) {
    const user = requireUser();
    const attempt = db().attempts.find((a) => a.id === attemptId && a.userId === user.id);
    if (!attempt || !attempt.submittedAt) throw new Error("NOT_READY");
    const quiz = db().quizzes.find((q) => q.id === attempt.quizId);
    if (!quiz) throw new Error("NOT_FOUND");
    const qs = attemptQuestions(attempt, quiz);
    const passed = attemptPassed(attempt, quiz);
    const found = quiz.lessonId ? lessonById(quiz.lessonId) : null;
    const course = courseById(quiz.courseId);
    const base = {
      attempt: { ...attempt, passed },
      passed,
      percentage: attemptPercentage(attempt),
      passScore: Number(attempt.passScore ?? quiz.passScore ?? 60),
      lessonId: quiz.lessonId || null,
      courseTitle: course?.title || null,
      lessonTitle: found?.lesson?.title || null,
      lessonPassed: found ? isLessonCompleted(user.id, found.lesson) : false
    };
    if (!quiz.showAnswersAfter) {
      return {
        ...base,
        quiz: { ...quiz, title: quiz.title, questions: qs.map(({ answer, explanation, ...q }) => q) },
        results: null,
        reviewAvailable: false
      };
    }
    return { ...base, quiz: { ...quiz, questions: qs }, results: reviewRows(attempt, quiz), reviewAvailable: true };
  }

  /* Academic record: only what the student actually started/attempted/submitted.
     Quiz rows come from persisted attempts (never unattempted/future quizzes);
     assignment rows are assignment-type lessons received in enrolled courses. */
  async function getAcademicRecord() {
    const user = requireUser();
    await closeExpiredAttempts();
    const data = db();
    const lessonsIndex = new Map();
    for (const c of data.courses) for (const l of lessonsOf(c)) lessonsIndex.set(l.id, { lesson: l, course: c });
    const enrollmentByCourse = new Map(data.enrollments.filter((e) => e.userId === user.id).map((e) => [e.courseId, e]));
    const rows = [];

    for (const attempt of data.attempts) {
      if (attempt.userId !== user.id) continue;
      const quiz = data.quizzes.find((q) => q.id === attempt.quizId);
      if (!quiz) continue;
      const lessonId = quiz.lessonId || attempt.lessonId || null;
      const found = lessonId ? lessonsIndex.get(lessonId) : null;
      const course = (quiz.courseId && data.courses.find((c) => c.id === quiz.courseId)) || found?.course || null;
      const submitted = !!attempt.submittedAt;
      const passed = submitted ? attemptPassed(attempt, quiz) : null;
      const unlimited = isUnlimitedAttempts(quiz);
      rows.push({
        kind: "quiz",
        id: `quiz-${attempt.id}`,
        attemptId: attempt.id,
        quizId: quiz.id,
        lessonId,
        title: quiz.title,
        courseId: course?.id || quiz.courseId || null,
        courseTitle: course?.title || null,
        lessonTitle: found?.lesson?.title || null,
        status: !submitted ? "in_progress" : passed ? "passed" : "failed",
        passed,
        score: attempt.score,
        total: attempt.total,
        percentage: attemptPercentage(attempt),
        passScore: Number(attempt.passScore ?? quiz.passScore ?? 60),
        startedAt: attempt.startedAt || null,
        submittedAt: attempt.submittedAt || null,
        expiresAt: attempt.expiresAt || null,
        untimed: !!attempt.untimed,
        attemptsAllowed: unlimited ? null : Number(quiz.attemptsAllowed),
        attemptsUsed: data.attempts.filter((a) => a.userId === user.id && a.quizId === quiz.id && a.submittedAt).length,
        reviewAvailable: submitted && quiz.showAnswersAfter !== false,
        sortAt: attempt.submittedAt || attempt.startedAt || now(),
        href: lessonId ? `#/lessons/${lessonId}` : (quiz.id ? `#/exams/${quiz.id}/result/${attempt.id}` : "#/exams")
      });
    }

    for (const [courseId, enrollment] of enrollmentByCourse) {
      const course = courseById(courseId);
      if (!course || !course.published) continue;
      for (const lesson of lessonsOf(course)) {
        if (lesson.type !== "assignment") continue;
        const row = progressOf(user.id, lesson.id) || null;
        if (!row && !canOpen(course, lesson, user)) continue;
        const contentDone = row?.status === "completed";
        const required = requiredQuizzesOf(lesson.id);
        const quizPending = contentDone && required.some((q) => !hasPassedQuiz(user.id, q));
        const passedLesson = isLessonCompleted(user.id, lesson);
        const submittedAt = contentDone ? (row?.completedAt || row?.updatedAt || null) : null;
        const startedAt = row?.updatedAt || row?.completedAt || null;
        rows.push({
          kind: "assignment",
          id: `assignment-${lesson.id}`,
          lessonId: lesson.id,
          title: lesson.title,
          courseId: course.id,
          courseTitle: course.title,
          lessonTitle: lesson.title,
          status: contentDone ? "completed" : row ? "in_progress" : "received",
          passed: passedLesson,
          quizPending,
          receivedAt: row?.updatedAt || enrollment?.enrolledAt || null,
          startedAt,
          submittedAt,
          hasQuiz: required.length > 0,
          sortAt: submittedAt || startedAt || enrollment?.enrolledAt || now(),
          href: `#/lessons/${lesson.id}`
        });
      }
    }

    rows.sort((a, b) => new Date(b.sortAt || 0) - new Date(a.sortAt || 0));
    const isQuiz = (r) => r.kind === "quiz";
    const counts = {
      all: rows.length,
      quiz: rows.filter(isQuiz).length,
      assignment: rows.filter((r) => r.kind === "assignment").length,
      in_progress: rows.filter((r) => r.status === "in_progress" || r.status === "received").length,
      completed: rows.filter((r) => (isQuiz(r) ? !!r.submittedAt : r.status === "completed")).length,
      passed: rows.filter((r) => r.passed === true).length,
      failed: rows.filter((r) => r.status === "failed").length
    };
    const submittedQuizzes = rows.filter((r) => isQuiz(r) && r.submittedAt);
    const stats = {
      average: submittedQuizzes.length ? Math.round(submittedQuizzes.reduce((s, r) => s + (Number(r.percentage) || 0), 0) / submittedQuizzes.length) : 0,
      attempts: submittedQuizzes.length,
      passed: submittedQuizzes.filter((r) => r.passed === true).length,
      failed: submittedQuizzes.filter((r) => r.passed === false).length,
      inProgress: counts.in_progress,
      assignments: counts.assignment
    };
    return { rows, counts, stats };
  }

  async function closeExpiredAttempts() {
    const user = currentUser();
    if (!user) return;
    let changed = false;
    db().attempts.filter((a) => a.userId === user.id && !a.submittedAt && !a.untimed && new Date(a.expiresAt).getTime() < Date.now()).forEach((a) => {
      const quiz = db().quizzes.find((q) => q.id === a.quizId);
      if (!quiz) return;
      gradeAndFinalizeAttempt(a, quiz);
      changed = true;
    });
    if (changed) save();
  }

  /* ------------------------------ challenges ----------------------------- */
  async function listChallenges(filters = {}) {
    const user = requireUser();
    const passed = new Set(passedChallenges(user.id));
    const submissions = db().submissions.filter((s) => s.userId === user.id);
    let rows = db().challenges.filter((c) => c.published).map((c) => {
      const own = submissions.filter((s) => s.challengeId === c.id);
      return {
        ...c, solved: passed.has(c.id), attempts: own.length,
        lastStatus: own.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.status || null,
        successRate: Math.max(12, Math.min(96, 72 - own.filter((s) => s.status === "failed").length * 8)),
        testCount: c.publicTests.length + c.hiddenTests.length
      };
    });
    const { difficulty = "all", language = "all", status = "all", q = "" } = filters;
    if (difficulty !== "all") rows = rows.filter((c) => c.difficulty === difficulty);
    if (language !== "all") rows = rows.filter((c) => c.language === language);
    if (status === "solved") rows = rows.filter((c) => c.solved);
    if (status === "unsolved") rows = rows.filter((c) => !c.solved);
    if (q.trim()) rows = rows.filter((c) => (CA.pick(c.title) + c.description + c.language).toLowerCase().includes(q.toLowerCase()));
    return rows;
  }

  async function getChallenge(id) {
    const user = requireUser();
    const challenge = db().challenges.find((c) => c.id === id && c.published);
    if (!challenge) throw new Error("NOT_FOUND");
    const own = db().submissions.filter((s) => s.userId === user.id && s.challengeId === id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return {
      ...challenge,
      hiddenCount: challenge.hiddenTests.length,
      hiddenTests: undefined,
      solved: own.some((s) => s.status === "passed"),
      submissions: own
    };
  }

  async function submitChallenge(id, code) {
    const user = requireUser();
    const challenge = db().challenges.find((c) => c.id === id && c.published);
    if (!challenge) throw new Error("NOT_FOUND");
    if (!String(code || "").trim()) throw new Error("EMPTY_CODE");
    let status = "pending", result = null;
    if (!challenge.manualReview && challenge.language === "JavaScript") {
      const outcome = await CA.judge.run({ code, entry: challenge.entry, tests: [...challenge.publicTests, ...challenge.hiddenTests], timeout: 4000 });
      result = { passed: outcome.passed, total: outcome.total, runtime: outcome.runtime, failures: outcome.results.filter((r) => !r.pass).map((r) => ({ index: r.index, hidden: r.index >= challenge.publicTests.length, error: r.error })) };
      status = outcome.passed === outcome.total ? "passed" : "failed";
    }
    const submission = { id: CA.store.nextId("cs"), userId: user.id, challengeId: id, code, status, result, createdAt: now() };
    db().submissions.unshift(submission);
    save();
    if (status === "passed") {
      award(user.id, "challenge", id, challenge.xp, T("حل تحدي: ", "Solved challenge: ").ar + CA.pick(challenge.title));
      checkBadges(user.id);
      notify(user.id, "challenge", T("تم قبول الحل", "Solution accepted"), T(`حصلت على ${challenge.xp} XP.`, `You earned ${challenge.xp} XP.`), `#/challenges/${id}`);
    }
    return { submission, challenge, result };
  }

  async function reviewChallengeSubmission(id, status, note = "") {
    const reviewer = requireRole("teacher", "admin");
    const sub = db().submissions.find((s) => s.id === id);
    if (!sub) throw new Error("NOT_FOUND");
    if (!["passed", "failed"].includes(status)) throw new Error("INVALID_STATUS");
    sub.status = status;
    sub.reviewerNote = note;
    sub.reviewedBy = reviewer.id;
    save();
    if (status === "passed") {
      const challenge = db().challenges.find((c) => c.id === sub.challengeId);
      award(sub.userId, "challenge", sub.challengeId, challenge?.xp || 0, T("قبول حل تحدٍ", "Challenge solution accepted"));
      notify(sub.userId, "challenge", T("تمت مراجعة حلك", "Your solution was reviewed"), note || T("تم قبول الحل.", "Your solution was accepted."), `#/challenges/${sub.challengeId}`);
    }
    return sub;
  }

  /* ------------------------------- projects ------------------------------ */
  async function listProjects(scope = "mine") {
    const user = requireUser();
    const rows = scope === "review" && ["teacher", "admin"].includes(user.role)
      ? db().projects.filter((p) => ["submitted", "under_review", "needs_changes", "accepted"].includes(p.status))
      : db().projects.filter((p) => p.ownerId === user.id);
    return rows.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).map((p) => ({ ...p, owner: db().profiles.find((u) => u.id === p.ownerId) }));
  }
  async function getProject(id) {
    const user = requireUser();
    const project = db().projects.find((p) => p.id === id);
    if (!project) throw new Error("NOT_FOUND");
    const owner = project.ownerId === user.id;
    if (!owner && !["teacher", "admin"].includes(user.role)) throw new Error("FORBIDDEN");
    return { ...project, owner: db().profiles.find((p) => p.id === project.ownerId), isOwner: owner, canReview: !owner && ["teacher", "admin"].includes(user.role) };
  }
  async function createProject(data) {
    const user = requireUser();
    const project = {
      id: CA.store.nextId("p"), ownerId: user.id,
      name: data.name || T("مشروع جديد", "New project"), description: data.description || "",
      language: data.language || "JavaScript", visibility: data.visibility || "private",
      status: "draft", createdAt: now(), updatedAt: now(), grade: null, feedback: "",
      files: [{ name: "index.html", content: "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <title>New project</title>\n</head>\n<body>\n  <h1>Hello, Code Academy</h1>\n</body>\n</html>\n" }]
    };
    db().projects.unshift(project);
    save();
    giveBadge(user.id, "project_builder");
    return project;
  }
  async function saveProject(id, patch) {
    const user = requireUser();
    const project = db().projects.find((p) => p.id === id);
    if (!project || project.ownerId !== user.id) throw new Error("FORBIDDEN");
    if (project.status === "accepted" || project.status === "under_review") throw new Error("PROJECT_LOCKED");
    Object.assign(project, { ...patch, status: project.status === "needs_changes" ? "needs_changes" : "draft", updatedAt: now() });
    save();
    return project;
  }
  async function submitProject(id, description) {
    const user = requireUser();
    const project = db().projects.find((p) => p.id === id && p.ownerId === user.id);
    if (!project) throw new Error("FORBIDDEN");
    if (!project.files.some((f) => f.content.trim())) throw new Error("EMPTY_PROJECT");
    project.status = "submitted";
    if (description !== undefined) project.description = description;
    project.submittedAt = now();
    project.updatedAt = now();
    save();
    const teachers = db().profiles.filter((p) => p.role === "teacher");
    teachers.slice(0, 2).forEach((t) => notify(t.id, "submission", T("تسليم جديد", "New submission"), T("تم تسليم مشروع للمراجعة.", "A project was submitted for review."), `#/projects/${id}`));
    return project;
  }
  async function reviewProject(id, { status, grade, feedback }) {
    const reviewer = requireRole("teacher", "admin");
    const project = db().projects.find((p) => p.id === id);
    if (!project) throw new Error("NOT_FOUND");
    if (!["accepted", "needs_changes", "under_review"].includes(status)) throw new Error("INVALID_STATUS");
    project.status = status;
    if (grade !== undefined) project.grade = grade === "" ? null : Number(grade);
    if (feedback !== undefined) project.feedback = feedback;
    project.reviewedBy = reviewer.id;
    project.updatedAt = now();
    save();
    if (status === "accepted") award(project.ownerId, "project", id, 40, T("قبول مشروع", "Project accepted"));
    notify(project.ownerId, "project", T("تقييم مشروعك", "Project review"), feedback || (status === "accepted" ? T("تم قبول المشروع.", "Project accepted.") : T("تحتاج بعض التعديلات.", "Some changes are needed.")), `#/projects/${id}`);
    return project;
  }
  async function deleteProject(id) {
    const user = requireUser();
    const project = db().projects.find((p) => p.id === id);
    if (!project) throw new Error("NOT_FOUND");
    if (project.ownerId !== user.id && user.role !== "admin") throw new Error("FORBIDDEN");
    db().projects = db().projects.filter((p) => p.id !== id);
    save();
  }

  /* ------------------------------- profile ------------------------------- */
  async function getProfile(id) {
    const data = db();
    const profile = data.profiles.find((p) => p.id === id);
    if (!profile) throw new Error("NOT_FOUND");
    const achievements = data.userBadges.filter((b) => b.userId === id).map((b) => ({ ...b, badge: data.badges.find((x) => x.code === b.code) }));
    return {
      ...profile,
      level: profile.level || levelFor(profile.xp),
      xpIntoLevel: xpIntoLevel(profile.xp),
      nextLevelXp: Number(data.settings.levelSize || 250),
      achievements,
      coursesCompleted: completedCourses(id).length,
      lessonsCompleted: countCompletedLessons(id),
      rank: ranking("all").find((r) => r.id === id)?.rank || null
    };
  }
  async function updateProfile(patch) {
    const user = requireUser();
    const allowed = ["name", "bio", "interests", "skills", "avatarColor", "dailyGoal", "prefs"];
    const profile = db().profiles.find((p) => p.id === user.id);
    for (const key of allowed) if (patch[key] !== undefined) profile[key] = patch[key];
    profile.updatedAt = now();
    save();
    return getProfile(user.id);
  }

  /* ---------------------------- notifications ---------------------------- */
  async function listNotifications() {
    const user = requireUser();
    return db().notifications.filter((n) => n.userId === user.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  async function unreadCount() {
    const user = currentUser();
    if (!user) return 0;
    return db().notifications.filter((n) => n.userId === user.id && !n.readAt).length;
  }
  async function markNotification(id) {
    const user = requireUser();
    const n = db().notifications.find((x) => x.id === id && x.userId === user.id);
    if (n) { n.readAt = now(); save(); }
  }
  async function markAllNotifications() {
    const user = requireUser();
    db().notifications.filter((n) => n.userId === user.id && !n.readAt).forEach((n) => { n.readAt = now(); });
    save();
  }
  async function deleteNotification(id) {
    const user = requireUser();
    db().notifications = db().notifications.filter((n) => !(n.id === id && n.userId === user.id));
    save();
  }

  /* ------------------------------ dashboard ------------------------------ */
  async function dashboard() {
    requireUser();
    await closeExpiredAttempts();
    const user = currentUser();
    const data = db();
    const myCourses = data.enrollments.filter((e) => e.userId === user.id).map((e) => courseById(e.courseId)).filter(Boolean);
    const cards = myCourses.map((c) => courseCard(c, user));
    const inProgress = cards.filter((c) => c.progress < 100).sort((a, b) => {
      const lastA = data.progress.filter((p) => p.userId === user.id && lessonsOf(a).some((l) => l.id === p.lessonId)).map((p) => p.updatedAt).sort().pop();
      const lastB = data.progress.filter((p) => p.userId === user.id && lessonsOf(b).some((l) => l.id === p.lessonId)).map((p) => p.updatedAt).sort().pop();
      return new Date(lastB || 0) - new Date(lastA || 0);
    });
    const week = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = localDay(d);
      const lessons = data.progress.filter((p) => p.userId === user.id && p.status === "completed" && localDay(p.updatedAt) === key).length;
      const minutes = data.progress.filter((p) => p.userId === user.id && p.status === "completed" && localDay(p.updatedAt) === key)
        .map((p) => lessonById(p.lessonId)?.lesson.minutes || 0).reduce((s, n) => s + n, 0);
      const challenges = data.submissions.filter((s) => s.userId === user.id && localDay(s.createdAt) === key).length;
      const xp = data.xpLedger.filter((x) => x.userId === user.id && localDay(x.createdAt) === key).reduce((s, x) => s + x.amount, 0);
      week.push({ date: key, lessons, minutes, challenges, xp, label: d.toISOString() });
    }
    const todayXp = data.xpLedger.filter((x) => x.userId === user.id && localDay(x.createdAt) === today()).reduce((s, x) => s + x.amount, 0);
    const recent = [
      ...data.xpLedger.filter((x) => x.userId === user.id).slice(0, 6).map((x) => ({ type: x.source, title: x.reason, xp: x.amount, at: x.createdAt })),
      ...data.submissions.filter((s) => s.userId === user.id).slice(0, 2).map((s) => ({ type: "challenge", title: T("محاولة تحدٍ", "Challenge attempt"), xp: 0, at: s.createdAt })),
      ...data.userBadges.filter((b) => b.userId === user.id).slice(0, 2).map((b) => ({ type: "badge", title: data.badges.find((x) => x.code === b.code)?.name || b.code, xp: 0, at: b.earnedAt }))
    ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
    /* Lesson quizzes are answered inline and never appear as dashboard tasks. */
    const quizzes = data.quizzes.filter((q) => q.published && !q.lessonId);
    const upcoming = quizzes.filter((q) => {
      const st = quizStatus(q, user);
      return st.state === "available" && !st.submitted.length && q.deadline && new Date(q.deadline) > new Date();
    }).map((q) => ({ kind: "exam", id: q.id, title: q.title, at: q.deadline, meta: `${q.questions.length} ${T("أسئلة", "questions")}`, href: "#/exams" }))
      .sort((a, b) => new Date(a.at) - new Date(b.at)).slice(0, 3);
    const allCards = cards;
    return {
      user,
      stats: {
        courses: myCourses.length,
        lessons: countCompletedLessons(user.id),
        xp: user.xp,
        streak: user.streak || 0,
        challenges: passedChallenges(user.id).length,
        quizAverage: quizAverage(user.id),
        dailyGoal: user.dailyGoal || 60,
        todayXp
      },
      level: levelFor(user.xp),
      xpIntoLevel: xpIntoLevel(user.xp),
      levelSize: Number(data.settings.levelSize || 250),
      rank: ranking("all").find((r) => r.id === user.id)?.rank || null,
      continueCourses: inProgress.slice(0, 3),
      completedCourses: allCards.filter((c) => c.progress === 100),
      week,
      recent,
      upcoming,
      badges: data.userBadges.filter((b) => b.userId === user.id).slice(-3).reverse().map((b) => ({ ...b, badge: data.badges.find((x) => x.code === b.code) })),
      unread: data.notifications.filter((n) => n.userId === user.id && !n.readAt).length,
      mode: "demo"
    };
  }

  async function leaderboard(period = "all") {
    requireUser();
    return ranking(period);
  }

  async function achievements() {
    const user = requireUser();
    const data = db();
    const earned = data.userBadges.filter((b) => b.userId === user.id);
    const challenges = passedChallenges(user.id);
    const quizzes = data.attempts.filter((a) => a.userId === user.id && a.submittedAt);
    const counts = {
      lessons: countCompletedLessons(user.id), quizzes: quizzes.length,
      perfect: quizzes.filter((a) => a.total && a.score === a.total).length,
      challenges: challenges.length, projects: data.projects.filter((p) => p.ownerId === user.id).length,
      courses: completedCourses(user.id).length, streak: user.streak || 0,
      rank: ranking("all").find((r) => r.id === user.id)?.rank || 99,
      night: data.progress.filter((p) => p.userId === user.id && new Date(p.updatedAt).getHours() < 5).length
    };
    return {
      user,
      level: levelFor(user.xp), xp: user.xp, xpIntoLevel: xpIntoLevel(user.xp), levelSize: Number(data.settings.levelSize || 250),
      badges: data.badges.map((b) => {
        const mine = earned.find((e) => e.code === b.code);
        const current = counts[b.condition.kind] ?? 0;
        const target = b.condition.value;
        const met = b.code === "top_ten" ? current <= target : current >= target;
        return { ...b, earned: !!mine, earnedAt: mine?.earnedAt || null, progress: met ? 100 : CA.util.pct(current, target), current, target };
      }),
      counts
    };
  }

  async function reviewCourse(courseId, rating, comment) {
    const user = requireUser();
    const course = courseById(courseId);
    if (!course) throw new Error("NOT_FOUND");
    if (!enrolled(user.id, courseId)) throw new Error("ENROLL_REQUIRED");
    const completed = completedSet(user.id, course).size;
    if (!completed) throw new Error("LEARN_FIRST");
    if (db().reviews.some((r) => r.courseId === courseId && r.userId === user.id)) throw new Error("ALREADY_REVIEWED");
    const review = { id: CA.store.nextId("r"), courseId, userId: user.id, rating: CA.util.clamp(Number(rating) || 5, 1, 5), comment: String(comment || "").slice(0, 500), createdAt: now() };
    db().reviews.unshift(review);
    const all = db().reviews.filter((r) => r.courseId === courseId);
    course.rating = Math.round((all.reduce((s, r) => s + r.rating, 0) / all.length) * 10) / 10;
    course.ratingCount = all.length;
    save();
    return review;
  }

  async function search(q) {
    const user = requireUser();
    const needle = String(q || "").trim().toLowerCase();
    if (!needle) return { courses: [], lessons: [], challenges: [], projects: [] };
    const data = db();
    const courses = data.courses.filter((c) => c.published).filter((c) => (CA.pick(c.title) + CA.pick(c.description) + c.language).toLowerCase().includes(needle)).slice(0, 6);
    const lessons = [];
    for (const c of data.courses.filter((x) => x.published)) {
      for (const l of lessonsOf(c)) {
        if ((CA.pick(l.title) + CA.pick(c.title)).toLowerCase().includes(needle)) lessons.push({ lesson: l, course: c });
        if (lessons.length >= 6) break;
      }
    }
    const challenges = data.challenges.filter((c) => c.published && (CA.pick(c.title) + c.description).toLowerCase().includes(needle)).slice(0, 6);
    const projects = data.projects.filter((p) => p.ownerId === user.id && (CA.pick(p.name) + p.description).toLowerCase().includes(needle)).slice(0, 4);
    return { courses, lessons: lessons.slice(0, 6), challenges, projects };
  }

  /* ------------------------------- community ----------------------------- */
  async function listCommunity() {
    requireUser();
    const posts = db().community.filter((p) => !p.parentId);
    return posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map((p) => ({
      ...p, author: db().profiles.find((u) => u.id === p.userId),
      replies: db().community.filter((r) => r.parentId === p.id).map((r) => ({ ...r, author: db().profiles.find((u) => u.id === r.userId) }))
    }));
  }
  async function createPost(body, parentId = null) {
    const user = requireUser();
    if (!String(body || "").trim()) throw new Error("EMPTY");
    const post = { id: CA.store.nextId("post"), userId: user.id, body: { ar: body, en: body }, createdAt: now(), parentId };
    db().community.unshift(post);
    save();
    return post;
  }
  async function deletePost(id) {
    const user = requireUser();
    const post = db().community.find((p) => p.id === id);
    if (!post) return;
    if (post.userId !== user.id && user.role !== "admin") throw new Error("FORBIDDEN");
    db().community = db().community.filter((p) => p.id !== id && p.parentId !== id);
    save();
  }

  /* -------------------------------- teacher ------------------------------ */
  function ownedCourses(userId) {
    return db().courses.filter((c) => c.instructorId === userId);
  }

  async function teacherOverview() {
    const user = requireRole("teacher", "admin");
    const data = db();
    const courses = user.role === "admin" ? data.courses : ownedCourses(user.id);
    const courseIds = courses.map((c) => c.id);
    const enrollments = data.enrollments.filter((e) => courseIds.includes(e.courseId));
    const students = [...new Set(enrollments.map((e) => e.userId))];
    const lessonIds = courses.flatMap((c) => lessonsOf(c).map((l) => l.id));
    const progress = data.progress.filter((p) => lessonIds.includes(p.lessonId));
    const completions = courses.map((c) => {
      const ids = lessonsOf(c).map((l) => l.id);
      const en = enrollments.filter((e) => e.courseId === c.id);
      const possible = ids.length * en.length;
      const done = progress.filter((p) => ids.includes(p.lessonId) && en.some((e) => e.userId === p.userId)).length;
      return possible ? Math.round((done / possible) * 100) : 0;
    });
    const quizIds = data.quizzes.filter((q) => courseIds.includes(q.courseId)).map((q) => q.id);
    const attempts = data.attempts.filter((a) => quizIds.includes(a.quizId) && a.submittedAt);
    const avgQuiz = attempts.length ? Math.round(attempts.reduce((s, a) => s + (a.total ? (a.score / a.total) * 100 : 0), 0) / attempts.length) : 0;
    const pending = data.projects.filter((p) => p.status === "submitted").length + data.submissions.filter((s) => s.status === "pending").length;
    return {
      courses: courses.length,
      published: courses.filter((c) => c.published).length,
      students: students.length,
      lessons: lessonIds.length,
      completion: completions.length ? Math.round(completions.reduce((s, n) => s + n, 0) / completions.length) : 0,
      quizAverage: avgQuiz,
      pending,
      coursesList: courses.map((c) => ({ ...courseCard(c, user), students: data.enrollments.filter((e) => e.courseId === c.id).length })),
      recent: data.audit.filter((a) => a.actorId === user.id).slice(0, 4),
      activity: data.notifications.filter((n) => n.userId === user.id).slice(0, 5)
    };
  }

  async function teacherStudents() {
    const user = requireRole("teacher", "admin");
    const data = db();
    const courses = user.role === "admin" ? data.courses : ownedCourses(user.id);
    const ids = courses.map((c) => c.id);
    const userIds = [...new Set(data.enrollments.filter((e) => ids.includes(e.courseId)).map((e) => e.userId))];
    return userIds.map((id) => {
      const p = data.profiles.find((x) => x.id === id);
      const studentCourses = data.enrollments.filter((e) => e.userId === id && ids.includes(e.courseId));
      const totalLessons = studentCourses.reduce((s, e) => s + lessonsOf(courseById(e.courseId)).length, 0);
      const done = data.progress.filter((x) => x.userId === id && x.status === "completed" && studentCourses.some((e) => lessonsOf(courseById(e.courseId)).some((l) => l.id === x.lessonId))).length;
      const attempts = data.attempts.filter((a) => a.userId === id && a.submittedAt && data.quizzes.filter((q) => ids.includes(q.courseId)).some((q) => q.id === a.quizId));
      return {
        ...p, enrolledCourses: studentCourses.length,
        progress: totalLessons ? Math.round((done / totalLessons) * 100) : 0,
        completedLessons: done,
        quizAverage: attempts.length ? Math.round(attempts.reduce((s, a) => s + (a.total ? (a.score / a.total) * 100 : 0), 0) / attempts.length) : 0,
        courseNames: studentCourses.map((e) => CA.pick(courseById(e.courseId).title)).join(", ")
      };
    }).sort((a, b) => b.progress - a.progress);
  }

  async function teacherSubmissions() {
    requireRole("teacher", "admin");
    const data = db();
    const projects = data.projects.filter((p) => ["submitted", "under_review", "needs_changes"].includes(p.status)).map((p) => ({ kind: "project", ...p, owner: data.profiles.find((u) => u.id === p.ownerId) }));
    const challenges = data.submissions.filter((s) => s.status === "pending").map((s) => ({ kind: "challenge", ...s, owner: data.profiles.find((u) => u.id === s.userId), challenge: data.challenges.find((c) => c.id === s.challengeId) }));
    return [...projects, ...challenges].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  }

  async function teacherReports() {
    requireRole("teacher", "admin");
    const user = currentUser();
    const data = db();
    const courses = user.role === "admin" ? data.courses : ownedCourses(user.id);
    return courses.map((c) => {
      const en = data.enrollments.filter((e) => e.courseId === c.id);
      const ids = lessonsOf(c).map((l) => l.id);
      const completions = en.map((e) => {
        const done = data.progress.filter((p) => p.userId === e.userId && ids.includes(p.lessonId) && p.status === "completed").length;
        return ids.length ? Math.round((done / ids.length) * 100) : 0;
      });
      const quizIds = data.quizzes.filter((q) => q.courseId === c.id).map((q) => q.id);
      const attempts = data.attempts.filter((a) => quizIds.includes(a.quizId) && a.submittedAt);
      return {
        id: c.id, title: c.title, students: en.length, lessons: ids.length,
        averageProgress: completions.length ? Math.round(completions.reduce((s, n) => s + n, 0) / completions.length) : 0,
        quizAverage: attempts.length ? Math.round(attempts.reduce((s, a) => s + (a.total ? (a.score / a.total) * 100 : 0), 0) / attempts.length) : 0,
        published: c.published, rating: c.rating, ratingCount: c.ratingCount
      };
    });
  }

  async function saveCourse(data) {
    const user = requireRole("teacher", "admin");
    const existing = data.id ? courseById(data.id) : null;
    if (existing && user.role === "teacher" && existing.instructorId !== user.id) throw new Error("FORBIDDEN");
    if (existing) {
      Object.assign(existing, {
        title: data.title || existing.title, description: data.description || existing.description,
        category: data.category || existing.category, level: data.level || existing.level,
        language: data.language || existing.language,
        price: data.price !== undefined ? Number(data.price) || 0 : existing.price,
        published: data.published ?? existing.published, featured: user.role === "admin" ? (data.featured ?? existing.featured) : existing.featured,
        instructorId: user.role === "admin" && data.instructorId ? data.instructorId : existing.instructorId,
        outcomes: data.outcomes || existing.outcomes, requirements: data.requirements || existing.requirements,
        sequential: data.sequential ?? existing.sequential,
        archived: data.archived ?? existing.archived, updatedAt: now()
      });
      audit(user, "course.update", existing.id, T("تحديث كورس", "Updated course"));
      save();
      return existing;
    }
    const id = CA.store.nextId("c");
    const created = {
      id, title: data.title || T("كورس جديد", "New course"), description: data.description || T("", ""),
      category: data.category || "cat-other", level: data.level || "beginner", language: data.language || "JavaScript",
      instructorId: user.role === "admin" && data.instructorId ? data.instructorId : user.id,
      published: !!data.published, featured: false, price: Number(data.price) || 0,
      sequential: data.sequential !== false,
      cover: { from: "#0d4436", to: "#071c18", glyph: "</>" }, duration: 0,
      outcomes: data.outcomes || { ar: [], en: [] }, requirements: data.requirements || { ar: [], en: [] },
      rating: 0, ratingCount: 0, modules: [], lessons: [], createdAt: now(), updatedAt: now(), archived: false
    };
    db().courses.push(created);
    audit(user, "course.create", id, T("إنشاء كورس", "Created course"));
    save();
    return created;
  }
  async function archiveCourse(id) {
    const user = requireRole("teacher", "admin");
    const course = courseById(id);
    if (!course) throw new Error("NOT_FOUND");
    if (user.role === "teacher" && course.instructorId !== user.id) throw new Error("FORBIDDEN");
    if (db().enrollments.some((e) => e.courseId === id)) throw new Error("HAS_ENROLLMENTS");
    course.archived = true;
    course.published = false;
    audit(user, "course.archive", id, T("أرشفة كورس", "Archived course"));
    save();
  }
  async function saveModule(courseId, data) {
    const user = requireRole("teacher", "admin");
    const course = courseById(courseId);
    if (!course) throw new Error("NOT_FOUND");
    if (user.role === "teacher" && course.instructorId !== user.id) throw new Error("FORBIDDEN");
    if (data.id) {
      const module = course.modules.find((m) => m.id === data.id);
      if (!module) throw new Error("NOT_FOUND");
      Object.assign(module, { title: data.title || module.title, description: data.description || module.description });
      save();
      return module;
    }
    const module = { id: CA.store.nextId("m"), title: data.title || T("وحدة جديدة", "New module"), description: data.description || T("", ""), lessons: [] };
    course.modules.push(module);
    save();
    return module;
  }
  async function deleteModule(courseId, moduleId) {
    const user = requireRole("teacher", "admin");
    const course = courseById(courseId);
    if (!course || (user.role === "teacher" && course.instructorId !== user.id)) throw new Error("FORBIDDEN");
    const module = (course.modules || []).find((m) => m.id === moduleId);
    const lessonIds = new Set((module?.lessons || []).map((l) => l.id));
    const doomed = attachmentRows().filter((a) => a.courseId === courseId
      && (a.moduleId === moduleId || (a.lessonId && lessonIds.has(a.lessonId))));
    await purgeAttachmentRows(doomed);
    course.modules = course.modules.filter((m) => m.id !== moduleId);
    course.lessons = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    save();
  }
  async function saveLesson(courseId, data) {
    const user = requireRole("teacher", "admin");
    const course = courseById(courseId);
    if (!course || (user.role === "teacher" && course.instructorId !== user.id)) throw new Error("FORBIDDEN");
    const module = course.modules.find((m) => m.id === data.moduleId);
    if (!module) throw new Error("MODULE_REQUIRED");
    let lesson;
    if (data.id) {
      lesson = course.modules.flatMap((m) => m.lessons).find((l) => l.id === data.id);
      if (!lesson) throw new Error("NOT_FOUND");
      const oldModule = course.modules.find((m) => m.lessons.some((l) => l.id === data.id));
      Object.assign(lesson, {
        title: data.title || lesson.title, type: data.type || lesson.type, minutes: Number(data.minutes) || lesson.minutes,
        videoUrl: data.videoUrl ?? lesson.videoUrl, videoType: data.videoType ?? lesson.videoType, body: data.body ?? lesson.body,
        code: data.code ?? lesson.code,
        published: data.published ?? lesson.published, preview: data.preview ?? lesson.preview,
        completion: data.completion || lesson.completion, quizId: data.quizId ?? lesson.quizId
      });
      if (data.content) lesson.content = data.content;
      else if (data.body) lesson.content = { ar: data.body, en: data.body };
      if (data.description) lesson.description = data.description;
      else if (data.body && !lesson.description) lesson.description = { ar: data.body, en: data.body };
      if (data.position !== undefined && data.position !== null) lesson.position = data.position;
      if (oldModule && oldModule.id !== module.id) {
        oldModule.lessons = oldModule.lessons.filter((l) => l.id !== lesson.id);
        module.lessons.push(lesson);
      }
    } else {
      const maxPos = course.modules.flatMap((m) => m.lessons).reduce((m, l) => Math.max(m, Number(l?.position) || 0), 0);
      const position = (data.position !== undefined && data.position !== null) ? data.position : maxPos + 1;
      lesson = {
        id: CA.store.nextId("l"), courseId, moduleId: module.id, position,
        title: data.title || T("درس جديد", "New lesson"), type: data.type || "text", minutes: Number(data.minutes) || 10,
        body: data.body || "", content: data.content || { ar: data.body || "", en: data.body || "" }, code: data.code || "",
        videoUrl: data.videoUrl || "", videoType: data.videoType || "auto", published: data.published !== false, preview: !!data.preview,
        completion: data.completion || "manual", quizId: data.quizId || null
      };
      if (data.description) lesson.description = data.description;
      else if (lesson.body) lesson.description = { ar: lesson.body, en: lesson.body };
      module.lessons.push(lesson);
      course.lessons.push(lesson.id);
    }
    if (lesson) lesson.moduleId = module.id;
    for (const m of course.modules) {
      if (Array.isArray(m.lessons)) m.lessons.sort((a, b) => (Number(a?.position) || 0) - (Number(b?.position) || 0));
    }
    course.duration = lessonsOf(course).reduce((s, l) => s + l.minutes, 0);
    course.updatedAt = now();
    save();
    return lesson;
  }
  async function deleteLesson(courseId, lessonId) {
    const user = requireRole("teacher", "admin");
    const course = courseById(courseId);
    if (!course || (user.role === "teacher" && course.instructorId !== user.id)) throw new Error("FORBIDDEN");
    const doomed = attachmentRows().filter((a) => a.courseId === courseId && a.lessonId === lessonId);
    await purgeAttachmentRows(doomed);
    course.modules.forEach((m) => { m.lessons = m.lessons.filter((l) => l.id !== lessonId); });
    course.lessons = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
    db().progress = db().progress.filter((p) => p.lessonId !== lessonId);
    const removedQuizzes = db().quizzes.filter((q) => q.lessonId === lessonId).map((q) => q.id);
    if (removedQuizzes.length) {
      db().quizzes = db().quizzes.filter((q) => q.lessonId !== lessonId);
      db().attempts = db().attempts.filter((a) => !removedQuizzes.includes(a.quizId));
    }
    save();
  }

  /* ------------------------------------------- module & lesson file attachments */
  function attachmentRows() {
    const data = db();
    if (!Array.isArray(data.attachments)) data.attachments = [];
    return data.attachments;
  }
  function publicAttachment(row) {
    return {
      id: row.id, courseId: row.courseId,
      moduleId: row.moduleId ?? null, lessonId: row.lessonId ?? null,
      fileName: row.fileName, originalName: row.originalName,
      mimeType: row.mimeType, ext: row.ext, sizeBytes: row.sizeBytes,
      uploadedBy: row.uploadedBy, createdAt: row.createdAt, updatedAt: row.updatedAt
    };
  }
  function attachmentTarget(target) {
    const courseId = target?.courseId;
    const moduleId = target?.moduleId ?? null;
    const lessonId = target?.lessonId ?? null;
    if (!courseId || (!!moduleId === !!lessonId)) throw new Error("INVALID_ATTACHMENT_TARGET");
    const course = courseById(courseId);
    if (!course) throw new Error("NOT_FOUND");
    if (moduleId) {
      const module = (course.modules || []).find((m) => m.id === moduleId);
      if (!module) throw new Error("NOT_FOUND");
      return { course, module, lesson: null, moduleId: module.id, lessonId: null };
    }
    const found = lessonById(lessonId);
    if (!found || found.course.id !== course.id) throw new Error("NOT_FOUND");
    return { course, module: found.module, lesson: found.lesson, moduleId: found.module.id, lessonId: found.lesson.id };
  }
  /* Mirrors the SQL access rules: managers of the course can always read; a
     student can read lesson files only when that lesson is open to them, and
     module files only when enrolled in the published course and at least one
     published lesson in the module is open to them. */
  function canReadAttachmentTarget(course, module, lesson, user) {
    if (isManager(user, course)) return true;
    if (lesson) {
      if (course.published === false || lesson.published === false) return false;
      return canOpen(course, lesson, user);
    }
    if (course.published === false) return false;
    if (!enrolled(user.id, course.id)) return false;
    return (module.lessons || []).some((l) => l.published !== false && canOpen(course, l, user));
  }
  async function purgeAttachmentRows(rows) {
    if (!rows.length) return;
    for (const row of rows) {
      try {
        await CA.fileStore.remove(row.storagePath);
      } catch (error) {
        const failure = new Error("STORAGE_DELETE_FAILED");
        failure.cause = error;
        throw failure;
      }
    }
    const ids = new Set(rows.map((row) => row.id));
    db().attachments = attachmentRows().filter((row) => !ids.has(row.id));
  }
  async function listAttachments(target) {
    const user = requireUser();
    const resolved = attachmentTarget(target);
    if (!canReadAttachmentTarget(resolved.course, resolved.module, resolved.lesson, user)) throw new Error("FORBIDDEN");
    return attachmentRows()
      .filter((row) => row.courseId === resolved.course.id
        && (resolved.lessonId ? row.lessonId === resolved.lessonId : row.moduleId === resolved.moduleId))
      .sort((a, b) => (new Date(a.createdAt) - new Date(b.createdAt)) || String(a.id).localeCompare(String(b.id)))
      .map(publicAttachment);
  }
  async function uploadAttachments(target, files) {
    const user = requireUser();
    const resolved = attachmentTarget(target);
    if (!isManager(user, resolved.course)) throw new Error("FORBIDDEN");
    if (!CA.attachments?.validateFiles) throw new Error("NOT_AVAILABLE");
    const checked = CA.attachments.validateFiles(files);
    const now = new Date().toISOString();
    const scope = resolved.lessonId ? `lessons/${resolved.lessonId}` : `modules/${resolved.moduleId}`;
    const created = [];
    const storedPaths = [];
    for (const entry of checked) {
      const id = CA.store.nextId("att");
      const storagePath = `courses/${resolved.course.id}/${scope}/${id}-${entry.fileName}`;
      let blob = entry.file;
      try {
        if (typeof Blob !== "undefined") blob = new Blob([entry.file], { type: entry.mimeType });
      } catch { blob = entry.file; }
      try {
        await CA.fileStore.put(storagePath, blob);
      } catch (error) {
        for (const path of storedPaths) {
          try { await CA.fileStore.remove(path); } catch { /* rollback best effort */ }
        }
        const failure = new Error("STORAGE_UPLOAD_FAILED");
        failure.cause = error;
        throw failure;
      }
      storedPaths.push(storagePath);
      created.push({
        id, courseId: resolved.course.id,
        moduleId: resolved.lessonId ? null : resolved.moduleId,
        lessonId: resolved.lessonId || null,
        fileName: entry.fileName, originalName: entry.originalName,
        storagePath, mimeType: entry.mimeType, ext: entry.ext, sizeBytes: entry.sizeBytes,
        uploadedBy: user.id, createdAt: now, updatedAt: now
      });
    }
    attachmentRows().push(...created);
    save();
    return created.map(publicAttachment);
  }
  async function renameAttachment(id, fileName) {
    const user = requireUser();
    const row = attachmentRows().find((a) => a.id === id);
    if (!row) throw new Error("NOT_FOUND");
    const course = courseById(row.courseId);
    if (!course || !isManager(user, course)) throw new Error("FORBIDDEN");
    if (!CA.attachments?.validateRename) throw new Error("NOT_AVAILABLE");
    const nextName = CA.attachments.validateRename(row, fileName);
    const previous = row.fileName;
    row.fileName = nextName;
    row.updatedAt = new Date().toISOString();
    try { save(); } catch (error) { row.fileName = previous; throw error; }
    return publicAttachment(row);
  }
  async function deleteAttachment(id) {
    const user = requireUser();
    const row = attachmentRows().find((a) => a.id === id);
    if (!row) throw new Error("NOT_FOUND");
    const course = courseById(row.courseId);
    if (!course || !isManager(user, course)) throw new Error("FORBIDDEN");
    try {
      await CA.fileStore.remove(row.storagePath);
    } catch (error) {
      const failure = new Error("STORAGE_DELETE_FAILED");
      failure.cause = error;
      throw failure;
    }
    const data = db();
    data.attachments = attachmentRows().filter((a) => a.id !== id);
    save();
    return { id };
  }
  async function getAttachmentUrl(id) {
    const user = requireUser();
    const row = attachmentRows().find((a) => a.id === id);
    if (!row) throw new Error("NOT_FOUND");
    const course = courseById(row.courseId);
    if (!course) throw new Error("NOT_FOUND");
    let resolved;
    if (row.lessonId) {
      const found = lessonById(row.lessonId);
      if (!found || found.course.id !== course.id) throw new Error("NOT_FOUND");
      resolved = { course, module: found.module, lesson: found.lesson, moduleId: found.module.id, lessonId: row.lessonId };
    } else if (row.moduleId) {
      const module = (course.modules || []).find((m) => m.id === row.moduleId);
      if (!module) throw new Error("NOT_FOUND");
      resolved = { course, module, lesson: null, moduleId: module.id, lessonId: null };
    } else {
      throw new Error("NOT_FOUND");
    }
    if (!canReadAttachmentTarget(resolved.course, resolved.module, resolved.lesson, user)) throw new Error("FORBIDDEN");
    const blob = await CA.fileStore.get(row.storagePath);
    if (!blob) throw new Error("NOT_FOUND");
    const ttl = CA.attachments?.TTL_MS || 600000;
    let url = null;
    let revoke = () => {};
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      try {
        url = URL.createObjectURL(blob);
        const created = url;
        revoke = () => { try { URL.revokeObjectURL(created); } catch { /* ignore */ } };
      } catch { url = null; }
    }
    if (!url) {
      url = await new Promise((resolve, reject) => {
        try {
          if (typeof FileReader === "undefined") throw new Error("NO_READER");
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("NOT_AVAILABLE"));
          reader.readAsDataURL(blob);
        } catch {
          reject(new Error("NOT_AVAILABLE"));
        }
      });
    }
    if (!url) throw new Error("NOT_AVAILABLE");
    return {
      url, expiresAt: Date.now() + ttl, fileName: row.fileName, mimeType: row.mimeType, ext: row.ext,
      previewable: !!CA.attachments?.isPreviewable?.(row.ext), revoke
    };
  }

  function normalizeAttemptsAllowed(value) {
    if (value === null || value === undefined || value === "" || Number(value) <= 0) return null;
    return Math.max(1, Math.round(Number(value)));
  }
  function normalizeQuestionLimit(value) {
    if (value === null || value === undefined || value === "" || Number(value) <= 0) return null;
    return Math.max(1, Math.round(Number(value)));
  }
  function normalizePassScore(value, fallback = 60) {
    if (value === undefined || value === null || value === "") return fallback;
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error("INVALID_PASS_SCORE");
    return n;
  }
  function normalizeQuestionPayload(data) {
    const type = data.type || "mcq";
    if (!["mcq", "multi", "tf", "short", "output", "bug", "complete", "order"].includes(type)) throw new Error("INVALID_QUESTION");
    const promptText = typeof data.prompt === "string" ? data.prompt.trim() : (data.prompt?.ar || data.prompt?.en || "").trim();
    if (!promptText) throw new Error("PROMPT_REQUIRED");
    const prompt = typeof data.prompt === "string" ? T(promptText, promptText) : { ar: (data.prompt.ar || data.prompt.en || "").trim(), en: (data.prompt.en || data.prompt.ar || "").trim() };
    const options = Array.isArray(data.options) ? data.options.filter((o) => (typeof o === "string" ? o.trim() : (o?.ar || o?.en || "").trim())) : [];
    let answer = data.answer;
    if (type === "tf") {
      const tfOpts = options.length === 2 ? options : [T("صح", "True"), T("خطأ", "False")];
      const idx = Number(answer);
      if (![0, 1].includes(idx)) throw new Error("ANSWER_REQUIRED");
      return {
        id: data.id || CA.store.nextId("qq"),
        type, prompt, options: tfOpts, answer: idx,
        explanation: typeof data.explanation === "string" ? T(data.explanation, data.explanation) : (data.explanation || T("", "")),
        points: Math.max(1, Math.round(Number(data.points) || 1)),
        code: String(data.code || "")
      };
    }
    if (type === "mcq") {
      if (options.length < 2) throw new Error("OPTIONS_REQUIRED");
      const idx = Number(answer);
      if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) throw new Error("ANSWER_REQUIRED");
      answer = idx;
    } else if (type === "multi") {
      if (options.length < 2) throw new Error("OPTIONS_REQUIRED");
      const list = [...new Set((Array.isArray(answer) ? answer : []).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < options.length))].sort((a, b) => a - b);
      if (!list.length) throw new Error("ANSWER_REQUIRED");
      answer = list;
    } else if (["short", "output", "complete"].includes(type)) {
      answer = (Array.isArray(answer) ? answer : String(answer || "").split("\n")).map((s) => String(s).trim()).filter(Boolean);
      if (!answer.length) throw new Error("ANSWER_REQUIRED");
    } else if (type === "order") {
      if (options.length < 2) throw new Error("OPTIONS_REQUIRED");
      answer = options.map((_, i) => i);
    }
    return {
      id: data.id || CA.store.nextId("qq"),
      type, prompt, options, answer,
      explanation: typeof data.explanation === "string" ? T(data.explanation, data.explanation) : (data.explanation || T("", "")),
      points: Math.max(1, Math.round(Number(data.points) || 1)),
      code: String(data.code || "")
    };
  }

  async function saveQuiz(data) {
    const user = requireRole("teacher", "admin");
    if (data.id) {
      const quiz = db().quizzes.find((q) => q.id === data.id);
      if (!quiz || (user.role === "teacher" && quiz.ownerId !== user.id)) throw new Error("FORBIDDEN");
      Object.assign(quiz, {
        title: data.title || quiz.title,
        description: data.description ?? quiz.description ?? T("", ""),
        minutes: data.minutes !== undefined ? Math.max(0, Math.round(Number(data.minutes) || 0)) : quiz.minutes,
        attemptsAllowed: data.attemptsAllowed !== undefined ? normalizeAttemptsAllowed(data.attemptsAllowed) : quiz.attemptsAllowed,
        passScore: data.passScore !== undefined ? normalizePassScore(data.passScore, quiz.passScore) : quiz.passScore,
        isRequired: data.isRequired !== undefined ? !!data.isRequired : (quiz.isRequired ?? true),
        questionLimit: data.questionLimit !== undefined ? normalizeQuestionLimit(data.questionLimit) : (quiz.questionLimit ?? null),
        published: data.published ?? quiz.published, showAnswersAfter: data.showAnswersAfter ?? quiz.showAnswersAfter,
        availableFrom: data.availableFrom !== undefined ? data.availableFrom : quiz.availableFrom,
        deadline: data.deadline !== undefined ? data.deadline : quiz.deadline,
        courseId: data.courseId ?? quiz.courseId, lessonId: data.lessonId !== undefined ? data.lessonId : quiz.lessonId
      });
      save();
      return quiz;
    }
    const quiz = {
      id: CA.store.nextId("q"), title: data.title || T("اختبار جديد", "New quiz"),
      description: data.description || T("", ""), courseId: data.courseId || null,
      lessonId: data.lessonId || null,
      minutes: data.minutes !== undefined ? Math.max(0, Math.round(Number(data.minutes) || 0)) : 10,
      attemptsAllowed: data.attemptsAllowed !== undefined ? normalizeAttemptsAllowed(data.attemptsAllowed) : 1,
      passScore: normalizePassScore(data.passScore, 60),
      isRequired: data.isRequired !== undefined ? !!data.isRequired : true,
      questionLimit: normalizeQuestionLimit(data.questionLimit),
      published: !!data.published, showAnswersAfter: data.showAnswersAfter !== false,
      availableFrom: data.availableFrom !== undefined ? data.availableFrom : now(),
      deadline: data.deadline || null, ownerId: user.id, questions: []
    };
    db().quizzes.push(quiz);
    save();
    return quiz;
  }
  async function addQuestion(quizId, data) {
    const user = requireRole("teacher", "admin");
    const quiz = db().quizzes.find((q) => q.id === quizId);
    if (!quiz || (user.role === "teacher" && quiz.ownerId !== user.id)) throw new Error("FORBIDDEN");
    const question = normalizeQuestionPayload(data);
    quiz.questions.push(question);
    save();
    return question;
  }
  async function deleteQuestion(quizId, questionId) {
    const user = requireRole("teacher", "admin");
    const quiz = db().quizzes.find((q) => q.id === quizId);
    if (!quiz || (user.role === "teacher" && quiz.ownerId !== user.id)) throw new Error("FORBIDDEN");
    quiz.questions = quiz.questions.filter((q) => q.id !== questionId);
    save();
  }
  async function saveChallenge(data) {
    const user = requireRole("teacher", "admin");
    if (data.id) {
      const c = db().challenges.find((x) => x.id === data.id);
      if (!c || (user.role === "teacher" && c.ownerId !== user.id)) throw new Error("FORBIDDEN");
      Object.assign(c, {
        title: data.title || c.title, description: data.description || c.description,
        difficulty: data.difficulty || c.difficulty, language: data.language || c.language,
        xp: Number(data.xp) || c.xp, published: data.published ?? c.published,
        starterCode: data.starterCode ?? c.starterCode, publicTests: data.publicTests || c.publicTests,
        hiddenTests: data.hiddenTests || c.hiddenTests, constraints: data.constraints || c.constraints,
        entry: data.entry || c.entry, manualReview: data.manualReview ?? c.manualReview,
        inputFormat: data.inputFormat ?? c.inputFormat, outputFormat: data.outputFormat ?? c.outputFormat,
        examples: data.examples || c.examples
      });
      save();
      return c;
    }
    const challenge = {
      id: CA.store.nextId("ch"), title: data.title || T("تحدٍ جديد", "New challenge"),
      description: data.description || "", difficulty: data.difficulty || "easy", language: data.language || "JavaScript",
      xp: Number(data.xp) || 50, descriptionBilingual: null, constraints: data.constraints || "",
      inputFormat: data.inputFormat || "", outputFormat: data.outputFormat || "", examples: data.examples || [],
      entry: data.entry || "solve", starterCode: data.starterCode || "function solve() {\n  // code\n}\n",
      publicTests: data.publicTests || [{ args: [], expected: null }], hiddenTests: data.hiddenTests || [],
      published: !!data.published, ownerId: user.id, createdAt: now(), manualReview: !!data.manualReview
    };
    db().challenges.push(challenge);
    save();
    return challenge;
  }

  /* --------------------------------- admin ------------------------------- */
  async function adminOverview() {
    requireRole("admin");
    const data = db();
    const students = data.profiles.filter((p) => p.role === "student");
    const courses = data.courses;
    const enrollments = data.enrollments;
    const completed = data.progress.filter((p) => p.status === "completed");
    const quizAttempts = data.attempts.filter((a) => a.submittedAt);
    const signups = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = localDay(d);
      signups.push({ date: key, label: d.toISOString(), users: data.profiles.filter((p) => localDay(p.joinedAt) === key).length, enrollments: enrollments.filter((e) => localDay(e.enrolledAt) === key).length });
    }
    return {
      stats: {
        users: data.profiles.length, students: students.length,
        teachers: data.profiles.filter((p) => p.role === "teacher").length,
        admins: data.profiles.filter((p) => p.role === "admin").length,
        courses: courses.length, published: courses.filter((c) => c.published).length,
        lessons: courses.reduce((s, c) => s + lessonsOf(c).length, 0),
        enrollments: enrollments.length,
        submissions: data.projects.length + data.submissions.length,
        activeToday: data.profiles.filter((p) => p.lastActive && localDay(p.lastActive) === today()).length,
        completionRate: enrollments.length ? Math.round((completed.length / Math.max(1, enrollments.length * (courses.reduce((s, c) => s + lessonsOf(c).length, 0) / Math.max(1, courses.length)))) * 100) : 0,
        quizAverage: quizAttempts.length ? Math.round(quizAttempts.reduce((s, a) => s + (a.total ? (a.score / a.total) * 100 : 0), 0) / quizAttempts.length) : 0,
        challengeSubmissions: data.submissions.length
      },
      signups,
      topCourses: courses.map((c) => ({ ...courseCard(c, null), students: enrollments.filter((e) => e.courseId === c.id).length })).sort((a, b) => b.students - a.students).slice(0, 5),
      recent: data.audit.slice(0, 6),
      pendingPayments: 0
    };
  }

  async function adminUsers(search = "") {
    requireRole("admin");
    const needle = search.toLowerCase();
    return db().profiles.filter((p) => !needle || (p.name + p.email).toLowerCase().includes(needle)).map((p) => ({
      ...p, courses: p.role === "teacher" ? ownedCourses(p.id).length : undefined,
      submissions: p.role === "student" ? db().projects.filter((x) => x.ownerId === p.id).length : undefined
    }));
  }
  async function adminUpdateUser(id, patch) {
    const actor = requireRole("admin");
    const target = db().profiles.find((p) => p.id === id);
    if (!target) throw new Error("NOT_FOUND");
    if (target.id === actor.id) throw new Error("CANNOT_MODIFY_SELF");
    if (target.role === "admin" && patch.role && patch.role !== "admin") {
      const admins = db().profiles.filter((p) => p.role === "admin" && p.status !== "suspended");
      if (admins.length <= 1) throw new Error("LAST_ADMIN");
    }
    if (patch.role && !["student", "teacher", "admin"].includes(patch.role)) throw new Error("INVALID_ROLE");
    const before = { role: target.role, status: target.status || "active" };
    if (patch.role) target.role = patch.role;
    if (patch.status) target.status = patch.status;
    if (patch.name) target.name = String(patch.name).slice(0, 80);
    audit(actor, "user.update", target.id, T("تعديل مستخدم: ", "Updated user: ") + JSON.stringify(before));
    save();
    return target;
  }
  async function adminCourses() {
    requireRole("admin");
    const user = currentUser();
    return db().courses.map((c) => courseCard(c, user));
  }
  async function adminContent(filters = {}) {
    requireRole("admin");
    const data = db();
    const rows = [];
    for (const c of data.courses) {
      for (const m of c.modules) {
        for (const l of m.lessons) {
          rows.push({ lesson: l, module: m, course: c, quiz: lessonQuizOf(l.id, true) });
        }
      }
    }
    let out = rows;
    if (filters.courseId && filters.courseId !== "all") out = out.filter((r) => r.course.id === filters.courseId);
    if (filters.q) out = out.filter((r) => (CA.pick(r.lesson.title) + CA.pick(r.course.title)).toLowerCase().includes(filters.q.toLowerCase()));
    return out;
  }
  async function adminQuestions() {
    requireRole("admin");
    const data = db();
    return data.quizzes.flatMap((q) => q.questions.map((x) => ({ ...x, quiz: q, answer: x.answer })));
  }
  async function adminChallenges() {
    requireRole("admin");
    return db().challenges.map((c) => ({ ...c, submissions: db().submissions.filter((s) => s.challengeId === c.id).length, solvedBy: [...new Set(db().submissions.filter((s) => s.challengeId === c.id && s.status === "passed").map((s) => s.userId))].length }));
  }
  async function adminCategories() {
    requireRole("admin");
    return db().categories.map((c) => ({ ...c, courses: db().courses.filter((x) => x.category === c.id).length }));
  }
  async function saveCategory(data) {
    const actor = requireRole("admin");
    if (data.id) {
      const c = db().categories.find((x) => x.id === data.id);
      if (!c) throw new Error("NOT_FOUND");
      Object.assign(c, { name: data.name || c.name, icon: data.icon || c.icon, color: data.color || c.color });
      save();
      return c;
    }
    const c = { id: CA.store.nextId("cat"), name: data.name || T("تصنيف", "Category"), icon: data.icon || "tag", color: data.color || "#06D6A0" };
    db().categories.push(c);
    audit(actor, "category.create", c.id, T("إنشاء تصنيف", "Created category"));
    save();
    return c;
  }
  async function deleteCategory(id) {
    requireRole("admin");
    if (db().courses.some((c) => c.category === id)) throw new Error("CATEGORY_IN_USE");
    db().categories = db().categories.filter((c) => c.id !== id);
    save();
  }
  async function adminRewards(search = "") {
    requireRole("admin");
    const needle = search.toLowerCase();
    return {
      ledger: db().xpLedger.filter((x) => !needle || (db().profiles.find((p) => p.id === x.userId)?.name || "").toLowerCase().includes(needle)).slice(0, 80),
      badges: db().badges.map((b) => ({ ...b, earned: db().userBadges.filter((u) => u.code === b.code).length })),
      levels: [...new Set(db().profiles.filter((p) => p.role === "student").map((p) => levelFor(p.xp)))].sort((a, b) => a - b)
    };
  }
  async function adminAdjustXp(userId, amount, reason) {
    const actor = requireRole("admin");
    const user = db().profiles.find((p) => p.id === userId);
    if (!user) throw new Error("NOT_FOUND");
    const value = Math.round(Number(amount));
    if (!Number.isFinite(value) || value === 0) throw new Error("INVALID_AMOUNT");
    if (!String(reason || "").trim()) throw new Error("REASON_REQUIRED");
    if (value > 0) award(userId, "manual", CA.store.nextId("manual"), value, T("تعديل إداري: ", "Admin adjustment: ") + reason);
    else {
      user.xp = Math.max(0, user.xp + value);
      user.level = levelFor(user.xp);
      db().xpLedger.unshift({ id: CA.store.nextId("xp"), userId, source: "manual", ref: CA.store.nextId("m"), amount: value, reason: T("خصم إداري: ", "Admin deduction: ") + reason, createdAt: now() });
    }
    audit(actor, "reward.adjust", userId, `${value > 0 ? "+" : ""}${value} XP — ${reason}`);
    notify(userId, "admin", T("تعديل على نقاطك", "XP adjustment"), `${value > 0 ? "+" : ""}${value} XP — ${reason}`, "#/achievements");
    save();
  }
  async function adminNotifications() {
    requireRole("admin");
    return db().notifications.slice(0, 100);
  }
  async function sendNotification({ audience, courseId, userId, title, body }) {
    const actor = requireRole("admin");
    if (!title || !body) throw new Error("REQUIRED");
    const data = db();
    let targets = [];
    if (audience === "user") targets = [userId];
    else if (audience === "students") targets = data.profiles.filter((p) => p.role === "student").map((p) => p.id);
    else if (audience === "teachers") targets = data.profiles.filter((p) => p.role === "teacher").map((p) => p.id);
    else if (audience === "course") {
      const ids = data.enrollments.filter((e) => e.courseId === courseId).map((e) => e.userId);
      targets = [...new Set(ids)];
    } else targets = data.profiles.map((p) => p.id);
    targets.forEach((id) => notify(id, "admin", { ar: title, en: title }, { ar: body, en: body }, ""));
    audit(actor, "notification.send", audience + (courseId ? `:${courseId}` : ""), `${title} → ${targets.length}`);
    save();
    return targets.length;
  }
  async function adminSettings() {
    requireRole("admin");
    return { ...db().settings };
  }
  async function saveSettings(patch) {
    const actor = requireRole("admin");
    Object.assign(db().settings, patch, { updatedAt: now() });
    audit(actor, "settings.update", "platform", T("تحديث إعدادات المنصة", "Updated platform settings"));
    save();
    return db().settings;
  }
  async function adminAudit() {
    requireRole("admin");
    return db().audit.map((a) => ({ ...a, actor: db().profiles.find((p) => p.id === a.actorId) }));
  }
  async function adminQuizList() {
    requireRole("admin");
    return db().quizzes.map((q) => ({ ...q, questionCount: q.questions.length, course: db().courses.find((c) => c.id === q.courseId) }));
  }
  async function getManagerCourse(id) {
    const user = requireRole("teacher", "admin");
    const course = courseById(id);
    if (!course) throw new Error("NOT_FOUND");
    if (user.role === "teacher" && course.instructorId !== user.id) throw new Error("FORBIDDEN");
    const lessonQuizzes = {};
    for (const m of course.modules || []) {
      for (const l of m.lessons || []) {
        const qz = lessonQuizOf(l.id, true);
        if (qz) lessonQuizzes[l.id] = { id: qz.id, title: qz.title, count: (qz.questions || []).length, passScore: Number(qz.passScore ?? 60), isRequired: qz.isRequired !== false, published: qz.published !== false };
      }
    }
    return { ...course, instructor: instructorOf(course), students: db().enrollments.filter((e) => e.courseId === id).length, lessonQuizzes };
  }
  async function listInstructors() {
    return db().profiles.filter((p) => ["teacher", "admin"].includes(p.role));
  }
  async function listQuizzesForManager() {
    const user = requireRole("teacher", "admin");
    return db().quizzes.filter((q) => user.role === "admin" || q.ownerId === user.id).map((q) => ({ ...q, course: db().courses.find((c) => c.id === q.courseId) }));
  }
  async function listChallengesForManager() {
    const user = requireRole("teacher", "admin");
    return db().challenges.filter((c) => user.role === "admin" || c.ownerId === user.id);
  }
  async function getLessonQuizForManager(lessonId) {
    const user = requireRole("teacher", "admin");
    const found = lessonById(lessonId);
    if (!found) throw new Error("NOT_FOUND");
    if (!isManager(user, found.course)) throw new Error("FORBIDDEN");
    const quiz = lessonQuizOf(lessonId, true);
    return quiz ? JSON.parse(JSON.stringify(quiz)) : null;
  }
  async function saveLessonQuiz(lessonId, payload) {
    const user = requireRole("teacher", "admin");
    const found = lessonById(lessonId);
    if (!found) throw new Error("NOT_FOUND");
    const { lesson, course } = found;
    if (!isManager(user, course)) throw new Error("FORBIDDEN");
    const questions = (Array.isArray(payload.questions) ? payload.questions : []).map(normalizeQuestionPayload);
    const passScore = normalizePassScore(payload.passScore, 60);
    const attemptsAllowed = normalizeAttemptsAllowed(payload.attemptsAllowed);
    const questionLimit = normalizeQuestionLimit(payload.questionLimit);
    const minutes = Math.max(0, Math.round(Number(payload.minutes) || 0));
    const title = (payload.title && (payload.title.ar || payload.title.en))
      ? payload.title
      : T(`اختبار: ${CA.pick(lesson.title)}`, `Quiz: ${lesson.title?.en || CA.pick(lesson.title)}`);

    let quiz = lessonQuizOf(lessonId, true);
    if (quiz) {
      Object.assign(quiz, {
        title,
        description: payload.description ?? quiz.description ?? T("", ""),
        courseId: course.id,
        lessonId,
        minutes,
        attemptsAllowed,
        passScore,
        isRequired: payload.isRequired !== false,
        questionLimit,
        published: payload.published !== false,
        showAnswersAfter: payload.showAnswersAfter !== false,
        questions
      });
    } else {
      quiz = {
        id: CA.store.nextId("q"),
        title,
        description: payload.description || T("", ""),
        courseId: course.id,
        lessonId,
        minutes,
        attemptsAllowed,
        passScore,
        isRequired: payload.isRequired !== false,
        questionLimit,
        published: payload.published !== false,
        showAnswersAfter: payload.showAnswersAfter !== false,
        availableFrom: null,
        deadline: null,
        ownerId: course.instructorId || user.id,
        questions
      };
      db().quizzes.push(quiz);
    }
    lesson.quizId = quiz.id;
    audit(user, "lesson_quiz.save", lessonId, `${CA.pick(title)} (${questions.length} Q, ${passScore}%)`);
    save();
    return JSON.parse(JSON.stringify(quiz));
  }
  async function deleteLessonQuiz(lessonId) {
    const user = requireRole("teacher", "admin");
    const found = lessonById(lessonId);
    if (!found) throw new Error("NOT_FOUND");
    if (!isManager(user, found.course)) throw new Error("FORBIDDEN");
    const ids = db().quizzes.filter((q) => q.lessonId === lessonId).map((q) => q.id);
    if (!ids.length) return false;
    db().quizzes = db().quizzes.filter((q) => q.lessonId !== lessonId);
    db().attempts = db().attempts.filter((a) => !ids.includes(a.quizId));
    found.lesson.quizId = null;
    audit(user, "lesson_quiz.delete", lessonId, T("حذف اختبار الدرس", "Deleted lesson quiz"));
    save();
    return true;
  }
  async function adminLessonQuizzesReport(filters = {}) {
    const user = requireRole("teacher", "admin");
    const data = db();
    const { courseId = "all", q = "", onlyLessonQuizzes = false } = filters;
    const needle = String(q || "").trim().toLowerCase();

    const rows = data.quizzes.filter((qz) => {
      const course = courseById(qz.courseId) || (qz.lessonId ? lessonById(qz.lessonId)?.course : null);
      if (user.role === "teacher" && course && course.instructorId !== user.id && qz.ownerId !== user.id) return false;
      if (onlyLessonQuizzes && !qz.lessonId) return false;
      if (courseId !== "all" && String(course?.id || qz.courseId) !== String(courseId)) return false;
      return true;
    }).map((qz) => {
      const found = qz.lessonId ? lessonById(qz.lessonId) : null;
      const course = found?.course || courseById(qz.courseId) || null;
      const module = found?.module || null;
      const lesson = found?.lesson || null;
      const submitted = data.attempts.filter((a) => a.quizId === qz.id && a.submittedAt);
      const byStudent = new Map();
      for (const a of submitted) {
        const pct = attemptPercentage(a);
        const pass = a.passed !== undefined && a.passed !== null ? !!a.passed : pct >= Number(qz.passScore ?? 60);
        const prev = byStudent.get(a.userId);
        if (!prev) byStudent.set(a.userId, { passed: pass, best: pct, count: 1 });
        else {
          prev.passed = prev.passed || pass;
          prev.best = Math.max(prev.best, pct);
          prev.count += 1;
        }
      }
      const uniqueStudents = byStudent.size;
      const passedStudents = [...byStudent.values()].filter((s) => s.passed).length;
      const failedStudents = uniqueStudents - passedStudents;
      const enrolledCount = course ? data.enrollments.filter((e) => e.courseId === course.id).length : 0;
      const passRate = uniqueStudents ? Math.round((passedStudents / uniqueStudents) * 100) : 0;
      const avgScore = submitted.length ? Math.round(submitted.reduce((s, a) => s + attemptPercentage(a), 0) / submitted.length) : 0;
      return {
        quiz: qz,
        lesson,
        module,
        course,
        questionCount: (qz.questions || []).length,
        totalAttempts: submitted.length,
        uniqueStudents,
        passedStudents,
        failedStudents,
        enrolledCount,
        passRate,
        avgScore
      };
    });

    if (!needle) return rows;
    return rows.filter((r) => [
      CA.pick(r.quiz.title),
      r.lesson ? CA.pick(r.lesson.title) : "",
      r.course ? CA.pick(r.course.title) : "",
      r.module ? CA.pick(r.module.title) : ""
    ].join(" ").toLowerCase().includes(needle));
  }
  async function adminQuizStudentResults(quizId) {
    const user = requireRole("teacher", "admin");
    const data = db();
    const quiz = data.quizzes.find((q) => q.id === quizId);
    if (!quiz) throw new Error("NOT_FOUND");
    const found = quiz.lessonId ? lessonById(quiz.lessonId) : null;
    const course = found?.course || courseById(quiz.courseId) || null;
    if (user.role === "teacher" && course && course.instructorId !== user.id && quiz.ownerId !== user.id) throw new Error("FORBIDDEN");

    const submitted = data.attempts.filter((a) => a.quizId === quiz.id && a.submittedAt)
      .sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt));

    const attemptSeq = new Map();
    const attemptRows = submitted.map((a) => {
      const n = (attemptSeq.get(a.userId) || 0) + 1;
      attemptSeq.set(a.userId, n);
      const pct = attemptPercentage(a);
      const passMark = Number(a.passScore ?? quiz.passScore ?? 60);
      const passed = a.passed !== undefined && a.passed !== null ? !!a.passed : pct >= passMark;
      const student = data.profiles.find((p) => p.id === a.userId) || { id: a.userId, name: a.userId, email: "" };
      return {
        ...a,
        attemptNumber: n,
        percentage: pct,
        passScore: passMark,
        passed,
        student,
        results: reviewRows(a, quiz)
      };
    }).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));

    const enrolledIds = course ? data.enrollments.filter((e) => e.courseId === course.id).map((e) => e.userId) : [];
    const studentIds = [...new Set([...enrolledIds, ...submitted.map((a) => a.userId)])];
    const students = studentIds.map((sid) => {
      const profile = data.profiles.find((p) => p.id === sid) || { id: sid, name: sid, email: "" };
      const own = attemptRows.filter((a) => a.userId === sid);
      const anyPassed = own.some((a) => a.passed);
      const bestPercentage = own.length ? Math.max(...own.map((a) => a.percentage)) : null;
      return {
        student: profile,
        status: !own.length ? "not_attempted" : anyPassed ? "passed" : "failed",
        attemptsCount: own.length,
        bestPercentage,
        lastAttemptAt: own[0]?.submittedAt || null,
        attempts: own
      };
    }).sort((a, b) => {
      const rank = { passed: 0, failed: 1, not_attempted: 2 };
      return rank[a.status] - rank[b.status] || (b.bestPercentage ?? -1) - (a.bestPercentage ?? -1);
    });

    const passedCount = students.filter((s) => s.status === "passed").length;
    const failedCount = students.filter((s) => s.status === "failed").length;
    const notAttemptedCount = students.filter((s) => s.status === "not_attempted").length;
    const attemptedCount = passedCount + failedCount;
    return {
      quiz: JSON.parse(JSON.stringify(quiz)),
      lesson: found?.lesson || null,
      module: found?.module || null,
      course,
      summary: {
        totalAttempts: attemptRows.length,
        uniqueStudents: attemptedCount,
        passedCount,
        failedCount,
        notAttemptedCount,
        passRate: attemptedCount ? Math.round((passedCount / attemptedCount) * 100) : 0,
        avgScore: attemptRows.length ? Math.round(attemptRows.reduce((s, a) => s + a.percentage, 0) / attemptRows.length) : 0
      },
      students,
      attempts: attemptRows
    };
  }


  function certificatesDb() {
    const d = db();
    if (!Array.isArray(d.certificates)) d.certificates = [];
    return d.certificates;
  }
  function certNumber() {
    const year = new Date().getFullYear();
    const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
    return `CA-${year}-${rand}`;
  }
  async function issueCertificate(courseId) {
    const user = requireUser();
    const course = db().courses.find((c) => c.id === courseId);
    if (!course) throw new Error("COURSE_NOT_FOUND");
    if (!course.published) throw new Error("COURSE_NOT_PUBLISHED");
    const existing = certificatesDb().find((c) => c.userId === user.id && c.courseId === courseId);
    if (existing) return existing;
    const flat = lessonsOf(course);
    if (!flat.length) throw new Error("COURSE_HAS_NO_LESSONS");
    const allDone = flat.every((l) => isLessonCompleted(user.id, l));
    if (!allDone) throw new Error("COURSE_NOT_COMPLETED");
    const completedAt = flat.map((l) => progressOf(user.id, l.id)?.completedAt || progressOf(user.id, l.id)?.updatedAt).filter(Boolean).sort().slice(-1)[0] || now();
    const cert = {
      id: CA.store.nextId("cert"),
      certificate_number: certNumber(),
      verification_code: (crypto?.randomUUID ? crypto.randomUUID() : (Date.now()+"-"+Math.random())),
      user_id: user.id,
      userId: user.id,
      course_id: courseId,
      courseId,
      course_title: CA.pick(course.title),
      courseTitle: CA.pick(course.title),
      student_name: user.name || "Student",
      studentName: user.name || "Student",
      instructor_name: "إدارة Code Academy",
      instructorName: "إدارة Code Academy",
      completed_at: completedAt,
      issued_at: now(),
      created_at: now()
    };
    certificatesDb().unshift(cert);
    save();
    return cert;
  }
  async function listCertificates() {
    const user = requireUser();
    return certificatesDb().filter((c) => c.userId === user.id || c.user_id === user.id)
      .sort((a,b)=> new Date(b.issued_at||b.created_at||0) - new Date(a.issued_at||a.created_at||0));
  }
  async function getCertificate(id) {
    const user = requireUser();
    const cert = certificatesDb().find((c) => String(c.id) === String(id) || c.certificate_number === id || c.verification_code === id);
    if (!cert) throw new Error("NOT_FOUND");
    if (cert.userId !== user.id && cert.user_id !== user.id && user.role !== "admin") throw new Error("FORBIDDEN");
    return cert;
  }
  async function verifyCertificate(code) {
    const cert = certificatesDb().find((c) => c.certificate_number === code || c.verification_code === code);
    if (!cert) throw new Error("NOT_FOUND");
    return { ...cert, is_valid: true };
  }

  async function adminListCertificates() {
    requireManager();
    return certificatesDb()
      .slice()
      .sort((a,b)=> new Date(b.issued_at||b.created_at||0) - new Date(a.issued_at||a.created_at||0))
      .map((c) => ({
        ...c,
        studentEmail: db().profiles.find(p => p.id === (c.userId || c.user_id))?.email || ""
      }));
  }
  return {
    // student
    dashboard, listCourses, featuredCourse, getCategories, getCourse, enroll, getLesson, completeLesson,
    issueCertificate, listCertificates, getCertificate, verifyCertificate, adminListCertificates,
    saveNote, listNotes, deleteNote, listQuizzes, getQuiz, startQuiz, saveQuizAnswers, submitQuiz, reviewAttempt, getAcademicRecord,
    listChallenges, getChallenge, submitChallenge, reviewChallengeSubmission,
    listProjects, getProject, createProject, saveProject, submitProject, reviewProject, deleteProject,
    getProfile, updateProfile, listNotifications, unreadCount, markNotification, markAllNotifications, deleteNotification,
    leaderboard, achievements, reviewCourse, search, listCommunity, createPost, deletePost,
    // teacher / admin
    teacherOverview, teacherStudents, teacherSubmissions, teacherReports,
    saveCourse, archiveCourse, saveModule, deleteModule, saveLesson, deleteLesson,
    saveQuiz, addQuestion, deleteQuestion, saveChallenge,
    getLessonQuizForManager, saveLessonQuiz, deleteLessonQuiz, adminLessonQuizzesReport, adminQuizStudentResults,
    adminOverview, adminUsers, adminUpdateUser, adminCourses, adminContent, adminQuestions, adminChallenges,
    adminCategories, saveCategory, deleteCategory, adminRewards, adminAdjustXp, adminNotifications,
    sendNotification, adminSettings, saveSettings, adminAudit, adminQuizList,
    getManagerCourse, listInstructors, listQuizzesForManager, listChallengesForManager,
    // attachments
    listAttachments, uploadAttachments, renameAttachment, deleteAttachment, getAttachmentUrl,
    // helpers
    ranking, levelFor, courseCard, today,
    canOpenLesson, lessonQuizzesOf, attemptPassed, lessonPassed, nextLessonFor
  };
})();

CA.api = CA.demoApi;
