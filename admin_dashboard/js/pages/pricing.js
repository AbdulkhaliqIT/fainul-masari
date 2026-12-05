/**
 * pricing.js — القسم الرابع: إدارة فئات المركبات، قواعد التسعير، والمعالم المرجعية (Pricing, Categories & Landmarks — Batch 5)
 */
Router.register('pricing', async (container) => {
  const canManagePricing = Auth.hasPermission('pricing.manage');

  container.innerHTML = `
    <div class="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-masari-blue dark:text-masari-sky flex items-center gap-2">
          <i data-lucide="calculator" class="w-7 h-7"></i>
          فئات المركبات، قواعد التسعير، والمعالم المرجعية
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          إدارة قواعد التسعير المؤرخة (ux_pricing_one_active_per_category)، محاكي دالة fn_calculate_fare، ومعالم مدينة إب
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button id="tab-rules-btn" class="pricing-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition">
          قواعد التسعير
        </button>
        <button id="tab-categories-btn" class="pricing-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          فئات المركبات
        </button>
        <button id="tab-calculator-btn" class="pricing-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          محاكي حاسبة الأجرة
        </button>
        <button id="tab-locations-btn" class="pricing-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition">
          المعالم المرجعية بإب
        </button>
      </div>
    </div>

    <!-- 1. تبويب قواعد التسعير المؤرخة -->
    <div id="pricing-rules-tab-content">
      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">قواعد التسعير المؤرخة لكل فئة مركبة</h3>
            <p class="text-xs text-gray-500">
              يضمن الفهرس الجزئي ux_pricing_one_active_per_category وجود قاعدة نشطة واحدة فقط لكل فئة، ويشترط chk_pricing_minimum أن يكون minimum_fare >= base_fare
            </p>
          </div>
          ${
            canManagePricing
              ? `<button onclick="openAddPricingRuleModal()" class="px-4 py-2 bg-masari-blue hover:bg-blue-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition">
                  <i data-lucide="plus" class="w-4 h-4"></i>
                  إضافة قاعدة تسعير جديدة
                </button>`
              : ''
          }
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold border-b border-gray-100 dark:border-gray-700">
              <tr>
                <th class="p-4"># القاعدة</th>
                <th class="p-4">فئة المركبة</th>
                <th class="p-4">فتحة العداد (base_fare)</th>
                <th class="p-4">سعر الكيلومتر</th>
                <th class="p-4">سعر الدقيقة</th>
                <th class="p-4">الحد الأدنى للأجرة</th>
                <th class="p-4">معامل الذروة (Surge)</th>
                <th class="p-4">الحالة والتاريخ</th>
                <th class="p-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody id="pricing-rules-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="9" class="p-8 text-center text-gray-400">جارٍ جلب قواعد التسعير...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 2. تبويب فئات المركبات -->
    <div id="pricing-categories-tab-content" class="hidden">
      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">فئات المركبات المعتمدة وسعة المقاعد (1..20)</h3>
          ${
            canManagePricing
              ? `<button onclick="openAddCategoryModal()" class="px-4 py-2 bg-masari-blue hover:bg-blue-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition">
                  <i data-lucide="plus" class="w-4 h-4"></i>
                  إضافة فئة مركبة
                </button>`
              : ''
          }
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-4"># الفئة</th>
                <th class="p-4">كود الفئة (category_code)</th>
                <th class="p-4">اسم الفئة (category_name)</th>
                <th class="p-4">الوصف</th>
                <th class="p-4">سعة المقاعد</th>
                <th class="p-4">المركبات النشطة</th>
                <th class="p-4">الحالة</th>
                <th class="p-4 text-center">تعديل</th>
              </tr>
            </thead>
            <tbody id="categories-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب الفئات...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3. محاكي حاسبة الأجرة المسبقة (POST /pricing/estimate) -->
    <div id="pricing-calculator-tab-content" class="hidden">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-5 bg-white dark:bg-masari-gray rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100 mb-4 flex items-center gap-2">
            <i data-lucide="sliders" class="w-5 h-5 text-masari-sky"></i>
            محاكي حاسبة الأجرة المسبقة (fn_calculate_fare)
          </h3>
          <form id="fare-estimate-form" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-gray-500 mb-1">نقطة الانطلاق في إب (Pickup)</label>
              <select id="estimate-pickup-select" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
                <option value="">اختر معلماً مرجعياً في إب أو أدخل الإحداثيات...</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <input type="number" step="any" id="estimate-pickup-lat" placeholder="خط العرض Lat" value="13.9895" required class="px-3 py-2 border rounded-xl text-xs bg-gray-50 dark:bg-masari-dark font-mono">
              <input type="number" step="any" id="estimate-pickup-lng" placeholder="خط الطول Lng" value="44.1704" required class="px-3 py-2 border rounded-xl text-xs bg-gray-50 dark:bg-masari-dark font-mono">
            </div>

            <div>
              <label class="block text-xs font-semibold text-gray-500 mb-1">نقطة الوصول في إب (Dropoff)</label>
              <select id="estimate-dropoff-select" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
                <option value="">اختر معلماً مرجعياً في إب أو أدخل الإحداثيات...</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <input type="number" step="any" id="estimate-dropoff-lat" placeholder="خط العرض Lat" value="13.9689" required class="px-3 py-2 border rounded-xl text-xs bg-gray-50 dark:bg-masari-dark font-mono">
              <input type="number" step="any" id="estimate-dropoff-lng" placeholder="خط الطول Lng" value="44.1778" required class="px-3 py-2 border rounded-xl text-xs bg-gray-50 dark:bg-masari-dark font-mono">
            </div>

            <div>
              <label class="block text-xs font-semibold text-gray-500 mb-1">فئة المركبة المستهدفة</label>
              <select id="estimate-category-select" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
                <option value="">جميع الفئات النشطة (مقارنة شاملة)</option>
                <option value="1">اقتصادي (economy)</option>
                <option value="2">مريح (comfort)</option>
                <option value="3">عائلي (family)</option>
              </select>
            </div>

            <button type="submit" class="w-full py-2.5 bg-masari-blue hover:bg-blue-800 text-white font-semibold rounded-xl text-sm transition">
              حساب الأجرة المقدرة عبر fn_calculate_fare
            </button>
          </form>
        </div>

        <div class="lg:col-span-7 bg-white dark:bg-masari-gray rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col justify-between">
          <div>
            <h3 class="font-bold text-base text-gray-800 dark:text-gray-100 mb-4 flex items-center gap-2">
              <i data-lucide="receipt" class="w-5 h-5 text-emerald-500"></i>
              نتيجة حاسبة الأجرة المسبقة الحتمية
            </h3>
            <div id="fare-estimate-result" class="p-6 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-gray-700 text-center">
              <p class="text-gray-400 text-sm">حدد نقطتي الانطلاق والوصول واضغط على زر الحساب لاستدعاء دالة PostgreSQL fn_calculate_fare</p>
            </div>
          </div>
          <div class="mt-4 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-300">
            💡 تعتمد الحاسبة على معادلة Haversine لحساب المسافة والزمن وأقصر خط (short_line) وتستدعي دالة PostgreSQL <strong>fn_calculate_fare(pricing_id, distance_km, duration_minutes)</strong> مع احترام الحد الأدنى للأجرة ومعامل الذروة.
          </div>
        </div>
      </div>
    </div>

    <!-- 4. تبويب المعالم المرجعية بمحافظة إب مع خريطة التقاط الإحداثيات -->
    <div id="pricing-locations-tab-content" class="hidden">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div class="lg:col-span-7 bg-white dark:bg-masari-gray rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-700">
          <div class="flex items-center justify-between mb-3">
            <h3 class="font-bold text-base text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <i data-lucide="map" class="w-5 h-5 text-masari-sky"></i>
              خريطة التقاط إحداثيات المعالم المرجعية في إب
            </h3>
            <span class="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">انقر على أي موقع في الخريطة لالتقاط خط العرض والطول تلقائياً</span>
          </div>
          <div id="locations-picker-map" class="w-full h-80 rounded-xl border border-gray-200 dark:border-gray-700"></div>
        </div>

        <div class="lg:col-span-5 bg-white dark:bg-masari-gray rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100 mb-3">إضافة معلم مرجعي جديد في إب</h3>
          <form id="inline-add-location-form" class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-gray-500 mb-1">اسم المعلم المرجعي (title)</label>
              <input type="text" id="loc-input-title" required placeholder="مثلاً: جامعة إب — البوابة الرئيسية" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
            </div>
            <div>
              <label class="block text-xs font-semibold text-gray-500 mb-1">العنوان / الوصف الجغرافي (address_text)</label>
              <input type="text" id="loc-input-address" required placeholder="مثلاً: شارع تعز - الدائري الغربي، مدينة إب" class="w-full px-3 py-2 border rounded-xl text-sm bg-gray-50 dark:bg-masari-dark">
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">خط العرض (latitude)</label>
                <input type="number" step="any" id="loc-input-lat" value="13.9667" required class="w-full px-3 py-2 border rounded-xl text-xs font-mono bg-gray-50 dark:bg-masari-dark">
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">خط الطول (longitude)</label>
                <input type="number" step="any" id="loc-input-lng" value="44.1833" required class="w-full px-3 py-2 border rounded-xl text-xs font-mono bg-gray-50 dark:bg-masari-dark">
              </div>
            </div>
            <button type="submit" ${!canManagePricing ? 'disabled' : ''} class="w-full py-2.5 bg-masari-blue hover:bg-blue-800 text-white font-semibold rounded-xl text-sm transition disabled:opacity-40">
              حفظ المعلم المرجعي في قاعدة البيانات
            </button>
          </form>
        </div>
      </div>

      <div class="bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <h3 class="font-bold text-base text-gray-800 dark:text-gray-100">قائمة المعالم المرجعية المعتمدة بمحافظة إب</h3>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-4"># المعلم</th>
                <th class="p-4">اسم المعلم (title)</th>
                <th class="p-4">العنوان الجغرافي (address_text)</th>
                <th class="p-4">المدينة</th>
                <th class="p-4">خط العرض (Lat)</th>
                <th class="p-4">خط الطول (Lng)</th>
                <th class="p-4">الحالة</th>
                <th class="p-4 text-center">تعديل</th>
              </tr>
            </thead>
            <tbody id="locations-table-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب معالم إب...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();

  setupPricingTabs();
  await loadPricingRulesTable();
  setupFareCalculator();
  setupInlineLocationForm();
});

let locationsPickerMap = null;
let pickedLocationMarker = null;

function setupPricingTabs() {
  const tabs = [
    {
      btn: document.getElementById('tab-rules-btn'),
      content: document.getElementById('pricing-rules-tab-content'),
      loader: loadPricingRulesTable
    },
    {
      btn: document.getElementById('tab-categories-btn'),
      content: document.getElementById('pricing-categories-tab-content'),
      loader: loadCategoriesTable
    },
    {
      btn: document.getElementById('tab-calculator-btn'),
      content: document.getElementById('pricing-calculator-tab-content'),
      loader: () => {}
    },
    {
      btn: document.getElementById('tab-locations-btn'),
      content: document.getElementById('pricing-locations-tab-content'),
      loader: () => {
        loadLocationsTable();
        initLocationsPickerMap();
      }
    }
  ];

  tabs.forEach((t) => {
    t.btn?.addEventListener('click', () => {
      tabs.forEach((o) => {
        if (o.btn)
          o.btn.className =
            'pricing-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition';
        o.content?.classList.add('hidden');
      });
      if (t.btn)
        t.btn.className =
          'pricing-tab-btn active px-4 py-2 rounded-xl text-sm font-semibold bg-masari-blue text-white transition';
      t.content?.classList.remove('hidden');
      t.loader();
    });
  });
}

function initLocationsPickerMap() {
  setTimeout(() => {
    const mapEl = document.getElementById('locations-picker-map');
    if (!mapEl || typeof L === 'undefined') return;

    if (locationsPickerMap) {
      locationsPickerMap.invalidateSize();
      return;
    }

    locationsPickerMap = L.map('locations-picker-map', {
      center: [13.9667, 44.1833],
      zoom: 13
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(locationsPickerMap);

    locationsPickerMap.on('click', (e) => {
      const lat = Number(e.latlng.lat).toFixed(6);
      const lng = Number(e.latlng.lng).toFixed(6);
      const latIn = document.getElementById('loc-input-lat');
      const lngIn = document.getElementById('loc-input-lng');
      if (latIn) latIn.value = lat;
      if (lngIn) lngIn.value = lng;

      if (pickedLocationMarker) {
        pickedLocationMarker.setLatLng(e.latlng);
      } else {
        pickedLocationMarker = L.marker(e.latlng).addTo(locationsPickerMap);
      }
      Toast.info(`📍 تم التقاط الإحداثيات: (${lat}, ${lng})`);
    });
  }, 150);
}

function setupInlineLocationForm() {
  document.getElementById('inline-add-location-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('loc-input-title').value.trim();
    const address_text = document.getElementById('loc-input-address').value.trim();
    const latitude = Number(document.getElementById('loc-input-lat').value);
    const longitude = Number(document.getElementById('loc-input-lng').value);

    const res = await API.post('/admin/locations', {
      title,
      address_text,
      latitude,
      longitude,
      city: 'إب',
      is_active: true
    });

    if (res.success) {
      Toast.success('تمت إضافة المعلم المرجعي في إب وتوثيقه في سجل التدقيق');
      document.getElementById('loc-input-title').value = '';
      document.getElementById('loc-input-address').value = '';
      loadLocationsTable();
    } else {
      Toast.error(res.error?.message || 'فشل إضافة المعلم المرجعي');
    }
  });
}

async function loadPricingRulesTable() {
  const tbody = document.getElementById('pricing-rules-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="9" class="p-8 text-center text-gray-400">جارٍ جلب قواعد التسعير...</td></tr>`;

  try {
    const res = await API.get('/admin/pricing-rules');
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="9" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب قواعد التسعير'}</td></tr>`;
      return;
    }

    const canManage = Auth.hasPermission('pricing.manage');

    tbody.innerHTML = res.data
      .map((rule) => {
        const ruleId = rule.pricing_id ?? rule.rule_id;
        return `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue">#${ruleId}</td>
        <td class="p-4 font-semibold">${rule.category_name || 'فئة #' + rule.category_id} <span class="text-xs font-mono text-gray-400">(${rule.category_code || ''})</span></td>
        <td class="p-4 font-mono">${Number(rule.base_fare).toLocaleString('ar-YE')} ريال</td>
        <td class="p-4 font-mono">${Number(rule.price_per_km).toLocaleString('ar-YE')} ريال</td>
        <td class="p-4 font-mono">${Number(rule.price_per_minute).toLocaleString('ar-YE')} ريال</td>
        <td class="p-4 font-mono font-bold text-emerald-600">${Number(rule.minimum_fare).toLocaleString('ar-YE')} ريال</td>
        <td class="p-4 font-mono">${Number(rule.surge_multiplier || 1).toFixed(2)}x</td>
        <td class="p-4">
          <span class="px-2.5 py-1 rounded-full text-xs font-semibold ${
            rule.is_active
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-gray-100 text-gray-500'
          }">
            ${rule.is_active ? 'نشطة حالياً (Active)' : 'سابقة / معطلة'}
          </span>
        </td>
        <td class="p-4 text-center">
          ${
            canManage
              ? `<div class="flex items-center justify-center gap-1.5">
                  <button onclick="openEditPricingRuleModal(${ruleId}, ${rule.base_fare}, ${rule.price_per_km}, ${rule.price_per_minute}, ${rule.minimum_fare}, ${rule.surge_multiplier || 1})" class="px-2.5 py-1 bg-gray-100 dark:bg-slate-700 text-xs font-semibold rounded-lg hover:bg-gray-200 transition">تعديل</button>
                  ${
                    rule.is_active
                      ? `<button onclick="deactivatePricingRule(${ruleId})" class="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold transition">تعطيل</button>`
                      : ''
                  }
                </div>`
              : '<span class="text-xs text-gray-400">—</span>'
          }
        </td>
      </tr>
    `;
      })
      .join('');
  } catch (err) {
    console.error('خطأ بجلب قواعد التسعير:', err);
  }
}

