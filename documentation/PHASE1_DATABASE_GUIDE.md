# ============================================================================
#  مشروع التخرج: نظام «مساري» للنقل التشاركي الذكي
#  المرحلة الأولى — قاعدة البيانات (Phase 1: Database)
#  النطاق: محافظة إب — الجمهورية اليمنية   |   المحرّك: MySQL 8.0.16+ / MariaDB 10.4+
# ============================================================================

## 1) بنية الملفات المُسلَّمة

```
fainal_msarry/
├── database/
│   ├── masari_db_schema_and_seed.sql     # (أ) 17 جدولاً + 4 Triggers + 2 Views + Seed
│   ├── 01_server_user_and_grants.sql     # (ب) إنشاء masari_server@localhost + الصلاحيات
│   ├── 02_verification_queries.sql        # (ج) 5 استعلامات تحقق (+2 اختبار إضافي)
│   ├── 03_optional_spatial_indexes.sql    # (د) فهارس مكانية اختيارية (MySQL 8 فقط)
│   └── config/
│       └── my.ini.masari                 # (هـ) إعدادات utf8mb4 + +03:00 + InnoDB
├── scripts/
│   ├── setup_database.ps1                # استيراد المخطط + إنشاء الحساب (سطر أوامر واحد)
│   └── verify_database.ps1               # تشغيل استعلامات التحقق وعرض النتائج
├── docs/
│   └── PHASE1_DATABASE_GUIDE.md          # هذا الدليل
├── .env.example                          # إعدادات اتصال خادم Node.js للمرحلة الثانية
└── README.md
```

---

## 2) تنفيذ المرحلة الأولى عملياً من الصفر (4 خطوات)

### الخطوة 1 — تثبيت وتشغيل بيئة قواعد البيانات
- ثبّت **XAMPP** (يضم MySQL + phpMyAdmin) أو **MySQL Server 8.0 + MySQL Workbench**.
- شغّل خدمة MySQL على المنفذ الافتراضي **3306**، وافتح phpMyAdmin على `http://localhost/phpmyadmin`
  أو MySQL Workbench مع اتصال `localhost:3306`.
- تأكد أن المنفذ يعمل:
  ```powershell
  Test-NetConnection -ComputerName localhost -Port 3306
  ```

### الخطوة 2 — ضبط اللغة العربية ومحرك التخزين (InnoDB)
1. انسخ محتوى `database/config/my.ini.masari` إلى ملف `my.ini` الخاص بتثبيتك:
   - XAMPP: `C:\xampp\mysql\my.ini`
   - MySQL 8.0: `C:\ProgramData\MySQL\MySQL Server 8.0\my.ini`
2. أعد تشغيل MySQL من لوحة XAMPP (Stop → Start) أو: `mysqladmin -u root -p shutdown` ثم شغّل الخدمة.
3. تحقّق من الإعدادات:
   ```sql
   SELECT @@character_set_server, @@collation_server,
          @@default_storage_engine, @@time_zone;
   -- utf8mb4 | utf8mb4_unicode_ci | InnoDB | +03:00
   ```
   - `utf8mb4` + `utf8mb4_unicode_ci` ← حفظ الأسماء العربية والشوارع في إب بلا تشوّه.
   - `+03:00` ← توقيت اليمن official (من rifles UTC+3).
   - `InnoDB` ← دعم المفاتيح الأجنبية + المعاملات الذرية (ACID).

### الخطوة 3 — استيراد ملف المخطط والبيانات التأسيسية
**الطريقة A — phpMyAdmin:** اختر قاعدة `masari_db` (أو أنشئها) → تبويب **Import** → اختر
`database/masari_db_schema_and_seed.sql` → اضغط **Go**. (الملف ينشئ القاعدة بنفسه، فلا حاجة لإنشائها مسبقاً.)

**الطريقة B — MySQL Workbench:** افتح نافذة **SQL Editor** → File ▸ Open SQL Script → اختر الملف → اضغط ⚡ (Lightning bolt).

