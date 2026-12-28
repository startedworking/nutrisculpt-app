import { normalizeClientTimeZone } from "./enquiry-time-zone.mjs";

export const ADMIN_TIME_ZONE = "Asia/Kolkata";
export const EXPIRED_ADMIN_LOGIN = "/admin/login?session=expired";

export const ADMIN_VIEWS = {
  overview: "Overview",
  enquiries: "Enquiries",
  "follow-ups": "Follow-ups",
  consultations: "Consultations",
  closed: "Closed Enquiries",
  trash: "Trash",
};

export const ENQUIRY_STATUS_LABELS = {
  new: "New",
  contacted: "Contacted",
  consultation_scheduled: "Consultation scheduled",
  closed: "Closed",
};

export const ENQUIRY_ORIGIN_STATUS_LABELS = { ...ENQUIRY_STATUS_LABELS, other: "Other status" };

export const ENQUIRY_FILTER_LABELS = {
  open: "Open enquiries",
  all: "All non-Trash enquiries",
  ...ENQUIRY_STATUS_LABELS,
};

export const APPOINTMENT_WINDOWS = {
  today: "Today's consultations",
  upcoming: "Upcoming consultations",
  past: "Past consultation appointments",
  awaiting: "Awaiting scheduling",
};

export const APPOINTMENT_AVAILABILITY_MESSAGES = {
  "migration-required": "Consultation scheduling requires database migration 005.",
  unavailable: "Consultation scheduling is temporarily unavailable.",
};

const summaryCountKeys = ["total", "open", "new", "contacted", "consultations", "closed", "overdue", "dueToday", "upcoming", "trash"];
const numberFormat = new Intl.NumberFormat("en-IN");

export function formatEnquiryCount(value) {
  return numberFormat.format(value);
}

export function isEnquirySummary(data) {
  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  const countGroup = (group) => group && typeof group === "object" && !Array.isArray(group);
  return isCalendarDate(data?.asOfDate) && summaryCountKeys.every((key) => count(data[key])) &&
    [data.byCategory, data.bySource].every((group) => countGroup(group) && Object.values(group).every(count)) &&
    countGroup(data.bySourceStatus) && Object.entries(data.bySource).every(([source, total]) => {
      if (!Object.hasOwn(data.bySourceStatus, source)) return false;
      const group = data.bySourceStatus[source];
      const counts = Object.keys(ENQUIRY_ORIGIN_STATUS_LABELS).map((key) => group?.[key]);
      return counts.every(count) && counts.reduce((sum, value) => sum + value, 0) === total;
    }) &&
    Array.isArray(data.recent) && (data.appointmentAvailability !== "available" ||
      Object.keys(APPOINTMENT_WINDOWS).every((key) => count(data.appointments?.[key])));
}

export const FOLLOW_UP_LABELS = {
  scheduled: "All scheduled",
  overdue: "Overdue",
  today: "Due today",
  upcoming: "Upcoming",
};

export const ENQUIRY_SORT_LABELS = {
  newest: "Newest received",
  oldest: "Oldest received",
  "follow-up": "Earliest follow-up",
  appointment: "Appointment date",
  trashed: "Recently trashed",
};

export function adminViewHref(view, filters = {}) {
  const params = new URLSearchParams();
  if (view !== "enquiries") params.set("view", view);
  if (filters.status) params.set("status", filters.status);
  if (filters.followUp) params.set("followUp", filters.followUp);
  if (filters.appointmentWindow) params.set("appointmentWindow", filters.appointmentWindow);
  const query = params.toString();
  return query ? `/admin/enquiries?${query}` : "/admin/enquiries";
}

const businessDayFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: ADMIN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateOnlyFormatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const timestampFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: ADMIN_TIME_ZONE,
});
const adminOffsetFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: ADMIN_TIME_ZONE,
  timeZoneName: "longOffset",
});
const LOCAL_TIME_OPTIONS = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "longOffset",
};
const adminLocalTimeFormatter = new Intl.DateTimeFormat("en-GB", { ...LOCAL_TIME_OPTIONS, timeZone: ADMIN_TIME_ZONE });