window.openAddPricingRuleModal = () => {
  Modal.form({
    title: 'إضافة قاعدة تسعير جديدة (تعطيل القاعدة السابقة لنفس الفئة تلقائياً)',
    submitText: 'حفظ وتفعيل القاعدة',
    fields: [
      {
        name: 'category_id',
        label: 'فئة المركبة المستهدفة',
        type: 'select',
        required: true,
        options: [
          { value: '1', label: 'اقتصادي (economy)' },
          { value: '2', label: 'مريح (comfort)' },
          { value: '3', label: 'عائلي (family)' }
        ]
      },
      { name: 'base_fare', label: 'فتحة العداد بالريال اليمني (base_fare)', type: 'number', required: true, value: 500 },
      { name: 'price_per_km', label: 'سعر الكيلومتر بالريال (price_per_km)', type: 'number', required: true, value: 200 },
      { name: 'price_per_minute', label: 'سعر الدقيقة بالريال (price_per_minute)', type: 'number', required: true, value: 30 },
      { name: 'minimum_fare', label: 'الحد الأدنى للأجرة (>= base_fare)', type: 'number', required: true, value: 600 },
      { name: 'surge_multiplier', label: 'معامل الذروة (surge_multiplier >= 1.00)', type: 'number', required: true, value: 1.0 }
    ],
    onSubmit: async (data) => {
      const res = await API.post('/admin/pricing-rules', {
        category_id: Number(data.category_id),
        base_fare: Number(data.base_fare),
        price_per_km: Number(data.price_per_km),
        price_per_minute: Number(data.price_per_minute),
        minimum_fare: Number(data.minimum_fare),
        surge_multiplier: Number(data.surge_multiplier),
        is_active: true
      });
      if (res.success) {
        Toast.success('تم إنشاء قاعدة التسعير الجديدة وتعطيل القاعدة السابقة لنفس الفئة تلقائياً');
        loadPricingRulesTable();
      } else {
        Toast.error(res.error?.message || 'فشلت الإضافة');
      }
    }
  });
};

