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

---

## 📌 حالة المشروع ومراحله
- [x] **المرحلة الأولى:** تصميم وتطوير والتحقق من قاعدة البيانات المركزية (PostgreSQL) — **مكتملة 100%**.
- [ ] **المرحلة الثانية:** بناء وتوثيق الخادم المركزي `backend/` (Node.js + Express).
- [ ] **المرحلة الثالثة:** تطوير لوحة تحكم المدير `admin_dashboard/` (React).
- [ ] **المرحلة الرابعة:** تطوير تطبيقي الجوال `passenger_app/` و `driver_app/` (Flutter).
