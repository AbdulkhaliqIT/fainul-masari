-- =============================================================================
-- المرحلة الأولى (3/4): إنشاء حساب اتصال آمن لخادم Node.js + منح الصلاحيات
-- الملف: database/01_server_user_and_grants.sql
--
-- التشغيل: يجب تنفيذه بحساب إداري (root) وليس بحساب masari_server نفسه:
--   mysql -u root -p < database/01_server_user_and_grants.sql
-- أو من phpMyAdmin / MySQL Workbench (تبويب Query).
--
-- المبدأ: خادم Node.js في المرحلة الثانية يتصل بقاعدة masari_db فقط
--         (قراءة/كتابة/تنفيذ العروض) ولا يملك أي صلاحية على قواعد أخرى،
--         ولا يمكنه إنشاء قواعد أو مستخدمين أو تعديل بنية الجداول.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) حذف النسخة القديمة إن وجدت (لتحديث كلمة المرور بأمان)
-- -----------------------------------------------------------------------------
DROP USER IF EXISTS 'masari_server'@'localhost';
DROP USER IF EXISTS 'masari_server'@'127.0.0.1';

-- -----------------------------------------------------------------------------
-- 2) إنشاء الحساب بكلمة مرور قوية
--    ملاحظة: غيّر كلمة المرور قبل الاستخدام الحقيقي، واحتفظ بها في .env فقط.
-- -----------------------------------------------------------------------------
CREATE USER 'masari_server'@'localhost' IDENTIFIED BY 'Masari_Srv#2026';
CREATE USER 'masari_server'@'127.0.0.1' IDENTIFIED BY 'Masari_Srv#2026';

-- -----------------------------------------------------------------------------
-- 3) منح الصلاحيات على قاعدة masari_db فقط
--    SELECT / INSERT / UPDATE / DELETE  → تشغيل خدمات التطبيق (المرحلة الثانية)
--    EXECUTE                            → تنفيذ العروض الذكية والإجراءات المخزّنة
--    SHOW VIEW                          → قراءة vw_admin_dashboard_kpis و vw_lost_items_full_trace
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE, SHOW VIEW
    ON masari_db.* TO 'masari_server'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE, SHOW VIEW
    ON masari_db.* TO 'masari_server'@'127.0.0.1';

-- -----------------------------------------------------------------------------
-- 4) توثيق الإجراءات داخل سجل التدقيق الإداري (FR-A20)
--    ينفّذ فقط في حال كان الحساب الإداري متصلاً بالـ InnoDB.
-- -----------------------------------------------------------------------------
-- INSERT INTO masari_db.admin_audit_logs (admin_user_id, action_type, target_table, target_record_id, action_description)
-- VALUES (1, 'GRANT_DATABASE_ACCESS', 'users', 1, 'منح حساب masari_server صلاحيات الوصول على قاعدة masari_db');

-- -----------------------------------------------------------------------------
-- 5) التحقق من الصلاحيات الممنوحة
-- -----------------------------------------------------------------------------
SHOW GRANTS FOR 'masari_server'@'localhost';

-- النتيجة المتوقعة:
-- GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE, SHOW VIEW ON `masari_db`.* TO `masari_server`@`localhost`
-- (بدون أي صلاحية على INFORMATION_SCHEMA أو قواعد أخرى)

-- =============================================================================
-- ملاحظة Phase 2 (Node.js):
--   استخدم الحساب في .env كالتالي:
--     DB_HOST=127.0.0.1
--     DB_PORT=3306
--     DB_USER=masari_server
--     DB_PASSWORD=Masari_Srv#2026
--     DB_NAME=masari_db
--   وعند التوصيل عبر localhost في Node.js استخدم mysql2 مع:
--     { host: '127.0.0.1', port: 3306, user, password, database, charset: 'utf8mb4' }
-- =============================================================================