**الطريقة C — سطر الأوامر (الأسرع):**
```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup_database.ps1
```
أو مباشرة:
```powershell
mysql -u root -p --default-character-set=utf8mb4 < database\masari_db_schema_and_seed.sql
```

**ما الذي يُنشئه الملف؟**
- قاعدة `masari_db` بترميز utf8mb4.
- **17 جدولاً** علائقياً موزّعة على 5 نطاقات (هوية/أسطول/تسعير/تشغيل/أمان).
- **4 مشغلات تلقائية** (Triggers) + **2 عرضين ذكيين** (Views).
- بيانات أولية واقعية لمدينة إب: جولة العدين، شارع الثلاثين، جامعة إب، السبل، باص خط الدائري، بلاغ مفقودات، شكوى، نداء SOS، تقييمات، سجل تدقيق إداري.

### الخطوة 4 — إنشاء حساب اتصال آمن لخادم Node.js
```powershell
mysql -u root -p < database\01_server_user_and_grants.sql
```
أو مباشرة من phpMyAdmin/Worbench (تبويب Query) بعد فتحه.

**الصلاحيات الممنوحة (فقط على `masari_db`):** `SELECT, INSERT, UPDATE, DELETE, EXECUTE, SHOW VIEW`
— أي: قراءة/كتابة + تنفيذ العروض، **بلا** صلاحيات إنشاء قواعد أو مستخدمين أو تعديل بنية الجداول.

تحقّق:
```sql
SHOW GRANTS FOR 'masari_server'@'localhost';
```

---

## 3) استعلامات التحقق (الخمسة + إضافيان)

| # | الاختبار | الملف/الاستعلام | النتيجة المتوقعة |
|---|---------|------------------|-------------------|
| 1 | سلامة البنية | `information_schema.TABLES` | 17 جدولاً، كلها InnoDB وutf8mb4 |
| 2 | المشغّل `trg_after_rating_insert` | إدراج تقييم 4 نجوم + قراءة السائق | 5.00/1 ← 4.50/2 ثم تراجع بعد `ROLLBACK` |
| 3 | العرض `vw_lost_items_full_trace` | `SELECT * FROM vw_lost_items_full_trace` | بلاغان مع اسم السائق ورقمه ولوحة المركبة |
| 4 | العرض `vw_admin_dashboard_kpis` | `SELECT * FROM vw_admin_dashboard_kpis` | 2 راكبون، سائق متصل 1، رحلة نشطة 1، إيراد 1550، مفقودات 2، شكاوى 1، SOS 1 |
| 5 | قيود السلامة | حذف رحلة / نجوم خارج النطاق / تكرار تقييم / قاعدة ولاء ثانية | رفض بالخطأ 1451 / 3819 / 1062 / 3819 |
| +6 | مشغّل رصيد الولاء | إدراج حركة redeem ‎-20 | 125 ← 105 ثم تراجع إلى 125 |
| +7 | الترميز والمنطقة الزمنية | `@@character_set_server` … | utf8mb4 / utf8mb4_unicode_ci / InnoDB / +03:00 |

