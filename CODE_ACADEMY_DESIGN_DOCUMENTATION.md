# CODE ACADEMY — Design & UI Documentation (Exploratory)

> **نوع التقرير:** استكشافي/توثيقي (Read-only) — بدون أي تعديل على ملفات التطبيق.  
> **تاريخ الفحص:** 2026-12-15  
> **مسار المشروع:** `C:\Programming.vsCode\WebPages\CodeAcademy`  
> **البيئة:** Windows (المساحة المحلية). لا يوجد مستودع Git (`.git` غير موجود).

## منهجية الفحص (مهم)
- **تم فعليًا (Code-inspected):** قراءة ملفات HTML/CSS/JS الأساسية والصفحات والمكوّنات: `index.html`, `auth.html`, `home.html`, `playground.html`, `admin.html`, `assess.html`, `courses.html`, `community.html`, `more.html`, `manage.html`, `verify.html`, `certificate.html`, `visualizer.html`, `js/router.js`, `js/app.js`, `js/core/shell.js`, `js/core/ui.js`, `js/core/motion.js`, `js/core/store.js`, `js/core/session.js`, `js/core/codewrite.js`, `js/pages/*.js`, `css/style.css`, `css/app.css`, `css/motion.css`, `css/media.css`, `css/home.css`, `css/playground.css`, `css/admin.css`.
- **تم فعليًا (فحص تشغيلي محدود):** التحقق من Syntax لملفات JS تم لمسها سابقًا بواسطة Node (`node --check`) أثناء الجلسة: `js/core/motion.js`, `js/core/codewrite.js`, `js/config.js` (نجحت). محاولة تشغيل سيرفر محلي ثابت تمت لكن لم يتم التحقق البصري عبر متصفح رسومي داخل هذه البيئة.
- **لم يتم فعليًا (Visual browser QA):** لم أستطع معاينة الواجهة بصريًا داخل متصفح حقيقي/التقاط سكرين شوت أو اختبار تفاعل اللمس/الماوس حيًا على المقاسات. لذلك أوصاف “الشكل كما يراه المستخدم” أدناه مبنية على الكود/البنية الفعلية، مع تمييز واضح عندما تكون استنتاجًا بصريًا من CSS.

## ملخص تنفيذي (شكل المنصة الحالي)
Code Academy منصة تعليم برمجة عربية/إنجليزية (RTL/LTR) بطابع داكن افتراضي (Dark Green/Teal) ولمسة “تقنية/مستقبلية” ناعمة. الواجهة الأساسية هي SPA داخل `index.html` بقشرة ثابتة (Sidebar + Topbar + منطقة محتوى `#view`) وتتنقل بمسارات Hash (`#/...`) بدون إعادة تحميل. يوجد أيضًا صفحات مستقلة قديمة/مساندة (Landing/Auth/Playground/Admin legacy/Verify/Certificate/Visualizer).

الهوية البصرية تعتمد على: خلفية خضراء داكنة متدرجة (`#071c18`), أسطح شبه زجاجية/داكنة، لون أساسي أخضر نعناعي (`#06d6a0` / `#00e6a0`)، Accent سماوي (`#00e5ff`)، حواف مستديرة، ظلال ناعمة، أيقونات SVG داخلية، وخط Cairo للعربية وInter للإنجليزية وJetBrains Mono للأكواد.

الحركة (Motion) مدمجة كنظام موحد: ظهور عناصر عند التمرير (reveal/stagger)، انتقال صفحات، tilt 3D للبطاقات يتبع الماوس + glow/إضاءة حافة نيون تتبع موضع المؤشر، parallax خفيف، شريط تقدم تمرير، ripple للأزرار، عدادات متحركة، وطبقة ambient زخرفية (رموز/أوربس/شبكة) خلف المحتوى. يوجد احترام لـ `prefers-reduced-motion` في CSS/JS.

## 1) الهوية البصرية (من الكود)

### الألوان (Tokens فعلية)
**المصدر:** `css/app.css` (النظام الأساسي للـ SPA)، و`css/style.css` (قاعدة/legacy).

