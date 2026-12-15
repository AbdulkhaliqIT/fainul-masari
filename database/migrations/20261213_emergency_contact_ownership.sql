BEGIN;

ALTER TABLE emergency_contacts
    ADD COLUMN owner_user_id BIGINT REFERENCES users(user_id) ON DELETE CASCADE,
    ADD COLUMN relationship TEXT,
    ADD COLUMN is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN is_public BOOLEAN NOT NULL DEFAULT FALSE;

-- Only the original directory entries have a known public purpose. Earlier
-- releases kept personal ownership in process memory, so preserve unclassified
-- rows for reconciliation without publishing their phone numbers.
UPDATE emergency_contacts
SET is_public = TRUE
WHERE city = 'Ibb'
  AND (service_name, phone_number) IN (
    ('شرطة النجدة', '199'),
    ('المرور', '194'),
    ('الإسعاف', '191'),
    ('دعم مساري المباشر', '770000000')
  );

ALTER TABLE emergency_contacts DROP CONSTRAINT uq_emergency_service_city;
CREATE UNIQUE INDEX ux_emergency_public_name
    ON emergency_contacts (service_name, city) WHERE is_public;
CREATE UNIQUE INDEX ux_emergency_personal_name
    ON emergency_contacts (owner_user_id, service_name, city) WHERE owner_user_id IS NOT NULL;
CREATE UNIQUE INDEX ux_emergency_primary_per_owner
    ON emergency_contacts (owner_user_id) WHERE is_primary;

COMMIT;
