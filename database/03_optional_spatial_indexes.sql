-- =============================================================================
-- المرحلة الأولى (اختياري): الفهارس المكانية (Spatial Indexes)
-- الملف: database/03_optional_spatial_indexes.sql
--
-- ⚠ يعمل مع MySQL 8.0.13+ فقط (دوال SRID غير مدعومة في MariaDB 10.4).
--    التطبيق-phase-2 يبقى يستخدم حقول current_lat / current_lng الرقمية كالمصدر
--    الرسمي للبيانات، وتُستخدم الأعمدة المولَّدة (GENERATED) للبحث المكاني السريع.
--
-- الفائدة:
--   • استعلام «أقرب 5 سائقين متاحين» في أقل من مللي ثانية بدل مسح كل الجدول.
--   • تطبيق الفلاتر المكانية على محطات التوقف لاختيار أقرب محطة للصعود/النزول.
-- =============================================================================

USE masari_db;

-- -----------------------------------------------------------------------------
-- 1) نقطة موقع السائق (سلسلة WGS84) + فهرس مكاني
--    ملاحظة: POINT(x = خط الطول lng، y = خط العرض lat)
-- -----------------------------------------------------------------------------
ALTER TABLE drivers
    ADD COLUMN current_location POINT
        GENERATED ALWAYS AS (ST_SRID(POINT(COALESCE(current_lng, 0), COALESCE(current_lat, 0)), 4326)) STORED NOT NULL,
    ADD SPATIAL INDEX spx_drivers_current_location (current_location);

-- -----------------------------------------------------------------------------
-- 2) نقطة موقع محطة التوقف + فهرس مكاني
-- -----------------------------------------------------------------------------
ALTER TABLE bus_route_stops
    ADD COLUMN stop_location POINT
        GENERATED ALWAYS AS (ST_SRID(POINT(stop_lng, stop_lat), 4326)) STORED NOT NULL,
    ADD SPATIAL INDEX spx_stops_location (stop_location);

-- -----------------------------------------------------------------------------
-- 3) اختبار: أقرب السائقين المتاحين حول نقطة (جولة العدين - إب)
--    النتيجة المتوقعة: السائق رقم 1 بمسافة أقل من 200 متر
-- -----------------------------------------------------------------------------
SET @pickup_lng = 44.1765000;
SET @pickup_lat = 13.9668000;

SELECT
    d.driver_id,
    u.full_name,
    d.availability_status,
    ROUND(ST_Distance_Sphere(
        d.current_location,
        ST_SRID(POINT(@pickup_lng, @pickup_lat), 4326)
    )) AS distance_meters
FROM drivers d
JOIN users u ON u.user_id = d.user_id
WHERE d.availability_status = 'available'
  AND ST_Distance_Sphere(
        d.current_location,
        ST_SRID(POINT(@pickup_lng, @pickup_lat), 4326)
      ) <= 5000
ORDER BY distance_meters ASC;

-- -----------------------------------------------------------------------------
-- 4) اختبار: أقرب محطة صعود على الخط الدائري (route_id = 1)
-- -----------------------------------------------------------------------------
SELECT
    s.stop_id,
    s.stop_name,
    s.stop_order,
    ROUND(ST_Distance_Sphere(
        s.stop_location,
        ST_SRID(POINT(@pickup_lng, @pickup_lat), 4326)
    )) AS distance_meters
FROM bus_route_stops s
WHERE s.route_id = 1
ORDER BY distance_meters ASC;

-- =============================================================================
-- ملاحظة: لإعادة التراجع عن هذه الخطوة:
--   ALTER TABLE bus_route_stops DROP INDEX spx_stops_location, DROP COLUMN stop_location;
--   ALTER TABLE drivers DROP INDEX spx_drivers_current_location, DROP COLUMN current_location;
-- =============================================================================
