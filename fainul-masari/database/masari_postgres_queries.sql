-- ============================================================================
-- أمثلة الاستعلامات العملية لنظام «مساري» (Masari Practical SQL Queries) — الإصدار v2
-- متوافقة 100% مع مخطط PostgreSQL v2 المحدث (نظام RBAC والقيود المركبة)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. تسجيل راكب جديد بنظام الصلاحيات (معاملة ذرية تضمن اتساق الدور مع الملف)
-- ----------------------------------------------------------------------------
BEGIN;

INSERT INTO users (full_name, phone, email, password_hash, status)
VALUES ('عمر علي الحميري', '775555555', 'omar@example.com', crypt('Password@123', gen_salt('bf', 10)), 'active')
RETURNING user_id;
-- نفرض أن user_id العائد = 7

INSERT INTO user_roles (user_id, role_id)
VALUES (7, (SELECT role_id FROM roles WHERE role_code = 'passenger'));

INSERT INTO passengers (user_id, emergency_contact_name, emergency_contact_phone)
VALUES (7, 'علي الحميري (الوالد)', '775000000');

COMMIT;


-- ----------------------------------------------------------------------------
-- 2. التحقق من صلاحيات المستخدم في الـ Backend (Express RBAC Middleware)
-- ----------------------------------------------------------------------------
-- هل يمتلك المدير صلاحية اعتماد السائقين؟
SELECT fn_user_has_permission(
    (SELECT user_id FROM users WHERE email = 'admin@masari.ye'),
    'drivers.approve'
) AS can_approve_drivers;

-- عرض كافة أدوار وصلاحيات مستخدم معين
SELECT u.full_name, r.role_code, r.role_name, p.permission_key, p.permission_name
FROM users u
JOIN user_roles ur       ON ur.user_id = u.user_id
JOIN roles r             ON r.role_id = ur.role_id
JOIN role_permissions rp ON rp.role_id = r.role_id
JOIN permissions p       ON p.permission_id = rp.permission_id
WHERE u.email = 'admin@masari.ye';


-- ----------------------------------------------------------------------------
-- 3. البحث عن مستخدم بالهاتف أو البريد مع عرض تفاصيل دوره وملفه
-- ----------------------------------------------------------------------------
SELECT 
    u.user_id,
    u.full_name,
    u.phone,
    u.email,
    u.status,
    STRING_AGG(r.role_code, ', ') AS roles,
    p.loyalty_points_balance,
    p.total_completed_rides AS passenger_trips,
    d.approval_status AS driver_approval,
    d.availability_status AS driver_availability,
    d.rating_avg AS driver_rating
FROM users u
LEFT JOIN user_roles ur ON u.user_id = ur.user_id
LEFT JOIN roles r       ON r.role_id = ur.role_id
LEFT JOIN passengers p  ON u.user_id = p.user_id
LEFT JOIN drivers d     ON u.user_id = d.user_id
WHERE u.phone = '773333333' OR u.email = 'sara@example.com'
GROUP BY u.user_id, p.loyalty_points_balance, p.total_completed_rides, 
         d.approval_status, d.availability_status, d.rating_avg;


-- ----------------------------------------------------------------------------
-- 4. سجل رحلات راكب معين (Passenger Trip History)
-- ----------------------------------------------------------------------------
SELECT 
    r.ride_id,
    r.ride_status,
    req.pickup_address,
    req.dropoff_address,
    vc.category_name AS ride_category,
    r.accepted_at,
    r.started_at,
    r.completed_at,
    r.actual_distance_km,
    r.final_fare,
    r.payment_method,
    du.full_name AS driver_name,
    v.make || ' ' || v.model AS vehicle_model,
    v.plate_number,
    rat.rating_value AS passenger_rating,
    rat.comment AS passenger_review
FROM rides r
JOIN ride_requests req     ON r.request_id = req.request_id
JOIN vehicle_categories vc ON req.category_id = vc.category_id
JOIN users du              ON r.driver_id = du.user_id
JOIN vehicles v            ON r.vehicle_id = v.vehicle_id
LEFT JOIN ratings rat      ON r.ride_id = rat.ride_id AND rat.rater_type = 'passenger'
WHERE r.passenger_id = (SELECT user_id FROM users WHERE email = 'sara@example.com')
ORDER BY r.created_at DESC;


-- ----------------------------------------------------------------------------
-- 5. سجل رحلات سائق معين مع دخل كل رحلة وحالتها
-- ----------------------------------------------------------------------------
SELECT 
    r.ride_id,
    r.ride_status,
    req.pickup_address,
    req.dropoff_address,
    r.started_at,
    r.completed_at,
    r.actual_distance_km,
    r.final_fare,
    pu.full_name AS passenger_name,
    pu.phone AS passenger_phone
