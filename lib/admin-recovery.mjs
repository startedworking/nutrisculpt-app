import { createHash, randomBytes } from "node:crypto";
import { getSql } from "./db.js";
import { digest, encode, matches, reserve, validNewPassword } from "./admin-account.mjs";
import { freshStep } from "./admin-authenticator.mjs";
import { mailAvailable, sendLink, validMailbox } from "./admin-mail.mjs";

const nonce = () => randomBytes(32).toString("base64url");
const hash = value => createHash("sha256").update(value).digest("hex");
const address = input => typeof input === "string" ? input.trim().toLowerCase() : "";
const validToken = token => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);

// Run after sending the same acknowledgement for every public request.
export async function requestReset(input) {
  const email = address(input);
  if (!mailAvailable() || !validMailbox(email)) return;
  try {
    const sql = getSql();
    const token = nonce();
    const [owner] = await sql`
      UPDATE public.admin_account SET reset_digest = ${hash(token)}, reset_attempts = 0,
        reset_until = now() + interval '15 minutes', reset_requested_at = now()
      WHERE singleton AND email = ${email} AND email_verified_at IS NOT NULL
        AND (reset_requested_at IS NULL OR reset_requested_at <= now() - interval '5 minutes')
      RETURNING email`;
    if (owner && !await sendLink(owner.email, "reset", token)) {
      await sql`UPDATE public.admin_account SET reset_digest = NULL WHERE singleton AND reset_digest = ${hash(token)}`;
    }
  } catch { /* Do not expose account existence or delivery failures. */ }
}

export async function resetPassword(body) {
  if (!mailAvailable() || !validToken(body?.token)) return 400;
  const { newPassword, confirmation, code } = body;
  if (!validNewPassword(newPassword, confirmation)) return 400;
  const sql = getSql();
  const proof = hash(body.token);
  const [owner] = await sql`
    UPDATE public.admin_account SET reset_attempts = reset_attempts + 1
    WHERE singleton AND email_verified_at IS NOT NULL AND reset_digest = ${proof}
      AND reset_until > now() AND reset_attempts < 5
    RETURNING generation, password_hash, totp_secret, totp_step`;
  if (!owner) return 409;
  const step = owner.totp_secret ? freshStep(owner, code) : null;
  if (owner.totp_secret && step === null) return 403;
  if (await matches(newPassword, owner.password_hash)) return 400;

  const replacement = await encode(newPassword);
  const rows = await sql`
    WITH input AS (SELECT ${step}::bigint AS counter), changed AS (
      UPDATE public.admin_account a SET generation = generation + 1,
        password_hash = ${replacement}, password_changed_at = now(),
        totp_step = coalesce(input.counter, totp_step), challenge_digest = NULL, challenge_until = NULL
      FROM input WHERE singleton AND generation = ${owner.generation}
        AND reset_digest = ${proof} AND reset_until > now()
        AND (a.totp_secret IS NULL OR input.counter > a.totp_step)
      RETURNING generation
    ), revoked AS (
      DELETE FROM public.admin_sessions WHERE generation < (SELECT generation FROM changed)
    ) SELECT generation FROM changed`;
  return rows.length ? 200 : 409;
}