window.openEditPricingRuleModal = (pricingId, baseFare, perKm, perMin, minFare, surge) => {
  Modal.form({
    title: `تحديث قاعدة التسعير #${pricingId}`,
    submitText: 'حفظ التغييرات',
    fields: [
      { name: 'base_fare', label: 'فتحة العداد (base_fare)', type: 'number', required: true, value: baseFare },
      { name: 'price_per_km', label: 'سعر الكيلومتر (price_per_km)', type: 'number', required: true, value: perKm },
      { name: 'price_per_minute', label: 'سعر الدقيقة (price_per_minute)', type: 'number', required: true, value: perMin },
      { name: 'minimum_fare', label: 'الحد الأدنى للأجرة (minimum_fare >= base_fare)', type: 'number', required: true, value: minFare },
      { name: 'surge_multiplier', label: 'معامل الذروة (surge_multiplier >= 1.00)', type: 'number', required: true, value: surge }
    ],
    onSubmit: async (data) => {
      const res = await API.patch(`/admin/pricing-rules/${pricingId}`, {
        base_fare: Number(data.base_fare),
        price_per_km: Number(data.price_per_km),
        price_per_minute: Number(data.price_per_minute),
        minimum_fare: Number(data.minimum_fare),
        surge_multiplier: Number(data.surge_multiplier)
      });
      if (res.success) {
        Toast.success('تم تحديث قاعدة التسعير وتوثيق التعديل في سجل التدقيق');
        loadPricingRulesTable();
      } else {
        Toast.error(res.error?.message || 'فشل تحديث قاعدة التسعير');
      }
    }
  });
};

