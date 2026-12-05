/**
 * rides.js — القسم الثالث: مراقبة الرحلات وطلبات النقل (Rides & Requests Lifecycle — Batch 6)
 */
Router.register('rides', async (container) => {
  container.innerHTML = `
    <div class="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-masari-blue dark:text-masari-sky flex items-center gap-2">
          <i data-lucide="route" class="w-7 h-7"></i>
          مراقبة الرحلات ودورة حياة طلبات النقل
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          متابعة مراحل آلة الحالة (State Machine)، نقاط التتبع الجغرافية (ride_tracking)، والإلغاء الإداري الطارئ
        </p>
      </div>
      <button id="refresh-rides-btn" class="px-4 py-2 bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 transition text-sm flex items-center gap-2 shadow-sm">
        <i data-lucide="refresh-cw" class="w-4 h-4"></i>
        تحديث القائمة
      </button>
    </div>

    <!-- فلاتر البحث -->
    <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 mb-6 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
      <div class="flex flex-wrap gap-3 items-center flex-1">
        <select id="rides-status-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
          <option value="">جميع الحالات (All Statuses)</option>
          <option value="accepted">مقبولة (Accepted)</option>
          <option value="arriving">في الطريق للراكب (Arriving)</option>
          <option value="in_progress">جارية على الطريق (In Progress)</option>
          <option value="completed">مكتملة (Completed)</option>
          <option value="cancelled">ملغاة (Cancelled)</option>
        </select>
        <input type="number" id="rides-driver-filter" placeholder="معرّف السائق (Driver ID)..." class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none w-44">
        <input type="number" id="rides-passenger-filter" placeholder="معرّف الراكب (Passenger ID)..." class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none w-44">
      </div>
      <button id="apply-rides-filter" class="px-4 py-2 bg-masari-blue text-white rounded-xl text-sm font-semibold hover:bg-blue-800 transition flex items-center gap-1.5">
        <i data-lucide="filter" class="w-4 h-4"></i>
        تطبيق الفلترة
      </button>
    </div>

    <!-- جدول الرحلات الشامل -->
    <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-right text-sm">
          <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold border-b border-gray-100 dark:border-gray-700">
            <tr>
              <th class="p-4"># الرحلة</th>
              <th class="p-4">الراكب</th>
              <th class="p-4">السائق والمركبة</th>
              <th class="p-4">المسار (انطلاق ← وصول)</th>
              <th class="p-4">الحالة الحالية</th>
              <th class="p-4">الأجرة المقدرة</th>
              <th class="p-4">الأجرة النهائية</th>
              <th class="p-4 text-center">الإجراءات</th>
            </tr>
          </thead>
          <tbody id="rides-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
            <tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب سجل الرحلات...</td></tr>
          </tbody>
        </table>
      </div>
      <div id="rides-pagination" class="p-4 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-xs text-gray-500"></div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();

  await loadRidesTable(1);

  document.getElementById('apply-rides-filter')?.addEventListener('click', () => loadRidesTable(1));
  document.getElementById('refresh-rides-btn')?.addEventListener('click', () => {
    loadRidesTable(1);
    Toast.success('تم تحديث قائمة الرحلات');
  });
});

window.loadRidesTable = async (page = 1) => {
  const tbody = document.getElementById('rides-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب الرحلات...</td></tr>`;

  const status = document.getElementById('rides-status-filter')?.value || '';
  const driverId = document.getElementById('rides-driver-filter')?.value.trim() || '';
  const passengerId = document.getElementById('rides-passenger-filter')?.value.trim() || '';

  const params = new URLSearchParams({ page: String(page), limit: '15' });
  if (status) params.set('status', status);
  if (driverId) params.set('driver_id', driverId);
  if (passengerId) params.set('passenger_id', passengerId);

  try {
    const res = await API.get(`/admin/rides?${params.toString()}`);
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر تحميل الرحلات'}</td></tr>`;
      return;
    }

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">لا توجد رحلات مطابقة للبحث</td></tr>`;
      return;
    }

    const canManageRides = Auth.hasPermission('rides.manage');

    const statusBadge = (st) => {
      switch (st) {
        case 'completed':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">مكتملة (completed)</span>';
        case 'in_progress':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">جارية (in_progress)</span>';
        case 'arriving':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">في الطريق (arriving)</span>';
        case 'accepted':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300">مقبولة (accepted)</span>';
        case 'cancelled':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">ملغاة (cancelled)</span>';
        default:
          return st;
      }
    };

    tbody.innerHTML = res.data
      .map(
        (r) => `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue dark:text-masari-sky">#${r.ride_id}</td>
        <td class="p-4 font-semibold">${r.passenger_name || 'راكب #' + r.passenger_id}<br><span class="text-xs font-mono text-gray-400">${r.passenger_phone || ''}</span></td>
        <td class="p-4">${r.driver_name || 'سائق #' + r.driver_id}<br><span class="text-xs font-mono text-masari-sky">${r.plate_number || '—'} (${r.category_name || ''})</span></td>
        <td class="p-4 text-xs max-w-[220px]">
          <div class="truncate" title="${r.pickup_address || ''}">🟢 ${r.pickup_address || 'نقطة انطلاق'}</div>
          <div class="truncate text-gray-500 mt-0.5" title="${r.dropoff_address || ''}">🏁 ${r.dropoff_address || 'نقطة وصول'}</div>
        </td>
        <td class="p-4">${statusBadge(r.ride_status)}</td>
        <td class="p-4 text-xs font-mono">${r.estimated_fare ? Number(r.estimated_fare).toLocaleString('ar-YE') + ' ريال' : '—'}</td>
        <td class="p-4 font-bold text-emerald-600 dark:text-emerald-400 font-mono">${r.final_fare ? Number(r.final_fare).toLocaleString('ar-YE') + ' ريال' : 'قيد الرحلة'}</td>
        <td class="p-4 text-center">
          <div class="flex items-center justify-center gap-1.5">
            <button onclick="viewRideDetails(${r.ride_id})" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 transition">
              الفحص التفصيلي
            </button>
            ${
              canManageRides && ['accepted', 'arriving', 'in_progress'].includes(r.ride_status)
                ? `<button onclick="forceCancelRideModal(${r.ride_id})" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition">إلغاء قسري</button>`
                : ''
            }
          </div>
        </td>
      </tr>
    `
      )
      .join('');

    const meta = res.meta?.pagination || res.meta || {};
    const pagDiv = document.getElementById('rides-pagination');
    if (pagDiv && meta.total_pages) {
      pagDiv.innerHTML = `
        <span>عرض صفحة ${meta.page} من إجمالي ${meta.total_pages} (${meta.total} رحلة)</span>
        <div class="flex gap-1">
          <button ${meta.page <= 1 ? 'disabled' : ''} onclick="loadRidesTable(${meta.page - 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">السابق</button>
          <button ${meta.page >= meta.total_pages ? 'disabled' : ''} onclick="loadRidesTable(${meta.page + 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">التالي</button>
        </div>
      `;
    }
  } catch (err) {
    console.error('خطأ بجلب الرحلات:', err);
  }
};

window.viewRideDetails = async (rideId) => {
  try {
    const res = await API.get(`/rides/${rideId}`);
    if (!res.success || !res.data) {
      Toast.error(res.error?.message || 'تعذر جلب تفاصيل الرحلة');
      return;
    }

    const r = res.data;
    const loyaltyPoints = r.loyalty_earned?.points ?? r.loyalty_points_earned ?? 0;
    const trackingPoints = Array.isArray(r.tracking_points) ? r.tracking_points : [];

    const bodyHtml = `
      <div class="space-y-4 text-sm font-sans text-right" dir="rtl">
        <!-- معلومات الأطراف -->
        <div class="grid grid-cols-2 gap-3 bg-gray-50 dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-gray-700">
          <div>
            <span class="text-xs text-gray-400 block">الراكب</span>
            <span class="font-bold text-gray-800 dark:text-gray-100">${r.passenger_name || 'راكب #' + r.passenger_id}</span>
            <span class="text-xs block">طلب الحجز #${r.request_id}</span>
          </div>
          <div>
            <span class="text-xs text-gray-400 block">السائق والمركبة</span>
            <span class="font-bold text-gray-800 dark:text-gray-100">${r.driver_name || 'سائق #' + r.driver_id}</span>
            <span class="text-xs font-mono text-masari-sky block">${r.plate_number || ''} — ${r.vehicle_make || ''} ${r.vehicle_model || ''} (${r.category_name || ''})</span>
          </div>
        </div>

        <!-- نقاط الانطلاق والوصول -->
        <div class="p-3 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-100 dark:border-gray-700 text-xs space-y-1">
          <div><strong>نقطة الالتقاط المحفوظة (ليست موقع الراكب الحي):</strong> ${r.pickup_address || ''} (${r.pickup_latitude}, ${r.pickup_longitude})</div>
          <div><strong>آخر موقع للمركبة من تتبّع هذه الرحلة:</strong> ${trackingPoints.length ? `(${trackingPoints[0].latitude}, ${trackingPoints[0].longitude}) — ${new Date(trackingPoints[0].recorded_at).toLocaleString('ar-YE')}` : 'لم يرد رصد لهذه الرحلة'}</div>
          <div><strong>🏁 نقطة الوصول:</strong> ${r.dropoff_address || ''} (${r.dropoff_latitude}, ${r.dropoff_longitude})</div>
        </div>

        <!-- الخط الزمني للرحلة -->
        <div>
          <h4 class="font-bold text-xs text-gray-500 mb-2">الخط الزمني لمراحل الرحلة (State Machine)</h4>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div class="p-2 rounded bg-gray-50 dark:bg-slate-800 border">
              <span class="text-gray-400 block">1. القبول (accepted_at)</span>
              <span class="font-semibold">${r.accepted_at ? new Date(r.accepted_at).toLocaleTimeString('ar-YE') : '—'}</span>
            </div>
            <div class="p-2 rounded bg-gray-50 dark:bg-slate-800 border">
              <span class="text-gray-400 block">2. الوصول (arrived_at)</span>
              <span class="font-semibold">${r.arrived_at ? new Date(r.arrived_at).toLocaleTimeString('ar-YE') : '—'}</span>
            </div>
            <div class="p-2 rounded bg-gray-50 dark:bg-slate-800 border">
              <span class="text-gray-400 block">3. الانطلاق (started_at)</span>
              <span class="font-semibold">${r.started_at ? new Date(r.started_at).toLocaleTimeString('ar-YE') : '—'}</span>
            </div>
            <div class="p-2 rounded bg-gray-50 dark:bg-slate-800 border">
              <span class="text-gray-400 block">4. الإنهاء / الإلغاء</span>
              <span class="font-semibold text-emerald-600">${
                r.completed_at
                  ? new Date(r.completed_at).toLocaleTimeString('ar-YE')
                  : r.cancelled_at
                    ? 'ملغاة (' + new Date(r.cancelled_at).toLocaleTimeString('ar-YE') + ')'
                    : 'جارية'
              }</span>
            </div>
          </div>
        </div>

        <!-- مقارنة الأجرة المقدرة مقابل النهائية ونقاط الولاء -->
        <div class="grid grid-cols-3 gap-3 bg-blue-50 dark:bg-blue-950/40 p-3 rounded-xl border border-blue-100 dark:border-blue-900">
          <div>
            <span class="text-xs text-gray-500 block">الأجرة المقدرة مقابل النهائية</span>
            <span class="font-bold text-sm text-masari-blue dark:text-masari-sky">
              ${Number(r.estimated_fare || 0).toLocaleString('ar-YE')} ← ${r.final_fare ? Number(r.final_fare).toLocaleString('ar-YE') + ' ريال' : 'قيد الرحلة'}
            </span>
          </div>
          <div>
            <span class="text-xs text-gray-500 block">المسافة (مقدرة / فعلية)</span>
            <span class="font-bold text-sm text-gray-800 dark:text-gray-100">
              ${Number(r.estimated_distance_km || 0).toFixed(2)} / ${r.actual_distance_km ? Number(r.actual_distance_km).toFixed(2) + ' كم' : '—'}
            </span>
          </div>
          <div>
            <span class="text-xs text-gray-500 block">نقاط الولاء المكتسبة</span>
            <span class="font-bold text-base text-amber-500">🌟 +${loyaltyPoints} نقطة</span>
          </div>
        </div>

        <!-- نقاط التتبع المسجلة في ride_tracking -->
        <div>
          <h4 class="font-bold text-xs text-gray-500 mb-1.5">نقاط المسار المسجلة في ride_tracking (${trackingPoints.length} نقطة):</h4>
          ${
            trackingPoints.length > 0
              ? `<div class="max-h-32 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 divide-y text-xs font-mono p-2 bg-gray-50 dark:bg-slate-900">
                  ${trackingPoints
                    .map(
                      (pt) =>
                        `<div class="py-1 flex justify-between">
                          <span>📍 (${pt.latitude}, ${pt.longitude})</span>
                           <span>سرعة: ${pt.speed_kmh ?? '—'} كم/س | ${pt.recorded_at ? new Date(pt.recorded_at).toLocaleTimeString('ar-YE') : ''}</span>
                        </div>`
                    )
                    .join('')}
                </div>`
              : '<p class="text-xs text-gray-400">لا توجد نقاط تتبع مسجلة لهذه الرحلة بعد</p>'
          }
        </div>

        ${
          r.cancellation_reason
            ? `<div class="p-3 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                <strong>سبب الإلغاء (الطرف الملغي: ${r.cancelled_by || 'admin'}):</strong> ${r.cancellation_reason}
              </div>`
            : ''
        }
      </div>
    `;

    Modal.open({
      title: `الفحص التفصيلي للرحلة #${r.ride_id} (${r.ride_status})`,
      body: bodyHtml,
      confirmText: 'إغلاق النافذة',
      onConfirm: () => Modal.close()
    });
  } catch (err) {
    console.error('خطأ بجلب تفاصيل الرحلة:', err);
  }
};

