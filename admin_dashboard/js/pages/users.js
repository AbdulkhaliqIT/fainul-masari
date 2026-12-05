/**
 * users.js — القسم السادس: إدارة المستخدمين والأدوار والصلاحيات (Users & RBAC Management — Batch 3)
 */
Router.register('users', async (container) => {
  const canCreateUser = Auth.hasPermission('users.create');
  const canManageRoles = Auth.hasPermission('roles.manage');

  container.innerHTML = `
    <div class="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-masari-blue dark:text-masari-sky flex items-center gap-2">
          <i data-lucide="users" class="w-7 h-7"></i>
          إدارة المستخدمين والأدوار والصلاحيات (RBAC)
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          إدارة الحسابات، الإبطال الفوري للجلسات عند التعليق، ومصفوفة الأدوار الـ 7 والصلاحيات الـ 41
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button id="tab-users-btn" class="users-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition">
          إدارة المستخدمين
        </button>
        ${
          canManageRoles
            ? `<button id="tab-roles-btn" class="users-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
                مصفوفة الأدوار الـ 7 والصلاحيات الـ 41
              </button>`
            : ''
        }
        ${
          canCreateUser
            ? `<button onclick="openCreateUserModal()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 transition">
                <i data-lucide="user-plus" class="w-4 h-4"></i>
                إنشاء موظف إداري / مستخدم
              </button>`
            : ''
        }
      </div>
    </div>

    <!-- 1. تبويب المستخدمين -->
    <div id="users-list-tab-content">
      <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 mb-6 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
        <div class="flex flex-wrap gap-3 items-center flex-1">
          <div class="relative min-w-[240px] flex-1">
            <i data-lucide="search" class="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2"></i>
            <input type="text" id="users-search-input" placeholder="بحث بالاسم أو الهاتف أو البريد الإلكتروني..."
              class="w-full pr-9 pl-4 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none focus:ring-2 focus:ring-masari-sky">
          </div>
          <select id="users-role-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع الأدوار (7 Roles)</option>
            <option value="super_admin">مدير عام (super_admin)</option>
            <option value="users_manager">مدير مستخدمين (users_manager)</option>
            <option value="drivers_manager">مدير سائقين (drivers_manager)</option>
            <option value="rides_manager">مدير رحلات (rides_manager)</option>
            <option value="reports_viewer">مستعرض تقارير (reports_viewer)</option>
            <option value="passenger">راكب (passenger)</option>
            <option value="driver">سائق (driver)</option>
          </select>
          <select id="users-status-filter" class="px-3.5 py-2 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-masari-dark text-sm outline-none">
            <option value="">جميع الحالات</option>
            <option value="active">نشط (active)</option>
            <option value="suspended">موقوف (suspended)</option>
            <option value="banned">محظور (banned)</option>
            <option value="pending">قيد الانتظار (pending)</option>
          </select>
        </div>
        <button id="apply-users-filter" class="px-4 py-2 bg-masari-blue text-white rounded-xl text-sm font-semibold hover:bg-blue-800 transition flex items-center gap-1.5">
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
                <th class="p-4">الاسم الكامل</th>
                <th class="p-4">الهاتف والبريد</th>
                <th class="p-4">الأدوار الممنوحة</th>
                <th class="p-4">حالة الحساب</th>
                <th class="p-4">تاريخ التسجيل</th>
                <th class="p-4 text-center">الإجراءات الإدارية</th>
              </tr>
            </thead>
            <tbody id="users-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب المستخدمين...</td></tr>
            </tbody>
          </table>
        </div>
        <div id="users-pagination" class="p-4 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-xs text-gray-500"></div>
      </div>
    </div>

    <!-- 2. تبويب مصفوفة الأدوار الـ 7 والصلاحيات الـ 41 -->
    <div id="users-roles-tab-content" class="hidden space-y-6">
      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">الأدوار السبعة المعتمدة في نظام مساري وصلاحيات كل دور</h3>
          <p class="text-xs text-gray-500 mt-1">تستند إلى العرض vw_user_permissions ودالتي fn_user_has_role و fn_user_has_permission</p>
        </div>
        <div class="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" id="roles-cards-container">
          <div class="col-span-full text-center text-gray-400 py-10">جارٍ جلب مصفوفة الأدوار...</div>
        </div>
      </div>

      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">كتالوج الصلاحيات الـ 41 الكامل (permissions)</h3>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 font-semibold border-b">
              <tr>
                <th class="p-3.5">#</th>
                <th class="p-3.5">مفتاح الصلاحية (permission_key)</th>
                <th class="p-3.5">اسم الصلاحية</th>
                <th class="p-3.5">الوحدة (module)</th>
                <th class="p-3.5">النطاق (scope)</th>
              </tr>
            </thead>
            <tbody id="permissions-table-body" class="divide-y divide-gray-100 dark:divide-gray-800"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();

  setupUserTabs();
  await loadUsersTable(1);

  document.getElementById('apply-users-filter')?.addEventListener('click', () => loadUsersTable(1));
});

function setupUserTabs() {
  const tabUsers = document.getElementById('tab-users-btn');
  const tabRoles = document.getElementById('tab-roles-btn');

  const contentUsers = document.getElementById('users-list-tab-content');
  const contentRoles = document.getElementById('users-roles-tab-content');

  tabUsers?.addEventListener('click', () => {
    tabUsers.className =
      'users-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition';
    if (tabRoles)
      tabRoles.className =
        'users-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition';
    contentUsers?.classList.remove('hidden');
    contentRoles?.classList.add('hidden');
    loadUsersTable(1);
  });

  tabRoles?.addEventListener('click', () => {
    tabRoles.className =
      'users-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition';
    if (tabUsers)
      tabUsers.className =
        'users-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition';
    contentRoles?.classList.remove('hidden');
    contentUsers?.classList.add('hidden');
    loadRolesMatrix();
  });
}

window.loadUsersTable = async (page = 1) => {
  const tbody = document.getElementById('users-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">جارٍ جلب المستخدمين...</td></tr>`;

  const search = document.getElementById('users-search-input')?.value.trim() || '';
  const role = document.getElementById('users-role-filter')?.value || '';
  const status = document.getElementById('users-status-filter')?.value || '';

  const params = new URLSearchParams({ page: String(page), limit: '15' });
  if (role) params.set('role', role);
  if (status) params.set('status', status);
  if (search) params.set('search', search);

  try {
    const res = await API.get(`/admin/users?${params.toString()}`);
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر تحميل المستخدمين'}</td></tr>`;
      return;
    }

    const users = res.data;
    if (users.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-gray-400">لا يوجد مستخدمون يطابقون خيارات البحث</td></tr>`;
      return;
    }

    const currentAdminId = Auth.getUser()?.user_id;
    const canSuspend = Auth.hasPermission('users.suspend');
    const canManageRoles = Auth.hasPermission('roles.manage');

    const statusBadge = (st) => {
      switch (st) {
        case 'active':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">نشط (active)</span>';
        case 'suspended':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">موقوف (suspended)</span>';
        case 'banned':
          return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-900 text-white">محظور (banned)</span>';
        default:
          return '<span class="px-2.5 py-1 rounded-full text-xs bg-amber-100 text-amber-700">قيد الانتظار (pending)</span>';
      }
    };

    const rolesBadges = (roles) => {
      if (!Array.isArray(roles)) return '—';
      return roles
        .map(
          (r) =>
            `<span class="px-2 py-0.5 rounded text-xs font-mono bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">${r}</span>`
        )
        .join(' ');
    };

    tbody.innerHTML = users
      .map(
        (u) => `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue dark:text-masari-sky">#${u.user_id}</td>
        <td class="p-4 font-semibold text-gray-900 dark:text-white">
          ${u.full_name}
          ${u.user_id === currentAdminId ? '<span class="text-xs text-masari-sky font-bold mr-1">(حسابك الحالي)</span>' : ''}
        </td>
        <td class="p-4 text-xs font-mono text-gray-500">${u.phone}<br>${u.email || ''}</td>
        <td class="p-4"><div class="flex flex-wrap gap-1">${rolesBadges(u.roles)}</div></td>
        <td class="p-4">${statusBadge(u.status)}</td>
        <td class="p-4 text-xs text-gray-400">${u.created_at ? new Date(u.created_at).toLocaleDateString('ar-YE') : '—'}</td>
        <td class="p-4 text-center">
          <div class="flex flex-wrap items-center justify-center gap-1.5">
            ${
              canManageRoles
                ? `<button onclick="openManageRolesModal(${u.user_id}, '${u.full_name.replace(/'/g, "\\'")}', ${JSON.stringify(u.roles || []).replace(/"/g, '&quot;')})" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 transition">
                    تعديل الأدوار
                  </button>`
                : ''
            }
            ${
              canSuspend
                ? u.user_id !== currentAdminId
                  ? u.status === 'active'
                    ? `<button onclick="toggleUserStatus(${u.user_id}, 'suspended')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition">تعليق</button>
                       <button onclick="toggleUserStatus(${u.user_id}, 'banned')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-gray-800 hover:bg-black text-white transition">حظر</button>`
                    : `<button onclick="toggleUserStatus(${u.user_id}, 'active')" class="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition">تفعيل</button>`
                  : '<span class="text-xs text-gray-400" title="SELF_STATUS_CHANGE_FORBIDDEN">محمي (حسابك)</span>'
                : ''
            }
          </div>
        </td>
      </tr>
    `
      )
      .join('');

    const meta = res.meta?.pagination || res.meta || {};
    const pagDiv = document.getElementById('users-pagination');
    if (pagDiv && meta.total_pages) {
      pagDiv.innerHTML = `
        <span>عرض صفحة ${meta.page} من إجمالي ${meta.total_pages} (${meta.total} مستخدم)</span>
        <div class="flex gap-1">
          <button ${meta.page <= 1 ? 'disabled' : ''} onclick="loadUsersTable(${meta.page - 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">السابق</button>
          <button ${meta.page >= meta.total_pages ? 'disabled' : ''} onclick="loadUsersTable(${meta.page + 1})" class="px-3 py-1 rounded bg-gray-100 dark:bg-slate-700 disabled:opacity-40">التالي</button>
        </div>
      `;
    }
  } catch (err) {
    console.error('خطأ بجلب المستخدمين:', err);
  }
};

window.toggleUserStatus = async (userId, newStatus) => {
  const actionText =
    newStatus === 'suspended' ? 'تعليق وإيقاف' : newStatus === 'banned' ? 'حظر نهائي' : 'إعادة تفعيل';
  Modal.confirm({
    title: `${actionText} حساب المستخدم #${userId}`,
    message: `هل أنت متأكد من ${actionText} هذا الحساب؟ عند التعليق أو الحظر يتم إبطال جميع التوكنات والجلسات النشطة فوراً (TOKEN_REVOKED) وتوثيق العملية في سجل التدقيق.`,
    confirmText: 'تأكيد الإجراء',
    danger: newStatus !== 'active',
    onConfirm: async () => {
      const res = await API.patch(`/admin/users/${userId}/status`, { status: newStatus });
      if (res.success) {
        Toast.success(`تم ${actionText} حساب المستخدم #${userId} بنجاح`);
        loadUsersTable(1);
      } else {
        Toast.error(res.error?.message || 'فشلت العملية');
      }
    }
  });
};

window.openCreateUserModal = () => {
  Modal.form({
    title: 'إنشاء موظف إداري أو مستخدم جديد (POST /api/v1/admin/users)',
    submitText: 'إنشاء الحساب وتوثيقه',
    fields: [
      { name: 'full_name', label: 'الاسم الكامل (3 إلى 150 حرفاً)', type: 'text', required: true, placeholder: 'مثلاً: م. عادل إبراهيم القاضي' },
      { name: 'phone', label: 'رقم الهاتف (7 إلى 15 رقماً)', type: 'text', required: true, placeholder: '771234567' },
      { name: 'email', label: 'البريد الإلكتروني الرسمي', type: 'email', required: true, placeholder: 'adel@masari.ye' },
      { name: 'password', label: 'كلمة المرور (8 أحرف على الأقل)', type: 'password', required: true, placeholder: '••••••••' },
      {
        name: 'role_code',
        label: 'الدور الممنوح (role_code)',
        type: 'select',
        required: true,
        options: [
          { value: 'users_manager', label: 'مدير مستخدمين (users_manager)' },
          { value: 'drivers_manager', label: 'مدير سائقين وأسطول (drivers_manager)' },
          { value: 'rides_manager', label: 'مدير رحلات وعمليات (rides_manager)' },
          { value: 'reports_viewer', label: 'مستعرض تقارير ومؤشرات (reports_viewer)' },
          { value: 'super_admin', label: 'مدير عام (super_admin)' },
          { value: 'passenger', label: 'راكب (passenger)' }
        ]
      }
    ],
    onSubmit: async (data) => {
      const payload = {
        full_name: data.full_name.trim(),
        phone: data.phone.trim(),
        email: data.email.trim(),
        password: data.password,
        role_code: data.role_code
      };
      const res = await API.post('/admin/users', payload);
      if (res.success) {
        Toast.success('تم إنشاء الحساب بنجاح وتوثيق CREATE_USER في سجل التدقيق');
        loadUsersTable(1);
      } else {
        Toast.error(res.error?.message || 'فشل إنشاء الحساب');
      }
    }
  });
};

window.openManageRolesModal = (userId, userName, currentRoles) => {
  const rolesList = [
    'super_admin',
    'users_manager',
    'drivers_manager',
    'rides_manager',
    'reports_viewer',
    'passenger',
    'driver'
  ];

  const bodyHtml = `
    <div class="space-y-4 text-right" dir="rtl">
      <p class="text-sm text-gray-600 dark:text-gray-300">حدد الأدوار الممنوحة للمستخدم: <strong class="text-masari-blue dark:text-masari-sky">${userName} (#${userId})</strong></p>
      <div class="grid grid-cols-2 gap-2.5" id="roles-checkboxes-container">
        ${rolesList
          .map(
            (r) => `
          <label class="flex items-center gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-masari-dark cursor-pointer text-xs font-semibold">
            <input type="checkbox" name="user_roles" value="${r}" ${currentRoles.includes(r) ? 'checked' : ''} class="w-4 h-4 text-masari-blue rounded">
            <span class="font-mono">${r}</span>
          </label>
        `
          )
          .join('')}
      </div>
      <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
        ⚠️ قيد اتساق الملف الشخصي (<strong>trg_fn_check_user_profile</strong>): لا يمكن إسناد دور السائق لمستخدم بلا ملف رخصة، ولا سحب دور السائق/الراكب ممن يملك ملفاً مرتبطاً.
      </div>
    </div>
  `;

  Modal.open({
    title: `تعديل أدوار المستخدم #${userId} (PUT /api/v1/admin/users/${userId}/roles)`,
    body: bodyHtml,
    confirmText: 'حفظ الأدوار',
    onConfirm: async () => {
      const checked = Array.from(document.querySelectorAll('input[name="user_roles"]:checked')).map(
        (el) => el.value
      );
      if (checked.length === 0) {
        Toast.warning('يجب منح المستخدم دوراً واحداً على الأقل');
        return;
      }
      const res = await API.put(`/admin/users/${userId}/roles`, { role_codes: checked });
      if (res.success) {
        Toast.success('تم تحديث أدوار المستخدم وتوثيق UPDATE_USER_ROLES في سجل التدقيق');
        Modal.close();
        loadUsersTable(1);
      } else {
        Toast.error(res.error?.message || 'فشل تحديث الأدوار');
      }
    }
  });
};

async function loadRolesMatrix() {
  const container = document.getElementById('roles-cards-container');
  const permsTbody = document.getElementById('permissions-table-body');
  if (!container) return;

  container.innerHTML = `<div class="col-span-full text-center text-gray-400 py-10">جارٍ جلب مصفوفة الأدوار الـ 7 والصلاحيات الـ 41...</div>`;

  try {
    const res = await API.get('/admin/roles');
    const roles = Array.isArray(res.data) ? res.data : res.data?.roles || [];
    const permissions = res.data?.permissions || [];

    if (!res.success || roles.length === 0) {
      container.innerHTML = `<div class="col-span-full text-rose-500 py-10 text-center">${res.error?.message || 'تعذر جلب الأدوار'}</div>`;
      return;
    }

    container.innerHTML = roles
      .map(
        (role) => `
      <div class="bg-gray-50 dark:bg-slate-800/80 rounded-2xl p-5 border border-gray-200 dark:border-gray-700 flex flex-col justify-between shadow-sm">
        <div>
          <div class="flex items-center justify-between mb-2">
            <span class="px-2.5 py-1 rounded-full text-xs font-bold font-mono bg-masari-blue text-white">${role.role_code}</span>
            <span class="text-xs text-gray-400 font-mono">#${role.role_id}</span>
          </div>
          <h4 class="font-bold text-gray-900 dark:text-white text-base mb-1">${role.role_name}</h4>
          <p class="text-xs text-gray-500 mb-3">${role.description || ''}</p>
          <div class="flex flex-wrap gap-1 max-h-32 overflow-y-auto p-2 rounded-xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-gray-700">
            ${
              Array.isArray(role.permissions) && role.permissions.length > 0
                ? role.permissions
                    .map(
                      (p) =>
                        `<span class="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-mono text-[10px]">${p}</span>`
                    )
                    .join('')
                : '<span class="text-xs text-gray-400">لا توجد صلاحيات</span>'
            }
          </div>
        </div>
        <div class="pt-3 mt-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between text-xs text-gray-500">
          <span>إجمالي الصلاحيات الممنوحة:</span>
          <span class="font-bold text-masari-blue dark:text-masari-sky">${role.permissions?.length || 0} صلاحية</span>
        </div>
      </div>
    `
      )
      .join('');

    if (permsTbody && permissions.length > 0) {
      permsTbody.innerHTML = permissions
        .map(
          (p) => `
        <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60">
          <td class="p-3 font-bold text-masari-blue">#${p.permission_id}</td>
          <td class="p-3 font-mono font-bold text-masari-sky">${p.permission_key}</td>
          <td class="p-3 font-medium">${p.permission_name}</td>
          <td class="p-3 font-mono text-gray-500">${p.module || '—'}</td>
          <td class="p-3"><span class="px-2 py-0.5 rounded bg-gray-100 dark:bg-slate-700 font-mono">${p.scope}</span></td>
        </tr>
      `
        )
        .join('');
    }
  } catch (err) {
    console.error('خطأ بجلب الأدوار:', err);
  }
}