| Token | القيمة (Dark) | الاستخدام |
|---|---:|---|
| `--bg` | `#071c18` (app) / `#071c18` (style) | خلفية عامة |
| `--bg-deep` | `#04120f` | عمق الخلفية |
| `--surface` | `#0b2520` | بطاقات/أسطح |
| `--surface-2` | `#102f27` | أسطح ثانوية |
| `--surface-3` | `#14382e` | أسطح/حقول أعمق |
| `--surface-glass` | `rgba(11, 37, 32, .72)` | سطح زجاجي |
| `--text` | `#effaf4` | نص أساسي |
| `--muted` | `#9ab7aa` | نص ثانوي |
| `--muted-2` | `#6f8f81` | نص خافت |
| `--primary` | `#06d6a0` | اللون الأساسي (CTA/نشط) |
| `--primary-2` | `#20c997` | تدرج أساسي |
| `--primary-3` | `#0aa77d` | عمق/hover |
| `--accent` | `#00e5ff` | سماوي تقني |
| `--gold` | `#f4c15d` | إنجاز/تحذير إيجابي |
| `--red` | `#f17d7d` | خطر/خطأ |
| `--purple` | `#b89bff` | تمييز/XP |
| `--blue` | `#5ba8ff` | معلومات |
| `--border` | `rgba(164, 208, 188, .12)` | حدود ناعمة |
| `--border-strong` | `rgba(164, 208, 188, .24)` | حدود أوضح |

**Light theme (موجود في `app.css`):** `--bg:#f3faf6`, `--surface:#ffffff`, `--text:#08251d`, `--primary:#059b74`, `--accent:#0088a8` إلخ (تبديل عبر `data-theme="light"`).

### الخطوط
- العربية/الافتراضي: `Cairo` (مع Inter fallback) — `index.html` يحمل Cairo/Inter/JetBrains Mono من Google Fonts.
- الإنجليزية: `Inter` (مع Cairo fallback) — `html[dir="ltr"] body, body.lang-en`.
- الأكواد: `JetBrains Mono`, Cascadia Code, Consolas (`--font-mono`).

### المسافات/الأحجام/الشكل
- Sidebar: `--sidebar-w: 268px` (app) / `--sidebar: 264px` (style). Topbar: `--topbar-h: 70px`.
- Radius: `10px / 16px / 22px` (app)؛ `17px` (style).
- ظلال: `--shadow: 0 24px 60px rgba(0,0,0,.22)`, `--shadow-soft: 0 10px 30px rgba(0,0,0,.14)`.
- حركات: `--ca-fast 150ms`, `--ca-base 240ms`, `--ca-slow 440ms` + easing cubic-bezier.
- الخلفية: طبقات Radial gradients متعددة (depth) + fixed/local attachment (في `app.css`).

### أسلوب العناصر المشتركة
- **الأزرار:** `.btn` مستدير، تدرجات/أسطح، حالات hover/focus-visible، أحجام (`btn-sm`)، استخدام أيقونات SVG.
- **البطاقات:** أسطح داكنة بحدود شفافة، radius كبير، ظل ناعم، hover lift خفيف؛ بطاقات تفاعلية تحصل tilt/glow عبر JS.
- **الحقول:** inputs/select/textarea بخلفية surface-3 وحدود border، focus outline بلون primary.
- **الأيقونات:** SVG inline عبر `CA.icon()` (لا مكتبة أيقونات خارجية في SPA)، أحجام صغيرة متناسقة.
- **الـModals:** backdrop + modal-card + focus trap + Esc/Backdrop close.
- **Toasts:** stack ثابت، أنواع success/error/info، إغلاق تلقائي.
- **حالات UI:** skeleton/loading, empty, error states (مكوّنات في `js/core/ui.js`).

## 2) خريطة التنقل والبنية العامة

