# Implementation

This document describes what has been implemented in the Code Academy project at
`C:\Programming.vsCode\WebPages\CodeAcademy`.

Everything is vanilla JavaScript (no modules, no bundler, no framework). The SPA is a set of
classic `<script>` files loaded in order by `index.html`; routing is hash-based
(`#/courses`, `#/courses/:id`, ...).

## 1. Entry points

- `index.html` — SPA shell: skip link, `#shell-root`, script includes in dependency order,
  noscript fallback.
- `auth.html` — authentication (login / register / forgot password screens; Supabase live flows).
- Legacy standalone pages remain on disk (not part of the SPA).

## 2. Shared core (`js/core/`)

| File | Responsibility |
| --- | --- |
| `util.js` | DOM helpers (`el`, `append`, `frag`, `pick`, `pickLang`, `debounce`, `csv`, `download`, ...). `pickLang` selects a localized array/object (`{ ar, en }`) without stringifying arrays. |
| `icons.js` | Inline SVG icon set (no Lucide dependency). |
| `prefs.js` | `CA.i18n` (ar/en + `dir`), `CA.t`/`CA.pick`, `CA.theme` (dark default, light persisted), and `CA.isLive()` (requires Supabase SDK + credentials; rejects `service_role`). |
| `store.js` | Seeds the demo database into `localStorage` (`ca-demo-db`), persists changes, and exposes `reset()`. |
| `supa.js` | Supabase client factory; only creates a client when live mode is active. |
| `session.js` | Demo session (personas `u-ahmed`, `t-sara`, `a-admin`) and Supabase live session handling; role resolution. |
| `motion.js` | Scroll/motion layer: one-shot reveal with variants (up/down/left/right/fade/scale/blur), stagger, in-view card feedback, subtle parallax, scroll progress, counters, tilt/glow, ripple. IntersectionObserver + rAF, full `prefers-reduced-motion` support and a safety reveal. |
| `video.js` | Unified lesson video engine. Parses YouTube, Vimeo, Dailymotion, Google Drive and direct MP4/WebM/Ogg/MOV links, or an explicit embed URL. Renders an HTML5 player (play/pause, volume, speed, progress, fullscreen, keyboard, saved volume) or a sandboxed iframe. Never guesses an embed and never writes user input as HTML. |
| `codewrite.js` | Live code presentation: tokenizer + syntax highlighting (JS/TS, HTML, CSS, Python, Java, C/C++, C#, SQL, JSON, Bash, PHP, Ruby, Go, Rust, Kotlin, Swift), line numbers, file/language label, character typing with blinking cursor, line-by-line or instant reveal, speed, pause/resume/replay/show-all, copy, one-shot auto start in view, optional safe run hand-off. |
| `judge.js` | Isolated code execution sandbox used by the playground (iframe + Worker, timeouts). |
| `ui.js` | Reusable components: cards, stat cards, modals, confirm dialogs, toasts, empty/error/loading states, badges, avatars. |
| `api.js` | Unified data API (`CA.demoApi`) with business rules: role checks, ownership checks, enrollment, lesson unlocking, quiz grading, XP idempotency via ledger, badges, notifications, audit log, CSV export helpers. `CA.api = CA.demoApi`. |
| `api-live.js` | Live adapter scaffold (see section 6). |

## 3. Student pages (`js/pages/`)

- `dashboard.js` — welcome hero, quick stats, continue learning, weekly activity, recent activity, upcoming tasks, daily goal.
- `courses.js` — course catalogue: search, filters (language/level/student status/sort), course cards, featured course, course details (modules, lessons, outcomes, requirements, reviews).
- `lesson.js` — lesson viewer: unified multi-platform video, reading progress bar, section anchors with active state, article content, live typed code example with copy/completion, separate notes card, course outline, completion, cleanup on route leave.
- `exams.js` — exams list, quiz player (MCQ/TF/order, timer, navigation, submit), results.
- `challenges.js` — challenge list, details, code editor, submission, public/hidden tests (hidden tests never exposed to students).
- `projects.js` — project list, workspace (files, editor, save, download), submission and review status.
- `social.js` — community: create posts, list, delete own posts (permissions enforced).
- `account.js` — profile, settings (theme, language, daily goal, notification prefs).

## 4. Teacher pages (`js/pages/teacher.js`)

- Overview (courses, students, lessons, completion, quiz averages, pending submissions).
- My courses (create/edit/archive/publish), course editor (details, modules, lessons, quizzes, questions).
- Lesson editor stores a video URL together with its type (auto/direct/YouTube/Vimeo/Dailymotion/Drive/embed) and shows a live detection hint + validation message under the field.
- Students, submissions review, reports.
- Ownership checks: a teacher can only manage courses they own; other content is rejected.

## 5. Admin pages (`js/pages/admin.js`)

- Overview/analytics, users, courses, categories (create/edit/delete with referential checks),
  content (modules/lessons), questions bank (with answer keys visible to admin only),
  challenges, rewards/XP (ledger view + manual adjustments with required reason),
  notifications, platform settings, audit log.
- CSV export for users, courses, categories, content, questions, challenges, rewards, audit.

## 6. Live mode (scaffold)

`js/core/api-live.js` defines `CA.liveApi`. When `CA.isLive()` is true, `CA.api` is replaced by
`CA.liveApi`; every async method rejects with `LIVE_MODE_NOT_IMPLEMENTED` (with the method name
in the error). Pure helpers (`levelFor`, `today`) are shared from the demo API. Live mode is
not enabled by default because `js/config.js` is empty.

## 7. Database and storage (SQL)

`supabase/database.sql` is the canonical merged schema (from `001`–`012` plus `014` and
`setup_all.sql`). `013_course_management_upgrade.sql` lives in `supabase/migrations/`.
It creates:

- Accounts & roles: `profiles`, `user_roles`, plus auth trigger to create a student profile.
- Courses: `courses`, `lessons` (including `video_url` and `video_type`), `enrollments`,
  `lesson_progress`, categories/resources where present.
- Exams: `quizzes`, `questions`, `answer_keys`, `quiz_attempts`, quiz answer columns.
- Challenges: `challenges`, `challenge_submissions`.
- Gamification: `user_xp_transactions`, `badges`, `user_badges`, and any streak tables present.
- Notifications, notes, audit_logs, settings, community posts, payments (as in the migrations).
- RLS policies on every table; `SECURITY DEFINER` helper functions with restricted search_path;
  storage bucket `avatars` with per-user folder policies.

The schema has not been executed against a real Supabase instance (no connection was allowed).

## 8. Media, motion and lesson experience

### Video

- `js/core/video.js` resolves a stored URL + type into either an HTML5 `<video>` player or an
  official iframe embed. Supported platforms: YouTube (watch, `youtu.be`, shorts, live,
  playlists), Vimeo, Dailymotion, Google Drive (`/file/d/:id/preview`), direct
  MP4/WebM/Ogg/MOV files, and explicit embed URLs.
- Auto detection converts only documented platform URLs. A plain URL is never guessed into an
  embed; the user must choose **Embed URL** explicitly. Unknown embeds are rendered with a
  sandbox that omits `allow-same-origin`, so their scripts cannot reach the app session or
  `localStorage`. Known providers keep their own origin (required for playback).
- Direct media gets custom controls: play/pause, progress bar, time, mute, volume, playback
  speed (0.5×–2×), fullscreen, keyboard shortcuts, buffering/error messages and a persisted
  volume (`ca-video-volume`). Invalid links show a clear error and a safe "open in a new tab".
- `video_type` is stored with the lesson (`auto`, `direct`, `youtube`, `vimeo`, `dailymotion`,
  `drive`, `embed`). `supabase/014_lesson_video_type.sql` adds it with a check constraint and
  column grants; the live admin adapter only writes it when the column exists, so an older
  database keeps saving the URL normally.
- The teacher lesson modal exposes the type selector and a live detection/validation hint.
- The legacy `courses.html` page loads the same player for stored lesson videos.

### Motion

- The existing `js/core/motion.js` engine was extended rather than replaced. It keeps the
  scroll progress bar, counters, tilt/glow, ripple and page-enter animation, and adds reveal
  variants (`up`, `down`, `left`, `right`, `fade`, `scale`, `blur`), automatic variant choice,
  stagger delays, a one-shot in-view card feedback class, a parallax conflict guard and a
  `--page-scroll` custom property for scroll-linked effects.
- Observers are created once and disconnected on route leave; reveal nodes have a 1.8 s safety
  timer so content can never stay hidden. `prefers-reduced-motion` disables every transform,
  filter and transition and still keeps all content visible.

### Code

- `js/core/codewrite.js` renders lesson code with a line-number gutter, file name, language
  badge and syntax highlighting. Every token is inserted with `textContent`/DOM nodes, never
  `innerHTML`, so pasted code cannot inject markup.
- Modes: character typing, line-by-line and instant. Controls: play/pause, replay, show all,
  speed (0.5×/1×/1.5×/2×), copy and an optional "Run" that opens the existing safe playground
  in a new context. Auto start runs once when the block enters the viewport and never again on
  scroll. Reduced motion and large samples (> 6000 characters) render instantly.
- `CA.util.richText` now renders Markdown fenced code blocks through `CA.code.createBlock` when
  available, so lesson content benefits automatically.

### Lesson page

`js/pages/lesson.js` combines the video, sticky reading progress, anchor chips with active
state, article content, typed code example, notes card and course outline. All timers,
observers, media listeners and typing jobs are destroyed when the route is left.

## 8. School curriculum build (2025–2026)

- Source of truth: `tools/curriculum/unit-01.js` … `unit-12.js` (12 units, 96 lessons).
- Generator: `tools/build-curriculum.js` validates every lesson (unique ids, `code.lines`
  count = code line count, quiz row format, no reserved tokens) and emits:
  - `js/data/curriculum-2025-2026.js` (client data, `window.CA_CURRICULUM`);
  - `supabase/seed_academy_2025_2026.sql` (replay-safe: select/update/insert per course
    (slug), module ((course_id, position)) and lesson ((course_id, position)); no `TRUNCATE`,
    no `ON CONFLICT` on the course slug partial unique index).
- Validated counts: 12 units, 96 lessons, 29 code lessons, 288 quiz questions (3 per lesson),
  96 activities.
- Lesson bodies are safe markdown plus `:::code` / `:::lines` / `:::output` / `:::quiz` /
  `:::activity` blocks; `lessons.code` keeps the primary code. `CA.util.richText` renders
  these blocks through `CA.code.createBlock` and `CA.learn.quiz` / `CA.learn.activity`.
  `js/pages/lesson.js` skips its separate code section when the body already contains a
  `:::code` block, so code is never duplicated.
- Demo mode: `js/core/store.js` maps the generated curriculum into the demo database
  (modules = units, lessons keep their bodies); the course is stored with
  `sequential = false` and `CA.api.lessonUnlocked` returns `true` for every lesson.
- Reset: `supabase/reset_academy_content.sql` is manual-only. It snapshots counts, verifies
  the main admin, deletes learning/content rows in FK order (children first), keeps
  `auth.users`, `profiles`, `user_roles`, `payments`, `audit_logs`, `settings`, `posts`,
  `notifications`, `notes`, `student_projects`, `user_xp_transactions`, `user_badges`,
  and prints before/after counts.
- Search icon sizing (single CSS source): all search input icons are created with
  `icon("search", 16)`. `css/style.css` sizes inline icons via `.ico svg { width: var(--ico, 18px); height: var(--ico, 18px); }`
  and gives `.ico` a medium font weight; `css/app.css` positions the icon inside
  `.search-field` with `.search-field > .ico` (absolute, vertically centered,
  `inset-inline-start: 11px`, `pointer-events: none`) and keeps the input padding so text
  is never resized. Desktop renders 16px (within the 16–18px range), mobile 16px.

## 9. Known gaps (honest)

- Live Supabase adapter: not implemented (scaffold only).
- Server-side code judge: not available; the demo sandbox (iframe/Worker) is demo-only.
- Visual responsive/RTL checks: not performed in a real browser.
- The legacy standalone pages still depend on their legacy scripts (the course page now shares
  the video player).
