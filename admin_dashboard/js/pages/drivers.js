/**
 * drivers.js — القسم الثاني: إدارة السائقين والمركبات ومراجعة الوثائق (Drivers, Fleet & Documents — Batch 4)
 */
Router.register('drivers', async (container) => {
  container.innerHTML = `
    <div class="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-masari-blue dark:text-masari-sky flex items-center gap-2">
          <i data-lucide="car" class="w-7 h-7"></i>
          إدارة السائقين والمركبات ومراجعة الوثائق
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          اعتماد وتجميد السائقين (chk_drivers_online_requires_approval)، مركز فحص الوثائق، وإدارة أسطول المركبات
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button id="tab-drivers-btn" class="driver-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition">
          إدارة السائقين
        </button>
        <button id="tab-docs-btn" class="driver-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          مركز مراجعة الوثائق
        </button>
        <button id="tab-vehicles-btn" class="driver-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          أسطول المركبات
        </button>
      </div>
    </div>

    <!-- 1. تبويب السائقين -->
    <div id="drivers-tab-content">
      <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 mb-6 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
        <div class="flex flex-wrap gap-3 items-center flex-1">
          <div class="relative min-w-[240px] flex-1">
            <i data-lucide="search" class="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2"></i>
            <input type="text" id="drivers-search-input" placeholder="بحث بالاسم أو الهاتف أو البريد أو رقم الرخصة..."
              class="w-full pr-9 pl-4 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none focus:ring-2 focus:ring-masari-sky">
          </div>
          <select id="drivers-approval-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع حالات الاعتماد</option>
            <option value="pending">قيد المراجعة (Pending)</option>
            <option value="approved">معتمد (Approved)</option>
            <option value="rejected">مرفوض (Rejected)</option>
            <option value="suspended">معلّق (Suspended)</option>
          </select>
          <select id="drivers-availability-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع حالات التوفر</option>
            <option value="online">متصل (Online)</option>
            <option value="offline">غير متصل (Offline)</option>
            <option value="on_trip">في رحلة (On Trip)</option>
          </select>
        </div>
        <button id="apply-drivers-filter" class="px-4 py-2 bg-masari-blue text-white rounded-xl text-sm font-semibold hover:bg-blue-800 transition flex items-center gap-1.5">
          <i data-lucide="filter" class="w-4 h-4"></i>
          بحث وتصفية
        </button>
      </div>

      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold border-b border-gray-100 dark:border-gray-700">
              <tr>
                <th class="p-4"># المعرّف</th>
                <th class="p-4">اسم السائق</th>
                <th class="p-4">الهاتف والبريد</th>
                <th class="p-4">رخصة القيادة</th>
                <th class="p-4">حالة الاعتماد</th>
                <th class="p-4">حالة التوفر</th>
                <th class="p-4">التقييم والرحلات</th>
                <th class="p-4 text-center">الإجراءات الإدارية</th>
              </tr>
            </thead>
            <tbody id="drivers-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب السائقين...</td></tr>
            </tbody>
          </table>
        </div>
        <div id="drivers-pagination" class="p-4 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-xs text-gray-500"></div>
      </div>
    </div>

    <!-- 2. تبويب مراجعة الوثائق -->
    <div id="docs-tab-content" class="hidden">
      <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 mb-6 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
        <div class="flex flex-wrap gap-3 items-center">
          <select id="docs-status-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع حالات الوثائق</option>
            <option value="pending">قيد المراجعة (Pending)</option>
            <option value="approved">معتمدة (Approved)</option>
            <option value="rejected">مرفوضة (Rejected)</option>
          </select>
          <select id="docs-type-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع أنواع الوثائق</option>
            <option value="driving_license">رخصة قيادة (driving_license)</option>
            <option value="identity_card">بطاقة هوية (identity_card)</option>
            <option value="car_registration">ملكية المركبة (car_registration)</option>
            <option value="insurance">وثيقة تأمين (insurance)</option>
          </select>
        </div>
        <button id="apply-docs-filter" class="px-4 py-2 bg-masari-blue text-white rounded-xl text-sm font-semibold hover:bg-blue-800 transition">
          تحديث الوثائق
        </button>
      </div>

      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">مركز فحص ومراجعة وثائق السائقين والمركبات</h3>
          <span class="text-xs text-amber-600 dark:text-amber-400 font-semibold">
            ⚠️ قيد chk_documents_rejection_reason يلزم إدخال سبب الرفض عند رفض أي وثيقة
          </span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-4"># الوثيقة</th>
                <th class="p-4">السائق</th>
                <th class="p-4">نوع الوثيقة</th>
                <th class="p-4">رقم الوثيقة / اللوحة</th>
                <th class="p-4">تاريخ الانتهاء</th>
                <th class="p-4">حالة المراجعة</th>
                <th class="p-4 text-center">القرار الإداري</th>
              </tr>
            </thead>
            <tbody id="docs-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب الوثائق...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3. تبويب أسطول المركبات -->
    <div id="vehicles-tab-content" class="hidden">
      <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 mb-6 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
        <div class="flex flex-wrap gap-3 items-center flex-1">
          <input type="text" id="vehicles-search-input" placeholder="بحث برقم اللوحة أو الموديل أو اسم السائق..."
            class="flex-1 min-w-[220px] px-4 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
          <select id="vehicles-category-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع الفئات</option>
            <option value="economy">اقتصادي (economy)</option>
            <option value="comfort">مريح (comfort)</option>
            <option value="family">عائلي (family)</option>
          </select>
          <select id="vehicles-status-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع الحالات</option>
            <option value="active">نشطة (active)</option>
            <option value="inactive">غير نشطة (inactive)</option>
            <option value="under_maintenance">صيانة (under_maintenance)</option>
            <option value="suspended">موقوفة (suspended)</option>
          </select>
        </div>
        <button id="apply-vehicles-filter" class="px-4 py-2 bg-masari-blue text-white rounded-xl text-sm font-semibold hover:bg-blue-800 transition">
          تصفية المركبات
        </button>
      </div>

      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-4"># المركبة</th>
                <th class="p-4">السائق المالك</th>
                <th class="p-4">رقم اللوحة</th>
                <th class="p-4">الماركة والموديل</th>
                <th class="p-4">سنة الصنع واللون</th>
                <th class="p-4">فئة الخدمة</th>
                <th class="p-4">الحالة التشغيلية</th>
                <th class="p-4 text-center">تعديل الحالة</th>
              </tr>
            </thead>
            <tbody id="vehicles-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب المركبات...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();

  setupDriverPageTabs();
  await loadDriversTable(1);
});

function setupDriverPageTabs() {
  const tabDrivers = document.getElementById('tab-drivers-btn');
  const tabDocs = document.getElementById('tab-docs-btn');
  const tabVehicles = document.getElementById('tab-vehicles-btn');

  const contentDrivers = document.getElementById('drivers-tab-content');
  const contentDocs = document.getElementById('docs-tab-content');
  const contentVehicles = document.getElementById('vehicles-tab-content');

  const setTabActive = (activeBtn, activeContent) => {
    [tabDrivers, tabDocs, tabVehicles].forEach((btn) => {
      if (btn)
        btn.className =
          'driver-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition';
    });
    if (activeBtn)
      activeBtn.className =
        'driver-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition';

    [contentDrivers, contentDocs, contentVehicles].forEach((c) => c?.classList.add('hidden'));
    activeContent?.classList.remove('hidden');
  };

  tabDrivers?.addEventListener('click', () => {
    setTabActive(tabDrivers, contentDrivers);
    loadDriversTable(1);
  });

  tabDocs?.addEventListener('click', () => {
    setTabActive(tabDocs, contentDocs);
    loadDocumentsTable();
  });

  tabVehicles?.addEventListener('click', () => {
    setTabActive(tabVehicles, contentVehicles);
    loadVehiclesTable();
  });

  document.getElementById('apply-drivers-filter')?.addEventListener('click', () => loadDriversTable(1));
  document.getElementById('apply-docs-filter')?.addEventListener('click', () => loadDocumentsTable());
  document.getElementById('apply-vehicles-filter')?.addEventListener('click', () => loadVehiclesTable());
}

window.loadDriversTable = async (page = 1) => {
  const tbody = document.getElementById('drivers-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب بيانات السائقين...</td></tr>`;

  const search = document.getElementById('drivers-search-input')?.value.trim() || '';
  const approval = document.getElementById('drivers-approval-filter')?.value || '';
  const availability = document.getElementById('drivers-availability-filter')?.value || '';

  const params = new URLSearchParams({ page: String(page), limit: '15' });
  if (approval) params.set('approval_status', approval);
  if (availability) params.set('availability_status', availability);
  if (search) params.set('search', search);

  try {
    const res = await API.get(`/admin/drivers?${params.toString()}`);
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر تحميل السائقين'}</td></tr>`;
      return;
    }

    const drivers = res.data;
    if (drivers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">لا يوجد سائقون يطابقون خيارات البحث</td></tr>`;
      return;
    }

    const canApprove = Auth.hasPermission('drivers.approve');
    const canSuspend = Auth.hasPermission('drivers.suspend');

    const approvalBadge = (st) => {
      switch (st) {
        case 'approved':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">معتمد (Approved)</span>';
        case 'pending':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">قيد المراجعة (Pending)</span>';
        case 'suspended':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">معلّق (Suspended)</span>';
        case 'rejected':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300">مرفوض (Rejected)</span>';
        default:
          return st;
      }
    };

    const availBadge = (av) => {
      switch (av) {
        case 'online':
          return '<span class="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400"><span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>متصل (Online)</span>';
        case 'on_trip':
          return '<span class="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400"><span class="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>في رحلة (On Trip)</span>';
        default:
          return '<span class="inline-flex items-center gap-1.5 text-xs text-gray-400"><span class="w-2 h-2 rounded-full bg-gray-400"></span>غير متصل (Offline)</span>';
      }
    };

    tbody.innerHTML = drivers
      .map((d) => {
        const driverId = d.user_id ?? d.driver_id;
        const avail = d.availability_status ?? d.availability;
        return `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue dark:text-masari-sky">#${driverId}</td>
        <td class="p-4 font-semibold text-gray-900 dark:text-white">${d.full_name || 'سائق'}</td>
        <td class="p-4 text-xs font-mono text-gray-500">${d.phone || '—'}<br>${d.email || ''}</td>
        <td class="p-4 text-xs font-mono">
          <span class="font-bold text-gray-800 dark:text-gray-200">${d.license_number || '—'}</span><br>
          <span class="text-gray-400">انتهاء: ${d.license_expiry ? String(d.license_expiry).slice(0, 10) : '—'}</span>
        </td>
        <td class="p-4">${approvalBadge(d.approval_status)}</td>
        <td class="p-4">${availBadge(avail)}</td>
        <td class="p-4">
          <span class="inline-flex items-center gap-1 text-amber-500 font-bold text-xs">
            ⭐ ${d.rating_avg !== null && d.rating_avg !== undefined ? Number(d.rating_avg).toFixed(2) : '5.00'}
            <span class="text-gray-400 font-normal">(${d.total_ratings || 0} تقييم | ${d.total_completed_rides || 0} رحلة)</span>
          </span>
        </td>
        <td class="p-4 text-center">
          <div class="flex flex-wrap items-center justify-center gap-1.5">
            <button onclick="viewDriverDetailsModal(${driverId})" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 transition">
              التفاصيل
            </button>
            ${
              canApprove && d.approval_status !== 'approved'
                ? `<button onclick="updateDriverApproval(${driverId}, 'approved')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition">اعتماد</button>`
                : ''
            }
            ${
              canApprove && d.approval_status === 'pending'
                ? `<button onclick="rejectDriverModal(${driverId})" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition">رفض</button>`
                : ''
            }
            ${
              canSuspend && d.approval_status !== 'suspended'
                ? `<button onclick="updateDriverApproval(${driverId}, 'suspended')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition">تعليق</button>`
                : ''
            }
          </div>
        </td>
      </tr>
    `;
      })
      .join('');

    const meta = res.meta?.pagination || res.meta || {};
    const pagDiv = document.getElementById('drivers-pagination');
    if (pagDiv && meta.total_pages) {
      pagDiv.innerHTML = `
        <span>عرض صفحة ${meta.page} من إجمالي ${meta.total_pages} (${meta.total} سائق)</span>
        <div class="flex gap-1">
          <button ${meta.page <= 1 ? 'disabled' : ''} onclick="loadDriversTable(${meta.page - 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">السابق</button>
          <button ${meta.page >= meta.total_pages ? 'disabled' : ''} onclick="loadDriversTable(${meta.page + 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">التالي</button>
        </div>
      `;
    }
  } catch (err) {
    console.error('خطأ أثناء جلب السائقين:', err);
  }
};

window.viewDriverDetailsModal = async (driverId) => {
  const res = await API.get(`/admin/drivers/${driverId}`);
  if (!res.success || !res.data) {
    Toast.error(res.error?.message || 'تعذر جلب ملف السائق التفصيلي');
    return;
  }
  const d = res.data;
  const loc = d.realtime_location;
  const bodyHtml = `
    <div class="space-y-4 text-sm text-right" dir="rtl">
      <div class="grid grid-cols-2 gap-3 p-3 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-gray-700">
        <div>
          <span class="text-xs text-gray-400 block">الاسم الكامل</span>
          <span class="font-bold">${d.full_name} (#${d.user_id})</span>
        </div>
        <div>
          <span class="text-xs text-gray-400 block">الهاتف / البريد</span>
          <span class="font-mono text-xs">${d.phone} | ${d.email || '—'}</span>
        </div>
        <div>
          <span class="text-xs text-gray-400 block">رخصة القيادة</span>
          <span class="font-mono text-xs font-bold">${d.license_number} (انتهاء: ${String(d.license_expiry).slice(0, 10)})</span>
        </div>
        <div>
          <span class="text-xs text-gray-400 block">الاعتماد والتوفر</span>
          <span class="font-bold text-masari-blue dark:text-masari-sky">${d.approval_status} / ${d.availability_status}</span>
        </div>
      </div>

      ${
        loc
          ? `<div class="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs">
               <strong>📍 الموقع اللحظي في إب:</strong> خط العرض ${loc.current_latitude}، خط الطول ${loc.current_longitude}
             </div>`
          : ''
      }

      <div>
        <h4 class="font-bold text-xs text-gray-500 mb-1.5">المركبات المرتبطة (${d.vehicles?.length || 0}):</h4>
        ${
          d.vehicles?.length
            ? d.vehicles
                .map(
                  (v) =>
                    `<div class="p-2 mb-1 rounded-lg bg-gray-50 dark:bg-slate-800 border text-xs flex justify-between">
                      <span><strong>${v.plate_number}</strong> — ${v.make} ${v.model} (${v.manufacture_year})</span>
                      <span class="font-bold">${v.category_name} | ${v.status}</span>
                    </div>`
                )
                .join('')
            : '<p class="text-xs text-gray-400">لا توجد مركبات مسجلة</p>'
        }
      </div>

      <div>
        <h4 class="font-bold text-xs text-gray-500 mb-1.5">الوثائق المرفوعة (${d.documents?.length || 0}):</h4>
        ${
          d.documents?.length
            ? d.documents
                .map(
                  (doc) =>
                    `<div class="p-2 mb-1 rounded-lg bg-gray-50 dark:bg-slate-800 border text-xs flex justify-between">
                      <span><strong>${doc.document_type}</strong> (${doc.document_number || '—'})</span>
                      <span class="font-bold">${doc.verification_status} ${doc.rejection_reason ? '— ' + doc.rejection_reason : ''}</span>
                    </div>`
                )
                .join('')
            : '<p class="text-xs text-gray-400">لا توجد وثائق مرفوعة</p>'
        }
      </div>
    </div>
  `;

  Modal.open({
    title: `الملف التفصيلي للسائق #${d.user_id} — ${d.full_name}`,
    body: bodyHtml,
    confirmText: 'إغلاق',
    onConfirm: () => Modal.close()
  });
};

window.updateDriverApproval = async (driverId, newStatus) => {
  const actionText =
    newStatus === 'approved' ? 'اعتماد وتفعيل' : newStatus === 'suspended' ? 'تعليق وإيقاف' : 'تحديث حالة';
  Modal.confirm({
    title: `${actionText} السائق #${driverId}`,
    message: `هل أنت متأكد من ${actionText} هذا السائق؟ ${
      newStatus === 'suspended'
        ? 'وفق القيد chk_drivers_online_requires_approval سيتم تحويل السائق تلقائياً إلى Offline وتوثيق العملية في admin_audit_logs.'
        : ''
    }`,
    danger: newStatus === 'suspended',
    confirmText: 'تأكيد الإجراء',
    onConfirm: async () => {
      const res = await API.patch(`/admin/drivers/${driverId}/approval`, {
        approval_status: newStatus
      });
      if (res.success) {
        Toast.success(`تم ${actionText} السائق بنجاح (التوفر الحالي: ${res.data?.availability_status || 'offline'})`);
        loadDriversTable(1);
      } else {
        Toast.error(res.error?.message || 'فشلت العملية');
      }
    }
  });
};

window.rejectDriverModal = (driverId) => {
  Modal.form({
    title: `رفض اعتماد السائق #${driverId}`,
    submitText: 'تأكيد رفض الاعتماد',
    fields: [
      {
        name: 'reason',
        label: 'سبب رفض اعتماد السائق (إلزامي)',
        type: 'textarea',
        required: true,
        placeholder: 'مثلاً: عدم استيفاء شروط الفحص الفني أو عدم تطابق الرخصة...'
      }
    ],
    onSubmit: async (data) => {
      if (!data.reason || !data.reason.trim()) {
        Toast.warning('يرجى إدخال سبب رفض السائق');
        return;
      }
      const res = await API.patch(`/admin/drivers/${driverId}/approval`, {
        approval_status: 'rejected',
        reason: data.reason.trim()
      });
      if (res.success) {
        Toast.success('تم رفض اعتماد السائق وتوثيق السبب في سجل التدقيق');
        loadDriversTable(1);
      } else {
        Toast.error(res.error?.message || 'فشل رفض الاعتماد');
      }
    }
  });
};

async function loadDocumentsTable() {
  const tbody = document.getElementById('docs-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب وثائق السائقين...</td></tr>`;

  const statusFilter = document.getElementById('docs-status-filter')?.value || '';
  const typeFilter = document.getElementById('docs-type-filter')?.value || '';
  const params = new URLSearchParams({ limit: '50' });
  if (statusFilter) params.set('verification_status', statusFilter);
  if (typeFilter) params.set('document_type', typeFilter);

  try {
    const res = await API.get(`/admin/documents?${params.toString()}`);
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب الوثائق'}</td></tr>`;
      return;
    }

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">لا توجد وثائق مطابقة للفلتر المحدد</td></tr>`;
      return;
    }

    const canReview = Auth.hasPermission('documents.review');

    const typeLabels = {
      driving_license: 'رخصة قيادة (driving_license)',
      identity_card: 'بطاقة هوية شخصية (identity_card)',
      car_registration: 'ملكية المركبة (car_registration)',
      insurance: 'وثيقة تأمين (insurance)'
    };

    const statusBadge = (s, reason) => {
      if (s === 'approved')
        return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">معتمدة (Approved)</span>';
      if (s === 'rejected')
        return `<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300" title="${reason || ''}">مرفوضة: ${reason || ''}</span>`;
      return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">قيد المراجعة (Pending)</span>';
    };

    tbody.innerHTML = res.data
      .map((doc) => {
        const verStatus = doc.verification_status ?? doc.status;
        return `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue">#${doc.document_id}</td>
        <td class="p-4 font-semibold">${doc.driver_name || 'سائق #' + doc.driver_id}<br><span class="text-xs font-mono text-gray-400">${doc.driver_phone || ''}</span></td>
        <td class="p-4">${typeLabels[doc.document_type] || doc.document_type}</td>
        <td class="p-4 font-mono text-xs">${doc.document_number || '—'}${doc.plate_number ? `<br><span class="text-masari-sky">لوحة: ${doc.plate_number}</span>` : ''}</td>
        <td class="p-4 text-xs font-mono">${doc.expiry_date ? String(doc.expiry_date).slice(0, 10) : 'غير محدد'}</td>
        <td class="p-4">${statusBadge(verStatus, doc.rejection_reason)}</td>
        <td class="p-4 text-center">
          ${
            canReview
              ? `<div class="flex items-center justify-center gap-2">
                  <button onclick="reviewDocumentModal(${doc.document_id}, 'approved')" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold">قبول</button>
                  <button onclick="reviewDocumentModal(${doc.document_id}, 'rejected')" class="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold">رفض</button>
                </div>`
              : '<span class="text-xs text-gray-400">عرض فقط</span>'
          }
        </td>
      </tr>
    `;
      })
      .join('');
  } catch (err) {
    console.error('خطأ بجلب الوثائق:', err);
  }
}

