-- =============================================================================
-- مشروع التخرج: نظام «مساري» للنقل التشاركي الذكي (Masari Smart Ride-Sharing System)
-- المرحلة الأولى (Phase 1): الكود الكامل لبناء قاعدة البيانات المركزية
-- المحرّك: MySQL 8.0.16+ / MariaDB 10.4+   |   الترميز: utf8mb4 / utf8mb4_unicode_ci
-- النطاق التطبيقي: محافظة إب - الجمهورية اليمنية   |   المنطقة الزمنية: +03:00
--
-- المحتويات:
--   (أ) 17 جدولاً علائقياً + الفهارس + القيود CHECK والمفاتيح الأجنبية
--   (ب) 4 مشغلات تلقائية (Triggers)
--   (ج) 2 عرضاً ذكياً (Views)
--   (د) البيانات التأسيسية الأولية (Seed) لمدينة إب
--
-- ملاحظات تنفيذية مهمة:
--   1) الملف مُنقّى بلا ذاكرة مؤقتة، فاستورده عبر: mysql < file.sql  أو تبويب Import.
--   2) ترتيب الحذف: DROP DATABASE في الأعلى يضمن البدء من قاعدة نظيفة تماماً.
--   3) بيانات البذرة (Seed) متوافقة حسابياً مع المشغلات (Triggers) — انظر ملاحظات كل جدول.
--   4) استعلامات التحقق الخمسة موجودة في الملف: 02_verification_queries.sql
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------------------------------
-- (أ-0) إنشاء قاعدة البيانات بترميز عربي كامل
-- -----------------------------------------------------------------------------
DROP DATABASE IF EXISTS masari_db;
CREATE DATABASE masari_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE masari_db;

