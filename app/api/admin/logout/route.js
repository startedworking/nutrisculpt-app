import { NextResponse } from "next/server";
import { ADMIN_PRIVATE_HEADERS, isSameOriginRequest, SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/admin-auth";

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request rejected." }, { status: 403, headers: ADMIN_PRIVATE_HEADERS });
  }
  const res = NextResponse.json({ success: true }, { headers: ADMIN_PRIVATE_HEADERS });
  res.cookies.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