export async function requestVerification(token, generation, body) {
  if (!mailAvailable()) return 503;
  const session = digest(token);
  if (!session) return 401;
  const { currentPassword, action, code } = body;
  const changing = action === "change-email";
  if ((!changing && action !== "verify-email") || typeof currentPassword !== "string" ||
      !currentPassword || currentPassword.length > 1024) return 400;
  const sql = getSql();
  if (!await reserve(sql, "password", 5)) return 429;
  const [owner] = await sql`
    SELECT email, password_hash, totp_secret, totp_step, email_verified_at
    FROM public.admin_account WHERE singleton AND generation = ${generation}`;
  if (!owner) return 401;
  if (!await matches(currentPassword, owner.password_hash)) return 403;
  const step = owner.totp_secret ? freshStep(owner, code) : null;
  if (owner.totp_secret && step === null) return 403;
  const next = changing ? address(body.email) : owner.email;
  if (changing !== !!owner.email_verified_at || !validMailbox(next) || !validMailbox(owner.email) ||
      (changing && next === owner.email)) return 400;

  const currentToken = nonce(), nextToken = nonce();
  const updated = await sql`
    WITH input AS (SELECT ${step}::bigint AS counter)
    UPDATE public.admin_account a SET pending_email = ${next},
      current_proof = ${hash(currentToken)}, next_proof = ${changing ? hash(nextToken) : null},
      email_until = now() + interval '15 minutes', email_requested_at = now(),
      totp_step = coalesce(input.counter, totp_step)
    FROM input WHERE singleton AND generation = ${generation}
      AND (email_requested_at IS NULL OR email_requested_at <= now() - interval '1 minute')
      AND (a.totp_secret IS NULL OR input.counter > a.totp_step)
      AND EXISTS (
        SELECT 1 FROM public.admin_sessions s WHERE token_digest = ${session} AND s.generation = a.generation
        AND issued_at > now() - interval '8 hours' AND last_seen_at > now() - interval '30 minutes' FOR UPDATE
      ) RETURNING generation`;
  if (!updated.length) return 429;
  const deliveries = [sendLink(owner.email, changing ? "current" : "verify", currentToken, next)];
  if (changing) deliveries.push(sendLink(next, "next", nextToken));
  if ((await Promise.all(deliveries)).every(Boolean)) return 200;
  await sql`UPDATE public.admin_account SET pending_email = NULL, current_proof = NULL, next_proof = NULL,
    email_until = NULL WHERE singleton AND (current_proof = ${hash(currentToken)} OR next_proof = ${hash(nextToken)})`;
  return 503;
}

// Explicit POST only. Lock the row so simultaneous clicks from the two inboxes
// cannot each commit half a change. The generation trigger clears both proofs.
export async function confirmAddress(kind, token) {
  if (!mailAvailable() || !validToken(token) || !["verify", "current", "next"].includes(kind)) return { status: 400 };
  const sql = getSql();
  const [row] = await sql`
    WITH input AS (SELECT ${kind}::text AS kind, ${hash(token)}::text AS proof),
    prior AS (
      SELECT a.email AS previous, a.generation, input.kind,
        CASE WHEN input.kind = 'next' THEN current_proof IS NULL ELSE next_proof IS NULL END AS done
      FROM public.admin_account a CROSS JOIN input
      WHERE singleton AND email_until > now() AND pending_email IS NOT NULL
        AND ((input.kind = 'verify' AND email_verified_at IS NULL AND pending_email = email AND current_proof = input.proof)
          OR (input.kind = 'current' AND email_verified_at IS NOT NULL AND current_proof = input.proof)
          OR (input.kind = 'next' AND email_verified_at IS NOT NULL AND next_proof = input.proof))
      FOR UPDATE OF a
    ), changed AS (
      UPDATE public.admin_account a SET
        current_proof = CASE WHEN prior.kind = 'next' THEN a.current_proof END,
        next_proof = CASE WHEN prior.kind <> 'next' THEN a.next_proof END,
        email = CASE WHEN prior.done THEN a.pending_email ELSE a.email END,
        email_verified_at = CASE WHEN prior.done THEN now() ELSE a.email_verified_at END,
        challenge_digest = NULL, challenge_until = NULL,
        generation = a.generation + prior.done::int
      FROM prior WHERE a.singleton AND a.generation = prior.generation
      RETURNING a.generation, prior.previous, prior.done::int AS done
    ), revoked AS (
      DELETE FROM public.admin_sessions WHERE generation < (SELECT generation FROM changed WHERE done = 1)
    ) SELECT previous, done FROM changed`;
  if (!row) return { status: 409 };
  return Number(row.done) ? { status: 200, previous: row.previous } : { status: 202 };
}
