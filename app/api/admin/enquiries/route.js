import { NextResponse } from "next/server";
import { requireAdmin, isSameOriginRequest, ADMIN_PRIVATE_HEADERS } from "@/lib/admin-auth";
import { readBoundedEnquiryBody } from "@/lib/snapshot-attachment-server.mjs";
import {
  listEnquiries,
  getEnquiryReadErrorCode,
  getEnquiryById,
  updateEnquiry,
  trashEnquiry,
  restoreEnquiry,
  deleteEnquiryPermanently,
  STATUS_VALUES,
} from "@/lib/enquiries";
import { ENQUIRY_CATEGORY_ALLOWLIST } from "@/constants/services";
import { APPOINTMENT_AVAILABILITY_MESSAGES, APPOINTMENT_WINDOWS, ENQUIRY_SORT_LABELS, FOLLOW_UP_LABELS, enquiryDraft, isAppointmentTime, isCalendarDate } from "@/lib/admin-enquiry-workspace.mjs";

const TRASH_ACTIONS = new Set(["trash", "restore", "delete"]);
const EDIT_FIELDS = new Set(["id", "expectedUpdatedAt", "status", "adminNotes", "nextFollowUpAt", "appointment"]);

const respond = (body, status = 200) => NextResponse.json(body, { status, headers: ADMIN_PRIVATE_HEADERS });

function isRevision(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

function isID(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}

async function authorized(request, sameOrigin = false) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return respond({ error: auth.error }, auth.status);
  if (sameOrigin && !isSameOriginRequest(request)) return respond({ error: "Request rejected." }, 403);
  return null;
}

async function fetchEnquiries({ search = "", status = "all", category = "all", dateFrom = "", dateTo = "", page = 1, pageSize = 20, trashed = false, followUp = "", sort = "newest", appointmentWindow = "" }) {
  if (typeof search !== "string" || search.length > 120 ||
      typeof trashed !== "boolean" ||
      (dateFrom !== "" && !isCalendarDate(dateFrom)) || (dateTo !== "" && !isCalendarDate(dateTo)) ||
      (dateFrom && dateTo && dateFrom > dateTo) ||
      (followUp !== "" && (typeof followUp !== "string" || trashed || !Object.hasOwn(FOLLOW_UP_LABELS, followUp))) ||
      (appointmentWindow !== "" && (typeof appointmentWindow !== "string" || trashed || followUp || !Object.hasOwn(APPOINTMENT_WINDOWS, appointmentWindow))) ||
      typeof sort !== "string" || !Object.hasOwn(ENQUIRY_SORT_LABELS, sort) ||
      !Number.isInteger(page) || page < 1 || page > 1_000_000 ||
      !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    return respond({ error: "Invalid enquiry filters." }, 400);
  }

  if (status !== "all" && !(status === "open" && !trashed) && !STATUS_VALUES.includes(status)) {
    return respond({ error: "Invalid status filter." }, 400);
  }
  if (category !== "all" && !ENQUIRY_CATEGORY_ALLOWLIST.has(category)) {
    return respond({ error: "Invalid category filter." }, 400);
  }

  try {
    const data = await listEnquiries({
      search,
      status,
      category,
      dateFrom,
      dateTo,
      page,
      pageSize,
      trashed,
      followUp,
      appointmentWindow,
      sort,
    });
    return respond(data);
  } catch (error) {
    console.error("Admin enquiry list failed", getEnquiryReadErrorCode(error));
    return respond({ error: "Enquiries are temporarily unavailable." }, 503);
  }
}

export async function GET(request) {
  const denied = await authorized(request);
  if (denied) return denied;
  const { searchParams } = new URL(request.url);
  if (searchParams.has("search")) return respond({ error: "Use the enquiry search request body." }, 400);
  return fetchEnquiries({
    status: searchParams.get("status") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    dateFrom: searchParams.get("dateFrom") ?? undefined,
    dateTo: searchParams.get("dateTo") ?? undefined,
    page: Number(searchParams.get("page") ?? 1),
    pageSize: Number(searchParams.get("pageSize") ?? 20),
    trashed: searchParams.get("trashed") === "1",
    followUp: searchParams.get("followUp") ?? undefined,
    appointmentWindow: searchParams.get("appointmentWindow") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
  });
}

export async function POST(request) {
  const denied = await authorized(request, true);
  if (denied) return denied;
  const { body, oversized } = await readBoundedEnquiryBody(request);
  if (!body) return respond({ error: "Invalid enquiry filters." }, oversized ? 413 : 400);
  if (Object.hasOwn(body, "id")) {
    if (!isID(body.id) || Object.keys(body).length !== 1) return respond({ error: "Invalid enquiry request." }, 400);
    try {
      const enquiry = await getEnquiryById(body.id);
      return enquiry ? respond({ enquiry }) : respond({ error: "Enquiry not found." }, 404);
    } catch (error) {
      console.error("Admin enquiry detail failed", getEnquiryReadErrorCode(error));
      return respond({ error: "Enquiry details are temporarily unavailable." }, 503);
    }
  }
  return fetchEnquiries(body);
}

