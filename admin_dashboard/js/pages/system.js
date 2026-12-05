/**
 * system.js — القسم السابع: برنامج الولاء، مركز الإشعارات، إعدادات النظام، وسجل التدقيق (Batches 3 & 8)
 */
Router.register('system', async (container) => {
  const canManageLoyalty = Auth.hasPermission('loyalty.manage');
  const canSendNotifs = Auth.hasPermission('notifications.send');
  const canManageSettings = Auth.hasPermission('settings.manage');

  container.innerHTML = `
    <div class="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-masari-blue dark:text-masari-sky flex items-center gap-2">
          <i data-lucide="settings" class="w-7 h-7"></i>
          برنامج الولاء، مركز الإشعارات، إعدادات النظام، وسجل التدقيق
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          مكافآت وحركات الولاء (fn_redeem_reward)، البث اللحظي للإشعارات، إعدادات النظام الـ 6، وسجل التدقيق الجنائي (admin_audit_logs)
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button id="tab-loyalty-btn" class="system-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition">
          برنامج الولاء
        </button>
        <button id="tab-notifs-btn" class="system-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          بث الإشعارات الفورية
        </button>
        <button id="tab-settings-btn" class="system-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          إعدادات النظام (6)
        </button>
        <button id="tab-audit-btn" class="system-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          سجل التدقيق الجنائي
        </button>
      </div>
    </div>

    <!-- 1. تبويب برنامج الولاء والمكافآت -->
    <div id="system-loyalty-tab-content">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-7 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
            <div>
              <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">كتالوج مكافآت برنامج الولاء (loyalty_rewards)</h3>
              <p class="text-xs text-gray-500">يتم استبدال النقاط ذرياً عبر دالة PostgreSQL fn_redeem_reward</p>
            </div>
            ${
              canManageLoyalty
                ? `<button onclick="openAddRewardModal()" class="px-3.5 py-2 bg-masari-blue hover:bg-blue-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    إضافة مكافأة جديدة
                  </button>`
                : ''
            }
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-right text-sm">
              <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold border-b">
                <tr>
                  <th class="p-3.5">#</th>
                  <th class="p-3.5">عنوان المكافأة (title)</th>
                  <th class="p-3.5">النقاط المطلوبة</th>
                  <th class="p-3.5">قيمة الخصم (YER)</th>
                  <th class="p-3.5">مرات الاستبدال</th>
                  <th class="p-3.5">الحالة</th>
                  <th class="p-3.5 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody id="loyalty-rewards-body" class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr><td colspan="7" class="p-6 text-center text-gray-400">جارٍ جلب المكافآت...</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="lg:col-span-5 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
            <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">سجل حركات الولاء (loyalty_transactions)</h3>
            <select id="loyalty-tx-filter" class="text-xs px-2.5 py-1.5 border rounded-lg bg-gray-50 dark:bg-masari-dark">
              <option value="">كل الحركات</option>
              <option value="earned">مكتسبة (earned)</option>
              <option value="redeemed">مستبدلة (redeemed)</option>
            </select>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-right text-xs">
              <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 font-semibold border-b">
                <tr>
                  <th class="p-3">#</th>
                  <th class="p-3">الراكب</th>
                  <th class="p-3">النقاط والرصيد</th>
                  <th class="p-3">الوصف والتاريخ</th>
                </tr>
              </thead>
              <tbody id="loyalty-transactions-body" class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr><td colspan="4" class="p-6 text-center text-gray-400">جارٍ جلب الحركات...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. تبويب بث الإشعارات الفورية -->
    <div id="system-notifs-tab-content" class="hidden">
      <div class="max-w-2xl mx-auto bg-white dark:bg-masari-gray rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-gray-700">
        <h3 class="font-bold text-lg text-gray-800 dark:text-gray-100 mb-4 flex items-center gap-2">
          <i data-lucide="send" class="w-5 h-5 text-masari-sky"></i>
          بث الإشعارات الفورية عبر Socket.IO وقاعدة البيانات (POST /api/v1/admin/notifications)
        </h3>
        <form id="broadcast-notification-form" class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1">نطاق الاستهداف</label>
            <select id="notif-target-type" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
              <option value="broadcast">تعميم للجميع (broadcast: true)</option>
              <option value="role">لدور كامل محدد (role_code)</option>
              <option value="user">لمستخدم محدد بالمعرّف (user_id)</option>
            </select>
          </div>

          <div id="notif-role-container" class="hidden">
            <label class="block text-xs font-semibold text-gray-500 mb-1">الدور المستهدف (role_code)</label>
            <select id="notif-role-code" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
              <option value="passenger">جميع الركاب (passenger)</option>
              <option value="driver">جميع السائقين (driver)</option>
              <option value="super_admin">المديرون العامون (super_admin)</option>
              <option value="users_manager">مديرو المستخدمين (users_manager)</option>
              <option value="drivers_manager">مديرو السائقين (drivers_manager)</option>
              <option value="rides_manager">مديرو الرحلات (rides_manager)</option>
              <option value="reports_viewer">مستعرضو التقارير (reports_viewer)</option>
            </select>
          </div>

          <div id="notif-user-container" class="hidden">
            <label class="block text-xs font-semibold text-gray-500 mb-1">معرّف المستخدم المستهدف (user_id)</label>
            <input type="number" id="notif-user-id" placeholder="مثلاً: 5" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark font-mono">
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1">نوع الإشعار (NOTIFICATION_TYPE)</label>
            <select id="notif-type" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
              <option value="system_alert">تنبيه نظام عام (system_alert)</option>
              <option value="promotional">عرض ترويجي / مكافأة ولاء (promotional)</option>
              <option value="trip_update">تحديث رحلة (trip_update)</option>
              <option value="sos_alert">تنبيه طوارئ عاجل (sos_alert)</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1">عنوان الإشعار (title)</label>
            <input type="text" id="notif-title" required placeholder="مثلاً: عرض خاص لركاب مساري في مدينة إب" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1">نص الرسالة (message)</label>
            <textarea id="notif-message" rows="3" required placeholder="اكتب تفاصيل الرسالة هنا..." class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark"></textarea>
          </div>

          <button type="submit" ${!canSendNotifs ? 'disabled' : ''} class="w-full py-3 bg-masari-blue hover:bg-blue-800 text-white font-semibold rounded-xl text-sm transition disabled:opacity-40">
            إرسال وبث الإشعار الآن
          </button>
        </form>
      </div>
    </div>

    <!-- 3. تبويب إعدادات النظام العامة الـ 6 -->
    <div id="system-settings-tab-content" class="hidden">
      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">إعدادات النظام العامة الـ 6 (system_settings)</h3>
          <p class="text-xs text-gray-500 mt-1">يتم ضبط updated_at = now() و updated_by صراحةً وتوثيق التعديل في admin_audit_logs</p>
        </div>
        <div class="p-6 space-y-4" id="settings-items-container">
          <div class="text-center text-gray-400 py-8">جارٍ جلب إعدادات النظام...</div>
        </div>
      </div>
    </div>

    <!-- 4. تبويب مستعرض سجل التدقيق الجنائي غير القابل للتعديل -->
    <div id="system-audit-tab-content" class="hidden">
      <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 mb-6 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
        <div class="flex flex-wrap gap-3 items-center flex-1">
          <input type="text" id="audit-action-filter" placeholder="فلترة بنوع العملية (مثل: UPDATE_SYSTEM_SETTING)..."
            class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-xs font-mono outline-none min-w-[240px]">
          <select id="audit-table-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-xs outline-none">
            <option value="">جميع الجداول المستهدفة (target_table)</option>
            <option value="users">users</option>
            <option value="user_roles">user_roles</option>
            <option value="drivers">drivers</option>
            <option value="driver_documents">driver_documents</option>
            <option value="vehicles">vehicles</option>
            <option value="vehicle_categories">vehicle_categories</option>
            <option value="pricing_rules">pricing_rules</option>
            <option value="locations">locations</option>
            <option value="rides">rides</option>
            <option value="complaints">complaints</option>
            <option value="lost_items">lost_items</option>
            <option value="sos_alerts">sos_alerts</option>
            <option value="loyalty_rewards">loyalty_rewards</option>
            <option value="notifications">notifications</option>
            <option value="system_settings">system_settings</option>
          </select>
          <input type="number" id="audit-admin-filter" placeholder="معرّف المشرف (admin_id)..."
            class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-xs outline-none w-40">
        </div>
        <button id="apply-audit-filter" class="px-4 py-2 bg-masari-blue text-white rounded-xl text-xs font-semibold hover:bg-blue-800 transition flex items-center gap-1.5">
          <i data-lucide="filter" class="w-4 h-4"></i>
          تصفية السجل
        </button>
      </div>

      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
          <div>
            <h3 class="font-bold text-base text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <i data-lucide="shield-check" class="w-5 h-5 text-emerald-500"></i>
              سجل التدقيق الجنائي غير القابل للتعديل (admin_audit_logs)
            </h3>
            <p class="text-xs text-gray-500">محمي بمشغل PostgreSQL trg_audit_block_update الذي يمنع UPDATE و DELETE نهائياً</p>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 font-semibold border-b">
              <tr>
                <th class="p-3.5"># السجل</th>
                <th class="p-3.5">المشرف المنفّذ</th>
                <th class="p-3.5">نوع العملية (action_type)</th>
                <th class="p-3.5">الجدول المستهدف</th>
                <th class="p-3.5">معرّف السجل (target_id)</th>
                <th class="p-3.5">عنوان IP</th>
                <th class="p-3.5">التوقيت</th>
                <th class="p-3.5 text-center">مقارنة JSONB Diff</th>
              </tr>
            </thead>
            <tbody id="audit-logs-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب سجلات التدقيق...</td></tr>
            </tbody>
          </table>
        </div>
        <div id="audit-pagination" class="p-4 border-t flex items-center justify-between text-xs text-gray-500"></div>
      </div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();

  setupSystemTabs();
  await loadLoyaltyData();
  setupNotificationForm();
});

function setupSystemTabs() {
  const tabs = [
    {
      btn: document.getElementById('tab-loyalty-btn'),
      content: document.getElementById('system-loyalty-tab-content'),
      loader: loadLoyaltyData
    },
    {
      btn: document.getElementById('tab-notifs-btn'),
      content: document.getElementById('system-notifs-tab-content'),
      loader: () => {}
    },
    {
      btn: document.getElementById('tab-settings-btn'),
      content: document.getElementById('system-settings-tab-content'),
      loader: loadSettingsList
    },
    {
      btn: document.getElementById('tab-audit-btn'),
      content: document.getElementById('system-audit-tab-content'),
      loader: () => loadAuditLogsTable(1)
    }
  ];

  tabs.forEach((t) => {
    t.btn?.addEventListener('click', () => {
      tabs.forEach((o) => {
        if (o.btn)
          o.btn.className =
            'system-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition';
        o.content?.classList.add('hidden');
      });
      if (t.btn)
        t.btn.className =
          'system-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition';
      t.content?.classList.remove('hidden');
      t.loader();
    });
  });

  document.getElementById('loyalty-tx-filter')?.addEventListener('change', () => loadLoyaltyData());
  document.getElementById('apply-audit-filter')?.addEventListener('click', () => loadAuditLogsTable(1));
}

async function loadLoyaltyData() {
  const rBody = document.getElementById('loyalty-rewards-body');
  const tBody = document.getElementById('loyalty-transactions-body');
  if (!rBody || !tBody) return;

  const txType = document.getElementById('loyalty-tx-filter')?.value || '';
  const txQuery = txType
    ? `/admin/loyalty-transactions?limit=25&transaction_type=${txType}`
    : '/admin/loyalty-transactions?limit=25';

  try {
    const [rewardsRes, transRes] = await Promise.all([
      API.get('/admin/loyalty-rewards'),
      API.get(txQuery)
    ]);

    const canManage = Auth.hasPermission('loyalty.manage');

    if (rewardsRes.success && Array.isArray(rewardsRes.data)) {
      rBody.innerHTML = rewardsRes.data
        .map(
          (rw) => `
        <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
          <td class="p-3.5 font-bold text-masari-blue">#${rw.reward_id}</td>
          <td class="p-3.5 font-semibold">${rw.title}<br><span class="text-xs text-gray-400">${rw.description || ''}</span></td>
          <td class="p-3.5 font-bold text-amber-500 font-mono">🌟 ${rw.points_required} نقطة</td>
          <td class="p-3.5 font-bold text-emerald-600 font-mono">${Number(rw.discount_amount).toLocaleString('ar-YE')} ريال</td>
          <td class="p-3.5 font-mono text-xs">${rw.redeemed_count ?? 0} مرة</td>
          <td class="p-3.5">
            <span class="px-2 py-0.5 rounded text-xs ${rw.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}">
              ${rw.is_active ? 'نشطة' : 'معطلة'}
            </span>
          </td>
          <td class="p-3.5 text-center">
            ${
              canManage
                ? `<div class="flex items-center justify-center gap-1">
                    <button onclick="openEditRewardModal(${rw.reward_id}, '${rw.title.replace(/'/g, "\\'")}', '${(rw.description || '').replace(/'/g, "\\'")}', ${rw.points_required}, ${rw.discount_amount})" class="text-xs px-2 py-1 rounded bg-gray-100 dark:bg-slate-700 hover:bg-gray-200">تعديل</button>
                    <button onclick="toggleRewardActive(${rw.reward_id}, ${!rw.is_active})" class="text-xs px-2 py-1 rounded border hover:bg-gray-100">
                      ${rw.is_active ? 'تعطيل' : 'تفعيل'}
                    </button>
                  </div>`
                : '—'
            }
          </td>
        </tr>
      `
        )
        .join('');
    }

    if (transRes.success && Array.isArray(transRes.data)) {
      tBody.innerHTML = transRes.data
        .map(
          (tr) => `
        <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
          <td class="p-3 font-mono text-masari-blue">#${tr.transaction_id}</td>
          <td class="p-3 font-semibold">${tr.passenger_name || 'راكب #' + tr.passenger_id}</td>
          <td class="p-3 font-mono">
            <span class="font-bold ${tr.points > 0 ? 'text-emerald-600' : 'text-rose-600'}">
              ${tr.points > 0 ? '+' + tr.points : tr.points}
            </span>
            <span class="text-gray-400 block text-[10px]">الرصيد بعد: ${tr.balance_after}</span>
          </td>
          <td class="p-3 text-gray-500">
            ${tr.description || tr.reward_title || tr.transaction_type}<br>
            <span class="text-[10px] text-gray-400">${tr.created_at ? new Date(tr.created_at).toLocaleString('ar-YE') : ''}</span>
          </td>
        </tr>
      `
        )
        .join('');
    }
  } catch (err) {
    console.error('خطأ بجلب بيانات الولاء:', err);
  }
}

window.openAddRewardModal = () => {
  Modal.form({
    title: 'إضافة مكافأة ولاء جديدة (POST /api/v1/admin/loyalty-rewards)',
    submitText: 'إنشاء المكافأة',
    fields: [
      { name: 'title', label: 'عنوان المكافأة بالعربية (title)', type: 'text', required: true, placeholder: 'مثلاً: خصم 1000 ريال على رحلتك في إب' },
      { name: 'description', label: 'وصف المكافأة (description)', type: 'textarea', placeholder: 'تفاصيل المكافأة...' },
      { name: 'points_required', label: 'النقاط المطلوبة (points_required > 0)', type: 'number', required: true, value: 25 },
      { name: 'discount_amount', label: 'قيمة الخصم بالريال اليمني (discount_amount > 0)', type: 'number', required: true, value: 1000 }
    ],
    onSubmit: async (data) => {
      const res = await API.post('/admin/loyalty-rewards', {
        title: data.title.trim(),
        description: data.description ? data.description.trim() : null,
        points_required: Number(data.points_required),
        discount_amount: Number(data.discount_amount),
        is_active: true
      });
      if (res.success) {
        Toast.success('تمت إضافة مكافأة الولاء وتوثيقها في سجل التدقيق');
        loadLoyaltyData();
      } else {
        Toast.error(res.error?.message || 'فشلت الإضافة');
      }
    }
  });
};

window.openEditRewardModal = (rewardId, title, description, pointsRequired, discountAmount) => {
  Modal.form({
    title: `تعديل مكافأة الولاء #${rewardId}`,
    submitText: 'حفظ التعديلات',
    fields: [
      { name: 'title', label: 'عنوان المكافأة (title)', type: 'text', required: true, value: title },
      { name: 'description', label: 'الوصف (description)', type: 'textarea', value: description },
      { name: 'points_required', label: 'النقاط المطلوبة (points_required > 0)', type: 'number', required: true, value: pointsRequired },
      { name: 'discount_amount', label: 'قيمة الخصم بالريال (discount_amount > 0)', type: 'number', required: true, value: discountAmount }
    ],
    onSubmit: async (data) => {
      const res = await API.patch(`/admin/loyalty-rewards/${rewardId}`, {
        title: data.title.trim(),
        description: data.description ? data.description.trim() : null,
        points_required: Number(data.points_required),
        discount_amount: Number(data.discount_amount)
      });
      if (res.success) {
        Toast.success('تم تحديث مكافأة الولاء بنجاح');
        loadLoyaltyData();
      } else {
        Toast.error(res.error?.message || 'فشل التحديث');
      }
    }
  });
};