### SPA Shell (المستخدم داخل التطبيق)
**المصدر:** `js/core/shell.js`, `js/router.js`, `index.html`
- **Sidebar (يمين/يسار حسب RTL):** شعار + اسم Code Academy + سطر “Learn. Build. Master.”، زر طي، مجموعات روابط حسب الدور، بطاقة مستخدم صغيرة (زر للملف الشخصي) + زر خروج.
- **Topbar:** زر موبايل للقائمة، Breadcrumb (Workspace > الصفحة)، بحث عام (يرسل إلى `#/search?q=...`، اختصار Ctrl+K)، زر تبديل الثيم، زر اللغة (AR/EN)، جرس إشعارات بنقطة غير مقروء + dropdown، قائمة ملف شخصي.
- **Content:** `main#main > #view` (هنا تُحقن الصفحات).
- **Mobile:** sidebar drawer + backdrop، إغلاق بـ Escape.

### قوائم حسب الدور (من `NAV`)
- **طالب:** Learning (Dashboard/Courses/Exams/Challenges/Projects/Notes) + Progress (Leaderboard/Achievements/Certificates) + Community (Community + Code Lab كرابط خارجي `playground.html`) + Account.
- **مدرس:** Teaching + Explore + Account.
- **أدمن:** Admin (users/courses/categories/content/questions/challenges/rewards/notifications/settings/certificates/audit) + Tools + Account.

### مسارات SPA (Hash) الفعلية
`#/dashboard`, `#/courses`, `#/courses/:id`, `#/lessons/:id`, `#/exams`, `#/exams/:quizId/result/:attemptId`, `#/exams/:quizId`, `#/challenges`, `#/challenges/:id`, `#/projects`, `#/projects/:id`, `#/notes`, `#/leaderboard`, `#/achievements`, `#/certificates`, `#/certificates/:id`, `#/profile`, `#/notifications`, `#/settings`, `#/community`, `#/search`, `#/teacher`, `#/teacher/courses`, `#/teacher/course/:id`, `#/teacher/students`, `#/teacher/submissions`, `#/teacher/reports`, `#/admin`, `#/admin/users`, `#/admin/courses`, `#/admin/categories`, `#/admin/content`, `#/admin/questions`, `#/admin/challenges`, `#/admin/rewards`, `#/admin/notifications`, `#/admin/settings`, `#/admin/audit`, `#/admin/certificates`.

## 3) وصف الصفحات (تفصيلي)

> ملاحظة: الوصف أدناه “تفصيلي مبني على بنية الكود/القوالب الفعلية”. لم تتم معاينة بصرية حية بالمتصفح في هذه البيئة. تم تمييز الحالة.

### 3.1 الصفحة الرئيسية Landing — `home.html` (Standalone)
- **الوظيفة:** صفحة تسويق/تعريف بالمشروع + CTA للتسجيل/الدخول.
- **الخلفية/الألوان:** تستخدم `style.css + home.css`؛ خلفية داكنة مع hero 3D (`.hero-3d`) وكرة/شبكة/مكعب (`.scene/.orbit/.cube/.hero-cube`) وعناصر طافية (`.float-*`).
- **التوزيع:** Topbar بسيط (شعار/روابط/لغة/ثيم/Sign in) ثم Hero من عمودين: نص (eyebrow “Future-ready learning platform”, عنوان “Write your first line. / Build your future.”، وصف، أزرار Get started / Explore courses / Code Lab، شريط ثقة) + نافذة كود متحركة (`#typed`) مع لوحة نتائج.
- **بطاقات/أقسام:** features grid، courses section (`#courseList`), steps, CTA banner، footer.
- **أنيميشن:** reveal classes (`.reveal`), typewriter code، float cube/orbit، magnetic/hover عبر `home.js/motion.css` (حسب الكود).
- **موبايل/ديسكتوب:** hero يصبح عمود واحد على الشاشات الصغيرة (`home.css` breakpoints/stacking).
- **حالات:** CTA يوجه إلى `auth.html`؛ يعتمد على `js/home.js` لجلب/عرض كورسات.
- **حالة الفحص:** Code-inspected (لم تتم معاينة بصرية حية).