export function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function adminBusinessDate(value = new Date()) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = Object.fromEntries(businessDayFormatter.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`;
}

export function formatAdminDate(value) {
  return isCalendarDate(value) ? dateOnlyFormatter.format(new Date(`${value}T00:00:00Z`)) : "—";
}

export function isAppointmentTime(value) {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function formatAppointment(appointment) {
  if (!isCalendarDate(appointment?.date)) return "No appointment date";
  return `${formatAdminDate(appointment.date)} · ${appointment.time ? `${appointment.time} IST` : "Time not assigned"}`;
}

export function formatAdminTimestamp(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? timestampFormatter.format(date) : "—";
}

function adminOffsetMilliseconds(instant) {
  const zone = adminOffsetFormatter.formatToParts(instant).find(({ type }) => type === "timeZoneName")?.value;
  if (zone === "GMT") return 0;
  const offset = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(zone ?? "");
  if (!offset) return NaN;
  const [, sign, hours, minutes, seconds = "0"] = offset;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000;
}

export function formatEnquiryLocalTimes(value, timeZone) {
  const clientTimeZone = normalizeClientTimeZone(timeZone);
  if (!clientTimeZone) return null;
  const hasTimestamp = typeof value === "string" && /T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
  const date = value instanceof Date ? value : hasTimestamp ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return null;
  const clientFormatter = new Intl.DateTimeFormat("en-GB", { ...LOCAL_TIME_OPTIONS, timeZone: clientTimeZone });
  return {
    dateTime: date.toISOString(),
    admin: adminLocalTimeFormatter.format(date),
    client: clientFormatter.format(date),
    clientTimeZone,
  };
}

export function formatAppointmentLocalTimes(appointment, timeZone) {
  if (!timeZone || !isCalendarDate(appointment?.date) || !isAppointmentTime(appointment?.time)) return null;
  const wallTime = Date.parse(`${appointment.date}T${appointment.time}:00.000Z`);
  const day = 24 * 60 * 60 * 1000;
  const offsets = new Set([adminOffsetMilliseconds(wallTime - day), adminOffsetMilliseconds(wallTime + day)]);
  // Resolve the Kolkata wall time against its local offsets. A historical clock change can skip or repeat a time.
  const instants = [...offsets].map((offset) => wallTime - offset)
    .filter((instant) => Number.isFinite(instant) && instant + adminOffsetMilliseconds(instant) === wallTime);
  return instants.length === 1 ? formatEnquiryLocalTimes(new Date(instants[0]), timeZone) : null;
}

export function followUpBucket(record, today) {
  if (record.deletedAt || record.status === "closed" || !isCalendarDate(record.nextFollowUpAt)) return null;
  if (record.nextFollowUpAt === today) return "today";
  return record.nextFollowUpAt < today ? "overdue" : "upcoming";
}

export const EDITABLE_ENQUIRY_FIELDS = {
  status: "Status",
  nextFollowUpAt: "Follow-up date",
  appointment: "Consultation appointment",
  adminNotes: "Private internal notes",
};

export function enquiryDraft(record) {
  return {
    status: record.status || "new",
    nextFollowUpAt: record.nextFollowUpAt || "",
    adminNotes: record.adminNotes || "",
    ...(record.appointment ? { appointment: { date: record.appointment.date || "", time: record.appointment.time || "" } } : {}),
  };
}

function sameEnquiryField(key, left, right) {
  if (key !== "appointment") return left === right;
  return (left?.date || "") === (right?.date || "") && (left?.time || "") === (right?.time || "");
}

export function changedEnquiryFields(baseline, draft) {
  return Object.keys(EDITABLE_ENQUIRY_FIELDS).filter((key) => !sameEnquiryField(key, baseline[key], draft[key]));
}

export function conflictingEnquiryFields(baseline, draft, latest) {
  return changedEnquiryFields(baseline, draft).filter((key) =>
    !sameEnquiryField(key, baseline[key], latest[key]) && !sameEnquiryField(key, draft[key], latest[key]));
}

export function rebaseEnquiryDraft(baseline, draft, latest, choices) {
  const fields = conflictingEnquiryFields(baseline, draft, latest);
  if (fields.some((key) => choices[key] !== "draft" && choices[key] !== "latest")) return null;
  const combined = { ...latest };
  for (const key of changedEnquiryFields(baseline, draft)) {
    if (choices[key] !== "latest") combined[key] = draft[key];
  }
  return combined;
}

export function enquiryContactActions(record) {
  const candidate = typeof record.email === "string" ? record.email.trim() : "";
  const localPart = candidate.split("@", 1)[0];
  const email = candidate.length <= 254 && localPart.length <= 64 &&
    !localPart.startsWith(".") && !localPart.endsWith(".") && !localPart.includes("..") &&
    /^[a-z0-9.!#$&'*+/=^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(candidate) ? candidate : "";
  const input = typeof record.phoneNumber === "string" ? record.phoneNumber.trim() : "";
  const country = typeof record.countryCode === "string" ? record.countryCode.trim() : "";
  const digits = /^\+?[\d ().-]+$/.test(input) ? input.replace(/\D/g, "") : "";
  // A locally formatted number needs its stored calling code and a clear
  // national number. An explicit international number takes precedence.
  const international = input.startsWith("+") ? digits
    : /^[1-9]\d{5,13}$/.test(digits) && /^\+[1-9]\d{0,3}$/.test(country) ? country.slice(1) + digits : "";
  const phone = /^[1-9]\d{6,14}$/.test(international) ? `+${international}` : "";

  return {
    email, phone,
    emailHref: email ? `mailto:${encodeURIComponent(email).replace("%40", "@")}` : "",
    phoneHref: phone ? `tel:${phone}` : "",
    whatsappHref: phone ? `https://wa.me/${international}` : "",
  };
}
