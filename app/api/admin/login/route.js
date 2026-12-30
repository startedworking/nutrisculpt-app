import { after, NextResponse } from "next/server";
import {
  isAdminConfigured,
  verifyPassword,
  createSessionToken,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
  isSameOriginRequest,
  ADMIN_PRIVATE_HEADERS,
} from "@/lib/admin-auth";
import { databaseAdminEnabled, loginAccount, verifyLoginChallenge } from "@/lib/admin-account.mjs";
import { recordEvent, recordFailure } from "@/lib/admin-mail.mjs";
import { readBoundedEnquiryBody } from "@/lib/snapshot-attachment-server.mjs";

const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILURES = 10;
let failureTimes = [];

function respond(body, status, headers = {}) {
  return NextResponse.json(body, { status, headers: { ...ADMIN_PRIVATE_HEADERS, ...headers } });
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) return respond({ error: "Request rejected." }, 403);
  if (!isAdminConfigured()) {
    return respond({ error: "Admin sign-in is temporarily unavailable." }, 503);
  }
  const { body, oversized } = await readBoundedEnquiryBody(request);
  if (oversized) return respond({ error: "Invalid request." }, 413);
  const challenge = databaseAdminEnabled() && body?.challenge !== undefined;
  if (!challenge && (typeof body?.email !== "string" || body.email.length > 254 ||
      typeof body.password !== "string" || body.password.length > 1024)) {
    return respond({ error: "Invalid request." }, 400);
  }
  const email = challenge ? "" : body.email.trim().toLowerCase();
  const { password } = body;
  if (!challenge && (!email || !password)) {
    return respond({ error: "Email and password are required." }, 400);
  }

  if (databaseAdminEnabled()) {
    try {
      if (!request.headers.get("origin")) return respond({ error: "Request rejected." }, 403);
      const result = challenge ? await verifyLoginChallenge(body.challenge, body.code) : await loginAccount(email, password);
      if ((!challenge && result.status === 401) || (challenge && result.status === 403)) after(recordFailure);
      if (result.status === 202) return respond({ challenge: result.challenge }, 202);
      if (challenge && result.status === 403) return respond({ error: "Invalid or used code. Try a fresh code." }, 403);
      if (challenge && [400, 401].includes(result.status)) return respond({ error: "Please start sign-in again." }, 401);
      if (result.status === 429) return respond({ error: "Too many sign-in attempts. Try again in five minutes." }, 429, { "Retry-After": "300" });
      if (result.status === 401) return respond({ error: "Invalid credentials." }, 401);
      if (result.status !== 200) throw new Error();
      const kind = !challenge ? "login" : body.code.length === 6 ? "app" : "recovery";
      after(() => recordEvent(kind));
      const response = respond({ success: true }, 200);
      response.cookies.set(SESSION_COOKIE_NAME, result.token, sessionCookieOptions());
      return response;
    } catch {
      return respond({ error: "Admin sign-in is temporarily unavailable." }, 503);
    }
  }

  const configuredEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const configuredHash = String(process.env.ADMIN_PASSWORD_HASH || "");
  const now = Date.now();
  failureTimes = failureTimes.filter((time) => time + WINDOW_MS > now);
  if (failureTimes.length >= MAX_FAILURES) {
    return respond({ error: "Too many sign-in attempts. Try again later." }, 429, {
      "Retry-After": String(Math.ceil((failureTimes[0] + WINDOW_MS - now) / 1000)),
    });
  }
  const emailOk = email === configuredEmail;
  const passOk = verifyPassword(password, configuredHash);
  if (!emailOk || !passOk) {
    failureTimes.push(now);
    return respond({ error: "Invalid credentials." }, 401);
  }

  failureTimes = [];
  const token = createSessionToken(email, process.env.ADMIN_SESSION_SECRET);
  const res = respond({ success: true }, 200);
  res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  return res;
}
