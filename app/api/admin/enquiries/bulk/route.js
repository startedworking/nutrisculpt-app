import { NextResponse } from "next/server";
import { requireAdmin, isSameOriginRequest, ADMIN_PRIVATE_HEADERS } from "@/lib/admin-auth";
import { readBoundedEnquiryBody } from "@/lib/snapshot-attachment-server.mjs";
import { validBulkRequest, applyBulk } from "@/lib/admin-bulk.mjs";
import { getSql } from "@/lib/db";

const reply = (body, status) => NextResponse.json(body, { status, headers: ADMIN_PRIVATE_HEADERS });

export async function POST(request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return reply({ error: auth.error }, auth.status);
  if (!isSameOriginRequest(request)) return reply({ error: "Request rejected." }, 403);
  const { body, oversized } = await readBoundedEnquiryBody(request);
  if (!validBulkRequest(body)) return reply({ error: "Invalid selection or confirmation." }, oversized ? 413 : 400);
  try {
    const result = await applyBulk(getSql(), body);
    return result ? reply(result, 200) : reply({ error: "Selection changed. Refresh and review again." }, 409);
  } catch {
    return reply({ error: "Could not confirm this action. Refresh before trying again." }, 503);
  }
}