### 3.2 تسجيل الدخول/إنشاء الحساب — `auth.html` (Standalone)
- **الوظيفة:** تسجيل دخول/إنشاء حساب/استعادة كلمة مرور (Supabase Auth).
- **الخلفية:** داكنة متدرجة (tokens من `app.css/style.css`) مع brand panel بصري.
- **التوزيع:** Split layout (`.auth-shell`): panel يسار/يمين للعلامة (شعار، “Learn. Build. Master.”، نقاط ميزات، chips) + panel نموذج (`#authTitle/#authSub/#form/#msg/#submit/#switchMode/#forgot`).
- **العناصر:** أزرار لغة/ثيم، روابط رجوع للرئيسية، حقول إدخال، رسائل خطأ/نجاح.
- **التفاعل:** تبديل أوضاع auth (login/register/forgot) عبر `js/auth.js` (DOM-driven).
- **موبايل:** يتكدس عموديًا على الشاشات الصغيرة (CSS responsive).
- **حالة الفحص:** Code-inspected.

### 3.3 لوحة تحكم الطالب (Dashboard) — `#/dashboard` (`js/pages/dashboard.js`)
- **الوظيفة:** ملخص التقدم اليومي/الأسبوعي والدخول السريع للتعلم.
- **البنية المرئية:** Hero ترحيبي (`.welcome-hero`) بخلفية gradient + decor/particles (classes في markup/CSS)، eyebrow “لوحة التحكم”, عنوان تحية بالاسم + typewriter cursor، وصف تحفيزي، CTA (أكمل الدرس / استكشف الكورسات / تحدي اليوم)، meta (streak/rank/today XP)، level ring + daily goal + progress bar.
- **شبكات:** Stat grid (6 بطاقات: كورسات مسجلة، دروس مكتملة، XP، streak، تحديات، متوسط الاختبارات). Grid رئيسي: Continue list (بطاقات كورس مع cover/progress/زر متابعة)، Daily goal، Weekly activity chart (أعمدة 7 أيام)، Upcoming tasks، Recent activity، Top learners، Achievements/badges.
- **الألوان/الحواف:** بطاقات سطح داكن وحدود شفافة، أيقونات ملونة حسب النوع، accent primary/cyan/gold/purple.
- **الأنيميشن:** typewriter (يحترم reduced motion)، counters للأرقام، reveal/stagger عند الدخول، progress bars.
- **الحالات:** empty states عند عدم وجود كورسات/نشاط، loading skeleton عند التحميل.
- **موبايل:** grids تتحول لعمود/2 أعمدة حسب breakpoints.
- **حالة الفحص:** Code-inspected.

### 3.4 صفحة الكورسات — `#/courses` (`js/pages/courses.js`)
- **الوظيفة:** كتالوج تصفح/فلترة الكورسات.
- **الأعلى:** Page head (تعلم/كتالوج + العنوان Courses) + Featured course panel كبير (cover + stats + CTA متابعة/بدء/تحدي).
- **أقسام:** Category strip (chips قابلة للنقر)؛ Filter bar (بحث، تصنيف، مستوى، حالة، ترتيب، مسح)؛ Course grid من بطاقات.
- **بطاقة الكورس:** cover علوي، meta (دروس/مدة/تقييم)، عنوان/وصف مختصر، pills (مدرب/مستوى/طلاب)، شريط تقدم (إن مسجل)، footer (سعر/مجاني + زر تفاصيل/متابعة).
- **تفاعل:** hover lift/tilt/glow (عام)، load-more، empty/error states.
- **موبايل:** grid ينهار لعمود واحد.
- **حالة الفحص:** Code-inspected.

### 3.5 تفاصيل الكورس — `#/courses/:id` (`js/pages/courses.js`)
- **الوظيفة:** صفحة بيع/تفاصيل/منهج كورس.
- **Hero:** cover كبير + category/level/featured + عنوان + وصف + meta.
- **المحتوى الرئيسي:** Outcomes، Curriculum accordion (modules > lessons) مع حالات done/locked/preview/quiz-pending، مرفقات الوحدة للمنضم/المصرح، Requirements، Reviews + نموذج إضافة تقييم.
- **Sidebar:** بطاقة شراء/تسجيل (سعر/تقدم/CTA)، includes، بطاقة المدرب، كورسات أخرى للمدرب.
- **حالات:** locked lesson indicators، empty curriculum/reviews.
- **حالة الفحص:** Code-inspected.

