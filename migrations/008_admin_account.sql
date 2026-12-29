-- Apply once to an approved database in one transaction. No enquiry dependencies.
-- A missing owner row is an error. Never reinsert or reset the row on startup.
BEGIN;

CREATE TABLE public.admin_account (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  email text,
  password_hash text,
  generation bigint NOT NULL DEFAULT 1 CHECK (generation > 0),
  password_changed_at timestamptz,
  last_login_at timestamptz,
  CHECK ((email IS NULL AND password_hash IS NULL AND last_login_at IS NULL)
    OR (email IS NOT NULL AND length(email) BETWEEN 1 AND 254
        AND password_hash IS NOT NULL AND last_login_at IS NOT NULL))
);

INSERT INTO public.admin_account DEFAULT VALUES;

CREATE TABLE public.admin_sessions (
  token_digest text PRIMARY KEY,
  generation bigint NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.admin_attempts (
  action text PRIMARY KEY CHECK (action IN ('login', 'password')),
  started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0)
);

INSERT INTO public.admin_attempts (action) VALUES ('login'), ('password');
REVOKE ALL ON public.admin_account, public.admin_sessions, public.admin_attempts FROM PUBLIC;

COMMIT;
