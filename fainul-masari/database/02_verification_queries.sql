-- =============================================================================
-- المرحلة الأولى (4/4): استعلامات التحقق الخمسة + اختبار إضافي
-- الملف: database/02_verification_queries.sql
--
-- التشغيل: mysql -u root -p masari_db < database/02_verification_queries.sql
--        أو: افتح الملف في phpMyAdmin / MySQL Workbench ثم Execute.
--
-- كل اختبار مكتوب ككتلة مستقلة، والنتائج المتوقعة مذكورة أسفل كل استعلام.
-- =============================================================================

USE masari_db;

-- =============================================================================
-- [اختبار 1] سلامة البنية: 17 جدولاً + محرك InnoDB + ترميز utf8mb4 + عدد القيود
-- =============================================================================
SELECT
    COUNT(*)                                                        AS total_tables,
    SUM(ENGINE = 'InnoDB')                                          AS innodb_tables,
    SUM(TABLE_COLLATION LIKE 'utf8mb4%')                            AS utf8mb4_tables,
    SUM(ENGINE = 'InnoDB' AND TABLE_COLLATION = 'utf8mb4_unicode_ci') AS fully_compliant
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'masari_db' AND TABLE_TYPE = 'BASE TABLE';

-- النتيجة المتوقعة:
-- total_tables = 17 | innodb_tables = 17 | utf8mb4_tables = 17 | fully_compliant = 17

-- عدد المفاتيح الأجنبية وقيود CHECK لكل جدول (للتحقق من اكتمال النطاقات الخمسة)
SELECT
    TABLE_NAME,
    COUNT(DISTINCT CONSTRAINT_NAME) AS constraints_count
FROM information_schema.TABLE_CONSTRAINTS
WHERE TABLE_SCHEMA = 'masari_db'
GROUP BY TABLE_NAME
ORDER BY TABLE_NAME;

-- عرض مفاتيح الفهارس المدمجة على الجداول الحرجة
SELECT TABLE_NAME, INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS index_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = 'masari_db' AND TABLE_NAME IN ('rides','drivers','bus_route_stops','notifications')
GROUP BY TABLE_NAME, INDEX_NAME
ORDER BY TABLE_NAME, INDEX_NAME;

-- =============================================================================
-- [اختبار 2] الآلية الذكية (1): المشغّل trg_after_rating_insert
--   الهدف: إثبات أن إدخال تقييم جديد يحدّث average_rating و total_ratings_count آلياً،
--          ثم التراجع (ROLLBACK) حتى لا تتأثر بيانات التزويد.
-- =============================================================================

-- (أ) الحالة قبل الإدراج: السائق رقم 1
SELECT driver_id, full_name, average_rating, total_ratings_count
FROM drivers JOIN users USING (user_id)
WHERE driver_id = 1;

-- النتيجة المتوقعة: average_rating = 5.00 | total_ratings_count = 1

-- (ب) تنفيذ الاختبار داخل معاملة قابلة للتراجع
START TRANSACTION;

INSERT INTO ratings (ride_id, passenger_id, driver_id, stars, comment)
VALUES (1003, 2, 1, 4, 'تقييم اختباري للتحقق من عمل المشغّل');

-- (ج) الحالة بعد الإدراج — يجب أن ينقص متوسط السائق 1 (من 5.00 إلى 4.50) ويصير عدد التقييمات 2
SELECT driver_id, average_rating, total_ratings_count
FROM drivers
WHERE driver_id = 1;

-- النتيجة المتوقعة: average_rating = 4.50 | total_ratings_count = 2

-- (د) التراجع عن الاختبار
ROLLBACK;

-- (هـ) تأكيد رجوع الحالة الأصلية بعد التراجع
SELECT driver_id, average_rating, total_ratings_count
FROM drivers
WHERE driver_id = 1;

-- النتيجة المتوقعة: average_rating = 5.00 | total_ratings_count = 1

-- =============================================================================
-- [اختبار 3] الآلية الذكية (2): العرض vw_lost_items_full_trace (دمج 6 جداول)
-- =============================================================================
SELECT
    lost_item_id,
    item_description,
    lost_item_status,
    ride_id,
    driver_name,
    driver_phone,
    vehicle_model,
    vehicle_plate,
    vehicle_color,
    reported_at
FROM vw_lost_items_full_trace
ORDER BY reported_at DESC;

