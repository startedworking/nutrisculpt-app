import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";

const nonce = () => randomBytes(32).toString("base64url");
const hash = value => createHash("sha256").update(value).digest("hex");
const validNonce = value => typeof value === "string" && /^[a-zA-Z0-9_-]{43}$/.test(value);

function encryptionKey() {
  const key = process.env.ADMIN_TOTP_KEY;
  if (!/^[a-f0-9]{64}$/i.test(key || "") || key === process.env.ADMIN_SESSION_SECRET) {
    throw new Error("Authenticator key unavailable");
  }
  return Buffer.from(key, "hex");
}

function seal(value, purpose) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(purpose));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

function open(value, purpose) {
  const data = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(purpose));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

function authenticator(secret) {
  return new TOTP({ issuer: "NutriSculpt", label: "Admin", secret, digits: 6, period: 30, algorithm: "SHA1" });
}

function verifiedStep(secret, code) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const timestamp = Date.now();
  const delta = authenticator(secret).validate({ token: code, timestamp, window: 1 });
  return delta === null ? null : Math.floor(timestamp / 30000) + delta;
}

export function freshStep(owner, code) {
  const step = verifiedStep(open(owner.totp_secret, "active"), code);
  return step !== null && step > Number(owner.totp_step) ? step : null;
}

// A successful password check authorizes only this short-lived challenge.
// A new password check replaces the previous challenge for this single owner.
export async function challengeLogin(sql, owner) {
  encryptionKey();
  const challenge = nonce();
  const rows = await sql`
    UPDATE public.admin_account SET challenge_digest = ${hash(challenge)},
      challenge_until = now() + interval '5 minutes', challenge_attempts = 0
    WHERE singleton AND generation = ${owner.generation} AND totp_secret IS NOT NULL
    RETURNING generation`;
  return rows.length ? { status: 202, challenge } : { status: 401 };
}

export async function completeLogin(sql, challenge, code, sessionDigest) {
  if (!validNonce(challenge) || typeof code !== "string" || code.length > 64) return 400;
  const id = hash(challenge);
  const [owner] = await sql`
    UPDATE public.admin_account SET challenge_attempts = challenge_attempts + 1
    WHERE singleton AND challenge_digest = ${id} AND challenge_until > now()
      AND challenge_attempts < 5 AND totp_secret IS NOT NULL
    RETURNING generation, totp_secret, totp_step, recovery_hashes::text AS codes`;
  if (!owner) return 401;

  const normalized = code.replace(/[ -]/g, "").toLowerCase();
  const recovery = /^[0-9a-f]{32}$/.test(normalized) ? hash(normalized) : null;
  const step = recovery ? null : freshStep(owner, code);
  if (recovery ? !JSON.parse(owner.codes).includes(recovery) : step === null) return 403;

  // Consume the challenge and the proof in the same statement as session
  // issuance. Lost-phone recovery also revokes all previously issued sessions.
  const rows = await sql`
    WITH proof AS (SELECT ${step}::bigint AS step, ${recovery}::text AS backup),
    accepted AS (
      UPDATE public.admin_account a SET
        challenge_digest = NULL, challenge_until = NULL, last_login_at = now(),
        totp_step = coalesce(proof.step, a.totp_step),
        recovery_hashes = CASE WHEN proof.backup IS NULL THEN recovery_hashes ELSE recovery_hashes - proof.backup END,
        generation = generation + CASE WHEN proof.backup IS NULL THEN 0 ELSE 1 END
      FROM proof WHERE singleton AND generation = ${owner.generation}
        AND challenge_digest = ${id} AND challenge_until > now()
        AND (proof.step > a.totp_step OR a.recovery_hashes ? proof.backup)
      RETURNING generation
    ), prune AS (
      DELETE FROM public.admin_sessions WHERE generation < (SELECT generation FROM accepted)
        OR issued_at <= now() - interval '8 hours' OR last_seen_at <= now() - interval '30 minutes'
    )
    INSERT INTO public.admin_sessions (token_digest, generation, recovered_at)
    SELECT ${sessionDigest}, generation, CASE WHEN proof.backup IS NOT NULL THEN now() END
    FROM accepted CROSS JOIN proof RETURNING generation`;
  return rows.length ? 200 : 401;
}

