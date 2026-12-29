-- Apply once after 008, only on the approved target.
BEGIN;

ALTER TABLE public.admin_account
  ADD COLUMN totp_secret text,
  ADD COLUMN totp_step bigint,
  ADD COLUMN recovery_hashes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN challenge_digest text,
  ADD COLUMN challenge_until timestamptz,
  ADD COLUMN challenge_attempts integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT admin_factor_state CHECK (
    jsonb_typeof(recovery_hashes) = 'array' AND jsonb_array_length(recovery_hashes) <= 10
    AND ((totp_secret IS NULL AND totp_step IS NULL AND recovery_hashes = '[]'::jsonb)
      OR (totp_secret IS NOT NULL AND totp_step IS NOT NULL AND password_hash IS NOT NULL))
  );

ALTER TABLE public.admin_sessions
  ADD COLUMN recovered_at timestamptz,
  ADD COLUMN setup_digest text,
  ADD COLUMN setup_payload text,
  ADD COLUMN setup_until timestamptz,
  ADD COLUMN setup_attempts integer NOT NULL DEFAULT 0;

COMMIT;
