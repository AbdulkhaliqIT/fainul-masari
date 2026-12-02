# وثيقة التقرير الهندسي والتنفيذي الشامل — ما تم إنجازه في مشروع «مساري — Masari»

> **اسم المشروع:** مساري — نظام النقل التشاركي الذكي (Masari Smart Ride-Sharing System)  
> **النطاق الجغرافي:** محافظة إب — الجمهورية اليمنية  
> **تاريخ التحديث:** 15 نوفمبر 2026  
> **الحالة الحالية:** المرحلة الأولى (قاعدة البيانات PostgreSQL 18.3) مكتملة ومحققة 100% ｜ المرحلة الثانية (الخادم الخلفي Backend): أُنجزت **الخطوة الأولى + الدفعات من الأولى إلى الرابعة (Batches 1–4) + طبقة البث والتتبع اللحظي عبر Socket.IO** واختُبرت جميعها بنجاح (`19/19 pass`).

---

## ملخص تنفيذي شامل

تم حتى الآن إنجاز ست ركائز أساسية في المشروع:

1. **التحقق الكامل من قاعدة البيانات المركزية (`masari_db` على PostgreSQL 18.3):** فُحصت كافة الكائنات والجداول والقيود والدوال والمشغلات في جلسة قراءة فقط (`default_transaction_read_only = on`) دون أي تعديل على البنية أو البيانات التأسيسية، ورُصدت الفروقات بين الوثائق القديمة والمخطط المعتمد (`database/schema.sql`).
2. **تأسيس وتشغيل واختبار نواة الخادم الخلفي (`backend/` — الخطوة الأولى + الدفعة الأولى Batch 1):** تم بناء الهيكل المعماري الطبقي داخل `backend/src/`، وتثبيت حزم التشغيل الأساسية، وربط الخادم بقاعدة البيانات عبر تجمع اتصالات مُحصّن (`pg.Pool`)، وبناء الثوابت المطابقة للقاعدة، وأدوات الاستجابة الموحدة، ومعالج الأخطاء المركزي المترجم لأخطاء PostgreSQL، ووسائط التحقق وتحديد معدل الطلبات.
3. **نظام المصادقة والتسجيل وإدارة الجلسات والصلاحيات (`backend/` — الدفعة الثانية Batch 2):** تم تثبيت `jsonwebtoken` و `bcryptjs`، وبناء نظام تشفير كلمات المرور المتوافق مع `$2a$10$` (`pgcrypto`)، وتوليد وتدوير التوكنات مع تخزين بصمة `SHA-256` فقط لرمز التحديث، وبناء وسائط المصادقة وحراس الأدوار والصلاحيات (`authenticate`, `authorizeRoles`, `requirePermission`) المرتبطة بـ `vw_user_permissions` و `fn_user_has_role` و `fn_user_has_permission`، وبناء 7 مسارات `/api/v1/auth/*`.
4. **إدارة المستخدمين والأدوار وسجل التدقيق الإداري (`backend/` — الدفعة الثالثة Batch 3):** تم بناء خدمة التدقيق غير القابل للتعديل (`admin_audit_logs`) مع استخراج آمن لعناوين `INET`، وبناء 9 مسارات للملف الشخصي وإدارة المستخدمين والأدوار والصلاحيات وسجل التدقيق (`/api/v1/users/*` و `/api/v1/admin/*`) مع احترام مشغلي `trg_fn_check_user_profile` و `trg_audit_block_update`.
5. **إدارة السائقين والمركبات والوثائق والموقع اللحظي (`backend/` — الدفعة الرابعة Batch 4):** تم بناء 15 مساراً جديداً (8 مسارات خدمة ذاتية للسائق تحت `/api/v1/drivers/*` و7 مسارات إدارة تحت `/api/v1/admin/*`) تشمل إدارة ملف السائق، حالة التوفر (`online` / `offline`)، بث الإحداثيات اللحظية (`driver_realtime_locations`)، تسجيل المركبات وربطها بفئات الخدمة (`vehicle_categories`)، رفع ومراجعة الوثائق (`driver_documents`)، واعتماد/تعليق السائقين مع التوثيق الذري في `admin_audit_logs`.
6. **طبقة البث والتتبع اللحظي عبر Socket.IO (`backend/src/sockets/`):** تم ربط `Socket.IO` مع `http.Server` في `server.js` مع دعم الإغلاق الآمن (`Graceful Shutdown`)، وبناء وسيط مصادقة JWT للاتصالات اللحظية (`io.use(...)`)، وتنفيذ أحداث الغرف اللحظية (`ride:join`, `driver:location:send`, `ride:location:update`, `passenger:location:send`, وغرفة المراقبة الإدارية `admin:live-map`) مع حساب المسافة المتبقية وأقصر خط (`short_line`) والزمن المتوقع (`ETA`) عبر `geo.js` والحفظ الذكي المجدول (`Throttled DB Sync` كل 5 ثوانٍ) في `driver_realtime_locations` و `ride_tracking`، واجتياز جميع الاختبارات الآلية (`19/19 pass`: 5 للنواة + 6 للمصادقة + 3 للـ RBAC + 3 للسائقين والمركبات والوثائق + 2 لطبقة التتبع اللحظي عبر Socket.IO).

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

