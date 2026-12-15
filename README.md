# مشروع «مساري — Masari» للنقل التشاركي الذكي
> **مشروع تخرج جامعي** — نظام تطبيقي متكامل لخدمة النقل التشاركي الذكي (الراكب / السائق / الإدارة) في محافظة إب، الجمهورية اليمنية.

---

## 🏛️ الهيكلية المعمارية للمشروع (Monorepo Structure)

```text
Masari/
│
├── passenger_app/          # تطبيق الراكب (Flutter) - طلب الرحلات، التتبع الحي، نقاط الولاء
├── driver_app/             # تطبيق السائق (Flutter) - استقبال الطلبات، الملاحة GPS، إدارة المركبة
├── admin_dashboard/        # لوحة تحكم المدير (React) - إدارة المستخدمين، مراجعة الوثائق، العمليات
├── backend/                # الخادم المركزي (Node.js + Express) - واجهة البرمجة المركزية (REST APIs + Socket.io)
│
├── database/               # قاعدة البيانات المركزية (PostgreSQL 14+)
│   ├── schema.sql          # المخطط النهائي (21 كياناً + نظام RBAC + Triggers + Seed)
│   ├── queries.sql         # استعلامات التحقق والعمليات التشغيلية ولوحة KPIs
│   ├── masari_postgres_schema_and_seed.sql
│   └── masari_postgres_queries.sql
│
├── documentation/          # التوثيق الشامل، تقارير المراحل، ومخطط ERD للمناقشة الجامعية
│   ├── POSTGRESQL_SETUP_GUIDE.md
│   ├── PHASE1_DATABASE_GUIDE.md
│   └── PHASE1_REPORT.md
│
├── scripts/                # سكربتات الأتمتة (PowerShell)
│   ├── setup_postgres.ps1  # إنشاء واستيراد قاعدة masari_db تلقائياً
│   └── verify_postgres.ps1 # فحص سلامة الجداول والصلاحيات ومؤشرات الأداء
│
├── .env.example            # نموذج إعدادات الخادم وقاعدة البيانات
└── README.md
```

---

## 🚀 التقنيات المعتمدة (Tech Stack)

| الجزء | التقنية | الدور في النظام |
| :--- | :--- | :--- |
| **قاعدة البيانات (Database)** | **PostgreSQL 18** | قاعدة البيانات المركزية الوحيدة لجميع الأطراف (ACID + RBAC + Triggers) |
| **الخادم الخلفي (Backend)** | **Node.js + Express** | الخادم المركزي الذي يخدم الراكب والسائق والمدير عبر REST APIs |
| **التزامن اللحظي (Realtime)** | **Socket.io** | بث إحداثيات السائق وتحديثات حالة الرحلة لحظياً |
| **تطبيق الراكب (Passenger App)**| **Flutter** | تطبيق الهاتف للركاب |
| **تطبيق السائق (Driver App)** | **Flutter** | تطبيق الهاتف للسائقين |
| **لوحة المدير (Admin Dashboard)**| **React** | لوحة تحكم الويب لإدارة النظام والرقابة |

---

## ⚡ التشغيل السريع لقاعدة البيانات (Phase 1)

```powershell
# 1) استيراد المخطط والبيانات التأسيسية
powershell -ExecutionPolicy Bypass -File scripts\setup_postgres.ps1

# 2) تشغيل اختبارات التحقق الشاملة (21 كياناً + RBAC + KPIs)
powershell -ExecutionPolicy Bypass -File scripts\verify_postgres.ps1
```

## التثبيت الجديد للوحة المدير

نفّذ الأوامر التالية من جذر النسخة. البيئة المختبرة هي Node.js 24 وnpm 11 وPostgreSQL 18. أضف برنامجي `psql` و`createdb` إلى `PATH` إن لم يتعرف عليهما PowerShell.

```powershell
npm.cmd --prefix admin_dashboard ci
npm.cmd --prefix admin_dashboard run build
npm.cmd --prefix backend ci

$env:NODE_ENV = 'development'
$env:PORT = '3000'
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '5432'
$env:DB_USER = 'postgres'
$env:DB_NAME = 'masari_admin_dev'
$credential = Get-Credential -UserName $env:DB_USER -Message 'حساب PostgreSQL المحلي للتطوير'
$env:DB_PASSWORD = $credential.GetNetworkCredential().Password
$env:PGPASSWORD = $env:DB_PASSWORD
$env:JWT_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('hex'))"

createdb -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -E UTF8 -T template0 $env:DB_NAME
if ($LASTEXITCODE) { throw 'تعذّر إنشاء قاعدة التطوير الفارغة' }
foreach ($file in @(
  'database/schema.sql',
  'database/migrations/20261122_admin_operations.sql',
  'database/migrations/20261125_pricing_integrity.sql',
  'database/migrations/20261202_driver_document_attachments.sql',
  'database/migrations/20261213_emergency_contact_ownership.sql'
)) {
  psql -X -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d $env:DB_NAME -v ON_ERROR_STOP=1 -f $file
  if ($LASTEXITCODE) { throw "تعذّر تطبيق $file" }
}
Remove-Item Env:PGPASSWORD
npm.cmd --prefix backend test
npm.cmd --prefix backend start
```

