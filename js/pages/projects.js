/* Projects: student workspace and staff review queue. */
CA.pages = CA.pages || {};

CA.pages.projects = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  const statusLabel = (status) => ({
    draft: t("مسودة", "Draft"), submitted: t("مُسلَّم", "Submitted"), under_review: t("قيد المراجعة", "Under review"),
    accepted: t("مقبول", "Accepted"), needs_changes: t("يحتاج تعديلات", "Needs changes")
  }[status] || status);

  function projectCard(project, staff) {
    return el("article", { class: "project-card" },
      el("div", { class: "project-card-head" },
        el("div", null, el("span", { class: "kicker", text: project.language || "HTML/CSS" }), el("h3", null, el("a", { href: `#/projects/${project.id}` }, CA.pick(project.name)))),
        el("span", { class: `status-pill status-${project.status}`, text: statusLabel(project.status) })),
      el("p", { class: "muted small clamp-2", text: CA.pick(project.description) }),
      staff && project.owner ? el("div", { class: "row gap-sm" }, CA.ui.avatar(project.owner, 24), el("span", { class: "muted tiny", text: project.owner.name })) : null,
      el("div", { class: "project-files" }, (project.files || []).slice(0, 4).map((f) => el("span", { class: "file-chip", text: f.name }))),
      el("div", { class: "row between", style: { marginBlockStart: "auto", paddingBlockStart: "8px", borderBlockStart: "1px solid var(--border)" } },
        el("span", { class: "muted tiny", text: CA.util.relTime(project.updatedAt, CA.i18n.get()) }),
        project.grade !== null && project.grade !== undefined ? el("span", { class: "badge badge-gold", text: `${project.grade}/100` }) : el("a", { class: "text-link", href: `#/projects/${project.id}` }, t("فتح", "Open"), icon(CA.i18n.isAr() ? "arrowLeft" : "arrowRight", 13))));
  }

  async function createFlow(rerender) {
    const name = el("input", { class: "input", maxlength: "80", placeholder: t("اسم المشروع", "Project name") });
    const description = el("textarea", { class: "input", rows: "3", maxlength: "500", placeholder: t("ماذا يقدم مشروعك؟", "What does your project do?") });
    const language = el("select", { class: "input" },
      ["HTML/CSS", "JavaScript", "Python", "C++", "SQL"].map((x) => new Option(x, x)));
    const value = await CA.ui.modal({
      title: t("مشروع جديد", "New project"),
      size: "lg",
      body: el("div", { class: "stack" },
        el("p", { class: "muted", text: t("يبدأ مشروعك بملف HTML جاهز. يمكنك إضافة ملفات CSS وJavaScript من داخل مساحة العمل.", "Your project starts with a ready HTML file. Add CSS and JavaScript files inside the workspace.") }),
        el("label", { class: "field" }, el("span", { text: t("اسم المشروع", "Project name") }), name),
        el("label", { class: "field" }, el("span", { text: t("الوصف", "Description") }), description),
        el("label", { class: "field" }, el("span", { text: t("التقنية", "Technology") }), language)),
      actions: [
        { label: t("إلغاء", "Cancel"), value: null },
        { label: t("إنشاء المشروع", "Create project"), value: "create", primary: true, onClick: () => {
          if (!name.value.trim()) { name.focus(); CA.ui.toast(t("اكتب اسم المشروع", "Enter a project name"), "error"); return false; }
          return true;
        } }
      ]
    });
    if (value !== "create") return;
    try {
      const project = await CA.api.createProject({ name: name.value.trim(), description: description.value.trim(), language: language.value });
      CA.ui.toast(t("تم إنشاء المشروع", "Project created"));
      location.hash = `#/projects/${project.id}`;
    } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
  }

  async function render(view, { user }) {
    const isStaff = ["teacher", "admin"].includes(user.role);
    let scope = "mine";
    const list = el("div", { class: "project-list" });
    const tabNode = el("div");
    const count = el("span", { class: "filter-count" });

    async function load() {
      list.replaceChildren(CA.ui.skeleton(4), CA.ui.skeleton(4));
      try {
        const rows = await CA.api.listProjects(scope);
        count.textContent = t(`${rows.length} مشروع`, `${rows.length} projects`);
        list.replaceChildren();
        if (!rows.length) {
          list.append(CA.ui.empty({ iconName: "folder", title: scope === "review" ? t("لا مشاريع بانتظار المراجعة", "No projects awaiting review") : t("لا مشاريع بعد", "No projects yet"), text: scope === "review" ? t("كل التسليمات تمت مراجعتها.", "All submissions have been reviewed.") : t("ابدأ مشروعك الأول وضع فيه ما تعلمته.", "Start your first project and apply what you learned."), action: scope === "mine" ? { label: t("مشروع جديد", "New project"), icon: "plus", onClick: () => createFlow(load) } : null }));
          return;
        }
        list.append(...rows.map((project) => projectCard(project, scope === "review")));
      } catch (error) { list.replaceChildren(CA.ui.errorState(error, load)); }
    }

    function drawTabs() {
      const tabs = isStaff ? [{ key: "mine", label: t("مشاريعي", "My projects") }, { key: "review", label: t("للمراجعة", "For review") }] : [{ key: "mine", label: t("مشاريعي", "My projects") }];
      tabNode.replaceChildren(CA.ui.tabs(tabs, scope, (key) => { scope = key; drawTabs(); load(); }));
    }

    drawTabs();
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        kicker: t("تعلّم بالبناء", "Learn by building"),
        title: t("المشاريع", "Projects"),
        subtitle: t("مساحة عمل كاملة بملفات متعددة ومعاينة مباشرة وتسليم للمراجعة.", "A full workspace with multiple files, live preview and review submission."),
        actions: el("div", { class: "row gap-sm" }, count, el("button", { class: "btn btn-primary", type: "button", onclick: () => createFlow(load) }, icon("plus", 16), t("مشروع جديد", "New project")))
      }),
      tabNode,
      el("div", { style: { marginBlockStart: "14px" } }, list)));
    await load();
  }

  return { render };
})();