window.toggleRewardActive = async (rewardId, makeActive) => {
  const res = await API.patch(`/admin/loyalty-rewards/${rewardId}`, { is_active: makeActive });
  if (res.success) {
    Toast.success('تم تعديل حالة المكافأة بنجاح');
    loadLoyaltyData();
  } else {
    Toast.error(res.error?.message || 'فشل التعديل');
  }
};

function setupNotificationForm() {
  const targetType = document.getElementById('notif-target-type');
  const roleBox = document.getElementById('notif-role-container');
  const userBox = document.getElementById('notif-user-container');

  targetType?.addEventListener('change', (e) => {
    roleBox?.classList.toggle('hidden', e.target.value !== 'role');
    userBox?.classList.toggle('hidden', e.target.value !== 'user');
  });

  document.getElementById('broadcast-notification-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = targetType.value;
    const title = document.getElementById('notif-title').value.trim();
    const message = document.getElementById('notif-message').value.trim();
    const notifType = document.getElementById('notif-type').value;

    const payload = { title, message, notification_type: notifType };
    if (type === 'broadcast') payload.broadcast = true;
    if (type === 'role') payload.role_code = document.getElementById('notif-role-code').value;
    if (type === 'user') payload.user_id = Number(document.getElementById('notif-user-id').value);

    const res = await API.post('/admin/notifications', payload);
    if (res.success) {
      Toast.success(`تم إرسال وبث الإشعار بنجاح إلى ${res.data?.created_count || 1} مستخدم`);
      document.getElementById('broadcast-notification-form').reset();
      roleBox?.classList.add('hidden');
      userBox?.classList.add('hidden');
    } else {
      Toast.error(res.error?.message || 'فشل الإرسال');
    }
  });
}