تشغيلها دفعة واحدة:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\verify_database.ps1
```
أو يدوياً: `mysql -u root -p masari_db < database\02_verification_queries.sql`

---

## 4) جدول النطاقات الخمسة (مرجع سريع للمرحلة الثانية)

| النطاق | الجداول | مفتاح التشغيل في الـ API |
|--------|---------|--------------------------|
| الهوية والحسابات | `users`, `passengers`, `drivers` | تسجيل الدخول (JWT + bcrypt) + الحراسة بالـ `role` |
| الأسطول والباصات | `vehicles`, `bus_routes`, `bus_route_stops` | بحث السائق القريب + حجز مقعد الباص |
| التسعير والولاء | `pricing_rules`, `loyalty_rules`, `loyalty_transactions` | `/api/fare/estimate` + `/api/loyalty/balance` |
| التشغيل والرحلات | `rides`, `ride_seat_bookings`, `ratings` | دورة حياة الرحلة عبر Socket.io + `share_tracking_token` |
| الأمان والرقابة | `lost_items`, `complaints_and_violations`, `sos_alerts`, `notifications`, `admin_audit_logs` | إشعارات FCM + سجل تدقيق إلزامي مع كل إجراء إداري |

---

## 5) تصحيحات وتوضيحات على النسخة الأصلية للملف

| # | الملاحظة في النسخة الأصلية | ما تم تنفيذه في النسخة المُسلَّمة |
|---|----------------------------|-----------------------------------|
| 1 | المشغّل `trg_after_rating_insert` كان يعيد كتابة `average_rating`/`total_ratings_count` بقيم «5.00 / 1» للمبتدئين، فتتعارض القيم المزروعة مع ما يحسبه المشغّل فعلياً | بيانات البذرة صارت **متوافقة حسابياً** مع المشغّل (سائق 1: 5.00/1، سائق 2: 4.00/1) |
| 2 | المشغّل كان يقرأ جدول `ratings` (الجدول المُطلق) داخل نفسه | الاستبدال باحتساب **تراكمي حسابي** (`avg*n ± stars` ÷ `n±1`) — متوافق مع كل إصدارات MySQL و MariaDB وبلا أخطاء 1442، مع ترتيب إسناد صحيح للأعمدة |
| 3 | لا يوجد مشغّل لتعديل/حذف التقييم ولا لمزامنة رصيد الولاء | أُضيف `trg_after_rating_update` و `trg_after_rating_delete` و `trg_after_loyalty_tx_insert` |
| 4 | `loyalty_rules` كانت تسمح بأكثر من صف فتصبح القاعدة غامضة | أُضيف `CHECK (rule_id = 1)` لضمان صف قاعدة واحد فقط |
| 5 | `loyalty_transactions` لم تكن تُحدّث رصيد الراكب | المشغّل `trg_after_loyalty_tx_insert` يزامن `passengers.loyalty_points_balance` تلقائياً |
| 6 | البذرة كانت ناقصة (لا شكاوى، لا SOS، لا حجوزات مقاعد، خط سبل بلا محطات) | اكتملت البذرة لتصبح كل مؤشرات لوحة الإدارة غير فارغة وقابلة للتحقق |
| 7 | `users` كان فيه فهرس مكرر على `phone_number` (UNIQUE يكفي) | أُزيل التكرار واستُبدل بفهرس `created_at` لتسريع التقارير الزمنية |
| 8 | `ride_seat_bookings` كان بلا فهرس على الخط والحالة | أُضيف `idx_booking_route_status (route_id, booking_status)` |
| 9 | لم تكن هناك أداة لإدارة الفهارس المكانية | أُضيف `database/03_optional_spatial_indexes.sql` (MySQL 8 فقط، SRID 4326) |
| 10 | توثيق PDF غير قابل للقراءة آلياً | استُنبطت استعلامات التحقق الخمسة من الآليات الثلاث المذكورة في النص + قيود السلامة (لاحقة العدد 5) |

---

## 6) الخطوة التالية — المرحلة الثانية

الملفات الجاهزة للمرحلة الثانية في `.env.example`:
```
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=masari_db
DB_USER=masari_server
DB_PASSWORD=Masari_Srv#2026
```
عند بناء خادم Node.js (Express + Socket.io + mysql2):
- استخدم **mysql2/promise** مع `charset: 'utf8mb4'` و`dateStrings: true` لضمان سلامة النصوص العربية.
- اجعل كل استعلامات القراءة من `vw_admin_dashboard_kpis` و `vw_lost_items_full_trace` عبر **Views** لا عبر استعلامات مكرّرة.
- عند إنشاء طلب رحلة: اقرأ معايير التسعير من `pricing_rules` داخل **Transaction**، واحسب `locked_upfront_fare` و `cash_amount_due`، وولّد `share_tracking_token` فريداً.
- عند إنشاء/تعديل تقييم: دع المشغّل يتكفّل بـ `average_rating` (لا تكتبها يدوياً).
- عند كل إجراء إداري: اكتب سطراً في `admin_audit_logs` (إلزامي لتغطية FR-A20).
