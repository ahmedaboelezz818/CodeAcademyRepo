/* Module & lesson attachments: validation, local blob store and shared UI.
   Shared by the demo API (js/core/api.js) and every student/teacher/admin page.
   Files themselves are never stored in localStorage — only metadata lives there;
   the binary blob is kept in IndexedDB (with an in-memory fallback when
   IndexedDB is unavailable, e.g. private mode or a test DOM). */
window.CA = window.CA || {};

/* ------------------------------------------------------------------ file store */
CA.fileStore = (() => {
  const DB_NAME = "ca-attachments";
  const DB_VERSION = 1;
  const STORE = "files";
  const memory = new Map();
  let dbPromise = null;

  function hasIDB() {
    try {
      return typeof indexedDB !== "undefined" && indexedDB && typeof indexedDB.open === "function";
    } catch {
      return false;
    }
  }

  function openDB() {
    if (!hasIDB()) return Promise.resolve(null);
    if (!dbPromise) {
      dbPromise = new Promise((resolve) => {
        let settled = false;
        const done = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        try {
          const request = indexedDB.open(DB_NAME, DB_VERSION);
          request.onupgradeneeded = () => {
            try {
              const db = request.result;
              if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
            } catch { /* ignore */ }
          };
          request.onsuccess = () => done(request.result);
          request.onerror = () => done(null);
          request.onblocked = () => done(null);
        } catch {
          done(null);
        }
        setTimeout(() => done(null), 1500);
      });
    }
    return dbPromise;
  }

  function tx(db, mode, fn) {
    return new Promise((resolve, reject) => {
      let request;
      try {
        const transaction = db.transaction(STORE, mode);
        const store = transaction.objectStore(STORE);
        request = fn(store);
        transaction.oncomplete = () => resolve(request ? request.result : undefined);
        transaction.onerror = () => reject(transaction.error || new Error("IDB_ERROR"));
        transaction.onabort = () => reject(transaction.error || new Error("IDB_ABORTED"));
      } catch (error) {
        reject(error);
      }
    });
  }

  async function put(path, blob) {
    if (!path) throw new Error("INVALID_PATH");
    const db = await openDB();
    if (db) {
      try {
        await tx(db, "readwrite", (store) => store.put(blob, path));
        memory.delete(path);
        return true;
      } catch { /* fall back to memory */ }
    }
    memory.set(path, blob);
    return true;
  }

  async function get(path) {
    if (!path) return null;
    const db = await openDB();
    if (db) {
      try {
        const result = await tx(db, "readonly", (store) => store.get(path));
        if (result !== undefined) return result;
      } catch { /* fall back to memory */ }
    }
    return memory.get(path) ?? null;
  }

  async function remove(path) {
    if (!path) return true;
    let ok = true;
    const db = await openDB();
    if (db) {
      try {
        await tx(db, "readwrite", (store) => store.delete(path));
      } catch {
        ok = false;
      }
    }
    if (ok) memory.delete(path);
    if (!ok) throw new Error("STORAGE_DELETE_FAILED");
    return true;
  }

  async function clear() {
    memory.clear();
    const db = await openDB();
    if (!db) return true;
    try {
      await tx(db, "readwrite", (store) => store.clear());
    } catch { /* ignore */ }
    return true;
  }

  return { put, get, remove, clear, _memory: memory };
})();