window.forceCancelRideModal = (rideId) => {
  Modal.form({
    title: `الإلغاء الإداري القسري للرحلة #${rideId} (ADMIN_CANCEL_RIDE)`,
    submitText: 'تأكيد الإلغاء القسري',
    fields: [
      {
        name: 'cancellation_reason',
        label: 'سبب الإلغاء الإلزامي (سيُحرر السائق إلى Online ويوثق في admin_audit_logs)',
        type: 'textarea',
        required: true,
        placeholder: 'مثلاً: بلاغ طوارئ أو تعطل المركبة أثناء الرحلة...'
      }
    ],
    onSubmit: async (data) => {
      if (!data.cancellation_reason || data.cancellation_reason.trim().length < 2) {
        Toast.warning('يرجى إدخال سبب الإلغاء الإداري (حرفان على الأقل)');
        return;
      }
      const res = await API.patch(`/admin/rides/${rideId}/cancel`, {
        cancellation_reason: data.cancellation_reason.trim()
      });
      if (res.success) {
        Toast.success(
          `تم إلغاء الرحلة #${rideId} إدارياً وإعادة السائق إلى حالة Online وتوثيق ADMIN_CANCEL_RIDE`
        );
        loadRidesTable(1);
      } else {
        Toast.error(res.error?.message || 'فشل الإلغاء الإداري');
      }
    }
  });
};