window.deactivatePricingRule = async (pricingId) => {
  Modal.confirm({
    title: `تعطيل قاعدة التسعير #${pricingId}`,
    message: 'هل تريد تعطيل قاعدة التسعير هذه؟',
    confirmText: 'تعطيل القاعدة',
    danger: true,
    onConfirm: async () => {
      const res = await API.patch(`/admin/pricing-rules/${pricingId}`, { is_active: false });
      if (res.success) {
        Toast.success('تم تعطيل قاعدة التسعير بنجاح');
        loadPricingRulesTable();
      } else {
        Toast.error(res.error?.message || 'فشل التعطيل');
      }
    }
  });
};

async function loadCategoriesTable() {
  const tbody = document.getElementById('categories-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب فئات المركبات...</td></tr>`;

  try {
    const res = await API.get('/admin/vehicle-categories');
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب الفئات'}</td></tr>`;
      return;
    }

    const canManage = Auth.hasPermission('pricing.manage');

    tbody.innerHTML = res.data
      .map(
        (cat) => `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue">#${cat.category_id}</td>
        <td class="p-4 font-mono font-bold text-masari-sky">${cat.category_code}</td>
        <td class="p-4 font-semibold">${cat.category_name}</td>
        <td class="p-4 text-xs text-gray-500">${cat.description || '—'}</td>
        <td class="p-4 font-semibold">${cat.max_capacity ?? cat.seat_capacity ?? 4} مقاعد</td>
        <td class="p-4 font-bold text-emerald-600">${cat.active_vehicles_count ?? 0} مركبة</td>
        <td class="p-4">
          <span class="px-2.5 py-1 rounded-full text-xs font-semibold ${
            cat.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
          }">
            ${cat.is_active ? 'مفعّلة' : 'معطلة'}
          </span>
        </td>
        <td class="p-4 text-center">
          ${
            canManage
              ? `<button onclick="openEditCategoryModal(${cat.category_id}, '${cat.category_name}', '${cat.description || ''}', ${cat.max_capacity || 4})" class="px-3 py-1 bg-gray-100 dark:bg-slate-700 text-xs font-semibold rounded-lg hover:bg-gray-200 transition">
                  تعديل
                </button>`
              : '—'
          }
        </td>
      </tr>
    `
      )
      .join('');
  } catch (err) {
    console.error('خطأ بجلب الفئات:', err);
  }
}