/* ----------------------------------------------------------- validation + UI */
CA.attachments = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = (ar, en) => CA.t(ar, en);

  const MAX_FILE_BYTES = 25 * 1024 * 1024;
  const MAX_FILES = 10;
  const TTL_MS = 600000;

  /* Extension is the source of truth; the canonical MIME type is always derived
     from it so a renamed HTML/EXE can never be served as an image or PDF. */
  const ALLOWED = {
    pdf: { mime: "application/pdf", label: "PDF", icon: "file", preview: "pdf" },
    doc: { mime: "application/msword", label: "DOC", icon: "notebook", preview: null },
    docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "DOCX", icon: "notebook", preview: null },
    ppt: { mime: "application/vnd.ms-powerpoint", label: "PPT", icon: "layers", preview: null },
    pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", label: "PPTX", icon: "layers", preview: null },
    xls: { mime: "application/vnd.ms-excel", label: "XLS", icon: "chart", preview: null },
    xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "XLSX", icon: "chart", preview: null },
    txt: { mime: "text/plain", label: "TXT", icon: "file", preview: "text" },
    zip: { mime: "application/zip", label: "ZIP", icon: "archive", preview: null },
    png: { mime: "image/png", label: "PNG", icon: "image", preview: "image" },
    jpg: { mime: "image/jpeg", label: "JPG", icon: "image", preview: "image" },
    jpeg: { mime: "image/jpeg", label: "JPEG", icon: "image", preview: "image" },
    webp: { mime: "image/webp", label: "WEBP", icon: "image", preview: "image" }
  };
  const ACCEPT = Object.keys(ALLOWED).map((ext) => `.${ext}`).join(",");

  function fail(code) {
    const error = new Error(code);
    error.code = code;
    return error;
  }

  function sanitizeName(raw) {
    let name = String(raw ?? "").replace(/\\/g, "/");
    name = name.slice(name.lastIndexOf("/") + 1);
    name = name.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim().replace(/\s+/g, " ");
    if (!name || name === "." || name === "..") return "";
    if (name.length > 180) {
      const dot = name.lastIndexOf(".");
      const ext = dot > 0 ? name.slice(dot) : "";
      name = name.slice(0, Math.max(1, 180 - ext.length)).trim() + ext;
    }
    return name;
  }

  function extOf(name) {
    const clean = String(name || "").toLowerCase();
    const dot = clean.lastIndexOf(".");
    return dot > 0 ? clean.slice(dot + 1) : "";
  }

  function mimeAllowed(ext, mime) {
    if (!mime) return true;
    const m = String(mime).split(";")[0].trim().toLowerCase();
    if (!m || m === "application/octet-stream") return true;
    const canonical = ALLOWED[ext].mime.split(";")[0];
    if (m === canonical) return true;
    if (ext === "jpg" || ext === "jpeg") return m === "image/jpeg" || m === "image/jpg";
    if (ext === "txt") return m === "text/plain";
    return false;
  }

  function validateFile(file) {
    if (!file || typeof file !== "object") throw fail("EMPTY_FILE");
    const originalName = sanitizeName(file.name || "");
    if (!originalName) throw fail("INVALID_FILE_NAME");
    const ext = extOf(originalName);
    const info = ALLOWED[ext];
    if (!info) throw fail("FILE_TYPE_NOT_ALLOWED");
    if (!mimeAllowed(ext, file.type)) throw fail("FILE_TYPE_NOT_ALLOWED");
    const size = Number(file.size);
    if (!Number.isFinite(size) || size <= 0) throw fail("EMPTY_FILE");
    if (size > MAX_FILE_BYTES) throw fail("FILE_TOO_LARGE");
    return { fileName: originalName, originalName, ext, mimeType: info.mime, sizeBytes: size };
  }

  function validateFiles(files) {
    const list = Array.from(files || []);
    if (!list.length) throw fail("NO_FILES");
    if (list.length > MAX_FILES) throw fail("TOO_MANY_FILES");
    return list.map((file) => Object.assign({ file }, validateFile(file)));
  }

  function validateRename(current, rawName) {
    const ext = String(current?.ext || "").toLowerCase();
    if (!ALLOWED[ext]) throw fail("FILE_TYPE_NOT_ALLOWED");
    let name = sanitizeName(rawName || "");
    if (!name) throw fail("INVALID_FILE_NAME");
    if (name.toLowerCase().endsWith(`.${ext}`)) {
      const base = name.slice(0, -(ext.length + 1)).trim();
      if (!base) throw fail("INVALID_FILE_NAME");
      name = `${base}.${ext}`;
    } else {
      name = `${name}.${ext}`;
    }
    if (name.length > 180) {
      const base = name.slice(0, -(ext.length + 1)).trim().slice(0, 180 - ext.length - 1).trim();
      if (!base) throw fail("INVALID_FILE_NAME");
      name = `${base}.${ext}`;
    }
    return name;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    const units = ["KB", "MB", "GB"];
    let value = n / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i += 1;
    }
    return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[i]}`;
  }

  function formatDate(iso) {
    if (!iso) return "—";
    try {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return "—";
      const lang = CA.i18n?.get?.() === "en" ? "en-US" : "ar-EG";
      return new Intl.DateTimeFormat(lang, { year: "numeric", month: "short", day: "numeric" }).format(date);
    } catch {
      return String(iso).slice(0, 10);
    }
  }

  function typeLabel(item) {
    const ext = String(item?.ext || extOf(item?.fileName) || "").toLowerCase();
    return ALLOWED[ext]?.label || (ext ? ext.toUpperCase() : "FILE");
  }

  function iconFor(item) {
    const ext = String(item?.ext || extOf(item?.fileName) || "").toLowerCase();
    if (ALLOWED[ext]?.icon) return ALLOWED[ext].icon;
    if (String(item?.mimeType || "").startsWith("image/")) return "image";
    return "file";
  }

  function isPreviewable(ext) {
    return !!ALLOWED[String(ext || "").toLowerCase()]?.preview;
  }

  /* ------------------------------------------------------------------ actions */
  async function downloadAttachment(item, button) {
    if (button) {
      button.disabled = true;
      button.classList.add("is-busy");
    }
    try {
      const data = await CA.api.getAttachmentUrl(item.id);
      const link = el("a", { href: data.url, download: data.fileName || item.fileName, rel: "noopener", style: { display: "none" } });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => data.revoke?.(), 15000);
      if (button) CA.motion?.feedback?.(button, "ok");
      return data;
    } catch (error) {
      CA.ui.toast(CA.ui.errorText(error.message), "error");
      if (button) CA.motion?.feedback?.(button, "fail");
      return null;
    } finally {
      if (button) {
        button.disabled = false;
        button.classList.remove("is-busy");
      }
    }
  }

  async function renameAttachment(item, onChanged) {
    const input = el("input", { class: "input attach-rename-input", value: item.fileName, dir: "auto", maxlength: "180" });
    const errorLine = el("p", { class: "form-error attach-rename-error", hidden: true });
    const result = await CA.ui.modal({
      title: t("إعادة تسمية المرفق", "Rename attachment"),
      body: el("div", { class: "stack" },
        el("label", { class: "field" }, el("span", { text: t("اسم العرض", "Display name") }), input),
        el("p", { class: "muted tiny", text: t(`يبقى الامتداد .${item.ext} كما هو، والملف الأصلي لا يتغير.`, `The .${item.ext} extension stays the same and the original file is unchanged.`) }),
        errorLine),
      actions: [
        { label: t("إلغاء", "Cancel"), value: null },
        {
          label: t("حفظ", "Save"), value: "save", primary: true,
          onClick: () => {
            try {
              validateRename(item, input.value);
              errorLine.hidden = true;
              return true;
            } catch (error) {
              errorLine.textContent = CA.ui.errorText(error.message);
              errorLine.hidden = false;
              input.focus();
              return false;
            }
          }
        }
      ]
    });
    if (result !== "save") return false;
    try {
      const nextName = validateRename(item, input.value);
      await CA.api.renameAttachment(item.id, nextName);
      CA.ui.toast(t("تمت إعادة تسمية المرفق", "Attachment renamed"));
      onChanged?.();
      return true;
    } catch (error) {
      CA.ui.toast(CA.ui.errorText(error.message), "error");
      return false;
    }
  }

  async function deleteAttachment(item, onChanged) {
    if (!CA.ui?.confirm) return false;
    const confirmed = await CA.ui.confirm({
      title: t("حذف المرفق", "Delete attachment"),
      message: t(`سيتم حذف «${item.fileName}» نهائيًا من التخزين ولا يمكن التراجع عن ذلك.`, `"${item.fileName}" will be permanently deleted from storage. This cannot be undone.`),
      confirmText: t("حذف", "Delete"),
      danger: true
    });
    if (!confirmed) return false;
    try {
      await CA.api.deleteAttachment(item.id);
      CA.ui.toast(t("تم حذف المرفق", "Attachment deleted"));
      onChanged?.();
      return true;
    } catch (error) {
      CA.ui.toast(CA.ui.errorText(error.message), "error");
      return false;
    }
  }

  async function previewAttachment(item) {
    const holder = el("div", { class: "attach-preview" },
      el("div", { class: "attach-loading" }, CA.ui.inlineLoading(t("جارٍ فتح المعاينة…", "Opening preview…"))));
    let revoke = null;
    const resultPromise = CA.ui.modal({
      title: item.fileName,
      size: "lg",
      body: holder,
      actions: [
        { label: t("إغلاق", "Close"), value: null },
        { label: t("تنزيل الملف", "Download"), value: "download", primary: true }
      ],
      onClose: () => {
        if (revoke) {
          try { revoke(); } catch { /* ignore */ }
          revoke = null;
        }
      }
    });
    try {
      const data = await CA.api.getAttachmentUrl(item.id);
      revoke = data.revoke || null;
      const ext = String(item.ext || "").toLowerCase();
      const kind = ALLOWED[ext]?.preview || (String(item.mimeType || "").startsWith("image/") ? "image" : null);
      let bodyNode;
      if (kind === "image") {
        bodyNode = el("img", { class: "attach-preview-img", src: data.url, alt: item.fileName, loading: "lazy" });
      } else if (kind === "pdf") {
        bodyNode = el("iframe", { class: "attach-preview-frame", src: data.url, title: item.fileName });
      } else if (kind === "text") {
        const pre = el("pre", { class: "attach-preview-text", dir: "auto", text: t("جارٍ قراءة الملف…", "Reading file…") });
        bodyNode = pre;
        try {
          const response = await fetch(data.url);
          if (!response.ok) throw new Error("HTTP");
          const text = await response.text();
          pre.textContent = text.length > 120000 ? `${text.slice(0, 120000)}\n…` : text;
        } catch {
          pre.textContent = t("تعذر عرض محتوى الملف داخل الصفحة. استخدم زر التنزيل.", "Could not preview the file here. Use Download instead.");
        }
      } else {
        bodyNode = el("div", { class: "attach-preview-nopreview" },
          icon(iconFor(item), 30),
          el("p", { text: t("لا تتوفر معاينة آمنة لهذا النوع داخل الصفحة. نزّل الملف وافتحه على جهازك.", "A safe in-page preview is not available for this type. Download the file to open it on your device.") }));
      }
      holder.replaceChildren(bodyNode);
    } catch (error) {
      holder.replaceChildren(el("div", { class: "attach-error", role: "alert" },
        icon("alert", 18), el("span", { text: CA.ui.errorText(error.message) })));
    }
    const result = await resultPromise;
    if (result === "download") await downloadAttachment(item);
  }

  /* -------------------------------------------------------------------- rows */
  function itemRow(item, options, index) {
    const canManage = !!options.canManage;
    const fileName = item.fileName || item.originalName || "file";
    const renameDiffers = item.originalName && item.originalName !== item.fileName;
    const previewable = isPreviewable(item.ext);
    const row = el("div", {
      class: "attach-item", "data-attachment-id": item.id, "data-ext": item.ext,
      "data-attachment-file": fileName
    });
    try { row.style.setProperty("--attach-index", String(index || 0)); } catch { /* ignore */ }

    const ico = el("span", { class: "attach-ico", "data-ext": typeLabel(item), "aria-hidden": "true" },
      icon(iconFor(item), 20),
      el("span", { class: "attach-ext", text: typeLabel(item) }));

    const metaParts = [
      typeLabel(item),
      formatBytes(item.sizeBytes),
      formatDate(item.createdAt)
    ];
    const main = el("div", { class: "attach-main" },
      el("strong", { class: "attach-name", dir: "auto", text: fileName, title: renameDiffers ? t(`الاسم الأصلي: ${item.originalName}`, `Original name: ${item.originalName}`) : fileName }),
      el("span", { class: "attach-meta", text: metaParts.join(" · ") }),
      renameDiffers ? el("span", { class: "attach-original tiny", dir: "auto", text: t(`الأصلي: ${item.originalName}`, `Original: ${item.originalName}`) }) : null);

    const actions = el("div", { class: "attach-actions" });
    if (previewable) {
      actions.append(el("button", {
        class: "btn btn-ghost btn-sm attach-action attach-preview-btn", type: "button",
        "aria-label": t(`معاينة ${fileName}`, `Preview ${fileName}`), title: t("معاينة داخل المنصة", "Preview inside the platform"),
        onclick: () => previewAttachment(item)
      }, icon("eye", 14), el("span", { class: "attach-btn-label", text: t("معاينة", "Preview") })));
    }
    actions.append(el("button", {
      class: `btn ${canManage ? "btn-ghost" : "btn-soft"} btn-sm attach-action attach-open-btn`, type: "button",
      "aria-label": t(`فتح/تنزيل ${fileName}`, `Open/download ${fileName}`), title: t("فتح أو تنزيل", "Open or download"),
      onclick: (event) => downloadAttachment(item, event.currentTarget)
    }, icon("download", 14), el("span", { class: "attach-btn-label", text: t("فتح", "Open") })));

    if (canManage) {
      actions.append(el("button", {
        class: "btn btn-ghost btn-icon attach-action attach-rename-btn", type: "button",
        "aria-label": t(`إعادة تسمية ${fileName}`, `Rename ${fileName}`), title: t("إعادة تسمية", "Rename"),
        onclick: () => renameAttachment(item, options.onChanged)
      }, icon("edit", 15)));
      actions.append(el("button", {
        class: "btn btn-ghost btn-icon attach-action attach-delete-btn", type: "button",
        "aria-label": t(`حذف ${fileName}`, `Delete ${fileName}`), title: t("حذف", "Delete"),
        onclick: () => deleteAttachment(item, options.onChanged)
      }, icon("trash", 15)));
    }

    row.append(ico, main, actions);
    return row;
  }

  function fileList(items, options = {}) {
    const list = el("div", { class: "attach-list", role: "list" });
    (items || []).forEach((item, index) => {
      const row = itemRow(item, options, index);
      row.setAttribute("role", "listitem");
      list.append(row);
    });
    return list;
  }

  function errorNode(error, retry) {
    return el("div", { class: "attach-error", role: "alert" },
      icon("alert", 16),
      el("span", { text: CA.ui.errorText(error?.message || error) }),
      retry ? el("button", {
        class: "btn btn-ghost btn-sm attach-retry-btn", type: "button",
        onclick: () => retry()
      }, icon("refresh", 13), t("إعادة المحاولة", "Retry")) : null);
  }

  function loadingNode(text) {
    return el("div", { class: "attach-loading" }, CA.ui.inlineLoading(text || t("جارٍ تحميل الملفات…", "Loading files…")));
  }

  /* ----------------------------------------------------------- student panel */
  function studentPanel({ target, label, kicker = "", compact = false, emptyTitle, emptyText, iconName = "folder" } = {}) {
    const host = el("div", { class: "attach-list-host" });
    const section = el("section", {
      class: `attach-panel attach-student module-files ${compact ? "is-compact" : ""}`,
      "aria-label": label || t("ملفات الوحدة", "Module files")
    });
    if (compact) {
      section.append(el("div", { class: "module-files-head" }, icon("folder", 14), el("strong", { text: label || t("ملفات الوحدة", "Module files") })));
    } else {
      section.append(el("div", { class: "lesson-section-label" },
        icon("folder", 14), el("span", { text: label || t("مرفقات الدرس", "Lesson attachments") })));
    }
    section.append(host);
    let disposed = false;

    async function load() {
      host.replaceChildren(loadingNode());
      try {
        const rows = await CA.api.listAttachments(target);
        if (disposed) return;
        if (!rows.length) {
          host.replaceChildren(el("div", { class: "attach-empty" },
            icon(iconName, 16),
            el("span", { text: emptyText || t("لا توجد ملفات مرفقة بعد.", "No files attached yet.") })));
          return;
        }
        host.replaceChildren(fileList(rows, { canManage: false, onChanged: load }));
      } catch (error) {
        if (disposed) return;
        host.replaceChildren(errorNode(error, load));
      }
    }

    section._reload = load;
    section._dispose = () => { disposed = true; };
    load();
    return section;
  }

  /* ------------------------------------------------------------- admin panel */
  function adminPanel({ target, label, hint, onChanged } = {}) {
    const input = el("input", {
      type: "file", multiple: true, accept: ACCEPT, class: "attach-file-input", hidden: true,
      "aria-label": t("اختر ملفات للرفع", "Choose files to upload")
    });
    const uploadBtn = el("button", {
      class: "btn btn-primary btn-sm attach-upload-btn", type: "button",
      onclick: () => input.click()
    }, icon("upload", 14), t("رفع ملفات", "Upload files"));
    const status = el("div", { class: "attach-status", "aria-live": "polite" });
    const host = el("div", { class: "attach-list-host" });
    const title = label || t("مرفقات", "Attachments");
    const section = el("section", { class: "attach-admin", "aria-label": title });
    section.append(
      el("div", { class: "attach-admin-head" },
        el("div", { class: "attach-admin-title" },
          el("strong", null, icon("folder", 14), el("span", { text: title })),
          el("small", { class: "muted tiny", text: hint || t("PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, ZIP, PNG, JPG, JPEG, WEBP — حتى 25 م.ب لكل ملف، 10 ملفات كحد أقصى.", "PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, TXT, ZIP, PNG, JPG, JPEG, WEBP — up to 25 MB per file, 10 files per upload.") })),
        el("div", { class: "attach-admin-actions" }, uploadBtn, input)),
      status, host);

    function setStatus(kind, text) {
      if (!text) {
        status.replaceChildren();
        return;
      }
      status.replaceChildren(el("span", { class: `attach-status-line is-${kind}` },
        icon(kind === "error" ? "alert" : "checkCircle", 14),
        el("span", { text })));
    }

    function afterChange() {
      load();
      onChanged?.();
    }

    async function load() {
      host.replaceChildren(loadingNode());
      try {
        const rows = await CA.api.listAttachments(target);
        if (!rows.length) {
          host.replaceChildren(el("div", { class: "attach-empty" },
            icon("inbox", 16),
            el("span", { text: t("لا مرفقات بعد. ارفع ملفات PDF أو صورًا أو مستندات ليتمكن الطلاب من فتحها.", "No attachments yet. Upload PDFs, images or documents so students can open them.") })));
          return;
        }
        host.replaceChildren(fileList(rows, { canManage: true, onChanged: afterChange }));
      } catch (error) {
        host.replaceChildren(errorNode(error, load));
      }
    }

    input.addEventListener("change", async () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      try {
        validateFiles(files);
      } catch (error) {
        setStatus("error", CA.ui.errorText(error.message));
        input.value = "";
        return;
      }
      uploadBtn.disabled = true;
      uploadBtn.classList.add("is-busy");
      status.replaceChildren(loadingNode(t("جارٍ رفع الملفات…", "Uploading files…")));
      try {
        const rows = await CA.api.uploadAttachments(target, files);
        setStatus("ok", t(`تم رفع ${rows.length} ملف بنجاح.`, `Uploaded ${rows.length} file(s).`));
        if (uploadBtn && window.CAMotion?.feedback) CA.motion.feedback(uploadBtn, "ok");
        afterChange();
      } catch (error) {
        setStatus("error", CA.ui.errorText(error.message));
        if (window.CAMotion?.feedback) CA.motion.feedback(uploadBtn, "fail");
      } finally {
        uploadBtn.disabled = false;
        uploadBtn.classList.remove("is-busy");
        input.value = "";
      }
    });

    section._reload = load;
    section._input = input;
    load();
    return section;
  }

  return {
    ALLOWED, ACCEPT, MAX_FILE_BYTES, MAX_FILES, TTL_MS,
    sanitizeName, extOf, validateFile, validateFiles, validateRename,
    formatBytes, formatDate, typeLabel, iconFor, isPreviewable,
    fileList, itemRow, studentPanel, adminPanel, previewAttachment, downloadAttachment,
    renameAttachment, deleteAttachment
  };
})();
