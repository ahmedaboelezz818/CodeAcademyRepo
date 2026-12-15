/* Build the academy curriculum artifacts from tools/curriculum/unit-*.js.

   Usage: node tools/build-curriculum.js

   The same source produces both deliverables:
   1. supabase/seed_academy_2025_2026.sql — replay-safe Supabase seed.
   2. js/data/curriculum-2025-2026.js — the exact content used by the local demo UI,
      so the student pages can be verified without a live database.
*/
"use strict";

const fs = require("fs");
const path = require("path");
const { units } = require("./curriculum");

const ROOT = path.resolve(__dirname, "..");
const CLIENT_OUT = path.join(ROOT, "js", "data", "curriculum-2025-2026.js");
const SQL_OUT = path.join(ROOT, "supabase", "seed_academy_2025_2026.sql");

const COURSE = {
  id: "c-academy-ai",
  slug: "programming-and-ai-2025-2026",
  title: "البرمجة والذكاء الاصطناعي",
  titleEn: "Programming and Artificial Intelligence",
  stage: "الصف الأول الثانوي",
  year: "2025–2026",
  description:
    "منهج الصف الأول الثانوي 2025–2026: المعلومات والوسائط، الحقوق الرقمية، أمن المعلومات، الاتصالات، تصميم المعلومات والأنظمة العددية، الحاسوب والشبكات وقواعد البيانات، تحليل البيانات والمحاكاة، ثم البرمجة والخوارزميات. شرح عربي مبسّط، أمثلة من الحياة، أكواد مشروحة سطرًا بسطر، اختبارات قصيرة وأنشطة تطبيقية.",
  descriptionEn:
    "The 2025–2026 first-year secondary curriculum: information and media, digital rights, information security, communication, data representation and number systems, computers, networks, databases, data analysis, simulation, and programming. Clear Arabic explanations with code walkthroughs, short quizzes, and activities.",
  category: "school-curriculum",
  categoryName: "المنهج المدرسي",
  categoryNameEn: "School Curriculum",
  level: "beginner",
  language: "Python / JavaScript / SQL",
  instructorId: "t-sara",
  outcomesAr: [
    "فهم مفاهيم المعلومات والوسائط والحقوق الرقمية",
    "تطبيق أساسيات أمن المعلومات وحماية الخصوصية",
    "التحويل بين الأنظمة العددية وتمثيل الصوت والصورة",
    "فهم مكوّنات الحاسوب والشبكات وقواعد البيانات",
    "تحليل البيانات بالمتوسط والتباين والانحراف المعياري",
    "بناء نماذج محاكاة وقوائم انتظار بسيطة",
    "كتابة خوارزميات وبرامج بالمتغيرات والشروط والحلقات"
  ],
  outcomesEn: [
    "Understand information, media, and digital rights",
    "Apply information-security and privacy basics",
    "Convert between number systems and represent media digitally",
    "Understand computer components, networks, and databases",
    "Analyse data with mean, variance, and standard deviation",
    "Build simple simulations and queue models",
    "Write algorithms with variables, conditions, and loops"
  ],
  requirementsAr: ["جهاز حاسوب أو هاتف متصل بالإنترنت", "لا يشترط خبرة برمجية سابقة"],
  requirementsEn: ["A computer or phone with internet access", "No prior programming experience required"]
};

/* ------------------------------------------------------------------ helpers */

const AR_DIGITS = (n) => String(n);

function fail(message) {
  throw new Error(message);
}

function list(value, field, where, min = 2) {
  if (!Array.isArray(value) || value.length < min) fail(`${where}: ${field} must be an array of at least ${min} items`);
  if (value.some((item) => !String(item || "").trim())) fail(`${where}: ${field} contains an empty item`);
  return value;
}

function text(value, field, where) {
  if (!String(value || "").trim()) fail(`${where}: ${field} is empty`);
  return String(value);
}

