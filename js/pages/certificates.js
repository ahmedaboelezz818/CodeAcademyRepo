/* My Certificates + certificate view (SPA). */
CA.pages = CA.pages || {};

CA.pages.certificates = (() => {
  const el = CA.util.el;
  const icon = CA.icon;
  const t = CA.t;
  const INSTRUCTOR = 'إدارة Code Academy';

  async function loadMyCertificates() {
    const client = window.CA?.supabase?.get?.();
    if (client && typeof client.from === 'function') {
      const user = CA.session?.userId?.();
      if (user) {
        const { data, error } = await client
          .from('certificates')
          .select('*')
          .eq('user_id', user)
          .order('issued_at', { ascending: false });
        if (!error && Array.isArray(data)) return data;
      }
    }
    return await CA.api.listCertificates();
  }

  async function render(view) {
    view.replaceChildren(CA.ui.loading());
    let items = [];
    try { items = await loadMyCertificates(); } catch (e) { items = []; }
    const cards = (items || []).map((c) => {
      const title = c.course_title || c.courseTitle || t('كورس', 'Course');
      const issued = c.issued_at || c.issuedAt || c.created_at;
      const num = c.certificate_number || c.certificateNumber || c.id;
      const instructor = c.instructor_name || c.instructorName || INSTRUCTOR;
      return el('article', { class: 'card', style: { padding: '18px', display: 'grid', gap: '12px' } },
        el('div', { class: 'row wrap between gap' },
          el('div', null,
            el('div', { class: 'eyebrow' }, icon('award', 14), el('span', { text: t('شهادة إتمام', 'Certificate') })),
            el('h3', { style: { margin: '6px 0 4px' }, text: title }),
            el('p', { class: 'muted small', text: t('المدرس: ', 'Instructor: ') + instructor }),
            el('p', { class: 'muted small', text: t('تاريخ الإصدار: ', 'Issued: ') + (issued ? CA.util.dateFmt(issued, CA.lang()) : '-') }),
            el('p', { class: 'muted tiny', text: t('رقم الشهادة: ', 'Certificate ID: ') + num })
          ),
          el('div', { class: 'row gap-sm wrap' },
            el('a', { class: 'btn btn-primary btn-sm', href: '#/certificates/' + encodeURIComponent(num) }, t('عرض الشهادة', 'View certificate')),
            el('a', { class: 'btn btn-ghost btn-sm', href: 'certificate.html?id=' + encodeURIComponent(num), target: '_blank', rel: 'noopener' }, t('طباعة / PDF', 'Print / PDF'))
          )
        )
      );
    });

    const empty = el('div', { class: 'empty-state card', style: { padding: '28px', textAlign: 'center' } },
      el('div', { style: { fontSize: '28px', marginBottom: '10px' } }, '🎓'),
      el('h3', { text: t('لا توجد شهادات بعد', 'No certificates yet') }),
      el('p', { class: 'muted', text: t('عند إكمال كورس بنجاح ستظهر شهادتك هنا تلقائيًا.', 'When you complete a course, your certificate will appear here automatically.') }),
      el('a', { class: 'btn btn-primary', href: '#/courses', style: { marginTop: '12px' } }, t('تصفح الكورسات', 'Browse courses'))
    );

    view.replaceChildren(el('div', { class: 'stack', style: { gap: '16px' } },
      el('div', { class: 'card', style: { padding: '22px' } },
        el('div', { class: 'eyebrow' }, icon('award', 14), el('span', { text: t('إنجازاتك الموثقة', 'Verified achievements') })),
        el('h1', { style: { margin: '8px 0 6px' }, text: t('شهاداتي', 'My Certificates') }),
        el('p', { class: 'muted', text: t('كل شهادة هنا مرتبطة بحسابك ومصدرها قاعدة البيانات. يمكنك فتحها أو طباعتها/حفظها PDF.', 'Each certificate is linked to your account and stored in the database. You can view or print/save it as PDF.') })
      ),
      cards.length ? el('div', { class: 'stack', style: { gap: '12px' } }, ...cards) : empty
    ));
  }

  return { render };
})();