-- النتيجة المتوقعة: صفان
--   #501 | حقيبة يد جلدية سوداء ... | in_progress | #1001 | محمد عبده الدعيس | 775555666 | تويوتا كورولا 2019 | 4-28191 | أبيض لؤلؤي
--   #502 | هاتف محمول (أسود) ...   | new         | #1003 | محمد عبده الدعيس | 775555666 | تويوتا كورولا 2019 | 4-28191 | أبيض لؤلؤي

-- =============================================================================
-- [اختبار 4] الآلية الذكية (3): العرض vw_admin_dashboard_kpis (المؤشرات الثمانية)
-- =============================================================================
SELECT * FROM vw_admin_dashboard_kpis;

-- النتيجة المتوقعة (صف واحد):
-- active_passengers_count = 2 | online_drivers_count = 1 | active_rides_count = 1
-- completed_rides_count = 2  | total_rides_revenue_yer = 1550.00
-- open_lost_items_count = 2  | pending_complaints_count = 1 | active_sos_alerts_count = 1

-- =============================================================================
-- [اختبار 5] قيود السلامة (ON DELETE RESTRICT + CHECK + UNIQUE)
--   نفّذ كل جملة على حدة: الرسالة المتوقعة هي رسالة الخطأ نفسها (لا تنفيذ ناجح).
-- =============================================================================

-- (أ) منع حذف رحلة مرتبطة ببلاغ مفقودات/شكوى/نداء طوارئ → خطأ 1451
DELETE FROM rides WHERE ride_id = 1003;
-- الرسالة المتوقعة: ERROR 1451 (23000): Cannot delete or update a parent row: a foreign key constraint fails

-- (ب) منع تقييم خارج النطاق 1..5 → خطأ 3819
INSERT INTO ratings (ride_id, passenger_id, driver_id, stars) VALUES (1003, 2, 1, 7);
-- الرسالة المتوقعة: ERROR 3819 (HY000): Check constraint 'chk_stars_range' is violated

-- (ج) منع تقييمين لنفس الرحلة (UNIQUE ride_id) → خطأ 1062
INSERT INTO ratings (ride_id, passenger_id, driver_id, stars) VALUES (1001, 1, 1, 3);
-- الرسالة المتوقعة: ERROR 1062 (23000): Duplicate entry '1001' for key 'ratings.ride_id'

-- (د) منع قاعدة ولاء ثانية (CHECK rule_id = 1) → خطأ 3819
INSERT INTO loyalty_rules (rule_id, points_per_completed_ride, points_per_100_yer, min_points_to_redeem, redemption_value_yer)
VALUES (2, 10, 1, 100, 500.00);
-- الرسالة المتوقعة: ERROR 3819 (HY000): Check constraint 'chk_loyalty_single_rule' is violated

-- (هـ) سلامة الجداول والعلاقات
CHECK TABLE users, passengers, drivers, vehicles, rides, ratings, loyalty_transactions;

-- =============================================================================
-- [اختبار إضافي 6] الآلية الذكية (4): مشغّل مزامنة رصيد نقاط الولاء
-- =============================================================================
START TRANSACTION;

SELECT passenger_id, loyalty_points_balance FROM passengers WHERE passenger_id = 1;
-- النتيجة المتوقعة قبل: 125

INSERT INTO loyalty_transactions (passenger_id, ride_id, transaction_type, points_delta, description)
VALUES (1, 1003, 'redeem', -20, 'استبدال اختباري لـ 20 نقطة');

SELECT passenger_id, loyalty_points_balance FROM passengers WHERE passenger_id = 1;
-- النتيجة المتوقعة بعد: 105

ROLLBACK;

SELECT passenger_id, loyalty_points_balance FROM passengers WHERE passenger_id = 1;
-- النتيجة المتوقعة بعد التراجع: 125

-- =============================================================================
-- [اختبار إضافي 7] التحقق من الترميز العربي والمنطقة الزمنية
-- =============================================================================
SELECT
    @@character_set_server AS server_charset,
    @@collation_server    AS server_collation,
    @@default_storage_engine AS default_engine,
    @@time_zone          AS server_time_zone,
    @@global.time_zone   AS global_time_zone;

-- النتيجة المتوقعة: utf8mb4 | utf8mb4_unicode_ci | InnoDB | +03:00 | SYSTEM

-- فحص كلمة مرور عربية في جدول المستخدمين (مؤشر على سلامة الحروف العربية)
SELECT user_id, full_name, phone_number FROM users ORDER BY user_id;
-- النتيجة المتوقعة: الأسماء العربية سليمة بلا رموز استبدال (؟) أو تشوّه.

-- =============================================================================
-- نهاية استعلامات التحقق — جاهزون الانتقال إلى المرحلة الثانية (Node.js + Express + Socket.io)
-- =============================================================================
