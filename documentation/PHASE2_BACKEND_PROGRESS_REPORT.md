
# وثيقة التقرير الهندسي والتنفيذي الشامل — ما تم إنجازه في مشروع «مساري — Masari»

> **اسم المشروع:** مساري — نظام النقل التشاركي الذكي (Masari Smart Ride-Sharing System)  
> **النطاق الجغرافي:** محافظة إب — الجمهورية اليمنية  
> **تاريخ التحديث:** 17 نوفمبر 2026  
> **الحالة الحالية:** المرحلة الأولى (قاعدة البيانات PostgreSQL 18.3) مكتملة ومحققة 100% ✅ ｜ المرحلة الثانية (الخادم الخلفي Backend): **مكتملة بنسبة 100% (الخطوة الأولى + الدفعات من الأولى إلى العاشرة Batches 1–10)** واختُبرت جميعها بنجاح (**`33/33 pass`** عبر 10 ملفات اختبار تكاملية).

---

## ملخص تنفيذي شامل

تم إنجاز جميع الركائز الإحدى عشرة للمرحلتين الأولى والثانية في المشروع بالكامل:

1. **التحقق الكامل من قاعدة البيانات المركزية (`masari_db` على PostgreSQL 18.3):** فُحصت كافة الكائنات والجداول والقيود والدوال والمشغلات في جلسة قراءة فقط (`default_transaction_read_only = on`) دون أي تعديل على البنية أو البيانات التأسيسية، ورُصدت الفروقات بين الوثائق القديمة والمخطط المعتمد (`database/schema.sql`).
2. **تأسيس وتشغيل واختبار نواة الخادم الخلفي (`backend/` — الخطوة الأولى + الدفعة الأولى Batch 1):** تم بناء الهيكل المعماري الطبقي داخل `backend/src/`، وتثبيت حزم التشغيل الأساسية، وربط الخادم بقاعدة البيانات عبر تجمع اتصالات مُحصّن (`pg.Pool`)، وبناء الثوابت المطابقة للقاعدة، وأدوات الاستجابة الموحدة، ومعالج الأخطاء المركزي المترجم لأخطاء PostgreSQL، ووسائط التحقق وتحديد معدل الطلبات.
3. **نظام المصادقة والتسجيل وإدارة الجلسات والصلاحيات (`backend/` — الدفعة الثانية Batch 2):** تم تثبيت `jsonwebtoken` و `bcryptjs`، وبناء نظام تشفير كلمات المرور المتوافق مع `$2a$10$` (`pgcrypto`)، وتوليد وتدوير التوكنات مع تخزين بصمة `SHA-256` فقط لرمز التحديث، وبناء وسائط المصادقة وحراس الأدوار والصلاحيات (`authenticate`, `authorizeRoles`, `requirePermission`) المرتبطة بـ `vw_user_permissions` و `fn_user_has_role` و `fn_user_has_permission`، وبناء 7 مسارات `/api/v1/auth/*`.
4. **إدارة المستخدمين والأدوار وسجل التدقيق الإداري (`backend/` — الدفعة الثالثة Batch 3):** تم بناء خدمة التدقيق غير القابل للتعديل (`admin_audit_logs`) مع استخراج آمن لعناوين `INET`، وبناء 9 مسارات للملف الشخصي وإدارة المستخدمين والأدوار والصلاحيات وسجل التدقيق (`/api/v1/users/*` و `/api/v1/admin/*`) مع احترام مشغلي `trg_fn_check_user_profile` و `trg_audit_block_update`.
5. **إدارة السائقين والمركبات والوثائق والموقع اللحظي (`backend/` — الدفعة الرابعة Batch 4):** تم بناء 15 مساراً جديداً (8 مسارات خدمة ذاتية للسائق تحت `/api/v1/drivers/*` و7 مسارات إدارة تحت `/api/v1/admin/*`) تشمل إدارة ملف السائق، حالة التوفر (`online` / `offline`)، بث الإحداثيات اللحظية (`driver_realtime_locations`)، تسجيل المركبات وربطها بفئات الخدمة (`vehicle_categories`)، رفع ومراجعة الوثائق (`driver_documents`)، واعتماد/تعليق السائقين مع التوثيق الذري في `admin_audit_logs`.
6. **نظام التسعير المسبق (`fn_calculate_fare` و `pricing_rules`)، فئات المركبات (`vehicle_categories`)، والمعالم المرجعية (`locations`) (`backend/` — الدفعة الخامسة Batch 5):** تم بناء 12 مساراً جديداً (4 مسارات كتالوج وتسعير للمستخدمين تحت `/api/v1/*` و8 مسارات إدارة تحت `/api/v1/admin/*`) تشمل استعراض وإنشاء وتحديث فئات المركبات، وإدارة قواعد التسعير المؤرخة مع احترام الفهرس الجزئي `ux_pricing_one_active_per_category` وقيد `chk_pricing_minimum`، وحاسبة الأجرة المسبقة الحتمية (`POST /api/v1/pricing/estimate`) عبر دالة PostgreSQL **`fn_calculate_fare`** مع حساب المسافة والزمن وأقصر خط (`short_line`)، وإدارة المعالم المرجعية في مدينة إب مع البحث والترتيب حسب القرب الجغرافي.
7. **دورة حياة طلبات الرحلات (`ride_requests`) والرحلات الفعلية (`rides`) ومشغلات آلة الحالة (`State Machine`) (`backend/` — الدفعة السادسة Batch 6):** تم بناء 10 مسارات جديدة (8 مسارات للركاب والسائقين تحت `/api/v1/*` ومساران للإدارة تحت `/api/v1/admin/*`) تتكامل مباشرةً مع مشغلات PostgreSQL الأربعة (`trg_fn_rides_before_insert`, `trg_fn_rides_after_insert`, `trg_fn_rides_before_update`, `trg_fn_rides_after_status_change`)، وتشمل الإنهاء التلقائي للطلبات المنتهية زمنياً (`expires_at < now()`)، البحث عن أقرب السائقين المتاحين، القفل الذري للطلب والسائق عند القبول، التدرج المحكوم في آلة الحالة (`accepted -> arriving -> in_progress -> completed / cancelled`)، الحساب التلقائي للأجرة النهائية ومنح نقاط الولاء، والإلغاء الإداري الموثق في `admin_audit_logs`.
8. **نظام الجودة والسلامة والطوارئ (`ratings`, `complaints`, `lost_items`, `sos_alerts`, `emergency_contacts`) (`backend/` — الدفعة السابعة Batch 7):** تم بناء 19 مساراً جديداً (13 مساراً للمستخدمين تحت `/api/v1/*` و6 مسارات للإدارة تحت `/api/v1/admin/*`) تتكامل مع مشغلات PostgreSQL الأربعة (`trg_fn_ratings_before_insert`, `trg_fn_refresh_driver_rating`, `trg_fn_block_update`, `trg_fn_require_ride_party`)، وتشمل تقييم الرحلات المكتملة وتحديث معدل السائق تلقائياً، تقديم ومعالجة الشكاوى والمفقودات، إطلاق نداءات الاستغاثة `SOS` مع البث اللحظي عبر `Socket.IO` لغرفة العمليات `admin:live-map`، وإدارة جهات وأرقام الطوارئ.
9. **برنامج الولاء والمكافآت (`loyalty_rewards`, `loyalty_transactions`, و `fn_redeem_reward`)، الإشعارات (`notifications`)، مؤشرات الإدارة (`vw_admin_dashboard_kpis`)، وإعدادات النظام (`system_settings`) (`backend/` — الدفعة الثامنة Batch 8):** تم بناء 15 مساراً جديداً (7 مسارات للمستخدمين تحت `/api/v1/*` و8 مسارات للإدارة تحت `/api/v1/admin/*`) تشمل الاستبدال الذري للنقاط عبر دالة PostgreSQL **`fn_redeem_reward`**، وإدارة الإشعارات والبث الفوري عبر `Socket.IO`، وعرض مؤشرات الأداء والتحليلات، وتحديث إعدادات النظام مع ضبط `updated_at = now()` صراحةً وتوثيق التغييرات في `admin_audit_logs`.
10. **طبقة البث والتتبع اللحظي عبر Socket.IO (`backend/src/sockets/` — الدفعة التاسعة Batch 9):** تم ربط `Socket.IO` مع `http.Server` في `server.js` مع دعم الإغلاق الآمن (`Graceful Shutdown`)، وبناء وسيط مصادقة JWT للاتصالات اللحظية (`io.use(...)`)، وتنفيذ أحداث الغرف اللحظية (`ride:join`, `driver:location:send`, `ride:location:update`, `passenger:location:send`, وغرفة المراقبة الإدارية `admin:live-map`) مع حساب المسافة المتبقية وأقصر خط (`short_line`) والزمن المتوقع (`ETA`) عبر `geo.js` والحفظ الذكي المجدول (`Throttled DB Sync` كل 5 ثوانٍ) في `driver_realtime_locations` و `ride_tracking`.
11. **توثيق `OpenAPI 3.0.3 / Swagger UI` والاختبار التكاملي الشامل النهائي (`End-to-End Verification` — الدفعة العاشرة Batch 10):** تم بناء مواصفة `OpenAPI 3.0.3` الشاملة في `src/docs/openapi.spec.js`، وتقديمها عبر `GET /api/v1/openapi.json` وواجهة `Swagger UI` التفاعلية في `GET /api/v1/docs`، وتنفيذ اختبار الرحلة الذهبية الكاملة (`tests/e2e.openapi.test.js`) واجتياز جميع الاختبارات الآلية بنسبة 100% (**`33/33 pass`** عبر 10 ملفات اختبار).

---

## أولاً: ما تم فحصه وتأكيده في قاعدة البيانات المركزية (`PostgreSQL 18.3 - masari_db`)

تم الفحص الفعلي لكلٍ من الملف المرجعي [`database/schema.sql`](../database/schema.sql) والكتالوج الحي لقاعدة البيانات `masari_db` على PostgreSQL 18.3 (`TimeZone = Asia/Aden`)، وتأكّدت الأرقام والحقائق التالية:

| العنصر في القاعدة | العدد الفعلي المُتحقَّق منه | ملاحظات فنية |
| :--- | :---: | :--- |
| **الجداول الأساسية (`BASE TABLE`)** | **26 جدولاً** | موزعة على 5 نطاقات وظيفية (بدلاً من 21 المذكورة في بعض النصوص القديمة) |
| **الأنواع المخصصة (`ENUM Types`)** | **16 نوعاً** | تفرض قيم الحالات والأنواع على مستوى المحرك |
| **المفاتيح الأجنبية (`FOREIGN KEY`)** | **45 قيداً** | تشمل مفاتيح مركبة لضمان ملكية السائق للمركبة وتطابق الراكب والتسعيرة |
| **قيود التحقق (`CHECK Constraints`)** | **60 قيداً** | لحماية الصيغ، الحدود المالية، التقييمات، وإثباتات الإلغاء والحل |
| **الفهارس (`Indexes`)** | **67 فهرساً** | تشمل فهارس القيود + **29 فهرساً مستقلاً** (منها فهارس جزئية لمنع تعدد الرحلات النشطة) |
| **الدوال المخصصة (`Functions`)** | **15 دالة** | 6 دوال منطق وتحقق + 9 دوال مشغلات `TRIGGER` (باستبعاد دوال إضافة `pgcrypto`) |
| **المشغلات التلقائية (`Triggers`)** | **26 مشغلاً** | تشمل 4 مشغلات `CONSTRAINT/DEFERRED` لضمان اتساق المستخدم مع دوره وملفه |
| **العروض الذكية (`Views`)** | **2 عرضان** | `vw_user_permissions` و `vw_admin_dashboard_kpis` |

### 1. توزيع الجداول الـ 26 على النطاقات الخمسة