function validateLesson(unit, lesson, index) {
  const where = `unit ${unit.number} lesson ${index + 1} (${lesson.id})`;
  text(lesson.id, "id", where);
  text(lesson.title, "title", where);
  text(lesson.en, "en", where);
  text(lesson.intro, "intro", where);
  text(lesson.activity, "activity", where);
  list(lesson.goals, "goals", where, 2);
  list(lesson.explain, "explain", where, 2);
  list(lesson.terms, "terms", where, 2);
  list(lesson.daily, "daily", where, 2);
  list(lesson.practical, "practical", where, 2);
  list(lesson.summary, "summary", where, 2);
  list(lesson.review, "review", where, 2);
  list(lesson.quiz, "quiz", where, 2);
  if (!Number.isFinite(Number(lesson.minutes)) || Number(lesson.minutes) < 4) fail(`${where}: invalid minutes`);
  for (const part of lesson.explain) {
    text(part.h, "explain.h", where);
    list(part.p, "explain.p", where, 1);
  }
  for (const term of lesson.terms) {
    text(term.en, "term.en", where);
    text(term.ar, "term.ar", where);
    text(term.d, "term.d", where);
  }
  for (const item of lesson.review) {
    text(item.q, "review.q", where);
    text(item.a, "review.a", where);
  }
  for (const item of lesson.quiz) {
    text(item.q, "quiz.q", where);
    if (!Array.isArray(item.o) || item.o.length < 2) fail(`${where}: quiz options`);
    item.o.forEach((option, i) => text(option, `quiz.o[${i}]`, where));
    if (!Number.isInteger(item.a) || item.a < 0 || item.a >= item.o.length) fail(`${where}: quiz answer index`);
    text(item.e, "quiz.e", where);
    for (const value of [item.q, item.e, ...item.o]) if (value.includes("|")) fail(`${where}: quiz text cannot contain "|"`);
  }
  if (lesson.code) {
    text(lesson.code.lang, "code.lang", where);
    if (!Array.isArray(lesson.code.code) || !lesson.code.code.length) fail(`${where}: code.code must be a non-empty array`);
    if (lesson.code.code.some((line) => typeof line !== "string")) fail(`${where}: code.code must contain strings only`);
    text(lesson.code.output, "code.output", where);
    if (!Array.isArray(lesson.code.lines) || lesson.code.lines.length !== lesson.code.code.length) {
      fail(`${where}: code.lines must match code.code line count (${lesson.code.code.length})`);
    }
    for (const line of lesson.code.lines) if (typeof line !== "string") fail(`${where}: code.lines must be strings`);
    for (const line of lesson.code.code) if (String(line).includes("$ca$") || String(line).includes(":::end")) fail(`${where}: reserved token in code`);
  }
}

function validate() {
  if (units.length !== 12) fail(`expected 12 units, found ${units.length}`);
  const ids = new Set();
  let lessons = 0;
  let codeLessons = 0;
  let quizzes = 0;
  let activities = 0;
  for (const unit of units) {
    text(unit.title, "unit.title", `unit ${unit.number}`);
    text(unit.titleEn, "unit.titleEn", `unit ${unit.number}`);
    text(unit.description, "unit.description", `unit ${unit.number}`);
    if (!Array.isArray(unit.lessons) || !unit.lessons.length) fail(`unit ${unit.number} has no lessons`);
    unit.lessons.forEach((lesson, index) => {
      if (ids.has(lesson.id)) fail(`duplicate lesson id: ${lesson.id}`);
      ids.add(lesson.id);
      validateLesson(unit, lesson, index);
      lessons += 1;
      if (lesson.code) codeLessons += 1;
      quizzes += lesson.quiz.length;
      activities += 1;
    });
  }
  if (lessons !== 96) fail(`expected 96 lessons, found ${lessons}`);
  return { lessons, codeLessons, quizzes, activities };
}