window.openAddCategoryModal = () => {
  Modal.form({
    title: 'إضافة فئة مركبة جديدة',
    submitText: 'إنشاء الفئة',
    fields: [
      { name: 'category_code', label: 'كود الفئة الإنجليزي (مثل: vip / van)', type: 'text', required: true },
      { name: 'category_name', label: 'اسم الفئة بالعربية (category_name)', type: 'text', required: true },
      { name: 'description', label: 'وصف الفئة', type: 'text', required: false },
      { name: 'max_capacity', label: 'سعة المقاعد (1..20)', type: 'number', required: true, value: 4 }
    ],
    onSubmit: async (data) => {
      const res = await API.post('/admin/vehicle-categories', {
        category_code: data.category_code.trim(),
        category_name: data.category_name.trim(),
        description: data.description ? data.description.trim() : null,
        max_capacity: Number(data.max_capacity),
        is_active: true
      });
      if (res.success) {
        Toast.success('تمت إضافة فئة المركبة بنجاح');
        loadCategoriesTable();
      } else {
        Toast.error(res.error?.message || 'فشلت العملية');
      }
    }
  });
};

window.openEditCategoryModal = (catId, categoryName, description, maxCap) => {
  Modal.form({
    title: `تعديل فئة المركبة #${catId}`,
    submitText: 'حفظ التعديلات',
    fields: [
      { name: 'category_name', label: 'اسم الفئة بالعربية', type: 'text', required: true, value: categoryName },
      { name: 'description', label: 'وصف الفئة', type: 'text', required: false, value: description },
      { name: 'max_capacity', label: 'سعة المقاعد (1..20)', type: 'number', required: true, value: maxCap }
    ],
    onSubmit: async (data) => {
      const res = await API.patch(`/admin/vehicle-categories/${catId}`, {
        category_name: data.category_name.trim(),
        description: data.description ? data.description.trim() : null,
        max_capacity: Number(data.max_capacity)
      });
      if (res.success) {
        Toast.success('تم تحديث فئة المركبة بنجاح');
        loadCategoriesTable();
      } else {
        Toast.error(res.error?.message || 'فشلت العملية');
      }
    }
  });
};

