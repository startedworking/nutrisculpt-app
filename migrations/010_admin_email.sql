-- After 008 and 009. The existing owner must verify the current address.
BEGIN;
ALTER TABLE public.admin_account
  ADD COLUMN email_verified_at timestamptz,
  ADD COLUMN pending_email text,
  ADD COLUMN current_proof text,
  ADD COLUMN next_proof text,
  ADD COLUMN email_until timestamptz,
  ADD COLUMN email_requested_at timestamptz,
  ADD COLUMN reset_digest text,
  ADD COLUMN reset_until timestamptz,
  ADD COLUMN reset_requested_at timestamptz,
  ADD COLUMN reset_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN failure_window timestamptz,
  ADD COLUMN failure_count integer NOT NULL DEFAULT 0,
  ADD COLUMN last_mail_error timestamptz,
  ADD COLUMN activity jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Any generation change invalidates pending links, including global logout,
-- factor changes and lost-phone recovery. Preserve delivery cooldowns.
CREATE FUNCTION public.clear_admin_proofs() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  NEW.pending_email := NULL;
  NEW.current_proof := NULL;
  NEW.next_proof := NULL;
  NEW.email_until := NULL;
  NEW.reset_digest := NULL;
  NEW.reset_until := NULL;
  NEW.reset_attempts := 0;
  RETURN NEW;
END;
$$;

CREATE TRIGGER invalidate_admin_proofs
BEFORE UPDATE OF generation ON public.admin_account
FOR EACH ROW WHEN (OLD.generation IS DISTINCT FROM NEW.generation)
EXECUTE FUNCTION public.clear_admin_proofs();
COMMIT;
