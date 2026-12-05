-- ترحيل إضافي غير هدّام لنسخة PostgreSQL الموجودة. يطبّق مرة أو أكثر بأمان.
BEGIN;
CREATE TABLE IF NOT EXISTS bus_routes (
  route_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  route_code VARCHAR(30) NOT NULL UNIQUE,
  route_name VARCHAR(150) NOT NULL,
  stops JSONB NOT NULL CHECK (jsonb_typeof(stops) = 'array' AND jsonb_array_length(stops) >= 2),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS driver_violations (
  violation_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  driver_id BIGINT NOT NULL REFERENCES drivers(user_id) ON DELETE RESTRICT,
  ride_id BIGINT REFERENCES rides(ride_id) ON DELETE RESTRICT,
  complaint_id BIGINT REFERENCES complaints(complaint_id) ON DELETE RESTRICT,
  description TEXT NOT NULL CHECK (length(trim(description)) >= 10),
  status VARCHAR(20) NOT NULL DEFAULT 'recorded'
    CHECK (status IN ('recorded','confirmed','dismissed')),
  recorded_by BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  reviewed_by BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS driver_penalties (
  penalty_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  violation_id BIGINT NOT NULL UNIQUE REFERENCES driver_violations(violation_id) ON DELETE RESTRICT,
  driver_id BIGINT NOT NULL REFERENCES drivers(user_id) ON DELETE RESTRICT,
  penalty_type VARCHAR(20) NOT NULL CHECK (penalty_type IN ('warning','suspension')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) >= 10),
  issued_by BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO permissions (permission_key, permission_name, module, scope, description)
VALUES ('bus_routes.manage', 'إدارة خطوط الباص', 'rides', 'admin', 'إدارة المسارات ومحطات التوقف'),
       ('violations.manage', 'إدارة المخالفات والعقوبات', 'drivers', 'admin', 'توثيق المخالفة واتخاذ إجراء')
ON CONFLICT (permission_key) DO NOTHING;
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id FROM roles r CROSS JOIN permissions p
WHERE r.role_code = 'super_admin' AND p.permission_key IN ('bus_routes.manage', 'violations.manage')
ON CONFLICT DO NOTHING;
COMMIT;