1. **نطاق الهوية والصلاحيات (7 جداول):**
   `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `passengers`, `drivers`
2. **نطاق الأسطول والوثائق والتسعير والمواقع (5 جداول):**
   `vehicle_categories`, `vehicles`, `driver_documents`, `pricing_rules`, `locations`
3. **نطاق تشغيل الرحلات والتتبع (4 جداول):**
   `ride_requests`, `rides`, `ride_tracking`, `driver_realtime_locations`
4. **نطاق الجودة والسلامة (5 جداول):**
   `ratings`, `complaints`, `lost_items`, `sos_alerts`, `emergency_contacts`
5. **نطاق الولاء والإشعارات والإدارة (5 جداول):**
   `loyalty_rewards`, `loyalty_transactions`, `notifications`, `admin_audit_logs`, `system_settings`

### 2. حصر الدوال والمشغلات والعروض الموجودة فعلياً

* **الدوال المستدعاة مباشرة من Backend:**
  * `fn_user_has_permission(p_user_id, p_permission_key)` ← تفيد هل المستخدم `active` ويملك الصلاحية.
  * `fn_user_has_role(p_user_id, p_role_code)` ← تفحص امتلاك دور معين.
  * `fn_calculate_fare(p_pricing_id, p_distance_km, p_duration_min)` ← تحسب الأجرة التقديرية والنهائية.
  * `fn_redeem_reward(p_passenger_id, p_reward_id)` ← تستبدل نقاط الولاء بمكافأة ذرياً مع قفل `FOR UPDATE`.
* **المشغلات التلقائية التي تحكم المنطق داخل PostgreSQL (دون تكرارها في Node.js):**
  * `fn_check_user_profile` و `trg_fn_check_user_profile`: يتحققان عند `COMMIT` (`DEFERRABLE INITIALLY DEFERRED`) من امتلاك كل مستخدم دوراً واحداً على الأقل وتطابق دور `passenger`/`driver` مع سجلات `passengers`/`drivers`.
  * `trg_fn_rides_before_insert` و `trg_fn_rides_after_insert`: قفل الطلب والسائق `FOR UPDATE`، التحقق من الحالة والمهلة والفئة، تعبئة `passenger_id` و `accepted_at`، وتحديث الطلب إلى `accepted` والسائق إلى `on_trip`.
  * `trg_fn_rides_before_update` و `trg_fn_rides_after_status_change`: حراسة آلة حالات الرحلة (`accepted → arriving → in_progress → completed/cancelled`)، احتساب المدة و `final_fare`، منح نقاط الولاء وتحديث عدادات الرحلات، وإعادة السائق إلى `online`.
  * `trg_fn_ratings_before_insert` و `trg_fn_refresh_driver_rating`: التحقق من اكتمال الرحلة وأطرافها وتحديث `drivers.rating_avg` و `drivers.total_ratings`.
  * `trg_fn_require_ride_party`: التحقق من أن مقدّم الشكوى أو بلاغ المفقود أو `SOS` طرف في الرحلة (مع اشتراط نشاط الرحلة لـ `SOS`).
  * `trg_fn_block_update`: منع تعديل التقييمات `ratings` ومنع تعديل أو حذف `admin_audit_logs`.
  * `fn_set_updated_at`: تحديث `updated_at` تلقائياً في 11 جدولاً.
* **العروض (`Views`):**
  * `vw_user_permissions`: تجميع أدوار وصلاحيات كل مستخدم.
  * `vw_admin_dashboard_kpis`: مؤشرات الأداء العشرة للوحة الإدارة.

### 3. مطابقة البيانات التأسيسية (`Seed Data`) ونتائج فحص `scripts/verify_postgres.ps1`

* **عدد السجلات التأسيسية المتحقَّق منه:** `6` مستخدمين، `7` أدوار، `41` صلاحية، `63` ربط دور-صلاحية، `2` راكب، `2` سائق، `2` مركبة، `4` وثائق سائقين، `3` قواعد تسعير، `2` طلبات رحلات، `2` رحلات (`1` مكتملة و`1` جارية)، `3` نقاط تتبع، `2` تقييمات، `2` حركات ولاء، `2` إشعارات، `2` سجلات تدقيق إداري، `6` إعدادات نظام.
* **صيغة كلمات المرور المخزنة:** `$2a$10$` بطول `60` محرفاً عبر `pgcrypto` (`crypt(..., gen_salt('bf', 10))`).
* **مخرجات `scripts/verify_postgres.ps1` الفعلية:**
  * إجمالي الجداول: `26`
  * مؤشرات `vw_admin_dashboard_kpis`: ركاب `2` | سائقون معتمدون `2` | قيد المراجعة `0` | متصلون `1` | رحلات نشطة `1` | مكتملة `1` | إجمالي الأجرة `1720.00` ريال | شكاوى مفتوحة `0` | مفقودات مفتوحة `1` | استغاثات نشطة `1`.
  * فحص RBAC للمدير (`admin@masari.ye` مع `'drivers.approve'`): `t` (`true`).
  * رصيد ولاء الراكبة سارة إبراهيم القاضي: `7` نقاط (`17` مكتسبة − `10` مستبدلة)، إجمالي الرحلات `1`.

---

## ثانياً: ما تم بناؤه وتنفيذه برمجياً في الخادم الخلفي (`backend/`)

تم إنجاز **الخطوة الأولى (الأساس التشغيلي)** ثم **جميع الدفعات من الأولى إلى العاشرة (Batches 1–10)** وفق معمارية الطبقات النظيفة.

### 1. شجرة الملفات المنفذة حالياً داخل `backend/`

```text
backend/
├── config/
│   └── db.js                                 # إعادة تصدير وحدة قاعدة البيانات للتوافق الخلفي
├── src/
│   ├── config/
│   │   ├── env.js                            # قراءة والتحقق من متغيرات البيئة (DB + JWT + Bcrypt)
│   │   └── db.js                             # تجمع اتصالات pg.Pool + withTransaction + query
│   ├── constants/
│   │   ├── enums.js                          # ثوابت الـ 16 ENUM المطابقة لـ schema.sql
│   │   └── permissions.js                    # ثوابت الأدوار الـ 7 والصلاحيات الـ 41
│   ├── controllers/
│   │   ├── auth.controller.js                # متحكم مسارات المصادقة السبعة (/api/v1/auth/*)
│   │   ├── driver.controller.js              # متحكم مسارات السائقين والمركبات والوثائق والموقع اللحظي
│   │   ├── pricing.controller.js             # متحكم التسعير المسبق وفئات المركبات والمعالم المرجعية
│   │   ├── ride.controller.js                # متحكم دورة حياة طلبات الرحلات والرحلات الفعلية
│   │   ├── safety.controller.js              # متحكم الجودة والسلامة والطوارئ (تقييمات، شكاوى، مفقودات، SOS، جهات طوارئ)
│   │   ├── system.controller.js              # متحكم الولاء والمكافآت والإشعارات ومؤشرات KPIs وإعدادات النظام
│   │   └── user.controller.js                # متحكم الملف الشخصي وإدارة المستخدمين والأدوار وسجل التدقيق
│   ├── docs/
│   │   └── openapi.spec.js                   # مواصفة OpenAPI 3.0.3 الشاملة لجميع مسارات الـ API وأحداث Socket.IO
│   ├── middlewares/
│   │   ├── auth.middleware.js                # authenticate + authorizeRoles + requirePermission
│   │   ├── error.middleware.js               # معالج 404 + المعالج المركزي ومترجم أخطاء PostgreSQL
│   │   ├── rateLimiter.middleware.js         # تحديد معدل الطلبات في الذاكرة
│   │   ├── rbac.middleware.js                # إعادة تصدير وسطاء التحقق من الأدوار والصلاحيات
│   │   └── validate.middleware.js            # وسيط التحقق من صحة المدخلات
│   ├── routes/
│   │   ├── index.js                          # راوتر /api/v1 ومعالج فحص الصحة وربط المسارات العامة والإدارية والتوثيق
│   │   ├── auth.routes.js                    # تعريف مسارات المصادقة السبعة وربطها بالوسائط
│   │   ├── docs.routes.js                    # مسارات التوثيق التفاعلي (/api/v1/openapi.json و /api/v1/docs)
│   │   ├── driver.routes.js                  # تعريف مسارات /drivers/* و /admin/* الخاصة بالسائقين والمركبات والوثائق
│   │   ├── pricing.routes.js                 # تعريف مسارات الفئات والمعالم وحاسبة الأجرة المسبقة ومسارات إدارتها (12 مساراً)
│   │   ├── ride.routes.js                    # تعريف مسارات طلبات الرحلات والرحلات الفعلية وإدارتها (10 مسارات)
│   │   ├── safety.routes.js                  # تعريف مسارات التقييمات والشكاوى والمفقودات والاستغاثات وجهات الطوارئ (19 مساراً)
│   │   ├── system.routes.js                  # تعريف مسارات الولاء والإشعارات ومؤشرات KPIs وإعدادات النظام (15 مساراً)
│   │   └── user.routes.js                    # تعريف مسارات /users/* و /admin/* التسعة وربطها بالصلاحيات
│   ├── services/
│   │   ├── audit.service.js                  # التوثيق في admin_audit_logs واستعراض سجل التدقيق
│   │   ├── auth.service.js                   # منطق التسجيل الذري، الدخول، التدوير، الخروج، وتغيير كلمة المرور
│   │   ├── driver.service.js                 # منطق إدارة السائقين والمركبات والوثائق والتوفر والموقع اللحظي
│   │   ├── pricing.service.js                # منطق التسعير المسبق (fn_calculate_fare) وفئات المركبات والمعالم المرجعية
│   │   ├── ride.service.js                   # منطق طلبات الرحلات والرحلات الفعلية والتكامل مع مشغلات State Machine
│   │   ├── safety.service.js                 # منطق التقييمات والشكاوى والمفقودات ونداءات الاستغاثة وجهات الطوارئ
│   │   ├── system.service.js                 # منطق برنامج الولاء (fn_redeem_reward) والإشعارات والـ KPIs وإعدادات النظام
│   │   └── user.service.js                   # منطق تحديث الملف الشخصي وإدارة المستخدمين والأدوار والحالة
│   ├── sockets/
│   │   ├── index.js                          # تهيئة خادم Socket.IO ووسيط مصادقة JWT والإغلاق الآمن
│   │   └── tracking.socket.js                # معالجات غرف الرحلات والبث اللحظي والحفظ الذكي (Throttled DB Sync)
│   ├── utils/
│   │   ├── AppError.js                       # فئة الخطأ التشغيلي الموحدة
│   │   ├── apiResponse.js                    # دوال sendSuccess و sendPaginated
│   │   ├── asyncHandler.js                   # تغليف الدوال غير المتزامنة
│   │   ├── geo.js                            # حسابات المسافة الجغرافية والزمن (Haversine)
│   │   ├── jwt.js                            # توليد وفحص وتدوير وإبطال التوكنات + بصمة SHA-256
│   │   └── password.js                       # تشفير والتحقق عبر bcryptjs المتوافق مع pgcrypto
│   ├── validators/
│   │   ├── auth.validator.js                 # مخططات التحقق من مدخلات التسجيل والدخول وكلمة المرور
│   │   ├── driver.validator.js               # مخططات التحقق لملف السائق والمركبات والوثائق والتوفر والموقع
│   │   ├── pricing.validator.js              # مخططات التحقق لحاسبة الأجرة وفئات المركبات وقواعد التسعير والمعالم
│   │   ├── ride.validator.js                 # مخططات التحقق لطلبات الرحلات وقبولها وتحديث حالة الرحلة وإلغائها
│   │   ├── safety.validator.js               # مخططات التحقق للتقييمات والشكاوى والمفقودات والاستغاثات وجهات الطوارئ
│   │   ├── system.validator.js               # مخططات التحقق للولاء والمكافآت والإشعارات وإعدادات النظام
│   │   └── user.validator.js                 # مخططات التحقق لملف المستخدم وإدارة الحسابات والأدوار وسجل التدقيق
│   └── app.js                                # تعريف تطبيق Express (Helmet, CORS, JSON, Routes, Errors)
├── tests/
│   ├── health.test.js                        # اختبارات الدفعة الأولى (5 اختبارات فعلية)
│   ├── auth.test.js                          # اختبارات الدفعة الثانية (6 مجموعات اختبارات تكاملية)
│   ├── rbac.test.js                          # اختبارات الدفعة الثالثة (3 مجموعات اختبارات تكاملية)
│   ├── driver.test.js                        # اختبارات الدفعة الرابعة (3 مجموعات اختبارات تكاملية)
│   ├── pricing.test.js                       # اختبارات الدفعة الخامسة (3 مجموعات اختبارات تكاملية)
│   ├── ride.test.js                          # اختبارات الدفعة السادسة (3 مجموعات اختبارات تكاملية)
│   ├── safety.test.js                        # اختبارات الدفعة السابعة (3 مجموعات اختبارات تكاملية)
│   ├── system.test.js                        # اختبارات الدفعة الثامنة (3 مجموعات اختبارات تكاملية)
│   ├── socket.tracking.test.js               # اختبارات الدفعة التاسعة — البث اللحظي عبر Socket.IO (مجموعتا اختبار)
│   └── e2e.openapi.test.js                   # اختبارات الدفعة العاشرة — OpenAPI 3.0.3 ورحلة النظام الشاملة E2E (مجموعتا اختبار)
├── .env                                      # متغيرات البيئة المحلية (مستبعد من Git)
├── .env.example                              # قالب متغيرات البيئة الموثق
├── .gitignore                                # استبعاد node_modules/ و .env
├── package.json                              # الاعتماديات وسكربتات التشغيل والاختبار
├── package-lock.json                         # قفل إصدارات الحزم
└── server.js                                 # نقطة التشغيل (HTTP Server + Socket.IO + Graceful Shutdown)
```

### 2. شرح تفصيلي للملفات والدوال المنفذة

#### أ) ملفات التهيئة والبيئة
* **[`backend/package.json`](../../backend/package.json):**
  * **الاعتماديات المثبتة:** `express@^5.3.0`, `pg@^8.23.1`, `dotenv@^18.0.10`, `cors@^2.8.6`, `helmet@^8.3.0`, `jsonwebtoken@^9.0.3`, `bcryptjs@^3.0.3`, `socket.io@^4.8.3`, وأدوات التطوير والاختبار `nodemon@^3.1.14` و `socket.io-client@^4.8.4`.
  * **سكربتات التشغيل:** `"start": "node server.js"`, `"dev": "nodemon server.js"`, `"test": "node --test --test-concurrency=1 tests/*.test.js"`.
* **[`backend/.gitignore`](../../backend/.gitignore):** يمنع رفع `node_modules/` و `.env` لحماية الأسرار.
* **[`backend/.env.example`](../../backend/.env.example) و [`backend/.env`](../../backend/.env):** يحتويان على متغيرات الخادم (`PORT=5000`, `NODE_ENV`, `APP_NAME`), قاعدة البيانات (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_CONNECTION_LIMIT=20`), `CORS_ORIGIN`, وإعدادات الأمان (`JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN=30d`, `BCRYPT_SALT_ROUNDS=10`).

#### ب) وحدة الإعدادات وقاعدة البيانات (`backend/src/config/`)
* **[`backend/src/config/env.js`](../../backend/src/config/env.js):**
  * يقرأ `.env` عبر مسار مطلق نسبي موثوق (`path.resolve(__dirname, '../../.env')`).
  * يضم الدالتين المساعدتين `parsePositiveInt` و `parseCorsOrigin`.
  * يصدّر كائناً مجمداً (`Object.freeze`) يشمل `port`, `nodeEnv`, `isProduction`, `isDevelopment`, `appName`, `corsOrigin`, `db`, `jwt`.
  * يوقف التشغيل فوراً برسالة عربية واضحة إذا كانت متغيرات `DB_NAME`, `DB_USER`, أو `JWT_SECRET` مفقودة.