تم إنجاز **الخطوة الأولى (الأساس التشغيلي)** ثم **الدفعات من الأولى إلى الرابعة (Batches 1–4)** بالإضافة إلى **طبقة البث والتتبع اللحظي عبر Socket.IO** وفق معمارية الطبقات النظيفة.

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
│   │   └── user.controller.js                # متحكم الملف الشخصي وإدارة المستخدمين والأدوار وسجل التدقيق
│   ├── middlewares/
│   │   ├── auth.middleware.js                # authenticate + authorizeRoles + requirePermission
│   │   ├── error.middleware.js               # معالج 404 + المعالج المركزي ومترجم أخطاء PostgreSQL
│   │   ├── rateLimiter.middleware.js         # تحديد معدل الطلبات في الذاكرة
│   │   ├── rbac.middleware.js                # إعادة تصدير وسطاء التحقق من الأدوار والصلاحيات
│   │   └── validate.middleware.js            # وسيط التحقق من صحة المدخلات
│   ├── routes/
│   │   ├── index.js                          # راوتر /api/v1 ومعالج فحص الصحة وربط /auth و /users و /drivers و /admin
│   │   ├── auth.routes.js                    # تعريف مسارات المصادقة السبعة وربطها بالوسائط
│   │   ├── driver.routes.js                  # تعريف مسارات /drivers/* و /admin/* الخاصة بالسائقين والمركبات والوثائق
│   │   └── user.routes.js                    # تعريف مسارات /users/* و /admin/* التسعة وربطها بالصلاحيات
│   ├── services/
│   │   ├── audit.service.js                  # التوثيق في admin_audit_logs واستعراض سجل التدقيق
│   │   ├── auth.service.js                   # منطق التسجيل الذري، الدخول، التدوير، الخروج، وتغيير كلمة المرور
│   │   ├── driver.service.js                 # منطق إدارة السائقين والمركبات والوثائق والتوفر والموقع اللحظي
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
│   │   └── user.validator.js                 # مخططات التحقق لملف المستخدم وإدارة الحسابات والأدوار وسجل التدقيق
│   └── app.js                                # تعريف تطبيق Express (Helmet, CORS, JSON, Routes, Errors)
├── tests/
│   ├── health.test.js                        # اختبارات الدفعة الأولى (5 اختبارات فعلية)
│   ├── auth.test.js                          # اختبارات الدفعة الثانية (6 مجموعات اختبارات تكاملية)
│   ├── rbac.test.js                          # اختبارات الدفعة الثالثة (3 مجموعات اختبارات تكاملية)
│   ├── driver.test.js                        # اختبارات الدفعة الرابعة (3 مجموعات اختبارات تكاملية)
│   └── socket.tracking.test.js               # اختبارات البث والتتبع اللحظي عبر Socket.IO (مجموعتا اختبار)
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

### 6. تفاصيل طبقة البث والتتبع اللحظي عبر Socket.IO (`Real-Time WebSocket Tracking`)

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

## رابعاً: خارطة الطريق المتبقية وطريقة التشغيل والاختبار

### الدفعات الخمس المتبقية من الخطوة الثانية (Backend)
* **الدفعة 5 (التالية):** التسعير (عبر `fn_calculate_fare`)، فئات المركبات (`vehicle_categories`)، والمعالم المرجعية (`locations`).
* **الدفعة 6:** دورة حياة طلبات الرحلات والرحلات الفعلية (مع مشغلات `State Machine`).
* **الدفعة 7:** الجودة والسلامة (`Ratings`, `Complaints`, `Lost Items`, `SOS`, `Emergency Contacts`).
* **الدفعة 8:** برنامج الولاء (`fn_redeem_reward`)، الإشعارات، ومؤشرات `vw_admin_dashboard_kpis` وإعدادات النظام.
* **الدفعة 9 (أُنجزت مبكراً ✅):** طبقة التتبع والبث اللحظي (`Socket.IO`).
* **الدفعة 10:** توثيق واجهات `OpenAPI / Swagger` والاختبار الشامل النهائي.

### أوامر التشغيل والتحقق السريعة لما تم إنجازه
```powershell
# 1. التحقق من سلامة قاعدة البيانات
powershell -ExecutionPolicy Bypass -File d:\axkar\fainal_msarry\scripts\verify_postgres.ps1

# 2. تشغيل كافة الاختبارات التكاملية (19 اختباراً بالتسلسل الآمن)
cd d:\axkar\fainal_msarry\backend
npm test

# 3. تشغيل الخادم الخلفي (HTTP + Socket.IO)
npm start
# أو في وضع التطوير التلقائي:
npm run dev
```

