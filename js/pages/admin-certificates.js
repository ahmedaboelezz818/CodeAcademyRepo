/* Admin certificates management (read/verify/search only). */
CA.pages = CA.pages || {};

CA.pages.adminCertificates = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;
  const INSTRUCTOR = 'إدارة Code Academy';

  function fmt(d) { try { return d ? CA.util.dateFmt(d, CA.lang()) : '-'; } catch { return d || '-'; } }

  async function loadAll() {
    const client = window.CA?.supabase?.get?.();
    // Supabase is source of truth when available.
    if (client && typeof client.from === 'function') {
      const { data, error } = await client
        .from('certificates')
        .select('*')
        .order('issued_at', { ascending: false });
      if (error) throw error;
      return Array.isArray(data) ? data : [];
    }
    if (typeof CA.api.adminListCertificates === 'function') return await CA.api.adminListCertificates();
    return [];
  }

  async function render(view) {
    view.replaceChildren(CA.ui.loading());
    let items = [];
    let loadError = null;
    try { items = await loadAll(); } catch (e) { loadError = e; items = []; }

    const search = el('input', { class: 'input', type: 'search', placeholder: t('ابحث برقم الشهادة أو اسم الطالب أو الكورس...', 'Search by certificate ID, student, or course...'), style: { maxWidth: '520px' } });
    const countEl = el('span', { class: 'muted small' });
    const tableWrap = el('div', { class: 'table-wrap' });

    function normalize(c) {
      return {
        number: c.certificate_number || c.certificateNumber || String(c.id || ''),
        code: c.verification_code || c.verificationCode || c.certificate_number || c.id || '',
        student: c.student_name || c.studentName || '-',
        email: c.studentEmail || c.student_email || '',
        course: c.course_title || c.courseTitle || '-',
        instructor: c.instructor_name || c.instructorName || INSTRUCTOR,
        issued: c.issued_at || c.issuedAt || c.created_at,
        completed: c.completed_at || c.completedAt || c.issued_at || c.issuedAt,
      };
    }

    function draw() {
      const q = (search.value || '').trim().toLowerCase();
      const rows = (items || []).map(normalize).filter((c) => {
        if (!q) return true;
        return [c.number, c.student, c.email, c.course, c.instructor].join(' ').toLowerCase().includes(q);
      });
      countEl.textContent = t(`إجمالي: ${rows.length}`, `Total: ${rows.length}`);
      if (!rows.length) {
        tableWrap.replaceChildren(el('div', { class: 'empty-state', style: { padding: '24px', textAlign: 'center' } },
          el('h3', { text: t('لا توجد شهادات', 'No certificates found') }),
          el('p', { class: 'muted', text: q ? t('جرّب كلمة بحث مختلفة.', 'Try a different search.') : t('لم يتم إصدار أي شهادة بعد.', 'No certificates have been issued yet.') })
        ));
        return;
      }
      const table = el('table', { class: 'table' },
        el('thead', null, el('tr', null,
          el('th', { text: t('رقم الشهادة', 'Certificate ID') }),
          el('th', { text: t('الطالب', 'Student') }),
          el('th', { text: t('الكورس', 'Course') }),
          el('th', { text: t('المدرس', 'Instructor') }),
          el('th', { text: t('تاريخ الإصدار', 'Issued') }),
          el('th', { text: t('التحقق', 'Verify') })
        )),
        el('tbody', null, ...rows.map((c) => {
          const verifyUrl = new URL('verify.html', location.href);
          verifyUrl.searchParams.set('code', String(c.code));
          return el('tr', null,
            el('td', null, el('code', { text: c.number })),
            el('td', null, el('div', null, el('div', { text: c.student }), c.email ? el('div', { class: 'muted tiny', text: c.email }) : null)),
            el('td', { text: c.course }),
            el('td', { text: c.instructor || INSTRUCTOR }),
            el('td', { text: fmt(c.issued) }),
            el('td', null,
              el('div', { class: 'row gap-sm wrap' },
                el('a', { class: 'btn btn-ghost btn-sm', href: verifyUrl.toString(), target: '_blank', rel: 'noopener' }, t('تحقق', 'Verify')),
                el('a', { class: 'btn btn-ghost btn-sm', href: 'certificate.html?id=' + encodeURIComponent(c.number), target: '_blank', rel: 'noopener' }, t('عرض', 'View'))
              )
            )
          );
        }))
      );
      tableWrap.replaceChildren(table);
    }

    search.addEventListener('input', draw);
    draw();

    const notice = loadError
      ? el('div', { class: 'card', style: { padding: '14px', borderColor: 'rgba(255,150,150,.25)' } },
          el('strong', { text: t('تعذر تحميل الشهادات من Supabase', 'Could not load certificates from Supabase') }),
          el('p', { class: 'muted small', style: { marginTop: '6px' }, text: (loadError.message || String(loadError)) + t(' — تأكد من تنفيذ migration الشهادات وسياسات RLS.', ' — make sure the certificates migration and RLS policies were applied.') })
        )
      : null;

    view.replaceChildren(el('div', { class: 'stack', style: { gap: '16px' } },
      el('div', { class: 'card', style: { padding: '22px' } },
        el('div', { class: 'row between wrap gap' },
          el('div', null,
            el('div', { class: 'eyebrow' }, icon('award', 14), el('span', { text: t('إدارة الشهادات', 'Certificates management') })),
            el('h1', { style: { margin: '8px 0 6px' }, text: t('الشهادات الصادرة', 'Issued certificates') }),
            el('p', { class: 'muted', text: t('عرض وبحث وتحقق فقط. إصدار الشهادات يتم تلقائيًا عند إكمال الكورس ولا يمكن تعديله من المتصفح.', 'View, search, and verify only. Certificates are issued automatically on course completion and cannot be edited from the browser.') })
          ),
          countEl
        ),
        el('div', { style: { marginTop: '14px' } }, search)
      ),
      notice,
      el('div', { class: 'card', style: { padding: '0' } }, tableWrap)
    ));
  }

  return { render };
})();
