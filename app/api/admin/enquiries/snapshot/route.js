import { NextResponse } from "next/server";
import { requireAdmin, isSameOriginRequest } from "@/lib/admin-auth";
import { getEnquirySnapshotAttachment, removeEnquirySnapshotAttachment } from "@/lib/enquiries";
import { normalizeSnapshotAttachment } from "@/lib/snapshot-attachment.mjs";
import { readBoundedEnquiryBody } from "@/lib/snapshot-attachment-server.mjs";

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, private" } });
}

async function handle(request, remove) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return respond({ error: auth.error }, auth.status);
    if (!isSameOriginRequest(request)) return respond({ error: "Request rejected." }, 403);

    const { body } = await readBoundedEnquiryBody(request);
    if (typeof body?.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(body.id) ||
        (remove && body.confirm !== true)) {
      return respond({ error: "Invalid request." }, 400);
    }
    if (remove) {
      return await removeEnquirySnapshotAttachment(body.id)
        ? respond({ removed: true })
        : respond({ error: "Snapshot attachment not found." }, 404);
    }
    const stored = await getEnquirySnapshotAttachment(body.id);
    if (!stored) return respond({ attachment: null });
    const attachment = normalizeSnapshotAttachment(stored.attachment);
    if (!attachment) return respond({ error: "The stored Snapshot cannot be displayed." }, 500);
    return respond({ attachment, submittedAt: stored.submitted_at });
  } catch {
    return respond({ error: "The Snapshot request could not be completed. Please try again." }, 500);
  }
}

// Keep the enquiry identifier in the request body and the response out of caches.
export function POST(request) {
  return handle(request, false);
}

export function DELETE(request) {
  return handle(request, true);
}