export async function PATCH(request) {
  const denied = await authorized(request, true);
  if (denied) return denied;
  const { body, oversized } = await readBoundedEnquiryBody(request);
  if (!body || !isID(body.id) || !isRevision(body.expectedUpdatedAt)) {
    return respond({ error: "Invalid enquiry ID or edit revision." }, oversized ? 413 : 400);
  }
  if (Object.keys(body).some((key) => !EDIT_FIELDS.has(key))) return respond({ error: "Invalid enquiry edit fields." }, 400);
  const updates = {};
  if (body.status != null) {
    if (!STATUS_VALUES.includes(body.status)) {
      return respond({ error: "Invalid status." }, 400);
    }
    updates.status = body.status;
  }
  if (Object.prototype.hasOwnProperty.call(body, "adminNotes")) {
    if (typeof body.adminNotes !== "string" || body.adminNotes.length > 2000) {
      return respond({ error: "Invalid notes." }, 400);
    }
    updates.adminNotes = body.adminNotes;
  }
  if (Object.prototype.hasOwnProperty.call(body, "nextFollowUpAt")) {
    const v = body.nextFollowUpAt;
    if (v !== null && v !== "" && !isCalendarDate(v)) {
      return respond({ error: "Invalid follow-up date." }, 400);
    }
    updates.nextFollowUpAt = v || null;
  }
  if (Object.hasOwn(body, "appointment")) {
    const appointment = body.appointment;
    if (!appointment || typeof appointment !== "object" || Array.isArray(appointment) ||
        !Object.hasOwn(appointment, "date") || Object.keys(appointment).some((key) => key !== "date" && key !== "time")) {
      return respond({ error: "Invalid consultation appointment." }, 400);
    }
    const { date, time = null } = appointment;
    if (date !== null && !isCalendarDate(date)) return respond({ error: "Enter a valid consultation date in YYYY-MM-DD format." }, 400);
    if (time !== null && (!date || !isAppointmentTime(time))) {
      return respond({ error: "A consultation time requires an appointment date and must use 24-hour HH:MM format." }, 400);
    }
    updates.appointment = { date, time };
  }
  if (Object.keys(updates).length === 0) {
    return respond({ error: "No valid updates provided." }, 400);
  }
  try {
    const updated = await updateEnquiry(body.id, updates, { expectedUpdatedAt: body.expectedUpdatedAt });
    return updated ? respond({ success: true, enquiry: updated }) : respond({ error: "Active enquiry no longer exists." }, 404);
  } catch (error) {
    if (error?.code === "APPOINTMENT_MIGRATION_REQUIRED") {
      return respond({ error: APPOINTMENT_AVAILABILITY_MESSAGES["migration-required"], code: error.code }, 409);
    }
    if (error?.code === "APPOINTMENT_UNAVAILABLE") {
      return respond({ error: APPOINTMENT_AVAILABILITY_MESSAGES.unavailable, code: error.code }, 503);
    }
    if (error?.code === "APPOINTMENT_CLOSED") return respond({ error: "Reopen the enquiry before editing its appointment." }, 409);
    if (error?.code === "APPOINTMENT_STATUS_CONFLICT") return respond({ error: "Save the dated appointment with Consultation scheduled status, then make any further status change separately." }, 400);
    if (error?.code === "APPOINTMENT_INVALID") return respond({ error: "Invalid consultation appointment." }, 400);
    if (error?.code === "ENQUIRY_CONFLICT") {
      const latest = await getEnquiryById(body.id).catch(() => null);
      return respond({
        error: latest ? "Someone changed this enquiry. Review the latest revision before saving." : "This enquiry changed. The latest active revision is unavailable.",
        latest: latest ? { id: latest.id, updatedAt: latest.updatedAt, ...enquiryDraft(latest) } : null,
      }, 409);
    }
    console.error("Admin enquiry update failed", getEnquiryReadErrorCode(error));
    return respond({ error: "Enquiry updates are temporarily unavailable." }, 503);
  }
}

export async function DELETE(request) {
  const denied = await authorized(request, true);
  if (denied) return denied;
  const { body, oversized } = await readBoundedEnquiryBody(request);
  if (!body || !isID(body.id)) {
    return respond({ error: "Invalid request." }, oversized ? 413 : 400);
  }
  const action = body.action;
  if (!action || !TRASH_ACTIONS.has(action)) {
    return respond({ error: "Invalid action." }, 400);
  }
  if (action === "delete" && body.confirm !== "DELETE") {
    return respond({ error: "Permanent deletion requires explicit confirmation." }, 400);
  }
  try {
    const [mutate, outcome] = {
      trash: [trashEnquiry, "trashed"],
      restore: [restoreEnquiry, "restored"],
      delete: [deleteEnquiryPermanently, "deleted"],
    }[action];
    const enquiry = await mutate(body.id);
    if (enquiry) return respond({ success: true, action: outcome, enquiry });
    const error = action === "trash" ? "Enquiry must be active and Closed to move to Trash." : "Enquiry not found or not in Trash.";
    return respond({ error }, 400);
  } catch {
    return respond({ error: "The Trash operation is temporarily unavailable." }, 503);
  }
}