### 3.6 صفحة الدرس — `#/lessons/:id` (`js/pages/lesson.js`)
- **الوظيفة:** مشاهدة الدرس + إكمال + اختبار مدمج + ملاحظات.
- **التخطيط:** Page head مع رجوع للكورس + toolbar (نوع الدرس/assignment/Code Lab). تخطيط عمودين: محتوى رئيسي + sidebar.
- **المحتوى:** شريط تقدم قراءة، روابط أقسام (video/content/code/attachments/quiz/notes)، مشغل فيديو (CA.video) أو حالة فارغة، محتوى rich، مثال كود (CA.code block مع copy/run/open lab)، مرفقات، قسم quiz مدمج (CA.quizPlayer)، ملاحظات مع حفظ تلقائي، صندوق إكمال/حالة الاختبار، تنقل درس سابق/التالي.
- **Sidebar:** تقدم الكورس + outline وحدات/دروس مع حالة active/done/locked/quiz-pending.
- **حالات خاصة:** صفحة “درس مغلق” (LESSON_LOCKED) برسالة وCTA للدرس المتاح.
- **حالة الفحص:** Code-inspected.

### 3.7 السجل الأكاديمي/الاختبارات — `#/exams` + `#/exams/:quizId` + `#/exams/:quizId/result/:attemptId` (`js/pages/exams.js`)
- **الوظيفة:** عرض سجل الاختبارات/الواجبات والنتائج (يركز على المحاولات/المسار التعليمي وليس قائمة إطلاق عامة).
- **Exams list:** Page head + روابط achievements/courses، summary cards (متوسط/ناجح/يحتاج إعادة/قيد التقدم)، tabs/filt ers، بطاقات سجلات مع badges حالة وأزرار فتح/مراجعة/استئناف.
- **Exam player:** صفحة Quiz كاملة داخل card عبر `CA.quizPlayer`.
- **Result:** Hero نتيجة (score ring، pass/fail، stats) + مراجعة إجابات (المعطاة/الصحيحة/شرح) أو حالة “المراجعة غير متاحة”.
- **حالة الفحص:** Code-inspected.

### 3.8 التحديات — `#/challenges` + `#/challenges/:id` (`js/pages/challenges.js`)
- **Catalog:** stats cards، فلاتر (بحث/صعوبة/لغة/حالة)، قوائم مجمعة حسب الصعوبة، صفوف تحدي مع حالة/XP/محاولات.
- **Detail:** وصف/قيود/أمثلة + محرر textarea + تشغيل أمثلة/إرسال (Ctrl+Enter) + قائمة نتائج tests/runtime؛ جانب المحاولات والاختبارات العامة. ملاحظة judge معزول.
- **حالة الفحص:** Code-inspected.

### 3.9 المشاريع — `#/projects` + `#/projects/:id` (`js/pages/projects.js`)
- **List:** تبويب My projects / For review (للستاف)، بطاقات مشروع مع حالة/ملفات/تحديث/تقييم.
- **Detail:** محرر ملفات + tabs + preview iframe sandboxed، إعدادات مشروع (اسم/وصف/ظهور/حفظ/إرسال/حذف حسب الصلاحية)، مراجعة للستاف (قرار/درجة/تعليق).
- **حالات:** unsaved warning، submitted/reviewed states.
- **حالة الفحص:** Code-inspected.

### 3.10 Code Lab / Playground — `playground.html` (Standalone) + رابط من SPA
- **الوظيفة:** تشغيل وتجربة كود (JS/HTML/CSS/Python/C++ حسب الواجهة/الإعداد).
- **التخطيط:** Top bar (Dashboard/Visualizer/عنوان) + شريط أدوات (لغة/تشغيل/إعادة تعيين/تنظيف/تكبير/حفظ عند توفر مشاريع) + project bar + workspace editor/output.
- **المحرر:** Monaco عند توفره + fallback؛ خرج/console/preview حسب اللغة.
- **التصميم:** داكن تقني، حدود خضراء خفيفة، خطوط monospace.
- **ملاحظة تنفيذية:** تشغيل Python/C++ يعتمد على `codeRunnerUrl` في `js/config.js` (حاليًا placeholder) وEdge Function منشورة؛ بدونها لن يكون التنفيذ الحقيقي متاحًا.
- **حالة الفحص:** Code-inspected.

