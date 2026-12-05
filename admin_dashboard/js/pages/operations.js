/** خطوط الباص والمخالفات والعقوبات: سجلات منفصلة عن المعالم والشكاوى. */
Router.register('operations', async container => {
  const routesAllowed = Auth.hasPermission('bus_routes.manage');
  const violationsAllowed = Auth.hasPermission('violations.manage');
  const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  container.innerHTML = `<h1 class="text-2xl font-bold text-masari-blue mb-4">خطوط الباص والمخالفات والإجراءات</h1>
    ${routesAllowed ? `<section class="bg-white dark:bg-masari-gray rounded-2xl p-5 mb-5 shadow-sm">
      <h2 class="font-bold mb-3">FR-A06 — خط الباص ومحطاته (المعالم منفصلة)</h2>
      <form id="bus-route-form" class="grid gap-3 md:grid-cols-2">
        <label>رمز الخط<input name="route_code" required placeholder="IBB-01" class="modal-field-input"></label>
        <label>اسم الخط<input name="route_name" required placeholder="جامعة إب - جولة العدين" class="modal-field-input"></label>
        <label class="md:col-span-2">المحطات بالترتيب: الاسم | خط العرض | خط الطول (سطر لكل محطة)
          <textarea name="stops" required rows="3" class="modal-field-input" placeholder="جامعة إب | 13.978 | 44.169\nجولة العدين | 13.966 | 44.184"></textarea></label>
        <button class="bg-masari-blue text-white rounded-lg p-2" type="submit">إضافة خط باص</button>
      </form><p id="route-message" role="status" class="my-2 text-sm"></p>
      <div id="routes-list" class="space-y-2"></div>
    </section>` : ''}
    ${violationsAllowed ? `<section class="bg-white dark:bg-masari-gray rounded-2xl p-5 shadow-sm">
      <h2 class="font-bold mb-3">FR-A13/14 — تسجيل المخالفة ثم إثباتها ثم إصدار عقوبة واحدة</h2>
      <form id="violation-form" class="grid gap-3 md:grid-cols-2">
        <label>رقم السائق<input type="number" name="driver_id" min="1" required class="modal-field-input"></label>
        <label>رقم الرحلة (اختياري)<input type="number" name="ride_id" min="1" class="modal-field-input"></label>
        <label>رقم الشكوى (اختياري)<input type="number" name="complaint_id" min="1" class="modal-field-input"></label>
        <label>تفاصيل الواقعة (10 أحرف على الأقل)<textarea name="description" required minlength="10" class="modal-field-input"></textarea></label>
        <button class="bg-masari-blue text-white rounded-lg p-2" type="submit">تسجيل مخالفة</button>
      </form><p id="violation-message" role="status" class="my-2 text-sm"></p>
      <div id="violations-list" class="space-y-2"></div>
    </section>` : ''}`;
  const parseStops = value => value.split('\n').filter(Boolean).map(line => {
    const [name, latitude, longitude] = line.split('|').map(v => v.trim());
    return { name, latitude: Number(latitude), longitude: Number(longitude) };
  });
  let routeRows = [];
  const loadRoutes = async () => {
    const res = await API.get('/admin/bus-routes');
    const list = container.querySelector('#routes-list');
    if (!list) return;
    if (!res.success) { list.textContent = res.error?.message || 'تعذر جلب الخطوط'; return; }
    routeRows = res.data;
    list.innerHTML = res.data.map(r => `<div class="border rounded-lg p-3">
      <b>#${r.route_id} ${safe(r.route_code)} — ${safe(r.route_name)}</b>
      <span>${r.is_active ? 'نشط' : 'معطل'}</span>
      <p class="text-sm">${r.stops.map((s, i) => `${i + 1}. ${safe(s.name)} (${s.latitude}, ${s.longitude})`).join(' ← ')}</p>
      <button data-route="${r.route_id}" data-action="edit" class="text-blue-700 mx-2">تعديل المحطات والاسم</button>
      <button data-route="${r.route_id}" data-action="toggle" class="text-rose-700">${r.is_active ? 'تعطيل' : 'تفعيل'}</button>
    </div>`).join('') || 'لا توجد خطوط مسجلة';
  };
  container.querySelector('#bus-route-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const res = await API.post('/admin/bus-routes', { route_code: data.route_code, route_name: data.route_name,
      stops: parseStops(data.stops) });
    container.querySelector('#route-message').textContent = res.success
      ? `أضيف الخط #${res.data.route_id} وسُجل المنفذ في سجل التدقيق` : res.error?.message || 'فشلت الإضافة';
    if (res.success) { form.reset(); loadRoutes(); }
  });
  container.querySelector('#routes-list')?.addEventListener('click', e => {
    const button = e.target.closest('button[data-route]');
    if (!button) return;
    const r = routeRows.find(item => Number(item.route_id) === Number(button.dataset.route));
    if (!r) return;
    if (button.dataset.action === 'toggle') {
      Modal.confirm({ title: 'تغيير حالة الخط', message: 'هل تريد تغيير حالة هذا الخط؟',
        onConfirm: async () => {
          const res = await API.patch(`/admin/bus-routes/${r.route_id}`, { is_active: !r.is_active });
          if (!res.success) Toast.error(res.error?.message || 'تعذر التعديل');
          else { Toast.success('تم التعديل'); loadRoutes(); }
        } });
      return;
    }
    Modal.form({ title: `تعديل خط #${r.route_id}`, fields: [
      { name: 'route_name', label: 'اسم الخط', value: r.route_name, required: true },
      { name: 'stops', label: 'المحطات بالترتيب: الاسم | العرض | الطول', type: 'textarea', required: true,
        value: r.stops.map(s => `${s.name} | ${s.latitude} | ${s.longitude}`).join('\n') }
    ], onSubmit: async data => {
      const res = await API.patch(`/admin/bus-routes/${r.route_id}`, { route_name: data.route_name,
        stops: parseStops(data.stops) });
      if (!res.success) Toast.error(res.error?.message || 'تعذر التعديل');
      else { Toast.success('حُفظ المسار في سجل التدقيق'); loadRoutes(); }
    } });
  });
  let violations = [];
  const loadViolations = async () => {
    const list = container.querySelector('#violations-list');
    if (!list) return;
    const res = await API.get('/admin/violations');
    if (!res.success) { list.textContent = res.error?.message || 'تعذر جلب المخالفات'; return; }
    violations = res.data;
    list.innerHTML = violations.map(v => `<div class="border rounded-lg p-3">
      <b>مخالفة #${v.violation_id} — ${safe(v.driver_name)} (#${v.driver_id})</b>
      <p>${safe(v.description)} ${v.ride_id ? `— رحلة #${v.ride_id}` : ''} ${v.complaint_id ? `— شكوى #${v.complaint_id}` : ''}</p>
      <p class="text-xs">الحالة: ${safe(v.status)} | سجلها: ${safe(v.recorded_by_name)} في ${safe(new Date(v.created_at).toLocaleString('ar-YE'))}
      ${v.review_notes ? `| قرار: ${safe(v.review_notes)}` : ''} ${v.penalty_type ? `| العقوبة: ${safe(v.penalty_type)} — ${safe(v.penalty_reason)}` : ''}</p>
      ${v.status === 'recorded' ? `<button data-id="${v.violation_id}" data-action="review" class="text-blue-700 mx-2">تأكيد/استبعاد المخالفة</button>` : ''}
      ${v.status === 'confirmed' && !v.penalty_id ? `<button data-id="${v.violation_id}" data-action="penalty" class="text-rose-700">إصدار عقوبة</button>` : ''}
    </div>`).join('') || 'لا توجد مخالفات مسجلة';
  };
  container.querySelector('#violation-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget, data = Object.fromEntries(new FormData(form));
    const res = await API.post('/admin/violations', {
      driver_id: Number(data.driver_id), ride_id: data.ride_id ? Number(data.ride_id) : null,
      complaint_id: data.complaint_id ? Number(data.complaint_id) : null, description: data.description
    });
    container.querySelector('#violation-message').textContent = res.success
      ? `سُجلت المخالفة #${res.data.violation_id}، ولا تُفرض عقوبة قبل مراجعتها`
      : res.error?.message || 'فشل تسجيل المخالفة';
    if (res.success) { form.reset(); loadViolations(); }
  });
  container.querySelector('#violations-list')?.addEventListener('click', e => {
    const button = e.target.closest('button[data-id]');
    if (!button) return;
    const violation = violations.find(v => Number(v.violation_id) === Number(button.dataset.id));
    if (!violation) return;
    const isReview = button.dataset.action === 'review';
    Modal.form({ title: `${isReview ? 'مراجعة مخالفة' : 'إصدار عقوبة'} #${violation.violation_id}`,
      fields: [isReview
        ? { name: 'status', label: 'القرار', type: 'select', required: true, options: [
          { value: 'confirmed', label: 'مؤكدة' }, { value: 'dismissed', label: 'مستبعدة' }] }
        : { name: 'penalty_type', label: 'نوع العقوبة', type: 'select', required: true, options: [
          { value: 'warning', label: 'إنذار' }, { value: 'suspension', label: 'إيقاف السائق (يمنع إن كان في رحلة)' }] },
      { name: 'reason', label: 'سبب القرار (10 أحرف على الأقل)', type: 'textarea', required: true }],
      onSubmit: async data => {
        const res = isReview
          ? await API.patch(`/admin/violations/${violation.violation_id}`, { status: data.status, review_notes: data.reason })
          : await API.post(`/admin/violations/${violation.violation_id}/penalties`, { penalty_type: data.penalty_type, reason: data.reason });
        if (!res.success) Toast.error(res.error?.message || 'تعذر حفظ الإجراء');
        else { Toast.success('تم توثيق المنفذ والإجراء والوقت في سجل التدقيق'); loadViolations(); }
      } });
  });
  if (routesAllowed) await loadRoutes();
  if (violationsAllowed) await loadViolations();
});