async function setupFareCalculator() {
  const pickupSel = document.getElementById('estimate-pickup-select');
  const dropoffSel = document.getElementById('estimate-dropoff-select');
  if (!pickupSel || !dropoffSel) return;

  try {
    const res = await API.get('/locations');
    if (res.success && Array.isArray(res.data)) {
      res.data.forEach((loc) => {
        const title = loc.title || loc.name;
        const opt = `<option value="${loc.latitude},${loc.longitude}">${title} — ${loc.address_text || ''}</option>`;
        pickupSel.insertAdjacentHTML('beforeend', opt);
        dropoffSel.insertAdjacentHTML('beforeend', opt);
      });
    }
  } catch (e) {
    console.warn(e);
  }

  pickupSel.addEventListener('change', (e) => {
    if (!e.target.value) return;
    const [lat, lng] = e.target.value.split(',');
    document.getElementById('estimate-pickup-lat').value = lat;
    document.getElementById('estimate-pickup-lng').value = lng;
  });

  dropoffSel.addEventListener('change', (e) => {
    if (!e.target.value) return;
    const [lat, lng] = e.target.value.split(',');
    document.getElementById('estimate-dropoff-lat').value = lat;
    document.getElementById('estimate-dropoff-lng').value = lng;
  });

  document.getElementById('fare-estimate-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const resultBox = document.getElementById('fare-estimate-result');
    resultBox.innerHTML =
      '<span class="text-masari-blue font-semibold">جارٍ الحساب عبر دالة PostgreSQL fn_calculate_fare...</span>';

    const pLat = Number(document.getElementById('estimate-pickup-lat').value);
    const pLng = Number(document.getElementById('estimate-pickup-lng').value);
    const dLat = Number(document.getElementById('estimate-dropoff-lat').value);
    const dLng = Number(document.getElementById('estimate-dropoff-lng').value);
    const catIdRaw = document.getElementById('estimate-category-select').value;

    const payload = {
      pickup_lat: pLat,
      pickup_lng: pLng,
      dropoff_lat: dLat,
      dropoff_lng: dLng
    };
    if (catIdRaw) payload.category_id = Number(catIdRaw);

    try {
      const res = await API.post('/pricing/estimate', payload);
      if (!res.success || !res.data) {
        resultBox.innerHTML = `<span class="text-rose-500 font-bold">${res.error?.message || 'تعذر حساب الأجرة'}</span>`;
        return;
      }

      const d = res.data;
      const estimates = Array.isArray(d.estimates) ? d.estimates : [d];

      resultBox.innerHTML = `
        <div class="space-y-4 text-right">
          <div class="grid grid-cols-2 gap-3 text-xs bg-white dark:bg-masari-dark p-3 rounded-xl border">
            <div>
              <span class="text-gray-400 block">المسافة الجغرافية (Haversine)</span>
              <span class="font-bold text-base text-gray-800 dark:text-gray-100">${Number(d.estimated_distance_km ?? d.distance_km ?? 0).toFixed(2)} كم</span>
            </div>
            <div>
              <span class="text-gray-400 block">الزمن التقديري للرحلة</span>
              <span class="font-bold text-base text-gray-800 dark:text-gray-100">${Number(d.estimated_duration_minutes ?? d.duration_minutes ?? 0).toFixed(0)} دقيقة</span>
            </div>
          </div>
          <div class="space-y-2">
            ${estimates
              .map(
                (item) => `
              <div class="p-3.5 rounded-xl bg-white dark:bg-masari-dark border border-emerald-200 dark:border-emerald-900 flex items-center justify-between">
                <div>
                  <span class="font-bold text-sm text-masari-blue dark:text-masari-sky">${item.category_name || 'فئة'} (${item.category_code || ''})</span>
                  <span class="text-xs text-gray-400 block">فتحة العداد: ${item.base_fare} | كم: ${item.price_per_km} | دقيقة: ${item.price_per_minute} | حد أدنى: ${item.minimum_fare} | ذروة: ${Number(item.surge_multiplier || 1).toFixed(2)}x</span>
                </div>
                <div class="text-left">
                  <span class="text-2xl font-black text-emerald-600 font-mono">${Number(item.estimated_fare).toLocaleString('ar-YE')} ريال</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    } catch (err) {
      resultBox.innerHTML = `<span class="text-rose-500">${err.message}</span>`;
    }
  });
}

