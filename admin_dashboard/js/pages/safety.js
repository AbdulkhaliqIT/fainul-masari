/**
 * safety.js — القسم الخامس: غرفة عمليات الطوارئ SOS والشكاوى والمفقودات (Safety, SOS, Lost Items & Complaints — Batch 7)
 */
Router.register('safety', async (container) => {
  container.innerHTML = `
    <div class="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-masari-blue dark:text-masari-sky flex items-center gap-2">
          <i data-lucide="shield-alert" class="w-7 h-7"></i>
          غرفة عمليات الطوارئ SOS والشكاوى والمفقودات
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          الاستجابة الفورية لنداءات الاستغاثة، معالجة الشكاوى (chk_complaints_resolution)، ومتابعة تسليم المفقودات
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button id="tab-sos-btn" class="safety-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 text-white transition flex items-center gap-1.5">
          <i data-lucide="bell" class="w-4 h-4"></i>
          نداءات الاستغاثة (SOS)
        </button>
        <button id="tab-complaints-btn" class="safety-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          إدارة الشكاوى
        </button>
        <button id="tab-lost-btn" class="safety-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          إدارة المفقودات
        </button>
      </div>
    </div>

    <!-- 1. تبويب نداءات الاستغاثة SOS -->
    <div id="safety-sos-tab-content">
      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100 flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-rose-600 animate-ping"></span>
            نداءات الطوارئ والاستغاثة الحية والسابقة بمحافظة إب
          </h3>
          <span class="text-xs text-rose-600 dark:text-rose-400 font-bold">
            تصل التنبيهات اللحظية عبر Socket.IO Room: admin:live-map
          </span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold border-b border-gray-100 dark:border-gray-700">
              <tr>
                <th class="p-4"># النداء</th>
                <th class="p-4"># الرحلة</th>
                <th class="p-4">مُطلق الاستغاثة</th>
                <th class="p-4">موقع الطوارئ (إب)</th>
                <th class="p-4">الحالة وملاحظات الاستجابة</th>
                <th class="p-4">وقت الاستغاثة</th>
                <th class="p-4 text-center">إجراءات التحرك</th>
              </tr>
            </thead>
            <tbody id="sos-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب نداءات الاستغاثة...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 2. تبويب الشكاوى -->
    <div id="safety-complaints-tab-content" class="hidden">
      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">شكاوى الركاب والسائقين</h3>
          <span class="text-xs text-amber-600 dark:text-amber-400 font-semibold">
            ⚠️ قيد chk_complaints_resolution يشترط تدوين ملاحظات المعالجة (resolution_notes) عند الحل أو الرفض
          </span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-4"># الشكوى</th>
                <th class="p-4"># الرحلة</th>
                <th class="p-4">مُقدّم الشكوى</th>
                <th class="p-4">الموضوع والوصف</th>
                <th class="p-4">الحالة وملاحظات الحل</th>
                <th class="p-4">التاريخ</th>
                <th class="p-4 text-center">الإجراء الإداري</th>
              </tr>
            </thead>
            <tbody id="complaints-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب الشكاوى...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3. تبويب المفقودات -->
    <div id="safety-lost-tab-content" class="hidden">
      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">بلاغات المفقودات (reported → found → returned / closed)</h3>
          <span class="text-xs text-gray-500">متابعة المقتنيات المفقودة وتدوين ملاحظات التسليم</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-4"># البلاغ</th>
                <th class="p-4"># الرحلة</th>
                <th class="p-4">المُبلّغ</th>
                <th class="p-4">وصف الغرض المفقود</th>
                <th class="p-4">هاتف التواصل</th>
                <th class="p-4">الحالة وملاحظات الإدارة</th>
                <th class="p-4 text-center">تحديث الحالة</th>
              </tr>
            </thead>
            <tbody id="lost-items-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب المفقودات...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();

  setupSafetyTabs();
  await loadSosTable();
});

function setupSafetyTabs() {
  const tabSos = document.getElementById('tab-sos-btn');
  const tabComplaints = document.getElementById('tab-complaints-btn');
  const tabLost = document.getElementById('tab-lost-btn');

  const contentSos = document.getElementById('safety-sos-tab-content');
  const contentComplaints = document.getElementById('safety-complaints-tab-content');
  const contentLost = document.getElementById('safety-lost-tab-content');

  const setTab = (activeBtn, activeContent, loader) => {
    [tabSos, tabComplaints, tabLost].forEach((b) => {
      if (b)
        b.className =
          'safety-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition';
    });
    if (activeBtn)
      activeBtn.className =
        'safety-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition';
    [contentSos, contentComplaints, contentLost].forEach((c) => c?.classList.add('hidden'));
    activeContent?.classList.remove('hidden');
    loader();
  };

  tabSos?.addEventListener('click', () => setTab(tabSos, contentSos, loadSosTable));
  tabComplaints?.addEventListener('click', () => setTab(tabComplaints, contentComplaints, loadComplaintsTable));
  tabLost?.addEventListener('click', () => setTab(tabLost, contentLost, loadLostItemsTable));
}

async function loadSosTable() {
  const tbody = document.getElementById('sos-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ فحص نداءات الاستغاثة...</td></tr>`;

  try {
    const res = await API.get('/admin/sos');
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب نداءات SOS'}</td></tr>`;
      return;
    }

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">لا توجد نداءات استغاثة مسجلة</td></tr>`;
      return;
    }

    const canManageSos = Auth.hasPermission('sos.manage');

    const sosBadge = (st) => {
      switch (st) {
        case 'active':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-300 animate-pulse">🔴 طارئ نشط (active)</span>';
        case 'acknowledged':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">تمت الاستجابة (acknowledged)</span>';
        case 'resolved':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">تم الحل والإغلاق (resolved)</span>';
        case 'false_alarm':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600">إنذار خاطئ (false_alarm)</span>';
        default:
          return st;
      }
    };

    tbody.innerHTML = res.data
      .map((sos) => {
        const id = sos.sos_id ?? sos.alert_id;
        const name = sos.triggered_by_name || sos.passenger_name || `مستخدم #${sos.triggered_by}`;
        const notes = sos.response_notes || sos.resolution_notes || '';
        return `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition ${sos.status === 'active' ? 'bg-red-50/40 dark:bg-red-950/20' : ''}">
        <td class="p-4 font-bold text-rose-600">#${id}</td>
        <td class="p-4 font-bold text-masari-blue">رحلة #${sos.ride_id}</td>
        <td class="p-4 font-semibold">${escapeMapText(name)} (#${sos.triggered_by})</td>
        <td class="p-4 text-xs">إحداثيات مرسل النداء وقت التسجيل<br>📍 (${sos.latitude}, ${sos.longitude})</td>
        <td class="p-4">
          ${sosBadge(sos.status)}
          ${notes ? `<div class="text-xs text-gray-500 mt-1">${escapeMapText(notes)}</div>` : ''}
          ${sos.handled_by ? `<div>المنفذ #${sos.handled_by} — ${new Date(sos.resolved_at || sos.updated_at).toLocaleString('ar-YE')}</div>` : ''}
        </td>
        <td class="p-4 text-xs text-gray-500">${sos.created_at ? new Date(sos.created_at).toLocaleString('ar-YE') : '—'}</td>
        <td class="p-4 text-center">
          ${
            canManageSos
              ? `<div class="flex flex-wrap items-center justify-center gap-1.5">
                  ${
                    sos.status === 'active'
                      ? `<button onclick="updateSosStatusModal(${id}, 'acknowledged')" class="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold">استجابة فورية</button>`
                      : ''
                  }
                  ${
                    sos.status !== 'resolved' && sos.status !== 'false_alarm'
                      ? `<button onclick="updateSosStatusModal(${id}, 'resolved')" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold">إنهاء وحل</button>
                         <button onclick="updateSosStatusModal(${id}, 'false_alarm')" class="px-2.5 py-1 bg-gray-500 hover:bg-gray-600 text-white rounded-lg text-xs font-semibold">إنذار خاطئ</button>`
                      : '<span class="text-xs text-emerald-600 font-bold">مُعالج</span>'
                  }
                </div>`
              : '—'
          }
        </td>
      </tr>
    `;
      })
      .join('');
  } catch (err) {
    console.error('خطأ بجلب SOS:', err);
  }
}

window.updateSosStatusModal = (sosId, newStatus) => {
  const statusTitles = {
    acknowledged: 'تسجيل الاستجابة الفورية لنداء الاستغاثة',
    resolved: 'إغلاق وحل نداء الاستغاثة',
    false_alarm: 'تصنيف البلاغ كإنذار خاطئ'
  };
  Modal.form({
    title: `${statusTitles[newStatus] || 'تحديث حالة SOS'} #${sosId}`,
    submitText: 'حفظ وتوثيق الإجراء',
    fields: [
      {
        name: 'response_notes',
        label: 'ملاحظات فريق الطوارئ والاستجابة (response_notes)',
        type: 'textarea',
        required: true,
        placeholder: 'مثلاً: تم الاتصال بالراكب والسائق والتأكد من سلامة الجميع...'
      }
    ],
    onSubmit: async (data) => {
      const res = await API.patch(`/admin/sos/${sosId}`, {
        status: newStatus,
        response_notes: data.response_notes.trim()
      });
      if (res.success) {
        Toast.success(`تم تحديث حالة نداء الاستغاثة #${sosId} وتوثيقها في سجل التدقيق`);
        loadSosTable();
      } else {
        Toast.error(res.error?.message || 'فشلت العملية');
      }
    }
  });
};

