import { createHmac, pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getSql } from "./db.js";

import {
  beginFactorChange, challengeLogin, completeLogin, finishFactorChange, freshStep,
} from "./admin-authenticator.mjs";

const derive = promisify(pbkdf2);
const rounds = 600000;
const tokenPattern = /^db1\.[A-Za-z0-9_-]{43}$/;

export function databaseAdminEnabled() {
  return process.env.ADMIN_AUTH_MODE === "database";
}

export function digest(token) {
  if (!databaseAdminEnabled() || !tokenPattern.test(token)) return null;
  return createHmac("sha256", process.env.ADMIN_SESSION_SECRET).update(token).digest("hex");
}

export async function encode(password) {
  const salt = randomBytes(16).toString("base64");
  const key = await derive(password, salt, rounds, 32, "sha256");
  return `pbkdf2$${rounds}$${salt}$${key.toString("base64")}`;
}

export async function matches(password, encoded) {
  const parts = /^pbkdf2\$(210000|600000)\$([A-Za-z0-9+/]{22}==)\$([A-Za-z0-9+/]{43}=)$/.exec(encoded);
  if (!parts) throw new Error("Invalid account configuration");
  const key = await derive(password, parts[2], Number(parts[1]), 32, "sha256");
  return timingSafeEqual(key, Buffer.from(parts[3], "base64"));
}

// Reserve a slot before expensive verification, across all application instances.
// Successful operations also consume a slot. Sign-out never needs a slot.
export async function reserve(sql, action, limit) {
  const result = await sql`
    UPDATE public.admin_attempts SET
      attempts = CASE WHEN started_at <= now() - interval '5 minutes' THEN 1 ELSE attempts + 1 END,
      started_at = CASE WHEN started_at <= now() - interval '5 minutes' THEN now() ELSE started_at END
    WHERE action = ${action} AND (attempts < ${limit} OR started_at <= now() - interval '5 minutes')
    RETURNING attempts`;
  return result.length === 1;
}

export async function loginAccount(email, password) {
  if (!databaseAdminEnabled() || !process.env.ADMIN_SESSION_SECRET) return { status: 503 };
  const sql = getSql();
  if (!await reserve(sql, "login", 10)) return { status: 429 };
  const [owner] = await sql`SELECT email, password_hash, generation, totp_secret FROM public.admin_account WHERE singleton`;
  if (!owner) return { status: 503 };
  const pending = owner.password_hash === null;
  if (pending && process.env.ADMIN_BOOTSTRAP_ENABLED !== "true") return { status: 503 };
  const expected = pending ? process.env.ADMIN_EMAIL?.trim().toLowerCase() : owner.email;
  const stored = pending ? process.env.ADMIN_PASSWORD_HASH : owner.password_hash;
  if (!expected || !stored) return { status: 503 };
  if (!await matches(password, stored) || email !== expected) return { status: 401 };

  if (owner.totp_secret !== null) return challengeLogin(sql, owner);
  const hash = pending ? await encode(password) : stored;
  const token = "db1." + randomBytes(32).toString("base64url");
  // Serialize with password changes and global revocation. Two concurrent first
  // logins cannot claim the same pending account or overwrite its credential.
  const issued = await sql`
    WITH signed_in AS (
      UPDATE public.admin_account SET email = ${expected}, password_hash = ${hash}, last_login_at = now()
      WHERE singleton AND generation = ${owner.generation}
        AND totp_secret IS NULL AND password_hash IS NOT DISTINCT FROM ${owner.password_hash}::text
      RETURNING generation
    ), prune AS (
      DELETE FROM public.admin_sessions WHERE generation <> ${owner.generation}
        OR issued_at <= now() - interval '8 hours' OR last_seen_at <= now() - interval '30 minutes'
    )
    INSERT INTO public.admin_sessions (token_digest, generation)
    SELECT ${digest(token)}, generation FROM signed_in RETURNING generation`;
  return issued.length ? { status: 200, token } : { status: 401 };
}

export async function verifyLoginChallenge(challenge, code) {
  if (!databaseAdminEnabled() || !process.env.ADMIN_SESSION_SECRET) return { status: 503 };
  const token = "db1." + randomBytes(32).toString("base64url");
  const status = await completeLogin(getSql(), challenge, code, digest(token));
  return status === 200 ? { status, token } : { status };
}