function composeBody(lesson) {
  const out = [];
  out.push("## مقدمة", "", lesson.intro, "");
  out.push("## أهداف التعلم", "");
  for (const goal of lesson.goals) out.push(`- ${goal}`);
  out.push("", "## الشرح", "");
  for (const part of lesson.explain) {
    out.push(`### ${part.h}`);
    for (const paragraph of part.p) out.push("", paragraph);
    out.push("");
  }
  out.push("## مصطلحات إنجليزية مهمة", "");
  for (const term of lesson.terms) out.push(`- **${term.en}** — ${term.ar}: ${term.d}`);
  out.push("", "## أمثلة من الحياة اليومية", "");
  for (const item of lesson.daily) out.push(`- ${item}`);
  out.push("", "## أمثلة عملية", "");
  for (const item of lesson.practical) out.push(`- ${item}`);
  out.push("");
  if (lesson.code) {
    out.push("## مثال برمجي مشروح", "");
    out.push(":::code " + lesson.code.lang);
    for (const line of lesson.code.code) out.push(line);
    out.push(":::lines");
    lesson.code.lines.forEach((line, index) => out.push(`${index + 1}|${line}`));
    out.push(":::output");
    for (const line of String(lesson.code.output).split("\n")) out.push(line);
    out.push(":::end", "");
  }
  out.push("## ملخص الدرس", "");
  for (const item of lesson.summary) out.push(`- ${item}`);
  out.push("", "## أسئلة المراجعة", "");
  lesson.review.forEach((item, index) => out.push(`${index + 1}. ${item.q} — **الإجابة:** ${item.a}`));
  out.push("", "## اختبار قصير تفاعلي", "");
  out.push(":::quiz");
  for (const item of lesson.quiz) out.push([item.q, ...item.o, String(item.a), item.e].join("|"));
  out.push(":::end", "");
  out.push("## نشاط تطبيقي", "");
  out.push(":::activity");
  out.push(lesson.activity);
  out.push(":::end", "");
  return out.join("\n").replace(/\n{4,}/g, "\n\n\n").trim() + "\n";
}

function clientLesson(unit, lesson, index, position) {
  return {
    id: `acad-u${unit.number}-l${index + 1}`,
    courseId: COURSE.id,
    moduleId: `${COURSE.id}-m${unit.number}`,
    position,
    unit: unit.number,
    title: lesson.title,
    en: lesson.en,
    minutes: Number(lesson.minutes),
    type: lesson.code ? "code" : "text",
    hasCode: !!lesson.code,
    codeLang: lesson.code ? lesson.code.lang : "",
    output: lesson.code ? lesson.code.output : "",
    body: composeBody(lesson),
    quizCount: lesson.quiz.length,
    quiz: lesson.quiz.map((item) => ({
      type: (item.o.length === 2 && item.o[0] === "صح" && item.o[1] === "خطأ") ? "tf" : "mcq",
      prompt: item.q,
      options: item.o,
      answer: item.a,
      explanation: item.e
    })),
    reviewCount: lesson.review.length
  };
}

function buildClient() {
  let position = 0;
  const clientUnits = units.map((unit) => {
    const lessons = unit.lessons.map((lesson, index) => {
      position += 1;
      return clientLesson(unit, lesson, index, position);
    });
    return {
      number: unit.number,
      title: unit.title,
      titleEn: unit.titleEn,
      description: unit.description,
      lessons
    };
  });
  const totalMinutes = clientUnits.reduce((sum, unit) => sum + unit.lessons.reduce((s, l) => s + l.minutes, 0), 0);
  return {
    version: "2025-2026",
    course: {
      ...COURSE,
      duration: totalMinutes,
      unitsCount: clientUnits.length,
      lessonsCount: position
    },
    units: clientUnits
  };
}

/* ---------------------------------------------------------------------- SQL */

function dollar(value) {
  const raw = String(value ?? "");
  if (raw.includes("$ca$")) fail("content contains the reserved $ca$ tag");
  return `$ca$${raw}$ca$`;
}

function quote(value) {
  return `'${String(value ?? "").replace(/'/g, "''")}'`;
}

