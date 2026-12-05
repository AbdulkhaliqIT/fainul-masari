-- Existing databases: preserve coefficients for booked requests and persist surge.
-- Apply after schema.sql and 20261122_admin_operations.sql. Safe to re-run.
BEGIN;
ALTER TABLE pricing_rules ADD COLUMN IF NOT EXISTS surge_multiplier NUMERIC(6,2) NOT NULL DEFAULT 1
  CHECK (surge_multiplier >= 1);

CREATE OR REPLACE FUNCTION fn_calculate_fare(p_pricing_id BIGINT, p_distance_km NUMERIC, p_duration_min INT)
RETURNS NUMERIC(10,2) AS $$
  SELECT (GREATEST(pr.minimum_fare,
    pr.base_fare + pr.price_per_km * p_distance_km + pr.price_per_minute * COALESCE(p_duration_min,0)
  ) * pr.surge_multiplier)::NUMERIC(10,2)
  FROM pricing_rules pr WHERE pr.pricing_id = p_pricing_id;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION trg_fn_preserve_booked_pricing() RETURNS TRIGGER AS $$
BEGIN
  IF ROW(NEW.base_fare, NEW.price_per_km, NEW.price_per_minute, NEW.minimum_fare, NEW.surge_multiplier)
    IS DISTINCT FROM ROW(OLD.base_fare, OLD.price_per_km, OLD.price_per_minute, OLD.minimum_fare, OLD.surge_multiplier)
    AND EXISTS (SELECT 1 FROM ride_requests WHERE pricing_id = OLD.pricing_id) THEN
    RAISE EXCEPTION 'قاعدة تسعير مستخدمة؛ أنشئ قاعدة جديدة للطلبات الجديدة';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_preserve_booked_pricing ON pricing_rules;
CREATE TRIGGER trg_preserve_booked_pricing BEFORE UPDATE ON pricing_rules
FOR EACH ROW EXECUTE FUNCTION trg_fn_preserve_booked_pricing();
COMMIT;
