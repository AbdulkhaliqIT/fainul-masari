-- ============================================================================
--  نظام «مساري» للنقل التشاركي الذكي — Masari Smart Ride-Sharing System
--  قاعدة البيانات المركزية — PostgreSQL 14+ (مُختبرة على PostgreSQL 18)
--  الإصدار: v2 (النسخة المصحّحة بعد مراجعة العلاقات والقيود والصلاحيات)
--
--  طريقة التشغيل (قاعدة بيانات مخصصة لمساري):
--      createdb -U postgres -E UTF8 masari_db
--      psql -U postgres -d masari_db -v ON_ERROR_STOP=1 -f database/masari_postgres_schema_and_seed.sql
--
--  تحذير: الملف يحذف كائنات مساري ويعيد إنشاءها (قابل لإعادة التشغيل).
--  لا تشغّله على قاعدة إنتاج تحتوي بيانات حقيقية.
--
--  جميع البيانات في القسم (9) بيانات وهمية للاختبار فقط.
-- ============================================================================

BEGIN;

SET client_encoding = 'UTF8';
SET TIME ZONE 'Asia/Aden';

-- توقيت اليمن افتراضياً لكل الاتصالات بهذه القاعدة
DO $$
BEGIN
    EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'Asia/Aden');
END $$;

-- pgcrypto: لتوليد Bcrypt Hash حقيقي لكلمات مرور البيانات التجريبية فقط
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 0) تنظيف (لإعادة التشغيل)
-- ============================================================================
DROP VIEW IF EXISTS vw_user_permissions, vw_admin_dashboard_kpis CASCADE;

DROP TABLE IF EXISTS
    admin_audit_logs, system_settings, emergency_contacts, notifications,
    loyalty_transactions, loyalty_rewards, sos_alerts, lost_items, complaints,
    ratings, driver_realtime_locations, ride_tracking, rides, ride_requests,
    locations, pricing_rules, driver_document_attachments, driver_documents, vehicles, vehicle_categories,
    drivers, passengers, role_permissions, user_roles, permissions, roles, users
CASCADE;

DROP TYPE IF EXISTS
    account_status_enum, driver_approval_enum, driver_availability_enum,
    vehicle_status_enum, document_type_enum, document_status_enum,
    ride_request_status_enum, ride_status_enum, ride_party_enum,
    cancellation_party_enum, complaint_status_enum, lost_item_status_enum,
    sos_status_enum, loyalty_transaction_enum, notification_type_enum,
    permission_scope_enum, user_role_enum
CASCADE;

-- ============================================================================
-- 1) الأنواع المخصصة (ENUM Types)
--    ENUM = قائمة قيم ثابتة يفرضها المحرك؛ أي قيمة خارجها تُرفض تلقائياً.
-- ============================================================================
CREATE TYPE account_status_enum      AS ENUM ('pending', 'active', 'suspended', 'banned');
CREATE TYPE driver_approval_enum     AS ENUM ('pending', 'approved', 'rejected', 'suspended');
CREATE TYPE driver_availability_enum AS ENUM ('offline', 'online', 'on_trip');
CREATE TYPE vehicle_status_enum      AS ENUM ('active', 'inactive', 'under_maintenance', 'suspended');
CREATE TYPE document_type_enum       AS ENUM ('driving_license', 'identity_card', 'car_registration', 'insurance');
CREATE TYPE document_status_enum     AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE ride_request_status_enum AS ENUM ('pending', 'accepted', 'cancelled', 'expired');
CREATE TYPE ride_status_enum         AS ENUM ('accepted', 'arriving', 'in_progress', 'completed', 'cancelled');
CREATE TYPE ride_party_enum          AS ENUM ('passenger', 'driver');
CREATE TYPE cancellation_party_enum  AS ENUM ('passenger', 'driver', 'system', 'admin');
CREATE TYPE complaint_status_enum    AS ENUM ('open', 'under_review', 'resolved', 'rejected');
CREATE TYPE lost_item_status_enum    AS ENUM ('reported', 'driver_contacted', 'found', 'returned', 'not_found', 'closed');
CREATE TYPE sos_status_enum          AS ENUM ('active', 'acknowledged', 'resolved', 'false_alarm');
CREATE TYPE loyalty_transaction_enum AS ENUM ('earned', 'redeemed', 'adjusted', 'expired');
CREATE TYPE notification_type_enum   AS ENUM ('trip_update', 'system_alert', 'promotional', 'sos_alert');
CREATE TYPE permission_scope_enum    AS ENUM ('admin', 'passenger', 'driver');

-- ============================================================================
-- 2) الهوية والصلاحيات (Identity & RBAC)
--    RBAC = Role-Based Access Control: الصلاحية تُمنح للدور، والدور يُسند للمستخدم.
-- ============================================================================

-- 2.1 المستخدمون: حساب مركزي واحد لكل شخص (راكب/سائق/موظف إدارة)
-- لا يوجد حقل role هنا؛ مصدر الحقيقة الوحيد للأدوار هو user_roles.
CREATE TABLE users (
    user_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name          VARCHAR(150) NOT NULL,
    phone              VARCHAR(20)  NOT NULL UNIQUE,
    email              VARCHAR(150) NOT NULL,
    password_hash      VARCHAR(255) NOT NULL,           -- Bcrypt Hash فقط، لا نص صريح
    status             account_status_enum NOT NULL DEFAULT 'active',
    avatar_url         TEXT,
    email_verified_at  TIMESTAMPTZ,
    phone_verified_at  TIMESTAMPTZ,
    last_login_at      TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_users_phone_format CHECK (phone ~ '^\+?[0-9]{7,15}$'),
    CONSTRAINT chk_users_email_format CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
-- البريد فريد بغض النظر عن حالة الأحرف (Sara@x.com = sara@x.com)
CREATE UNIQUE INDEX ux_users_email_lower ON users (LOWER(email));

-- 2.2 الأدوار
CREATE TABLE roles (
    role_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role_code    VARCHAR(50)  NOT NULL UNIQUE,   -- رمز ثابت يستخدمه الـ Backend
    role_name    VARCHAR(100) NOT NULL,          -- الاسم المعروض بالعربية
    description  TEXT,
    is_system    BOOLEAN NOT NULL DEFAULT FALSE, -- أدوار أساسية لا تُحذف من لوحة الإدارة
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_roles_code_format CHECK (role_code ~ '^[a-z_]+$')
);

-- 2.3 الصلاحيات
CREATE TABLE permissions (
    permission_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    permission_key   VARCHAR(100) NOT NULL UNIQUE,  -- مثل: drivers.approve
    permission_name  VARCHAR(150) NOT NULL,         -- الاسم بالعربية
    module           VARCHAR(50)  NOT NULL,         -- الوحدة: users, drivers, rides ...
    scope            permission_scope_enum NOT NULL,-- admin / passenger / driver
    description      TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_permissions_key_format CHECK (permission_key ~ '^[a-z_]+(\.[a-z_]+)+$')
);

-- 2.4 ربط الأدوار بالصلاحيات (M:N بين roles و permissions)
-- مفتاح أساسي مركب (Composite PK) يمنع تكرار نفس الصلاحية لنفس الدور.
CREATE TABLE role_permissions (
    role_id        BIGINT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
    permission_id  BIGINT NOT NULL REFERENCES permissions(permission_id) ON DELETE CASCADE,
    granted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (role_id, permission_id)
);

-- 2.5 ربط المستخدمين بالأدوار (M:N بين users و roles)
CREATE TABLE user_roles (
    user_id      BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    role_id      BIGINT NOT NULL REFERENCES roles(role_id) ON DELETE RESTRICT,
    assigned_by  BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    assigned_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, role_id)
);

-- 2.6 ملف الراكب (1 : 0..1 مع users)
CREATE TABLE passengers (
    user_id                  BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    emergency_contact_name   VARCHAR(150),
    emergency_contact_phone  VARCHAR(20),
    loyalty_points_balance   INT NOT NULL DEFAULT 0 CHECK (loyalty_points_balance >= 0),
    total_completed_rides    INT NOT NULL DEFAULT 0 CHECK (total_completed_rides >= 0),
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.7 ملف السائق (1 : 0..1 مع users)
CREATE TABLE drivers (
    user_id                BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    license_number         VARCHAR(50) NOT NULL UNIQUE,
    license_expiry         DATE NOT NULL,
    approval_status        driver_approval_enum NOT NULL DEFAULT 'pending',
    availability_status    driver_availability_enum NOT NULL DEFAULT 'offline',
    rating_avg             NUMERIC(3,2) CHECK (rating_avg BETWEEN 1 AND 5), -- NULL = لا تقييمات بعد
    total_ratings          INT NOT NULL DEFAULT 0 CHECK (total_ratings >= 0),
    total_completed_rides  INT NOT NULL DEFAULT 0 CHECK (total_completed_rides >= 0),
    approved_by            BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    approved_at            TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- السائق غير المعتمد لا يمكن أن يكون متاحاً أو في رحلة
    CONSTRAINT chk_drivers_online_requires_approval
        CHECK (availability_status = 'offline' OR approval_status = 'approved'),
    CONSTRAINT chk_drivers_approval_audit
        CHECK (approval_status <> 'approved' OR approved_at IS NOT NULL)
);

-- ============================================================================
-- 3) الأسطول والتسعير (Fleet & Pricing)
-- ============================================================================

