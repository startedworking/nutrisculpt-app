import { NextResponse } from "next/server";
import { ADMIN_PRIVATE_HEADERS, requireAdmin } from "@/lib/admin-auth";
import { getAdminEnquirySummary, getEnquiryReadErrorCode } from "@/lib/enquiries";
import { isCalendarDate } from "@/lib/admin-enquiry-workspace.mjs";

export async function GET(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: ADMIN_PRIVATE_HEADERS });
  }
  const params = new URL(request.url).searchParams;
  const dateFrom = params.get("dateFrom") ?? "";
  const dateTo = params.get("dateTo") ?? "";
  if ((dateFrom && !isCalendarDate(dateFrom)) || (dateTo && !isCalendarDate(dateTo)) || (dateFrom && dateTo && dateFrom > dateTo)) {
    return NextResponse.json({ error: "Invalid analytics date range." }, { status: 400, headers: ADMIN_PRIVATE_HEADERS });
  }
  try {
    const includeRecent = !dateFrom && !dateTo && params.get("recent") !== "0";
    return NextResponse.json(await getAdminEnquirySummary({ dateFrom, dateTo, includeRecent }), { headers: ADMIN_PRIVATE_HEADERS });
  } catch (error) {
    console.error("Admin enquiry summary failed", getEnquiryReadErrorCode(error));
    return NextResponse.json({ error: "Enquiry totals are temporarily unavailable." }, { status: 503, headers: ADMIN_PRIVATE_HEADERS });
  }
}