* **[`backend/src/config/db.js`](../../backend/src/config/db.js):**
  * ينشئ تجمع اتصالات `pg.Pool` بإعدادات: `max: 20`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`, `statement_timeout: 15000`, `application_name: env.appName`, و `options: '-c TimeZone=Asia/Aden'`.
  * يراقب أحداث الأخطاء الخاملة `pool.on('error')`.
  * الدوال المصدّرة:
    1. `query(text, params = [])`: تنفذ استعلامات parameterized وتراقب زمن التنفيذ (تحذّر في التطوير إذا تجاوز الاستعلام `500ms`).
    2. `withTransaction(callback)`: تحجز اتصالاً واحداً (`pool.connect()`) وتفتح معاملة `BEGIN` وتمرر `client` وتنفذ `COMMIT` عند النجاح أو `ROLLBACK` عند أي خطأ مع تحرير الاتصال في `finally` (ضرورية لدعم قيود `DEFERRABLE INITIALLY DEFERRED` مثل `trg_fn_check_user_profile`).
    3. `testDbConnection()`: تفحص الاتصال الفعلي وتطبع اسم القاعدة وعدد الجداول والمنطقة الزمنية والوقت الحالي.
    4. `getPoolStats()`: تعيد `{ total_connections, idle_connections, waiting_requests }`.
* **[`backend/config/db.js`](../../backend/config/db.js):** يعيد تصدير `../src/config/db` للحفاظ على التوافق الخلفي.

#### ج) الثوابت المرجعية (`backend/src/constants/`)
* **[`backend/src/constants/enums.js`](../../backend/src/constants/enums.js):** يضم الثوابت المجمدة لجميع الـ 16 `ENUM` في `schema.sql`: `ACCOUNT_STATUS`, `DRIVER_APPROVAL`, `DRIVER_AVAILABILITY`, `VEHICLE_STATUS`, `DOCUMENT_TYPE`, `DOCUMENT_STATUS`, `RIDE_REQUEST_STATUS`, `RIDE_STATUS`, `RIDE_PARTY`, `CANCELLATION_PARTY`, `COMPLAINT_STATUS`, `LOST_ITEM_STATUS`, `SOS_STATUS`, `LOYALTY_TRANSACTION_TYPE`, `NOTIFICATION_TYPE`, `PERMISSION_SCOPE`.
* **[`backend/src/constants/permissions.js`](../../backend/src/constants/permissions.js):** يضم `ROLES` (الأدوار الـ 7) و `PERMISSIONS` (جميع الصلاحيات الـ 41: 24 للإدارة، 7 للراكب، 10 للسائق).

#### د) الأدوات المساعدة (`backend/src/utils/`)
* **[`backend/src/utils/AppError.js`](../../backend/src/utils/AppError.js):** فئة خطأ تشغيلية (`statusCode`, `code`, `details`, `isOperational = true`).
* **[`backend/src/utils/apiResponse.js`](../../backend/src/utils/apiResponse.js):**
  * `sendSuccess(res, { statusCode, message, data, meta })`: تصيغ الاستجابة الموحدة `{ success: true, message, data, meta? }`.
  * `sendPaginated(res, { message, data, page, limit, total })`: تحسب `total_pages` وتعيد الاستجابة المقسمة بصفحات.
* **[`backend/src/utils/asyncHandler.js`](../../backend/src/utils/asyncHandler.js):** دالة `asyncHandler(fn)` التي تغلف المعالجات غير المتزامنة وتمرر أخطاءها إلى `next`.
* **[`backend/src/utils/geo.js`](../../backend/src/utils/geo.js):**
  * `calculateHaversineDistanceKm(lat1, lon1, lat2, lon2)`: تحسب المسافة بالكيلومتر مقربة لرقمين عشريين وبحد أدنى `0.1` كم (لتوافق قيد `estimated_distance_km > 0` في `ride_requests`).
  * `estimateDurationMinutes(distanceKm, avgSpeedKmh = 30)`: تقدّر مدة الرحلة بالدقائق (عدد صحيح `>= 1`).

#### هـ) الوسائط الأساسية (`backend/src/middlewares/`)
* **[`backend/src/middlewares/validate.middleware.js`](../../backend/src/middlewares/validate.middleware.js):** وسيط `validate(validatorFn)` يستدعي دالة التحقق ويرمي `AppError` بحالة `400` وكود `VALIDATION_ERROR` مع تفاصيل الحقول إذا وُجدت أخطاء.
* **[`backend/src/middlewares/rateLimiter.middleware.js`](../../backend/src/middlewares/rateLimiter.middleware.js):** مصنع `createRateLimiter({ windowMs, max, message })` يضبط ترويسات `X-RateLimit-*` و `Retry-After` مع مؤقت تنظيف دوري للذاكرة (`.unref()`) ويعيد `429 RATE_LIMIT_EXCEEDED` عند التجاوز.
* **[`backend/src/middlewares/error.middleware.js`](../../backend/src/middlewares/error.middleware.js):**
  * `notFoundHandler`: يحوّل أي مسار غير معروف إلى `404 NOT_FOUND`.
  * `globalErrorHandler`: يعالج أخطاء `SyntaxError` (`400 INVALID_JSON`)، وتجاوز حجم الحمولة `entity.too.large` (`413 PAYLOAD_TOO_LARGE`)، و `AppError`، ورموز أخطاء PostgreSQL (`P0001` ← `422 BUSINESS_RULE_VIOLATION` بنص رسالة المشغّل العربي، `23505` ← `409 DUPLICATE_ENTRY`, `23503` ← `409 FOREIGN_KEY_VIOLATION`, `23514` ← `400 CHECK_CONSTRAINT_VIOLATION`, `22P02` ← `400 INVALID_INPUT_SYNTAX`)، ويخفي تفاصيل الـ Stack Trace في الإنتاج.

#### و) التوجيه، التطبيق، والتشغيل (`backend/src/routes/index.js`, `backend/src/app.js`, `backend/server.js`)
* **[`backend/src/routes/index.js`](../../backend/src/routes/index.js):** يصدر `apiV1Router` و `healthHandler` المشترك بين `GET /health` و `GET /api/v1/health`، الذي يفحص عدد الجداول ومؤشرات `vw_admin_dashboard_kpis` وحالة `getPoolStats()`.
* **[`backend/src/app.js`](../../backend/src/app.js):** يفعّل `helmet()`، و `cors()`، ويحدد حمولة JSON بـ `10kb`، ويخفي ترويسة `x-powered-by`، ويربط المسارات ومعالجات الأخطاء.
* **[`backend/server.js`](../../backend/server.js):** يستدعي `db.testDbConnection()`، يفتح المنفذ `env.port`، ويطبق إغلاقاً آمناً (`Graceful Shutdown`) عند إشارتي `SIGINT` و `SIGTERM` أو الأخطاء القاتلة مع مهلة أمان `10` ثوانٍ لإغلاق تجمع الاتصالات.

#### ز) الاختبارات المنفذة للدفعة الأولى (`backend/tests/health.test.js`)
تم تنفيذ **5 اختبارات آلية فعلية** عبر مشغل Node.js المدمج (`node --test tests/*.test.js`) على منفذ ديناميكي مؤقت (`127.0.0.1:0`)، وجميعها **ناجحة 100% (`5 pass`, `0 fail`) بدون أي تحذيرات**:
1. **`GET /health`:** يعيد حالة `200`, `success: true`, `database.tables_count === 26`, وجميع مؤشرات الـ KPIs العشرة.
2. **`GET /api/v1/health`:** يعيد نفس استجابة الفحص بنجاح.
3. **`GET /api/v1/unknown-route`:** يعيد `404` بكود الخطأ الموحد `NOT_FOUND`.
4. **`db.withTransaction`:** يتراجع عبر `ROLLBACK` عند رمي خطأ داخل المعاملة وتبقى القيمة الأصلية في جدول `locations` سليمة دون أي أثر.
5. **`geo.calculateHaversineDistanceKm` و `estimateDurationMinutes`:** تحسبان المسافة والزمن بدقة بين جامعة إب وجولة العدين وتلتزمان بالحد الأدنى `0.1` كم عند تطابق النقطتين.

---

### 3. تفاصيل ما أُنجز في الدفعة الثانية (Batch 2): نظام المصادقة والتسجيل وإدارة الجلسات والصلاحيات (`Auth & RBAC`)

#### أ) أدوات التشفير والتوكنات (`backend/src/utils/`)
* **[`backend/src/utils/password.js`](../../backend/src/utils/password.js):**
  * `hashPassword(plainPassword)`: تشفير كلمات المرور عبر `bcryptjs` بمعامل `10` جولات، لتوليد تجزئة متوافقة مع `pgcrypto ($2a$10$)`.
  * `verifyPassword(plainPassword, passwordHash)`: مطابقة كلمة المرور النصية مع `users.password_hash`.
* **[`backend/src/utils/jwt.js`](../../backend/src/utils/jwt.js):**
  * `hashTokenSha256(token)`: توليد بصمة تشفيرية `SHA-256` بطول 64 محرفاً لتخزين بصمة رمز التحديث فقط دون الاحتفاظ بالنص الصريح في الذاكرة.
  * `generateTokenPair({ userId, roles })`: إصدار `access_token` و `refresh_token` مزودين بمعرف فريد `jti` وإصدار جلسة المستخدم `ver`.
  * `verifyAccessToken(token)`: التحقق من التوقيع ونوع الرمز `access` وعدم إبطاله (`revokedAccessJtis`) وتطابق إصداره (`userTokenVersions`).
  * `consumeRefreshToken(refreshToken)`: التحقق من رمز التحديث ومطابقة بصمته `SHA-256` ثم حذفه فوراً لتطبيق التدوير أحادي الاستخدام (**Single-Use Token Rotation**).
  * `revokeSession(...)`: إبطال الجلسة الحالية عند تسجيل الخروج، أو إبطال جميع جلسات المستخدم وزيادة عداد الإصدار (`userTokenVersions`) عند تغيير كلمة المرور.

#### ب) وسائط المصادقة وحراسة الصلاحيات (`backend/src/middlewares/`)
* **[`backend/src/middlewares/auth.middleware.js`](../../backend/src/middlewares/auth.middleware.js) و [`backend/src/middlewares/rbac.middleware.js`](../../backend/src/middlewares/rbac.middleware.js):**
  * `authenticate`: يستخرج `Bearer Token`، يتحقق من صلاحيته، يفحص في `users` أن `status === 'active'`، ويجلب أدوار المستخدم من `user_roles`/`roles` وصلاحياته الفعالة من العرض **`vw_user_permissions`**.
  * `authorizeRoles(...allowedRoles)`: يتحقق من امتلاك المستخدم لأحد الأدوار المحددة عبر سياق الجلسة ودالة قاعدة البيانات **`fn_user_has_role`**.
  * `requirePermission(...requiredPermissions)`: يتحقق من امتلاك المستخدم لجميع الصلاحيات المطلوبة عبر `vw_user_permissions` ودالة PostgreSQL **`fn_user_has_permission`**.

#### ج) وحدة المصادقة المتكاملة (`validators`, `services`, `controllers`, `routes`)
* **[`backend/src/validators/auth.validator.js`](../../backend/src/validators/auth.validator.js):**
  * مدققات: `validateRegisterPassenger`, `validateRegisterDriver`, `validateLogin`, `validateRefreshToken`, `validateChangePassword` المتوافقة مع قيود `users` (`phone ~ '^\+?[0-9]{7,15}$'`, صيغة البريد، طول الاسم) و `drivers` (`license_number`, تاريخ مستقبلي لـ `license_expiry`).
* **[`backend/src/services/auth.service.js`](../../backend/src/services/auth.service.js):**
  * `registerPassenger` و `registerDriver`: تنفذان داخل `db.withTransaction` لإدراج السجل في `users` ثم `user_roles` ثم `passengers` (أو `drivers` بحالة اعتماد `'pending'` وتوفر `'offline'`)، مما يحقق متطلبات المشغل المؤجل **`trg_fn_check_user_profile`** عند `COMMIT`، مع ترجمة أخطاء التكرار (`23505`) إلى رسائل `409 DUPLICATE_ENTRY` واضحة.
  * `login`: تدعم الدخول بالهاتف أو البريد (غير حساس لحالة الأحرف `LOWER(email)`), توحّد رسالة الخطأ (`401 INVALID_CREDENTIALS`), تتحقق من `status === 'active'`, وتحدّث `last_login_at`.
  * `refreshSession`, `logout`, `getMe`, `changePassword`: إدارة كاملة لدورة حياة الجلسة وإبطال الرموز وتحديث `password_hash`.
* **[`backend/src/controllers/auth.controller.js`](../../backend/src/controllers/auth.controller.js) و [`backend/src/routes/auth.routes.js`](../../backend/src/routes/auth.routes.js):**

| الوظيفة | Method | Endpoint | الحماية والوسائط | الجداول / العروض / الدوال المستخدمة |
| :--- | :--- | :--- | :--- | :--- |
| تسجيل راكب جديد | `POST` | `/api/v1/auth/register/passenger` | `validateRegisterPassenger` | `users`, `user_roles`, `roles`, `passengers`, `vw_user_permissions`, `trg_fn_check_user_profile` |
| تسجيل سائق جديد | `POST` | `/api/v1/auth/register/driver` | `validateRegisterDriver` | `users`, `user_roles`, `roles`, `drivers`, `vw_user_permissions`, `trg_fn_check_user_profile` |
| تسجيل الدخول | `POST` | `/api/v1/auth/login` | `loginRateLimiter` (30 طلب/15د) + `validateLogin` | `users`, `passengers`, `drivers`, `user_roles`, `roles`, `vw_user_permissions` |
| تجديد وتدوير التوكن | `POST` | `/api/v1/auth/refresh` | `validateRefreshToken` | `users`, `vw_user_permissions` + بصمة `SHA-256` |
| تسجيل الخروج | `POST` | `/api/v1/auth/logout` | `authenticate` | `users`, `vw_user_permissions` + إبطال `jti` وبصمة التحديث |
| جلب بيانات الجلسة | `GET` | `/api/v1/auth/me` | `authenticate` | `users`, `passengers`, `drivers`, `vw_user_permissions` |
| تغيير كلمة المرور | `PATCH` | `/api/v1/auth/password` | `authenticate` + `validateChangePassword` | `users` + إبطال كافة جلسات المستخدم |

#### د) الاختبارات التكاملية المنفذة للدفعة الثانية (`backend/tests/auth.test.js`)
تم تنفيذ **6 مجموعات اختبار تكاملية شاملة** (ليصبح الإجمالي مع الدفعة الأولى **11 اختباراً ناجحاً 100%** دون أي تحذيرات أو فشل)، مع تنظيف كامل للبيانات المؤقتة في `after()` للحفاظ على السجلات التأسيسية الـ 6 كما هي:
1. تسجيل الدخول بالحسابات التأسيسية (`admin@masari.ye` بحالة أحرف مختلطة، سارة بالهاتف `773333333`، والسائق `driver1@masari.ye`) والتحقق من الأدوار والصلاحيات (`24` للمدير، `7` للراكب، `10` للسائق).
2. رفض كلمة المرور الخاطئة أو الحساب غير الموجود برسالة موحدة (`401 INVALID_CREDENTIALS`) ورفض المدخلات الناقصة (`400 VALIDATION_ERROR`).
3. تسجيل راكب جديد وسائق جديد عبر `withTransaction` والتحقق من قيود `drivers` (`pending` / `offline`) ورفض تكرار البريد/الهاتف/الرخصة (`409 DUPLICATE_ENTRY`) وتاريخ الرخصة المنتهي (`400`).
4. حماية `GET /api/v1/auth/me` (قبول التوكن الصالح `200`، ورفض غياب التوكن / التوكن المزيف / التوكن المنتهي بـ `401`).
5. التحقق من بصمة `SHA-256`، وتدوير التوكن (`POST /api/v1/auth/refresh`) مع رفض إعادة استخدام التوكن القديم (`401`)، وتسجيل الخروج (`POST /api/v1/auth/logout`) وإبطال الجلسة، وتغيير كلمة المرور (`PATCH /api/v1/auth/password`) وإبطال التوكنات السابقة فوراً.
6. اختبار حارس الأدوار `authorizeRoles` وحارس الصلاحيات `requirePermission` (سماح للمدير `200`، ومنع `reports_viewer` والراكب بـ `403`)، ورفض التوكن القائم فور تعليق الحساب في قاعدة البيانات (`403 ACCOUNT_NOT_ACTIVE`).

---

### 4. تفاصيل ما أُنجز في الدفعة الثالثة (Batch 3): نظام الصلاحيات (`RBAC`)، سجل التدقيق، وإدارة المستخدمين

#### أ) خدمة سجل التدقيق الإداري غير القابل للتعديل (`backend/src/services/audit.service.js`)
* **[`backend/src/services/audit.service.js`](../../backend/src/services/audit.service.js):**
  * `extractSafeIp(req)`: استخراج آمن لعناوين IP (مع دعم `x-forwarded-for` وفحص `net.isIP`) وإرجاع `null` إذا تعذر التحقق لتفادي خطأ `22P02` عند الكتابة في عمود `INET`.
  * `logAdminAction({ adminId, actionType, targetTable, targetId, oldData, newData, req }, executor)`: توثيق العمليات الإدارية (`CREATE_USER`, `UPDATE_USER_STATUS`, `UPDATE_USER_ROLES`) بالبيانات القديمة والجديدة بصيغة `JSONB` داخل المعاملة الذرية نفسها.
  * `listAuditLogs({ page, limit, admin_id, target_table, action_type })`: استعلام مُرقّم مرتبط بجدول `users` لجلب اسم وبريد المشرف المنفذ مع الفلترة والترتيب التنازلي.

#### ب) مدققات وخدمات إدارة المستخدمين والأدوار (`validators`, `services`)
* **إعادة استخدام منطق المصادقة دون تكرار:** تم تحديث [`backend/src/services/auth.service.js`](../../backend/src/services/auth.service.js) لتصدير `getUserAuthProfileById` و `rethrowDuplicateConstraint`، وتحديث [`backend/src/validators/auth.validator.js`](../../backend/src/validators/auth.validator.js) لتصدير الدوال المساعدة المشتركة (`validateBaseUserFields`, `validateEmergencyContactFields`).
* **[`backend/src/validators/user.validator.js`](../../backend/src/validators/user.validator.js):**
  * مدققات: `validateUserIdParam`, `validateUpdateProfile`, `validateAdminCreateUser`, `validateUpdateUserStatus`, `validateUpdateUserRoles`, `validateAuditLogsQuery`.
* **[`backend/src/services/user.service.js`](../../backend/src/services/user.service.js):**
  * `updateMyProfile(userId, payload)`: تحديث `full_name` و `avatar_url` في `users` وبيانات الطوارئ في `passengers` (للركاب فقط، مع رفض تحديثها لحسابات لا تملك ملف راكب برمز `400 EMERGENCY_CONTACT_PASSENGER_ONLY`).
  * `listUsers({ page, limit, role, status, search })`: قائمة مُرقّمة مطابقة للاستعلام `#3` في `database/queries.sql` مع تجميع أدوار المستخدم وحالة السائق ونقاط الولاء.
  * `createAdminUser(adminId, payload, req)`: إنشاء الموظفين الإداريين أو الركاب داخل `withTransaction` وتوثيق `'CREATE_USER'` في `admin_audit_logs`.
  * `updateUserStatus(adminId, targetUserId, { status }, req)`: منع المشرف من تعديل حالة حسابه الشخصي (`400 SELF_STATUS_CHANGE_FORBIDDEN`)، تحديث الحالة، إبطال كافة الجلسات النشطة فوراً عبر `revokeSession(..., revokeAllForUser: true)` عند التعليق أو الحظر، وتوثيق التغيير في `admin_audit_logs`.
  * `listRolesAndPermissions()`: استعراض جميع الأدوار الـ `7` بصلاحياتها بالإضافة إلى جدول الصلاحيات الـ `41`.
  * `updateUserRoles(adminId, targetUserId, { role_codes }, req)`: تحديث `user_roles` مع احترام مشغل `trg_fn_check_user_profile` (إنشاء ملف `passengers` عند إضافة دور `passenger` لأول مرة، ومنع إزالة دوري `passenger`/`driver` أو إسناد `driver` دون رخصة برمز `422 ROLE_PROFILE_CONFLICT`) وتوثيق `'UPDATE_USER_ROLES'`.

#### ج) المتحكم والمسارات (`backend/src/controllers/user.controller.js`, `backend/src/routes/user.routes.js`)

| الوظيفة | Method | Endpoint | الحماية والصلاحية | الجداول / الدوال المستخدمة |
| :--- | :--- | :--- | :--- | :--- |
| جلب الملف الشخصي | `GET` | `/api/v1/users/profile` | `authenticate` | `users`, `passengers`, `drivers`, `vw_user_permissions` |
| تحديث الملف الشخصي | `PATCH` | `/api/v1/users/profile` | `authenticate` + `validateUpdateProfile` | `users`, `passengers`, `trg_*_updated_at` |
| قائمة المستخدمين | `GET` | `/api/v1/admin/users` | `authenticate` + `users.view` | `users`, `user_roles`, `roles`, `passengers`, `drivers` |
| تفاصيل مستخدم محدد | `GET` | `/api/v1/admin/users/:id` | `authenticate` + `users.view` + `validateUserIdParam` | `users`, `passengers`, `drivers`, `vw_user_permissions` |
| إنشاء مستخدم إداري | `POST` | `/api/v1/admin/users` | `authenticate` + `users.create` + `validateAdminCreateUser` | `users`, `user_roles`, `passengers`, `admin_audit_logs` |
| تعليق/تفعيل مستخدم | `PATCH` | `/api/v1/admin/users/:id/status` | `authenticate` + `users.suspend` + `validateUpdateUserStatus` | `users`, `admin_audit_logs` + `revokeSession` |
| استعراض الأدوار والصلاحيات | `GET` | `/api/v1/admin/roles` | `authenticate` + `roles.manage` | `roles`, `role_permissions`, `permissions` |
| تحديث أدوار مستخدم | `PUT` | `/api/v1/admin/users/:id/roles` | `authenticate` + `roles.manage` + `validateUpdateUserRoles` | `user_roles`, `passengers`, `admin_audit_logs`, `trg_fn_check_user_profile` |
| عرض سجل التدقيق الإداري | `GET` | `/api/v1/admin/audit-logs` | `authenticate` + `audit_logs.view` + `validateAuditLogsQuery` | `admin_audit_logs`, `users` |

#### د) الاختبارات التكاملية المنفذة للدفعة الثالثة (`backend/tests/rbac.test.js`)
تم تنفيذ **3 مجموعات اختبار تكاملية شاملة** (ليصبح الإجمالي عبر الدفعات الثلاث **14 اختباراً ناجحاً 100%** بالتسلسل الآمن `--test-concurrency=1` دون أي تحذيرات أو فشل)، مع تنظيف كامل للبيانات المؤقتة في `after()` لاستعادة السجلات التأسيسية (`6` مستخدمين و`2` سجل تدقيق):
1. اختبار `GET & PATCH /api/v1/users/profile` للراكبة سارة، ورفض الحمولة الفارغة (`400 VALIDATION_ERROR`)، ومنع تحديث حقول طوارئ الراكب على حساب المدير (`400 EMERGENCY_CONTACT_PASSENGER_ONLY`).
2. اختبار حراس `requirePermission` على `/api/v1/admin/users` و `/api/v1/admin/roles` و `/api/v1/admin/audit-logs` (`401` بدون توكن، `403 INSUFFICIENT_PERMISSIONS` للراكب ولمدير التقارير `reports_viewer`، و`200` للمدير العام مع تأكيد `7` أدوار و`41` صلاحية).
3. اختبار دورة حياة الموظف الإداري (`users_manager`): الإنشاء (`201`) ومنع التكرار (`409`)، فحص حدود صلاحياته، تحديث أدواره عبر `PUT /api/v1/admin/users/:id/roles`، اختبار حماية قيد `fn_check_user_profile` (`422 ROLE_PROFILE_CONFLICT`)، منع التعليق الذاتي (`400 SELF_STATUS_CHANGE_FORBIDDEN`)، تعليق الحساب وإبطال التوكن النشط فوراً (`401 TOKEN_REVOKED`) ورفض الدخول الجديد (`403 ACCOUNT_NOT_ACTIVE`)، مطابقة سجلات `GET /api/v1/admin/audit-logs`، وأخيراً تأكيد منع PostgreSQL تعديل أو حذف `admin_audit_logs` عبر المشغل `trg_audit_block_update` برمز `P0001`.

---

### 5. تفاصيل ما أُنجز في الدفعة الرابعة (Batch 4): إدارة السائقين والمركبات والوثائق والموقع اللحظي (`drivers`, `vehicles`, `driver_documents`, `driver_realtime_locations`)

#### أ) المدققات والخدمات (`validators`, `services`)
* **[`backend/src/validators/driver.validator.js`](../../backend/src/validators/driver.validator.js):**
  * مدققات: `validateIdParam`, `validateUpdateDriverProfile`, `validateCreateVehicle`, `validateUpdateVehicle`, `validateUploadDocument` (مع فرض قيد `chk_documents_vehicle_scope` بحيث تشترط وثائق `car_registration` و `insurance` تمرير `vehicle_id` بينما تُمنع الوثائق الشخصية `driving_license` و `identity_card` من الارتباط بمركبة)، `validateUpdateAvailability`, `validateUpdateLocation`, `validateAdminDriverApproval`, `validateAdminReviewDocument` (مع فرض قيد `chk_documents_rejection_reason` باشتراط سبب الرفض عند `rejected`), و `validateAdminVehicleStatus`.
* **[`backend/src/services/driver.service.js`](../../backend/src/services/driver.service.js):**
  * **عمليات السائق الذاتية:**
    * `getMyDriverProfile` و `updateMyDriverProfile`: جلب وتحديث بيانات رخصة السائق مع ترجمة تكرار `license_number` إلى `409 DUPLICATE_ENTRY`.
    * `listMyVehicles`, `addMyVehicle`, `updateMyVehicle`: إضافة المركبة بحالة ابتدائية `'inactive'` مرتبطة بجدول `vehicle_categories` (`economy`, `comfort`, `family`)، وتحديث بياناتها مع التحقق من الملكية وترجمة تكرار `plate_number` إلى `409 DUPLICATE_ENTRY`.
    * `listMyDocuments` و `uploadDriverDocument`: التحقق من ملكية المركبة قبل الإدراج لمنع مخالفة المفتاح الأجنبي المركب `fk_documents_vehicle_of_driver`.
    * `updateMyAvailability`: التحقق الذري (`FOR UPDATE`) من عدم وجود السائق في رحلة نشطة (`on_trip` -> `422 DRIVER_ON_ACTIVE_TRIP`)، ومن اعتماد حسابه (`approved` -> `422 DRIVER_NOT_APPROVED`)، وامتلاكه مركبة نشطة واحدة على الأقل (`active` -> `422 NO_ACTIVE_VEHICLE`) قبل التحول إلى `online`.
    * `updateMyLocation`: تنفيذ `INSERT ... ON CONFLICT (driver_id) DO UPDATE` في `driver_realtime_locations` مع تحديث `updated_at = now()` صراحةً.
  * **عمليات الإدارة (المربوطة بـ `audit.service.js`):**
    * `listDrivers`, `getDriverById`, `updateDriverApprovalStatus`: اعتماد السائق (مع ضبط `approved_by` و `approved_at = now()` لتحقيق قيد `chk_drivers_approval_audit`)، أو تعليقه/رفضه مع إجباره تلقائياً على `availability_status = 'offline'` في نفس الاستعلام لتحقيق قيد `chk_drivers_online_requires_approval`، وتوثيق `APPROVE_DRIVER` / `SUSPEND_DRIVER` / `REJECT_DRIVER` في `admin_audit_logs`.
    * `listDriverDocuments` و `reviewDriverDocument`: اعتماد أو رفض الوثائق مع توثيق `REVIEW_DRIVER_DOCUMENT` في `admin_audit_logs`.
    * `listAllVehicles` و `updateVehicleStatus`: تفعيل أو إيقاف المركبات (مع منع إيقاف مركبة مستخدمة في رحلة نشطة، وإعادة السائق إلى `offline` تلقائياً إذا لم يتبقَّ لديه مركبة نشطة) وتوثيق `UPDATE_VEHICLE_STATUS` في `admin_audit_logs`.

#### ب) المتحكم والمسارات (`backend/src/controllers/driver.controller.js`, `backend/src/routes/driver.routes.js`)

| الوظيفة | Method | Endpoint | الحماية والصلاحية | الجداول / القيود المستخدمة |
| :--- | :--- | :--- | :--- | :--- |
| جلب ملف السائق الكامل | `GET` | `/api/v1/drivers/me` | `authenticate` + دور `driver` | `drivers`, `users`, `vehicles`, `driver_documents`, `driver_realtime_locations` |
| تحديث بيانات رخصة السائق | `PATCH` | `/api/v1/drivers/me` | `authenticate` + دور `driver` | `drivers` (`drivers_license_number_key`) |
| تغيير حالة توفر السائق | `PATCH` | `/api/v1/drivers/me/availability` | `driver.availability.update` | `drivers`, `vehicles` (`chk_drivers_online_requires_approval`) |
| تحديث الموقع الجغرافي اللحظي | `PUT` | `/api/v1/drivers/me/location` | `driver.location.update` | `driver_realtime_locations`, `drivers` |
| عرض مركبات السائق | `GET` | `/api/v1/drivers/me/vehicles` | `authenticate` + دور `driver` | `vehicles`, `vehicle_categories` |
| تسجيل مركبة جديدة للسائق | `POST` | `/api/v1/drivers/me/vehicles` | `driver.vehicles.manage` | `vehicles`, `vehicle_categories` (`vehicles_plate_number_key`) |
| تحديث بيانات مركبة السائق | `PATCH` | `/api/v1/drivers/me/vehicles/:id` | `driver.vehicles.manage` | `vehicles`, `vehicle_categories` |
| عرض وثائق السائق | `GET` | `/api/v1/drivers/me/documents` | `authenticate` + دور `driver` | `driver_documents`, `vehicles` |
| رفع وثيقة جديدة للسائق/المركبة | `POST` | `/api/v1/drivers/me/documents` | `driver.documents.upload` | `driver_documents`, `vehicles` (`fk_documents_vehicle_of_driver`, `chk_documents_vehicle_scope`) |
| قائمة السائقين للإدارة | `GET` | `/api/v1/admin/drivers` | `drivers.view` | `drivers`, `users`, `vehicles`, `driver_documents`, `driver_realtime_locations` |
| تفاصيل سائق محدد للإدارة | `GET` | `/api/v1/admin/drivers/:id` | `drivers.view` | `drivers`, `users`, `vehicles`, `driver_documents` |
| اعتماد / رفض / تعليق سائق | `PATCH` | `/api/v1/admin/drivers/:id/approval` | `drivers.approve` / `drivers.suspend` | `drivers`, `admin_audit_logs` (`chk_drivers_approval_audit`) |
| قائمة وثائق السائقين للإدارة | `GET` | `/api/v1/admin/documents` | `documents.review` | `driver_documents`, `users`, `vehicles` |
| مراجعة وثيقة سائق (قبول/رفض) | `PATCH` | `/api/v1/admin/documents/:id/review` | `documents.review` | `driver_documents`, `admin_audit_logs` (`chk_documents_rejection_reason`) |
| قائمة المركبات للإدارة | `GET` | `/api/v1/admin/vehicles` | `vehicles.manage` | `vehicles`, `vehicle_categories`, `users` |
| تغيير حالة مركبة من الإدارة | `PATCH` | `/api/v1/admin/vehicles/:id/status` | `vehicles.manage` | `vehicles`, `drivers`, `rides`, `admin_audit_logs` |

#### ج) الاختبارات التكاملية المنفذة للدفعة الرابعة (`backend/tests/driver.test.js`)
تم تنفيذ **3 مجموعات اختبار تكاملية شاملة** (ليصبح الإجمالي عبر الدفعات الأربع **17 اختباراً ناجحاً 100%** دون أي فشل أو تحذيرات)، مع تنظيف كامل للبيانات المؤقتة في `after()` بالترتيب العلائقي الصحيح (`driver_documents` ← `vehicles` ← `users` ← `admin_audit_logs`):
1. جلب ملف السائق التأسيسي (`driver1@masari.ye`)، وتحديث موقعه الجغرافي في مدينة إب، ورفض الإحداثيات خارج النطاق (`400`)، ومنع السائق المرتبط برحلة جارية (`driver2@masari.ye` في حالة `on_trip`) من تغيير توفره يدوياً (`422 DRIVER_ON_ACTIVE_TRIP`).
2. تسجيل سائق جديد (`pending` / `offline`)، ومنعه من التحول إلى `online` أو بث الموقع قبل الاعتماد (`422 DRIVER_NOT_APPROVED`)، ورفض تكرار رقم الرخصة أو رقم اللوحة (`409 DUPLICATE_ENTRY`)، واختبار قيود `chk_documents_vehicle_scope` ومنع رفع وثيقة لمركبة يملكها سائق آخر (`403 FORBIDDEN_VEHICLE_OWNER`)، ومراجعة الوثائق واعتماد السائق من الإدارة، ومنعه من التحول إلى `online` قبل تفعيل المركبة (`422 NO_ACTIVE_VEHICLE`)، ثم تفعيل المركبة ونجاح التحول إلى `online`، وتعليق السائق (`suspended`) والتأكد من إجباره تلقائياً على `offline`، وفحص تسجيل جميع العمليات في `admin_audit_logs`.
3. استعراض قوائم السائقين والمركبات والوثائق للإدارة وللسائق، والتحقق من منع الراكب من الوصول لمسارات السائقين أو إدارة السائقين (`403`).

---

### 6. تفاصيل ما أُنجز في الدفعة الخامسة (Batch 5): نظام التسعير المسبق (`fn_calculate_fare` و `pricing_rules`)، فئات المركبات (`vehicle_categories`)، والمعالم المرجعية (`locations`)

#### أ) المدققات والخدمات (`validators`, `services`)
* **[`backend/src/validators/pricing.validator.js`](../../backend/src/validators/pricing.validator.js):**
  * مدققات: `validateIdParam`, `validateFareEstimate` (يدعم تحديد نقطتي الانطلاق والوصول إما بإحداثيات مباشرة `pickup_lat/lng` و `dropoff_lat/lng` أو عبر معرفات معالم مرجعية `pickup_location_id` و `dropoff_location_id` أو الدمج بينهما، مع فلترة اختيارية بـ `category_id` أو `category_code`), `validateCreateVehicleCategory`, `validateUpdateVehicleCategory` (التحقق من السعة بين `1` و`20`), `validateCreatePricingRule`, `validateUpdatePricingRule` (التحقق من عدم سالبية الأسعار وفرض قيد `chk_pricing_minimum: minimum_fare >= base_fare` و `surge_multiplier >= 1.00`), `validateListLocationsQuery`, `validateCreateLocation`, `validateUpdateLocation`.
* **[`backend/src/services/pricing.service.js`](../../backend/src/services/pricing.service.js):**
  * **خدمات فئات المركبات (`vehicle_categories`):**
    * `listVehicleCategories({ includeInactive })` و `getVehicleCategoryById(categoryId)`: جلب الفئات مقترنة بقاعدة التسعير النشطة وعدد المركبات النشطة في كل فئة.
    * `createVehicleCategory` و `updateVehicleCategory`: إنشاء وتحديث الفئات داخل `withTransaction` مع ترجمة تكرار `category_code` (`23505`) إلى `409 DUPLICATE_ENTRY` وتوثيق `'CREATE_VEHICLE_CATEGORY'` و `'UPDATE_VEHICLE_CATEGORY'` في `admin_audit_logs`.
  * **خدمات التسعير وحاسبة الأجرة المسبقة (`pricing_rules` + `fn_calculate_fare`):**
    * `estimateRideFare(payload)`: استخراج إحداثيات المعالم المرجعية إن وُجدت، وحساب المسافة (`calculateHaversineDistanceKm`) والزمن (`estimateDurationMinutes`) ومصفوفة أقصر خط (`short_line`)، واستدعاء دالة PostgreSQL **`fn_calculate_fare(pr.pricing_id, $distanceKm, $durationMin)`** مباشرةً لإرجاع الأجرة الحتمية المسبقة لكل فئة مركبة نشطة.
    * `listPricingRules`, `createPricingRule`, `updatePricingRule`: إدارة قواعد التسعير المؤرخة داخل `withTransaction` مع تعطيل القاعدة النشطة السابقة لنفس الفئة تلقائياً (`is_active = FALSE, effective_to = now()`) قبل تفعيل القاعدة الجديدة احتراماً للفهرس الفريد الجزئي **`ux_pricing_one_active_per_category`**، وتوثيق `'CREATE_PRICING_RULE'` و `'UPDATE_PRICING_RULE'` في `admin_audit_logs`.
  * **خدمات المعالم المرجعية في محافظة إب (`locations`):**
    * `listLocations`, `getLocationById`, `createLocation`, `updateLocation`: استعراض المعالم المرجعية مع البحث النصي وترتيب المعالم تصاعدياً حسب المسافة (`distance_km`) عند تمرير إحداثيات المستخدم (`lat`, `lng`)، وإضافة وتحديث المعالم مع التوثيق الذري `'CREATE_LOCATION'` و `'UPDATE_LOCATION'` في `admin_audit_logs`.

#### ب) المتحكم والمسارات (`backend/src/controllers/pricing.controller.js`, `backend/src/routes/pricing.routes.js`)

| الوظيفة | Method | Endpoint | الحماية والصلاحية | الجداول / الدوال / القيود المستخدمة |
| :--- | :--- | :--- | :--- | :--- |
| عرض فئات المركبات النشطة وأسعارها | `GET` | `/api/v1/vehicle-categories` | عام | `vehicle_categories`, `pricing_rules`, `vehicles` |
| عرض المعالم المرجعية في إب والبحث والقرب | `GET` | `/api/v1/locations` | عام + `validateListLocationsQuery` | `locations` + `calculateHaversineDistanceKm` |
| تفاصيل معلم مرجعي محدد | `GET` | `/api/v1/locations/:id` | عام + `validateIdParam` | `locations` |
| حساب الأجرة التقديرية المسبقة ومسار الرحلة | `POST` | `/api/v1/pricing/estimate` | `authenticate` + `validateFareEstimate` | `vehicle_categories`, `pricing_rules`, `locations`, **`fn_calculate_fare`** |
| عرض جميع فئات المركبات للإدارة | `GET` | `/api/v1/admin/vehicle-categories` | `authenticate` + `pricing.manage` | `vehicle_categories`, `pricing_rules`, `vehicles` |
| إنشاء فئة مركبة جديدة | `POST` | `/api/v1/admin/vehicle-categories` | `authenticate` + `pricing.manage` | `vehicle_categories`, `admin_audit_logs` |
| تحديث فئة مركبة | `PATCH` | `/api/v1/admin/vehicle-categories/:id` | `authenticate` + `pricing.manage` | `vehicle_categories`, `admin_audit_logs` |
| عرض جميع قواعد التسعير للإدارة | `GET` | `/api/v1/admin/pricing-rules` | `authenticate` + `pricing.manage` | `pricing_rules`, `vehicle_categories` |
| إنشاء قاعدة تسعير جديدة وتفعيلها | `POST` | `/api/v1/admin/pricing-rules` | `authenticate` + `pricing.manage` | `pricing_rules`, `admin_audit_logs` (`ux_pricing_one_active_per_category`, `chk_pricing_minimum`) |
| تحديث قاعدة تسعير أو معامل الذروة | `PATCH` | `/api/v1/admin/pricing-rules/:id` | `authenticate` + `pricing.manage` | `pricing_rules`, `admin_audit_logs` |
| إضافة معلم مرجعي جديد في إب | `POST` | `/api/v1/admin/locations` | `authenticate` + `pricing.manage` | `locations`, `admin_audit_logs` |
| تحديث معلم مرجعي | `PATCH` | `/api/v1/admin/locations/:id` | `authenticate` + `pricing.manage` | `locations`, `admin_audit_logs` |

#### ج) الاختبارات التكاملية المنفذة للدفعة الخامسة (`backend/tests/pricing.test.js`)
تم تنفيذ **3 مجموعات اختبار تكاملية شاملة** (ليصبح الإجمالي الكلي **`22/22 pass` بنسبة نجاح 100%**)، مع تنظيف كامل للبيانات المؤقتة وسجلات التدقيق الاختبارية وإعادة ضبط المتسلسلات في `after()`:
1. التحقق من إرجاع فئات المركبات الـ `3` التأسيسية (`economy`, `comfort`, `family`) مع قواعد تسعيرها النشطة، واستعراض معالم محافظة إب الـ `4`، والبحث النصي (`جامعة إب`)، والترتيب التلقائي حسب القرب الجغرافي (`distance_km`).
2. اختبار حاسبة الأجرة المسبقة (`POST /api/v1/pricing/estimate`) والتحقق من تطابق الناتج مع معادلة `fn_calculate_fare` في PostgreSQL لكل فئة، واختبار التقدير بمعرفات المعالم (`pickup_location_id` و `dropoff_location_id`)، والتحقق من فرض الحد الأدنى للأجرة (`minimum_fare`: `700` للاقتصادي، `1000` للمريح، `1500` للعائلي) عند إرسال نقطتين متطابقتين (`0.1` كم)، ورفض الإحداثيات الخاطئة (`400`) أو المعالم غير الموجودة (`404`).
3. التحقق من منع الراكب والسائق ومدير التقارير من إنشاء أو تعديل الفئات أو التسعير أو المعالم (`403 INSUFFICIENT_PERMISSIONS`)، ونجاح المدير العام في إنشاء وتحديث فئة مركبة ومنع تكرار الكود (`409`)، وإنشاء قاعدتي تسعير متتاليتين لنفس الفئة والتأكد من تعطيل القاعدة السابقة تلقائياً، ورفض `minimum_fare < base_fare` (`400`)، وإضافة وتحديث معلم مرجعي، والتحقق من تدوين جميع العمليات الـ 7 في `admin_audit_logs`.

---

### 7. تفاصيل ما أُنجز في الدفعة السادسة (Batch 6): دورة حياة طلبات الرحلات (`ride_requests`) والرحلات الفعلية (`rides`) ومشغلات آلة الحالة (`State Machine`)

#### أ) المدققات والخدمات (`validators`, `services`)
* **[`backend/src/validators/ride.validator.js`](../../backend/src/validators/ride.validator.js):**
  * مدققات: `validateRideIdParam`, `validateRequestIdParam`, `validateCreateRideRequest` (دعم تحديد نقطتي الانطلاق والوصول بإحداثيات مباشرة أو عبر `pickup_location_id` و `dropoff_location_id`، مع تحديد الفئة بـ `category_id` أو `category_code`), `validateAcceptRideRequest`, `validateCancelRideRequest` (اشتراط `cancellation_reason`), `validateUpdateRideStatus` (التحقق من الانتقال إلى `arriving`, `in_progress`, `completed`, `cancelled` واشتراط `cancellation_reason` عند الإلغاء), و `validateListRidesQuery`.
* **[`backend/src/services/ride.service.js`](../../backend/src/services/ride.service.js):**
  * **دورة حياة طلبات الرحلات (`ride_requests`):**
    * `createRideRequest(passengerUserId, payload)`: تعمل داخل `withTransaction`؛ تقوم أولاً بتحديث أي طلبات `pending` منتهية الصلاحية (`expires_at < now()`) للراكب إلى `'expired'` لتفادي المنع عبر الفهرس الفريد الجزئي **`ux_requests_one_pending_per_passenger`**، وتتحقق من عدم وجود طلب معلّق ساري المفعول (`409 ACTIVE_RIDE_REQUEST_EXISTS`) أو رحلة جارية للراكب (`409 ACTIVE_RIDE_EXISTS`)، وتحسب المسافة والزمن والأجرة المسبقة عبر **`fn_calculate_fare`**، وتدرج الطلب وتجلب أقرب السائقين المتاحين (`online` + `approved`) الذين يملكون مركبة نشطة من نفس الفئة مع بث إشعار فوري عبر `Socket.IO`.
    * `getMyActiveRideRequest(passengerUserId)` و `cancelRideRequest(passengerUserId, requestId, payload)`: جلب أو إلغاء الطلب المعلّق مع ضبط `cancelled_at = now()` لتحقيق قيد `chk_requests_cancelled_at` والتحقق من ملكية الراكب للطلب.
    * `listAvailableRideRequestsForDriver(driverUserId, query)`: جلب الطلبات المعلّقة غير المنتهية المطابقة لفئات مركبات السائق النشطة، مرتبة تصاعدياً حسب المسافة من موقع السائق الحالي (`distance_to_pickup_km`).
  * **دورة حياة الرحلات الفعلية (`rides` ومشغلات `State Machine`):**
    * `acceptRideRequest(driverUserId, requestId, payload)`: اختيار مركبة السائق النشطة المطابقة للفئة وتنفيذ `INSERT INTO rides` داخل `withTransaction` مع الاعتماد الكامل على مشغلي PostgreSQL **`trg_fn_rides_before_insert`** (قفل الطلب والسائق `FOR UPDATE` وفحص الأهلية والفئة وتعبئة `passenger_id` و `accepted_at`) و **`trg_fn_rides_after_insert`** (تحويل الطلب إلى `'accepted'` والسائق إلى `'on_trip'`).
    * `updateRideStatus(actorUser, rideId, payload)`: التحقق من صلاحية الطرف المتصل (السائق المخصص لمراحل `arriving` / `in_progress` / `completed`، أو الراكب/السائق/الإدارة للإلغاء `cancelled` مع تحديد `cancelled_by`)، وتنفيذ `UPDATE rides` مع الاعتماد على مشغلي **`trg_fn_rides_before_update`** (حراسة انتقالات الحالة وحساب المدة الفعلية و `final_fare` عبر `fn_calculate_fare`) و **`trg_fn_rides_after_status_change`** (منح نقاط الولاء في `loyalty_transactions`، وتحديث عدادات الرحلات في `passengers` و `drivers`، وإعادة السائق تلقائياً إلى `'online'`).
    * `getRideById`, `listMyRides`, `listAdminRides`, و `adminForceCancelRide`: عرض تفاصيل وسجل الرحلات مع نقاط التتبع وحركة نقاط الولاء، والإلغاء الإداري القسري الموثق في `admin_audit_logs` (`'ADMIN_CANCEL_RIDE'`).

#### ب) المتحكم والمسارات (`backend/src/controllers/ride.controller.js`, `backend/src/routes/ride.routes.js`)

| الوظيفة | Method | Endpoint | الحماية والصلاحية | الجداول / المشغلات / الدوال المستخدمة |
| :--- | :--- | :--- | :--- | :--- |
| إنشاء طلب رحلة جديد للراكب | `POST` | `/api/v1/ride-requests` | `passenger.rides.request` | `ride_requests`, `pricing_rules`, `locations`, `fn_calculate_fare`, `ux_requests_one_pending_per_passenger` |
| جلب طلب الرحلة النشط للراكب | `GET` | `/api/v1/ride-requests/active` | دور `passenger` | `ride_requests`, `rides`, `vehicle_categories` |
| إلغاء طلب رحلة معلّق (`pending`) | `PATCH` | `/api/v1/ride-requests/:id/cancel` | `passenger.rides.cancel` | `ride_requests` (`chk_requests_cancelled_at`) |
| عرض الطلبات المتاحة القريبة للسائق | `GET` | `/api/v1/driver/ride-requests/available` | `driver.rides.accept` | `ride_requests`, `drivers`, `vehicles`, `driver_realtime_locations` |
| قبول طلب رحلة وإنشاء رحلة فعلية | `POST` | `/api/v1/driver/ride-requests/:id/accept` | `driver.rides.accept` | `rides`, `ride_requests`, `drivers`, `trg_fn_rides_before_insert`, `trg_fn_rides_after_insert` |
| سجل رحلات الراكب أو السائق | `GET` | `/api/v1/rides/my` | `authenticate` | `rides`, `ride_requests`, `vehicle_categories`, `users`, `vehicles` |
| تفاصيل رحلة محددة مع مسار التتبع | `GET` | `/api/v1/rides/:id` | `authenticate` (طرف أو إدارة) | `rides`, `ride_requests`, `ride_tracking`, `loyalty_transactions` |
| تحديث حالة الرحلة (`State Machine`) | `PATCH` | `/api/v1/rides/:id/status` | `authenticate` (طرف أو إدارة) | `rides`, `loyalty_transactions`, `trg_fn_rides_before_update`, `trg_fn_rides_after_status_change` |
| استعراض ومراقبة جميع الرحلات للإدارة | `GET` | `/api/v1/admin/rides` | `rides.view` | `rides`, `ride_requests`, `users`, `vehicles` |
| إلغاء إداري طارئ لرحلة نشطة | `PATCH` | `/api/v1/admin/rides/:id/cancel` | `rides.manage` | `rides`, `drivers`, `admin_audit_logs` (`ADMIN_CANCEL_RIDE`) |

#### ج) الاختبارات التكاملية المنفذة للدفعة السادسة (`backend/tests/ride.test.js`)
تم تنفيذ **3 مجموعات اختبار تكاملية شاملة** (ليصبح الإجمالي الكلي **`25/25 pass` بنسبة نجاح 100%**)، مع تنظيف كامل للبيانات المؤقتة واستعادة العدادات التأسيسية لسارة والسائق الأول في `after()`:
1. منع الراكب المرتبط برحلة نشطة (`khaled@example.com`) من إنشاء طلب جديد (`409 ACTIVE_RIDE_EXISTS`)، وإنشاء طلب رحلة جديد لسارة (`201`)، ورفض إنشاء طلب ثانٍ متزامن (`409 ACTIVE_RIDE_REQUEST_EXISTS`)، واختبار التحويل التلقائي للطلب المنتهي زمنياً (`expires_at < now()`) إلى `'expired'` عند إنشاء طلب جديد، ومنع راكب آخر من إلغاء طلب سارة (`403 FORBIDDEN_REQUEST_OWNER`)، وإلغاء الطلب المعلّق بنجاح.
2. استعراض الطلبات القريبة لدى السائق المتاح (`driver1`)، ورفض قبول الطلب من سائق مشغول برحلة جارية (`driver2` -> `422 BUSINESS_RULE_VIOLATION` من مشغل PostgreSQL)، وقبول الطلب من `driver1` والتأكد من تحول الطلب تلقائياً إلى `'accepted'` والسائق إلى `'on_trip'`، ورفض القفز غير الصحيح في آلة الحالة (`accepted -> completed` -> `422`)، وتنفيذ التدرج الكامل (`accepted -> arriving -> in_progress -> completed`) والتأكد من حساب `final_fare = 1640` ريال ومنح `16` نقطة ولاء في `loyalty_transactions` وعودة السائق تلقائياً إلى `'online'`.
3. اختبار إلغاء رحلة نشطة من الراكب وعودة السائق إلى `'online'`، ومنع غير المخولين من استعراض أو إلغاء رحلات الإدارة (`403`)، وتنفيذ الإلغاء الإداري القسري (`PATCH /api/v1/admin/rides/:id/cancel`) والتحقق من تسجيل `ADMIN_CANCEL_RIDE` في `admin_audit_logs`.

---

### 8. تفاصيل ما أُنجز في الدفعة السابعة (Batch 7): نظام الجودة والسلامة والطوارئ (`ratings`, `complaints`, `lost_items`, `sos_alerts`, `emergency_contacts`)

#### أ) المدققات والخدمات (`validators`, `services`)
* **[`backend/src/validators/safety.validator.js`](../../backend/src/validators/safety.validator.js):**
  * مدققات: `validateIdParam`, `validateCreateRating` (درجة التقييم `1..5` ومعرف الرحلة), `validateCreateComplaint`, `validateResolveComplaint` (فرض قيد `chk_complaints_resolution` باشتراط `admin_response` / `resolution_notes` عند التحويل إلى `resolved` أو `rejected`), `validateCreateLostItem`, `validateUpdateLostItemStatus`, `validateCreateSosAlert` (فحص `ride_id` وإحداثيات `latitude` و `longitude`), `validateUpdateSosStatus`, `validateCreateEmergencyContact`, `validateUpdateEmergencyContact`, و `validateSafetyListQuery`.
* **[`backend/src/services/safety.service.js`](../../backend/src/services/safety.service.js):**
  * **خدمات التقييمات (`ratings`):**
    * `createRideRating(actorUser, payload, routeRideId)`: إدراج التقييم داخل `withTransaction` مع الاعتماد على مشغلي PostgreSQL **`trg_fn_ratings_before_insert`** (التحقق من أن الرحلة `completed` وأن المقيِّم طرف فيها وتحديد `rater_type` و `rated_user_id` تلقائياً) و **`trg_fn_refresh_driver_rating`** (إعادة حساب وتحديث `drivers.rating_avg` و `drivers.total_ratings` تلقائياً)، وترجمة خطأ التكرار (`23505`) إلى `409 RATING_ALREADY_SUBMITTED`.
    * `listRideRatings` و `listMyRatings`: استعراض تقييمات الرحلة وتقييمات المستخدم الصادرة والواردة مع متوسط التقييم.
  * **خدمات الشكاوى (`complaints`):**
    * `createComplaint`, `listMyComplaints`, `listAllComplaints`, و `resolveComplaint`: تقديم الشكوى محمياً بمشغل **`trg_fn_require_ride_party('user_id')`**، ومعالجة الشكاوى إدارياً مع ضبط `resolved_at = now()` وتوثيق `'RESOLVE_COMPLAINT'` في `admin_audit_logs`.
  * **خدمات المفقودات (`lost_items`):**
    * `reportLostItem`, `listMyLostItems`, `listAllLostItems`, و `updateLostItemStatus`: تسجيل بلاغات المفقودات محمياً بمشغل **`trg_fn_require_ride_party('reported_by')`**، وتحديث حالة البلاغ (`found` -> `returned`) مع توثيق `'UPDATE_LOST_ITEM_STATUS'` في `admin_audit_logs`.
  * **خدمات نداءات الاستغاثة الطارئة (`sos_alerts`):**
    * `triggerSosAlert`, `listMySosAlerts`, `listAllSosAlerts`, و `updateSosAlertStatus`: إدراج نداء الاستغاثة محمياً بمشغل **`trg_fn_require_ride_party('triggered_by', 'active')`** (الذي يشترط أن تكون الرحلة نشطة وأن المرسل طرف فيها)، وإرفاق قائمة أرقام الطوارئ وبث الحدث العاجل **`sos:alert:new`** فوراً عبر `Socket.IO` إلى غرفة العمليات `admin:live-map` وغرفة الرحلة `ride:<rideId>`، وتوثيق استجابة المشرف `'UPDATE_SOS_ALERT'` في `admin_audit_logs`.
  * **خدمات جهات وأرقام الطوارئ (`emergency_contacts`):**
    * `listEmergencyContacts`, `addEmergencyContact`, `updateEmergencyContact`, و `deleteEmergencyContact`: إدارة جهات اتصال الطوارئ في قاعدة البيانات مع التبديل التلقائي لعلامة `is_primary` لضمان جهة أساسية واحدة للمستخدم.

#### ب) المتحكم والمسارات (`backend/src/controllers/safety.controller.js`, `backend/src/routes/safety.routes.js`)

| الوظيفة | Method | Endpoint | الحماية والصلاحية | الجداول / المشغلات المستخدمة |
| :--- | :--- | :--- | :--- | :--- |
| إضافة تقييم للرحلة | `POST` | `/api/v1/ratings` و `/api/v1/rides/:rideId/ratings` | `authenticate` | `ratings`, `drivers`, `trg_fn_ratings_before_insert`, `trg_fn_refresh_driver_rating` |
| عرض سجل تقييماتي | `GET` | `/api/v1/ratings/my` | `authenticate` | `ratings`, `users` |
| عرض تقييمات رحلة محددة | `GET` | `/api/v1/rides/:rideId/ratings` | `authenticate` (طرف أو إدارة) | `ratings`, `rides`, `users` |
| تقديم شكوى جديدة | `POST` | `/api/v1/complaints` | `authenticate` | `complaints`, `trg_fn_require_ride_party` |
| عرض شكاواي | `GET` | `/api/v1/complaints/my` | `authenticate` | `complaints` |
| استعراض جميع الشكاوى للإدارة | `GET` | `/api/v1/admin/complaints` | `complaints.manage` | `complaints`, `users` |
| معالجة وحل شكوى من الإدارة | `PATCH` | `/api/v1/admin/complaints/:id` | `complaints.manage` | `complaints`, `admin_audit_logs` (`chk_complaints_resolution`) |
| الإبلاغ عن مفقودات في رحلة | `POST` | `/api/v1/lost-items` | `authenticate` | `lost_items`, `trg_fn_require_ride_party` |
| عرض بلاغات المفقودات الخاصة بي | `GET` | `/api/v1/lost-items/my` | `authenticate` | `lost_items`, `rides` |
| استعراض جميع المفقودات للإدارة | `GET` | `/api/v1/admin/lost-items` | `lost_items.manage` | `lost_items`, `users` |
| تحديث حالة بلاغ مفقودات | `PATCH` | `/api/v1/admin/lost-items/:id` | `lost_items.manage` | `lost_items`, `admin_audit_logs` |
| إطلاق نداء استغاثة طارئ `SOS` | `POST` | `/api/v1/sos` | `authenticate` | `sos_alerts`, `emergency_contacts`, `trg_fn_require_ride_party` + `Socket.IO` |
| عرض سجل استغاثاتي | `GET` | `/api/v1/sos/my` | `authenticate` | `sos_alerts` |
| استعراض نداءات الاستغاثة للإدارة | `GET` | `/api/v1/admin/sos` | `sos.manage` | `sos_alerts`, `users` |
| الاستجابة أو إغلاق نداء استغاثة | `PATCH` | `/api/v1/admin/sos/:id` | `sos.manage` | `sos_alerts`, `admin_audit_logs` + `Socket.IO` |
| عرض جهات وأرقام الطوارئ | `GET` | `/api/v1/emergency-contacts` | `authenticate` | `emergency_contacts` |
| إضافة جهة اتصال طوارئ | `POST` | `/api/v1/emergency-contacts` | `authenticate` | `emergency_contacts` (`uq_emergency_service_city`) |
| تحديث جهة اتصال طوارئ | `PATCH` | `/api/v1/emergency-contacts/:id` | `authenticate` | `emergency_contacts` |
| حذف جهة اتصال طوارئ | `DELETE` | `/api/v1/emergency-contacts/:id` | `authenticate` | `emergency_contacts` |

#### ج) الاختبارات التكاملية المنفذة للدفعة السابعة (`backend/tests/safety.test.js`)
تم تنفيذ **3 مجموعات اختبار تكاملية شاملة** (ليصبح الإجمالي الكلي **`28/28 pass` بنسبة نجاح 100%**)، مع تنظيف كامل للبيانات المؤقتة واستعادة المعدلات التأسيسية في `after()`:
1. استعراض تقييمات الرحلة `#1`، ومنع تقييم رحلة جارية غير مكتملة (`ride #2` -> `422` من `trg_fn_ratings_before_insert`)، ومنع غير أطراف الرحلة من تقييمها (`422`)، وتقييم السائق والراكب على رحلة مكتملة والتحقق من أن المشغل **`trg_fn_refresh_driver_rating`** حدّث `drivers.rating_avg` تلقائياً إلى `4.50` و `total_ratings` إلى `2`، ومنع تكرار التقييم (`409 RATING_ALREADY_SUBMITTED`)، وتأكيد منع تعديل سجلات `ratings` عبر المشغل **`trg_fn_block_update`** برمز `P0001`.
2. منع غير أطراف الرحلة من تقديم شكوى أو بلاغ مفقودات (`422` من `trg_fn_require_ride_party`)، ونجاح الراكبة في تقديمهما (`201`)، ورفض حل الشكوى إدارياً بدون `resolution_notes` (`400`)، وحل الشكوى وتحديث حالة المفقودات (`found` -> `returned`) مع التحقق من التوثيق في `admin_audit_logs`.
3. استعراض وإضافة وتحديث وحذف جهات الطوارئ والتحقق من التبديل التلقائي لـ `is_primary`، ومنع إطلاق `SOS` على رحلة غير نشطة (`ride #1` -> `422`)، ونجاح إطلاق `SOS` على الرحلة الجارية `#2` واستجابة المشرف وإغلاق النداء مع التوثيق في `admin_audit_logs`.

---

### 9. تفاصيل ما أُنجز في الدفعة الثامنة (Batch 8): برنامج الولاء والمكافآت (`loyalty_rewards`, `loyalty_transactions`, و `fn_redeem_reward`)، نظام الإشعارات (`notifications`)، لوحة مؤشرات الإدارة (`vw_admin_dashboard_kpis`)، وإعدادات النظام (`system_settings`)

#### أ) المدققات والخدمات (`validators`, `services`)
* **[`backend/src/validators/system.validator.js`](../../backend/src/validators/system.validator.js):**
  * مدققات: `validateIdParam`, `validateSettingKeyParam` (التحقق من مفتاح الإعداد الأساسي `setting_key`), `validateCreateLoyaltyReward`, `validateUpdateLoyaltyReward` (التحقق من `points_required > 0` و `discount_amount > 0`), `validateLoyaltyTransactionsQuery`, `validateListNotificationsQuery`, `validateAdminSendNotification` (دعم الإرسال لمستخدم محدد `user_id` أو لدور `role_code` أو للجميع `broadcast: true`), و `validateUpdateSystemSetting`.
* **[`backend/src/services/system.service.js`](../../backend/src/services/system.service.js):**
  * **برنامج الولاء والمكافآت (`loyalty_rewards`, `loyalty_transactions`, `fn_redeem_reward`):**
    * `listActiveLoyaltyRewards`, `getMyLoyaltySummaryAndHistory`, و `redeemLoyaltyReward`: استعراض المكافآت وملخص الرصيد والحركات، واستدعاء دالة PostgreSQL **`SELECT fn_redeem_reward($1, $2)`** داخل `withTransaction` لتنفيذ قفل السجل (`FOR UPDATE`) والتحقق من كفاية النقاط وخصمها وإدراج حركة `'redeemed'` ذرياً، مع إنشاء إشعار فوري للراكب وبثه عبر `Socket.IO` (`notification:new`).
    * `listAllLoyaltyRewardsAdmin`, `createLoyaltyReward`, `updateLoyaltyReward`, و `listAllLoyaltyTransactionsAdmin`: إدارة المكافآت وتوثيق `'CREATE_LOYALTY_REWARD'` و `'UPDATE_LOYALTY_REWARD'` في `admin_audit_logs`.
  * **نظام الإشعارات (`notifications` + `Socket.IO`):**
    * `listMyNotifications` (مع عداد `unread_count`), `markNotificationAsRead` (ضبط `is_read = TRUE` و `read_at = COALESCE(read_at, now())` لتحقيق قيد `chk_notifications_read`), `markAllMyNotificationsAsRead`, و `sendAdminNotification` (الإرسال الفردي أو الجماعي حسب الدور أو العام مع البث اللحظي وتوثيق `'SEND_NOTIFICATION'` في `admin_audit_logs`).
  * **لوحة مؤشرات الإدارة والتحليلات (`vw_admin_dashboard_kpis`):**
    * `getAdminDashboardKpisAndAnalytics()`: جلب المؤشرات العشرة من العرض **`vw_admin_dashboard_kpis`** مشفوعةً بتوزيع الرحلات والطلبات والسائقين وأداء فئات المركبات وأحدث النشاطات.
  * **إعدادات النظام العامة (`system_settings`):**
    * `listPublicSettings`, `listAllSystemSettingsAdmin`, و `updateSystemSetting`: تحديث قيمة الإعداد مع ضبط **`updated_at = now()` و `updated_by = adminId` صراحةً** في الاستعلام وتوثيق `'UPDATE_SYSTEM_SETTING'` في `admin_audit_logs`.

#### ب) المتحكم والمسارات (`backend/src/controllers/system.controller.js`, `backend/src/routes/system.routes.js`)

| الوظيفة | Method | Endpoint | الحماية والصلاحية | الجداول / الدوال / العروض المستخدمة |
| :--- | :--- | :--- | :--- | :--- |
| عرض مكافآت الولاء النشطة | `GET` | `/api/v1/loyalty/rewards` | `authenticate` | `loyalty_rewards` |
| ملخص وسجل نقاط الولاء للراكب | `GET` | `/api/v1/loyalty/my` | دور `passenger` | `passengers`, `loyalty_transactions`, `loyalty_rewards` |
| استبدال مكافأة ولاء ذرياً | `POST` | `/api/v1/loyalty/redeem/:rewardId` | `passenger.loyalty.redeem` | **`fn_redeem_reward`**, `loyalty_transactions`, `notifications` + `Socket.IO` |
| عرض جميع مكافآت الولاء للإدارة | `GET` | `/api/v1/admin/loyalty-rewards` | `loyalty.manage` | `loyalty_rewards`, `loyalty_transactions` |
| إنشاء مكافأة ولاء جديدة | `POST` | `/api/v1/admin/loyalty-rewards` | `loyalty.manage` | `loyalty_rewards`, `admin_audit_logs` |
| تحديث مكافأة ولاء | `PATCH` | `/api/v1/admin/loyalty-rewards/:id` | `loyalty.manage` | `loyalty_rewards`, `admin_audit_logs` |
| سجل جميع حركات الولاء للإدارة | `GET` | `/api/v1/admin/loyalty-transactions` | `loyalty.manage` | `loyalty_transactions`, `users`, `loyalty_rewards` |
| عرض إشعاراتي وعداد غير المقروءة | `GET` | `/api/v1/notifications/my` | `authenticate` | `notifications` |
| تعليم إشعار محدد كمقروء | `PATCH` | `/api/v1/notifications/:id/read` | `authenticate` | `notifications` (`chk_notifications_read`) |
| تعليم كافة إشعاراتي كمقروءة | `PATCH` | `/api/v1/notifications/read-all` | `authenticate` | `notifications` (`chk_notifications_read`) |
| إرسال إشعار إداري (فردي/دور/عام) | `POST` | `/api/v1/admin/notifications` | `notifications.send` | `notifications`, `users`, `admin_audit_logs` + `Socket.IO` |
| مؤشرات لوحة التحكم والتحليلات | `GET` | `/api/v1/admin/dashboard/kpis` | `reports.view` | **`vw_admin_dashboard_kpis`**, `rides`, `drivers`, `vehicle_categories` |
| عرض إعدادات النظام العامة | `GET` | `/api/v1/settings` | `authenticate` | `system_settings` |
| عرض كافة إعدادات النظام للإدارة | `GET` | `/api/v1/admin/settings` | `settings.manage` | `system_settings` |
| تحديث إعداد نظام | `PATCH` | `/api/v1/admin/settings/:key` | `settings.manage` | `system_settings` (`updated_at = now()`), `admin_audit_logs` |

#### ج) الاختبارات التكاملية المنفذة للدفعة الثامنة (`backend/tests/system.test.js`)
تم تنفيذ **3 مجموعات اختبار تكاملية شاملة** (ليصبح الإجمالي الكلي **`31/31 pass` بنسبة نجاح 100%**)، مع تنظيف كامل للبيانات المؤقتة واستعادة رصيد ولاء سارة (`7` نقاط) وحالة الإشعارات والإعدادات التأسيسية في `after()`:
1. استعراض المكافآت النشطة (`3` مكافآت تأسيسية)، والتحقق من ملخص ولاء الراكبة سارة (`7` نقاط رصيد حالي = `17` مكتسبة − `10` مستبدلة)، وإنشاء وتحديث مكافأة ولاء من الإدارة، ورفض استبدال مكافأة تتطلب نقاطاً أكبر من رصيد الراكبة عبر `fn_redeem_reward` برمز `422 BUSINESS_RULE_VIOLATION`، ونجاح استبدال مكافأة مناسبة والتحقق من خصم النقاط ذرياً وإدراج حركة `'redeemed'` وإنشاء الإشعار.
2. جلب إشعارات المستخدم والتحقق من `unread_count`، وإرسال إشعار إداري لمستخدم محدد ولجميع السائقين، ومنع مستخدم آخر من تعليم إشعار لا يخصه كمقروء (`404`)، وتعليم إشعار محدد ثم جميع الإشعارات كمقروءة مع التحقق من قيد `chk_notifications_read`.
3. التحقق من السماح لمدير التقارير (`reports_viewer`) والمدير العام بعرض `GET /api/v1/admin/dashboard/kpis` ومنع الراكب والسائق (`403`)، ومطابقة المؤشرات العشرة مع القيم التأسيسية، واستعراض وتحديث إعدادات النظام في `system_settings` والتحقق من تحديث `updated_at` صراحةً وتوثيق جميع العمليات في `admin_audit_logs`.

---

### 10. تفاصيل طبقة البث والتتبع اللحظي عبر Socket.IO (`Real-Time WebSocket Tracking` — الدفعة التاسعة Batch 9)

#### أ) التهيئة، المصادقة اللحظية، والإغلاق الآمن (`backend/src/sockets/index.js`, `backend/server.js`)
* **[`backend/src/sockets/index.js`](../../backend/src/sockets/index.js):**
  * `initSocketServer(httpServer)`: تهيئة خادم `Socket.IO` مرتبطاً بـ `http.Server` مع إعدادات `CORS` و `pingTimeout` و `pingInterval`.
  * وسيط المصادقة `io.use(...)`: يستخرج `Access Token` من `socket.handshake.auth.token` أو ترويسة `Authorization: Bearer ...`، يفحصه عبر `verifyAccessToken` (`src/utils/jwt.js`), يتحقق في `masari_db` من أن حالة المستخدم `active`، ويجلب أدواره وصلاحياته من `vw_user_permissions` ليحقن `socket.user = { userId, fullName, roles, permissions }` قبل السماح بالاتصال.
  * الانضمام التلقائي لغرفة المستخدم الخاصة `user:<userId>`، وإلحاق المشرفين وحاملي صلاحيات `rides.monitor` أو `drivers.view` تلقائياً بغرفة المراقبة الحية **`admin:live-map`**.
  * `closeSocketServer()`: إغلاق اتصالات WebSocket بأمان عند إيقاف الخادم.
* **[`backend/server.js`](../../backend/server.js):**
  * تغليف تطبيق Express داخل `http.createServer(app)`، وتمريره إلى `initSocketServer(server)`، واستدعاء `await closeSocketServer()` ضمن إجراءات الإغلاق الآمن (`Graceful Shutdown`) قبل إغلاق تجمع اتصالات PostgreSQL.

#### ب) الغرف اللحظية، حساب المسافة والـ `ETA`، والحفظ الذكي (`backend/src/sockets/tracking.socket.js`)
* **[`backend/src/sockets/tracking.socket.js`](../../backend/src/sockets/tracking.socket.js):**
  1. **`ride:join`:** يتحقق من وجود الرحلة في `rides` مرتبطة بطلبها في `ride_requests`، ويسمح فقط للراكب أو السائق المخصصين للرحلة أو المشرف المخوّل بالانضمام إلى الغرفة `ride:<rideId>`، ويعيد بيانات الرحلة ونقطتي الانطلاق والوصول.
  2. **`driver:location:send`:** يستقبل إحداثيات السائق (`lat`, `lng`, `heading`, `speed`, `rideId?`)، ويتحقق من نطاق الإحداثيات (`[-90..90]`, `[-180..180]`) وملكية السائق للرحلة، ثم يحدد الهدف الحالي (نقطة الالتقاء `pickup` إذا كانت الرحلة في مرحلة `accepted`/`arriving`، أو نقطة الوجهة `dropoff` إذا كانت `in_progress`)، ويحسب فوراً عبر `src/utils/geo.js`:
     * المسافة المتبقية بالكيلومتر (`remaining_distance_km`) عبر معادلة Haversine.
     * أقصر خط جغرافي (`short_line`: نقطتا البداية والنهاية `[lat, lng]`).
     * الزمن المتوقع للوصول بالدقائق (`eta_minutes`) بناءً على السرعة الفعلية أو المتوسطة.
  3. **`ride:location:update`:** يبث الحمولة اللحظية فوراً إلى جميع المشتركين في غرفة الرحلة `ride:<rideId>` (بمن فيهم الراكب) وإلى غرفة المراقبة الإدارية **`admin:live-map`**.
  4. **`passenger:location:send`:** يتيح للراكب بث موقعه اللحظي قبل انطلاق الرحلة (`accepted` / `arriving`) إلى غرفة `ride:<rideId>` عبر الحدث `passenger:location:update` لتسهيل وصول السائق لنقطة الالتقاء (`Pickup Point`).
  5. **الحفظ الذكي المجدول في PostgreSQL (`Throttled DB Sync`):** يحفظ موقع السائق في جدول `driver_realtime_locations` (`UPSERT`) ويسجل نقطة التتبع في جدول `ride_tracking` بفاصل زمني محكوم (`5` ثوانٍ أو عند تغير المسافة بأكثر من `50` متراً أو عند تمرير `forceSync`) لمنع إغراق قاعدة البيانات بالاستعلامات عالية التردد.

#### ج) الاختبارات التكاملية لطبقة البث اللحظي (`backend/tests/socket.tracking.test.js`)
تم تنفيذ **مجموعتي اختبار تكامليتين شاملتين** عبر `socket.io-client` (ليصبح الإجمالي الكلي **`19/19 pass` بنسبة نجاح 100%**)، مع حذف نقاط التتبع المؤقتة وإعادة ضبط متسلسلة `ride_tracking` واستعادة موقع السائق التأسيسي في `after()`:
1. رفض الاتصال بدون توكن (`AUTHENTICATION_REQUIRED`) أو بتوكن مزيف (`INVALID_TOKEN`)، ورفض انضمام راكب غير مالك للرحلة رقم `#2` (`FORBIDDEN_RIDE_ROOM`).
2. انضمام السائق التأسيسي (`driver2@masari.ye`) والراكبة التأسيسية (`passenger2@masari.ye`) والمدير (`admin@masari.ye`) إلى غرفة الرحلة الجارية `ride:2`، وإرسال `driver:location:send` واستقبال الراكب والمدير (`admin:live-map`) لحدث `ride:location:update` فوراً متضمناً `remaining_distance_km` و `eta_minutes` و `short_line`، والتأكد من الحفظ الفعلي في `driver_realtime_locations` و `ride_tracking`، واختبار بث موقع الراكب `passenger:location:send` واستقباله لدى السائق.

---

### 11. تفاصيل الدفعة العاشرة والأخيرة (Batch 10): توثيق واجهات `OpenAPI 3.0.3 / Swagger UI` والاختبار التكاملي الشامل النهائي (`End-to-End Verification`)

#### أ) مواصفة `OpenAPI 3.0.3` وعارض التوثيق التفاعلي (`src/docs/openapi.spec.js`, `src/routes/docs.routes.js`)
* **[`backend/src/docs/openapi.spec.js`](../../backend/src/docs/openapi.spec.js):**
  * يصدر وثيقة `OpenAPI 3.0.3` متكاملة تضم المجموعات الوظيفية الثماني (`tags`)، ونظام حماية `BearerAuth (JWT)`، ونماذج الاستجابات القياسية والـ 16 نوع `ENUM`، وتوثيق مسارات الـ REST API المنفذة عبر الدفعات 1 إلى 10، بالإضافة إلى قسم **`x-socketio-documentation`** الذي يوثق غرف وأحداث `Socket.IO` اللحظية.
* **[`backend/src/routes/docs.routes.js`](../../backend/src/routes/docs.routes.js):**
  * `GET /api/v1/openapi.json`: يعيد وثيقة المواصفة الكاملة بصيغة JSON (`200 OK`).
  * `GET /api/v1/docs`: يقدم صفحة التوثيق التفاعلي الكاملة (`Swagger UI`) مع ترويسة `Content-Security-Policy` مخصصة لتشغيل الواجهة التفاعلية وتجربة المسارات مباشرةً من المتصفح.

#### ب) الاختبار التكاملي الشامل النهائي ورحلة النظام الكاملة (`backend/tests/e2e.openapi.test.js`)
تم تنفيذ **مجموعتي اختبار تكامليتين شاملتين** في [`backend/tests/e2e.openapi.test.js`](../../backend/tests/e2e.openapi.test.js) (ليصل الإجمالي النهائي لحزمة الاختبارات إلى **`33/33 pass` بنسبة نجاح 100% عبر 10 ملفات اختبار**):
1. التحقق من صحة وشمولية مواصفة `GET /api/v1/openapi.json` (`openapi === '3.0.3'`, الـ 8 `tags`, `BearerAuth`, `x-socketio-documentation`, وكافة المسارات الرئيسية) وصفحة `GET /api/v1/docs` (`200 OK`, `text/html`).
2. **اختبار الرحلة الذهبية المتكاملة (`End-to-End Golden Journey`):**
   * **الخطوة 1 (Batch 5):** استعراض المعالم المرجعية في إب وحساب الأجرة المسبقة بين جامعة إب والمعاين عبر `POST /api/v1/pricing/estimate` (`fn_calculate_fare`).
   * **الخطوة 2 (Batch 6):** إنشاء طلب رحلة من الراكبة سارة (`POST /api/v1/ride-requests`)، واستعراضه وقبوله من السائق الأول (`POST /api/v1/driver/ride-requests/:id/accept`) وتحوله تلقائياً إلى `on_trip`.
   * **الخطوة 3 (Batches 6 & 8):** تدرج آلة الحالة (`arriving -> in_progress -> completed` بمسافة `5.0` كم ومدة `15` دقيقة)، والتحقق من حساب `final_fare = 1800` ريال ومنح `18` نقطة ولاء تلقائياً ليصبح رصيد سارة `25` نقطة وعودة السائق إلى `online`.
   * **الخطوة 4 (Batch 7):** تقييم السائق من الراكبة سارة (`POST /api/v1/ratings`) والتحقق من تحديث `drivers.rating_avg` و `total_ratings` تلقائياً.
   * **الخطوة 5 (Batch 8):** استبدال مكافأة الولاء (`POST /api/v1/loyalty/redeem/1` عبر `fn_redeem_reward`) ليصبح رصيد سارة `15` نقطة، والتحقق من وصول إشعار الاستبدال في `GET /api/v1/notifications/my`، وتحديث مؤشرات `GET /api/v1/admin/dashboard/kpis` (`completed_rides = 2`, `total_fares_yer = 3520`).

---

## ثالثاً: سجل المشكلات المكتشفة والحلول الهندسية المطبّقة

1. **إزالة تحذير `pg` (`DeprecationWarning: Calling client.query() when the client is already executing a query`):**
   * **السبب:** عند استخدام `pool.on('connect', (client) => client.query("SET TIME ZONE ..."))`، كانت `pg` تبدأ الاستعلام الأول للتطبيق على نفس الاتصال قبل انتهاء استعلام ضبط المنطقة الزمنية غير المتزامن.
   * **الحل:** إزالة `pool.on('connect')` واستبدالها بخيار التأسيس المباشر في إعدادات `Pool`: `options: '-c TimeZone=Asia/Aden'`، مما أزال التحذير تماماً مع الحفاظ على توقيت اليمن في كل اتصال.
2. **التشغيل المتوازي للاختبارات على قاعدة البيانات المشتركة:**
   * **السبب:** مشغل الاختبارات في Node v24 (`node --test tests/*.test.js`) يشغل ملفات الاختبار بالتوازي افتراضياً، ما قد يسبب تداخلاً على تسلسل الهوية أو الحقول التأسيسية أثناء التنظيف.
   * **الحل:** ضبط سكريبت `"test"` في `backend/package.json` على `"node --test --test-concurrency=1 tests/*.test.js"` لضمان تنفيذ الملفات بتسلسل حتمي ونظيف.
3. **إبطال الجلسة الفوري عند تعليق الحساب في الدفعة الثالثة:**
   * عند استدعاء `updateUserStatus(..., 'suspended')` يتم زيادة عداد `userTokenVersions` عبر `revokeSession(..., revokeAllForUser: true)`، مما يوقف صلاحية أي `Access Token` قائم فوراً في طبقة `JWT` برمز `401 TOKEN_REVOKED` قبل الوصول إلى قاعدة البيانات، بينما يُرفض أي طلب تسجيل دخول جديد برمز `403 ACCOUNT_NOT_ACTIVE`.
4. **رصد الفروقات بين الوثائق القديمة والمخطط الفعلي (`schema.sql`):**
   * الوثائق الأولية (`PHASE1_REPORT.md` و `PHASE1_DATABASE_GUIDE.md`) وملفات `01_`, `02_`, `03_` و `masari_db_schema_and_seed.sql` تصف نسخة MySQL قديمة (17 جدولاً)، وملف `Masary_Database_Tables_Updated_v2.docx` يحتوي على تسميات جداول مختلفة (`trips`, `electronic_wallets`, `payments`). بينما المخطط الحي المعتمد هو `database/schema.sql` (26 جدولاً في PostgreSQL 18.3).
   * ملفا `database/schema.sql` و `database/masari_postgres_schema_and_seed.sql` متطابقان رقمياً (`SHA-256: E3F61D321EA723B2`)، وكذلك مجلدا `docs/` و `documentation/`.
5. **ملاحظات تشغيلية مهم مراعاتها في الدفعات القادمة (دون تعديل قاعدة البيانات):**
   * جدولا `driver_realtime_locations` و `system_settings` يحتويان على عمود `updated_at` لكن لم يُربطا بمشغل `trg_*_updated_at` في `schema.sql`؛ وقد تم تحديث `updated_at = now()` صراحةً في `updateMyLocation` لـ `driver_realtime_locations`، وسيتبع نفس النهج في `system_settings`.
   * الطلبات المنتهية زمنياً (`expires_at < now()`) في `ride_requests` تحتاج تحديث حالتها إلى `'expired'` قبل إنشاء طلب جديد للراكب لتفادي المنع عبر الفهرس الجزئي `ux_requests_one_pending_per_passenger`.
   * تنظيف سجلات الاختبار في `admin_audit_logs` داخل بيئة الاختبار فقط يستخدم `SET LOCAL session_replication_role = 'replica'` داخل معاملة التنظيف دون تعديل أي مشغل أو بنية في `masari_db`.

---

## رابعاً: حالة الإنجاز النهائية وطريقة التشغيل والاختبار

### حالة الدفعات العشر للخادم الخلفي (Backend — مكتملة 100% ✅)
* **الدفعة 1 (مكتملة ✅):** النواة التشغيلية، الاتصال بـ PostgreSQL 18.3، الثوابت، ومعالج الأخطاء المركزي (`5/5 pass`).
* **الدفعة 2 (مكتملة ✅):** المصادقة، التسجيل الذري، تدوير التوكن `SHA-256`، وحراس `RBAC` (`6/6 pass`).
* **الدفعة 3 (مكتملة ✅):** إدارة المستخدمين، الأدوار والصلاحيات، وسجل التدقيق `admin_audit_logs` (`3/3 pass`).
* **الدفعة 4 (مكتملة ✅):** إدارة السائقين، المركبات، الوثائق، التوفر، والموقع اللحظي (`3/3 pass`).
* **الدفعة 5 (مكتملة ✅):** التسعير المسبق (`fn_calculate_fare`)، فئات المركبات، والمعالم المرجعية (`3/3 pass`).
* **الدفعة 6 (مكتملة ✅):** دورة حياة طلبات الرحلات والرحلات الفعلية ومشغلات `State Machine` (`3/3 pass`).
* **الدفعة 7 (مكتملة ✅):** الجودة والسلامة والطوارئ (`Ratings`, `Complaints`, `Lost Items`, `SOS`, `Emergency Contacts`) (`3/3 pass`).
* **الدفعة 8 (مكتملة ✅):** برنامج الولاء (`fn_redeem_reward`)، الإشعارات، مؤشرات `vw_admin_dashboard_kpis`، وإعدادات النظام (`3/3 pass`).
* **الدفعة 9 (مكتملة ✅):** طبقة التتبع والبث اللحظي عبر `Socket.IO` (`2/2 pass`).
* **الدفعة 10 (مكتملة ✅):** توثيق واجهات `OpenAPI 3.0.3 / Swagger UI` والاختبار التكاملي الشامل النهائي `E2E` (`2/2 pass`).

### أوامر التشغيل والتحقق السريعة
```powershell
# 1. التحقق من سلامة قاعدة البيانات (26 جدولاً + مؤشرات KPIs)
powershell -ExecutionPolicy Bypass -File d:\axkar\fainal_msarry\scripts\verify_postgres.ps1

# 2. تشغيل كافة الاختبارات التكاملية (33 اختباراً بالتسلسل الآمن عبر 10 ملفات اختبار)
cd d:\axkar\fainal_msarry\backend
npm test

# 3. تشغيل الخادم الخلفي (HTTP + Socket.IO + Swagger UI على /api/v1/docs)
npm start
# أو في وضع التطوير التلقائي:
npm run dev

# 4. الوصول إلى لوحة تحكم مساري الإدارية المتكاملة (Admin Dashboard SPA):
# تصفح: http://localhost:5000/admin/
```

---

## خامساً: إنجاز لوحة التحكم الرئيسية للمدير (Masari Admin Dashboard — Phase 3)

تم بحمد الله بناء وتكامل لوحة التحكم الإدارية بالكامل في مجلد [`admin_dashboard/`](../admin_dashboard) وربطها تخديمياً ومباشراً بالخادم الخلفي وقاعدة بيانات `masari_db` وشبكة `Socket.IO`:

1. **الربط المعماري والتخديم المباشر:**
   * تم تفعيل تخديم ملفات لوحة التحكم في Express عبر المسار `GET /admin/` في [`backend/src/app.js`](../backend/src/app.js).
   * ضبط سياسة `helmet.contentSecurityPolicy` لتسمح بمصادر CDN المعتمدة (Tailwind CSS, Leaflet Maps, Chart.js, Lucide Icons, Socket.IO Client).
2. **المصادقة وإدارة الجلسات وتدوير التوكن الذري (Auth & Token Rotation):**
   * وحدة اتصال مركزية [`admin_dashboard/js/api.js`](../admin_dashboard/js/api.js) تعترض استجابات `401` لتدوير الرمز تلقائياً عبر `POST /api/v1/auth/refresh` دون مقاطعة جلسة العمل، وتدعم تسجيل الخروج وتغيير كلمة المرور.
   * تكيف ديناميكي مع الصلاحيات الـ 41 والأدوار الـ 7 عبر [`admin_dashboard/js/auth.js`](../admin_dashboard/js/auth.js) لإخفاء وتفعيل أزرار العمليات حسب صلاحيات المشرف المستمدة من `vw_user_permissions`.
3. **الأقسام الوظيفية السبعة المتكاملة (All 7 Admin Modules):**
   * **غرفة القيادة التنفيذية والخريطة الحية ([`dashboard.js`](../admin_dashboard/js/pages/dashboard.js)):** شريط المؤشرات العشرة المستمد من `vw_admin_dashboard_kpis`، رادار خريطة إب التفاعلية عبر `Leaflet` و `Socket.IO` (غرفة `admin:live-map`) لمتابعة حركة السائقين ورسم `short_line` ومؤشرات `ETA` ووميض طوارئ `SOS`، بالإضافة إلى الرسوم البيانية لتوزيع الرحلات وإيرادات الفئات.
   * **إدارة السائقين والأسطول والوثائق ([`drivers.js`](../admin_dashboard/js/pages/drivers.js)):** استعراض واعتماد وتجميد السائقين مع تحويل حالة التوفر، تدقيق وقبول/رفض الوثائق مع فرض إدخال `rejection_reason` وفق قيد `chk_documents_rejection_reason`، وإدارة حالات تشغيل أسطول المركبات.
   * **مراقبة الرحلات والعمليات ([`rides.js`](../admin_dashboard/js/pages/rides.js)):** استعراض ومراقبة دورة حياة الرحلات الخمسة (State Machine)، خط التتبع الزمني وتفاصيل الأجرة ونقاط الولاء، والإلغاء الإداري القسري في الطوارئ مع توثيق السبب في سجل التدقيق.
   * **التسعير المسبق، فئات المركبات، ومعالم إب ([`pricing.js`](../admin_dashboard/js/pages/pricing.js)):** إدارة قواعد التسعير المؤرخة مع احترام قيد التفرد النشط `ux_pricing_one_active_per_category`، إدارة فئات المركبات، محاكي حاسبة الأجرة المسبقة الحتمية عبر دالة PostgreSQL **`fn_calculate_fare`**، وإدارة المعالم المرجعية في إب.
   * **مركز الأمان والسلامة والطوارئ ([`safety.js`](../admin_dashboard/js/pages/safety.js)):** متابعة نداءات الاستغاثة SOS النشطة والتحرك الفوري وإغلاق البلاغات، معالجة شكاوى الركاب والسائقين مع فرض `resolution_notes`، ومتابعة تسليم المفقودات.
   * **إدارة المستخدمين والأدوار والتحكم بالوصول ([`users.js`](../admin_dashboard/js/pages/users.js)):** استعراض وفلترة المستخدمين، إنشاء موظفين إداريين جدد، تعليق وتفعيل الحسابات مع إبطال التوكنات، وإسناد مصفوفة الأدوار الـ 7 مع مراعاة مشغل `trg_fn_check_user_profile`.
   * **برنامج الولاء والإشعارات وإعدادات النظام والتدقيق ([`system.js`](../admin_dashboard/js/pages/system.js)):** إدارة مكافآت وسجلات حركات الولاء عبر `fn_redeem_reward`، بث الإشعارات اللحظية عبر `Socket.IO`، تعديل إعدادات النظام الـ 6، ومستعرض سجل التدقيق الجنائي غير القابل للتعديل (`admin_audit_logs`) مع نافذة مقارنة بصرية (`JSONB Diff Modal`).
4. **نظام الواجهة الموحدة وتجربة المستخدم الخالية من الأخطاء:**
   * واجهة عربية أصيلة (`RTL`) بنمط بصري احترافي يدعم الوضعين الليلي والنهاري (Dark/Light mode).
   * استبدال `alert/confirm/prompt` بنظام نوافذ حوارية تفاعلية [`admin_dashboard/js/modal.js`](../admin_dashboard/js/modal.js) وإشعارات منبثقة ذكية [`admin_dashboard/js/toast.js`](../admin_dashboard/js/toast.js) تُترجم أكواد الـ Backend بدقة.