async function loadComplaintsTable() {
  const tbody = document.getElementById('complaints-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب الشكاوى...</td></tr>`;

  try {
    const res = await API.get('/admin/complaints');
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب الشكاوى'}</td></tr>`;
      return;
    }

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">لا توجد شكاوى مسجلة حالياً</td></tr>`;
      return;
    }

    const canManageComplaints = Auth.hasPermission('complaints.manage');

    const complaintBadge = (st) => {
      switch (st) {
        case 'open':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-rose-100 text-rose-700 font-bold">مفتوحة (open)</span>';
        case 'under_review':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-amber-100 text-amber-700 font-semibold">قيد المراجعة (under_review)</span>';
        case 'resolved':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-emerald-100 text-emerald-700 font-semibold">محلولة (resolved)</span>';
        case 'rejected':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-gray-100 text-gray-600">مرفوضة (rejected)</span>';
        default:
          return st;
      }
    };

    tbody.innerHTML = res.data
      .map((c) => {
        const notes = c.resolution_notes || c.admin_response || '';
        return `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue">#${c.complaint_id}</td>
        <td class="p-4 font-semibold">${c.ride_id ? 'رحلة #' + c.ride_id : 'عامة'}</td>
        <td class="p-4">${c.reporter_name || 'مستخدم #' + c.user_id}</td>
        <td class="p-4 max-w-xs">
          <div class="font-bold text-gray-800 dark:text-gray-100">${c.subject || 'شكوى'}</div>
          <div class="text-xs text-gray-500">${c.description || ''}</div>
        </td>
        <td class="p-4">
          ${complaintBadge(c.status)}
          ${notes ? `<div class="text-xs text-emerald-700 dark:text-emerald-400 mt-1">القرار: ${notes}</div>` : ''}
        </td>
        <td class="p-4 text-xs text-gray-400">${c.created_at ? new Date(c.created_at).toLocaleDateString('ar-YE') : '—'}</td>
        <td class="p-4 text-center">
          ${
            canManageComplaints && c.status !== 'resolved' && c.status !== 'rejected'
              ? `<button onclick="resolveComplaintModal(${c.complaint_id})" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition">
                  معالجة وحل
                </button>`
              : `<span class="text-xs text-gray-400">${c.status === 'resolved' ? 'تم الحل' : 'مغلقة'}</span>`
          }
        </td>
      </tr>
    `;
      })
      .join('');
  } catch (err) {
    console.error('خطأ بجلب الشكاوى:', err);
  }
}

