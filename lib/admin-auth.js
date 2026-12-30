import { accountSession, databaseAdminEnabled } from "./admin-account.mjs";
import crypto from "crypto";

const ITERATIONS = 210000;
const KEYLEN = 32;
const DIGEST = "sha256";

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("base64");
  const hash = crypto.pbkdf2Sync(password, salt, ITERATIONS, KEYLEN, DIGEST).toString("base64");
  return `pbkdf2$${ITERATIONS}$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    if (!stored || typeof stored !== "string") return false;
    const parts = stored.split("$");
    if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
    const iterations = parseInt(parts[1], 10);
    const salt = parts[2];
    const expected = parts[3];
    if (!iterations || !salt || !expected) return false;
    const hash = crypto.pbkdf2Sync(password, salt, iterations, KEYLEN, DIGEST).toString("base64");
    return timingSafeEqualStr(hash, expected);
  } catch {
    return false;
  }
}

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function sign(data, secret) {
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

export function createSessionToken(email, secret, ttlSeconds = 60 * 60 * 8) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: email.toLowerCase(), iat: now, exp: now + ttlSeconds };
  const body = base64url(JSON.stringify(payload));
  const sig = sign(body, secret);
  return `${body}.${sig}`;
}

export function verifySessionToken(token, secret) {
  try {
    if (!token || !secret) return null;
    const [body, sig, extra] = String(token).split(".");
    if (!body || !sig || extra !== undefined) return null;
    const expected = sign(body, secret);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload?.sub !== "string" || !payload.sub ||
        !Number.isSafeInteger(payload.iat) || !Number.isSafeInteger(payload.exp) ||
        payload.iat > now || payload.exp <= now || payload.exp <= payload.iat) return null;
    return payload;
  } catch {
    return null;
  }
}

export function isAdminConfigured() {
  if (databaseAdminEnabled()) return !!process.env.ADMIN_SESSION_SECRET;
  if (process.env.ADMIN_AUTH_MODE && process.env.ADMIN_AUTH_MODE !== "environment") return false;
  return !!(process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD_HASH);
}

export async function verifyAdminSession(token) {
  if (!isAdminConfigured()) return null;
  if (databaseAdminEnabled()) return accountSession(token);
  const payload = verifySessionToken(token, process.env.ADMIN_SESSION_SECRET);
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return email && payload?.sub === email ? payload : null;
}

export const ADMIN_PRIVATE_HEADERS = { "Cache-Control": "no-store, private" };

export function requestSessionToken(request) {
  const cookieHeader = request.headers.get("cookie") || "";
  const sessionCookie = cookieHeader.split(";").findLast((cookie) => {
    const separator = cookie.indexOf("=");
    return separator !== -1 && cookie.slice(0, separator).trim() === SESSION_COOKIE_NAME;
  });
  if (!sessionCookie) return null;
  let token;
  try {
    token = decodeURIComponent(sessionCookie.slice(sessionCookie.indexOf("=") + 1).trim());
  } catch {
    return null;
  }
  return token;
}

export async function requireAdmin(request) {
  if (!isAdminConfigured()) {
    return { ok: false, status: 503, error: "Admin authentication is not configured." };
  }
  let session;
  try {
    session = await verifyAdminSession(requestSessionToken(request));
  } catch {
    return { ok: false, status: 503, error: "Admin authentication is temporarily unavailable." };
  }
  if (!session) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }
  return { ok: true, session };
}

export const SESSION_COOKIE_NAME = "ns_admin_session";
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  };
}

// Same-origin guard for cookie-authenticated admin mutations.
// Rejects requests whose Origin/Referer clearly cross the application origin,
// mitigating cross-site request forgery against state-changing endpoints.
// Requests with no origin/referer (non-browser clients) are not rejected here
// to avoid breaking legitimate callers; browser-based same-origin calls carry a
// matching Origin header.
export function isSameOriginRequest(request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  let expected;
  try {
    expected = new URL(request.url).origin;
  } catch {
    return false;
  }
  if (origin && origin !== expected) return false;
  if (referer) {
    try {
      if (new URL(referer).origin !== expected) return false;
    } catch {
      return false;
    }
  }
  return true;
}
