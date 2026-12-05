BEGIN;

CREATE TABLE IF NOT EXISTS driver_document_attachments (
    document_id BIGINT PRIMARY KEY REFERENCES driver_documents(document_id) ON DELETE CASCADE,
    content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'application/pdf')),
    content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 4194304)
);

COMMIT;
