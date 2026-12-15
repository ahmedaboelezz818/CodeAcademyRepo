/* Admin Courses data adapter.
 *
 * One API for the Admin Courses workspace:
 *   - live: Supabase tables (courses / lessons, plus categories + modules when
 *     supabase/migrations/013_course_management_upgrade.sql has been applied);
 *   - local: the existing browser data store, used when no real admin client is
 *     available. The mode is always visible in the UI; nothing pretends to be live.
 *
 * The adapter never creates fake rows. It reads and writes what the current source
 * actually contains, and reports MIGRATION_REQUIRED when a feature needs 013.
 */
window.CA = window.CA || {};

CA.adminCoursesData = (() => {
  const t = (ar, en) => CA.t(ar, en);
  const timeout = (promise, ms, label) => (CA.async?.timeout ? CA.async.timeout(promise, ms, label) : Promise.resolve(promise));

  const LEVELS = ["beginner", "intermediate", "advanced"];
  const TYPES = ["text", "video", "code", "interactive", "quiz", "challenge"];

  let cache = null; // { mode, schema, modules, db, reason, signature }

  const asText = (value, lang = "en") => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string" || typeof value === "number") return String(value);
    return String(value[lang] ?? value.en ?? value.ar ?? "");
  };
  const asArray = (value, lang = "en") => {
    if (Array.isArray(value)) return value.map((v) => asText(v, lang)).filter(Boolean);
    if (value && typeof value === "object") {
      const picked = value[lang] ?? value.en ?? value.ar;
      return Array.isArray(picked) ? picked.map(String) : [];
    }
    return [];
  };
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const slugify = (value) => String(value || "")
    .toLowerCase().trim()
    .replace(/[^\w\u0600-\u06ff\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

  function requireAdmin() {
    if (CA.session?.role?.() !== "admin") throw new Error("FORBIDDEN");
  }

  async function query(builder, label) {
    if (CA.async?.request) return CA.async.request(builder, { label, timeoutMs: CA.config?.queryTimeoutMs || 15000 });
    return timeout(Promise.resolve(builder), CA.config?.queryTimeoutMs || 15000, label);
  }

  function safe(rows) {
    return Array.isArray(rows) ? rows : [];
  }

  /* ------------------------------------------------------------- capability probe */

  async function detect() {
    if (cache) return cache;
    const base = { mode: "demo", schema: "base", modules: false, videoType: false, db: null, reason: "", signature: "" };
    if (!CA.authReady?.() || CA.session?.role?.() !== "admin" || !CA.session?.userId?.()) {
      cache = base;
      return cache;
    }
    const db = CA.supabaseClient?.();
    if (!db) { cache = base; return cache; }

    let res;
    try {
      res = await query(db.from("courses").select("id").limit(1), "probe-courses");
    } catch (error) {
      cache = { ...base, reason: CA.async?.message?.(error) || error?.message || "NETWORK" };
      return cache;
    }
    if (res?.error) {
      cache = { ...base, reason: res.error.code || res.error.message || "LIVE_UNAVAILABLE" };
      return cache;
    }

    let schema = "base";
    let modules = false;
    let videoType = false;
    try {
      const ext = await query(db.from("courses").select("id, slug, category_id, archived, duration_minutes, thumbnail_url, updated_at").limit(1), "probe-courses-ext");
      if (!ext?.error) {
        schema = "extended";
        const mods = await query(db.from("modules").select("id").limit(1), "probe-modules");
        modules = !mods?.error;
      }
    } catch (error) {
      schema = "base";
    }
    try {
      const vt = await query(db.from("lessons").select("video_type").limit(1), "probe-video-type");
      videoType = !vt?.error;
    } catch { videoType = false; }

    cache = { mode: "live", schema, modules, videoType, db, reason: "", signature: `${CA.session.userId()}:${schema}` };
    return cache;
  }

  function reset() {
    cache = null;
  }

  function mode() {
    return cache || { mode: "demo", schema: "base", modules: false, videoType: false, reason: "" };
  }

  /* ------------------------------------------------------------- normalisation */

  function courseView(course, extras = {}) {
    const category = extras.category || null;
    const modules = extras.modules || [];
    const lessons = extras.lessons || [];
    const students = num(extras.students, 0);
    const completion = num(extras.completionRate, 0);
    return {
      id: course.id,
      raw: course,
      title: course.title,
      slug: course.slug || slugify(asText(course.title, "en")) || `course-${course.id}`,
      description: course.description || "",
      shortDescription: course.short_description || course.shortDescription || "",
      categoryId: course.category_id ?? course.categoryId ?? course.category ?? null,
      categoryName: category?.name || extras.categoryName || null,
      language: course.language || "JavaScript",
      level: LEVELS.includes(course.level) ? course.level : "beginner",
      instructorId: course.instructorId || course.owner_id || course.ownerId || null,
      instructorName: extras.instructorName || null,
      price: num(course.price, 0),
      published: course.published !== false && !course.archived,
      archived: !!course.archived,
      featured: !!course.featured,
      thumbnailUrl: course.thumbnail_url || course.thumbnailUrl || "",
      cover: course.cover || { from: "#0d4436", to: "#071c18", glyph: "</>" },
      durationMinutes: num(course.duration_minutes, num(course.duration, 0)),
      outcomes: asArray(course.outcomes, CA.i18n?.get?.() || "ar"),
      requirements: asArray(course.requirements, CA.i18n?.get?.() || "ar"),
      status: course.archived ? "archived" : course.published ? "published" : "draft",
      students,
      modulesCount: modules.length,
      lessonsCount: lessons.length,
      completionRate: completion,
      createdAt: course.created_at || course.createdAt || null,
      updatedAt: course.updated_at || course.updatedAt || course.created_at || course.createdAt || null,
      modules,
      lessons
    };
  }

  /* ------------------------------------------------------------- local helpers */

  function localDb() {
    requireAdmin();
    return CA.store.get();
  }

  function lessonList(course) {
    const modules = Array.isArray(course.modules) ? course.modules : [];
    return modules.flatMap((m) => (m.lessons || []).map((l) => ({ ...l, moduleId: l.moduleId || m.id })));
  }

  function localEnrollments(data, courseId) {
    return (data.enrollments || []).filter((e) => e.courseId === courseId);
  }

  function localCompletion(data, course) {
    const lessons = lessonList(course);
    const ids = new Set(lessons.map((l) => l.id));
    const enrollments = localEnrollments(data, course.id);
    if (!enrollments.length || !lessons.length) return { rate: 0, completed: 0 };
    let total = 0;
    let done = 0;
    for (const e of enrollments) {
      total += lessons.length;
      done += (data.progress || []).filter((p) => p.userId === e.userId && ids.has(p.lessonId) && p.status === "completed").length;
    }
    return { rate: total ? Math.round((done / total) * 100) : 0, completed: done };
  }

  function localCourseView(course, data) {
    const modules = Array.isArray(course.modules) ? course.modules : [];
    const lessons = lessonList(course);
    const enrolled = localEnrollments(data, course.id);
    const category = (data.categories || []).find((c) => c.id === course.category);
    const instructor = (data.profiles || []).find((p) => p.id === course.instructorId);
    return courseView(course, {
      category,
      modules,
      lessons,
      students: enrolled.length,
      completionRate: localCompletion(data, course).rate,
      instructorName: instructor?.name || null
    });
  }

  function localModules(course) {
    return (Array.isArray(course.modules) ? course.modules : []).map((m, index) => ({
      id: m.id,
      courseId: course.id,
      title: m.title || "",
      description: m.description || "",
      position: index + 1,
      published: true,
      lessons: (m.lessons || []).map((l, li) => ({
        ...l,
        courseId: course.id,
        moduleId: m.id,
        position: l.position ?? li + 1,
        published: l.published !== false,
        preview: !!l.preview,
        minutes: num(l.minutes, 10),
        type: TYPES.includes(l.type) ? l.type : "text"
      }))
    }));
  }

  function recomputeDuration(course) {
    course.duration = lessonList(course).reduce((sum, l) => sum + num(l.minutes, 0), 0);
    course.updatedAt = new Date().toISOString();
  }

  function getLocalCourse(id) {
    const data = localDb();
    const course = (data.courses || []).find((c) => String(c.id) === String(id));
    if (!course) throw new Error("NOT_FOUND");
    return { data, course };
  }

  function localProgressCleanup(data, lessonIds) {
    const ids = new Set(lessonIds.map(String));
    data.progress = (data.progress || []).filter((p) => !ids.has(String(p.lessonId)));
  }

  /* ------------------------------------------------------------- payload mapping */

  function coursePayload(payload, existing = null) {
    const title = payload.title?.ar || payload.title?.en ? payload.title : payload.title || "";
    const description = payload.description ?? payload.fullDescription ?? existing?.description ?? "";
    const short = payload.shortDescription ?? existing?.short_description ?? existing?.shortDescription ?? "";
    const slug = payload.slug || existing?.slug || `${slugify(asText(title, "en")) || "course"}-${Date.now().toString(36).slice(-4)}`;
    return {
      title,
      description,
      short_description: typeof short === "string" ? short : asText(short, "en"),
      slug,
      language: payload.language || existing?.language || "JavaScript",
      level: LEVELS.includes(payload.level) ? payload.level : (existing?.level || "beginner"),
      category_id: payload.categoryId ?? payload.category ?? existing?.category_id ?? null,
      instructorId: payload.instructorId || existing?.owner_id || existing?.instructorId || null,
      price: num(payload.price, num(existing?.price, 0)),
      published: payload.published !== undefined ? !!payload.published : (existing?.published ?? false),
      archived: payload.archived !== undefined ? !!payload.archived : (existing?.archived ?? false),
      featured: payload.featured !== undefined ? !!payload.featured : (existing?.featured ?? false),
      thumbnail_url: payload.thumbnailUrl || existing?.thumbnail_url || "",
      duration_minutes: num(payload.durationMinutes, num(existing?.duration_minutes, 0)),
      outcomes: Array.isArray(payload.outcomes) ? payload.outcomes.filter(Boolean) : (existing?.outcomes || []),
      requirements: Array.isArray(payload.requirements) ? payload.requirements.filter(Boolean) : (existing?.requirements || [])
    };
  }

  /* ------------------------------------------------------------------ list / read */

  async function list() {
    const ctx = await detect();
    if (ctx.mode === "live") {
      const db = ctx.db;
      const coursesRes = await query(
        db.from("courses").select("*").order("created_at", { ascending: false }),
        "admin-courses"
      );
      if (coursesRes.error) throw new Error(coursesRes.error.message || "NETWORK");
      const rows = safe(coursesRes.data);
      if (!rows.length) return { mode: "live", schema: ctx.schema, modules: ctx.modules, courses: [] };
      const ids = rows.map((c) => c.id);

      const [lessonsRes, enrollRes, modulesRes] = await Promise.all([
        query(db.from("lessons").select("*").in("course_id", ids).order("position", { ascending: true }), "admin-lessons"),
        query(db.from("enrollments").select("course_id").in("course_id", ids), "admin-enrollments"),
        ctx.modules
          ? query(db.from("modules").select("*").in("course_id", ids).order("position", { ascending: true }), "admin-modules")
          : Promise.resolve({ data: [] })
      ]);
      if (lessonsRes.error) throw new Error(lessonsRes.error.message || "NETWORK");

      const lessonsByCourse = new Map();
      for (const lesson of safe(lessonsRes.data)) {
        const key = String(lesson.course_id);
        if (!lessonsByCourse.has(key)) lessonsByCourse.set(key, []);
        lessonsByCourse.get(key).push(lesson);
      }

      const modulesByCourse = new Map();
      for (const module of safe(modulesRes.data)) {
        const key = String(module.course_id);
        if (!modulesByCourse.has(key)) modulesByCourse.set(key, []);
        modulesByCourse.get(key).push(module);
      }

      const enrollCount = new Map();
      for (const row of safe(enrollRes.data)) enrollCount.set(String(row.course_id), (enrollCount.get(String(row.course_id)) || 0) + 1);

      let categories = [];
      try {
        const catRes = await query(db.from("categories").select("*").order("name"), "admin-categories");
        categories = safe(catRes.data);
      } catch { categories = []; }
      const catMap = new Map(categories.map((c) => [String(c.id), c]));

      let instructors = [];
      try {
        const rolesRes = await query(db.from("user_roles").select("user_id, role").in("role", ["teacher", "admin"]), "admin-instructors");
        const ids2 = safe(rolesRes.data).map((r) => r.user_id);
        if (ids2.length) {
          const profRes = await query(db.from("profiles").select("id, full_name").in("id", ids2), "admin-instructor-profiles");
          instructors = safe(profRes.data);
        }
      } catch { instructors = []; }
      const instMap = new Map(instructors.map((p) => [String(p.id), { ar: p.full_name || "", en: p.full_name || "" }]));

      // Build module trees. Base schema groups lessons by module_title.
      const courses = rows.map((course) => {
        const key = String(course.id);
        const lessons = (lessonsByCourse.get(key) || []).map((l) => ({
          ...l,
          courseId: course.id,
          moduleId: l.module_id ?? null,
          minutes: num(l.minutes, 10),
          type: TYPES.includes(l.type) ? l.type : "text",
          published: l.published !== false,
          preview: !!l.preview
        }));
        let modules;
        if (ctx.modules) {
          modules = (modulesByCourse.get(key) || []).map((m) => ({
            ...m,
            courseId: course.id,
            lessons: lessons.filter((l) => String(l.module_id) === String(m.id))
          }));
          const orphans = lessons.filter((l) => !l.module_id);
          if (orphans.length) modules.push({ id: `loose-${key}`, courseId: course.id, title: { ar: "دروس غير مصنفة", en: "Unsorted lessons" }, position: 9999, published: false, lessons: orphans, synthetic: true });
        } else {
          const groups = new Map();
          for (const l of lessons) {
            const title = l.module_title || t("عام", "General");
            if (!groups.has(title)) groups.set(title, []);
            groups.get(title).push(l);
          }
          modules = [...groups.entries()].map(([title, group], index) => ({
            id: `legacy-${key}-${index}`,
            courseId: course.id,
            title,
            description: "",
            position: index + 1,
            published: true,
            lessons: group,
            synthetic: true,
            moduleTitle: title
          }));
        }

        const enrolled = enrollCount.get(key) || 0;
        return courseView(course, {
          category: catMap.get(String(course.category_id)) || null,
          modules,
          lessons,
          students: enrolled,
          completionRate: null,
          instructorName: instMap.get(String(course.owner_id)) || null
        });
      });
      return { mode: "live", schema: ctx.schema, modules: ctx.modules, courses };
    }

    const data = localDb();
    return {
      mode: "demo",
      schema: "extended",
      modules: true,
      courses: (data.courses || []).map((course) => localCourseView(course, data)),
      reason: ctx.reason || ""
    };
  }

  async function get(id) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(id);
      return { mode: "demo", course: localCourseView(course, data) };
    }
    const db = ctx.db;
    const res = await query(db.from("courses").select("*").eq("id", id).maybeSingle(), "admin-course");
    if (res.error) throw new Error(res.error.message);
    if (!res.data) throw new Error("NOT_FOUND");
    const course = res.data;
    const lessonsRes = await query(db.from("lessons").select("*").eq("course_id", id).order("position"), "course-lessons");
    const lessons = safe(lessonsRes.data).map((l) => ({ ...l, courseId: id, moduleId: l.module_id ?? null, minutes: num(l.minutes, 10), type: TYPES.includes(l.type) ? l.type : "text", published: l.published !== false, preview: !!l.preview }));
    let modules = [];
    if (ctx.modules) {
      const modRes = await query(db.from("modules").select("*").eq("course_id", id).order("position"), "course-modules");
      modules = safe(modRes.data).map((m) => ({ ...m, courseId: id, lessons: lessons.filter((l) => String(l.module_id) === String(m.id)) }));
    } else {
      const groups = new Map();
      for (const l of lessons) {
        const title = l.module_title || t("عام", "General");
        if (!groups.has(title)) groups.set(title, []);
        groups.get(title).push(l);
      }
      modules = [...groups.entries()].map(([title, group], index) => ({ id: `legacy-${id}-${index}`, courseId: id, title, description: "", position: index + 1, published: true, lessons: group, synthetic: true, moduleTitle: title }));
    }
    const enrollRes = await query(db.from("enrollments").select("course_id").eq("course_id", id), "course-enrollments");
    return {
      mode: "live",
      course: courseView(course, { modules, lessons, students: safe(enrollRes.data).length, completionRate: null })
    };
  }

  async function categories() {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const data = localDb();
      return (data.categories || []).map((c) => ({ id: c.id, name: c.name, slug: c.id, icon: c.icon || "tag", color: c.color || "#06D6A0" }));
    }
    const res = await query(ctx.db.from("categories").select("*").order("name"), "categories");
    if (res.error) return [];
    return safe(res.data).map((c) => ({ id: c.id, name: c.name, slug: c.slug, icon: c.icon || "tag", color: c.color || "#06D6A0" }));
  }

  async function instructors() {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const data = localDb();
      return (data.profiles || []).filter((p) => p.role === "teacher" || p.role === "admin")
        .map((p) => ({ id: p.id, name: p.name, email: p.email }));
    }
    try {
      const roles = await query(ctx.db.from("user_roles").select("user_id, role").in("role", ["teacher", "admin"]), "instructors");
      const ids = safe(roles.data).map((r) => r.user_id);
      if (!ids.length) return [];
      const profiles = await query(ctx.db.from("profiles").select("id, full_name").in("id", ids), "instructor-profiles");
      return safe(profiles.data).map((p) => ({ id: p.id, name: p.full_name || p.id, email: "" }));
    } catch { return []; }
  }

  /* ------------------------------------------------------------------- write ops */

  async function saveCourse(payload) {
    const id = payload.id;
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const data = localDb();
      const existing = id ? (data.courses || []).find((c) => String(c.id) === String(id)) : null;
      if (id && !existing) throw new Error("NOT_FOUND");
      const mapped = coursePayload(payload, existing);
      const now = new Date().toISOString();
      if (existing) {
        existing.title = mapped.title;
        existing.description = mapped.description;
        existing.shortDescription = mapped.short_description;
        existing.slug = mapped.slug;
        existing.language = mapped.language;
        existing.level = mapped.level;
        existing.category = mapped.category_id || existing.category;
        if (mapped.instructorId) existing.instructorId = mapped.instructorId;
        existing.price = mapped.price;
        existing.published = mapped.published;
        existing.archived = mapped.archived;
        existing.featured = mapped.featured;
        existing.thumbnailUrl = mapped.thumbnail_url;
        if (mapped.duration_minutes) existing.duration = mapped.duration_minutes;
        existing.outcomes = { ar: mapped.outcomes, en: mapped.outcomes };
        existing.requirements = { ar: mapped.requirements, en: mapped.requirements };
        existing.updatedAt = now;
        CA.store.save();
        return localCourseView(existing, data);
      }
      const created = {
        id: CA.store.nextId("c"),
        title: mapped.title || { ar: "", en: "" },
        description: mapped.description || { ar: "", en: "" },
        shortDescription: mapped.short_description || "",
        slug: mapped.slug,
        category: mapped.category_id || "cat-other",
        level: mapped.level,
        language: mapped.language,
        instructorId: mapped.instructorId || CA.session.userId(),
        published: mapped.published,
        featured: mapped.featured,
        price: mapped.price,
        thumbnailUrl: mapped.thumbnail_url,
        cover: { from: "#0d4436", to: "#071c18", glyph: "</>" },
        duration: 0,
        outcomes: { ar: mapped.outcomes, en: mapped.outcomes },
        requirements: { ar: mapped.requirements, en: mapped.requirements },
        rating: 0, ratingCount: 0,
        modules: [], lessons: [],
        archived: mapped.archived,
        createdAt: now, updatedAt: now
      };
      data.courses.push(created);
      CA.store.save();
      return localCourseView(created, data);
    }

    const db = ctx.db;
    const mapped = coursePayload(payload);
    const row = {
      title: asText(mapped.title, CA.i18n?.get?.() === "ar" ? "ar" : "en"),
      description: asText(mapped.description, CA.i18n?.get?.() === "ar" ? "ar" : "en"),
      language: mapped.language,
      level: mapped.level,
      price: mapped.price,
      published: mapped.published,
      sequential: true
    };
    if (ctx.schema === "extended") {
      Object.assign(row, {
        slug: mapped.slug,
        category_id: mapped.category_id || null,
        short_description: mapped.short_description,
        thumbnail_url: mapped.thumbnail_url,
        duration_minutes: mapped.duration_minutes,
        archived: mapped.archived,
        featured: mapped.featured,
        outcomes: mapped.outcomes,
        requirements: mapped.requirements,
        updated_at: new Date().toISOString()
      });
    }
    if (mapped.instructorId) row.owner_id = mapped.instructorId;

    if (id) {
      const res = await query(db.from("courses").update(row).eq("id", id).select().single(), "save-course");
      if (res.error) throw new Error(res.error.message);
      return courseView(res.data, {});
    }
    const res = await query(db.from("courses").insert(row).select().single(), "create-course");
    if (res.error) throw new Error(res.error.message);
    return courseView(res.data, {});
  }

  async function remove(id) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const data = localDb();
      const course = (data.courses || []).find((c) => String(c.id) === String(id));
      if (!course) throw new Error("NOT_FOUND");
      const lessonIds = lessonList(course).map((l) => l.id);
      localProgressCleanup(data, lessonIds);
      data.enrollments = (data.enrollments || []).filter((e) => String(e.courseId) !== String(id));
      data.courses = data.courses.filter((c) => String(c.id) !== String(id));
      CA.store.save();
      return true;
    }
    const ids = [];
    const lessons = await query(ctx.db.from("lessons").select("id").eq("course_id", id), "course-lesson-ids");
    safe(lessons.data).forEach((l) => ids.push(String(l.id)));
    if (ids.length) await query(ctx.db.from("lesson_progress").delete().in("lesson_id", ids), "delete-progress");
    const res = await query(ctx.db.from("courses").delete().eq("id", id), "delete-course");
    if (res.error) throw new Error(res.error.message);
    return true;
  }

  async function duplicate(id) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const data = localDb();
      const source = (data.courses || []).find((c) => String(c.id) === String(id));
      if (!source) throw new Error("NOT_FOUND");
      const copy = JSON.parse(JSON.stringify(source));
      copy.id = CA.store.nextId("c");
      copy.title = {
        ar: `${asText(source.title, "ar")} (نسخة)`,
        en: `${asText(source.title, "en")} (copy)`
      };
      copy.slug = `${source.slug || slugify(asText(source.title, "en"))}-copy-${Date.now().toString(36).slice(-4)}`;
      copy.published = false;
      copy.archived = false;
      copy.featured = false;
      copy.createdAt = new Date().toISOString();
      copy.updatedAt = copy.createdAt;
      copy.lessons = [];
      copy.modules = (source.modules || []).map((m, mi) => {
        const moduleId = `${copy.id}-m${mi + 1}`;
        const lessons = (m.lessons || []).map((l, li) => {
          const lesson = { ...l, id: CA.store.nextId("l"), courseId: copy.id, moduleId, position: mi * 100 + li + 1 };
          copy.lessons.push(lesson.id);
          return lesson;
        });
        return { ...m, id: moduleId, lessons };
      });
      data.courses.push(copy);
      CA.store.save();
      return localCourseView(copy, data);
    }

    const db = ctx.db;
    const source = await query(db.from("courses").select("*").eq("id", id).single(), "duplicate-source");
    if (source.error) throw new Error(source.error.message);
    const row = { ...source.data };
    delete row.id;
    delete row.created_at;
    if (ctx.schema === "extended") {
      row.slug = `${row.slug || "course"}-copy-${Date.now().toString(36).slice(-4)}`;
      row.published = false;
      row.archived = false;
      row.featured = false;
      row.updated_at = new Date().toISOString();
    } else {
      row.published = false;
    }
    if (row.title) row.title = `${asText(row.title)} (copy)`;
    const created = await query(db.from("courses").insert(row).select().single(), "duplicate-insert");
    if (created.error) throw new Error(created.error.message);
    const newId = created.data.id;

    const lessons = await query(db.from("lessons").select("*").eq("course_id", id).order("position"), "duplicate-lessons");
    for (const lesson of safe(lessons.data)) {
      const clone = { ...lesson };
      delete clone.id;
      clone.course_id = newId;
      if (clone.title) clone.title = `${asText(clone.title)} (copy)`;
      if (ctx.modules && clone.module_id) clone.module_id = null; // relink below
      await query(db.from("lessons").insert(clone), "duplicate-lesson");
    }
    return get(newId);
  }

  async function setStatus(id, patch) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(id);
      if (patch.published !== undefined) {
        course.published = !!patch.published;
        if (course.published) course.archived = false;
        if (!course.published) course.archived = false;
      }
      if (patch.archived !== undefined) {
        course.archived = !!patch.archived;
        if (course.archived) course.published = false;
      }
      if (patch.featured !== undefined) course.featured = !!patch.featured;
      course.updatedAt = new Date().toISOString();
      CA.store.save();
      return localCourseView(course, data);
    }
    const row = { updated_at: new Date().toISOString() };
    if (ctx.schema !== "extended") delete row.updated_at;
    if (patch.published !== undefined) row.published = !!patch.published;
    if (ctx.schema === "extended") {
      if (patch.archived !== undefined) row.archived = !!patch.archived;
      if (patch.featured !== undefined) row.featured = !!patch.featured;
      if (row.archived) row.published = false;
    }
    const res = await query(ctx.db.from("courses").update(row).eq("id", id).select().single(), "course-status");
    if (res.error) throw new Error(res.error.message);
    return courseView(res.data, {});
  }

  /* ------------------------------------------------------------------- modules */

  async function saveModule(courseId, payload) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(courseId);
      if (payload.id) {
        const module = (course.modules || []).find((m) => String(m.id) === String(payload.id));
        if (!module) throw new Error("NOT_FOUND");
        module.title = payload.title ?? module.title;
        module.description = payload.description ?? module.description;
        if (payload.published !== undefined) module.published = !!payload.published;
      } else {
        const module = {
          id: CA.store.nextId("m"),
          title: payload.title || { ar: "وحدة جديدة", en: "New module" },
          description: payload.description || { ar: "", en: "" },
          lessons: [],
          published: payload.published !== false
        };
        course.modules = course.modules || [];
        course.modules.push(module);
      }
      course.updatedAt = new Date().toISOString();
      CA.store.save();
      return localCourseView(course, data);
    }
    if (!ctx.modules) throw new Error("MIGRATION_REQUIRED");
    const db = ctx.db;
    const title = asText(payload.title, CA.i18n?.get?.() === "ar" ? "ar" : "en");
    if (payload.id) {
      const res = await query(db.from("modules").update({
        title,
        description: asText(payload.description),
        published: payload.published !== false,
        updated_at: new Date().toISOString()
      }).eq("id", payload.id).select().single(), "save-module");
      if (res.error) throw new Error(res.error.message);
      return res.data;
    }
    const last = await query(db.from("modules").select("position").eq("course_id", courseId).order("position", { ascending: false }).limit(1), "module-position");
    const position = (safe(last.data)[0]?.position || 0) + 1;
    const res = await query(db.from("modules").insert({
      course_id: courseId,
      title,
      description: asText(payload.description),
      position,
      published: payload.published !== false
    }).select().single(), "create-module");
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async function deleteModule(courseId, moduleId) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(courseId);
      const module = (course.modules || []).find((m) => String(m.id) === String(moduleId));
      if (!module) throw new Error("NOT_FOUND");
      const lessonIds = (module.lessons || []).map((l) => l.id);
      localProgressCleanup(data, lessonIds);
      course.modules = (course.modules || []).filter((m) => String(m.id) !== String(moduleId));
      course.lessons = (course.lessons || []).filter((lid) => !lessonIds.includes(lid));
      recomputeDuration(course);
      CA.store.save();
      return true;
    }
    if (!ctx.modules) throw new Error("MIGRATION_REQUIRED");
    const db = ctx.db;
    const lessons = await query(db.from("lessons").select("id").eq("module_id", moduleId), "module-lessons");
    const ids = safe(lessons.data).map((l) => String(l.id));
    if (ids.length) {
      await query(db.from("lesson_progress").delete().in("lesson_id", ids), "module-progress");
      await query(db.from("lessons").delete().in("id", ids), "module-lesson-delete");
    }
    const res = await query(db.from("modules").delete().eq("id", moduleId).eq("course_id", courseId), "module-delete");
    if (res.error) throw new Error(res.error.message);
    return true;
  }

  async function reorderModules(courseId, orderedIds) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(courseId);
      const map = new Map((course.modules || []).map((m) => [String(m.id), m]));
      course.modules = orderedIds.map((id) => map.get(String(id))).filter(Boolean);
      course.updatedAt = new Date().toISOString();
      CA.store.save();
      return true;
    }
    if (!ctx.modules) return true;
    for (let i = 0; i < orderedIds.length; i += 1) {
      const res = await query(ctx.db.from("modules").update({ position: i + 1 }).eq("id", orderedIds[i]).eq("course_id", courseId), "reorder-modules");
      if (res.error) throw new Error(res.error.message);
    }
    return true;
  }

  /* ------------------------------------------------------------------- lessons */

  async function saveLesson(courseId, payload) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(courseId);
      const module = (course.modules || []).find((m) => String(m.id) === String(payload.moduleId));
      if (!module) throw new Error("MODULE_REQUIRED");
      let lesson;
      if (payload.id) {
        lesson = lessonList(course).find((l) => String(l.id) === String(payload.id));
        if (!lesson) throw new Error("NOT_FOUND");
        const oldModule = (course.modules || []).find((m) => (m.lessons || []).some((l) => String(l.id) === String(payload.id)));
        Object.assign(lesson, {
          title: payload.title ?? lesson.title,
          description: payload.description ?? lesson.description,
          type: TYPES.includes(payload.type) ? payload.type : lesson.type,
          minutes: num(payload.minutes, lesson.minutes),
          body: payload.body ?? lesson.body,
          code: payload.code ?? lesson.code,
          videoUrl: payload.videoUrl ?? lesson.videoUrl,
          videoType: payload.videoType ?? lesson.videoType,
          published: payload.published !== undefined ? !!payload.published : lesson.published,
          preview: payload.preview !== undefined ? !!payload.preview : lesson.preview,
          completion: payload.completion || lesson.completion,
          quizId: payload.quizId ?? lesson.quizId,
          moduleId: module.id
        });
        if (payload.content) lesson.content = payload.content;
        else if (payload.body !== undefined) lesson.content = { ar: payload.body, en: payload.body };
        if (payload.position !== undefined && payload.position !== null) lesson.position = payload.position;
        if (oldModule && String(oldModule.id) !== String(module.id)) {
          oldModule.lessons = (oldModule.lessons || []).filter((l) => String(l.id) !== String(lesson.id));
          if (payload.position !== undefined && payload.position !== null) lesson.position = payload.position;
          module.lessons.push(lesson);
        }
      } else {
        const maxPos = course.modules.flatMap((m) => m.lessons || []).reduce((m, l) => Math.max(m, Number(l?.position) || 0), 0);
        lesson = {
          id: CA.store.nextId("l"),
          courseId,
          moduleId: module.id,
          position: (payload.position !== undefined && payload.position !== null) ? payload.position : maxPos + 1,
          title: payload.title || { ar: "درس جديد", en: "New lesson" },
          description: payload.description || { ar: "", en: "" },
          type: TYPES.includes(payload.type) ? payload.type : "text",
          minutes: num(payload.minutes, 10),
          body: payload.body || "",
          content: payload.content || { ar: payload.body || "", en: payload.body || "" },
          code: payload.code || "",
          videoUrl: payload.videoUrl || "",
          videoType: payload.videoType || "auto",
          published: payload.published !== false,
          preview: !!payload.preview,
          completion: payload.completion || (payload.type === "video" ? "watch" : "manual"),
          quizId: payload.quizId || null
        };
        module.lessons = module.lessons || [];
        module.lessons.push(lesson);
        course.lessons = course.lessons || [];
        course.lessons.push(lesson.id);
      }
      recomputeDuration(course);
      CA.store.save();
      return localCourseView(course, data);
    }

    const db = ctx.db;
    const moduleRes = payload.moduleId && ctx.modules
      ? await query(db.from("modules").select("id, title, position").eq("id", payload.moduleId).maybeSingle(), "lesson-module")
      : { data: null };
    const moduleRow = moduleRes.data || null;

    let position = num(payload.position, 0);
    if (payload.id && (payload.position === undefined || payload.position === null) && position === 0) {
      const existing = await query(db.from("lessons").select("position").eq("id", payload.id).maybeSingle(), "lesson-position");
      if (safe(existing.data)?.[0]?.position) position = existing.data[0].position;
    }
    const row = {
      course_id: courseId,
      module_title: moduleRow ? asText(moduleRow.title) : asText(payload.moduleTitle || ""),
      position,
      title: asText(payload.title, CA.i18n?.get?.() === "ar" ? "ar" : "en"),
      body: asText(payload.body || ""),
      code: String(payload.code || ""),
      video_url: String(payload.videoUrl || "")
    };
    if (ctx.schema === "extended") {
      Object.assign(row, {
        module_id: moduleRow?.id || null,
        description: asText(payload.description || ""),
        type: TYPES.includes(payload.type) ? payload.type : "text",
        minutes: num(payload.minutes, 10),
        preview: !!payload.preview,
        published: payload.published !== false,
        updated_at: new Date().toISOString()
      });
    }
    if (ctx.videoType) row.video_type = String(payload.videoType || "auto");

    if (payload.id) {
      const res = await query(db.from("lessons").update(row).eq("id", payload.id).select().single(), "save-lesson");
      if (res.error) throw new Error(res.error.message);
      return res.data;
    }

    if (!row.position) {
      const last = await query(db.from("lessons").select("position").eq("course_id", courseId).order("position", { ascending: false }).limit(1), "lesson-position");
      row.position = (safe(last.data)[0]?.position || 0) + 1;
    }
    const res = await query(db.from("lessons").insert(row).select().single(), "create-lesson");
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async function deleteLesson(courseId, lessonId) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(courseId);
      (course.modules || []).forEach((m) => { m.lessons = (m.lessons || []).filter((l) => String(l.id) !== String(lessonId)); });
      course.lessons = (course.lessons || []).filter((id) => String(id) !== String(lessonId));
      localProgressCleanup(data, [lessonId]);
      recomputeDuration(course);
      CA.store.save();
      return true;
    }
    await query(ctx.db.from("lesson_progress").delete().eq("lesson_id", String(lessonId)), "delete-lesson-progress");
    const res = await query(ctx.db.from("lessons").delete().eq("id", lessonId).eq("course_id", courseId), "delete-lesson");
    if (res.error) throw new Error(res.error.message);
    return true;
  }

  function twoPhasePositions(db, table, courseId, orderedIds, column = "position") {
    return (async () => {
      for (let i = 0; i < orderedIds.length; i += 1) {
        const res = await query(db.from(table).update({ [column]: -(i + 1) }).eq("id", orderedIds[i]).eq("course_id", courseId), `reorder-${table}-neg`);
        if (res.error) throw new Error(res.error.message);
      }
      for (let i = 0; i < orderedIds.length; i += 1) {
        const res = await query(db.from(table).update({ [column]: i + 1 }).eq("id", orderedIds[i]).eq("course_id", courseId), `reorder-${table}`);
        if (res.error) throw new Error(res.error.message);
      }
    })();
  }

  async function reorderLessons(courseId, moduleId, orderedIds) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const { data, course } = getLocalCourse(courseId);
      const module = (course.modules || []).find((m) => String(m.id) === String(moduleId));
      if (!module) throw new Error("NOT_FOUND");
      const map = new Map((module.lessons || []).map((l) => [String(l.id), l]));
      module.lessons = orderedIds.map((id) => map.get(String(id))).filter(Boolean);
      module.lessons.forEach((l, i) => { l.position = i + 1; });
      course.updatedAt = new Date().toISOString();
      CA.store.save();
      return true;
    }
    if (!ctx.modules) {
      // Base schema: positions are per course and must be unique. Reorder within the course.
      await twoPhasePositions(ctx.db, "lessons", courseId, orderedIds);
      return true;
    }
    for (let i = 0; i < orderedIds.length; i += 1) {
      const res = await query(ctx.db.from("lessons").update({ position: i + 1 }).eq("id", orderedIds[i]).eq("course_id", courseId), "reorder-lessons");
      if (res.error) throw new Error(res.error.message);
    }
    return true;
  }

  /* ------------------------------------------------------------------ students */

  async function students(courseId) {
    const ctx = await detect();
    if (ctx.mode === "demo") {
      const data = localDb();
      const course = (data.courses || []).find((c) => String(c.id) === String(courseId));
      if (!course) throw new Error("NOT_FOUND");
      const lessons = lessonList(course);
      const ids = new Set(lessons.map((l) => String(l.id)));
      return localEnrollments(data, courseId).map((e) => {
        const profile = (data.profiles || []).find((p) => p.id === e.userId) || { name: e.userId, email: "" };
        const done = (data.progress || []).filter((p) => p.userId === e.userId && ids.has(String(p.lessonId)) && p.status === "completed").length;
        const progress = lessons.length ? Math.round((done / lessons.length) * 100) : 0;
        return {
          id: e.userId,
          name: profile.name || profile.email || e.userId,
          email: profile.email || "",
          avatarColor: profile.avatarColor || null,
          enrolledAt: e.enrolledAt || e.createdAt || null,
          progress,
          completed: progress >= 100,
          lessonsDone: done,
          lessonsTotal: lessons.length
        };
      }).sort((a, b) => new Date(b.enrolledAt || 0) - new Date(a.enrolledAt || 0));
    }

    const db = ctx.db;
    const [enrollRes, lessonRes] = await Promise.all([
      query(db.from("enrollments").select("user_id, created_at").eq("course_id", courseId), "course-students"),
      query(db.from("lessons").select("id").eq("course_id", courseId), "course-student-lessons")
    ]);
    if (enrollRes.error) throw new Error(enrollRes.error.message);
    const rows = safe(enrollRes.data);
    const lessonIds = safe(lessonRes.data).map((l) => String(l.id));
    if (!rows.length) return [];
    const userIds = rows.map((r) => r.user_id);
    const [profilesRes, progressRes] = await Promise.all([
      query(db.from("profiles").select("id, full_name, avatar_url").in("id", userIds), "student-profiles"),
      lessonIds.length
        ? query(db.from("lesson_progress").select("student_id, lesson_id, status").in("student_id", userIds).in("lesson_id", lessonIds), "student-progress")
        : Promise.resolve({ data: [] })
    ]);
    const profileMap = new Map(safe(profilesRes.data).map((p) => [String(p.id), p]));
    const doneMap = new Map();
    for (const p of safe(progressRes.data)) {
      if (p.status !== "completed") continue;
      doneMap.set(String(p.student_id), (doneMap.get(String(p.student_id)) || 0) + 1);
    }
    return rows.map((r) => {
      const profile = profileMap.get(String(r.user_id)) || {};
      const done = doneMap.get(String(r.user_id)) || 0;
      return {
        id: r.user_id,
        name: profile.full_name || String(r.user_id).slice(0, 8),
        email: "",
        avatarUrl: profile.avatar_url || "",
        enrolledAt: r.created_at,
        lessonsDone: done,
        lessonsTotal: lessonIds.length,
        progress: lessonIds.length ? Math.round((done / lessonIds.length) * 100) : 0,
        completed: lessonIds.length > 0 && done >= lessonIds.length
      };
    });
  }

  /* ----------------------------------------------------------------- analytics */

  async function analytics(courseId) {
    const ctx = await detect();
    const courseResult = await get(courseId);
    const course = courseResult.course;
    const rows = await students(courseId);
    const lessonIds = course.lessons.map((l) => String(l.id));
    let completedTotal = 0;
    let engagement = [];

    if (ctx.mode === "demo") {
      const data = localDb();
      completedTotal = (data.progress || []).filter((p) => lessonIds.includes(String(p.lessonId)) && p.status === "completed").length;
      engagement = course.lessons.map((l) => ({
        id: l.id,
        title: l.title,
        moduleTitle: course.modules.find((m) => String(m.id) === String(l.moduleId))?.title || "",
        completed: (data.progress || []).filter((p) => String(p.lessonId) === String(l.id) && p.status === "completed").length
      }));
    } else {
      const db = ctx.db;
      if (lessonIds.length) {
        const progressRes = await query(db.from("lesson_progress").select("lesson_id, status").in("lesson_id", lessonIds), "analytics-progress");
        const list = safe(progressRes.data).filter((p) => p.status === "completed");
        completedTotal = list.length;
        const counts = new Map();
        for (const p of list) counts.set(String(p.lesson_id), (counts.get(String(p.lesson_id)) || 0) + 1);
        engagement = course.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          moduleTitle: course.modules.find((m) => String(m.id) === String(l.moduleId))?.title || "",
          completed: counts.get(String(l.id)) || 0
        }));
      }
    }

    const possible = rows.length * (lessonIds.length || 0);
    const completionRate = possible ? Math.round((completedTotal / possible) * 100) : 0;
    const completedStudents = rows.filter((r) => r.completed).length;
    const avgProgress = rows.length ? Math.round(rows.reduce((sum, r) => sum + r.progress, 0) / rows.length) : 0;

    return {
      course,
      students: rows.length,
      lessons: lessonIds.length,
      modules: course.modules.length,
      completionRate,
      completedStudents,
      avgProgress,
      engagement,
      enrollmentsSeries: enrollmentsByDay(rows)
    };
  }

  function enrollmentsByDay(rows) {
    const days = [];
    for (let i = 13; i >= 0; i -= 1) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const key = date.toISOString().slice(0, 10);
      days.push({ date: key, label: date.toISOString(), count: 0 });
    }
    const index = new Map(days.map((d) => [d.date, d]));
    for (const row of rows) {
      if (!row.enrolledAt) continue;
      const key = new Date(row.enrolledAt).toISOString().slice(0, 10);
      if (index.has(key)) index.get(key).count += 1;
    }
    return days;
  }

  function exportRows(courses) {
    return (courses || []).map((c) => ([
      c.id,
      asText(c.title),
      c.slug,
      c.language,
      c.level,
      c.status,
      c.students,
      c.modulesCount,
      c.lessonsCount,
      c.durationMinutes,
      c.updatedAt || "",
      c.instructorName?.en || c.instructorName?.ar || ""
    ]));
  }

  return {
    init: detect,
    detect,
    reset,
    mode,
    list,
    get,
    categories,
    instructors,
    saveCourse,
    remove,
    duplicate,
    setStatus,
    saveModule,
    deleteModule,
    reorderModules,
    saveLesson,
    deleteLesson,
    reorderLessons,
    students,
    analytics,
    exportRows,
    asText,
    asArray,
    slugify,
    LEVELS,
    TYPES
  };
})();