### 3.11 المجتمع — `#/community` (`js/pages/social.js`)
- **الوظيفة:** منشورات/ردود بسيطة.
- **التخطيط:** composer أعلى + feed منشورات + جانب قواعد/نصائح.
- **تفاعل:** نشر، رد، حذف (مالك/أدمن)، حالات فارغة.
- **حالة الفحص:** Code-inspected.

### 3.12 البحث/Leaderboard/Achievements — `#/search`, `#/leaderboard`, `#/achievements` (`js/pages/social.js`)
- **Search:** hero + input + نتائج مجمعة (courses/lessons/challenges/projects).
- **Leaderboard:** tabs فترة (all/month/week) + podium + قائمة مراتب + ترتيب المستخدم.
- **Achievements:** hero مستوى + بطاقات إحصاء + شبكة badges مكتسبة/مقفلة مع progress.
- **حالة الفحص:** Code-inspected.

### 3.13 الملف الشخصي/الإشعارات/الإعدادات — `#/profile`, `#/notifications`, `#/settings` (`js/pages/account.js`)
- **Profile:** hero بملف المستخدم + avatar + bio/skills/interests + stats + level progress + badges.
- **Notifications:** tabs all/unread + قائمة + mark all read/delete/open.
- **Settings:** أقسام Appearance/Language، Learning goal/export، Notification prefs toggles، Account details + danger zone (reset demo local / sign out).
- **حالة الفحص:** Code-inspected.

### 3.14 صفحات المعلم — `#/teacher*` (`js/pages/teacher.js`)
- **Overview:** إحصاءات + كورسات نشطة + مهام سريعة + نشاط حديث/إشعارات.
- **Courses/Challenges management:** جداول/قوائم + modals إنشاء/تعديل.
- **Course editor:** builder للموديولات/الدروس + تبويب Details + تبويب Quizzes (CRUD للأسئلة/الاختبارات) + attachments hooks.
- **Students/Submissions/Reports:** جداول متابعة، مراجعة تسليمات، تقارير وتصدير CSV.
- **حالة الفحص:** Code-inspected.

### 3.15 لوحة الأدمن — `#/admin*` (`js/pages/admin.js`, `js/pages/admin-certificates.js`)
- **Overview:** KPIs/صحة المنصة/نمو/أفضل كورسات/نشاط حديث + CSV.
- **Users:** جدول مستخدمين + بحث/فلترة + تعديل دور/حالة (حماية self/last-admin).
- **Courses/Categories/Content/Questions/Challenges/Rewards/Notifications/Settings/Audit/Certificates:** شاشات إدارة CRUD/جداول/فلاتر/تصدير/نماذج حسب النوع.
- **Certificates admin:** جدول تحقق/بحث (قراءة فقط للإصدار من المتصفح حسب النسخة).
- **حالة الفحص:** Code-inspected.