FROM rides r
JOIN ride_requests req ON r.request_id = req.request_id
JOIN users pu          ON r.passenger_id = pu.user_id
WHERE r.driver_id = (SELECT user_id FROM users WHERE email = 'driver1@masari.ye')
ORDER BY r.created_at DESC;


-- ----------------------------------------------------------------------------
-- 6. عرض الرحلات النشطة حالياً في النظام للمدير (Live Dispatch Monitoring)
-- ----------------------------------------------------------------------------
SELECT 
    r.ride_id,
    r.ride_status,
    pu.full_name AS passenger_name,
    pu.phone AS passenger_phone,
    du.full_name AS driver_name,
    du.phone AS driver_phone,
    v.plate_number,
    req.pickup_address,
    req.dropoff_address,
    req.estimated_fare,
    r.accepted_at,
    r.started_at,
    ROUND(EXTRACT(EPOCH FROM (now() - r.started_at)) / 60) AS duration_so_far_mins
FROM rides r
JOIN users pu          ON r.passenger_id = pu.user_id
JOIN users du          ON r.driver_id = du.user_id
JOIN vehicles v        ON r.vehicle_id = v.vehicle_id
JOIN ride_requests req ON r.request_id = req.request_id
WHERE r.ride_status IN ('accepted', 'arriving', 'in_progress');


-- ----------------------------------------------------------------------------
-- 7. دورة تحديث حالة الرحلة (Ride State Machine Transitions)
-- ----------------------------------------------------------------------------
-- أ) وصول السائق إلى موقع الراكب
UPDATE rides
SET ride_status = 'arriving'
WHERE ride_id = 2 AND ride_status = 'accepted';

-- ب) صعود الراكب وبدء التحرك
UPDATE rides
SET ride_status = 'in_progress'
WHERE ride_id = 2 AND ride_status = 'arriving';

-- ج) اكتمال الرحلة وحساب الأجرة تلقائياً من التسعيرة بواسطة المشغّل
UPDATE rides
SET ride_status = 'completed',
    actual_distance_km = 3.50,
    actual_duration_minutes = 11
WHERE ride_id = 2 AND ride_status = 'in_progress';


-- ----------------------------------------------------------------------------
-- 8. حفظ وتحديث موقع السائق اللحظي عبر هاتف السائق (Realtime Ping)
-- ----------------------------------------------------------------------------
INSERT INTO driver_realtime_locations (driver_id, current_latitude, current_longitude, heading, updated_at)
VALUES (
    (SELECT user_id FROM users WHERE email = 'driver1@masari.ye'),
    13.9805000, 44.1812000, 45.0, now()
)
ON CONFLICT (driver_id) DO UPDATE
SET current_latitude  = EXCLUDED.current_latitude,
    current_longitude = EXCLUDED.current_longitude,
    heading           = EXCLUDED.heading,
    updated_at        = now();


-- ----------------------------------------------------------------------------
-- 9. عرض تقييمات السائق وحساب معدله
-- ----------------------------------------------------------------------------
SELECT 
    rat.rating_id,
    rat.rating_value,
    rat.comment,
    rat.created_at,
    pu.full_name AS passenger_name
FROM ratings rat
JOIN users pu ON rat.rater_id = pu.user_id
WHERE rat.rated_user_id = (SELECT user_id FROM users WHERE email = 'driver1@masari.ye')
  AND rat.rater_type = 'passenger'
ORDER BY rat.created_at DESC;


-- ----------------------------------------------------------------------------
-- 10. استعلام رصيد نقاط الولاء وسجل حركات الراكب
-- ----------------------------------------------------------------------------
SELECT 
    p.user_id,
    u.full_name,
    p.loyalty_points_balance AS current_balance,
    p.total_completed_rides,
    lt.transaction_type,
    lt.points,
    lt.balance_after,
    lt.description,
    lt.created_at
FROM passengers p
JOIN users u ON p.user_id = u.user_id
LEFT JOIN loyalty_transactions lt ON p.user_id = lt.passenger_id
WHERE u.email = 'sara@example.com'
ORDER BY lt.created_at DESC;


-- ----------------------------------------------------------------------------
-- 11. لوحة تحكم المدير الشاملة (Admin Dashboard KPIs View)
-- ----------------------------------------------------------------------------
SELECT * FROM vw_admin_dashboard_kpis;
