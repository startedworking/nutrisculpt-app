-- Additive and independent of ordinary enquiry writes.
CREATE TABLE IF NOT EXISTS enquiry_snapshot_attachments (
  enquiry_id TEXT PRIMARY KEY REFERENCES enquiries(id) ON DELETE CASCADE,
  attachment JSONB NOT NULL,
  CONSTRAINT enquiry_snapshot_attachment_v1 CHECK (
    jsonb_typeof(attachment) = 'object'
    AND attachment @> '{"version":1,"acknowledged":true}'::jsonb
    AND octet_length(attachment::text) <= 1024
  )
);
