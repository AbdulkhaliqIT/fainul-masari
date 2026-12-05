/** تقارير الرحلات والتقييمات، بصلاحية reports.view فقط. */
Router.register('reports', async (container) => {
  if (!Auth.hasPermission('reports.view')) {
    container.textContent = 'ليست لديك صلاحية عرض التقارير';
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  container.innerHTML = `
    <h1 class="text-2xl font-bold text-masari-blue mb-5">التقارير والإحصائيات والتقييمات</h1>
    <section class="bg-white dark:bg-masari-gray p-5 rounded-2xl shadow-sm mb-5">
      <h2 class="font-bold mb-3">تقرير الرحلات حسب الفترة والحالة (توقيت قاعدة البيانات)</h2>
      <form id="report-form" class="flex flex-wrap items-end gap-3">
        <label>من <input id="report-from" type="date" required value="${today}" class="border rounded-lg p-2 block dark:bg-masari-dark"></label>
        <label>إلى <input id="report-to" type="date" required value="${today}" class="border rounded-lg p-2 block dark:bg-masari-dark"></label>
        <label>الحالة <select id="report-status" class="border rounded-lg p-2 block dark:bg-masari-dark">
          <option value="">الكل</option><option value="accepted">مقبولة</option><option value="arriving">في الطريق</option>
          <option value="in_progress">جارية</option><option value="completed">مكتملة</option><option value="cancelled">ملغاة</option>
        </select></label>
        <button type="submit" class="px-4 py-2 bg-masari-blue text-white rounded-lg">إصدار التقرير</button>
        <button id="export-report" type="button" disabled class="px-4 py-2 bg-emerald-700 text-white rounded-lg disabled:opacity-50">تصدير CSV (UTF-8)</button>
      </form>
      <p id="report-status-line" role="status" class="text-sm mt-3 text-gray-600 dark:text-gray-300"></p>
      <div class="overflow-x-auto"><table class="w-full text-right text-sm mt-3"><thead><tr>
        <th>الرحلة</th><th>التاريخ</th><th>الحالة</th><th>الراكب</th><th>السائق</th><th>المركبة</th><th>الأجرة (ريال)</th>
      </tr></thead><tbody id="report-rows"></tbody></table></div>
    </section>
    <section class="bg-white dark:bg-masari-gray p-5 rounded-2xl shadow-sm">
      <h2 class="font-bold mb-2">التقييمات وأطرافها (آخر 100)</h2>
      <p id="ratings-status" role="status" class="text-sm text-gray-500">جارٍ جلب التقييمات...</p>
      <div class="overflow-x-auto"><table class="w-full text-right text-sm mt-3"><thead><tr>
        <th>الرحلة</th><th>المُقيّم</th><th>الشخص المُقيّم</th><th>الدرجة</th><th>التعليق</th><th>التاريخ</th>
      </tr></thead><tbody id="ratings-rows"></tbody></table></div>
    </section>`;
  let lastQuery = null;
  const loadReport = async () => {
    const from = document.getElementById('report-from').value;
    const to = document.getElementById('report-to').value;
    const status = document.getElementById('report-status').value;
    const line = document.getElementById('report-status-line');
    const button = document.getElementById('export-report');
    button.disabled = true;
    lastQuery = null;
    if (!from || !to || from > to) { line.textContent = 'الفترة غير صالحة: تاريخ البداية بعد النهاية'; return; }
    const query = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&status=${encodeURIComponent(status)}`;
    const res = await API.get(`/admin/reports/rides${query}`);
    if (!res.success) { line.textContent = res.error?.message || 'تعذر إصدار التقرير'; return; }
    const data = res.data;
    line.textContent = `الفترة: ${from} إلى ${to} — عدد الرحلات: ${data.total} — مجموع الأجور: ${data.total_fare} ريال`;
    document.getElementById('report-rows').innerHTML = data.rows.map(r => `<tr class="border-t">
      <td class="p-2">#${r.ride_id}</td><td class="p-2">${safe(new Date(r.created_at).toLocaleString('ar-YE'))}</td>
      <td class="p-2">${safe(r.ride_status)}</td><td class="p-2">${safe(r.passenger_name)}</td>
      <td class="p-2">${safe(r.driver_name)}</td><td class="p-2">${safe(r.plate_number)}</td>
      <td class="p-2">${safe(r.final_fare ?? '—')}</td></tr>`).join('') || '<tr><td colspan="7" class="p-4">لا توجد رحلات مطابقة</td></tr>';
    lastQuery = query;
    button.disabled = false;
  };
  container.querySelector('#report-form').addEventListener('submit', e => { e.preventDefault(); loadReport(); });
  container.querySelector('#export-report').addEventListener('click', async () => {
    if (!lastQuery) return;
    const res = await API.downloadCsv(`/admin/reports/rides${lastQuery}&format=csv`,
      `masari-rides-${document.getElementById('report-from').value}-${document.getElementById('report-to').value}.csv`);
    if (!res.success) Toast.error(res.error?.message || 'فشل التصدير');
    else Toast.success('تم تنزيل CSV بنفس فترة وحالة التقرير المعروض');
  });
  const ratings = await API.get('/admin/reports/ratings');
  const statusEl = document.getElementById('ratings-status');
  if (statusEl) statusEl.textContent = ratings.success ? `${ratings.data.length} تقييم في آخر 100` :
    (ratings.error?.message || 'تعذر جلب التقييمات');
  const body = document.getElementById('ratings-rows');
  if (body && ratings.success) body.innerHTML = ratings.data.map(r => `<tr class="border-t">
    <td class="p-2">#${r.ride_id}</td><td class="p-2">${safe(r.rater_name)} (#${r.rater_id})</td>
    <td class="p-2">${safe(r.rated_name)} (#${r.rated_user_id})</td><td class="p-2">${r.rating_value}/5</td>
    <td class="p-2">${safe(r.comment)}</td><td class="p-2">${safe(new Date(r.created_at).toLocaleString('ar-YE'))}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="p-4">لا توجد تقييمات</td></tr>';
  await loadReport();
});