window.reviewDocumentModal = (docId, decision) => {
  if (decision === 'approved') {
    Modal.confirm({
      title: `اعتماد الوثيقة #${docId}`,
      message: 'هل تحققت من صحة وسريان الوثيقة وتريد اعتمادها رسمياً في النظام؟',
      confirmText: 'اعتماد الوثيقة',
      onConfirm: async () => {
        const res = await API.patch(`/admin/documents/${docId}/review`, {
          verification_status: 'approved'
        });
        if (res.success) {
          Toast.success('تم اعتماد الوثيقة بنجاح وتوثيق المراجعة في سجل التدقيق');
          loadDocumentsTable();
        } else {
          Toast.error(res.error?.message || 'فشل الاعتماد');
        }
      }
    });
  } else {
    Modal.form({
      title: `رفض الوثيقة #${docId} (chk_documents_rejection_reason)`,
      submitText: 'تأكيد الرفض',
      fields: [
        {
          name: 'rejection_reason',
          label: 'سبب الرفض الإلزامي (وفق قيد chk_documents_rejection_reason)',
          type: 'textarea',
          required: true,
          placeholder: 'مثلاً: صورة الرخصة غير واضحة أو تاريخ الصلاحية منتهٍ...'
        }
      ],
      onSubmit: async (data) => {
        if (!data.rejection_reason || data.rejection_reason.trim().length === 0) {
          Toast.warning('يجب كتابة سبب الرفض احتراماً لقيد قاعدة البيانات');
          return;
        }
        const res = await API.patch(`/admin/documents/${docId}/review`, {
          verification_status: 'rejected',
          rejection_reason: data.rejection_reason.trim()
        });
        if (res.success) {
          Toast.success('تم تسجيل رفض الوثيقة مع سبب الرفض بنجاح');
          loadDocumentsTable();
        } else {
          Toast.error(res.error?.message || 'فشل تسجيل الرفض');
        }
      }
    });
  }
};