window.resolveComplaintModal = (complaintId) => {
  Modal.form({
    title: `معالجة الشكوى #${complaintId} (chk_complaints_resolution)`,
    submitText: 'اعتماد القرار',
    fields: [
      {
        name: 'status',
        label: 'حالة الشكوى الجديدة',
        type: 'select',
        required: true,
        options: [
          { value: 'resolved', label: 'حل الشكوى (resolved)' },
          { value: 'rejected', label: 'رفض الشكوى (rejected)' },
          { value: 'under_review', label: 'قيد التحقيق والمراجعة (under_review)' }
        ]
      },
      {
        name: 'resolution_notes',
        label: 'ملاحظات المعالجة والحل (resolution_notes — إلزامية عند الحل أو الرفض)',
        type: 'textarea',
        required: true,
        placeholder: 'اكتب تفاصيل القرار الإداري المتخذ لحل الشكوى...'
      }
    ],
    onSubmit: async (data) => {
      if (
        (data.status === 'resolved' || data.status === 'rejected') &&
        (!data.resolution_notes || data.resolution_notes.trim().length < 2)
      ) {
        Toast.warning('قيد chk_complaints_resolution يشترط إدخال ملاحظات الحل');
        return false;
      }
      const res = await API.patch(`/admin/complaints/${complaintId}`, {
        status: data.status,
        resolution_notes: data.resolution_notes.trim()
      });
      if (res.success) {
        Toast.success('تم تحديث حالة الشكوى وتوثيق القرار في سجل التدقيق');
        loadComplaintsTable();
      } else {
        Toast.error(res.error?.code === 'NETWORK_ERROR'
          ? 'لم يصل رد الحفظ؛ حدّث قائمة الشكاوى بعد عودة الاتصال وتحقق من الحالة قبل إعادة المحاولة'
          : res.error?.message || 'فشلت المعالجة');
        return false;
      }
    }
  });
};

