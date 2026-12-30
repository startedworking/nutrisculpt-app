import { after, NextResponse } from "next/server";
import {
  ADMIN_PRIVATE_HEADERS, isSameOriginRequest, requestSessionToken, requireAdmin,
  SESSION_COOKIE_NAME, sessionCookieOptions,
} from "@/lib/admin-auth";
import { databaseAdminEnabled, manageAuthenticator, updateAccount } from "@/lib/admin-account.mjs";
import { recordEvent } from "@/lib/admin-mail.mjs";
import { requestVerification } from "@/lib/admin-recovery.mjs";
import { readBoundedEnquiryBody } from "@/lib/snapshot-attachment-server.mjs";

function deny(error, status) {
  const headers = { ...ADMIN_PRIVATE_HEADERS };
  if (status === 429) headers["Retry-After"] = "300";
  return NextResponse.json({ error }, { status, headers });
}

export async function POST(request) {
  if (!databaseAdminEnabled()) return deny("Account settings are unavailable.", 404);
  if (!request.headers.get("origin") || !isSameOriginRequest(request)) return deny("Request rejected.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return deny("JSON required.", 415);
  }
  const auth = await requireAdmin(request);
  if (!auth.ok) return deny(auth.error, auth.status);
  try {
    const { body, oversized } = await readBoundedEnquiryBody(request);
    if (oversized) return deny("Request too large.", 413);
    const token = requestSessionToken(request);
    if (body?.action === "verify-email" || body?.action === "change-email") {
      const status = await requestVerification(token, auth.session.generation, body);
      if (status === 200) return NextResponse.json({ success: true }, { headers: ADMIN_PRIVATE_HEADERS });
      if (status === 429) return deny("Please wait before requesting another link.", 429);
      if (status === 503) return deny("Email unavailable. No address was changed.", 503);
      if (status === 401) return deny("Please sign in again.", 401);
      return deny("Check the address, password and any required authenticator code.", status);
    }
    const passwordAction = body?.action === "change-password" || body?.action === "sign-out-all";
    const result = passwordAction
      ? { status: await updateAccount(token, auth.session.generation, body) }
      : await manageAuthenticator(token, auth.session.generation, body);
    const { status } = result;
    if (status === 409) return deny("Setup expired or changed. Reload Security & Account and start again.", 409);
    if (status === 200 && (result.setup || body.action === "cancel")) {
      return NextResponse.json(result, { headers: ADMIN_PRIVATE_HEADERS });
    }
    if (status === 401) return deny("Sign in again.", 401);
    if (status === 403) return deny(body.action === "confirm" ? "Enter a fresh code from the new authenticator."
      : auth.session.enabled ? "Check your password and use a fresh authenticator code." : "Your current password is incorrect.", 403);
    if (status === 429) return deny("Too many attempts. Try again in five minutes.", 429);
    if (status !== 200) return deny(passwordAction ? "Check the new password and confirmation." : "Check your request and try again.", 400);
    const event = body.action === "confirm" ? (auth.session.enabled ? "replaced" : "enabled")
      : body.action === "disable" ? "disabled" : passwordAction && body.action === "change-password" ? "password" : null;
    if (event) after(() => recordEvent(event));
    const response = NextResponse.json({ success: true }, { headers: ADMIN_PRIVATE_HEADERS });
    response.cookies.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    return deny("Unable to confirm the change. Please sign in again to check.", 503);
  }
}
