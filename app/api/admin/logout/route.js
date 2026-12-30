import { NextResponse } from "next/server";
import { databaseAdminEnabled, revokeSession } from "@/lib/admin-account.mjs";
import { ADMIN_PRIVATE_HEADERS, requestSessionToken, isSameOriginRequest, SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/admin-auth";

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request rejected." }, { status: 403, headers: ADMIN_PRIVATE_HEADERS });
  }
  if (databaseAdminEnabled()) {
    try {
      await revokeSession(requestSessionToken(request));
    } catch {
      return NextResponse.json({ error: "Sign out failed. Please retry." }, { status: 503, headers: ADMIN_PRIVATE_HEADERS });
    }
  }
  const res = NextResponse.json({ success: true }, { headers: ADMIN_PRIVATE_HEADERS });
  res.cookies.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