-- =============================================================================
-- 1. جدول المستخدمين الموحد (users) — الحسابات والدخول
-- يغطي: FR-P01, FR-P02, FR-D01, FR-D02, FR-A01, FR-A03, FR-A04, FR-A14
-- =============================================================================
CREATE TABLE users (
  user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد للمستخدم',
  full_name VARCHAR(120) NOT NULL COMMENT 'الاسم الرباعي الكامل',
  phone_number VARCHAR(20) NOT NULL UNIQUE COMMENT 'رقم الهاتف المعتمد للدخول والتواصل',
  email VARCHAR(120) NULL UNIQUE COMMENT 'البريد الإلكتروني (إلزامي للإدارة واختياري للبقية)',
  password_hash VARCHAR(255) NOT NULL COMMENT 'كلمة المرور المشفرة بخوارزمية Bcrypt',
  role ENUM('passenger', 'driver', 'admin') NOT NULL COMMENT 'نوع حساب المستخدم لتحديد الصلاحيات',
  account_status ENUM('pending', 'active', 'suspended', 'banned') NOT NULL DEFAULT 'active' COMMENT 'الحالة الإدارية للحساب',
  warning_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'عدد التحذيرات الإدارية المسجلة على الحساب',
  fcm_token VARCHAR(255) NULL COMMENT 'رمز جهاز الهاتف لإرسال الإشعارات الفورية عبر FCM',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'تاريخ ووقت إنشاء الحساب',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'تاريخ آخر تحديث',
  INDEX idx_users_role_status (role, account_status),
  INDEX idx_users_created (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 2. جدول بيانات الركاب ومحفظة الولاء (passengers) — 1:1 مع users
-- يغطي: FR-P01, FR-P03, FR-P14, FR-A03
-- =============================================================================
CREATE TABLE passengers (
  passenger_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لسجل الراكب',
  user_id BIGINT UNSIGNED NOT NULL UNIQUE COMMENT 'مفتاح أجنبي 1:1 يرتبط بجدول المستخدمين',
  emergency_contact_name VARCHAR(100) NULL COMMENT 'اسم جهة الاتصال في حالات الطوارئ',
  emergency_contact_phone VARCHAR(20) NULL COMMENT 'رقم هاتف الطوارئ لمشاركة مسار الرحلة',
  loyalty_points_balance INT NOT NULL DEFAULT 0 COMMENT 'رصيد نقاط الولاء (يتم تحديثه آلياً بواسطة المشغّل)',
  free_rides_credit DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT 'رصيد المشاوير المجانية بالريال اليمني',
  total_completed_rides INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'إجمالي الرحلات المكتملة للراكب',
  CONSTRAINT fk_passenger_user FOREIGN KEY (user_id)
    REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 3. جدول بيانات السائقين وحالة التوفر والموقع الحي (drivers) — 1:1 مع users
-- يغطي: FR-D01, FR-D03, FR-D05, FR-D06, FR-D15, FR-A04, FR-A08
-- =============================================================================
CREATE TABLE drivers (
  driver_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد للسائق',
  user_id BIGINT UNSIGNED NOT NULL UNIQUE COMMENT 'مفتاح أجنبي 1:1 يرتبط بجدول المستخدمين',
  license_number VARCHAR(50) NOT NULL UNIQUE COMMENT 'رقم رخصة القيادة الرسمية',
  national_id_number VARCHAR(30) NOT NULL UNIQUE COMMENT 'رقم البطاقة الشخصية / الهوية الوطنية',
  availability_status ENUM('offline', 'available', 'busy') NOT NULL DEFAULT 'offline' COMMENT 'حالة التوفر لاستقبال الطلبات',
  current_lat DECIMAL(10,7) NULL COMMENT 'خط العرض الجغرافي الحالي للسائق (GPS Latitude)',
  current_lng DECIMAL(10,7) NULL COMMENT 'خط الطول الجغرافي الحالي للسائق (GPS Longitude)',
  last_location_update DATETIME NULL COMMENT 'توقيت آخر نبضة موقع صالحة وصلت للخادم',
  average_rating DECIMAL(3,2) NOT NULL DEFAULT 5.00 COMMENT 'متوسط تقييمات السائق (يحدّثه المشغّل trg_after_rating_insert)',
  total_ratings_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'عدد التقييمات (يحدّثه المشغّل)',
  total_earnings_cash DECIMAL(12,2) NOT NULL DEFAULT 0.00 COMMENT 'إجمالي الدخل النقدي المحصل بالريال',
  INDEX idx_driver_spatial_avail (availability_status, current_lat, current_lng),
  CONSTRAINT fk_driver_user FOREIGN KEY (user_id)
    REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 4. جدول خطوط ومسارات الباصات (bus_routes)
-- يغطي: FR-P04, FR-A06
-- =============================================================================
CREATE TABLE bus_routes (
  route_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لخط مسار الباص',
  route_name VARCHAR(150) NOT NULL COMMENT 'اسم الخط (مثال: خط الدائري - جامعة إب - المفرق)',
  start_point_name VARCHAR(100) NOT NULL COMMENT 'اسم محطة الانطلاق الرئيسة',
  end_point_name VARCHAR(100) NOT NULL COMMENT 'اسم محطة الوصول النهائية',
  seat_fixed_fare DECIMAL(8,2) NOT NULL COMMENT 'تسعيرة المقعد الواحد الثابتة بالريال اليمني',
  encoded_polyline TEXT NULL COMMENT 'المسار الجغرافي المرمز لرسم الخط على الخريطة',
  is_active BOOLEAN NOT NULL DEFAULT TRUE COMMENT 'حالة تفعيل الخط للحجز',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 5. جدول محطات التوقف الفرعية لمسارات الباصات (bus_route_stops)
-- يغطي: FR-P04, FR-A06
-- =============================================================================
CREATE TABLE bus_route_stops (
  stop_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لمحطة التوقف',
  route_id BIGINT UNSIGNED NOT NULL COMMENT 'معرف خط الباص الذي تنتمي إليه المحطة',
  stop_name VARCHAR(100) NOT NULL COMMENT 'اسم المحطة الفرعية',
  stop_order TINYINT UNSIGNED NOT NULL COMMENT 'الترتيب التسلسلي للمحطة على المسار',
  stop_lat DECIMAL(10,7) NOT NULL COMMENT 'خط العرض الجغرافي للمحطة',
  stop_lng DECIMAL(10,7) NOT NULL COMMENT 'خط الطول الجغرافي للمحطة',
  INDEX idx_route_stop_order (route_id, stop_order),
  CONSTRAINT fk_stop_route FOREIGN KEY (route_id)
    REFERENCES bus_routes(route_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 6. جدول بيانات المركبات (vehicles) — 1:1 مع السائق
-- يغطي: FR-D04, FR-A05, FR-A06
-- =============================================================================
CREATE TABLE vehicles (
  vehicle_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد للمركبة',
  driver_id BIGINT UNSIGNED NOT NULL UNIQUE COMMENT 'السائق المرتبط بالمركبة (1:1)',
  vehicle_category ENUM('private_car', 'shared_bus') NOT NULL DEFAULT 'private_car' COMMENT 'فئة المركبة: سيارة مخصوصة أو باص',
  make_and_model VARCHAR(100) NOT NULL COMMENT 'نوع وطراز المركبة (مثال: تويوتا كورولا 2018)',
  plate_number VARCHAR(30) NOT NULL UNIQUE COMMENT 'رقم اللوحة المعدنية للمركبة',
  color VARCHAR(40) NOT NULL COMMENT 'لون المركبة',
  seat_capacity TINYINT UNSIGNED NOT NULL DEFAULT 4 COMMENT 'السعة الإجمالية للمقاعد',
  assigned_route_id BIGINT UNSIGNED NULL COMMENT 'خط الباص المخصص للمركبة إن كانت باصاً',
  is_verified BOOLEAN NOT NULL DEFAULT TRUE COMMENT 'حالة اعتماد المركبة من الإدارة',
  CONSTRAINT fk_vehicle_driver FOREIGN KEY (driver_id)
    REFERENCES drivers(driver_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_vehicle_route FOREIGN KEY (assigned_route_id)
    REFERENCES bus_routes(route_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 7. جدول معايير ومعاملات التسعير المسبق (pricing_rules) — جدول إعدادات ديناميكي
-- يغطي: FR-P06, FR-A16
-- =============================================================================
CREATE TABLE pricing_rules (
  pricing_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'معرف قاعدة التسعير',
  service_type ENUM('private_car', 'shared_bus') NOT NULL UNIQUE COMMENT 'نوع الخدمة المطبق عليها المعيار',
  base_fare DECIMAL(8,2) NOT NULL DEFAULT 300.00 COMMENT 'فتحة العداد الأساسية بالريال اليمني',
  per_km_rate DECIMAL(8,2) NOT NULL DEFAULT 150.00 COMMENT 'سعر الكيلومتر الواحد بالريال اليمني',
  per_minute_rate DECIMAL(8,2) NOT NULL DEFAULT 25.00 COMMENT 'معامل تكلفة الدقيقة من الزمن المتوقع',
  minimum_fare DECIMAL(8,2) NOT NULL DEFAULT 500.00 COMMENT 'الحد الأدنى لأجرة أي رحلة',
  updated_by_admin_id BIGINT UNSIGNED NULL COMMENT 'معرف المدير الذي أجرى آخر تحديث',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pricing_admin FOREIGN KEY (updated_by_admin_id)
    REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 8. جدول قواعد احتساب واستبدال نقاط الولاء (loyalty_rules)
-- يغطي: FR-P14, FR-A17
-- ملاحظة: CHECK (rule_id = 1) يفرض وجود «صف قاعدة واحد فقط» قابل للتعديل من لوحة الإدارة.
-- =============================================================================
CREATE TABLE loyalty_rules (
  rule_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'معرف قاعدة نقاط الولاء (دائماً 1)',
  points_per_completed_ride INT UNSIGNED NOT NULL DEFAULT 10 COMMENT 'النقاط الثابتة لكل رحلة مكتملة',
  points_per_100_yer INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'النقاط الإضافية لكل 100 ريال من قيمة الرحلة',
  min_points_to_redeem INT UNSIGNED NOT NULL DEFAULT 100 COMMENT 'الحد الأدنى القابل للاستبدال',
  redemption_value_yer DECIMAL(8,2) NOT NULL DEFAULT 500.00 COMMENT 'القيمة المالية بالريال مقابل استبدال الحد الأدنى',
  updated_by_admin_id BIGINT UNSIGNED NULL COMMENT 'المدير الذي أجرى آخر تحديث',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_loyalty_single_rule CHECK (rule_id = 1),
  CONSTRAINT fk_loyalty_admin FOREIGN KEY (updated_by_admin_id)
    REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 9. جدول الرحلات الرئيسي (rides) — Digital Trip Logs
-- يغطي: FR-P05..P09, FR-D07..D14, FR-A07, FR-A09, FR-A15
-- =============================================================================
CREATE TABLE rides (
  ride_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الرقمي الفريد للرحلة',
  passenger_id BIGINT UNSIGNED NOT NULL COMMENT 'الراكب طالب الرحلة',
  driver_id BIGINT UNSIGNED NULL COMMENT 'السائق المنفذ للرحلة',
  vehicle_id BIGINT UNSIGNED NULL COMMENT 'المركبة المنفذة للرحلة',
  ride_mode ENUM('private_car', 'bus_seat') NOT NULL DEFAULT 'private_car' COMMENT 'نمط الرحلة المختار',
  pickup_address VARCHAR(255) NOT NULL COMMENT 'عنوان نقطة الانطلاق',
  pickup_lat DECIMAL(10,7) NOT NULL COMMENT 'خط عرض نقطة الانطلاق',
  pickup_lng DECIMAL(10,7) NOT NULL COMMENT 'خط طول نقطة الانطلاق',
  dropoff_address VARCHAR(255) NOT NULL COMMENT 'عنوان نقطة الوجهة',
  dropoff_lat DECIMAL(10,7) NOT NULL COMMENT 'خط عرض الوجهة',
  dropoff_lng DECIMAL(10,7) NOT NULL COMMENT 'خط طول الوجهة',
  distance_km DECIMAL(6,2) NOT NULL COMMENT 'المسافة المقدرة بالكيلومتر',
  estimated_duration_min SMALLINT UNSIGNED NOT NULL COMMENT 'الزمن المتوقع بالدقائق',
  locked_upfront_fare DECIMAL(10,2) NOT NULL COMMENT 'السعر المقدر الثابت المقفل قبل تأكيد الطلب',
  loyalty_discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT 'قيمة الخصم من رصيد نقاط الولاء',
  cash_amount_due DECIMAL(10,2) NOT NULL COMMENT 'المبلغ النقدي الصافي المطلوب تحصيله',
  ride_status ENUM('searching', 'accepted', 'driver_arrived', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'searching' COMMENT 'حالة الرحلة',
  share_tracking_token VARCHAR(64) NOT NULL UNIQUE COMMENT 'رمز مشاركة مسار الرحلة مع ذوي الراكب',
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'وقت طلب الرحلة',
  accepted_at DATETIME NULL COMMENT 'وقت قبول السائق للطلب',
  started_at DATETIME NULL COMMENT 'وقت بدء الرحلة الفعلي',
  completed_at DATETIME NULL COMMENT 'وقت إنهاء الرحلة وتحصيل الأجرة',
  INDEX idx_rides_status_requested (ride_status, requested_at),
  INDEX idx_rides_passenger (passenger_id, requested_at DESC),
  INDEX idx_rides_driver (driver_id, requested_at DESC),
  CONSTRAINT fk_ride_passenger FOREIGN KEY (passenger_id)
    REFERENCES passengers(passenger_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_ride_driver FOREIGN KEY (driver_id)
    REFERENCES drivers(driver_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_ride_vehicle FOREIGN KEY (vehicle_id)
    REFERENCES vehicles(vehicle_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 10. جدول حجوزات مقاعد الباص التشاركية (ride_seat_bookings)
-- يغطي: FR-P04, FR-A06
-- =============================================================================
CREATE TABLE ride_seat_bookings (
  booking_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لحجز المقعد',
  route_id BIGINT UNSIGNED NOT NULL COMMENT 'خط الباص المحجوز عليه',
  vehicle_id BIGINT UNSIGNED NOT NULL COMMENT 'حافلة الباص المخصصة للرحلة',
  passenger_id BIGINT UNSIGNED NOT NULL COMMENT 'الراكب الحاجز للمقعد',
  pickup_stop_id BIGINT UNSIGNED NOT NULL COMMENT 'محطة صعود الراكب',
  dropoff_stop_id BIGINT UNSIGNED NOT NULL COMMENT 'محطة نزول الراكب',
  seats_count TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'عدد المقاعد المحجوزة',
  total_seat_fare DECIMAL(8,2) NOT NULL COMMENT 'إجمالي أجرة المقاعد المحجوزة',
  booking_status ENUM('reserved', 'boarded', 'completed', 'cancelled') NOT NULL DEFAULT 'reserved' COMMENT 'حالة الحجز',
  booked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'وقت الحجز',
  INDEX idx_booking_route_status (route_id, booking_status),
  CONSTRAINT fk_booking_route FOREIGN KEY (route_id)
    REFERENCES bus_routes(route_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_booking_vehicle FOREIGN KEY (vehicle_id)
    REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_booking_passenger FOREIGN KEY (passenger_id)
    REFERENCES passengers(passenger_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_booking_pickup_stop FOREIGN KEY (pickup_stop_id)
    REFERENCES bus_route_stops(stop_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_booking_dropoff_stop FOREIGN KEY (dropoff_stop_id)
    REFERENCES bus_route_stops(stop_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 11. جدول حركات نقاط الولاء (loyalty_transactions)
-- يغطي: FR-P14, FR-A17
-- ملاحظة: المشغّل trg_after_loyalty_tx_insert يحدّث passengers.loyalty_points_balance آلياً،
--         لذلك تُزرع الأرصدة الابتدائية بقيمة 0 ليحسبها المشغّل من سجل الحركات.
-- =============================================================================
CREATE TABLE loyalty_transactions (
  transaction_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لحركة نقاط الولاء',
  passenger_id BIGINT UNSIGNED NOT NULL COMMENT 'الراكب صاحب الحركة',
  ride_id BIGINT UNSIGNED NULL COMMENT 'الرحلة المرتبطة بالحركة',
  transaction_type ENUM('earn', 'redeem') NOT NULL COMMENT 'نوع الحركة: اكتساب أو استبدال',
  points_delta INT NOT NULL COMMENT 'مقدار النقاط المضافة (+) أو المستبدلة (-)',
  description VARCHAR(200) NOT NULL COMMENT 'بيان الحركة',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'توقيت الحركة',
  INDEX idx_loyalty_passenger (passenger_id, created_at DESC),
  CONSTRAINT fk_loyalty_tx_passenger FOREIGN KEY (passenger_id)
    REFERENCES passengers(passenger_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_loyalty_tx_ride FOREIGN KEY (ride_id)
    REFERENCES rides(ride_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 12. جدول بلاغات المفقودات (lost_items)
-- يغطي: FR-P13, FR-D17, FR-A11, FR-A15
-- =============================================================================
CREATE TABLE lost_items (
  lost_item_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لبلاغ المفقودات',
  ride_id BIGINT UNSIGNED NOT NULL COMMENT 'الرحلة المرتبطة بالبلاغ لتحديد السائق والمركبة آلياً',
  reporter_user_id BIGINT UNSIGNED NOT NULL COMMENT 'المستخدم المبلغ (الراكب أو السائق)',
  item_description TEXT NOT NULL COMMENT 'وصف تفصيلي للغرض المفقود',
  status ENUM('new', 'in_progress', 'returned_closed') NOT NULL DEFAULT 'new' COMMENT 'حالة البلاغ الإدارية',
  admin_resolution_notes TEXT NULL COMMENT 'ملاحظات الإدارة حول الاسترجاع والتسليم',
  handled_by_admin_id BIGINT UNSIGNED NULL COMMENT 'المدير المتابع للبلاغ',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'وقت فتح البلاغ',
  closed_at DATETIME NULL COMMENT 'وقت إغلاق البلاغ بعد استرجاع الغرض',
  INDEX idx_lost_items_status (status, created_at DESC),
  CONSTRAINT fk_lost_ride FOREIGN KEY (ride_id)
    REFERENCES rides(ride_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_lost_reporter FOREIGN KEY (reporter_user_id)
    REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_lost_admin FOREIGN KEY (handled_by_admin_id)
    REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 13. جدول الشكاوى والمخالفات الإدارية (complaints_and_violations)
-- يغطي: FR-P12, FR-D17, FR-A12, FR-A13, FR-A14
-- =============================================================================
CREATE TABLE complaints_and_violations (
  record_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد للشكوى أو المخالفة',
  ride_id BIGINT UNSIGNED NOT NULL COMMENT 'الرحلة المرتبطة بالشكوى أو المخالفة',
  complainant_user_id BIGINT UNSIGNED NOT NULL COMMENT 'المستخدم رافع الشكوى',
  accused_user_id BIGINT UNSIGNED NOT NULL COMMENT 'المستخدم المشكو بحقه أو المسجلة عليه المخالفة',
  category ENUM('overcharging', 'behavioral', 'route_deviation', 'other') NOT NULL COMMENT 'تصنيف الشكوى/المخالفة',
  details TEXT NOT NULL COMMENT 'التفاصيل النصية للشكوى أو المخالفة',
  status ENUM('open', 'under_review', 'violation_confirmed', 'dismissed') NOT NULL DEFAULT 'open' COMMENT 'حالة المعالجة',
  penalty_action ENUM('none', 'warning', 'temporary_suspend', 'permanent_ban') NOT NULL DEFAULT 'none' COMMENT 'الإجراء العقابي المتخذ',
  handled_by_admin_id BIGINT UNSIGNED NULL COMMENT 'المدير الذي عالج الشكوى ووثّق المخالفة',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'وقت رفع الشكوى',
  resolved_at DATETIME NULL COMMENT 'وقت إنهاء المعالجة',
  INDEX idx_complaints_status (status, created_at DESC),
  CONSTRAINT fk_comp_ride FOREIGN KEY (ride_id)
    REFERENCES rides(ride_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_comp_complainant FOREIGN KEY (complainant_user_id)
    REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_comp_accused FOREIGN KEY (accused_user_id)
    REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_comp_admin FOREIGN KEY (handled_by_admin_id)
    REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 14. جدول نداءات الطوارئ الفورية (sos_alerts)
-- يغطي: FR-A10
-- =============================================================================
CREATE TABLE sos_alerts (
  sos_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لنداء الاستغاثة SOS',
  ride_id BIGINT UNSIGNED NOT NULL COMMENT 'الرحلة الجارية التي أطلق خلالها النداء',
  triggered_by_user_id BIGINT UNSIGNED NOT NULL COMMENT 'مطلق النداء (الراكب أو السائق)',
  alert_lat DECIMAL(10,7) NOT NULL COMMENT 'خط العرض لحظة إطلاق النداء',
  alert_lng DECIMAL(10,7) NOT NULL COMMENT 'خط الطول لحظة إطلاق النداء',
  alert_status ENUM('active', 'acknowledged', 'resolved') NOT NULL DEFAULT 'active' COMMENT 'حالة الاستجابة الإدارية',
  handled_by_admin_id BIGINT UNSIGNED NULL COMMENT 'المدير المستجيب للنداء',
  triggered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'وقت استلام النداء بالثانية',
  resolved_at DATETIME NULL COMMENT 'وقت إنهاء الاستجابة',
  INDEX idx_sos_status (alert_status, triggered_at DESC),
  CONSTRAINT fk_sos_ride FOREIGN KEY (ride_id)
    REFERENCES rides(ride_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sos_user FOREIGN KEY (triggered_by_user_id)
    REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sos_admin FOREIGN KEY (handled_by_admin_id)
    REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 15. جدول تقييمات السائقين والرحلات (ratings)
-- يغطي: FR-P11, FR-D15, FR-A18
-- القيود: UNIQUE(ride_id) — تقييم واحد لكل رحلة؛ CHECK (stars BETWEEN 1 AND 5)
-- =============================================================================
CREATE TABLE ratings (
  rating_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد للتقييم',
  ride_id BIGINT UNSIGNED NOT NULL UNIQUE COMMENT 'الرحلة المقيمة (تقييم واحد لكل رحلة)',
  passenger_id BIGINT UNSIGNED NOT NULL COMMENT 'الراكب المانح للتقييم',
  driver_id BIGINT UNSIGNED NOT NULL COMMENT 'السائق الحاصل على التقييم',
  stars TINYINT UNSIGNED NOT NULL COMMENT 'درجة التقييم من 1 إلى 5 نجوم',
  comment VARCHAR(500) NULL COMMENT 'ملاحظات الراكب حول جودة الخدمة',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'وقت التقييم',
  CONSTRAINT chk_stars_range CHECK (stars BETWEEN 1 AND 5),
  INDEX idx_ratings_driver (driver_id, created_at DESC),
  CONSTRAINT fk_rating_ride FOREIGN KEY (ride_id)
    REFERENCES rides(ride_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_rating_passenger FOREIGN KEY (passenger_id)
    REFERENCES passengers(passenger_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_rating_driver FOREIGN KEY (driver_id)
    REFERENCES drivers(driver_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 16. جدول الإشعارات والتنبيهات الإدارية (notifications)
-- يغطي: FR-P10, FR-D16
-- =============================================================================
CREATE TABLE notifications (
  notification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد للإشعار',
  recipient_user_id BIGINT UNSIGNED NOT NULL COMMENT 'المستخدم المستلم للإشعار',
  sender_admin_id BIGINT UNSIGNED NULL COMMENT 'المدير مصدر التنبيه الإداري',
  title VARCHAR(150) NOT NULL COMMENT 'عنوان الإشعار',
  body TEXT NOT NULL COMMENT 'محتوى الإشعار النصي',
  notification_type ENUM('ride_status', 'admin_warning', 'lost_item_update', 'loyalty') NOT NULL COMMENT 'نوع الإشعار',
  is_read BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'حالة قراءة الإشعار',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'وقت إنشاء الإشعار',
  INDEX idx_notif_recipient (recipient_user_id, is_read, created_at DESC),
  CONSTRAINT fk_notif_recipient FOREIGN KEY (recipient_user_id)
    REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notif_admin FOREIGN KEY (sender_admin_id)
    REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- 17. جدول سجل الإجراءات الإدارية والتدقيق (admin_audit_logs)
-- يغطي: FR-A20 — سجل غير قابل للتعديل/الحذف من الواجهة (append-only)
-- =============================================================================
CREATE TABLE admin_audit_logs (
  log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY COMMENT 'المعرف الفريد لسجل الإجراء الإداري',
  admin_user_id BIGINT UNSIGNED NOT NULL COMMENT 'المدير المنفذ للإجراء',
  action_type VARCHAR(80) NOT NULL COMMENT 'نوع الإجراء (مثال: SUSPEND_ACCOUNT)',
  target_table VARCHAR(60) NOT NULL COMMENT 'اسم الجدول المتأثر بالإجراء',
  target_record_id BIGINT UNSIGNED NOT NULL COMMENT 'معرف السجل المتأثر',
  action_description VARCHAR(255) NOT NULL COMMENT 'وصف تفصيلي للإجراء المنفذ',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'توقيت تنفيذ الإجراء',
  INDEX idx_audit_chronological (created_at DESC, admin_user_id),
  INDEX idx_audit_target (target_table, target_record_id),
  CONSTRAINT fk_audit_admin FOREIGN KEY (admin_user_id)
    REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- =============================================================================
-- (ب) المشغلات التلقائية (Triggers)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- ب-1) المشغّل الأساسي: تحديث متوسط تقييم السائق فور إضافة تقييم جديد
--      (FR-P11, FR-D15, FR-A18)  |  trg_after_rating_insert
-- -----------------------------------------------------------------------------
-- ملاحظة تقنية مهمة:
--   1) كل مشغّل مكتوب بجملة SQL واحدة (بدون BEGIN...END ولا DELIMITER) ليعمل الملف كما هو
--      في phpMyAdmin و MySQL Workbench وسطر الأوامر mysql بدون أي تعديل يدوي.
--   2) تم احتساب المتوسط بطريقة «تراكمية حسابية» (لا بقراءة جدول ratings داخل المشغّل)،
--      لأن MySQL يمنع تعديل الجدول المُطلق للمشغّل ويقلّل من أخطاء 1442.
--   3) ترتيب إسناد الأعمدة داخل UPDATE مهم: يُسنَد average_rating أولاً
--      (ليقرأ العدد القديم) ثم يُسنَد total_ratings_count.
DROP TRIGGER IF EXISTS trg_after_rating_insert;
CREATE TRIGGER trg_after_rating_insert
AFTER INSERT ON ratings
FOR EACH ROW
UPDATE drivers
SET average_rating = ROUND(
      ((average_rating * total_ratings_count) + NEW.stars) / (CAST(total_ratings_count AS SIGNED) + 1), 2),
    total_ratings_count = total_ratings_count + 1
WHERE driver_id = NEW.driver_id;

-- -----------------------------------------------------------------------------
-- ب-2) تعديل تقييم: إعادة احتساب المتوسط (مع مراعاة تغيير السائق المرتبط)
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_after_rating_update;
CREATE TRIGGER trg_after_rating_update
AFTER UPDATE ON ratings
FOR EACH ROW
UPDATE drivers
SET average_rating = CASE
      WHEN NEW.driver_id = OLD.driver_id THEN
        ROUND(((average_rating * total_ratings_count) - OLD.stars + NEW.stars)
              / GREATEST(CAST(total_ratings_count AS SIGNED), 1), 2)
      WHEN driver_id = OLD.driver_id THEN
        CASE WHEN total_ratings_count <= 1 THEN 5.00
             ELSE ROUND(((average_rating * total_ratings_count) - OLD.stars)
                        / (CAST(total_ratings_count AS SIGNED) - 1), 2)
        END
      ELSE
        ROUND(((average_rating * total_ratings_count) + NEW.stars)
              / (CAST(total_ratings_count AS SIGNED) + 1), 2)
    END,
    total_ratings_count = CASE
      WHEN NEW.driver_id = OLD.driver_id THEN total_ratings_count
      WHEN driver_id = OLD.driver_id THEN
        CASE WHEN total_ratings_count <= 1 THEN 0
             ELSE CAST(total_ratings_count AS SIGNED) - 1
        END
      ELSE total_ratings_count + 1
    END
WHERE driver_id IN (OLD.driver_id, NEW.driver_id);

-- -----------------------------------------------------------------------------
-- ب-3) حذف تقييم: إعادة احتساب المتوسط
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_after_rating_delete;
CREATE TRIGGER trg_after_rating_delete
AFTER DELETE ON ratings
FOR EACH ROW
UPDATE drivers
SET average_rating = CASE
      WHEN total_ratings_count <= 1 THEN 5.00
      ELSE ROUND(((average_rating * total_ratings_count) - OLD.stars)
                  / (CAST(total_ratings_count AS SIGNED) - 1), 2)
    END,
    total_ratings_count = CASE
      WHEN total_ratings_count <= 1 THEN 0
      ELSE CAST(total_ratings_count AS SIGNED) - 1
    END
WHERE driver_id = OLD.driver_id;

-- -----------------------------------------------------------------------------
-- ب-4) مزامنة رصيد نقاط الولاء مع سجل الحركات (FR-P14, FR-A17)
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_after_loyalty_tx_insert;
CREATE TRIGGER trg_after_loyalty_tx_insert
AFTER INSERT ON loyalty_transactions
FOR EACH ROW
UPDATE passengers
SET loyalty_points_balance = loyalty_points_balance + NEW.points_delta
WHERE passenger_id = NEW.passenger_id;

-- =============================================================================
-- (ج) العروض الذكية (Smart Views)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- ج-1) عرض ذكي لتتبع المفقودات وربطها آلياً بالرحلة والسائق والمركبة
--      (FR-A11, FR-A15)  |  vw_lost_items_full_trace  (يدمج 6 جداول)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_lost_items_full_trace AS
SELECT
  li.lost_item_id,
  li.item_description,
  li.status AS lost_item_status,
  li.admin_resolution_notes,
  li.created_at AS reported_at,
  li.closed_at,
  r.ride_id,
  r.pickup_address,
  r.dropoff_address,
  r.requested_at AS ride_date,
  u_pass.full_name AS passenger_name,
  u_pass.phone_number AS passenger_phone,
  u_drv.full_name AS driver_name,
  u_drv.phone_number AS driver_phone,
  v.make_and_model AS vehicle_model,
  v.plate_number AS vehicle_plate,
  v.color AS vehicle_color
FROM lost_items li
INNER JOIN rides r ON li.ride_id = r.ride_id
INNER JOIN passengers p ON r.passenger_id = p.passenger_id
INNER JOIN users u_pass ON p.user_id = u_pass.user_id
LEFT JOIN drivers d ON r.driver_id = d.driver_id
LEFT JOIN users u_drv ON d.user_id = u_drv.user_id
LEFT JOIN vehicles v ON r.vehicle_id = v.vehicle_id;

-- -----------------------------------------------------------------------------
-- ج-2) عرض ذكي لملخص لوحة المعلومات التشغيلية لمدير النظام
--      (FR-A02)  |  vw_admin_dashboard_kpis  (المؤشرات الثمانية)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_admin_dashboard_kpis AS
SELECT
  (SELECT COUNT(*) FROM users WHERE role = 'passenger' AND account_status = 'active') AS active_passengers_count,
  (SELECT COUNT(*) FROM drivers WHERE availability_status = 'available') AS online_drivers_count,
  (SELECT COUNT(*) FROM rides WHERE ride_status IN ('accepted', 'driver_arrived', 'in_progress')) AS active_rides_count,
  (SELECT COUNT(*) FROM rides WHERE ride_status = 'completed') AS completed_rides_count,
  (SELECT COALESCE(SUM(cash_amount_due), 0.00) FROM rides WHERE ride_status = 'completed') AS total_rides_revenue_yer,
  (SELECT COUNT(*) FROM lost_items WHERE status <> 'returned_closed') AS open_lost_items_count,
  (SELECT COUNT(*) FROM complaints_and_violations WHERE status IN ('open', 'under_review')) AS pending_complaints_count,
  (SELECT COUNT(*) FROM sos_alerts WHERE alert_status = 'active') AS active_sos_alerts_count;

-- =============================================================================
-- (د) البيانات التأسيسية والاختبارية لمدينة إب (Seed Data)
-- =============================================================================

-- د-1) المستخدمون: مدير نظام + راكبان + سائقان
INSERT INTO users (user_id, full_name, phone_number, email, password_hash, role, account_status) VALUES
(1, 'م. مدير نظام مساري', '770000001', 'admin@masari-ibb.ye', '$2a$12$eImiTXuWVxfM37uY4JANjQ==', 'admin', 'active'),
(2, 'أحمد عبدالرحمن الحبيشي', '771111222', 'ahmed@gmail.com', '$2a$12$eImiTXuWVxfM37uY4JANjQ==', 'passenger', 'active'),
(3, 'بلقيس محمد البعداني', '773333444', 'balqees@gmail.com', '$2a$12$eImiTXuWVxfM37uY4JANjQ==', 'passenger', 'active'),
(4, 'محمد عبده الدعيس', '775555666', NULL, '$2a$12$eImiTXuWVxfM37uY4JANjQ==', 'driver', 'active'),
(5, 'صالح علي الشعراني', '777888999', NULL, '$2a$12$eImiTXuWVxfM37uY4JANjQ==', 'driver', 'active');
-- ملاحظة: تجزئات كلمات المرور أعلاه قيم توضيحية فقط — عيّنها من لوحة الإدارة في المرحلة الثانية.

-- د-2) بيانات الركاب (رصيد النقاط يبدأ من 0 ليحسبه المشغّل من سجل الحركات)
INSERT INTO passengers (passenger_id, user_id, emergency_contact_name, emergency_contact_phone, loyalty_points_balance, free_rides_credit, total_completed_rides) VALUES
(1, 2, 'عبدالرحمن الحبيشي', '771000111', 0, 500.00, 8),
(2, 3, 'محمد البعداني', '773000222', 0, 0.00, 3);

-- د-3) بيانات السائقين ومواقعهم الحية داخل مدينة إب (خط العرض ~13.97 ، خط الطول ~44.18)
--      ملاحظة: average_rating و total_ratings_count ستُحدَّث آلياً بواسطة مشغّل التقييمات.
INSERT INTO drivers (driver_id, user_id, license_number, national_id_number, availability_status, current_lat, current_lng, last_location_update, average_rating, total_ratings_count, total_earnings_cash) VALUES
(1, 4, 'IBB-LIC-2026-001', '04010012345', 'busy',     13.9685000, 44.1792000, NOW(), 5.00, 1, 18500.00),
(2, 5, 'IBB-LIC-2026-002', '04010054321', 'available', 13.9742000, 44.1856000, NOW(), 4.00, 1, 14200.00);

-- د-4) خطوط الباصات المعتمدة في مدينة إب
INSERT INTO bus_routes (route_id, route_name, start_point_name, end_point_name, seat_fixed_fare, is_active) VALUES
(1, 'خط الدائري - جامعة إب - المفرق', 'جولة العدين', 'بوابة جامعة إب الرئيسة', 200.00, TRUE),
(2, 'خط السبل - المحافظة - شارع تعز', 'السبل', 'مبنى المحافظة', 200.00, TRUE);

-- د-5) محطات التوقف الفرعية (stop_order متسلسل داخل كل خط)
INSERT INTO bus_route_stops (stop_id, route_id, stop_name, stop_order, stop_lat, stop_lng) VALUES
(1, 1, 'جولة العدين (نقطة الانطلاق)',   1, 13.9668000, 44.1765000),
(2, 1, 'تقاطع شارع الثلاثين',           2, 13.9612000, 44.1790000),
(3, 1, 'بوابة جامعة إب الرئيسة',       3, 13.9545000, 44.1832000),
(4, 2, 'السبل (نقطة الانطلاق)',         1, 13.9710000, 44.1815000),
(5, 2, 'مبنى المحافظة',                 2, 13.9640000, 44.1880000),
(6, 2, 'شارع تعز - الدوار',              3, 13.9560000, 44.1930000);

-- د-6) المركبات المرتبطة بالسائقين (سيارة مخصوصة + باص)
INSERT INTO vehicles (vehicle_id, driver_id, vehicle_category, make_and_model, plate_number, color, seat_capacity, assigned_route_id, is_verified) VALUES
(1, 1, 'private_car', 'تويوتا كورولا 2019',     '4-28191', 'أبيض لؤلؤي',       4,  NULL, TRUE),
(2, 2, 'shared_bus',  'باص تويوتا هايس 2016',  '4-91204', 'أبيض وخط أزرق',   14, 1,    TRUE);

-- د-7) معايير التسعير المسبق وقواعد نقاط الولاء
INSERT INTO pricing_rules (service_type, base_fare, per_km_rate, per_minute_rate, minimum_fare, updated_by_admin_id) VALUES
('private_car', 300.00, 150.00, 25.00, 500.00, 1),
('shared_bus',  200.00,   0.00,  0.00, 200.00, 1);

INSERT INTO loyalty_rules (rule_id, points_per_completed_ride, points_per_100_yer, min_points_to_redeem, redemption_value_yer, updated_by_admin_id) VALUES
(1, 10, 1, 100, 500.00, 1);

-- د-8) الرحلات التأسيسية:
--      #1001 مكتملة (سيارة مخصوصة) — #1002 مكتملة (باص تشاركي) — #1003 قيد التنفيذ (نشطة)
INSERT INTO rides (ride_id, passenger_id, driver_id, vehicle_id, ride_mode, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng, distance_km, estimated_duration_min, locked_upfront_fare, loyalty_discount_amount, cash_amount_due, ride_status, share_tracking_token, requested_at, accepted_at, started_at, completed_at) VALUES
(1001, 1, 1, 1, 'private_car', 'إب - جولة العدين', 13.9668000, 44.1765000, 'إب - بوابة جامعة إب', 13.9545000, 44.1832000, 4.20, 9, 1150.00, 0.00, 1150.00, 'completed', 'trk_masari_1001_9f8a7b6c', DATE_SUB(NOW(), INTERVAL 40 MINUTE), DATE_SUB(NOW(), INTERVAL 38 MINUTE), DATE_SUB(NOW(), INTERVAL 35 MINUTE), DATE_SUB(NOW(), INTERVAL 25 MINUTE)),
(1002, 2, 2, 2, 'bus_seat',    'إب - جولة العدين', 13.9668000, 44.1765000, 'إب - بوابة جامعة إب', 13.9545000, 44.1832000, 6.50, 14,  400.00, 0.00,  400.00, 'completed', 'trk_masari_1002_4c1d8e2f', DATE_SUB(NOW(), INTERVAL 75 MINUTE), DATE_SUB(NOW(), INTERVAL 73 MINUTE), DATE_SUB(NOW(), INTERVAL 70 MINUTE), DATE_SUB(NOW(), INTERVAL 58 MINUTE)),
(1003, 2, 1, 1, 'private_car', 'إب - تقاطع شارع الثلاثين', 13.9612000, 44.1790000, 'إب - شارع تعز', 13.9560000, 44.1930000, 7.80, 17, 1470.00, 0.00, 1470.00, 'in_progress', 'trk_masari_1003_b7e5a9c3', DATE_SUB(NOW(), INTERVAL 12 MINUTE), DATE_SUB(NOW(), INTERVAL 10 MINUTE), DATE_SUB(NOW(), INTERVAL 7 MINUTE), NULL);

-- د-9) حجز مقعد باص للرحلة #1002 (راكب واحد × مقعدين على الخط الدائري)
INSERT INTO ride_seat_bookings (booking_id, route_id, vehicle_id, passenger_id, pickup_stop_id, dropoff_stop_id, seats_count, total_seat_fare, booking_status, booked_at) VALUES
(1, 1, 2, 2, 1, 3, 2, 400.00, 'completed', DATE_SUB(NOW(), INTERVAL 76 MINUTE));

-- د-10) حركات نقاط الولاء (المشغّل يحسب الرصيد: 125 للراكب 1 و 40 للراكب 2)
INSERT INTO loyalty_transactions (passenger_id, ride_id, transaction_type, points_delta, description, created_at) VALUES
(1, NULL,  'earn',   104, 'رصيد تراكمي سابق عن رحلات سابقة مكتملة', DATE_SUB(NOW(), INTERVAL 90 MINUTE)),
(1, 1001,  'earn',    21, 'نقاط الرحلة المكتملة #1001 (10 أساسية + 11 إضافية)', DATE_SUB(NOW(), INTERVAL 24 MINUTE)),
(2, NULL,  'earn',    26, 'رصيد تراكمي سابق عن رحلات سابقة مكتملة', DATE_SUB(NOW(), INTERVAL 90 MINUTE)),
(2, 1002,  'earn',    14, 'نقاط الرحلة المكتملة #1002 (10 أساسية + 4 إضافية)', DATE_SUB(NOW(), INTERVAL 57 MINUTE));

-- د-11) تقييمات السائقين (تقييم واحد لكل رحلة) — تُحدّث قيم السائقين آلياً
INSERT INTO ratings (ride_id, passenger_id, driver_id, stars, comment) VALUES
(1001, 1, 1, 5, 'سائق محترم جداً والتزم بالسعر المقدر المسبق في التطبيق.'),
(1002, 2, 2, 4, 'السائق طيب لكن الرحلة تأخرت قليلاً عن الموعد المتوقع.');

-- د-12) بلاغات المفقودات
INSERT INTO lost_items (lost_item_id, ride_id, reporter_user_id, item_description, status, admin_resolution_notes, handled_by_admin_id) VALUES
(501, 1001, 2, 'حقيبة يد جلدية سوداء بداخلها بطاقة جامعية ومفاتيح نسيتها في المقعد الخلفي.', 'in_progress', 'تم تحديد السائق محمد عبده الدعيس (لوحة 4-28191) والتواصل معه لتسليم الحقيبة.', 1),
(502, 1003, 3, 'هاتف محمول (أسود) سقط في المقعد الأمامي أثناء الرحلة.', 'new', NULL, NULL);

-- د-13) الشكاوى والمخالفات
INSERT INTO complaints_and_violations (record_id, ride_id, complainant_user_id, accused_user_id, category, details, status, penalty_action, handled_by_admin_id, created_at, resolved_at) VALUES
(901, 1003, 3, 4, 'overcharging', 'اشتكيت من تجاوز الأجرة المتفق عليها في التطبيق بمبلغ 200 ريال.', 'open', 'none', NULL, DATE_SUB(NOW(), INTERVAL 5 MINUTE), NULL),
(902, 1001, 1, 4, 'behavioral', 'سلوك غير لائق في التعامل والردود أثناء الرحلة.', 'dismissed', 'none', 1, DATE_SUB(NOW(), INTERVAL 30 MINUTE), DATE_SUB(NOW(), INTERVAL 15 MINUTE));

-- د-14) نداءات الطوارئ SOS (نشط على الرحلة الجارية #1003)
INSERT INTO sos_alerts (sos_id, ride_id, triggered_by_user_id, alert_lat, alert_lng, alert_status, handled_by_admin_id, triggered_at, resolved_at) VALUES
(701, 1003, 3, 13.9591000, 44.1887000, 'active', NULL, DATE_SUB(NOW(), INTERVAL 3 MINUTE), NULL);

-- د-15) الإشعارات
INSERT INTO notifications (recipient_user_id, sender_admin_id, title, body, notification_type) VALUES
(2, 1, 'تحديث حالة بلاغ المفقودات #501', 'تم تحديد المركبة والتواصل مع السائق لاسترجاع مفقوداتك في الرحلة #1001.', 'lost_item_update'),
(3, 1, 'تم استلام نداء الطوارئ SOS', 'تم استلام نداء طوارئ من راكب في الرحلة #1003 — يرجى المتابعة الفورية.', 'ride_status'),
(4, 1, 'تحذير مخالفة قيد المراجعة', 'تم فتح شكوى ضدك في الرحلة #1003، يرجى مراجعة الإجراء المتخذ.', 'admin_warning');

-- د-16) سجل التدقيق الإداري (append-only)
INSERT INTO admin_audit_logs (admin_user_id, action_type, target_table, target_record_id, action_description) VALUES
(1, 'UPDATE_LOST_ITEM_STATUS', 'lost_items', 501, 'تحديث حالة بلاغ المفقودات #501 إلى قيد المعالجة والتواصل مع سائق الرحلة #1001'),
(1, 'UPDATE_PRICING', 'pricing_rules', 1, 'تحديث معايير تسعير السيارة المخصوصة (الفتحة 300 ريال، سعر الكيلومتر 150 ريال)'),
(1, 'UPDATE_LOYALTY_RULES', 'loyalty_rules', 1, 'تحديث قواعد نقاط الولاء (10 نقاط لكل رحلة مكتملة، 1 نقطة لكل 100 ريال)');

-- =============================================================================
-- نهاية المرحلة الأولى — ملف المخطط والبيانات التأسيسية
-- استعلامات التحقق الخمسة: database/02_verification_queries.sql
-- حساب خادم Node.js:      database/01_server_user_and_grants.sql
-- =============================================================================
