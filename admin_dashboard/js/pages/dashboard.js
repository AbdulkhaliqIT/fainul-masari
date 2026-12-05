/**
 * dashboard.js — القسم الأول: غرفة القيادة التنفيذية والخريطة الحية (Dashboard Overview, KPIs & Live Radar)
 */
Router.register('dashboard', async (container) => {
  container.innerHTML = `
    <div class="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-masari-blue dark:text-masari-sky flex items-center gap-2">
          <i data-lucide="layout-dashboard" class="w-7 h-7"></i>
          غرفة القيادة التنفيذية والخريطة الحية
        </h1>
        <p class="text-gray-500 dark:text-gray-400 mt-1">
          مؤشرات الأداء العشرة الفورية (vw_admin_dashboard_kpis) ومراقبة العمليات اللحظية في محافظة إب
        </p>
      </div>
      <div class="flex items-center gap-3">
        <span id="socket-status-badge" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
          جارٍ فحص الاتصال اللحظي
        </span>
        <button id="refresh-kpis-btn" class="px-4 py-2 bg-white dark:bg-masari-gray text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 transition text-sm flex items-center gap-2 shadow-sm">
          <i data-lucide="refresh-cw" class="w-4 h-4"></i>
          تحديث المؤشرات
        </button>
      </div>
    </div>

    <!-- شريط المؤشرات العشرة الفورية (vw_admin_dashboard_kpis) -->
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 mb-6" id="kpi-grid">
      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
          <i data-lucide="users" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-passengers">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">إجمالي الركاب</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <i data-lucide="user-check" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-approved-drivers">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">سائقون معتمدون</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
          <i data-lucide="clock" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-pending-drivers">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">سائقون قيد المراجعة</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-cyan-100 dark:bg-cyan-900/40 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
          <i data-lucide="radio" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-online-drivers">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">المتصلون حالياً (Online)</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
          <i data-lucide="navigation" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-active-rides">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">الرحلات النشطة</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
          <i data-lucide="check-circle-2" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-completed-rides">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">الرحلات المكتملة</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
          <i data-lucide="wallet" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-xl font-black text-gray-900 dark:text-white" id="kpi-total-fares">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">إجمالي الأجرة (YER)</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
          <i data-lucide="message-square-warning" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-open-complaints">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">الشكاوى المفتوحة</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-xl bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
          <i data-lucide="package-search" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-open-lost-items">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">المفقودات المفتوحة</div>
        </div>
      </div>

      <div class="kpi-card p-4 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-3.5" id="kpi-sos-container">
        <div class="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
          <i data-lucide="shield-alert" class="w-6 h-6"></i>
        </div>
        <div>
          <div class="text-2xl font-black text-gray-900 dark:text-white" id="kpi-active-sos">—</div>
          <div class="text-xs font-medium text-gray-500 dark:text-gray-400">نداءات SOS النشطة</div>
        </div>
      </div>
    </div>

    <!-- خريطة المراقبة اللحظية لمحافظة إب + الرسوم البيانية التحليلية -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
      <div class="lg:col-span-7 bg-white dark:bg-masari-gray rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col">
        <div class="flex flex-wrap items-center justify-between mb-4 gap-2">
          <div class="flex items-center gap-2">
            <i data-lucide="map-pin" class="w-5 h-5 text-masari-sky"></i>
            <h2 class="font-bold text-lg text-gray-900 dark:text-white">خريطة المراقبة اللحظية لمحافظة إب (13.9667, 44.1833)</h2>
          </div>
          <div class="flex items-center gap-3 text-xs text-gray-500">
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block"></span> آخر موقع معروف (لا يعني متاحًا)</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span> معالم إب</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-red-600 inline-block"></span> طوارئ SOS</span>
          </div>
        </div>

        <p id="location-state" role="status" class="text-xs text-gray-500 mb-2">جارٍ جلب آخر المواقع المعروفة...</p>
        <div id="location-readings" class="text-sm mb-3 max-h-32 overflow-y-auto"></div>
        <p id="map-tiles-state" role="status" class="hidden text-xs text-rose-700 mb-2">تعذر تحميل خلفية OpenStreetMap؛ يمكن استمرار عرض الإحداثيات من API.</p>

        <div id="live-map-container" class="relative w-full h-[460px] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
          <div id="live-map" class="w-full h-full"></div>

          <!-- بطاقة تتبع الرحلة اللحظية العائمة (short_line + remaining_distance_km + eta_minutes) -->
          <div id="ride-live-telemetry" class="hidden absolute bottom-3 right-3 left-3 bg-white/95 dark:bg-masari-dark/95 backdrop-blur-md rounded-xl p-3.5 shadow-xl border border-gray-200 dark:border-gray-700 text-xs z-[1000] flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="p-2 rounded-lg bg-masari-sky/20 text-masari-sky font-bold">رحلة #<span id="telemetry-ride-id">—</span></span>
              <div>
                <p class="font-semibold text-gray-800 dark:text-gray-100">الحالة: <span id="telemetry-ride-status" class="text-blue-500 font-bold">—</span></p>
                <p class="text-gray-500">السائق #<span id="telemetry-driver-id">—</span> | سرعة: <span id="telemetry-speed">—</span> كم/س</p>
              </div>
            </div>
            <div class="flex items-center gap-6">
              <div>
                <span class="text-gray-400 block">المسافة المتبقية</span>
                <span id="telemetry-remaining-km" class="font-bold text-gray-800 dark:text-gray-100 text-sm">— كم</span>
              </div>
              <div>
                <span class="text-gray-400 block">الزمن المتوقع (ETA)</span>
                <span id="telemetry-eta" class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">— دقيقة</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- الرسوم البيانية التحليلية الـ 3 -->
      <div class="lg:col-span-5 flex flex-col gap-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
            <h3 class="font-bold text-sm mb-2 text-gray-900 dark:text-white flex items-center gap-1.5">
              <i data-lucide="pie-chart" class="w-4 h-4 text-masari-sky"></i>
              توزيع الرحلات حسب الحالة
            </h3>
            <div class="h-44 relative flex items-center justify-center">
              <canvas id="chart-rides-distribution"></canvas>
            </div>
          </div>

          <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
            <h3 class="font-bold text-sm mb-2 text-gray-900 dark:text-white flex items-center gap-1.5">
              <i data-lucide="users" class="w-4 h-4 text-amber-500"></i>
              توزيع السائقين حسب التوفر
            </h3>
            <div class="h-44 relative flex items-center justify-center">
              <canvas id="chart-drivers-availability"></canvas>
            </div>
          </div>
        </div>

        <div class="bg-white dark:bg-masari-gray rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-700 flex-1">
          <h3 class="font-bold text-sm mb-2 text-gray-900 dark:text-white flex items-center gap-1.5">
            <i data-lucide="bar-chart-3" class="w-4 h-4 text-emerald-500"></i>
            مقارنة أداء وإيرادات فئات المركبات (YER)
          </h3>
          <div class="h-48 relative flex items-center justify-center">
            <canvas id="chart-category-performance"></canvas>
          </div>
        </div>
      </div>
    </div>

    <!-- جدول أحدث الرحلات والنشاطات الإدارية -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div class="lg:col-span-7 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <h3 class="font-bold text-base text-gray-900 dark:text-white flex items-center gap-2">
            <i data-lucide="route" class="w-5 h-5 text-masari-blue dark:text-masari-sky"></i>
            أحدث الرحلات المسجلة في إب
          </h3>
          <button onclick="Router.navigate('rides')" class="text-xs font-semibold text-masari-blue dark:text-masari-sky hover:underline flex items-center gap-1">
            عرض سجل الرحلات
            <i data-lucide="chevron-left" class="w-4 h-4"></i>
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-sm">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-3.5"># الرحلة</th>
                <th class="p-3.5">الراكب</th>
                <th class="p-3.5">السائق</th>
                <th class="p-3.5">الحالة</th>
                <th class="p-3.5">وقت الإنشاء</th>
              </tr>
            </thead>
            <tbody id="recent-rides-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="5" class="p-6 text-center text-gray-400">جارٍ جلب الرحلات...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="lg:col-span-5 bg-white dark:bg-masari-gray rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div class="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <h3 class="font-bold text-base text-gray-900 dark:text-white flex items-center gap-2">
            <i data-lucide="shield-check" class="w-5 h-5 text-emerald-500"></i>
            أحدث عمليات سجل التدقيق الإداري
          </h3>
          <button onclick="Router.navigate('system')" class="text-xs font-semibold text-masari-blue dark:text-masari-sky hover:underline">
            سجل التدقيق الكامل
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-right text-xs">
            <thead class="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-semibold">
              <tr>
                <th class="p-3">#</th>
                <th class="p-3">المشرف</th>
                <th class="p-3">العملية</th>
                <th class="p-3">الجدول</th>
              </tr>
            </thead>
            <tbody id="recent-audit-body" class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr><td colspan="4" class="p-6 text-center text-gray-400">جارٍ جلب النشاطات...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();

  initLiveMap();
  await loadDashboardKPIs();

  document.getElementById('refresh-kpis-btn')?.addEventListener('click', async () => {
    await loadDashboardKPIs();
    Toast.success('تم تحديث المؤشرات والرسوم البيانية بنجاح');
  });
});

let liveMapInstance = null;
let driverMarkersMap = new Map();
let driverLocationTimes = new Map();
let driverAvailability = new Map();
let mapRefreshTimer = null;
let staleTimer = null;
let shortLineLayer = null;
let selectedDriver = null;
let ridesChartInstance = null;
let driversChartInstance = null;
let categoryChartInstance = null;

// طبقة خريطة مدينة إب الجغرافية المحلية (تعمل فوراً بدون إنترنت وبدقة Web Mercator في جميع مستويات التكبير)
function createIbbLocalBaseLayer() {
  const IBB_GREEN_ZONES = [
    // مرتفعات ومنتزهات جبل بعدان شرق المدينة
    [[14.002, 44.191], [14.002, 44.220], [13.940, 44.220], [13.940, 44.194], [13.962, 44.189], [13.982, 44.188]],
    // مرتفعات جبل ربي غرب المدينة
    [[13.974, 44.148], [13.974, 44.167], [13.946, 44.171], [13.942, 44.148]],
    // الحرم الجامعي والمنطقة الخضراء بجامعة إب
    [[13.9935, 44.1665], [13.9935, 44.1745], [13.9865, 44.1745], [13.9865, 44.1665]],
    // حدائق ومنتزهات السبل والمحافظة
    [[13.9745, 44.1805], [13.9745, 44.1840], [13.9705, 44.1840], [13.9705, 44.1805]]
  ];

  const IBB_URBAN_ZONES = [
    [[13.994, 44.168], [13.993, 44.188], [13.978, 44.191], [13.958, 44.191], [13.943, 44.194], [13.943, 44.175], [13.962, 44.170], [13.980, 44.168]]
  ];

  const IBB_WADIS = [
    // سائلة إب ووادي السحول
    [[13.942, 44.182], [13.955, 44.178], [13.968, 44.1735], [13.980, 44.171], [13.993, 44.1675], [14.008, 44.164]]
  ];

  // شبكة الشوارع الفرعية والأحياء السكنية في مدينة إب
  const IBB_LOCAL_STREETS = [
    [[13.9870, 44.1680], [13.9870, 44.1860]],
    [[13.9840, 44.1690], [13.9840, 44.1880]],
    [[13.9810, 44.1690], [13.9810, 44.1890]],
    [[13.9755, 44.1680], [13.9755, 44.1920]],
    [[13.9721, 44.1690], [13.9721, 44.1910]],
    [[13.9690, 44.1700], [13.9690, 44.1920]],
    [[13.9660, 44.1710], [13.9660, 44.1920]],
    [[13.9625, 44.1720], [13.9625, 44.1910]],
    [[13.9590, 44.1730], [13.9590, 44.1910]],
    [[13.9550, 44.1750], [13.9550, 44.1920]],
    [[13.9500, 44.1770], [13.9500, 44.1930]],
    // شوارع طولية فرعية
    [[13.9910, 44.1725], [13.9560, 44.1725]],
    [[13.9900, 44.1765], [13.9520, 44.1765]],
    [[13.9890, 44.1795], [13.9500, 44.1795]],
    [[13.9880, 44.1820], [13.9480, 44.1820]],
    [[13.9860, 44.1865], [13.9470, 44.1865]],
    [[13.9830, 44.1895], [13.9460, 44.1895]],
    [[13.9790, 44.1935], [13.9620, 44.1935]]
  ];

  // الشرايين والطرق الرئيسية في محافظة إب
  const IBB_MAIN_ROADS = [
    {
      type: 'trunk',
      points: [
        [14.0060, 44.1665], [13.9960, 44.1688], [13.9895, 44.1704],
        [13.9840, 44.1775], [13.9782, 44.1842], [13.9720, 44.1850],
        [13.9667, 44.1858], [13.9585, 44.1880], [13.9510, 44.1902],
        [13.9450, 44.1920], [13.9360, 44.1945]
      ]
    },
    {
      type: 'primary',
      // الخط الدائري الغربي
      points: [
        [13.9895, 44.1704], [13.9850, 44.1725], [13.9810, 44.1750],
        [13.9750, 44.1745], [13.9685, 44.1748], [13.9610, 44.1765],
        [13.9525, 44.1815], [13.9450, 44.1920]
      ]
    },
    {
      type: 'primary',
      // شارع الثلاثين - طلعة مستشفى الثورة العام - وسط المدينة
      points: [
        [13.9865, 44.1748], [13.9850, 44.1750], [13.9810, 44.1750],
        [13.9780, 44.1765], [13.9740, 44.1772], [13.9721, 44.1783],
        [13.9692, 44.1815], [13.9667, 44.1858]
      ]
    },
    {
      type: 'primary',
      // شارع العدين (جولة العدين - الدائري - خط العدين غرباً)
      points: [
        [13.9782, 44.1842], [13.9780, 44.1790], [13.9780, 44.1750],
        [13.9772, 44.1690], [13.9755, 44.1580]
      ]
    },
    {
      type: 'secondary',
      // خط جبل بعدان والمنتزهات الشرقية (يمر بموقع السائق #3)
      points: [
        [13.9782, 44.1842], [13.9762, 44.1905], [13.9731, 44.1984],
        [13.9710, 44.2060]
      ]
    },
    {
      type: 'secondary',
      // شارع المحافظة - السبل - المعاين
      points: [
        [13.9721, 44.1783], [13.9722, 44.1850], [13.9725, 44.1915],
        [13.9667, 44.1833], [13.9605, 44.1835], [13.9525, 44.1815]
      ]
    },
    {
      type: 'secondary',
      // خط مفرق جبلة التاريخية جنوب غرب إب
      points: [
        [13.9610, 44.1765], [13.9540, 44.1730], [13.9440, 44.1680]
      ]
    }
  ];

  const IBB_ROUNDABOUTS = [
    [13.9782, 44.1842], // جولة العدين
    [13.9895, 44.1704], // بوابة جامعة إب
    [13.9810, 44.1750], // تقاطع شارع الثلاثين
    [13.9721, 44.1783], // تقاطع مستشفى الثورة
    [13.9667, 44.1858], // جولة المحافظة / وسط المدينة
    [13.9450, 44.1920]  // مفرق المعاين
  ];

  const IBB_LABELS = [
    { lat: 13.9667, lng: 44.1833, text: 'وسط مدينة إب', size: 13, bold: true, color: '#1e3a8a', minZ: 11 },
    { lat: 13.9789, lng: 44.1842, text: 'جولة العدين', size: 11, bold: true, color: '#92400e', minZ: 12 },
    { lat: 13.9903, lng: 44.1704, text: 'جامعة إب', size: 11, bold: true, color: '#166534', minZ: 12 },
    { lat: 13.9712, lng: 44.1783, text: 'مستشفى الثورة العام', size: 11, bold: true, color: '#991b1b', minZ: 12 },
    { lat: 13.9462, lng: 44.1920, text: 'حي المعاين', size: 11, bold: true, color: '#92400e', minZ: 12 },
    { lat: 13.9815, lng: 44.1750, text: 'شارع الثلاثين', size: 11, bold: false, color: '#334155', minZ: 13 },
    { lat: 13.9752, lng: 44.1715, text: 'الخط الدائري الغربي', size: 10, bold: false, color: '#475569', minZ: 13 },
    { lat: 13.9842, lng: 44.1815, text: 'الشارع العام (صنعاء - تعز)', size: 10, bold: false, color: '#475569', minZ: 13 },
    { lat: 13.9775, lng: 44.1710, text: 'شارع العدين', size: 10, bold: false, color: '#475569', minZ: 13 },
    { lat: 13.9742, lng: 44.1965, text: 'طريق جبل بعدان', size: 10, bold: false, color: '#166534', minZ: 12 },
    { lat: 13.9830, lng: 44.1985, text: 'مرتفعات بعدان الخضراء', size: 11, bold: true, color: '#15803d', minZ: 12 },
    { lat: 13.9620, lng: 44.1620, text: 'جبل ربي', size: 11, bold: true, color: '#15803d', minZ: 12 },
    { lat: 13.9835, lng: 44.1695, text: 'مديرية الظهار', size: 12, bold: true, color: '#475569', minZ: 12 },
    { lat: 13.9630, lng: 44.1860, text: 'مديرية المشنة', size: 12, bold: true, color: '#475569', minZ: 12 },
    { lat: 13.9685, lng: 44.1895, text: 'المدينة القديمة', size: 10, bold: false, color: '#64748b', minZ: 13 },
    { lat: 13.9750, lng: 44.1815, text: 'حي السبل', size: 10, bold: false, color: '#64748b', minZ: 13 },
    { lat: 13.9585, lng: 44.1815, text: 'حي الجباجب', size: 10, bold: false, color: '#64748b', minZ: 13 },
    { lat: 13.9510, lng: 44.1730, text: 'طريق جبلة', size: 10, bold: false, color: '#64748b', minZ: 12 }
  ];

  const GridLayerClass = L.GridLayer.extend({
    createTile: function (coords) {
      const tile = document.createElement('canvas');
      const dpr = window.devicePixelRatio || 1;
      tile.width = 256 * dpr;
      tile.height = 256 * dpr;
      tile.style.width = '256px';
      tile.style.height = '256px';

      const ctx = tile.getContext('2d');
      ctx.scale(dpr, dpr);

      const z = coords.z;
      const n = Math.pow(2, z);
      const project = (lat, lng) => {
        const worldX = ((lng + 180) / 360) * n * 256;
        const latRad = (lat * Math.PI) / 180;
        const worldY = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * 256;
        return [worldX - coords.x * 256, worldY - coords.y * 256];
      };

      // 1. خلفية تضاريس الخريطة القياسية (OSM Warm Sand)
      ctx.fillStyle = '#f2efe9';
      ctx.fillRect(0, 0, 256, 256);

      // شبكة إحداثيات جغرافية خفيفة جداً
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 64; g < 256; g += 64) {
        ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(256, g); ctx.stroke();
      }

      const drawPolygon = (ring, fill, stroke) => {
        ctx.beginPath();
        ring.forEach(([lat, lng], i) => {
          const [x, y] = project(lat, lng);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
      };

      // 2. الكتل العمرانية والمناطق الخضراء
      IBB_URBAN_ZONES.forEach((poly) => drawPolygon(poly, '#eae5dd', '#dfd8cc'));
      IBB_GREEN_ZONES.forEach((poly) => drawPolygon(poly, '#d9ead3', '#c2ddb8'));

      // 3. تقسيمات البلوكات السكنية عند مستويات التكبير 13 فما فوق
      if (z >= 13) {
        ctx.fillStyle = '#e3ddd3';
        ctx.strokeStyle = '#d6cfc3';
        ctx.lineWidth = 0.7;
        for (let lat = 13.950; lat <= 13.990; lat += 0.0025) {
          for (let lng = 44.170; lng <= 44.191; lng += 0.0025) {
            const [bx1, by1] = project(lat + 0.0018, lng + 0.0004);
            const [bx2, by2] = project(lat + 0.0004, lng + 0.0019);
            const w = bx2 - bx1;
            const h = by2 - by1;
            if (bx2 >= -20 && bx1 <= 276 && by2 >= -20 && by1 <= 276 && w > 3 && h > 3) {
              ctx.fillRect(bx1, by1, w, h);
              ctx.strokeRect(bx1, by1, w, h);
            }
          }
        }
      }

      const drawPolyline = (pts, color, width, dash = []) => {
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash(dash);
        pts.forEach(([lat, lng], i) => {
          const [x, y] = project(lat, lng);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      };

      // 4. مجرى السائلة والوادي
      const wadiWidth = Math.max(2, (z - 10) * 1.4);
      IBB_WADIS.forEach((w) => drawPolyline(w, '#aadaff', wadiWidth));

      // 5. الشوارع الفرعية داخل الأحياء
      const localWidth = z >= 15 ? 5 : z >= 13 ? 3 : 1.5;
      IBB_LOCAL_STREETS.forEach((st) => {
        drawPolyline(st, '#cfc8bc', localWidth + 1.4);
        drawPolyline(st, '#ffffff', localWidth);
      });

      // 6. الطرق والشرايين الرئيسية (بحواف مزدوجة مطابقة لـ OpenStreetMap)
      IBB_MAIN_ROADS.forEach((road) => {
        const baseW = road.type === 'trunk'
          ? (z >= 15 ? 11 : z >= 13 ? 7.5 : 4.5)
          : road.type === 'primary'
            ? (z >= 15 ? 9 : z >= 13 ? 6 : 3.5)
            : (z >= 15 ? 7 : z >= 13 ? 4.5 : 2.5);
        const casing = road.type === 'trunk' ? '#d9822b' : road.type === 'primary' ? '#d4a038' : '#b8b09c';
        const fill = road.type === 'trunk' ? '#fcd6a4' : road.type === 'primary' ? '#fde6a8' : '#ffffff';
        drawPolyline(road.points, casing, baseW + 2.2);
        drawPolyline(road.points, fill, baseW);
      });

      // 7. الجولات المرورية الرئيسية
      IBB_ROUNDABOUTS.forEach(([lat, lng]) => {
        const [rx, ry] = project(lat, lng);
        if (rx >= -20 && rx <= 276 && ry >= -20 && ry <= 276) {
          const r = z >= 15 ? 7 : z >= 13 ? 5 : 3;
          ctx.beginPath();
          ctx.arc(rx, ry, r, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#d97706';
          ctx.stroke();
        }
      });

      // 8. تسميات الشوارع والأحياء والمعالم بالعربية
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      IBB_LABELS.forEach((lbl) => {
        if (z < lbl.minZ) return;
        const [lx, ly] = project(lbl.lat, lbl.lng);
        if (lx >= -60 && lx <= 316 && ly >= -20 && ly <= 276) {
          ctx.font = `${lbl.bold ? 'bold ' : ''}${lbl.size}px "Noto Sans Arabic", Tahoma, sans-serif`;
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.strokeText(lbl.text, lx, ly);
          ctx.fillStyle = lbl.color;
          ctx.fillText(lbl.text, lx, ly);
        }
      });

      return tile;
    }
  });

  return new GridLayerClass({
    attribution: '© Masari Ibb Local Street Map & OpenStreetMap contributors',
    zIndex: 1
  });
}

function initLiveMap() {
  setTimeout(async () => {
    const mapEl = document.getElementById('live-map');
    if (!mapEl) return;
    if (typeof L === 'undefined') {
      document.getElementById('location-state').textContent = 'تعذر تحميل Leaflet؛ لا يمكن رسم المواقع، ولا يعني ذلك توقف API.';
      return;
    }

    clearInterval(mapRefreshTimer);
    clearInterval(staleTimer);

    if (liveMapInstance) {
      liveMapInstance.remove();
      liveMapInstance = null;
      driverMarkersMap.clear();
      driverLocationTimes.clear();
      driverAvailability.clear();
      selectedDriver = null;
      shortLineLayer = null;
    }

    const IBB_COORDINATES = [13.9667, 44.1833];
    liveMapInstance = L.map('live-map', {
      center: IBB_COORDINATES,
      zoom: 13,
      zoomControl: true
    });

    // إضافة خريطة شوارع وأحياء مدينة إب المحلية كطبقة أساسية مضمونة الظهور دائماً (حتى بدون إنترنت)
    createIbbLocalBaseLayer().addTo(liveMapInstance);

    // إضافة طبقة OpenStreetMap فوقها مع بلاطة شفافة عند انقطاع الإنترنت حتى لا تغطي الخريطة المحلية بلون رمادي
    const TRANSPARENT_TILE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors | Masari Live Radar',
      errorTileUrl: TRANSPARENT_TILE,
      zIndex: 2
    }).on('tileerror', () => {
      const el = document.getElementById('map-tiles-state');
      if (el) {
        el.textContent = 'تم تفعيل خريطة شوارع إب المحلية تلقائياً (وضع العمل بدون إنترنت خارجي — الإحداثيات الحية متصلة بـ API).';
        el.classList.remove('hidden', 'text-rose-700');
        el.classList.add('text-emerald-700', 'dark:text-emerald-400');
      }
    }).addTo(liveMapInstance);

    window.removeEventListener('masari:location:update', handleSocketLocationUpdate);
    window.addEventListener('masari:location:update', handleSocketLocationUpdate);
    window.removeEventListener('masari:availability:update', handleAvailabilityUpdate);
    window.addEventListener('masari:availability:update', handleAvailabilityUpdate);
    window.removeEventListener('masari:reconnected', loadLiveLocations);
    window.addEventListener('masari:reconnected', loadLiveLocations);
    staleTimer = setInterval(refreshMarkerFreshness, 10000);
    mapRefreshTimer = setInterval(() => {
      if (mapEl.isConnected && Auth.hasPermission('rides.track')) loadLiveLocations();
      else { clearInterval(mapRefreshTimer); clearInterval(staleTimer); }
    }, 15000);

    // 1. تحميل المعالم المرجعية في إب من GET /api/v1/locations
    try {
      const locRes = await API.get('/locations');
      if (locRes.success && Array.isArray(locRes.data)) {
        locRes.data.forEach((loc) => {
          if (loc.latitude && loc.longitude) {
            const title = loc.title || loc.name || 'معلم مرجعي';
            const addr = loc.address_text || loc.city || 'محافظة إب';
            const marker = L.circleMarker([loc.latitude, loc.longitude], {
              radius: 6,
              color: '#d97706',
              fillColor: '#f59e0b',
              fillOpacity: 0.9,
              weight: 2
            }).addTo(liveMapInstance);

            marker.bindPopup(`
              <div style="font-family:'Noto Sans Arabic',sans-serif; text-align:right; direction:rtl;">
                <h4 style="font-weight:bold; margin-bottom:2px;">📍 ${title}</h4>
                <p style="margin:0; font-size:11px; color:#6b7280;">${addr}</p>
              </div>
            `);
          }
        });
      }
    } catch (e) {
      console.warn('تعذر تحميل المعالم المرجعية:', e);
    }

    // 2. تحميل المواقع اللحظية الحالية للسائقين إن توفرت الصلاحية
    if (Auth.hasPermission('rides.track')) await loadLiveLocations();
    else document.getElementById('location-state').textContent = 'لا تملك صلاحية rides.track لعرض مواقع السائقين.';

    // 3. تحميل نداءات الاستغاثة النشطة على الخريطة إن توفرت الصلاحية
    if (Auth.hasPermission('sos.manage')) {
      try {
        const sosRes = await API.get('/admin/sos?status=active');
        if (sosRes.success && Array.isArray(sosRes.data)) {
          sosRes.data.forEach((s) => {
            renderSosMapMarker(s);
          });
        }
      } catch (e) {
        /* ignore */
      }
    }

    window.removeEventListener('masari:sos:alert', handleSocketSosAlert);
    window.addEventListener('masari:sos:alert', handleSocketSosAlert);
  }, 120);
}

const escapeMapText = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

async function loadLiveLocations() {
  if (!document.getElementById('live-map') || !Auth.hasPermission('rides.track')) return;
  const res = await API.get('/admin/live-locations');
  const state = document.getElementById('location-state');
  if (!res.success || !Array.isArray(res.data)) {
    if (state) state.textContent = 'تعذر جلب المواقع؛ المعروض آخر بيانات معروفة. ' + (res.error?.message || '');
    return;
  }
  for (const d of res.data) {
    driverAvailability.set(d.driver_id, d.availability_status);
    upsertDriverMapMarker(d.driver_id, d.current_latitude, d.current_longitude, d.updated_at,
      `${d.full_name} — ${d.plate_number || 'لا توجد مركبة نشطة'} (#${d.vehicle_id || '—'})`);
    const marker = driverMarkersMap.get(Number(d.driver_id));
    if (marker) marker.rideId = d.ride_id;
  }
  if (state) state.textContent = `آخر جلب عبر HTTP: ${new Date().toLocaleString('ar-YE')} — ${res.data.length} موقع معروف. حالة التوفر مستقلة عن حداثة GPS.`;
  refreshMarkerFreshness();
}

function refreshMarkerFreshness() {
  const lines = [];
  for (const [driverId, marker] of driverMarkersMap) {
    const observed = driverLocationTimes.get(driverId);
    const stale = !observed || Date.now() - observed > 60000;
    marker.setOpacity(stale ? 0.45 : 1);
    const when = observed ? new Date(observed).toLocaleString('ar-YE') : 'غير معروف';
    const availability = driverAvailability.get(driverId) || 'غير معروف';
    const {lat,lng} = marker.getLatLng();
    const text = `آخر موقع للمركبة — سائق #${driverId} | ${marker.rideId ? `رحلة #${marker.rideId}` : 'لا توجد رحلة مرتبطة'} | (${lat}, ${lng}) | رصد السائق: ${when} | ${stale ? 'موقع قديم' : 'موقع حديث'}`;
    lines.push(text);
    marker.bindPopup(`<div dir="rtl"><b>${escapeMapText(marker.masariLabel)}</b><br>${escapeMapText(text)}<br>توفر للعمل: ${escapeMapText(availability)}</div>`);
  }
  const readings=document.getElementById('location-readings');
  if(readings) readings.replaceChildren(...lines.map(t=>{const p=document.createElement('p');p.textContent=t;return p}));
}

function upsertDriverMapMarker(driverId, lat, lng, observedAt, labelText = '') {
  if (!liveMapInstance || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || !observedAt) return false;
  const time = Date.parse(observedAt);
  if (!Number.isFinite(time) || time < (driverLocationTimes.get(Number(driverId)) || 0)) return false;
  let marker = driverMarkersMap.get(Number(driverId));
  if (!marker) {
    marker = L.marker([lat, lng], {
      icon: L.divIcon({
        className: 'driver-live-icon',
        html: `<div style="background:#1e3a8a; color:white; border:2px solid #38bdf8; border-radius:50%; width:32px; height:32px; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 10px rgba(0,0,0,0.3); font-size:15px;">🚗</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      })
    }).addTo(liveMapInstance);
    driverMarkersMap.set(Number(driverId), marker);
    marker.on('click',()=>{selectedDriver=Number(driverId); if(shortLineLayer) shortLineLayer.setLatLngs([]);document.getElementById('ride-live-telemetry')?.classList.add('hidden')});
  } else {
    marker.setLatLng([lat, lng]);
  }
  if (labelText) marker.masariLabel = labelText;
  driverLocationTimes.set(Number(driverId), time);
  refreshMarkerFreshness();
  return true;
}

function handleAvailabilityUpdate(e) {
  if (!e.detail) return;
  driverAvailability.set(Number(e.detail.user_id), e.detail.availability_status);
  refreshMarkerFreshness();
}

function renderSosMapMarker(sosData) {
  if (!liveMapInstance || !sosData.latitude || !sosData.longitude) return;
  const id = sosData.sos_id || sosData.alert_id || '';
  const name = sosData.triggered_by_name || sosData.passenger_name || 'مستخدم';
  const sosMarker = L.circleMarker([sosData.latitude, sosData.longitude], {
    radius: 13,
    color: '#dc2626',
    fillColor: '#ef4444',
    fillOpacity: 0.9,
    weight: 3
  }).addTo(liveMapInstance);

  sosMarker.bindPopup(`
    <div style="font-family:'Noto Sans Arabic',sans-serif; text-align:right; direction:rtl; color:#b91c1c;">
      <h3 style="font-weight:bold; margin-bottom:4px;">🚨 نداء استغاثة طارئ #${id}</h3>
      <p style="margin:0; font-size:12px; color:#1f2937;">المُبلّغ: ${name} (رحلة #${sosData.ride_id || '—'})</p>
    </div>
  `);
  return sosMarker;
}

function handleSocketLocationUpdate(e) {
  if (!liveMapInstance || !e.detail) return;
  const {
    ride_id,
    driver_id,
    lat,
    lng,
    speed_kmh,
    ride_status,
    remaining_distance_km,
    eta_minutes,
    short_line
  } = e.detail;
  if (!Auth.hasPermission('rides.track')) return;

  if (!upsertDriverMapMarker(driver_id, lat, lng, e.detail.timestamp)) return;
  if (!ride_id || selectedDriver !== Number(driver_id)) return;
  if (driverMarkersMap.get(Number(driver_id))?.rideId !== Number(ride_id)) return;

  if (Array.isArray(short_line) && short_line.length >= 2) {
    const latLngs = short_line.map((pt) => (Array.isArray(pt) ? pt : [pt.lat, pt.lng]));
    if (shortLineLayer) {
      shortLineLayer.setLatLngs(latLngs);
    } else {
      shortLineLayer = L.polyline(latLngs, {
        color: '#2563eb',
        weight: 4,
        dashArray: '6, 8',
        opacity: 0.85
      }).addTo(liveMapInstance);
    }
  }

  const telemetry = document.getElementById('ride-live-telemetry');
  if (telemetry) {
    telemetry.classList.remove('hidden');
    document.getElementById('telemetry-ride-id').textContent = ride_id || '—';
    document.getElementById('telemetry-ride-status').textContent = ride_status || '—';
    document.getElementById('telemetry-driver-id').textContent = driver_id || '—';
     document.getElementById('telemetry-speed').textContent = speed_kmh != null ? Number(speed_kmh).toFixed(0) : '—';
    document.getElementById('telemetry-remaining-km').textContent =
      remaining_distance_km !== undefined ? `${Number(remaining_distance_km).toFixed(2)} كم` : '—';
    document.getElementById('telemetry-eta').textContent =
      eta_minutes !== undefined ? `${Number(eta_minutes).toFixed(0)} دقيقة` : '—';
  }
}

function handleSocketSosAlert(e) {
  if (!liveMapInstance || !e.detail) return;
  const marker = renderSosMapMarker(e.detail);
  if (marker) {
    marker.openPopup();
    liveMapInstance.setView([e.detail.latitude, e.detail.longitude], 15);
  }
}

async function loadDashboardKPIs() {
  try {
    const res = await API.get('/admin/dashboard/kpis');
    if (!res.success || !res.data) {
      Toast.error(res.error?.message || 'تعذر جلب مؤشرات لوحة التحكم');
      return;
    }

    const { kpis = {}, analytics = {} } = res.data;

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val !== null && val !== undefined ? val : '0';
    };

    setVal('kpi-passengers', kpis.total_passengers);
    setVal('kpi-approved-drivers', kpis.approved_drivers);
    setVal('kpi-pending-drivers', kpis.pending_drivers);
    setVal('kpi-online-drivers', kpis.online_drivers);
    setVal('kpi-active-rides', kpis.active_rides);
    setVal('kpi-completed-rides', kpis.completed_rides);
    setVal(
      'kpi-total-fares',
      kpis.total_fares_yer !== undefined ? Number(kpis.total_fares_yer).toLocaleString('ar-YE') : '0'
    );
    setVal('kpi-open-complaints', kpis.open_complaints);
    setVal('kpi-open-lost-items', kpis.open_lost_items);
    setVal('kpi-active-sos', kpis.active_sos);

    const sosBox = document.getElementById('kpi-sos-container');
    if (sosBox) {
      if (Number(kpis.active_sos) > 0) {
        sosBox.classList.add('border-red-500', 'bg-red-50', 'dark:bg-red-950/30');
      } else {
        sosBox.classList.remove('border-red-500', 'bg-red-50', 'dark:bg-red-950/30');
      }
    }

    renderRidesDistributionChart(analytics.rides_by_status || []);
    renderDriversAvailabilityChart(analytics.drivers_by_availability_status || []);
    renderCategoryPerformanceChart(analytics.category_performance || []);
    renderRecentRides(analytics.recent_rides || []);
    renderRecentAudit(analytics.recent_admin_activity || []);
  } catch (err) {
    console.error('خطأ أثناء جلب مؤشرات لوحة التحكم:', err);
  }
}

function renderRidesDistributionChart(distribution) {
  const canvas = document.getElementById('chart-rides-distribution');
  if (!canvas || typeof Chart === 'undefined') return;

  const labelsMap = {
    accepted: 'مقبولة',
    arriving: 'في الطريق للراكب',
    in_progress: 'جارية',
    completed: 'مكتملة',
    cancelled: 'ملغاة'
  };

  const colorsMap = {
    accepted: '#38bdf8',
    arriving: '#f59e0b',
    in_progress: '#3b82f6',
    completed: '#10b981',
    cancelled: '#ef4444'
  };

  const labels = distribution.map((d) => labelsMap[d.status || d.ride_status] || d.status || d.ride_status);
  const data = distribution.map((d) => Number(d.count));
  const bgColors = distribution.map((d) => colorsMap[d.status || d.ride_status] || '#94a3b8');

  if (ridesChartInstance) ridesChartInstance.destroy();

  ridesChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: labels.length ? labels : ['لا توجد رحلات'],
      datasets: [
        {
          data: data.length ? data : [1],
          backgroundColor: bgColors.length ? bgColors : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 11, font: { family: 'Noto Sans Arabic', size: 11 } } }
      }
    }
  });
}

function renderDriversAvailabilityChart(distribution) {
  const canvas = document.getElementById('chart-drivers-availability');
  if (!canvas || typeof Chart === 'undefined') return;

  const labelsMap = {
    online: 'متصل (Online)',
    on_trip: 'في رحلة (On Trip)',
    offline: 'غير متصل (Offline)'
  };
  const colorsMap = {
    online: '#10b981',
    on_trip: '#3b82f6',
    offline: '#94a3b8'
  };

  const labels = distribution.map((d) => labelsMap[d.status] || d.status);
  const data = distribution.map((d) => Number(d.count));
  const bgColors = distribution.map((d) => colorsMap[d.status] || '#cbd5e1');

  if (driversChartInstance) driversChartInstance.destroy();

  driversChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: labels.length ? labels : ['لا يوجد سائقون'],
      datasets: [
        {
          data: data.length ? data : [1],
          backgroundColor: bgColors.length ? bgColors : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 11, font: { family: 'Noto Sans Arabic', size: 11 } } }
      }
    }
  });
}

function renderCategoryPerformanceChart(categories) {
  const canvas = document.getElementById('chart-category-performance');
  if (!canvas || typeof Chart === 'undefined') return;

  const labels = categories.map((c) => `${c.category_name} (${c.completed_rides || 0} رحلة)`);
  const revenues = categories.map((c) => Number(c.revenue_yer ?? c.total_revenue ?? 0));

  if (categoryChartInstance) categoryChartInstance.destroy();

  categoryChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: labels.length ? labels : ['اقتصادي', 'مريح', 'عائلي'],
      datasets: [
        {
          label: 'الإيراد بالريال اليمني (YER)',
          data: revenues.length ? revenues : [0, 0, 0],
          backgroundColor: ['#3b82f6', '#10b981', '#8b5cf6'],
          borderRadius: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } },
        x: { grid: { display: false } }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

function renderRecentRides(rides) {
  const tbody = document.getElementById('recent-rides-body');
  if (!tbody) return;

  if (!rides || rides.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-gray-400">لا توجد رحلات مسجلة حتى الآن</td></tr>`;
    return;
  }

  const statusBadge = (st) => {
    switch (st) {
      case 'completed':
        return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">مكتملة</span>';
      case 'in_progress':
        return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">جارية</span>';
      case 'arriving':
        return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">في الطريق</span>';
      case 'accepted':
        return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300">مقبولة</span>';
      case 'cancelled':
        return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">ملغاة</span>';
      default:
        return `<span class="px-2.5 py-1 rounded-full text-xs bg-gray-100 text-gray-600">${st}</span>`;
    }
  };

  tbody.innerHTML = rides
    .map(
      (a) => `
    <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
      <td class="p-3.5 font-bold text-masari-blue dark:text-masari-sky">#${a.ride_id}</td>
      <td class="p-3.5 font-medium">${a.passenger_name || '—'}</td>
      <td class="p-3.5">${a.driver_name || '—'}</td>
      <td class="p-3.5">${statusBadge(a.ride_status)}</td>
      <td class="p-3.5 text-xs text-gray-400">${a.created_at ? new Date(a.created_at).toLocaleString('ar-YE') : '—'}</td>
    </tr>
  `
    )
    .join('');
}

function renderRecentAudit(logs) {
  const tbody = document.getElementById('recent-audit-body');
  if (!tbody) return;

  if (!logs || logs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-gray-400">لا توجد عمليات مسجلة بعد</td></tr>`;
    return;
  }

  tbody.innerHTML = logs
    .map(
      (l) => `
    <tr class="hover:bg-gray-50/60 dark:hover:bg-slate-800/60 transition">
      <td class="p-3 font-bold text-masari-blue">#${l.log_id}</td>
      <td class="p-3 font-medium">${l.admin_name || 'مشرف'}</td>
      <td class="p-3"><span class="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-mono text-[11px]">${l.action_type}</span></td>
      <td class="p-3 font-mono text-gray-500">${l.target_table || '—'}</td>
    </tr>
  `
    )
    .join('');
}