CA.pages.project = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;

  const statusLabel = (status) => ({
    draft: t("مسودة", "Draft"), submitted: t("مُسلَّم", "Submitted"), under_review: t("قيد المراجعة", "Under review"),
    accepted: t("مقبول", "Accepted"), needs_changes: t("يحتاج تعديلات", "Needs changes")
  }[status] || status);

  function buildPreview(project) {
    const files = project.files || [];
    let html = files.find((f) => f.name === "index.html")?.content || "<!doctype html><html><body><p>No index.html</p></body></html>";
    const css = files.filter((f) => f.name.endsWith(".css"));
    const js = files.filter((f) => f.name.endsWith(".js"));
    css.forEach((file) => {
      const linkRe = new RegExp(`<link[^>]+href=["']${file.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*>`, "i");
      const style = `<style>\n${file.content}\n</style>`;
      html = linkRe.test(html) ? html.replace(linkRe, style) : html.replace("</head>", `${style}\n</head>`);
    });
    js.forEach((file) => {
      const scriptRe = new RegExp(`<script[^>]+src=["']${file.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*>\\s*</script>`, "i");
      const tag = `<script>\n${file.content}\n</script>`;
      html = scriptRe.test(html) ? html.replace(scriptRe, tag) : html.replace("</body>", `${tag}\n</body>`);
    });
    return html;
  }

  function safePreview(project) {
    const frame = el("iframe", { sandbox: "allow-scripts", title: t("معاينة المشروع", "Project preview") });
    frame.srcdoc = buildPreview(project);
    return frame;
  }

  async function render(view, { params, user }) {
    const project = await CA.api.getProject(params[0]);
    const owner = project.isOwner;
    const locked = !owner || project.status === "accepted" || project.status === "under_review";
    let dirty = false;
    let current = Math.max(0, project.files.findIndex((f) => f.name === "index.html"));
    const files = project.files.map((f) => ({ ...f }));
    let meta = { name: CA.pick(project.name), description: CA.pick(project.description), visibility: project.visibility };

    const tabsBar = el("div", { class: "workspace-tabs" });
    const textarea = el("textarea", { spellcheck: "false", "aria-label": t("محرر الملف", "File editor") });
    const preview = safePreview({ ...project, files });
    const saveBtn = el("button", { class: "btn btn-primary btn-sm", type: "button", disabled: locked }, icon("save", 14), t("حفظ", "Save"));

    function drawTabs() {
      tabsBar.replaceChildren(...files.map((file, index) => el("button", { class: `file-tab ${index === current ? "active" : ""}`, type: "button", onclick: () => { current = index; drawTabs(); drawEditor(); } },
        icon("file", 11), el("span", { text: file.name }),
        files.length > 1 && !locked ? el("span", { class: "file-x", role: "button", "aria-label": t("حذف الملف", "Delete file"), onclick: (event) => { event.stopPropagation(); removeFile(index); } }, "×") : null)));
      if (!locked) tabsBar.append(el("button", { class: "file-tab", type: "button", onclick: addFile }, icon("plus", 11), t("ملف", "File")));
    }

    function drawEditor() {
      const file = files[current];
      textarea.value = file ? file.content : "";
      textarea.disabled = locked;
    }

    textarea.addEventListener("input", () => {
      if (!files[current]) return;
      files[current].content = textarea.value;
      dirty = true;
      saveBtn.disabled = locked;
    });

    saveBtn.addEventListener("click", async () => {
      if (locked) return;
      saveBtn.disabled = true;
      try {
        await CA.api.saveProject(project.id, { name: meta.name, description: meta.description, visibility: meta.visibility, files });
        dirty = false;
        project.files = files;
        project.status = "draft";
        preview.srcdoc = buildPreview({ ...project, files });
        CA.ui.toast(t("تم حفظ المشروع", "Project saved"));
        CA.router.renderCurrent(true);
      } catch (error) { saveBtn.disabled = false; CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    });

    async function addFile() {
      const name = el("input", { class: "input", placeholder: "styles.css", dir: "ltr" });
      const value = await CA.ui.modal({
        title: t("إضافة ملف", "Add file"),
        body: el("label", { class: "field" }, el("span", { text: t("اسم الملف مع الامتداد", "File name with extension") }), name),
        actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("إضافة", "Add"), value: "add", primary: true }]
      });
      if (value !== "add") return;
      const clean = name.value.trim().replace(/[^\w.-]/g, "");
      if (!clean) { CA.ui.toast(t("اسم غير صالح", "Invalid name"), "error"); return; }
      if (files.some((f) => f.name === clean)) { CA.ui.toast(t("الملف موجود بالفعل", "File already exists"), "error"); return; }
      files.push({ name: clean, content: "" });
      current = files.length - 1;
      dirty = true;
      drawTabs(); drawEditor();
      preview.srcdoc = buildPreview({ ...project, files });
    }

    async function removeFile(index) {
      if (files.length <= 1) { CA.ui.toast(t("يجب أن يبقى ملف واحد على الأقل", "At least one file must remain"), "error"); return; }
      if (!await CA.ui.confirm({ title: t("حذف الملف", "Delete file"), message: t(`حذف ${files[index].name}؟`, `Delete ${files[index].name}?`), confirmText: t("حذف", "Delete"), danger: true })) return;
      files.splice(index, 1);
      current = Math.min(current, files.length - 1);
      dirty = true;
      drawTabs(); drawEditor();
      preview.srcdoc = buildPreview({ ...project, files });
    }

    async function submitProject() {
      if (!owner) return;
      const ok = await CA.ui.confirm({ title: t("تسليم المشروع", "Submit project"), message: t("سيُرسل المشروع للمراجعة ولن تتمكن من تعديله حتى ينتهي المدرّب.", "The project goes to review and you cannot edit it until the instructor finishes."), confirmText: t("تسليم", "Submit") });
      if (!ok) return;
      try {
        await CA.api.saveProject(project.id, { name: meta.name, description: meta.description, visibility: meta.visibility, files });
        await CA.api.submitProject(project.id, meta.description);
        CA.ui.toast(t("تم تسليم المشروع للمراجعة", "Submitted for review"));
        CA.router.renderCurrent(true);
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    }

    async function reviewProject() {
      const status = el("select", { class: "input" }, new Option(t("قبول", "Accept"), "accepted", true), new Option(t("يحتاج تعديلات", "Needs changes"), "needs_changes"), new Option(t("قيد المراجعة", "Keep under review"), "under_review"));
      const grade = el("input", { class: "input", type: "number", min: "0", max: "100", placeholder: "0 - 100", value: project.grade ?? "" });
      const feedback = el("textarea", { class: "input", rows: "4", placeholder: t("ملاحظات للطالب…", "Feedback for the student…") });
      feedback.value = CA.pick(project.feedback || "");
      const value = await CA.ui.modal({
        title: t("مراجعة المشروع", "Review project"),
        size: "lg",
        body: el("div", { class: "stack" },
          el("div", { class: "row gap-sm" }, CA.ui.avatar(project.owner, 34), el("div", null, el("strong", { text: project.owner?.name || "" }), el("p", { class: "muted tiny", text: CA.pick(project.name) }))),
          el("div", { class: "form-row" },
            el("label", { class: "field" }, el("span", { text: t("القرار", "Decision") }), status),
            el("label", { class: "field" }, el("span", { text: t("الدرجة", "Grade") }), grade)),
          el("label", { class: "field" }, el("span", { text: t("ملاحظات", "Feedback") }), feedback)),
        actions: [{ label: t("إلغاء", "Cancel"), value: null }, { label: t("حفظ المراجعة", "Save review"), value: "save", primary: true }]
      });
      if (value !== "save") return;
      try {
        await CA.api.reviewProject(project.id, { status: status.value, grade: grade.value, feedback: feedback.value.trim() });
        CA.ui.toast(t("تم حفظ المراجعة", "Review saved"));
        CA.router.renderCurrent(true);
      } catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
    }

    const metaCard = el("section", { class: "card" },
      el("div", { class: "card-head" }, el("div", null, el("span", { class: "kicker", text: t("بيانات المشروع", "Project details") }), el("h2", { text: t("الإعدادات", "Settings") })),
        el("span", { class: `status-pill status-${project.status}`, text: statusLabel(project.status) })),
      owner && !locked ? el("div", { class: "stack" },
        el("label", { class: "field" }, el("span", { text: t("الاسم", "Name") }), el("input", { class: "input", value: meta.name, oninput: (e) => { meta.name = e.target.value; dirty = true; } })),
        el("label", { class: "field" }, el("span", { text: t("الوصف", "Description") }), el("textarea", { class: "input", rows: "3", oninput: (e) => { meta.description = e.target.value; dirty = true; }, text: meta.description })),
        el("label", { class: "field" }, el("span", { text: t("الخصوصية", "Visibility") }), el("select", { class: "input", onchange: (e) => { meta.visibility = e.target.value; dirty = true; } },
          new Option(t("خاص", "Private"), "private", false, meta.visibility === "private"),
          new Option(t("عام", "Public"), "public", false, meta.visibility === "public"))))
        : el("div", { class: "stack" },
          el("div", null, el("strong", { class: "small", text: meta.name }), el("p", { class: "muted small", text: meta.description })),
          project.feedback ? el("div", { class: "callout" }, el("strong", { text: t("ملاحظات المدرّب: ", "Instructor feedback: ") }), CA.pick(project.feedback)) : null,
          project.grade !== null ? el("div", { class: "badge badge-gold", text: `${t("الدرجة", "Grade")}: ${project.grade}/100` }) : null),
      owner ? el("div", { class: "stack", style: { marginBlockStart: "10px" } },
        dirty ? el("p", { class: "warn-note" }, icon("alert", 14), t("لديك تغييرات غير محفوظة", "You have unsaved changes")) : null,
        el("div", { class: "row gap-sm" },
          saveBtn,
          !locked ? el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: submitProject }, icon("send", 14), t("تسليم للمراجعة", "Submit for review")) : null)) : null,
      project.canReview ? el("button", { class: "btn btn-primary full-width", type: "button", style: { marginBlockStart: "10px" }, onclick: reviewProject }, icon("checkCircle", 15), t("مراجعة المشروع", "Review project")) : null,
      owner && project.status !== "accepted" ? el("button", { class: "btn btn-danger full-width", type: "button", style: { marginBlockStart: "8px" }, onclick: async () => {
        if (!await CA.ui.confirm({ title: t("حذف المشروع", "Delete project"), message: t("سيتم حذف المشروع نهائيًا.", "The project will be permanently deleted."), confirmText: t("حذف", "Delete"), danger: true })) return;
        try { await CA.api.deleteProject(project.id); CA.ui.toast(t("تم حذف المشروع", "Project deleted")); location.hash = "#/projects"; }
        catch (error) { CA.ui.toast(CA.ui.errorText(error.message), "error"); }
      } }, icon("trash", 14), t("حذف المشروع", "Delete project")) : null);

    drawTabs();
    drawEditor();
    view.replaceChildren(el("div", null,
      CA.ui.pageHead({
        back: { href: "#/projects", label: t("المشاريع", "Projects") },
        kicker: owner ? t("مساحة عملك", "Your workspace") : `${t("مراجعة مشروع", "Reviewing")} · ${project.owner?.name || ""}`,
        title: CA.pick(project.name),
        subtitle: `${owner ? t("أنت المالك", "You own this project") : t("أنت تراجع هذا المشروع", "You are reviewing this project")} · ${files.length} ${t("ملفات", "files")}`,
        actions: el("div", { class: "row gap-sm" },
          el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => { preview.srcdoc = buildPreview({ ...project, files }); CA.ui.toast(t("تم تحديث المعاينة", "Preview refreshed"), "info"); } }, icon("refresh", 14), t("تحديث المعاينة", "Refresh preview")),
          el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => {
            const file = files[current];
            if (file) { CA.util.download(file.name, file.content); CA.ui.toast(t("تم تنزيل الملف", "File downloaded")); }
          } }, icon("download", 14), t("تنزيل الملف", "Download file")))
      }),
      el("div", { class: "project-layout" },
        el("div", { class: "workspace" },
          tabsBar,
          el("div", { class: "workspace-body" },
            el("div", { class: "workspace-code" }, textarea),
            el("div", { class: "preview-pane" },
              el("div", { class: "preview-bar" }, icon("globe", 12), el("span", { text: "preview · sandboxed" })),
              preview))),
        el("aside", { class: "side-sticky" }, metaCard,
          el("section", { class: "card" },
            el("strong", { class: "small", text: t("حالة التسليم", "Submission status") }),
            el("p", { class: "muted tiny", style: { marginBlock: "5px 0" }, text: project.status === "draft" ? t("لم يُسلّم بعد.", "Not submitted yet.") : t(`آخر تحديث ${CA.util.relTime(project.updatedAt, CA.i18n.get())}`, `Last update ${CA.util.relTime(project.updatedAt, CA.i18n.get())}`) }),
            el("div", { class: "hairline" }),
            el("div", { class: "row between small" }, el("span", { class: "muted", text: t("الرؤية", "Visibility") }), el("strong", { text: project.visibility === "public" ? t("عام", "Public") : t("خاص", "Private") })),
            el("div", { class: "row between small", style: { marginBlockStart: "6px" } }, el("span", { class: "muted", text: t("اللغة", "Language") }), el("strong", { text: project.language })))))));
  }

  return { render };
})();