### 3.16 صفحات مستقلة مساندة
- **`admin.html`**: واجهة legacy admin قديمة (aside menu + #view) بستايل `admin.css` ومخطط مختلف عن SPA.
- **`assess.html`, `courses.html`, `community.html`, `more.html`, `manage.html`**: قشور legacy بسيطة (top tools + #view) تستخدم سكربتات قديمة.
- **`verify.html`**: صفحة تحقق شهادة (حقول حالة/هوية شهادة/طالب/كورس/مدرب/تواريخ).
- **`certificate.html`**: شهادة قابلة للطباعة (sheet + QR/verify link + print).
- **`visualizer.html`**: مصور تنفيذ خطوة بخطوة (code/lines/stack/controls).
- **حالة الفحص:** Code-inspected.

## 4) الأنيميشن والتفاعلات (كيف تعمل)

**المصدر:** `js/core/motion.js`, `css/motion.css`, `css/app.css`

- **3D Card Tilt (الأهم):** على desktop/fine pointer فقط. عند تحريك الماوس داخل البطاقة (`.course-card,.stat,.badge-card,.featured,.continue-card,.post,.mini-leader`) يحسب JS موقع المؤشر (`--mx/--my`) وميل (`--rx/--ry`) ويضيف `.is-tilting`; عند الخروج `.is-resetting` ثم يعود للوضع الطبيعي. الموبايل: tilt لمس خفيف مرتبط بالسحب (مع عدم تعطيل التمرير العمودي).
- **Neon Edge Glow:** إطار متوهج يتبع المؤشر (`::before` masked border glow) + box-shadow خارجي/داخلي؛ الشدة تتغير حسب قرب المؤشر من الحافة/الزاوية (`--edge-glow`).
- **Scroll Reveal/Stagger:** IntersectionObserver يضيف ظهور تدريجي للعناصر (`[data-reveal]` / مجموعات محددة) مع تأخير متدرج.
- **Counters:** أرقام الإحصاءات تعدّ تدريجيًا عند الظهور.
- **Scroll progress:** شريط علوي ثابت بنسبة التمرير.
- **Parallax:** عناصر زخرفية/hero تتحرك ببطء حسب scroll.
- **Ambient 3D world:** طبقة خلفية ثابتة `pointer-events:none` تحتوي orbs/rings/tokens/particles/grid بحركة CSS بطيئة.
- **Hero spotlight:** توهج يتبع الماوس في hero (CSS vars).
- **Page transitions:** دخول الصفحة `.route-enter` (fade/translate بسيط).
- **Ripple/press:** تأثير نبضة خفيف عند ضغط الأزرار.
- **Reduced motion:** إيقاف/تقليل الأنيميشن عند `prefers-reduced-motion: reduce` (CSS + JS).

## 5) مقارنة الكمبيوتر والموبايل (من CSS/الكود)
- **Desktop (>=901px):** Sidebar ثابتة، topbar كامل، grids متعددة الأعمدة، tilt/glow بالماوس، parallax/spotlight أنشط.
- **Tablet/Mobile (<=900/820/700/640):** Sidebar تتحول drawer مع backdrop وزر menu؛ عناصر topbar تتكدس/تُبسط؛ grids تتحول 1-2 عمود؛ جداول قد تحتاج تمرير/stack؛ hover المعتمد على المؤشر يُلغى؛ اللمس يحصل على tap feedback وtilt لمس محدود.
- **Breakpoints ملاحَظة:** app.css (1180/1024/900/820/700/640/520/390)، style.css (1150/900/620)، motion.css (820 + pointer/hover media)، media/playground/home/admin لها breakpoints خاصة.

## 6) حالات التحميل/الفراغ/الأخطاء (مرصودة في الكود)
- **Loading:** `pageSkeleton`, `inlineLoading`, skeleton cards/lists.
- **Empty:** `CA.ui.empty(...)` برسائل وأزرار CTA.
- **Errors:** `errorState/errorText` مع retry/reload، رسائل خاصة (auth/permission/network/locked lesson/quiz issues).
- **Route states:** 403 forbidden, 404 not found, route timeout/error fallback.
- **Toasts:** نجاح/خطأ/معلومات.

## 7) مشاكل/اختلافات بصرية أو تنفيذية ملحوظة (من الفحص)
1. **ازدواجية معممارية:** وجود SPA حديثة + صفحات legacy standalone قديمة بنفس النطاق الوظيفي (admin/courses/community/assess/more/manage/home/app.js القديم) قد يسبب اختلاف شكل/سلوك بين المسارات.
2. **عدم اتساق مرجعي:** `js/config.js` ما زال يذكر `login.html` ضمن pageMap بينما الملف الفعلي هو `auth.html`.
3. **تشغيل Code Lab للغات Python/C++:** الواجهة تدعمها، لكن التنفيذ الحقيقي يعتمد على `codeRunnerUrl` (حاليًا placeholder) ونشر Edge Function.
4. **خطر تراكب بصري محتمل:** ambient layer وglow/tilt إضافات فوق النظام القديم؛ تم تقليل المخاطر (pointer-events none, z-index)، لكن يلزم QA بصري حي للتأكد على كل الصفحات.
5. **لم يتم QA بصري حي:** لا يمكن الجزم 100% بالتطابق البصري النهائي على المتصفح من دون معاينة حية.

## 8) ما الذي تم فحصه فعليًا vs ما الذي فُحص كوده فقط

### صفحات/واجهات تم فحصها فعليًا (تشغيلي/مصدر مباشر)
- **فحص مصدر/تشغيلي مباشر:** كل ملفات HTML/CSS/JS المذكورة أعلاه تمت قراءتها فعليًا. تم أيضًا التحقق من syntax لثلاثة ملفات JS عبر Node.
- **معاينة بصرية حية بالمتصفح:** **0 صفحة** (غير متاحة بيئة متصفح رسومي/تشغيل بصري تفاعلي مؤكد هنا).

### صفحات/شاشات تم فحص كودها فقط (بدون معاينة بصرية حية)
**SPA routes (23 مسار/شاشة منطقية):** dashboard, courses, course detail, lesson, exams record, exam player, exam result, challenges, challenge detail, projects list, project detail, notes, leaderboard, achievements, certificates, certificate view, profile, notifications, settings, community, search, teacher overview, teacher courses, teacher course editor, teacher students, teacher submissions, teacher reports, admin overview, admin users, admin courses, admin categories, admin content, admin questions, admin challenges, admin rewards, admin notifications, admin settings, admin audit, admin certificates. (بعضها مسارات متعددة ضمن نفس العائلة الوظيفية.)
**Standalone pages (13 ملف):** home.html, auth.html, playground.html, admin.html, assess.html, courses.html, community.html, more.html, manage.html, verify.html, certificate.html, visualizer.html, index.html shell.

> تفسير العدد: **0** معاينة بصرية حية مؤكدة؛ **36+ شاشة/صفحة/مسار** تم فحص كودها/بنيتها فعليًا (يشمل مسارات SPA والصفحات المستقلة).

## 9) عناصر مشتركة بين الصفحات
- Shell: Sidebar + Topbar + Breadcrumb + Search + Theme/Language toggles + Notifications/Profile menus.
- UI primitives: buttons, pills/badges, cards, modals, toasts, tabs, forms, tables/lists, skeleton/empty/error states.
- Motion primitives: reveal, tilt/glow, progress bar, ripple, counters, ambient background.
- Data/auth context: `CA.store` (demo/local) + `CA.session` + Supabase client/config.

## 10) خريطة تنقل مختصرة (نصية)
- `auth.html` -> (بعد تسجيل الدخول) -> `index.html#/dashboard` (أو route حسب الدور)
- Dashboard -> Courses -> Course detail -> Lesson -> (Quiz/Result/Notes) / Certificate
- Sidebar -> Challenges/Projects/Community/Search/Profile/Settings/Notifications
- Teacher role -> Teacher dashboard/courses/editor/students/submissions/reports
- Admin role -> Admin sections (+ certificates/audit/settings)
- SPA Code Lab link -> `playground.html` (standalone) -> Visualizer/return

## 11) الملفات المرجعية الأساسية للفحص
- Shell/Router: `index.html`, `js/router.js`, `js/core/shell.js`, `js/app.js`
- Core UI: `js/core/ui.js`, `js/core/icons.js`, `js/core/motion.js`, `js/core/video.js`, `js/core/codewrite.js`
- Pages: `js/pages/dashboard.js`, `courses.js`, `lesson.js`, `exams.js`, `challenges.js`, `projects.js`, `social.js`, `account.js`, `teacher.js`, `admin.js`, `certificates.js`, `admin-certificates.js`
- Styles: `css/style.css`, `css/app.css`, `css/motion.css`, `css/media.css`, `css/home.css`, `css/playground.css`, `css/admin.css`
- Standalone: `auth.html`, `home.html`, `playground.html`, `admin.html`, `verify.html`, `certificate.html`, `visualizer.html`, legacy shells.

---
*نهاية التقرير الاستكشافي.*