function buildSql(report) {
  let position = 0;
  const lessonBlocks = [];

  for (const unit of units) {
    lessonBlocks.push(`  -- ===== الوحدة ${unit.number}: ${unit.title} =====`);
    lessonBlocks.push(`  select id into v_module from public.modules where course_id = v_course and position = ${unit.number};`);
    lessonBlocks.push(`  if v_module is null then`);
    lessonBlocks.push(`    insert into public.modules (course_id, title, description, position)`);
    lessonBlocks.push(`    values (v_course, ${quote(unit.title)}, ${quote(unit.description)}, ${unit.number}) returning id into v_module;`);
    lessonBlocks.push(`  else`);
    lessonBlocks.push(`    update public.modules set title = ${quote(unit.title)}, description = ${quote(unit.description)} where id = v_module;`);
    lessonBlocks.push(`  end if;`);
    lessonBlocks.push("");
    unit.lessons.forEach((lesson) => {
      position += 1;
      const body = composeBody(lesson);
      const codeText = lesson.code ? lesson.code.code.join("\n") : "";
      lessonBlocks.push(`  -- ${String(position).padStart(2, "0")}) ${lesson.title}`);
      lessonBlocks.push(`  select id into v_lesson from public.lessons where course_id = v_course and position = ${position};`);
      lessonBlocks.push(`  if v_lesson is null then`);
      lessonBlocks.push(`    insert into public.lessons (course_id, module_id, module_title, position, title, body, code, video_url, video_type)`);
      lessonBlocks.push(`    values (v_course, v_module, ${quote(unit.title)}, ${position}, ${quote(lesson.title)}, ${dollar(body)}, ${dollar(codeText)}, '', 'auto')`);
      lessonBlocks.push(`    returning id into v_lesson;`);
      lessonBlocks.push(`  else`);
      lessonBlocks.push(`    update public.lessons set`);
      lessonBlocks.push(`      module_id = v_module, module_title = ${quote(unit.title)}, title = ${quote(lesson.title)},`);
      lessonBlocks.push(`      body = ${dollar(body)}, code = ${dollar(codeText)},`);
      lessonBlocks.push(`      video_url = '', video_type = 'auto'`);
      lessonBlocks.push(`    where id = v_lesson;`);
      lessonBlocks.push(`  end if;`);
      lessonBlocks.push(`  select id into v_quiz from public.quizzes where lesson_id = v_lesson limit 1;`);
      lessonBlocks.push(`  if v_quiz is null then`);
      lessonBlocks.push(`    insert into public.quizzes (title, course_id, lesson_id, minutes, pass_score, is_required, max_attempts, show_answers, published, owner_id)`);
      lessonBlocks.push(`    values (${quote("اختبار: " + lesson.title)}, v_course, v_lesson, 0, 60, true, null, true, true, v_owner)`);
      lessonBlocks.push(`    returning id into v_quiz;`);
      lesson.quiz.forEach((qItem, qi) => {
        const qType = (qItem.o.length === 2 && qItem.o[0] === "صح" && qItem.o[1] === "خطأ") ? "tf" : "mcq";
        const optsJson = JSON.stringify(qItem.o);
        const ansJson = JSON.stringify(String(qItem.a));
        lessonBlocks.push(`    insert into public.questions (quiz_id, position, type, prompt, code, options, points)`);
        lessonBlocks.push(`    values (v_quiz, ${qi + 1}, ${quote(qType)}, ${dollar(qItem.q)}, '', ${dollar(optsJson)}::jsonb, 1) returning id into v_question;`);
        lessonBlocks.push(`    insert into public.answer_keys (question_id, answer, explanation)`);
        lessonBlocks.push(`    values (v_question, ${dollar(ansJson)}::jsonb, ${dollar(qItem.e)});`);
      });
      lessonBlocks.push(`  end if;`);
      lessonBlocks.push("");
    });
    // Keep unit numbering readable in the generated file.
    lessonBlocks.push("");
  }

  const minutes = units.reduce((sum, unit) => sum + unit.lessons.reduce((s, l) => s + Number(l.minutes), 0), 0);
  const desc = COURSE.description;
  const outcomes = COURSE.outcomesAr;

  return `-- =====================================================================
-- seed_academy_2025_2026.sql
-- كورس: ${COURSE.title} — ${COURSE.stage} — ${COURSE.year}
-- وحدات: ${units.length} | دروس: ${report.lessons} | دروس بأكواد: ${report.codeLessons}
-- اختبارات قصيرة: ${report.quizzes} | أنشطة: ${report.activities}
--
-- ملف Seed مستقل وقابل لإعادة التشغيل:
--   * لا يحذف شيئًا ولا يستخدم TRUNCATE.
--   * يعتمد على مفتاح slug للكورس و(course_id, position) للوحدات والدروس.
--   * تشغيله مرة أخرى يحدّث المحتوى بدل إنشاء نسخ مكررة.
--   * لا يلمس auth.users أو profiles أو user_roles أو payments أو audit_logs.
--
-- التشغيل اليدوي: Supabase → SQL Editor → الصق الملف كاملًا → Run.
-- نفّذ reset_academy_content.sql أولًا فقط إذا أردت البدء من محتوى فارغ.
-- =====================================================================

begin;

do $seed$
declare
  v_category bigint;
  v_course bigint;
  v_module bigint;
  v_lesson bigint;
  v_quiz bigint;
  v_question bigint;
  v_owner uuid;
begin
  -- التصنيف
  insert into public.categories (name, slug, description)
  values (${quote(COURSE.categoryName)}, ${quote(COURSE.category)}, ${quote("مناهج المدرسة الثانوية ومسارات التعلّم المنهجية")})
  on conflict (slug) do update
    set name = excluded.name, description = excluded.description
  returning id into v_category;

  -- مالك الكورس: أول أدمن موجود، وإلا المستخدم المنفّذ
  select user_id into v_owner from public.user_roles where role = 'admin' order by user_id limit 1;
  v_owner := coalesce(v_owner, auth.uid());

  -- الكورس (slug فريد)
  select id into v_course from public.courses where slug = ${quote(COURSE.slug)};
  if v_course is null then
    insert into public.courses
      (title, description, level, language, sequential, published,
       category_id, slug, thumbnail_url, duration, is_archived, owner_id, price)
    values
      (${quote(COURSE.title)}, ${quote(desc)}, ${quote(COURSE.level)}, ${quote(COURSE.language)}, true, true,
       v_category, ${quote(COURSE.slug)}, '', ${minutes}, false, v_owner, 0)
    returning id into v_course;
  else
    update public.courses set
      title = ${quote(COURSE.title)},
      description = ${quote(desc)},
      level = ${quote(COURSE.level)},
      language = ${quote(COURSE.language)},
      sequential = true,
      published = true,
      category_id = v_category,
      duration = ${minutes},
      is_archived = false,
      owner_id = coalesce(owner_id, v_owner),
      price = 0
    where id = v_course;
  end if;

${lessonBlocks.join("\n")}

  raise notice 'Seed complete: course %, % modules, % lessons', v_course, ${units.length}, ${report.lessons};
end
$seed$;

commit;

-- --------------------------------------------------------------------- تقرير
select
  c.id as course_id,
  c.slug,
  c.title,
  c.published,
  c.sequential,
  count(distinct m.id) as modules,
  count(l.id) as lessons,
  coalesce(sum(case when l.code <> '' then 1 else 0 end), 0) as lessons_with_code,
  coalesce(sum(case when l.body like '%:::quiz%' then 1 else 0 end), 0) as lessons_with_quiz,
  coalesce(sum(case when l.body like '%:::activity%' then 1 else 0 end), 0) as lessons_with_activity,
  min(l.position) as first_position,
  max(l.position) as last_position
from public.courses c
left join public.modules m on m.course_id = c.id
left join public.lessons l on l.course_id = c.id
where c.slug = ${quote(COURSE.slug)}
group by c.id, c.slug, c.title, c.published, c.sequential;

-- فحص عدم التكرار (يجب أن يعيد 0 صفوف)
select course_id, position, count(*) as duplicates
from public.lessons
where course_id = (select id from public.courses where slug = ${quote(COURSE.slug)})
group by course_id, position
having count(*) > 1;

-- فحص الدروس الفارغة (يجب أن يعيد 0 صفوف)
select l.id, l.position, l.title
from public.lessons l
join public.courses c on c.id = l.course_id
where c.slug = ${quote(COURSE.slug)}
  and (trim(l.title) = '' or trim(l.body) = '' or length(l.body) < 200);

-- فحص الوحدات الفارغة (يجب أن يعيد 0 صفوف)
select m.id, m.position, m.title
from public.modules m
join public.courses c on c.id = m.course_id
where c.slug = ${quote(COURSE.slug)}
  and not exists (select 1 from public.lessons l where l.module_id = m.id);
`;
}

/* --------------------------------------------------------------------- main */

function main() {
  const report = validate();
  const client = buildClient();
  fs.mkdirSync(path.dirname(CLIENT_OUT), { recursive: true });
  fs.mkdirSync(path.dirname(SQL_OUT), { recursive: true });
  fs.writeFileSync(
    CLIENT_OUT,
    `/* Generated by tools/build-curriculum.js — do not edit by hand. */\nwindow.CA_CURRICULUM = ${JSON.stringify(client, null, 2)};\n`,
    "utf8"
  );
  fs.writeFileSync(SQL_OUT, buildSql(report), "utf8");
  console.log(`client: ${path.relative(ROOT, CLIENT_OUT)}`);
  console.log(`sql:    ${path.relative(ROOT, SQL_OUT)}`);
  console.log(`units: ${units.length} | lessons: ${report.lessons} | code lessons: ${report.codeLessons} | quiz questions: ${report.quizzes} | activities: ${report.activities}`);
}

main();