-- 3.1 فئات الخدمة (Economy / Comfort / Family)
-- جدول مرجعي واحد تشير إليه المركبات والتسعير والطلبات بدلاً من نص حر مكرر.
CREATE TABLE vehicle_categories (
    category_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_code  VARCHAR(30)  NOT NULL UNIQUE,
    category_name  VARCHAR(100) NOT NULL,
    description    TEXT,
    max_capacity   INT NOT NULL DEFAULT 4 CHECK (max_capacity BETWEEN 1 AND 20),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.2 المركبات (DRIVERS 1 : N VEHICLES)
CREATE TABLE vehicles (
    vehicle_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    driver_id         BIGINT NOT NULL REFERENCES drivers(user_id) ON DELETE RESTRICT,
    category_id       BIGINT NOT NULL REFERENCES vehicle_categories(category_id) ON DELETE RESTRICT,
    plate_number      VARCHAR(30) NOT NULL UNIQUE,
    make              VARCHAR(50) NOT NULL,
    model             VARCHAR(50) NOT NULL,
    manufacture_year  INT NOT NULL CHECK (manufacture_year >= 1990),
    color             VARCHAR(30) NOT NULL,
    capacity          INT NOT NULL DEFAULT 4 CHECK (capacity BETWEEN 1 AND 20),
    status            vehicle_status_enum NOT NULL DEFAULT 'inactive',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- مفتاح فريد مركب يُستخدم هدفاً للمفاتيح الخارجية المركبة في rides و driver_documents
    -- لضمان أن المركبة تتبع السائق المذكور في نفس السجل.
    CONSTRAINT uq_vehicles_id_driver UNIQUE (vehicle_id, driver_id)
);

-- 3.3 وثائق السائق والمركبة (DRIVERS 1 : N DRIVER_DOCUMENTS)
CREATE TABLE driver_documents (
    document_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    driver_id            BIGINT NOT NULL REFERENCES drivers(user_id) ON DELETE CASCADE,
    vehicle_id           BIGINT,
    document_type        document_type_enum NOT NULL,
    document_number      VARCHAR(100),
    file_url             TEXT NOT NULL,
    verification_status  document_status_enum NOT NULL DEFAULT 'pending',
    rejection_reason     TEXT,
    verified_by          BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    verified_at          TIMESTAMPTZ,
    expiry_date          DATE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- وثيقة المركبة يجب أن تخص مركبة يملكها نفس السائق
    CONSTRAINT fk_documents_vehicle_of_driver
        FOREIGN KEY (vehicle_id, driver_id) REFERENCES vehicles (vehicle_id, driver_id) ON DELETE CASCADE,
    -- وثائق المركبة تتطلب vehicle_id، والوثائق الشخصية لا ترتبط بمركبة
    CONSTRAINT chk_documents_vehicle_scope CHECK (
        (document_type IN ('car_registration', 'insurance') AND vehicle_id IS NOT NULL) OR
        (document_type IN ('driving_license', 'identity_card') AND vehicle_id IS NULL)
    ),
    CONSTRAINT chk_documents_rejection_reason
        CHECK (verification_status <> 'rejected' OR rejection_reason IS NOT NULL)
);

-- 3.4 قواعد التسعير (مُؤرَّخة: لا تُعدَّل التسعيرة القديمة بل تُضاف نسخة جديدة)
CREATE TABLE pricing_rules (
    pricing_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id       BIGINT NOT NULL REFERENCES vehicle_categories(category_id) ON DELETE RESTRICT,
    base_fare         NUMERIC(10,2) NOT NULL CHECK (base_fare >= 0),
    price_per_km      NUMERIC(10,2) NOT NULL CHECK (price_per_km >= 0),
    price_per_minute  NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (price_per_minute >= 0),
    minimum_fare      NUMERIC(10,2) NOT NULL,
    surge_multiplier  NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK (surge_multiplier >= 1),
    currency          CHAR(3) NOT NULL DEFAULT 'YER',
    effective_from    TIMESTAMPTZ NOT NULL DEFAULT now(),
    effective_to      TIMESTAMPTZ,
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_by        BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_pricing_minimum CHECK (minimum_fare >= base_fare),
    CONSTRAINT chk_pricing_period  CHECK (effective_to IS NULL OR effective_to > effective_from),
    CONSTRAINT uq_pricing_id_category UNIQUE (pricing_id, category_id)
);
-- تسعيرة فعّالة واحدة فقط لكل فئة
CREATE UNIQUE INDEX ux_pricing_one_active_per_category ON pricing_rules (category_id) WHERE is_active;

-- 3.5 المواقع المرجعية (معالم مدينة إب) — اختيارية في الطلب
CREATE TABLE locations (
    location_id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title         VARCHAR(150) NOT NULL,
    address_text  TEXT NOT NULL,
    latitude      NUMERIC(10,7) NOT NULL CHECK (latitude  BETWEEN -90  AND 90),
    longitude     NUMERIC(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    city          VARCHAR(50) NOT NULL DEFAULT 'Ibb',
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 4) تشغيل الرحلات (Ride Operations)
-- ============================================================================

-- 4.1 طلبات الرحلات (PASSENGERS 1 : N RIDE_REQUESTS)
-- الإحداثيات تُحفظ دائماً كلقطة (Snapshot) لأن الراكب قد يختار أي نقطة على الخريطة؛
-- pickup_location_id / dropoff_location_id تُملأ فقط إذا اختار معلماً من جدول locations.
CREATE TABLE ride_requests (
    request_id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    passenger_id                BIGINT NOT NULL REFERENCES passengers(user_id) ON DELETE RESTRICT,
    category_id                 BIGINT NOT NULL REFERENCES vehicle_categories(category_id) ON DELETE RESTRICT,
    pricing_id                  BIGINT NOT NULL,
    pickup_location_id          BIGINT REFERENCES locations(location_id) ON DELETE SET NULL,
    pickup_address              TEXT NOT NULL,
    pickup_latitude             NUMERIC(10,7) NOT NULL CHECK (pickup_latitude  BETWEEN -90  AND 90),
    pickup_longitude            NUMERIC(10,7) NOT NULL CHECK (pickup_longitude BETWEEN -180 AND 180),
    dropoff_location_id         BIGINT REFERENCES locations(location_id) ON DELETE SET NULL,
    dropoff_address             TEXT NOT NULL,
    dropoff_latitude            NUMERIC(10,7) NOT NULL CHECK (dropoff_latitude  BETWEEN -90  AND 90),
    dropoff_longitude           NUMERIC(10,7) NOT NULL CHECK (dropoff_longitude BETWEEN -180 AND 180),
    estimated_distance_km       NUMERIC(6,2) NOT NULL CHECK (estimated_distance_km > 0),
    estimated_duration_minutes  INT NOT NULL CHECK (estimated_duration_minutes >= 0),
    estimated_fare              NUMERIC(10,2) NOT NULL CHECK (estimated_fare >= 0),
    request_status              ride_request_status_enum NOT NULL DEFAULT 'pending',
    requested_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at                  TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '5 minutes'),
    cancelled_at                TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- التسعيرة المستخدمة في التقدير يجب أن تخص نفس فئة الطلب
    CONSTRAINT fk_requests_pricing_category
        FOREIGN KEY (pricing_id, category_id) REFERENCES pricing_rules (pricing_id, category_id) ON DELETE RESTRICT,
    -- هدف للمفتاح المركب في rides لضمان تطابق الراكب
    CONSTRAINT uq_requests_id_passenger UNIQUE (request_id, passenger_id),
    CONSTRAINT chk_requests_cancelled_at CHECK (request_status <> 'cancelled' OR cancelled_at IS NOT NULL)
);

-- 4.2 الرحلات الفعلية (RIDE_REQUESTS 1 : 0..1 RIDES)
CREATE TABLE rides (
    ride_id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id               BIGINT NOT NULL UNIQUE,   -- UNIQUE = طلب واحد ← رحلة واحدة كحد أقصى
    passenger_id             BIGINT NOT NULL,          -- يُملأ تلقائياً من الطلب (Trigger)
    driver_id                BIGINT NOT NULL REFERENCES drivers(user_id) ON DELETE RESTRICT,
    vehicle_id               BIGINT NOT NULL,
    ride_status              ride_status_enum NOT NULL DEFAULT 'accepted',
    accepted_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    arrived_at               TIMESTAMPTZ,
    started_at               TIMESTAMPTZ,
    completed_at             TIMESTAMPTZ,
    cancelled_at             TIMESTAMPTZ,
    actual_distance_km       NUMERIC(6,2) CHECK (actual_distance_km >= 0),
    actual_duration_minutes  INT CHECK (actual_duration_minutes >= 0),
    final_fare               NUMERIC(10,2) CHECK (final_fare >= 0),
    payment_method           VARCHAR(20) NOT NULL DEFAULT 'cash' CHECK (payment_method = 'cash'),
    cancelled_by             cancellation_party_enum,
    cancellation_reason      TEXT,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- (1) الراكب في الرحلة هو نفسه صاحب الطلب
    CONSTRAINT fk_rides_request_passenger
        FOREIGN KEY (request_id, passenger_id) REFERENCES ride_requests (request_id, passenger_id) ON DELETE RESTRICT,
    -- (2) المركبة المستخدمة تتبع السائق المنفذ للرحلة
    CONSTRAINT fk_rides_vehicle_of_driver
        FOREIGN KEY (vehicle_id, driver_id) REFERENCES vehicles (vehicle_id, driver_id) ON DELETE RESTRICT,
    -- (3) الراكب لا يمكن أن يكون سائق رحلته
    CONSTRAINT chk_rides_distinct_parties CHECK (passenger_id <> driver_id),
    -- (4) اتساق الحالة مع البيانات
    CONSTRAINT chk_rides_completed_data CHECK (
        ride_status <> 'completed' OR
        (started_at IS NOT NULL AND completed_at IS NOT NULL
         AND actual_distance_km IS NOT NULL AND final_fare IS NOT NULL)
    ),
    CONSTRAINT chk_rides_cancelled_data CHECK (
        ride_status <> 'cancelled' OR (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL)
    ),
    CONSTRAINT chk_rides_time_order CHECK (
        (started_at   IS NULL OR started_at   >= accepted_at) AND
        (completed_at IS NULL OR completed_at >= started_at)
    )
);

-- سائق واحد = رحلة نشطة واحدة كحد أقصى (Partial Unique Index)
CREATE UNIQUE INDEX ux_rides_one_active_per_driver
    ON rides (driver_id) WHERE ride_status IN ('accepted', 'arriving', 'in_progress');
-- سياسة: راكب واحد = رحلة نشطة واحدة كحد أقصى (احذف الفهرس إن تغيّرت السياسة)
CREATE UNIQUE INDEX ux_rides_one_active_per_passenger
    ON rides (passenger_id) WHERE ride_status IN ('accepted', 'arriving', 'in_progress');
-- سياسة: راكب واحد = طلب معلّق واحد كحد أقصى
CREATE UNIQUE INDEX ux_requests_one_pending_per_passenger
    ON ride_requests (passenger_id) WHERE request_status = 'pending';

-- 4.3 سجل تتبع مسار الرحلة (RIDES 1 : N RIDE_TRACKING)
CREATE TABLE ride_tracking (
    tracking_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_id      BIGINT NOT NULL REFERENCES rides(ride_id) ON DELETE RESTRICT,
    latitude     NUMERIC(10,7) NOT NULL CHECK (latitude  BETWEEN -90  AND 90),
    longitude    NUMERIC(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    speed_kmh    NUMERIC(5,2) CHECK (speed_kmh >= 0),
    heading      NUMERIC(5,2) CHECK (heading >= 0 AND heading < 360),
    recorded_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4.4 آخر موقع معروف للسائق (DRIVERS 1 : 0..1)
CREATE TABLE driver_realtime_locations (
    driver_id          BIGINT PRIMARY KEY REFERENCES drivers(user_id) ON DELETE CASCADE,
    current_latitude   NUMERIC(10,7) NOT NULL CHECK (current_latitude  BETWEEN -90  AND 90),
    current_longitude  NUMERIC(10,7) NOT NULL CHECK (current_longitude BETWEEN -180 AND 180),
    heading            NUMERIC(5,2) CHECK (heading >= 0 AND heading < 360),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5) الجودة والأمان (Quality & Safety)
--    سجلات تاريخية: ON DELETE RESTRICT من الرحلات والمستخدمين حتى لا تُفقد تلقائياً.
-- ============================================================================

-- 5.1 التقييمات (RIDES 1 : N RATINGS — بحد أقصى تقييمان لكل رحلة)
CREATE TABLE ratings (
    rating_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_id        BIGINT NOT NULL REFERENCES rides(ride_id) ON DELETE RESTRICT,
    rater_id       BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    rated_user_id  BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    rater_type     ride_party_enum NOT NULL,       -- يُحدَّد تلقائياً من الرحلة (Trigger)
    rating_value   SMALLINT NOT NULL CHECK (rating_value BETWEEN 1 AND 5),
    comment        TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ratings_ride_rater UNIQUE (ride_id, rater_id),
    CONSTRAINT chk_ratings_not_self  CHECK (rater_id <> rated_user_id)
);

-- 5.2 الشكاوى
CREATE TABLE complaints (
    complaint_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_id         BIGINT REFERENCES rides(ride_id) ON DELETE RESTRICT,  -- اختياري: شكوى عامة
    user_id         BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    subject         VARCHAR(150) NOT NULL,
    description     TEXT NOT NULL,
    status          complaint_status_enum NOT NULL DEFAULT 'open',
    admin_response  TEXT,
    handled_by      BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    resolved_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_complaints_resolution CHECK (
        status NOT IN ('resolved', 'rejected') OR (admin_response IS NOT NULL AND resolved_at IS NOT NULL)
    )
);

-- 5.3 المفقودات
CREATE TABLE lost_items (
    lost_item_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_id           BIGINT NOT NULL REFERENCES rides(ride_id) ON DELETE RESTRICT,
    reported_by       BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    item_description  TEXT NOT NULL,
    contact_phone     VARCHAR(20) NOT NULL,
    status            lost_item_status_enum NOT NULL DEFAULT 'reported',
    admin_notes       TEXT,
    handled_by        BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    resolved_at       TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5.4 نداءات الاستغاثة SOS
CREATE TABLE sos_alerts (
    sos_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_id         BIGINT NOT NULL REFERENCES rides(ride_id) ON DELETE RESTRICT,
    triggered_by    BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    latitude        NUMERIC(10,7) NOT NULL CHECK (latitude  BETWEEN -90  AND 90),
    longitude       NUMERIC(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    status          sos_status_enum NOT NULL DEFAULT 'active',
    response_notes  TEXT,
    handled_by      BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    resolved_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5.5 أرقام الطوارئ العامة
CREATE TABLE emergency_contacts (
    contact_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    service_name  VARCHAR(100) NOT NULL,
    phone_number  VARCHAR(30) NOT NULL,
    city          VARCHAR(50) NOT NULL DEFAULT 'Ibb',
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_emergency_service_city UNIQUE (service_name, city)
);

-- ============================================================================
-- 6) الولاء والإشعارات والإدارة
-- ============================================================================

-- 6.1 دليل المكافآت
CREATE TABLE loyalty_rewards (
    reward_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title            VARCHAR(150) NOT NULL,
    description      TEXT,
    points_required  INT NOT NULL CHECK (points_required > 0),
    discount_amount  NUMERIC(10,2) NOT NULL CHECK (discount_amount > 0),
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6.2 حركات النقاط (PASSENGERS 1 : N — LOYALTY_REWARDS 1 : N)
CREATE TABLE loyalty_transactions (
    transaction_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    passenger_id      BIGINT NOT NULL REFERENCES passengers(user_id) ON DELETE RESTRICT,
    ride_id           BIGINT REFERENCES rides(ride_id) ON DELETE RESTRICT,
    reward_id         BIGINT REFERENCES loyalty_rewards(reward_id) ON DELETE RESTRICT,
    transaction_type  loyalty_transaction_enum NOT NULL,
    points            INT NOT NULL CHECK (points <> 0),
    balance_after     INT NOT NULL CHECK (balance_after >= 0),
    description       TEXT,
    created_by        BIGINT REFERENCES users(user_id) ON DELETE SET NULL, -- للتعديل اليدوي
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_loyalty_sign CHECK (
        (transaction_type = 'earned'                 AND points > 0) OR
        (transaction_type IN ('redeemed', 'expired') AND points < 0) OR
        (transaction_type = 'adjusted')
    ),
    CONSTRAINT chk_loyalty_reward_link   CHECK ((transaction_type = 'redeemed') = (reward_id IS NOT NULL)),
    CONSTRAINT chk_loyalty_earned_ride   CHECK (transaction_type <> 'earned'   OR ride_id IS NOT NULL),
    CONSTRAINT chk_loyalty_adjust_author CHECK (transaction_type <> 'adjusted' OR created_by IS NOT NULL)
);
-- لا تُمنح نقاط الرحلة نفسها مرتين
CREATE UNIQUE INDEX ux_loyalty_one_earn_per_ride
    ON loyalty_transactions (ride_id) WHERE transaction_type = 'earned';

-- 6.3 الإشعارات (USERS 1 : N NOTIFICATIONS)
CREATE TABLE notifications (
    notification_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id            BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    ride_id            BIGINT REFERENCES rides(ride_id) ON DELETE SET NULL,
    title              VARCHAR(150) NOT NULL,
    message            TEXT NOT NULL,
    notification_type  notification_type_enum NOT NULL DEFAULT 'trip_update',
    data               JSONB,
    is_read            BOOLEAN NOT NULL DEFAULT FALSE,
    read_at            TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_notifications_read CHECK (is_read = (read_at IS NOT NULL))
);

-- 6.4 سجل العمليات الإدارية (Audit Log) — لا يُحذف
CREATE TABLE admin_audit_logs (
    log_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    admin_id      BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    action_type   VARCHAR(100) NOT NULL,
    target_table  VARCHAR(50)  NOT NULL,
    target_id     BIGINT,
    old_data      JSONB,
    new_data      JSONB,
    ip_address    INET,
    user_agent    TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6.5 إعدادات النظام
CREATE TABLE system_settings (
    setting_key    VARCHAR(100) PRIMARY KEY,
    setting_value  TEXT NOT NULL,
    description    TEXT,
    updated_by     BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 7) الفهارس (Indexes)
--    ملاحظة: PRIMARY KEY و UNIQUE يُنشئان فهرساً تلقائياً، لذا لا نكررها هنا.
--    PostgreSQL لا يفهرس المفاتيح الخارجية تلقائياً، فنضيف الفهارس المستخدمة في الاستعلامات.
-- ============================================================================
CREATE INDEX idx_user_roles_role            ON user_roles (role_id);
CREATE INDEX idx_role_permissions_perm      ON role_permissions (permission_id);
CREATE INDEX idx_drivers_online             ON drivers (user_id) WHERE availability_status = 'online';
CREATE INDEX idx_drivers_pending_approval   ON drivers (created_at) WHERE approval_status = 'pending';
CREATE INDEX idx_vehicles_driver            ON vehicles (driver_id);
CREATE INDEX idx_documents_driver           ON driver_documents (driver_id);
CREATE INDEX idx_documents_pending          ON driver_documents (created_at) WHERE verification_status = 'pending';
CREATE INDEX idx_requests_passenger_time    ON ride_requests (passenger_id, requested_at DESC);
CREATE INDEX idx_requests_pending           ON ride_requests (category_id, requested_at) WHERE request_status = 'pending';
CREATE INDEX idx_rides_passenger_time       ON rides (passenger_id, created_at DESC);
CREATE INDEX idx_rides_driver_time          ON rides (driver_id, created_at DESC);
CREATE INDEX idx_rides_status               ON rides (ride_status);
CREATE INDEX idx_tracking_ride_time         ON ride_tracking (ride_id, recorded_at);
CREATE INDEX idx_ratings_rated_user         ON ratings (rated_user_id);
CREATE INDEX idx_complaints_open            ON complaints (created_at) WHERE status IN ('open', 'under_review');
CREATE INDEX idx_complaints_ride            ON complaints (ride_id);
CREATE INDEX idx_lost_items_ride            ON lost_items (ride_id);
CREATE INDEX idx_sos_active                 ON sos_alerts (created_at) WHERE status = 'active';
CREATE INDEX idx_sos_ride                   ON sos_alerts (ride_id);
CREATE INDEX idx_loyalty_passenger_time     ON loyalty_transactions (passenger_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread  ON notifications (user_id, created_at DESC) WHERE NOT is_read;
CREATE INDEX idx_audit_admin_time           ON admin_audit_logs (admin_id, created_at DESC);
CREATE INDEX idx_audit_target               ON admin_audit_logs (target_table, target_id);

-- ============================================================================
-- 8) الدوال والمشغلات (Functions & Triggers)
-- ============================================================================

-- 8.1 تحديث updated_at تلقائياً ------------------------------------------------
CREATE OR REPLACE FUNCTION fn_set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['users','passengers','drivers','vehicles','driver_documents',
                             'ride_requests','rides','complaints','lost_items','sos_alerts',
                             'loyalty_rewards']
    LOOP
        EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON %I
                        FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at()', t, t);
    END LOOP;
END $$;

-- 8.2 الصلاحيات: هل يملك المستخدم الصلاحية؟ ------------------------------------
-- يستخدمها Express في Middleware التحقق: SELECT fn_user_has_permission($1, 'drivers.approve')
CREATE OR REPLACE FUNCTION fn_user_has_permission(p_user_id BIGINT, p_permission_key TEXT)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1
        FROM users u
        JOIN user_roles ur       ON ur.user_id = u.user_id
        JOIN role_permissions rp ON rp.role_id = ur.role_id
        JOIN permissions p       ON p.permission_id = rp.permission_id
        WHERE u.user_id = p_user_id
          AND u.status = 'active'
          AND p.permission_key = p_permission_key
    );
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION fn_user_has_role(p_user_id BIGINT, p_role_code TEXT)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
        WHERE ur.user_id = p_user_id AND r.role_code = p_role_code
    );
$$ LANGUAGE sql STABLE;

-- 8.3 اتساق الدور مع الملف الشخصي ------------------------------------------------
-- القاعدة: دور passenger ⇔ سجل في passengers، ودور driver ⇔ سجل في drivers،
-- وكل مستخدم يجب أن يملك دوراً واحداً على الأقل.
-- تُفحص عند COMMIT (DEFERRABLE INITIALLY DEFERRED) حتى يمكن إنشاء المستخدم ودوره وملفه
-- في معاملة واحدة بأي ترتيب.
CREATE OR REPLACE FUNCTION fn_check_user_profile(p_user_id BIGINT) RETURNS VOID AS $$
DECLARE
    v_role_count INT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id) THEN
        RETURN; -- المستخدم حُذف بالكامل
    END IF;

    SELECT COUNT(*) INTO v_role_count FROM user_roles WHERE user_id = p_user_id;
    IF v_role_count = 0 THEN
        RAISE EXCEPTION 'المستخدم % يجب أن يملك دوراً واحداً على الأقل', p_user_id;
    END IF;

    IF fn_user_has_role(p_user_id, 'passenger')
       <> EXISTS (SELECT 1 FROM passengers WHERE user_id = p_user_id) THEN
        RAISE EXCEPTION 'عدم اتساق: دور passenger وسجل passengers للمستخدم % يجب أن يوجدا معاً', p_user_id;
    END IF;

    IF fn_user_has_role(p_user_id, 'driver')
       <> EXISTS (SELECT 1 FROM drivers WHERE user_id = p_user_id) THEN
        RAISE EXCEPTION 'عدم اتساق: دور driver وسجل drivers للمستخدم % يجب أن يوجدا معاً', p_user_id;
    END IF;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION trg_fn_check_user_profile() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        PERFORM fn_check_user_profile(OLD.user_id);
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        PERFORM fn_check_user_profile(NEW.user_id);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_users_profile_check
    AFTER INSERT ON users DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION trg_fn_check_user_profile();
CREATE CONSTRAINT TRIGGER trg_user_roles_profile_check
    AFTER INSERT OR UPDATE OR DELETE ON user_roles DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION trg_fn_check_user_profile();
CREATE CONSTRAINT TRIGGER trg_passengers_profile_check
    AFTER INSERT OR UPDATE OR DELETE ON passengers DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION trg_fn_check_user_profile();
CREATE CONSTRAINT TRIGGER trg_drivers_profile_check
    AFTER INSERT OR UPDATE OR DELETE ON drivers DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION trg_fn_check_user_profile();

-- 8.4 حساب الأجرة -----------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_calculate_fare(p_pricing_id BIGINT, p_distance_km NUMERIC, p_duration_min INT)
RETURNS NUMERIC(10,2) AS $$
    SELECT (GREATEST(
               pr.minimum_fare,
               pr.base_fare + pr.price_per_km * p_distance_km + pr.price_per_minute * COALESCE(p_duration_min, 0)
           ) * pr.surge_multiplier)::NUMERIC(10,2)
    FROM pricing_rules pr
    WHERE pr.pricing_id = p_pricing_id;
$$ LANGUAGE sql STABLE;

-- 8.5 قبول الطلب وإنشاء الرحلة: التحقق قبل الإدراج --------------------------------
CREATE OR REPLACE FUNCTION trg_fn_rides_before_insert() RETURNS TRIGGER AS $$
DECLARE
    v_req  ride_requests%ROWTYPE;
    v_drv  drivers%ROWTYPE;
    v_veh  vehicles%ROWTYPE;
BEGIN
    IF NEW.ride_status <> 'accepted' THEN
        RAISE EXCEPTION 'الرحلة الجديدة يجب أن تبدأ بالحالة accepted';
    END IF;

    -- FOR UPDATE: قفل الطلب حتى لا يقبله سائقان في اللحظة نفسها
    SELECT * INTO v_req FROM ride_requests WHERE request_id = NEW.request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'طلب الرحلة % غير موجود', NEW.request_id;
    END IF;
    IF v_req.request_status <> 'pending' THEN
        RAISE EXCEPTION 'طلب الرحلة % لم يعد متاحاً (الحالة: %)', NEW.request_id, v_req.request_status;
    END IF;
    IF v_req.expires_at < now() THEN
        RAISE EXCEPTION 'انتهت مهلة طلب الرحلة %', NEW.request_id;
    END IF;

    SELECT * INTO v_drv FROM drivers WHERE user_id = NEW.driver_id FOR UPDATE;
    IF NOT FOUND OR v_drv.approval_status <> 'approved' THEN
        RAISE EXCEPTION 'السائق % غير معتمد', NEW.driver_id;
    END IF;
    IF v_drv.availability_status <> 'online' THEN
        RAISE EXCEPTION 'السائق % غير متاح حالياً (الحالة: %)', NEW.driver_id, v_drv.availability_status;
    END IF;

    SELECT * INTO v_veh FROM vehicles WHERE vehicle_id = NEW.vehicle_id;
    IF NOT FOUND OR v_veh.status <> 'active' THEN
        RAISE EXCEPTION 'المركبة % غير مفعّلة', NEW.vehicle_id;
    END IF;
    IF v_veh.category_id <> v_req.category_id THEN
        RAISE EXCEPTION 'فئة المركبة لا تطابق الفئة المطلوبة في الطلب';
    END IF;

    NEW.passenger_id := v_req.passenger_id;   -- لا يُترك للتطبيق
    NEW.accepted_at  := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rides_before_insert
    BEFORE INSERT ON rides FOR EACH ROW EXECUTE FUNCTION trg_fn_rides_before_insert();

-- بعد الإدراج: تحديث حالة الطلب والسائق
CREATE OR REPLACE FUNCTION trg_fn_rides_after_insert() RETURNS TRIGGER AS $$
BEGIN
    UPDATE ride_requests SET request_status = 'accepted' WHERE request_id = NEW.request_id;
    UPDATE drivers SET availability_status = 'on_trip' WHERE user_id = NEW.driver_id;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rides_after_insert
    AFTER INSERT ON rides FOR EACH ROW EXECUTE FUNCTION trg_fn_rides_after_insert();

-- 8.6 آلة حالات الرحلة (State Machine) ---------------------------------------------
-- accepted → arriving → in_progress → completed
--     ↘︎          ↘︎             ↘︎
--                cancelled
-- الحالات النهائية (completed / cancelled) لا تُعدَّل.
CREATE OR REPLACE FUNCTION trg_fn_rides_before_update() RETURNS TRIGGER AS $$
DECLARE
    v_pricing_id BIGINT;
BEGIN
    -- أطراف الرحلة لا تتغير بعد إنشائها
    IF NEW.request_id   <> OLD.request_id   OR NEW.passenger_id <> OLD.passenger_id OR
       NEW.driver_id    <> OLD.driver_id    OR NEW.vehicle_id   <> OLD.vehicle_id THEN
        RAISE EXCEPTION 'لا يمكن تغيير أطراف الرحلة % بعد إنشائها', OLD.ride_id;
    END IF;

    IF OLD.ride_status IN ('completed', 'cancelled') THEN
        RAISE EXCEPTION 'الرحلة % في حالة نهائية (%) ولا يمكن تعديلها', OLD.ride_id, OLD.ride_status;
    END IF;

    IF NEW.ride_status IS DISTINCT FROM OLD.ride_status THEN
        IF NOT (
            (OLD.ride_status = 'accepted'    AND NEW.ride_status IN ('arriving', 'cancelled')) OR
            (OLD.ride_status = 'arriving'    AND NEW.ride_status IN ('in_progress', 'cancelled')) OR
            (OLD.ride_status = 'in_progress' AND NEW.ride_status IN ('completed', 'cancelled'))
        ) THEN
            RAISE EXCEPTION 'انتقال غير مسموح لحالة الرحلة: % → %', OLD.ride_status, NEW.ride_status;
        END IF;

        CASE NEW.ride_status
            WHEN 'arriving' THEN
                NEW.arrived_at := COALESCE(NEW.arrived_at, now());
            WHEN 'in_progress' THEN
                NEW.started_at := COALESCE(NEW.started_at, now());
            WHEN 'completed' THEN
                NEW.completed_at := COALESCE(NEW.completed_at, now());
                NEW.actual_duration_minutes := COALESCE(
                    NEW.actual_duration_minutes,
                    CEIL(EXTRACT(EPOCH FROM (NEW.completed_at - NEW.started_at)) / 60)::INT
                );
                IF NEW.final_fare IS NULL AND NEW.actual_distance_km IS NOT NULL THEN
                    SELECT pricing_id INTO v_pricing_id FROM ride_requests WHERE request_id = NEW.request_id;
                    NEW.final_fare := fn_calculate_fare(v_pricing_id, NEW.actual_distance_km, NEW.actual_duration_minutes);
                END IF;
            WHEN 'cancelled' THEN
                NEW.cancelled_at := COALESCE(NEW.cancelled_at, now());
            ELSE
                NULL;
        END CASE;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rides_before_update
    BEFORE UPDATE ON rides FOR EACH ROW EXECUTE FUNCTION trg_fn_rides_before_update();

-- 8.7 بعد اكتمال/إلغاء الرحلة: النقاط والإحصائيات وإعادة السائق متاحاً ------------
CREATE OR REPLACE FUNCTION trg_fn_rides_after_status_change() RETURNS TRIGGER AS $$
DECLARE
    v_rate     NUMERIC;
    v_points   INT;
    v_balance  INT;
BEGIN
    IF NEW.ride_status = OLD.ride_status THEN
        RETURN NULL;
    END IF;

    IF NEW.ride_status = 'completed' THEN
        -- معدل النقاط من إعدادات النظام (افتراضي: نقطة لكل 100 ريال)
        SELECT COALESCE(MAX(setting_value)::NUMERIC, 1) INTO v_rate
        FROM system_settings WHERE setting_key = 'loyalty_points_per_100_yer';

        v_points := FLOOR(NEW.final_fare / 100 * v_rate);

        UPDATE passengers
        SET total_completed_rides  = total_completed_rides + 1,
            loyalty_points_balance = loyalty_points_balance + v_points
        WHERE user_id = NEW.passenger_id
        RETURNING loyalty_points_balance INTO v_balance;

        IF v_points > 0 THEN
            INSERT INTO loyalty_transactions (passenger_id, ride_id, transaction_type, points, balance_after, description)
            VALUES (NEW.passenger_id, NEW.ride_id, 'earned', v_points, v_balance,
                    'نقاط مكتسبة عن الرحلة رقم ' || NEW.ride_id);
        END IF;

        UPDATE drivers
        SET total_completed_rides = total_completed_rides + 1,
            availability_status   = 'online'
        WHERE user_id = NEW.driver_id;

    ELSIF NEW.ride_status = 'cancelled' THEN
        UPDATE drivers SET availability_status = 'online'
        WHERE user_id = NEW.driver_id AND availability_status = 'on_trip';
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_rides_after_status_change
    AFTER UPDATE OF ride_status ON rides FOR EACH ROW EXECUTE FUNCTION trg_fn_rides_after_status_change();

-- 8.8 التحقق من أطراف التقييم وتعبئتها تلقائياً ------------------------------------
-- المقيِّم يجب أن يكون أحد طرفي الرحلة، والمقيَّم هو الطرف الآخر، والرحلة مكتملة.
CREATE OR REPLACE FUNCTION trg_fn_ratings_before_insert() RETURNS TRIGGER AS $$
DECLARE
    v_ride rides%ROWTYPE;
BEGIN
    SELECT * INTO v_ride FROM rides WHERE ride_id = NEW.ride_id;
    IF v_ride.ride_status <> 'completed' THEN
        RAISE EXCEPTION 'لا يمكن تقييم رحلة غير مكتملة (الرحلة %)', NEW.ride_id;
    END IF;

    IF NEW.rater_id = v_ride.passenger_id THEN
        NEW.rater_type    := 'passenger';
        NEW.rated_user_id := v_ride.driver_id;
    ELSIF NEW.rater_id = v_ride.driver_id THEN
        NEW.rater_type    := 'driver';
        NEW.rated_user_id := v_ride.passenger_id;
    ELSE
        RAISE EXCEPTION 'المستخدم % ليس طرفاً في الرحلة %', NEW.rater_id, NEW.ride_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ratings_before_insert
    BEFORE INSERT ON ratings FOR EACH ROW EXECUTE FUNCTION trg_fn_ratings_before_insert();

-- التقييمات غير قابلة للتعديل بعد الإرسال (يمكن للمدير حذفها فقط)
CREATE OR REPLACE FUNCTION trg_fn_block_update() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'السجلات في الجدول % غير قابلة للتعديل', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ratings_block_update
    BEFORE UPDATE ON ratings FOR EACH ROW EXECUTE FUNCTION trg_fn_block_update();
CREATE TRIGGER trg_audit_block_update
    BEFORE UPDATE OR DELETE ON admin_audit_logs FOR EACH ROW EXECUTE FUNCTION trg_fn_block_update();

-- إعادة حساب متوسط تقييم السائق بعد الإضافة أو الحذف
CREATE OR REPLACE FUNCTION trg_fn_refresh_driver_rating() RETURNS TRIGGER AS $$
DECLARE
    v_row ratings%ROWTYPE;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_row := OLD;
    ELSE
        v_row := NEW;
    END IF;
    IF v_row.rater_type = 'passenger' THEN
        UPDATE drivers d
        SET rating_avg    = s.avg_value,
            total_ratings = s.cnt
        FROM (SELECT ROUND(AVG(rating_value)::NUMERIC, 2) AS avg_value, COUNT(*)::INT AS cnt
              FROM ratings
              WHERE rated_user_id = v_row.rated_user_id AND rater_type = 'passenger') s
        WHERE d.user_id = v_row.rated_user_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ratings_refresh_driver
    AFTER INSERT OR DELETE ON ratings FOR EACH ROW EXECUTE FUNCTION trg_fn_refresh_driver_rating();

-- 8.9 المُبلِّغ يجب أن يكون طرفاً في الرحلة (شكاوى / مفقودات / SOS) ---------------
-- TG_ARGV[0] = اسم عمود المستخدم، TG_ARGV[1] = 'active' لاشتراط أن تكون الرحلة نشطة
CREATE OR REPLACE FUNCTION trg_fn_require_ride_party() RETURNS TRIGGER AS $$
DECLARE
    v_user_id BIGINT := (to_jsonb(NEW) ->> TG_ARGV[0])::BIGINT;
    v_ride    rides%ROWTYPE;
BEGIN
    IF NEW.ride_id IS NULL THEN
        RETURN NEW;  -- شكوى عامة غير مرتبطة برحلة
    END IF;

    SELECT * INTO v_ride FROM rides WHERE ride_id = NEW.ride_id;
    IF v_user_id NOT IN (v_ride.passenger_id, v_ride.driver_id) THEN
        RAISE EXCEPTION 'المستخدم % ليس طرفاً في الرحلة %', v_user_id, NEW.ride_id;
    END IF;

    IF TG_NARGS > 1 AND TG_ARGV[1] = 'active'
       AND v_ride.ride_status NOT IN ('accepted', 'arriving', 'in_progress') THEN
        RAISE EXCEPTION 'لا يمكن إرسال نداء استغاثة لرحلة غير نشطة (الرحلة %)', NEW.ride_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_complaints_party
    BEFORE INSERT ON complaints FOR EACH ROW EXECUTE FUNCTION trg_fn_require_ride_party('user_id');
CREATE TRIGGER trg_lost_items_party
    BEFORE INSERT ON lost_items FOR EACH ROW EXECUTE FUNCTION trg_fn_require_ride_party('reported_by');
CREATE TRIGGER trg_sos_party
    BEFORE INSERT ON sos_alerts FOR EACH ROW EXECUTE FUNCTION trg_fn_require_ride_party('triggered_by', 'active');

-- 8.10 استبدال نقاط الولاء (عملية ذرية داخل معاملة) --------------------------------
CREATE OR REPLACE FUNCTION fn_redeem_reward(p_passenger_id BIGINT, p_reward_id BIGINT)
RETURNS BIGINT AS $$
DECLARE
    v_reward   loyalty_rewards%ROWTYPE;
    v_balance  INT;
    v_tx_id    BIGINT;
BEGIN
    SELECT * INTO v_reward FROM loyalty_rewards WHERE reward_id = p_reward_id AND is_active;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'المكافأة % غير متاحة', p_reward_id;
    END IF;

    -- FOR UPDATE: يمنع استبدالين متزامنين من نفس الرصيد
    SELECT loyalty_points_balance INTO v_balance FROM passengers WHERE user_id = p_passenger_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'الراكب % غير موجود', p_passenger_id;
    END IF;
    IF v_balance < v_reward.points_required THEN
        RAISE EXCEPTION 'رصيد النقاط غير كافٍ: المتاح % والمطلوب %', v_balance, v_reward.points_required;
    END IF;

    UPDATE passengers
    SET loyalty_points_balance = loyalty_points_balance - v_reward.points_required
    WHERE user_id = p_passenger_id
    RETURNING loyalty_points_balance INTO v_balance;

    INSERT INTO loyalty_transactions (passenger_id, reward_id, transaction_type, points, balance_after, description)
    VALUES (p_passenger_id, p_reward_id, 'redeemed', -v_reward.points_required, v_balance,
            'استبدال: ' || v_reward.title)
    RETURNING transaction_id INTO v_tx_id;

    RETURN v_tx_id;
END;
$$ LANGUAGE plpgsql;

-- 8.11 العروض (Views) ---------------------------------------------------------------
CREATE VIEW vw_user_permissions AS
SELECT DISTINCT ur.user_id, r.role_code, p.permission_key, p.scope
FROM user_roles ur
JOIN roles r             ON r.role_id = ur.role_id
JOIN role_permissions rp ON rp.role_id = ur.role_id
JOIN permissions p       ON p.permission_id = rp.permission_id;

CREATE VIEW vw_admin_dashboard_kpis AS
SELECT
    (SELECT COUNT(*) FROM passengers)                                                  AS total_passengers,
    (SELECT COUNT(*) FROM drivers WHERE approval_status = 'approved')                  AS approved_drivers,
    (SELECT COUNT(*) FROM drivers WHERE approval_status = 'pending')                   AS pending_drivers,
    (SELECT COUNT(*) FROM drivers WHERE availability_status = 'online')                AS online_drivers,
    (SELECT COUNT(*) FROM rides WHERE ride_status IN ('accepted','arriving','in_progress')) AS active_rides,
    (SELECT COUNT(*) FROM rides WHERE ride_status = 'completed')                       AS completed_rides,
    (SELECT COALESCE(SUM(final_fare), 0) FROM rides WHERE ride_status = 'completed')   AS total_fares_yer,
    (SELECT COUNT(*) FROM complaints WHERE status IN ('open','under_review'))          AS open_complaints,
    (SELECT COUNT(*) FROM lost_items WHERE status IN ('reported','driver_contacted'))  AS open_lost_items,
    (SELECT COUNT(*) FROM sos_alerts WHERE status = 'active')                          AS active_sos;

-- ============================================================================
-- 9) البيانات التأسيسية والتجريبية (وهمية — للاختبار فقط)
-- ============================================================================

-- 9.1 الأدوار ----------------------------------------------------------------------
INSERT INTO roles (role_code, role_name, description, is_system) VALUES
('super_admin',     'المدير العام',     'التحكم الكامل في لوحة الإدارة',                 TRUE),
('users_manager',   'مدير المستخدمين',  'عرض وإضافة وتعديل وتعليق الحسابات',             TRUE),
('drivers_manager', 'مدير السائقين',    'مراجعة السائقين والوثائق والمركبات واعتمادهم',  TRUE),
('rides_manager',   'مدير الرحلات',     'متابعة الرحلات والشكاوى والمفقودات والاستغاثات', TRUE),
('reports_viewer',  'مدير التقارير',    'عرض التقارير والإحصائيات فقط',                  TRUE),
('passenger',       'راكب',             'مستخدم تطبيق الراكب',                           TRUE),
('driver',          'سائق',             'مستخدم تطبيق السائق',                           TRUE);

-- 9.2 الصلاحيات ---------------------------------------------------------------------
INSERT INTO permissions (permission_key, permission_name, module, scope) VALUES
-- لوحة الإدارة
('dashboard.access',      'الدخول إلى لوحة الإدارة',          'dashboard',     'admin'),
('users.view',            'عرض المستخدمين',                  'users',         'admin'),
('users.create',          'إضافة مستخدم',                    'users',         'admin'),
('users.update',          'تعديل بيانات مستخدم',             'users',         'admin'),
('users.suspend',         'تعليق/إيقاف حساب',                'users',         'admin'),
('users.delete',          'حذف مستخدم',                      'users',         'admin'),
('roles.manage',          'إدارة الأدوار والصلاحيات',          'roles',         'admin'),
('drivers.view',          'عرض السائقين',                    'drivers',       'admin'),
('drivers.approve',       'اعتماد السائقين',                 'drivers',       'admin'),
('drivers.suspend',       'إيقاف السائقين',                  'drivers',       'admin'),
('documents.review',      'مراجعة الوثائق',                  'drivers',       'admin'),
('vehicles.manage',       'إدارة المركبات',                  'drivers',       'admin'),
('rides.view',            'عرض الرحلات',                     'rides',         'admin'),
('rides.manage',          'إدارة الرحلات وإلغاؤها',           'rides',         'admin'),
('rides.track',           'مشاهدة مواقع الرحلات',             'rides',         'admin'),
('complaints.manage',     'إدارة الشكاوى',                   'complaints',    'admin'),
('lost_items.manage',     'إدارة المفقودات',                 'lost_items',    'admin'),
('sos.manage',            'متابعة نداءات الاستغاثة',          'sos',           'admin'),
('loyalty.manage',        'إدارة نقاط الولاء والمكافآت',      'loyalty',       'admin'),
('notifications.send',    'إرسال الإشعارات',                 'notifications', 'admin'),
('pricing.manage',        'إدارة التسعير',                   'pricing',       'admin'),
('reports.view',          'عرض التقارير والإحصائيات',         'reports',       'admin'),
('settings.manage',       'إدارة إعدادات النظام',             'settings',      'admin'),
('audit_logs.view',       'عرض سجل العمليات الإدارية',        'audit',         'admin'),
-- تطبيق الراكب
('passenger.rides.request',   'طلب رحلة',                     'rides',      'passenger'),
('passenger.rides.cancel',    'إلغاء رحلته',                  'rides',      'passenger'),
('passenger.ratings.create',  'تقييم السائق',                 'ratings',    'passenger'),
('passenger.complaints.create','تقديم شكوى',                  'complaints', 'passenger'),
('passenger.lost_items.report','الإبلاغ عن مفقود',            'lost_items', 'passenger'),
('passenger.sos.trigger',     'إرسال استغاثة',                'sos',        'passenger'),
('passenger.loyalty.redeem',  'استبدال نقاط الولاء',           'loyalty',    'passenger'),
-- تطبيق السائق
('driver.availability.update','تغيير حالة التوفر',            'drivers',    'driver'),
('driver.rides.accept',       'قبول/رفض الطلبات',             'rides',      'driver'),
('driver.rides.update_status','تحديث حالة رحلاته',            'rides',      'driver'),
('driver.location.update',    'تحديث موقعه',                  'tracking',   'driver'),
('driver.vehicles.manage',    'إدارة مركباته',                'vehicles',   'driver'),
('driver.documents.upload',   'رفع الوثائق',                  'documents',  'driver'),
('driver.ratings.create',     'تقييم الراكب',                 'ratings',    'driver'),
('driver.complaints.create',  'تقديم شكوى',                   'complaints', 'driver'),
('driver.lost_items.respond', 'متابعة بلاغات المفقودات',       'lost_items', 'driver'),
('driver.sos.trigger',        'إرسال استغاثة',                'sos',        'driver');

-- 9.3 ربط الأدوار بالصلاحيات ---------------------------------------------------------
-- المدير العام: كل صلاحيات الإدارة
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id FROM roles r CROSS JOIN permissions p
WHERE r.role_code = 'super_admin' AND p.scope = 'admin';

-- الأدوار الإدارية الأخرى + الراكب + السائق
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM (VALUES
    ('users_manager',   ARRAY['dashboard.access','users.view','users.create','users.update','users.suspend']),
    ('drivers_manager', ARRAY['dashboard.access','drivers.view','drivers.approve','drivers.suspend',
                              'documents.review','vehicles.manage','users.view']),
    ('rides_manager',   ARRAY['dashboard.access','rides.view','rides.manage','rides.track',
                              'complaints.manage','lost_items.manage','sos.manage','notifications.send']),
    ('reports_viewer',  ARRAY['dashboard.access','reports.view'])
) AS m(role_code, keys)
JOIN roles r       ON r.role_code = m.role_code
JOIN permissions p ON p.permission_key = ANY (m.keys);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id FROM roles r JOIN permissions p ON p.scope::TEXT = r.role_code
WHERE r.role_code IN ('passenger', 'driver');

-- 9.4 إعدادات النظام (قبل الرحلات لأن مشغل النقاط يقرأ منها) -------------------------
INSERT INTO system_settings (setting_key, setting_value, description) VALUES
('app_name',                     'مساري - Masari', 'الاسم الرسمي للنظام'),
('max_search_radius_km',         '5',              'أقصى نطاق للبحث عن سائقين متاحين (كم)'),
('ride_request_timeout_minutes', '5',              'مدة صلاحية طلب الرحلة قبل انتهائه'),
('free_cancellation_minutes',    '5',              'مهلة الإلغاء المجاني بعد قبول السائق'),
('loyalty_points_per_100_yer',   '1',              'نقاط الولاء المكتسبة لكل 100 ريال'),
('location_update_seconds',      '5',              'الفاصل الزمني لإرسال موقع السائق');

-- 9.5 المستخدمون: كلمة المرور لكل الحسابات التجريبية = Password@123
-- crypt(..., gen_salt('bf', 10)) يولّد Bcrypt Hash حقيقياً متوافقاً مع bcrypt / bcryptjs في Node.js
INSERT INTO users (full_name, phone, email, password_hash, status, phone_verified_at) VALUES
('أحمد عبد الرحمن الحبيشي', '770000001', 'admin@masari.ye',   crypt('Password@123', gen_salt('bf', 10)), 'active', now()),
('نبيل سعيد العودي',        '770000002', 'reports@masari.ye', crypt('Password@123', gen_salt('bf', 10)), 'active', now()),
('محمد عبد الله السريحي',    '771111111', 'driver1@masari.ye', crypt('Password@123', gen_salt('bf', 10)), 'active', now()),
('طارق علي الغرباني',       '772222222', 'driver2@masari.ye', crypt('Password@123', gen_salt('bf', 10)), 'active', now()),
('سارة إبراهيم القاضي',     '773333333', 'sara@example.com',  crypt('Password@123', gen_salt('bf', 10)), 'active', now()),
('خالد منصور البرح',        '774444444', 'khaled@example.com',crypt('Password@123', gen_salt('bf', 10)), 'active', now());

INSERT INTO user_roles (user_id, role_id)
SELECT u.user_id, r.role_id
FROM (VALUES
    ('admin@masari.ye',   'super_admin'),
    ('reports@masari.ye', 'reports_viewer'),
    ('driver1@masari.ye', 'driver'),
    ('driver2@masari.ye', 'driver'),
    ('sara@example.com',  'passenger'),
    ('khaled@example.com','passenger')
) AS m(email, role_code)
JOIN users u ON u.email = m.email
JOIN roles r ON r.role_code = m.role_code;

INSERT INTO passengers (user_id, emergency_contact_name, emergency_contact_phone)
SELECT user_id, c.name, c.phone FROM users u
JOIN (VALUES ('sara@example.com',   'إبراهيم القاضي (الوالد)', '773000000'),
             ('khaled@example.com', 'أمين البرح (أخ)',         '774000000')) AS c(email, name, phone)
  ON u.email = c.email;

INSERT INTO drivers (user_id, license_number, license_expiry, approval_status, availability_status, approved_by, approved_at)
SELECT u.user_id, d.lic, d.exp::DATE, 'approved', 'online',
       (SELECT user_id FROM users WHERE email = 'admin@masari.ye'), now()
FROM users u
JOIN (VALUES ('driver1@masari.ye', 'DL-IBB-2022-9981', '2027-05-15'),
             ('driver2@masari.ye', 'DL-IBB-2023-4120', '2028-08-20')) AS d(email, lic, exp)
  ON u.email = d.email;

-- 9.6 الفئات والتسعير والمركبات --------------------------------------------------
INSERT INTO vehicle_categories (category_code, category_name, description, max_capacity) VALUES
('economy', 'اقتصادي', 'سيارات صالون عادية', 4),
('comfort', 'مريح',    'سيارات حديثة ومكيفة', 4),
('family',  'عائلي',   'سيارات عائلية حتى 7 ركاب', 7);

INSERT INTO pricing_rules (category_id, base_fare, price_per_km, price_per_minute, minimum_fare, created_by)
SELECT c.category_id, p.base, p.km, p.min, p.minimum, (SELECT user_id FROM users WHERE email = 'admin@masari.ye')
FROM vehicle_categories c
JOIN (VALUES ('economy',  500, 200, 20,  700),
             ('comfort',  800, 300, 30, 1000),
             ('family',  1200, 450, 40, 1500)) AS p(code, base, km, min, minimum)
  ON c.category_code = p.code;

INSERT INTO vehicles (driver_id, category_id, plate_number, make, model, manufacture_year, color, capacity, status)
SELECT u.user_id, c.category_id, v.plate, v.make, v.model, v.yr, v.color, 4, 'active'
FROM (VALUES ('driver1@masari.ye', 'economy', 'إب-12-45890', 'Toyota',  'Corolla', 2018, 'أبيض'),
             ('driver2@masari.ye', 'comfort', 'إب-12-98432', 'Hyundai', 'Elantra', 2020, 'فضي')) AS v(email, cat, plate, make, model, yr, color)
JOIN users u              ON u.email = v.email
JOIN vehicle_categories c ON c.category_code = v.cat;

INSERT INTO driver_documents (driver_id, vehicle_id, document_type, document_number, file_url,
                              verification_status, verified_by, verified_at, expiry_date)
SELECT d.user_id, v.vehicle_id, x.doc_type::document_type_enum, x.num, x.url, 'approved',
       (SELECT user_id FROM users WHERE email = 'admin@masari.ye'), now(), x.exp::DATE
FROM (VALUES
    ('driver1@masari.ye', FALSE, 'driving_license',  'DL-IBB-2022-9981', 'https://storage.masari.ye/docs/d1_license.jpg', '2027-05-15'),
    ('driver1@masari.ye', TRUE,  'car_registration', 'REG-12-45890',     'https://storage.masari.ye/docs/d1_car.jpg',     '2027-12-31'),
    ('driver2@masari.ye', FALSE, 'driving_license',  'DL-IBB-2023-4120', 'https://storage.masari.ye/docs/d2_license.jpg', '2028-08-20'),
    ('driver2@masari.ye', TRUE,  'car_registration', 'REG-12-98432',     'https://storage.masari.ye/docs/d2_car.jpg',     '2027-12-31')
) AS x(email, is_vehicle_doc, doc_type, num, url, exp)
JOIN users u   ON u.email = x.email
JOIN drivers d ON d.user_id = u.user_id
LEFT JOIN vehicles v ON v.driver_id = d.user_id AND x.is_vehicle_doc;

-- 9.7 مواقع مرجعية في مدينة إب -----------------------------------------------------
INSERT INTO locations (title, address_text, latitude, longitude) VALUES
('جولة العدين',          'وسط مدينة إب - جولة العدين',        13.9782000, 44.1842000),
('جامعة إب',             'الشارع العام - بوابة الجامعة',       13.9895000, 44.1704000),
('مستشفى الثورة العام',   'إب - طلعة الثورة',                  13.9721000, 44.1783000),
('المعاين',              'مدخل مدينة إب الجنوبي - المعاين',    13.9450000, 44.1920000);

INSERT INTO driver_realtime_locations (driver_id, current_latitude, current_longitude, heading)
SELECT user_id, l.lat, l.lng, l.hd FROM users u
JOIN (VALUES ('driver1@masari.ye', 13.9790000, 44.1835000, 90.0),
             ('driver2@masari.ye', 13.9850000, 44.1750000, 180.0)) AS l(email, lat, lng, hd)
  ON u.email = l.email;

-- 9.8 دورة حياة رحلتين كاملتين (تختبر المشغلات فعلياً) ---------------------------
-- الطلب (1): سارة — من جامعة إب إلى جولة العدين — اقتصادي
INSERT INTO ride_requests (passenger_id, category_id, pricing_id, pickup_location_id, pickup_address,
                           pickup_latitude, pickup_longitude, dropoff_location_id, dropoff_address,
                           dropoff_latitude, dropoff_longitude, estimated_distance_km,
                           estimated_duration_minutes, estimated_fare)
SELECT u.user_id, c.category_id, pr.pricing_id,
       (SELECT location_id FROM locations WHERE title = 'جامعة إب'), 'جامعة إب - بوابة كلية الهندسة', 13.9895, 44.1704,
       (SELECT location_id FROM locations WHERE title = 'جولة العدين'), 'جولة العدين', 13.9782, 44.1842,
       4.50, 12, fn_calculate_fare(pr.pricing_id, 4.50, 12)
FROM users u, vehicle_categories c
JOIN pricing_rules pr ON pr.category_id = c.category_id AND pr.is_active
WHERE u.email = 'sara@example.com' AND c.category_code = 'economy';

-- الطلب (2): خالد — من شارع الثلاثين إلى مستشفى الثورة — مريح
INSERT INTO ride_requests (passenger_id, category_id, pricing_id, pickup_address, pickup_latitude, pickup_longitude,
                           dropoff_location_id, dropoff_address, dropoff_latitude, dropoff_longitude,
                           estimated_distance_km, estimated_duration_minutes, estimated_fare)
SELECT u.user_id, c.category_id, pr.pricing_id, 'شارع الثلاثين - مقابل بنك الكريمي', 13.9810, 44.1750,
       (SELECT location_id FROM locations WHERE title = 'مستشفى الثورة العام'), 'مستشفى الثورة العام', 13.9721, 44.1783,
       3.20, 9, fn_calculate_fare(pr.pricing_id, 3.20, 9)
FROM users u, vehicle_categories c
JOIN pricing_rules pr ON pr.category_id = c.category_id AND pr.is_active
WHERE u.email = 'khaled@example.com' AND c.category_code = 'comfort';

-- قبول السائقين للطلبين (passenger_id يُملأ تلقائياً من الطلب)
INSERT INTO rides (request_id, driver_id, vehicle_id, passenger_id)
SELECT rq.request_id, d.user_id, v.vehicle_id, rq.passenger_id
FROM ride_requests rq
JOIN users pu ON pu.user_id = rq.passenger_id
JOIN users du ON du.email = CASE pu.email WHEN 'sara@example.com' THEN 'driver1@masari.ye' ELSE 'driver2@masari.ye' END
JOIN drivers d  ON d.user_id = du.user_id
JOIN vehicles v ON v.driver_id = d.user_id;

-- الرحلة (1): وصول ← بدء ← اكتمال (الأجرة تُحسب تلقائياً من التسعيرة)
UPDATE rides SET ride_status = 'arriving'
WHERE passenger_id = (SELECT user_id FROM users WHERE email = 'sara@example.com');
UPDATE rides SET ride_status = 'in_progress'
WHERE passenger_id = (SELECT user_id FROM users WHERE email = 'sara@example.com');
UPDATE rides SET ride_status = 'completed', actual_distance_km = 4.60, actual_duration_minutes = 15
WHERE passenger_id = (SELECT user_id FROM users WHERE email = 'sara@example.com');

-- الرحلة (2): وصول ← بدء (تبقى نشطة)
UPDATE rides SET ride_status = 'arriving'
WHERE passenger_id = (SELECT user_id FROM users WHERE email = 'khaled@example.com');
UPDATE rides SET ride_status = 'in_progress'
WHERE passenger_id = (SELECT user_id FROM users WHERE email = 'khaled@example.com');

-- مسار الرحلة النشطة
INSERT INTO ride_tracking (ride_id, latitude, longitude, speed_kmh, heading)
SELECT r.ride_id, t.lat, t.lng, t.spd, t.hd
FROM rides r
CROSS JOIN (VALUES (13.9810, 44.1750, 25.5, 170.0),
                   (13.9775, 44.1765, 32.0, 175.0),
                   (13.9740, 44.1772, 28.0, 168.0)) AS t(lat, lng, spd, hd)
WHERE r.ride_status = 'in_progress';

-- 9.9 التقييمات والشكاوى والمفقودات والاستغاثة ---------------------------------------
-- rater_type و rated_user_id يُحددان تلقائياً من الرحلة
INSERT INTO ratings (ride_id, rater_id, rated_user_id, rater_type, rating_value, comment)
SELECT r.ride_id, r.passenger_id, r.driver_id, 'passenger', 5, 'سائق محترم والسيارة نظيفة'
FROM rides r WHERE r.ride_status = 'completed';
INSERT INTO ratings (ride_id, rater_id, rated_user_id, rater_type, rating_value, comment)
SELECT r.ride_id, r.driver_id, r.passenger_id, 'driver', 5, 'راكبة ملتزمة بالموعد'
FROM rides r WHERE r.ride_status = 'completed';

INSERT INTO complaints (ride_id, user_id, subject, description, status, admin_response, handled_by, resolved_at)
SELECT r.ride_id, r.passenger_id, 'تأخر بسيط في الوصول', 'تأخر السائق 5 دقائق بسبب الازدحام عند جولة العدين',
       'resolved', 'راجعنا سجل الحركة وتبيّن أن التأخير بسبب الازدحام. نشكر تفهمكم.',
       (SELECT user_id FROM users WHERE email = 'admin@masari.ye'), now()
FROM rides r WHERE r.ride_status = 'completed';

INSERT INTO lost_items (ride_id, reported_by, item_description, contact_phone, status)
SELECT r.ride_id, r.passenger_id, 'مظلة سوداء ومحفظة صغيرة في المقعد الخلفي', '773333333', 'driver_contacted'
FROM rides r WHERE r.ride_status = 'completed';

INSERT INTO sos_alerts (ride_id, triggered_by, latitude, longitude, status)
SELECT r.ride_id, r.passenger_id, 13.9740, 44.1772, 'active'
FROM rides r WHERE r.ride_status = 'in_progress';

-- 9.10 الولاء: المكافآت + استبدال تجريبي عبر الدالة الذرية ---------------------------
INSERT INTO loyalty_rewards (title, description, points_required, discount_amount) VALUES
('خصم 100 ريال',     'خصم 100 ريال على رحلتك القادمة',          10,  100),
('خصم 500 ريال',     'خصم 500 ريال على رحلتك القادمة',          50,  500),
('رحلة قصيرة مجانية', 'رحلة مجانية حتى 3 كم (بقيمة 1500 ريال)', 150, 1500);

SELECT fn_redeem_reward(
    (SELECT user_id FROM users WHERE email = 'sara@example.com'),
    (SELECT reward_id FROM loyalty_rewards WHERE points_required = 10)
);

-- 9.11 الإشعارات وأرقام الطوارئ وسجل التدقيق -----------------------------------------
INSERT INTO notifications (user_id, ride_id, title, message, notification_type)
SELECT r.passenger_id, r.ride_id, 'تم إنهاء الرحلة', 'شكراً لاستخدامك مساري، قيّم رحلتك الأخيرة', 'trip_update'
FROM rides r WHERE r.ride_status = 'completed';
INSERT INTO notifications (user_id, ride_id, title, message, notification_type)
SELECT r.passenger_id, r.ride_id, 'الرحلة جارية', 'كابتن طارق في الطريق إلى مستشفى الثورة', 'trip_update'
FROM rides r WHERE r.ride_status = 'in_progress';

-- تنبيه: تحقّق من أرقام الطوارئ الرسمية في محافظة إب قبل الإطلاق؛ القيم أدناه للاختبار.
INSERT INTO emergency_contacts (service_name, phone_number) VALUES
('شرطة النجدة',           '199'),
('المرور',                '194'),
('الإسعاف',               '191'),
('دعم مساري المباشر',     '770000000');

INSERT INTO admin_audit_logs (admin_id, action_type, target_table, target_id, new_data, ip_address)
SELECT (SELECT user_id FROM users WHERE email = 'admin@masari.ye'), 'APPROVE_DRIVER', 'drivers', d.user_id,
       jsonb_build_object('approval_status', 'approved'), '192.168.1.15'::INET
FROM drivers d;

COMMIT;

-- ============================================================================
-- النتيجة المتوقعة بعد التشغيل (للتحقق السريع):
--   SELECT * FROM vw_admin_dashboard_kpis;
--   → passengers 2 | approved_drivers 2 | online_drivers 1 | active_rides 1 | completed_rides 1
--     total_fares 1720.00 (500 + 4.6×200 + 15×20) | open_complaints 0 | open_lost_items 1 | active_sos 1
--   رصيد سارة: 17 نقطة مكتسبة − 10 مستبدلة = 7
-- ============================================================================