// Called after password reauthentication. Replacing the device leaves the
// active secret intact until the new app has supplied a valid first code.
export async function beginFactorChange(sql, session, owner, body) {
  const enabled = owner.totp_secret !== null;
  const disabling = body.action === "disable";
  if ((body.action === "enable" && enabled) || (body.action !== "enable" && !enabled)) return { status: 409 };
  const step = enabled ? freshStep(owner, body.code) : null;
  if (disabling && step === null) return { status: 403 };
  if (disabling) return rotateFactor(sql, session, owner.generation, { step });

  const secret = new Secret({ size: 20 }).base32;
  const codes = Array.from({ length: 10 }, () => randomBytes(16).toString("hex"));
  const setup = nonce();
  const payload = seal(JSON.stringify({ secret, hashes: codes.map(hash) }), "setup:" + session);
  // Only a recent recovery login may replace a lost device without its OTP.
  const rows = await sql`
    WITH proof AS (SELECT ${step}::bigint AS step), authorized AS (
      UPDATE public.admin_account a SET totp_step = coalesce(proof.step, a.totp_step)
      FROM proof WHERE singleton AND generation = ${owner.generation}
        AND (a.totp_secret IS NULL OR proof.step > a.totp_step OR
          (proof.step IS NULL AND EXISTS (
            SELECT 1 FROM public.admin_sessions WHERE token_digest = ${session}
              AND generation = a.generation AND recovered_at > now() - interval '10 minutes'
          )))
      RETURNING generation
    )
    UPDATE public.admin_sessions s SET setup_digest = ${hash(setup)}, setup_payload = ${payload},
      setup_until = now() + interval '10 minutes', setup_attempts = 0
    FROM authorized WHERE s.generation = authorized.generation AND token_digest = ${session}
      AND issued_at > now() - interval '8 hours' AND last_seen_at > now() - interval '30 minutes'
    RETURNING s.generation`;
  if (!rows.length) return { status: 403 };
  return { status: 200, setup, uri: authenticator(secret).toString(), secret,
    codes: codes.map(code => code.match(/.{8}/g).join("-")) };
}

export async function finishFactorChange(sql, session, generation, body) {
  if (!validNonce(body.setup)) return { status: 400 };
  const id = hash(body.setup);
  if (body.action === "cancel") {
    await sql`UPDATE public.admin_sessions SET setup_payload = NULL, setup_digest = NULL, setup_until = NULL
      WHERE token_digest = ${session} AND generation = ${generation} AND setup_digest = ${id}`;
    return { status: 200 };
  }
  if (body.saved !== true) return { status: 400 };
  const [row] = await sql`
    UPDATE public.admin_sessions SET setup_attempts = setup_attempts + 1
    WHERE token_digest = ${session} AND generation = ${generation}
      AND setup_digest = ${id} AND setup_until > now() AND setup_attempts < 5
    RETURNING setup_payload`;
  if (!row) return { status: 409 };
  const { secret, hashes } = JSON.parse(open(row.setup_payload, "setup:" + session));
  const step = verifiedStep(secret, body.code);
  if (step === null) return { status: 403 };
  return rotateFactor(sql, session, generation, { id, step, encrypted: seal(secret, "active"), hashes });
}

async function rotateFactor(sql, session, generation, { id = null, step, encrypted = null, hashes = [] }) {
  const result = await sql`
    WITH input AS (SELECT ${id}::text AS setup, ${step}::bigint AS counter), rotated AS (
      UPDATE public.admin_account a SET generation = generation + 1, totp_secret = ${encrypted},
        totp_step = CASE WHEN input.setup IS NOT NULL THEN input.counter END,
        recovery_hashes = ${JSON.stringify(hashes)}::jsonb, challenge_digest = NULL, challenge_until = NULL
      FROM input WHERE singleton AND generation = ${generation}
        AND (input.setup IS NOT NULL OR a.totp_step < input.counter)
        AND EXISTS (
          SELECT 1 FROM public.admin_sessions s WHERE token_digest = ${session}
            AND s.generation = a.generation AND s.issued_at > now() - interval '8 hours'
            AND s.last_seen_at > now() - interval '30 minutes'
            AND (input.setup IS NULL OR (s.setup_digest = input.setup AND s.setup_until > now()))
          FOR UPDATE
        )
      RETURNING generation
    ), revoked AS (
      DELETE FROM public.admin_sessions WHERE generation < (SELECT generation FROM rotated)
    )
    SELECT generation FROM rotated`;
  return { status: result.length ? 200 : 409 };
}