CA.pages.certificateView = (() => {
  const el = CA.util.el;
  const t = CA.t;
  const icon = CA.icon;
  const INSTRUCTOR = 'إدارة Code Academy';

  function certField(label, value) {
    return el('div', { style: { display: 'grid', gap: '4px' } },
      el('div', { class: 'muted tiny', text: label }),
      el('div', { style: { fontWeight: 700 }, text: value || '-' })
    );
  }

  async function loadCert(id) {
    const client = window.CA?.supabase?.get?.();
    if (client && typeof client.from === 'function') {
      let q = client.from('certificates').select('*');
      if (/^[0-9]+$/.test(String(id))) q = q.or('id.eq.' + Number(id) + ',certificate_number.eq.' + id);
      else q = q.or('certificate_number.eq.' + id + ',verification_code.eq.' + id);
      const { data, error } = await q.maybeSingle();
      if (!error && data) return data;
    }
    try { return await CA.api.getCertificate(id); } catch (_) { return null; }
  }

  async function render(view, { params }) {
    view.replaceChildren(CA.ui.loading());
    const cert = await loadCert(params.id);
    if (!cert) {
      view.replaceChildren(el('div', { class: 'card', style: { padding: '24px' } },
        el('h2', { text: t('الشهادة غير موجودة', 'Certificate not found') }),
        el('p', { class: 'muted', text: t('تأكد من الرابط أو رقم الشهادة.', 'Check the link or certificate ID.') }),
        el('a', { class: 'btn btn-primary', href: '#/certificates' }, t('العودة إلى شهاداتي', 'Back to My Certificates'))
      ));
      return;
    }
    const title = cert.course_title || cert.courseTitle;
    const name = cert.student_name || cert.studentName;
    const instructor = cert.instructor_name || cert.instructorName || INSTRUCTOR;
    const issued = cert.issued_at || cert.issuedAt || cert.created_at;
    const completed = cert.completed_at || cert.completedAt || issued;
    const num = cert.certificate_number || cert.certificateNumber || cert.id;
    const verify = cert.verification_code || cert.verificationCode || num;
    const verifyUrl = new URL('verify.html', location.href);
    verifyUrl.searchParams.set('code', String(verify));

    const certCard = el('div', { class: 'certificate-sheet card', style: { padding: '28px', background: 'linear-gradient(180deg, rgba(255,255,255,.03), rgba(0,0,0,.08))', border: '1px solid rgba(0,230,160,.25)' } },
      el('div', { style: { textAlign: 'center', padding: '28px 20px', border: '2px solid rgba(0,230,160,.35)', borderRadius: '18px', position: 'relative', overflow: 'hidden' } },
        el('div', { class: 'eyebrow', style: { justifyContent: 'center' } }, icon('award', 14), el('span', { text: 'Code Academy' })),
        el('p', { style: { marginTop: '18px', letterSpacing: '2px', color: '#7fe7c7', fontWeight: 700 }, text: 'CERTIFICATE OF COMPLETION' }),
        el('h1', { style: { margin: '16px 0 8px', fontSize: 'clamp(28px,4vw,44px)' }, text: name }),
        el('p', { class: 'muted', style: { marginBottom: '10px' }, text: t('أتم بنجاح متطلبات كورس', 'has successfully completed the course') }),
        el('h2', { style: { margin: '0 0 22px', color: '#00e6a0' }, text: title }),
        el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', textAlign: 'start', marginTop: '18px' } },
          certField(t('المدرس', 'Instructor'), instructor),
          certField(t('تاريخ الإتمام', 'Completion date'), completed ? CA.util.dateFmt(completed, CA.lang()) : '-'),
          certField(t('تاريخ الإصدار', 'Issue date'), issued ? CA.util.dateFmt(issued, CA.lang()) : '-'),
          certField(t('رقم الشهادة', 'Certificate ID'), String(num))
        ),
        el('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '16px', alignItems: 'end', marginTop: '28px', flexWrap: 'wrap' } },
          el('div', { style: { textAlign: 'center' } },
            el('div', { style: { fontFamily: 'cursive', fontSize: '28px', color: '#d8efe6' }, text: 'Code Academy' }),
            el('div', { class: 'muted tiny', text: t('توقيع المنصة', 'Platform signature') })
          ),
          el('div', { style: { textAlign: 'center' } },
            el('img', { src: 'https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=' + encodeURIComponent(verifyUrl.toString()), alt: 'QR', width: 120, height: 120, style: { background: '#fff', padding: '6px', borderRadius: '8px' } }),
            el('div', { class: 'muted tiny', style: { marginTop: '6px' }, text: t('تحقق من الشهادة', 'Verify certificate') })
          )
        )
      )
    );

    view.replaceChildren(el('div', { class: 'stack', style: { gap: '16px' } },
      el('div', { class: 'row between wrap gap' },
        el('a', { class: 'btn btn-ghost', href: '#/certificates' }, t('← العودة لشهاداتي', '← Back to My Certificates')),
        el('div', { class: 'row gap-sm wrap' },
          el('a', { class: 'btn btn-primary', href: 'certificate.html?id=' + encodeURIComponent(num), target: '_blank', rel: 'noopener' }, t('طباعة / حفظ PDF', 'Print / Save PDF')),
          el('a', { class: 'btn btn-ghost', href: verifyUrl.toString(), target: '_blank', rel: 'noopener' }, t('صفحة التحقق', 'Verification page'))
        )
      ),
      certCard
    ));
  }
  return { render };
})();