يفتح الخادم لوحة React على `http://127.0.0.1:3000/admin/`. استخدم حسابات التطوير التي يزرعها `database/schema.sql`، وافحص الاتصال بقاعدة البيانات عبر `/health`. تختبر مجموعة الخادم تعدد الصفحات وحدود يوم عدن وتزيل بيانات اختبار التقارير عند الانتهاء. تتطلب بعض الاختبارات دور PostgreSQL محليًا يسمح بضبط `session_replication_role`. شغّل المخطط والاختبارات على قاعدة التطوير المستقلة التي أنشأتها أعلاه.

## ترقية قاعدة تطوير من الخطوة السادسة

ابدأ بقاعدة الخطوة السادسة التي طُبّق عليها المخطط وترحيلا 22 و25 نوفمبر. اضبط متغيرات الاتصال في المثال السابق على القاعدة المراد ترقيتها واستخدم إعدادات التشغيل المحلية المناسبة لها. أوقف خادم التطوير أثناء تطبيق الترحيل. يتطلب `psql` مصادقة PostgreSQL المحلية، مثل ضبط `PGPASSWORD` مؤقتًا كما في المثال السابق.

```powershell
npm.cmd --prefix admin_dashboard ci
npm.cmd --prefix admin_dashboard run build
npm.cmd --prefix backend ci

psql -X -h $env:DB_HOST -p $env:DB_PORT -U $env:DB_USER -d $env:DB_NAME -v ON_ERROR_STOP=1 -f database/migrations/20261202_driver_document_attachments.sql
if ($LASTEXITCODE) { throw 'تعذّرت ترقية قاعدة التطوير' }

npm.cmd --prefix backend start
```

طبّق الترحيل الأخير وحده على القاعدة الموجودة. ينشئ جدول المرفقات الداخلية ويترك بيانات السائقين والوثائق السابقة وقراراتها كما هي. خصّص قاعدة فارغة وفق مسار التثبيت الجديد لتشغيل مجموعة اختبارات الخادم.

## تشغيل تطبيقَي Flutter مع خادم التطوير

مرّر عنوان الخادم نفسه إلى كلا التطبيقين عبر `--dart-define=MASARI_API_ORIGIN=http://10.0.2.2:5000` لمحاكي Android، أو استخدم عنوان الجهاز الذي يشغّل الخادم مع هاتف فعلي. يعمل بناء الويب على أصل الصفحة افتراضيًا. عند تقديم البناء من أصل مستقل، مرّر عنوان API إلى Flutter وأضف أصل كل تطبيق ويب إلى `CORS_ORIGIN` في الخادم. يستخدم التطبيق القيمة نفسها لطلبات REST واتصال Socket.IO.

طبّق `database/migrations/20261213_emergency_contact_ownership.sql` مرة واحدة على قواعد الخطوة الثامنة قبل تشغيل الخادم المحدث. يحفظ الترحيل أرقام الدليل التأسيسي ويُبقي سجلات جهات الاتصال القديمة مجهولة المالك محفوظة للمراجعة الإدارية.

### تجربة مرفق وثيقة سائق

من حساب سائق تجريبي أرسل طلب JSON إلى `POST /api/v1/drivers/me/documents` مع `document_type` ورقم وثيقة تجريبي. أرسل البايتات داخل `file_base64` وعيّن `content_type` إلى `image/png` أو `image/jpeg` أو `application/pdf`. الحد الأقصى للمحتوى **4,194,304 بايت** قبل ترميز Base64. تُحفظ البايتات في PostgreSQL مع سجل الوثيقة.

من حساب مدير مخوّل افتح «الأسطول ← مراجعة الوثائق ← فتح الوثيقة»، أو افتحها من «ملف السائق». يعرض المتصفح الصور ويتيح تنزيل PDF. يمكن التحقق من البصمة عبر قراءة المسار `GET /api/v1/admin/documents/:id/attachment` برمز مدير تجريبي. صلاحية مراجعة الوثائق مطلوبة لقراءة المحتوى. تستمر الوثائق التي سجلت باستخدام `file_url` في الإشارة إلى مضيفها الخارجي، وتخضع صلاحية تنزيلها المباشر لإعدادات ذلك المضيف.

---

## 📌 حالة المشروع ومراحله
- [x] **المرحلة الأولى:** تصميم وتطوير والتحقق من قاعدة البيانات المركزية (PostgreSQL) — **مكتملة 100%**.
- [x] **المرحلة الثانية:** بناء وتوثيق الخادم المركزي `backend/` (Node.js + Express + Socket.IO + OpenAPI 3.0.3) — **مكتملة 100% (33/33 pass)**.
- [x] **المرحلة الثالثة:** تطوير لوحة تحكم المدير `admin_dashboard/` (Single Page Application متصلة حياً بالخادم و Socket.IO) — **مكتملة 100%**.
- [ ] **المرحلة الرابعة:** تطوير تطبيقي الجوال `passenger_app/` و `driver_app/` (Flutter).