async function loadLostItemsTable() {
  const tbody = document.getElementById('lost-items-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب بلاغات المفقودات...</td></tr>`;

  try {
    const res = await API.get('/admin/lost-items');
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب المفقودات'}</td></tr>`;
      return;
    }

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">لا توجد بلاغات مفقودات حالياً</td></tr>`;
      return;
    }

    const canManageLost = Auth.hasPermission('lost_items.manage');

    const lostBadge = (st) => {
      switch (st) {
        case 'reported':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-amber-100 text-amber-800 font-semibold">مُبلّغ عنه (reported)</span>';
        case 'driver_contacted':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-cyan-100 text-cyan-800 font-semibold">تم التواصل مع السائق</span>';
        case 'found':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-blue-100 text-blue-800 font-semibold">تم العثور عليه (found)</span>';
        case 'returned':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-emerald-100 text-emerald-800 font-bold">تم التسليم لصاحبه (returned)</span>';
        case 'not_found':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-rose-100 text-rose-800">تعذر العثور عليه</span>';
        case 'closed':
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-gray-100 text-gray-600">مغلق (closed)</span>';
        default:
          return st;
      }
    };

    tbody.innerHTML = res.data
      .map((item) => {
        const id = item.lost_item_id ?? item.item_id;
        return `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue">#${id}</td>
        <td class="p-4 font-semibold">رحلة #${item.ride_id}</td>
        <td class="p-4">${item.reporter_name || 'مستخدم #' + item.reported_by}</td>
        <td class="p-4 max-w-xs font-medium">${item.item_description || '—'}</td>
        <td class="p-4 font-mono text-xs">${item.contact_phone || '—'}</td>
        <td class="p-4">
          ${lostBadge(item.status)}
          ${item.admin_notes ? `<div class="text-xs text-gray-500 mt-1">${item.admin_notes}</div>` : ''}
        </td>
        <td class="p-4 text-center">
          ${
            canManageLost && item.status !== 'returned' && item.status !== 'closed'
              ? `<button data-lost-id="${id}" class="lost-update-btn px-3 py-1 bg-masari-blue hover:bg-blue-800 text-white rounded-lg text-xs font-semibold transition">
                  تحديث الحالة والملاحظات
                </button>`
              : '—'
          }
        </td>
      </tr>
    `;
      })
      .join('');
    tbody.querySelectorAll('.lost-update-btn').forEach(button => button.addEventListener('click', () => {
      const item = res.data.find(entry => Number(entry.lost_item_id ?? entry.item_id) === Number(button.dataset.lostId));
      if (item) openUpdateLostItemModal(item.lost_item_id ?? item.item_id, item.status, item.admin_notes || '');
    }));
  } catch (err) {
    console.error('خطأ بجلب المفقودات:', err);
  }
}

window.openUpdateLostItemModal = (itemId, currentStatus, currentNotes) => {
  Modal.form({
    title: `تحديث حالة بلاغ المفقودات #${itemId}`,
    submitText: 'حفظ التحديث',
    fields: [
      {
        name: 'status',
        label: 'الحالة الجديدة لبلاغ المفقودات',
        type: 'select',
        required: true,
        options: [
          { value: 'reported', label: 'مُبلّغ عنه (reported)' },
          { value: 'driver_contacted', label: 'تم التواصل مع السائق (driver_contacted)' },
          { value: 'found', label: 'تم العثور على الغرض (found)' },
          { value: 'returned', label: 'تم تسليم الغرض لصاحبه (returned)' },
          { value: 'not_found', label: 'لم يتم العثور عليه (not_found)' },
          { value: 'closed', label: 'إغلاق البلاغ (closed)' }
        ]
      },
      {
        name: 'admin_notes',
        label: 'ملاحظات المتابعة والتسليم (admin_notes)',
        type: 'textarea',
        required: false,
        value: currentNotes,
        placeholder: 'مثلاً: تم استلام الحقيبة من السائق وتسليمها للراكب...'
      }
    ],
    onSubmit: async (data) => {
      if (data.status === 'returned' &&
          (!data.admin_notes || data.admin_notes.trim().length < 10 || data.admin_notes.trim() === currentNotes)) {
        Toast.warning('عند الاسترجاع وثّق واقعة التسليم في الملاحظات (10 أحرف على الأقل)');
        return false;
      }
      const res = await API.patch(`/admin/lost-items/${itemId}`, {
        status: data.status,
        admin_notes: data.admin_notes ? data.admin_notes.trim() : null
      });
      if (res.success) {
        Toast.success('تم تحديث حالة بلاغ المفقودات وتوثيقها في سجل التدقيق');
        loadLostItemsTable();
      } else {
        Toast.error(res.error?.message || 'فشل التحديث');
        return false;
      }
    }
  });
  document.getElementById('modal-field-status')?.addEventListener('change', e => {
    if (e.target.value === 'returned') document.getElementById('modal-field-admin_notes').value = '';
  });
};
