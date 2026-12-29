import { after, NextResponse } from "next/server";
import { ADMIN_PRIVATE_HEADERS, isSameOriginRequest, SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/admin-auth";
import { mailAvailable, recordEvent } from "@/lib/admin-mail.mjs";
import { confirmAddress, requestReset, resetPassword } from "@/lib/admin-recovery.mjs";
import { readBoundedEnquiryBody } from "@/lib/snapshot-attachment-server.mjs";

function reply(status, message) {
  return NextResponse.json({ message }, { status, headers: ADMIN_PRIVATE_HEADERS });
}

export async function POST(request) {
  if (!mailAvailable()) return reply(404, "Email recovery is unavailable.");
  if (!request.headers.get("origin") || !isSameOriginRequest(request)) return reply(403, "Request rejected.");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return reply(415, "JSON required.");
  }
  try {
    const { body, oversized } = await readBoundedEnquiryBody(request);
    if (oversized) return reply(413, "Request too large.");
    if (body?.action === "request") {
      after(() => requestReset(body.email));
      return reply(202, "If this address is verified, check your inbox for a link. Allow five minutes before requesting another.");
    }
    if (!body || !["verify", "current", "next", "reset"].includes(body.action)) return reply(400, "Invalid request.");
    const reset = body.action === "reset";
    const result = reset ? { status: await resetPassword(body) } : await confirmAddress(body.action, body.token);
    if (result.status === 202) return reply(202, "This address is confirmed. Approve the link in the other inbox to finish.");
    if (result.status === 403) return reply(403, "Use a fresh six-digit code from your authenticator app.");
    if (reset && result.status === 400) return reply(400, "Choose a different password with at least 15 characters and confirm it.");
    if (result.status !== 200) return reply(409, "This link has expired or was already used. Request a new link.");
    const kind = reset ? "reset" : body.action === "verify" ? "verified" : "email";
    after(() => recordEvent(kind, result.previous));
    const response = reply(200, reset ? "Password reset. Sign in again." : "Email confirmed. Sign in again with your verified address.");
    response.cookies.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    return reply(503, "Unable to confirm the change. Please try again later.");
  }
}