export async function manageAuthenticator(token, generation, body) {
  const key = digest(token);
  if (!key) return { status: 401 };
  const sql = getSql();
  if (body?.action === "confirm" || body?.action === "cancel") {
    return finishFactorChange(sql, key, generation, body);
  }
  if (!["enable", "replace", "disable"].includes(body?.action) ||
      typeof body.currentPassword !== "string" || !body.currentPassword || body.currentPassword.length > 1024) {
    return { status: 400 };
  }
  if (!await reserve(sql, "password", 5)) return { status: 429 };
  const [owner] = await sql`SELECT generation, password_hash, totp_secret, totp_step
    FROM public.admin_account WHERE singleton AND generation = ${generation}`;
  if (!owner) return { status: 401 };
  if (!await matches(body.currentPassword, owner.password_hash)) return { status: 403 };
  return beginFactorChange(sql, key, owner, body);
}

export async function accountSession(token) {
  const key = digest(token);
  if (!key) return null;
  const sql = getSql();
  const [session] = await sql`
    UPDATE public.admin_sessions s SET last_seen_at = greatest(s.last_seen_at, now())
    FROM public.admin_account a
    WHERE s.token_digest = ${key} AND a.singleton AND a.email IS NOT NULL AND a.generation = s.generation
      AND s.issued_at > now() - interval '8 hours' AND s.last_seen_at > now() - interval '30 minutes'
    RETURNING a.email AS sub, a.generation,
      (a.email_verified_at IS NOT NULL)::int AS verified, a.activity::text AS activity,
      a.last_mail_error::text AS mail_error, (a.totp_secret IS NOT NULL)::int AS enabled,
      jsonb_array_length(a.recovery_hashes) AS remaining,
      coalesce(s.recovered_at > now() - interval '10 minutes', false)::int AS recovered`;
  return session || null;
}

export async function revokeSession(token) {
  const key = digest(token);
  if (!key) return;
  const sql = getSql();
  await sql`DELETE FROM public.admin_sessions WHERE token_digest = ${key}`;
}

export function validNewPassword(newPassword, confirmation) {
  return typeof newPassword === "string" && newPassword.length <= 1024 && [...newPassword].length >= 15 &&
    newPassword.trim().length > 0 && newPassword === confirmation;
}

export function validPasswordChange(body) {
  const { currentPassword, newPassword, confirmation } = body ?? {};
  return typeof currentPassword === "string" && currentPassword.length > 0 && currentPassword.length <= 1024 &&
    newPassword !== currentPassword && validNewPassword(newPassword, confirmation);
}

// The route has already checked session, origin and action. Recheck the same
// live session at write time, including after a potentially slow password hash.
export async function updateAccount(token, generation, body) {
  const key = digest(token);
  if (!key) return 401;
  const sql = getSql();
  let replacement = null;
  let step = null;
  if (body?.action === "change-password") {
    if (!validPasswordChange(body)) return 400;
    if (!await reserve(sql, "password", 5)) return 429;
    const [owner] = await sql`SELECT password_hash, totp_secret, totp_step FROM public.admin_account WHERE singleton AND generation = ${generation}`;
    if (!owner) return 401;
    if (!await matches(body.currentPassword, owner.password_hash)) return 403;
    if (owner.totp_secret !== null) {
      step = freshStep(owner, body.code);
      if (step === null) return 403;
    }
    replacement = await encode(body.newPassword);
  } else if (body?.action !== "sign-out-all") {
    return 400;
  }
  const changed = await sql`
    WITH input AS (SELECT ${replacement}::text AS new_hash, ${step}::bigint AS counter), rotated AS (
      UPDATE public.admin_account a SET generation = generation + 1,
        challenge_digest = NULL, challenge_until = NULL,
        totp_step = coalesce(input.counter, totp_step),
        password_hash = coalesce(input.new_hash, password_hash),
        password_changed_at = CASE WHEN input.new_hash IS NOT NULL THEN now() ELSE password_changed_at END
      FROM input
      WHERE singleton AND generation = ${generation}
        AND (input.new_hash IS NULL OR a.totp_secret IS NULL OR input.counter > a.totp_step)
        AND EXISTS (
        SELECT 1 FROM public.admin_sessions s
        WHERE s.token_digest = ${key} AND s.generation = a.generation
          AND s.issued_at > now() - interval '8 hours' AND s.last_seen_at > now() - interval '30 minutes'
        FOR UPDATE
      ) RETURNING generation
    ), revoked AS (
      DELETE FROM public.admin_sessions WHERE generation < (SELECT generation FROM rotated)
    )
    SELECT generation FROM rotated`;
  return changed.length ? 200 : 401;
}