async function loadSettingsList() {
  const container = document.getElementById('settings-items-container');
  if (!container) return;

  container.innerHTML = `<div class="text-center text-gray-400 py-8">جارٍ جلب إعدادات النظام الـ 6...</div>`;

  try {
    const res = await API.get('/admin/settings');
    if (!res.success || !Array.isArray(res.data)) {
      container.innerHTML = `<div class="text-center text-rose-500 py-8">${res.error?.message || 'تعذر جلب الإعدادات'}</div>`;
      return;
    }

    const canManageSettings = Auth.hasPermission('settings.manage');

    container.innerHTML = res.data
      .map((st) => {
        const key = st.setting_key || st.key;
        const val = st.setting_value ?? st.value ?? '';
        return `
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-masari-dark gap-3">
        <div>
          <span class="font-mono font-bold text-masari-blue dark:text-masari-sky text-sm">${key}</span>
          <p class="text-xs text-gray-500 mt-0.5">${st.description || 'إعداد نظام مساري'}</p>
          <span class="text-[11px] text-gray-400">
            آخر تحديث: ${st.updated_at ? new Date(st.updated_at).toLocaleString('ar-YE') : '—'}
            ${st.updated_by ? `(بواسطة المشرف #${st.updated_by})` : ''}
          </span>
        </div>
        <div class="flex items-center gap-2">
          <input type="text" id="setting-input-${key}" value="${val}" ${!canManageSettings ? 'disabled' : ''} class="px-3 py-1.5 border rounded-lg text-sm bg-white dark:bg-slate-800 font-mono max-w-[200px]">
          ${
            canManageSettings
              ? `<button onclick="saveSystemSetting('${key}')" class="px-3.5 py-1.5 bg-masari-blue hover:bg-blue-800 text-white rounded-lg text-xs font-semibold transition">
                  حفظ التعديل
                </button>`
              : ''
          }
        </div>
      </div>
    `;
      })
      .join('');
  } catch (err) {
    console.error('خطأ بجلب الإعدادات:', err);
  }
}

window.saveSystemSetting = async (key) => {
  const input = document.getElementById(`setting-input-${key}`);
  if (!input) return;

  const res = await API.patch(`/admin/settings/${key}`, { setting_value: input.value });
  if (res.success) {
    Toast.success(`تم تحديث الإعداد ${key} مع ضبط updated_at = now() وتوثيقه في سجل التدقيق`);
    loadSettingsList();
  } else {
    Toast.error(res.error?.message || 'فشل تحديث الإعداد');
  }
};

window.loadAuditLogsTable = async (page = 1) => {
  const tbody = document.getElementById('audit-logs-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب سجلات التدقيق الجنائي...</td></tr>`;

  const actionType = document.getElementById('audit-action-filter')?.value.trim() || '';
  const targetTable = document.getElementById('audit-table-filter')?.value || '';
  const adminId = document.getElementById('audit-admin-filter')?.value.trim() || '';

  const params = new URLSearchParams({ page: String(page), limit: '15' });
  if (actionType) params.set('action_type', actionType);
  if (targetTable) params.set('target_table', targetTable);
  if (adminId) params.set('admin_id', adminId);

  try {
    const res = await API.get(`/admin/audit-logs?${params.toString()}`);
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر تحميل سجل التدقيق'}</td></tr>`;
      return;
    }

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">لا توجد سجلات تدقيق مطابقة للفلتر</td></tr>`;
      return;
    }

    tbody.innerHTML = res.data
      .map(
        (log) => `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-3.5 font-bold text-masari-blue">#${log.log_id}</td>
        <td class="p-3.5 font-semibold">${log.admin_name || 'مشرف #' + log.admin_id}<br><span class="text-[10px] font-mono text-gray-400">${log.admin_email || ''}</span></td>
        <td class="p-3.5">
          <span class="px-2 py-0.5 rounded text-[11px] font-bold font-mono bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">${log.action_type}</span>
        </td>
        <td class="p-3.5 font-mono text-gray-600 dark:text-gray-300">${log.target_table || '—'}</td>
        <td class="p-3.5 font-mono font-bold">${log.target_id ?? '—'}</td>
        <td class="p-3.5 font-mono text-[11px] text-gray-500">${log.ip_address || '127.0.0.1'}</td>
        <td class="p-3.5 text-gray-400">${log.created_at ? new Date(log.created_at).toLocaleString('ar-YE') : '—'}</td>
        <td class="p-3.5 text-center">
          <button onclick="openAuditDiffModal(${log.log_id}, '${log.action_type}', '${log.target_table}', '${log.ip_address || ''}', ${JSON.stringify(log.old_data || null).replace(/"/g, '&quot;')}, ${JSON.stringify(log.new_data || null).replace(/"/g, '&quot;')})" class="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-masari-blue text-white hover:bg-blue-800 transition">
            JSONB Diff
          </button>
        </td>
      </tr>
    `
      )
      .join('');

    const meta = res.meta?.pagination || res.meta || {};
    const pagDiv = document.getElementById('audit-pagination');
    if (pagDiv && meta.total_pages) {
      pagDiv.innerHTML = `
        <span>عرض صفحة ${meta.page} من إجمالي ${meta.total_pages} (${meta.total} سجل تدقيق)</span>
        <div class="flex gap-1">
          <button ${meta.page <= 1 ? 'disabled' : ''} onclick="loadAuditLogsTable(${meta.page - 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">السابق</button>
          <button ${meta.page >= meta.total_pages ? 'disabled' : ''} onclick="loadAuditLogsTable(${meta.page + 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">التالي</button>
        </div>
      `;
    }
  } catch (err) {
    console.error('خطأ بجلب سجل التدقيق:', err);
  }
};

window.openAuditDiffModal = (logId, actionType, targetTable, ipAddress, oldData, newData) => {
  const bodyHtml = `
    <div class="space-y-3 text-right" dir="rtl">
      <div class="flex flex-wrap items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border text-xs">
        <span><strong>العملية:</strong> <code class="text-masari-blue dark:text-masari-sky">${actionType}</code></span>
        <span><strong>الجدول:</strong> <code>${targetTable}</code></span>
        <span><strong>عنوان IP:</strong> <code>${ipAddress || '127.0.0.1'}</code></span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <span class="text-xs font-bold text-rose-600 block mb-1">القيم قبل التعديل (old_data — JSONB)</span>
          <pre class="bg-gray-900 text-rose-300 p-3 rounded-xl text-xs overflow-x-auto font-mono max-h-64" dir="ltr">${JSON.stringify(oldData, null, 2)}</pre>
        </div>
        <div>
          <span class="text-xs font-bold text-emerald-600 block mb-1">القيم بعد التعديل (new_data — JSONB)</span>
          <pre class="bg-gray-900 text-emerald-300 p-3 rounded-xl text-xs overflow-x-auto font-mono max-h-64" dir="ltr">${JSON.stringify(newData, null, 2)}</pre>
        </div>
      </div>
      <p class="text-[11px] text-gray-500">🔒 هذا السجل محمي بمشغل PostgreSQL <strong>trg_audit_block_update</strong> ضد أي تعديل أو حذف.</p>
    </div>
  `;

  Modal.open({
    title: `مقارنة سجل التدقيق الجنائي #${logId} (JSONB Diff Modal)`,
    body: bodyHtml,
    confirmText: 'إغلاق',
    onConfirm: () => Modal.close()
  });
};