async function loadVehiclesTable() {
  const tbody = document.getElementById('vehicles-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب المركبات...</td></tr>`;

  const search = document.getElementById('vehicles-search-input')?.value.trim() || '';
  const cat = document.getElementById('vehicles-category-filter')?.value || '';
  const st = document.getElementById('vehicles-status-filter')?.value || '';

  const params = new URLSearchParams({ limit: '50' });
  if (search) params.set('search', search);
  if (cat) params.set('category_code', cat);
  if (st) params.set('status', st);

  try {
    const res = await API.get(`/admin/vehicles?${params.toString()}`);
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب المركبات'}</td></tr>`;
      return;
    }

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">لا توجد مركبات مطابقة للفلتر</td></tr>`;
      return;
    }

    const canManageVehicles = Auth.hasPermission('vehicles.manage');

    tbody.innerHTML = res.data
      .map(
        (v) => `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue">#${v.vehicle_id}</td>
        <td class="p-4 font-semibold">${v.driver_name || 'سائق #' + v.driver_id}<br><span class="text-xs font-mono text-gray-400">${v.driver_phone || ''}</span></td>
        <td class="p-4 font-mono font-bold text-masari-blue dark:text-masari-sky">${v.plate_number || '—'}</td>
        <td class="p-4">${v.make || ''} ${v.model || ''}</td>
        <td class="p-4 text-xs">${v.manufacture_year || v.year || '—'} — ${v.color || ''} (${v.capacity || 4} مقاعد)</td>
        <td class="p-4"><span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">${v.category_name || v.category_code}</span></td>
        <td class="p-4">
          <span class="px-2.5 py-1 rounded-full text-xs font-semibold ${
            v.status === 'active'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              : v.status === 'under_maintenance'
                ? 'bg-amber-100 text-amber-700'
                : 'bg-rose-100 text-rose-700'
          }">
            ${v.status === 'active' ? 'نشطة (active)' : v.status === 'under_maintenance' ? 'صيانة (under_maintenance)' : v.status}
          </span>
        </td>
        <td class="p-4 text-center">
          ${
            canManageVehicles
               ? `<select data-vehicle-status="${v.vehicle_id}" class="text-xs p-1.5 border rounded-lg bg-gray-50 dark:bg-masari-dark">
                  <option value="active" ${v.status === 'active' ? 'selected' : ''}>نشطة (active)</option>
                  <option value="inactive" ${v.status === 'inactive' ? 'selected' : ''}>معطلة (inactive)</option>
                  <option value="under_maintenance" ${v.status === 'under_maintenance' ? 'selected' : ''}>صيانة (under_maintenance)</option>
                  <option value="suspended" ${v.status === 'suspended' ? 'selected' : ''}>موقوفة (suspended)</option>
                 </select><button type="button" data-vehicle-edit="${v.vehicle_id}" class="block mt-2 text-xs text-blue-700">تعديل البيانات</button>`
              : '<span class="text-xs text-gray-400">عرض فقط</span>'
          }
        </td>
      </tr>
    `
      )
      .join('');
    tbody.querySelectorAll('[data-vehicle-status]').forEach(el => el.addEventListener('change', () =>
      updateVehicleStatus(Number(el.dataset.vehicleStatus), el.value)));
    tbody.querySelectorAll('[data-vehicle-edit]').forEach(el => el.addEventListener('click', () => {
      const vehicle = res.data.find(v => Number(v.vehicle_id) === Number(el.dataset.vehicleEdit));
      if (!vehicle) return;
      Modal.form({ title: `تعديل مركبة #${vehicle.vehicle_id}`, fields: [
        { name: 'plate_number', label: 'رقم اللوحة', value: vehicle.plate_number, required: true },
        { name: 'make', label: 'الماركة', value: vehicle.make, required: true },
        { name: 'model', label: 'الطراز', value: vehicle.model, required: true },
        { name: 'manufacture_year', label: 'سنة الصنع', type: 'number', value: vehicle.manufacture_year, required: true },
        { name: 'color', label: 'اللون', value: vehicle.color, required: true },
        { name: 'capacity', label: 'السعة', type: 'number', value: vehicle.capacity, required: true }
      ], onSubmit: async data => {
        const r = await API.patch(`/admin/vehicles/${vehicle.vehicle_id}`, {
          ...data, manufacture_year: Number(data.manufacture_year), capacity: Number(data.capacity)
        });
        if (!r.success) { Toast.error(r.error?.message || 'فشل التعديل'); return false; }
        Toast.success('تم تحديث بيانات المركبة وسجل التدقيق');
        loadVehiclesTable();
      } });
    }));
  } catch (err) {
    console.error('خطأ بجلب المركبات:', err);
  }
}

window.updateVehicleStatus = async (vehicleId, newStatus) => {
  const res = await API.patch(`/admin/vehicles/${vehicleId}/status`, { status: newStatus });
  if (res.success) {
    Toast.success(`تم تحديث حالة المركبة #${vehicleId} إلى ${newStatus} وتوثيقها في سجل التدقيق`);
    loadVehiclesTable();
  } else {
    Toast.error(res.error?.message || 'فشل تحديث حالة المركبة');
    loadVehiclesTable();
  }
};