async function loadLocationsTable() {
  const tbody = document.getElementById('locations-table-body');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-gray-400">جارٍ جلب معالم محافظة إب...</td></tr>`;

  try {
    const res = await API.get('/locations');
    if (!res.success || !Array.isArray(res.data)) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-8 text-center text-rose-500">${res.error?.message || 'تعذر جلب المعالم'}</td></tr>`;
      return;
    }

    const canManage = Auth.hasPermission('pricing.manage');

    tbody.innerHTML = res.data
      .map((loc) => {
        const title = loc.title || loc.name || '';
        const addr = loc.address_text || '';
        return `
      <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
        <td class="p-4 font-bold text-masari-blue">#${loc.location_id}</td>
        <td class="p-4 font-semibold">${title}</td>
        <td class="p-4 text-xs text-gray-500">${addr}</td>
        <td class="p-4"><span class="px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800">${loc.city || 'إب'}</span></td>
        <td class="p-4 font-mono text-xs">${loc.latitude}</td>
        <td class="p-4 font-mono text-xs">${loc.longitude}</td>
        <td class="p-4">
          <span class="px-2 py-0.5 rounded text-xs ${loc.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}">
            ${loc.is_active ? 'نشط' : 'معطل'}
          </span>
        </td>
        <td class="p-4 text-center">
          ${
            canManage
              ? `<button onclick="openEditLocationModal(${loc.location_id}, '${title.replace(/'/g, "\\'")}', '${addr.replace(/'/g, "\\'")}', ${loc.latitude}, ${loc.longitude})" class="px-3 py-1 bg-gray-100 dark:bg-slate-700 text-xs font-semibold rounded-lg hover:bg-gray-200 transition">
                  تعديل
                </button>`
              : '—'
          }
        </td>
      </tr>
    `;
      })
      .join('');
  } catch (err) {
    console.error('خطأ بجلب المعالم:', err);
  }
}

window.openEditLocationModal = (locId, title, addressText, lat, lng) => {
  Modal.form({
    title: `تعديل المعلم المرجعي #${locId}`,
    submitText: 'حفظ التعديل',
    fields: [
      { name: 'title', label: 'اسم المعلم المرجعي (title)', type: 'text', required: true, value: title },
      { name: 'address_text', label: 'العنوان / الوصف الجغرافي (address_text)', type: 'text', required: true, value: addressText },
      { name: 'latitude', label: 'خط العرض (latitude)', type: 'number', required: true, value: lat },
      { name: 'longitude', label: 'خط الطول (longitude)', type: 'number', required: true, value: lng }
    ],
    onSubmit: async (data) => {
      const res = await API.patch(`/admin/locations/${locId}`, {
        title: data.title.trim(),
        address_text: data.address_text.trim(),
        latitude: Number(data.latitude),
        longitude: Number(data.longitude)
      });
      if (res.success) {
        Toast.success('تم تحديث المعلم المرجعي بنجاح');
        loadLocationsTable();
      } else {
        Toast.error(res.error?.message || 'فشلت العملية');
      }
    }
  });
};
