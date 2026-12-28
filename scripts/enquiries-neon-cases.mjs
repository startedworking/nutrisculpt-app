import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { TestTargetError } from "./enquiries-neon-target.mjs";

const GENERIC_SAVE_ERROR = "We couldn't save your enquiry. Please try again.";
const DUPLICATE_WINDOW_SECONDS = 600;
export const SNAPSHOT_ATTACHMENT_FIXTURE = { version: 1, acknowledged: true, unitSystem: "metric", sections: { body: { bmi: 22.9 } } };

// Pass only HTTP statuses, row counts or boolean comparisons to diagnostics.
function expectLifecycle(operation, actual, expected) {
  if (actual !== expected) {
    throw new TestTargetError(`${operation}: expected ${expected}, got ${actual}.`);
  }
}

export async function runSnapshotAttachmentCases({ sql, api, openApi, fixtures, check, beforeMigration }) {
  const attachment = SNAPSHOT_ATTACHMENT_FIXTURE;
  const adminPath = "/api/admin/enquiries";
  const snapshotPath = `${adminPath}/snapshot`;

  if (beforeMigration) {
    await check("absent attachment table rolls back the enquiry, idempotency key and fingerprint", async () => {
      const payload = fixtures.make("snapshot table absent", { snapshotAttachment: attachment });
      const reply = await api.submit(payload);
      assert.equal(reply.status, 500);
      assert.equal(api.webhookCalls(), 0);
      const state = await readState(sql, fixtures, payload);
      assert.deepEqual(state.enquiries, []);
      assert.equal(state.key, undefined);
      assert.equal(state.fingerprint, undefined);
      const { snapshotAttachment: discarded, ...ordinary } = payload;
      const disabledApi = await openApi();
      try {
        assert.equal((await disabledApi.submit(payload)).status, 400);
        assertAccepted(await disabledApi.submit(ordinary));
      } finally {
        await disabledApi.close();
      }
    });
    return;
  }

  await check("ordered replays, changed-attachment conflict, rapid duplicate and forwarding boundary", async () => {
    const payload = fixtures.make("attachment submission", { snapshotAttachment: attachment });
    const first = await api.submit(payload);
    const id = assertAccepted(first);
    const [stored] = await sql`SELECT attachment FROM enquiry_snapshot_attachments WHERE enquiry_id = ${id}`;
    assert.deepEqual(stored?.attachment, attachment);
    const replay = await api.submit({ ...payload, snapshotAttachment: {
      sections: attachment.sections, unitSystem: "metric", acknowledged: true, version: 1,
    } });
    assert.equal(assertAccepted(replay), id);
    const changed = { ...payload, snapshotAttachment: { ...attachment, sections: { body: { bmi: 24 } } } };
    assert.equal((await api.submit(changed)).status, 409);
    assert.equal((await api.submit(fixtures.withKey(changed))).status, 429);
    const forwarded = api.webhookBodies();
    assert.equal(forwarded.length, 1);
    assert.equal(Object.hasOwn(forwarded[0], "snapshotAttachment"), false);
    assert.equal(JSON.stringify(forwarded[0]).includes("22.9"), false);
  });

  await check("authorized on-demand view and removal, Trash and Restore, permanent-delete cascade", async () => {
    const adminStatus = async (operation, expected, ...request) => {
      let reply;
      try {
        reply = await api.adminRequest(...request);
      } catch {
        throw new TestTargetError(`${operation}: expected HTTP ${expected} with JSON, but no JSON response was readable.`);
      }
      expectLifecycle(`${operation} HTTP status`, reply.status, expected);
      return reply;
    };
    const viewAttachment = async (operation, id, expected) => {
      const reply = await adminStatus(operation, 200, snapshotPath, "POST", { id });
      expectLifecycle(`${operation} attachment matches expected state`, isDeepStrictEqual(reply.body?.attachment, expected), true);
      return reply;
    };
    const submitFixture = async (operation, fixture) => {
      const reply = await api.submit(fixture);
      expectLifecycle(`${operation} HTTP status`, reply.status, 200);
      expectLifecycle(`${operation} success flag`, reply.body?.success === true, true);
      expectLifecycle(`${operation} returned a valid enquiry ID`, /^[0-9a-f-]{36}$/i.test(reply.body?.id), true);
      return reply.body.id;
    };

    const payload = fixtures.make("attachment lifecycle", { snapshotAttachment: attachment });
    const id = await submitFixture("create removal fixture", payload);
    const anotherID = await submitFixture("create cascade fixture", fixtures.make("attachment cascade", { snapshotAttachment: attachment }));
    await adminStatus("unauthenticated attachment retrieval", 401, snapshotPath, "POST", { id }, { authorized: false });
    const view = await viewAttachment("authenticated attachment retrieval", id, attachment);
    expectLifecycle("authenticated retrieval cache-control contains no-store", /no-store/.test(view.headers.get("cache-control")), true);
    const listing = await adminStatus("generic enquiry listing", 200, adminPath, "GET");
    expectLifecycle("generic listing exposes attachment keys", /"snapshotAttachment"|"attachment"|"waistRatio"|"bmi"/.test(JSON.stringify(listing.body)), false);
    await adminStatus("cross-origin attachment removal", 403, snapshotPath, "DELETE", { id, confirm: true }, { origin: "https://example.invalid" });
    await adminStatus("attachment removal without confirmation", 400, snapshotPath, "DELETE", { id });
    await adminStatus("confirmed independent attachment removal", 200, snapshotPath, "DELETE", { id, confirm: true });
    await viewAttachment("retrieval after attachment removal", id, null);
    expectLifecycle("original enquiry remains after attachment removal", (await readEnquiries(sql, payload))[0]?.id === id, true);
    expectLifecycle("idempotent replay returns the original enquiry", (await submitFixture("replay after attachment removal", payload)) === id, true);
    await viewAttachment("retrieval after replay", id, null);

    const revision = listing.body.items.find(({ id }) => id === anotherID)?.updatedAt;
    await adminStatus("close cascade fixture for Trash", 200, adminPath, "PATCH", { id: anotherID, status: "closed", expectedUpdatedAt: revision });
    for (const [operation, action] of [["move to Trash", "trash"], ["Restore", "restore"], ["move to Trash again", "trash"]]) {
      await adminStatus(operation, 200, adminPath, "DELETE", { id: anotherID, action });
      await viewAttachment(`retrieval after ${operation}`, anotherID, attachment);
    }
    await adminStatus("confirmed permanent enquiry deletion", 200, adminPath, "DELETE", { id: anotherID, action: "delete", confirm: "DELETE" });
    await viewAttachment("retrieval after permanent deletion", anotherID, null);
    const children = await sql`SELECT enquiry_id FROM enquiry_snapshot_attachments WHERE enquiry_id = ${anotherID}`;
    expectLifecycle("PostgreSQL attachment cascade remaining row count", children.length, 0);
  });

  await check("admin totals cover the complete result and stale edits preserve the current record", async () => {
    const first = fixtures.make("admin metrics first");
    const second = fixtures.make("admin metrics second");
    const firstID = assertAccepted(await api.submit(first));
    const secondID = assertAccepted(await api.submit(second));
    const filtered = await api.adminRequest(adminPath, "POST", { search: fixtures.runId, pageSize: 1, page: 1 });
    expectLifecycle("filtered list status", filtered.status, 200);
    expectLifecycle("filtered list page size", filtered.body.items?.length, 1);
    expectLifecycle("filtered counts cover every matching row", filtered.body.counts?.total === filtered.body.total && filtered.body.total > 1, true);
    const all = await api.adminRequest(adminPath, "GET");
    expectLifecycle("read edit revision status", all.status, 200);
    const item = all.body.items.find(({ id }) => id === firstID);
    const summaryBefore = await api.adminRequest(`${adminPath}/summary`, "GET");
    expectLifecycle("summary status", summaryBefore.status, 200);
    const patch = { id: firstID, expectedUpdatedAt: item?.updatedAt, status: "contacted", nextFollowUpAt: summaryBefore.body.asOfDate, adminNotes: "Synthetic first draft" };
    const results = await Promise.all([
      api.adminRequest(adminPath, "PATCH", patch),
      api.adminRequest(adminPath, "PATCH", { ...patch, adminNotes: "Synthetic competing draft" }),
    ]);
    expectLifecycle("one edit succeeds", results.filter(({ status }) => status === 200).length, 1);
    expectLifecycle("one stale edit is rejected", results.filter(({ status }) => status === 409).length, 1);
    const summaryAfter = await api.adminRequest(`${adminPath}/summary`, "GET");
    expectLifecycle("read updated summary status", summaryAfter.status, 200);
    expectLifecycle("today's follow-up count increases", summaryAfter.body.dueToday, summaryBefore.body.dueToday + 1);
    const next = all.body.items.find(({ id }) => id === secondID);
    const closed = await api.adminRequest(adminPath, "PATCH", { id: secondID, expectedUpdatedAt: next?.updatedAt, status: "closed" });
    expectLifecycle("close enquiry status", closed.status, 200);
    expectLifecycle("trash closed enquiry status", (await api.adminRequest(adminPath, "DELETE", { id: secondID, action: "trash" })).status, 200);
    const trashed = await api.adminRequest(`${adminPath}/summary`, "GET");
    expectLifecycle("read summary with Trash status", trashed.status, 200);
    expectLifecycle("Trash count increases", trashed.body.trash, summaryBefore.body.trash + 1);
    expectLifecycle("active total excludes Trash", trashed.body.total, summaryBefore.body.total - 1);
  });

  await check("admin workspace uses Kolkata dates, actionable filters and a private conflict response", async () => {
    const request = async (operation, expected, method, body, path = adminPath) => {
      const reply = await api.adminRequest(path, method, body);
      expectLifecycle(`${operation} HTTP status`, reply.status, expected);
      expectLifecycle(`${operation} private cache policy`, reply.headers.get("cache-control") === "no-store, private", true);
      return reply.body;
    };
    const summary = () => request("workspace summary", 200, "GET", undefined, `${adminPath}/summary`);
    const before = await summary();
    const range = () => request("Kolkata analytics range", 200, "GET", undefined,
      `${adminPath}/summary?dateFrom=2026-01-01&dateTo=2026-01-01&recent=0`);
    const rangeBefore = await range();
    const daysFromToday = (offset) => {
      const day = new Date(`${before.asOfDate}T00:00:00Z`);
      day.setUTCDate(day.getUTCDate() + offset);
      return day.toISOString().slice(0, 10);
    };
    const search = "3b2 workspace";
    const origin = "entry:calculator-bmi";
    const rows = [
      ["overdue", "new", -1, "2026-01-01T18:29:59.999999Z"],
      ["due today", "contacted", 0, "2026-01-01T18:30:00.000000Z"],
      ["consultation", "consultation_scheduled", 1, "2026-01-03T00:00:00Z"],
      ["closed", "closed", 0, "2026-01-03T00:00:00Z"],
      ["trash", "closed", -1, "2026-01-03T00:00:00Z"],
    ];
    const records = [];
    for (const [label, status, offset, submittedAt] of rows) {
      const payload = fixtures.make(`${search} ${label}`, {
        selectedServiceCategory: "metabolic-bone-health", source: origin,
      });
      const id = assertAccepted(await api.submit(payload));
      records.push({ id, label, status, offset, submittedAt, name: payload.fullName });
    }
    await sql.transaction((tx) => records.map(({ id, name, submittedAt }) => tx`
      UPDATE public.enquiries SET submitted_at = ${submittedAt}::timestamptz WHERE id = ${id} AND full_name = ${name}
    `));
    const list = (filters = {}) => request("filtered workspace listing", 200, "POST", { search, ...filters });
    const initial = await list();
    expectLifecycle("initial fixture count", initial.total, 5);
    expectLifecycle("workspace and summary agree on the Kolkata date", initial.asOfDate === before.asOfDate, true);
    const patch = (expected, body) => request("workspace edit", expected, "PATCH", body);
    const edits = [];
    for (const { id, label, status, offset } of records) {
      const revision = initial.items.find((enquiry) => enquiry.id === id)?.updatedAt;
      const date = daysFromToday(offset);
      const result = await patch(200, { id, expectedUpdatedAt: revision, status, nextFollowUpAt: date, adminNotes: "Synthetic saved note" });
      edits.push({ id, label, date, responseDate: result.enquiry?.nextFollowUpAt, revision, updatedAt: result.enquiry?.updatedAt });
    }
    const storageRows = await sql`
      SELECT id, to_char(next_follow_up_at::timestamp, 'YYYY-MM-DD') AS follow_up_date, source, selected_service_category
      FROM public.enquiries WHERE id = ANY(${edits.map(({ id }) => id)}::text[])
    `;
    const storedDates = new Map(storageRows.map(({ id, follow_up_date }) => [id, follow_up_date]));
    expectLifecycle("readback covers all run-scoped follow-up fixtures", storedDates.size, edits.length);
    expectLifecycle("PostgreSQL stores the calculator origin and separate service interest", storageRows.every((row) =>
      row.source === origin && row.selected_service_category === "metabolic-bone-health"), true);
    for (const { id, label, date, responseDate } of edits) {
      expectLifecycle(`stored PostgreSQL DATE matches the submitted date for ${label}`, storedDates.get(id) === date, true);
      expectLifecycle(`PATCH response preserves the submitted calendar date for ${label}`, responseDate === date, true);
    }
    const [overdue, today, consultation, closed, trashed] = edits;
    await request("trash closed fixture", 200, "DELETE", { id: trashed.id, action: "trash" });
    const ids = ({ items }) => items.map(({ id }) => id);
    const scheduled = await list({ followUp: "scheduled", sort: "follow-up", pageSize: 2 });
    expectLifecycle("scheduled total excludes closed and trashed rows", scheduled.total, 3);
    expectLifecycle("first page is ordered by earliest follow-up", isDeepStrictEqual(ids(scheduled), [overdue.id, today.id]), true);
    const page2 = await list({ followUp: "scheduled", sort: "follow-up", pageSize: 2, page: 2 });
    expectLifecycle("second page retains the full count", page2.counts?.total, 3);
    expectLifecycle("second page has the upcoming reminder", isDeepStrictEqual(ids(page2), [consultation.id]), true);
    expectLifecycle("list responses preserve all three reminder dates", isDeepStrictEqual(
      [...scheduled.items, ...page2.items].map(({ nextFollowUpAt }) => nextFollowUpAt), [overdue.date, today.date, consultation.date],
    ), true);
    for (const [followUp, expected] of [["overdue", overdue], ["today", today], ["upcoming", consultation]]) {
      expectLifecycle(`${followUp} includes only its eligible reminder`, isDeepStrictEqual(ids(await list({ followUp })), [expected.id]), true);
    }
    expectLifecycle("consultations are limited to the scheduled status", isDeepStrictEqual(ids(await list({ status: "consultation_scheduled" })), [consultation.id]), true);
    expectLifecycle("open enquiries exclude closed and trashed rows", (await list({ status: "open" })).total, 3);
    const detail = await request("authorized private recent detail", 200, "POST", { id: today.id });
    expectLifecycle("body-based detail returns the selected enquiry with its saved date",
      detail.enquiry?.id === today.id && detail.enquiry?.nextFollowUpAt === today.date, true);
    await request("recent detail excludes Trash", 404, "POST", { id: trashed.id });
    expectLifecycle("Trash receives the closed fixture", isDeepStrictEqual(ids(await list({ trashed: true, sort: "trashed" })), [trashed.id]), true);
    for (const [date, expected] of [["2026-01-01", overdue], ["2026-01-02", today]]) {
      const received = await list({ dateFrom: date, dateTo: date });
      expectLifecycle("received date limits include the correct side of IST midnight", isDeepStrictEqual(ids(received), [expected.id]), true);
    }
    const after = await summary();
    for (const [key, increase] of Object.entries({ total: 4, open: 3, new: 1, contacted: 1, consultations: 1, closed: 1, overdue: 1, dueToday: 1, upcoming: 1, trash: 1 })) {
      expectLifecycle(`workspace summary ${key} change`, after[key] - before[key], increase);
    }
    expectLifecycle("service distribution includes all non-Trash fixtures", (after.byCategory["metabolic-bone-health"] ?? 0) - (before.byCategory["metabolic-bone-health"] ?? 0), 4);
    const countAtOrigin = (summary) => summary.bySource[origin] ?? 0;
    const statusAtOrigin = (summary, status) => summary.bySourceStatus[origin]?.[status] ?? 0;
    expectLifecycle("origin distribution includes all non-Trash fixtures", countAtOrigin(after) - countAtOrigin(before), 4);
    for (const status of ["new", "contacted", "consultation_scheduled", "closed"]) {
      expectLifecycle(`origin status count for ${status} excludes Trash`, statusAtOrigin(after, status) - statusAtOrigin(before, status), 1);
    }
    expectLifecycle("recent summaries expose only identifier, name, timestamp, service and status", Array.isArray(after.recent) && after.recent.length === 4 &&
      after.recent.every((entry) => isDeepStrictEqual(Object.keys(entry).sort(), ["category", "fullName", "id", "status", "submittedAt"])), true);
    const rangeAfter = await range();
    expectLifecycle("received-date range counts the row before IST midnight", rangeAfter.total - rangeBefore.total, 1);
    expectLifecycle("received-date range excludes the row at the next IST midnight", rangeAfter.contacted - rangeBefore.contacted, 0);
    expectLifecycle("filtered origin distribution counts the enquiry before IST midnight", countAtOrigin(rangeAfter) - countAtOrigin(rangeBefore), 1);
    expectLifecycle("filtered origin statuses exclude the enquiry at IST midnight", statusAtOrigin(rangeAfter, "contacted") - statusAtOrigin(rangeBefore, "contacted"), 0);
    expectLifecycle("analytics omits recent contact names", Array.isArray(rangeAfter.recent) && rangeAfter.recent.length === 0, true);
    expectLifecycle("workspace listing includes no Snapshot values", /"snapshotAttachment"|"attachment"|"bmi"/.test(JSON.stringify(scheduled)), false);

    const conflict = await patch(409, { id: today.id, expectedUpdatedAt: today.revision, adminNotes: "Synthetic stale note" });
    const editable = ["adminNotes", "id", "nextFollowUpAt", "status", "updatedAt"];
    if (after.appointmentAvailability === "available") editable.push("appointment");
    expectLifecycle("conflict exposes only editable fields and revision", isDeepStrictEqual(Object.keys(conflict.latest ?? {}).sort(),
      editable.sort()), true);
    expectLifecycle("conflict returns the current saved revision", conflict.latest?.updatedAt === today.updatedAt, true);
    expectLifecycle("stale request preserves the saved note", conflict.latest?.adminNotes === "Synthetic saved note", true);
    expectLifecycle("stale request preserves the current follow-up date in the conflict response", conflict.latest?.nextFollowUpAt === today.date, true);
    const cleared = await patch(200, { id: today.id, expectedUpdatedAt: today.updatedAt, nextFollowUpAt: null });
    expectLifecycle("clearing the follow-up leaves the notes and status intact", cleared.enquiry?.nextFollowUpAt === null &&
      cleared.enquiry?.adminNotes === "Synthetic saved note" && cleared.enquiry?.status === "contacted", true);
    expectLifecycle("cleared reminder leaves the due-today filter", (await list({ followUp: "today" })).total, 0);
    expectLifecycle("closed reminder fixture stays closed", (await list({ status: "closed" })).items[0]?.id === closed.id, true);
    const reopened = await patch(200, { id: closed.id, expectedUpdatedAt: closed.updatedAt, status: "new" });
    expectLifecycle("reopening clears the closed filter while preserving the reminder", reopened.enquiry?.nextFollowUpAt === closed.date &&
      (await list({ status: "closed" })).total === 0 && (await list({ status: "open" })).total === 4, true);

    const newOrigins = ["entry:home-service:functional-fitness-life-stages", "direct", "entry:unknown"];
    const beforeAttribution = await summary();
    for (const source of newOrigins) {
      const payload = fixtures.make(`attribution ${source}`, { selectedServiceCategory: "pain-posture-movement", source });
      const id = assertAccepted(await api.submit(payload));
      const entry = await request("authorized enquiry attribution detail", 200, "POST", { id });
      expectLifecycle("authorized detail retains the saved origin and independent service interest", entry.enquiry?.source === source &&
        entry.enquiry?.selectedServiceCategory === "pain-posture-movement", true);
    }
    const afterAttribution = await summary();
    for (const source of newOrigins) {
      expectLifecycle("current, legacy and unknown records remain separate", (afterAttribution.bySource[source] ?? 0) - (beforeAttribution.bySource[source] ?? 0), 1);
    }
  });
}

export async function runConsultationCases({ sql, api, fixtures, check }) {
  const path = "/api/admin/enquiries";
  async function admin(operation, status, method, body, suffix = "") {
    const response = await api.adminRequest(path + suffix, method, body);
    expectLifecycle(`${operation} HTTP status`, response.status, status);
    expectLifecycle(`${operation} private response`, response.headers.get("cache-control") === "no-store, private", true);
    return response.body;
  }
  const detail = async (id) => (await admin("read appointment detail", 200, "POST", { id })).enquiry;
  const summary = () => admin("read appointment counts", 200, "GET", undefined, "/summary");
  const patch = (record, changes, status = 200) => admin("edit appointment fixture", status, "PATCH", {
    id: record.id, expectedUpdatedAt: record.updatedAt, ...changes,
  });

  const label = "005 appointment fixture";
  let before;
  let today;
  let tomorrow;
  let timed;
  let dateOnly;
  let past;
  let legacy;

  await check("migration 005 preserves calendar dates, local times and independent reminders", async () => {
    before = await summary();
    expectLifecycle("appointments available after migration", before.appointmentAvailability === "available", true);
    today = before.asOfDate;
    function offsetDate(offset) {
      const date = new Date(`${today}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + offset);
      return date.toISOString().slice(0, 10);
    }
    tomorrow = offsetDate(1);
    const yesterday = offsetDate(-1);
    async function create(name) {
      const payload = fixtures.make(`${label} ${name}`, { source: "entry:header", selectedServiceCategory: "pain-posture-movement" });
      const id = assertAccepted(await api.submit(payload));
      return detail(id);
    }
    const unscheduled = await create("timed");
    await patch(unscheduled, { appointment: { date: null, time: "09:30" } }, 400);
    await patch(unscheduled, { appointment: { date: today, time: "24:00" } }, 400);
    await patch(unscheduled, { appointment: { date: "2026-02-30", time: null } }, 400);
    expectLifecycle("invalid dates leave the appointment empty", (await detail(unscheduled.id)).appointment.date === null, true);
    timed = (await patch(unscheduled, { appointment: { date: today, time: "09:30" }, nextFollowUpAt: tomorrow })).enquiry;
    expectLifecycle("scheduling updates status, preserving origin and independent interest", timed.status === "consultation_scheduled" &&
      timed.source === "entry:header" && timed.selectedServiceCategory === "pain-posture-movement", true);
    expectLifecycle("timed response preserves exact local values and the reminder", timed.appointment.date === today &&
      timed.appointment.time === "09:30" && timed.nextFollowUpAt === tomorrow, true);
    const [stored] = await sql`
      SELECT to_char(consultation_date::timestamp, 'YYYY-MM-DD') AS date, consultation_time::text AS time,
             to_char(next_follow_up_at::timestamp, 'YYYY-MM-DD') AS reminder
      FROM public.enquiries WHERE id = ${timed.id}
    `;
    expectLifecycle("PostgreSQL DATE and TIME agree with the request", stored?.date === today && stored.time === "09:30:00" && stored.reminder === tomorrow, true);
    dateOnly = (await patch(await create("date-only"), { appointment: { date: tomorrow } })).enquiry;
    expectLifecycle("date-only appointment leaves the time null", dateOnly.appointment.date === tomorrow && dateOnly.appointment.time === null, true);
    past = (await patch(await create("past"), { appointment: { date: yesterday, time: "23:59" } })).enquiry;
    legacy = (await patch(await create("status-only"), { status: "consultation_scheduled" })).enquiry;
    expectLifecycle("status-only workflow still has no date or time", legacy.appointment.date === null && legacy.appointment.time === null, true);
    await assert.rejects(async () => sql`UPDATE public.enquiries SET consultation_time = '11:00'::time WHERE id = ${legacy.id}`, { code: "23514" });
  });

  await check("Kolkata appointment groups and counts agree with stored records", async () => {
    const after = await summary();
    for (const [window, record] of [["today", timed], ["upcoming", dateOnly], ["past", past], ["awaiting", legacy]]) {
      const list = await admin(`list ${window} appointments`, 200, "POST", { search: label, appointmentWindow: window, sort: "appointment" });
      expectLifecycle(`${window} list and total match`, list.total === 1 && list.items[0]?.id === record.id, true);
      expectLifecycle(`${window} aggregate includes the right fixture`, after.appointments[window] - before.appointments[window], 1);
    }
    const contacted = (await patch(past, { status: "contacted" })).enquiry;
    expectLifecycle("workflow status edits retain appointment history", isDeepStrictEqual(contacted.appointment, past.appointment), true);
    const totals = await summary();
    expectLifecycle("workflow status count changes independently of dated appointment counts", totals.consultations === after.consultations - 1 &&
      isDeepStrictEqual(totals.appointments, after.appointments), true);
  });

  await check("concurrent appointment edits, clearing and the Trash lifecycle preserve history", async () => {
    const body = { id: timed.id, expectedUpdatedAt: timed.updatedAt };
    const competing = await Promise.all(["08:15", "14:45"].map((time) => api.adminRequest(path, "PATCH", {
      ...body, appointment: { date: today, time },
    })));
    expectLifecycle("same revision yields one appointment save and one conflict", isDeepStrictEqual(competing.map((reply) => reply.status).sort(), [200, 409]), true);
    const saved = competing.find((reply) => reply.status === 200).body.enquiry;
    const conflict = competing.find((reply) => reply.status === 409);
    expectLifecycle("stale response only discloses private editable data and the saved revision", conflict.headers.get("cache-control") === "no-store, private" &&
      isDeepStrictEqual(Object.keys(conflict.body.latest ?? {}).sort(), ["adminNotes", "appointment", "id", "nextFollowUpAt", "status", "updatedAt"]) &&
      conflict.body.latest?.updatedAt === saved.updatedAt && conflict.body.latest?.appointment?.time === saved.appointment.time, true);
    const cleared = (await patch(saved, { appointment: { date: null } })).enquiry;
    expectLifecycle("clearing date clears time and preserves status and reminder", cleared.appointment.date === null && cleared.appointment.time === null &&
      cleared.status === "consultation_scheduled" && cleared.nextFollowUpAt === tomorrow, true);
    const closed = (await patch(dateOnly, { status: "closed" })).enquiry;
    expectLifecycle("closing retains the appointment", closed.appointment.date === tomorrow, true);
    await patch(closed, { appointment: { date: today } }, 409);
    const listUpcoming = () => admin("list active upcoming appointments", 200, "POST", { search: label, appointmentWindow: "upcoming" });
    expectLifecycle("Closed is excluded from upcoming appointments", (await listUpcoming()).total, 0);
    const trashed = (await admin("trash closed appointment fixture", 200, "DELETE", { id: closed.id, action: "trash" })).enquiry;
    expectLifecycle("Trash retains the date without including it in counts", Boolean(trashed.deletedAt) && trashed.appointment.date === tomorrow &&
      (await summary()).appointments.upcoming === before.appointments.upcoming, true);
    const restored = (await admin("restore appointment fixture", 200, "DELETE", { id: closed.id, action: "restore" })).enquiry;
    expectLifecycle("Restore preserves the Closed status, revision and appointment history", restored.status === "closed" && restored.deletedAt === null &&
      restored.updatedAt !== closed.updatedAt && isDeepStrictEqual(restored.appointment, closed.appointment) && (await listUpcoming()).total === 0, true);
    const reopened = (await patch(restored, { status: "new" })).enquiry;
    expectLifecycle("reopening brings a retained appointment back to the correct group", reopened.status === "new" &&
      reopened.appointment.date === tomorrow && (await listUpcoming()).items[0]?.id === closed.id, true);
  });
}

function fixtureEmail(payload) {
  const email = payload.email.trim().toLowerCase();
  assert.match(email, /@[^@]*\.invalid$/);
  return email;
}

async function clock(sql) {
  const [row] = await sql`SELECT EXTRACT(EPOCH FROM clock_timestamp())::float8 AS epoch`;
  return row.epoch;
}

async function readEnquiries(sql, payload) {
  return sql`
    SELECT id, full_name, email, country_code, phone_number, primary_goal, status,
           submitted_at::text AS submitted_at, created_at::text AS created_at, deleted_at::text AS deleted_at,
           EXTRACT(EPOCH FROM created_at)::float8 AS created_epoch
    FROM public.enquiries
    WHERE email = ${fixtureEmail(payload)}
    ORDER BY created_at, id
  `;
}

async function readKey(sql, payload) {
  const [key] = await sql`
    SELECT idempotency_key, enquiry_id, payload_hash, created_at::text AS created_at
    FROM public.enquiry_idempotency_keys
    WHERE idempotency_key = ${payload.idempotencyKey}
  `;
  return key;
}

async function readFingerprint(sql, fingerprint) {
  const [row] = await sql`
    SELECT fingerprint, created_at::text AS created_at, EXTRACT(EPOCH FROM created_at)::float8 AS created_epoch
    FROM public.enquiry_submission_fingerprints WHERE fingerprint = ${fingerprint}
  `;
  return row;
}

async function readState(sql, fixtures, payload) {
  const [enquiries, key, fingerprint] = await Promise.all([
    readEnquiries(sql, payload),
    readKey(sql, payload),
    readFingerprint(sql, fixtures.fingerprint(payload)),
  ]);
  return { enquiries, key, fingerprint };
}

function assertAccepted(response) {
  assert.equal(response.status, 200);
  assert.equal(response.body?.success, true);
  assert.match(response.body.id, /^[0-9a-f-]{36}$/i);
  assert.deepEqual(Object.keys(response.body).sort(), ["id", "success"]);
  return response.body.id;
}

async function assertPersisted(sql, fixtures, payload, id) {
  const state = await readState(sql, fixtures, payload);
  const enquiry = state.enquiries.find((row) => row.id === id);
  assert.ok(enquiry, "The API must return an ID that exists in PostgreSQL");
  assert.equal(state.key?.enquiry_id, id);
  assert.match(state.key.payload_hash, /^[0-9a-f]{64}$/);
  assert.equal(state.fingerprint?.fingerprint, fixtures.fingerprint(payload));
  assert.match(state.fingerprint.fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(state.key.created_at, enquiry.created_at);
  assert.equal(state.fingerprint.created_at, enquiry.created_at);
  return { ...state, enquiry };
}

export async function runStage5Cases({ sql, api, fixtures, check, phase }) {
  const clientTimeZone = "Australia/Adelaide";
  const discoverySource = "instagram";

  async function admin(body) {
    const reply = await api.adminRequest("/api/admin/enquiries", "POST", body);
    expectLifecycle("authorized admin response status", reply.status, 200);
    expectLifecycle("admin response is private", reply.headers.get("cache-control") === "no-store, private", true);
    return reply.body;
  }

  async function assertUnavailable(payload, message) {
    const reply = await api.submit(payload);
    expectLifecycle("unavailable option HTTP status", reply.status, 503);
    expectLifecycle("unavailable option explains how to retry", isDeepStrictEqual(reply.body, { error: message }), true);
    const { enquiries, key, fingerprint } = await readState(sql, fixtures, payload);
    expectLifecycle("rejected submission leaves no enquiry", enquiries.length, 0);
    expectLifecycle("rejected submission leaves no idempotency key", key === undefined, true);
    expectLifecycle("rejected submission leaves no fingerprint", fingerprint === undefined, true);
  }

  async function assertBlankOptions(payload) {
    const id = assertAccepted(await api.submit(payload));
    const saved = await assertPersisted(sql, fixtures, payload, id);
    expectLifecycle("blank options create exactly one enquiry", saved.enquiries.length, 1);
    const { enquiry } = await admin({ id });
    expectLifecycle("admin retrieves the blank-option enquiry", enquiry?.id === id, true);
    expectLifecycle("admin omits both unprovided fields", !Object.hasOwn(enquiry, "clientTimeZone") &&
      !Object.hasOwn(enquiry, "discoverySource"), true);
  }

  async function assertSavedZone(payload) {
    const id = assertAccepted(await api.submit(payload));
    const saved = await assertPersisted(sql, fixtures, payload, id);
    expectLifecycle("selected time zone creates exactly one enquiry", saved.enquiries.length, 1);
    const [stored] = await sql`
      SELECT client_time_zone FROM public.enquiries WHERE id = ${id} AND email = ${fixtureEmail(payload)}
    `;
    expectLifecycle("PostgreSQL keeps the selected time zone", stored?.client_time_zone === clientTimeZone, true);
    const { enquiry } = await admin({ id });
    expectLifecycle("admin returns the saved time zone", enquiry?.id === id && enquiry.clientTimeZone === clientTimeZone, true);
    expectLifecycle("admin omits discovery before 007", !Object.hasOwn(enquiry, "discoverySource"), true);
  }

  if (phase === "before-006") {
    await check("blank time zone and discovery submit before 006", () => assertBlankOptions(
      fixtures.make("blank optional fields before 006", { clientTimeZone: "", discoverySource: "" }),
    ));
    await check("a selected time zone before 006 returns 503 and clearing it permits the same-key retry", async () => {
      const payload = fixtures.make("selected time zone before 006", { clientTimeZone, discoverySource: "" });
      await assertUnavailable(payload, "Time zone saving is temporarily unavailable. Clear your time zone to send the enquiry, or try again later.");
      await assertBlankOptions({ ...payload, clientTimeZone: "" });
    });
  } else if (phase === "before-007") {
    await check("the selected time zone persists after 006 with discovery blank", () => assertSavedZone(
      fixtures.make("selected time zone after 006", { clientTimeZone, discoverySource: "" }),
    ));
    await check("a selected discovery source before 007 returns 503 and the cleared retry retains the time zone", async () => {
      const payload = fixtures.make("selected discovery before 007", { clientTimeZone, discoverySource });
      await assertUnavailable(payload, "We couldn't save your answer about how you heard about NutriSculpt. Clear that answer to send the enquiry, or try again later.");
      await assertSavedZone({ ...payload, discoverySource: "" });
    });
  } else if (phase === "after-007") {
    await check("combined Stage 5 values persist through a lost response and appear once in private admin", async () => {
      const expected = {
        clientTimeZone,
        discoverySource,
        source: "entry:calculator-bmi",
        selectedServiceCategory: "strength-fitness-performance",
      };
      const matches = (record) => Object.entries(expected).every(([field, value]) => record?.[field] === value);
      const payload = fixtures.make("combined Stage 5 values", expected);
      const webhookBefore = api.webhookCalls();
      // Discard the first HTTP response and recover the persisted ID independently.
      await api.submit(payload);
      const beforeRetry = await readState(sql, fixtures, payload);
      expectLifecycle("first submission creates exactly one enquiry", beforeRetry.enquiries.length, 1);
      const [{ id }] = beforeRetry.enquiries;

    const callsBeforeRetry = api.webhookCalls();
      const replay = await api.submit(payload);
      expectLifecycle("same-key retry returns the first enquiry ID", assertAccepted(replay) === id, true);
    expectLifecycle("same-key retry skips forwarding", api.webhookCalls(), callsBeforeRetry);
      const { enquiries, key, fingerprint } = await assertPersisted(sql, fixtures, payload, id);
      expectLifecycle("retry preserves one enquiry and its protection rows", isDeepStrictEqual({ enquiries, key, fingerprint }, beforeRetry), true);
      expectLifecycle("combined submission forwards once", api.webhookCalls() - webhookBefore, 1);
      const forwarded = api.webhookBodies().at(-1);
      expectLifecycle("forwarding omits time zone and discovery", !Object.hasOwn(forwarded, "clientTimeZone") &&
        !Object.hasOwn(forwarded, "discoverySource"), true);

      const [stored] = await sql`
        SELECT client_time_zone AS "clientTimeZone", discovery_source AS "discoverySource", source,
               selected_service_category AS "selectedServiceCategory"
        FROM public.enquiries WHERE id = ${id} AND email = ${fixtureEmail(payload)}
      `;
      expectLifecycle("PostgreSQL retains all four distinct values", matches(stored), true);
      const { enquiry } = await admin({ id });
      expectLifecycle("admin detail returns all four distinct values", enquiry?.id === id && matches(enquiry), true);
      const list = await admin({ search: fixtureEmail(payload) });
      expectLifecycle("admin list returns exactly one matching enquiry", list.total === 1 && list.items?.length === 1, true);
      expectLifecycle("the listed enquiry retains all four values", list.items[0]?.id === id && matches(list.items[0]), true);
    });

    await check("admin retrieves an older-shaped enquiry with both options omitted", async () => {
      const payload = fixtures.make("older enquiry without optional fields", { source: "homepage" });
      const id = `03b3-${fixtures.runId}-older`;
      const recordedAt = "2025-12-31T18:30:00.000Z";
      // Seed only pre-006 columns. Cleanup tracks the current run's synthetic name.
      const [stored] = await sql`
        INSERT INTO public.enquiries (id, full_name, email, source, submitted_at, created_at, updated_at)
        VALUES (${id}, ${payload.fullName}, ${fixtureEmail(payload)}, ${payload.source},
          ${recordedAt}::timestamptz, ${recordedAt}::timestamptz, ${recordedAt}::timestamptz)
        RETURNING client_time_zone, discovery_source
      `;
      expectLifecycle("older-shaped enquiry has NULL in both new columns", stored?.client_time_zone === null &&
        stored.discovery_source === null, true);
      const { enquiry } = await admin({ id });
      expectLifecycle("admin detail preserves the older enquiry's source and timestamp", enquiry?.id === id &&
        enquiry.source === payload.source && enquiry.submittedAt === recordedAt, true);
      expectLifecycle("admin detail omits both absent options", !Object.hasOwn(enquiry, "clientTimeZone") &&
        !Object.hasOwn(enquiry, "discoverySource"), true);
    });
  } else {
    throw new TestTargetError("Unknown Stage 5 verification phase.");
  }
}

async function assertDuplicate(sql, api, payload, fingerprint) {
  const before = await clock(sql);
  const response = await api.submit(payload);
  const after = await clock(sql);
  const retryAfter = response.headers.get("Retry-After");
  assert.equal(response.status, 429);
  assert.deepEqual(response.body, {
    error: "A similar enquiry was recently submitted. Please wait before sending again.",
  });
  assert.match(retryAfter ?? "", /^\d+$/);
  const seconds = Number(retryAfter);
  const expiration = fingerprint.created_epoch + DUPLICATE_WINDOW_SECONDS;
  assert.ok(seconds >= Math.max(1, Math.ceil(expiration - after)));
  assert.ok(seconds <= Math.ceil(expiration - before));
  assert.equal(await readKey(sql, payload), undefined, "A duplicate must not reserve its key");
  return seconds;
}

async function ageFingerprint(sql, fixtures, payload, minutes) {
  const fingerprint = fixtures.fingerprint(payload);
  const [row] = await sql`
    UPDATE public.enquiry_submission_fingerprints
    SET created_at = clock_timestamp() - ${minutes}::int * INTERVAL '1 minute'
    WHERE fingerprint = ${fingerprint}
    RETURNING fingerprint, created_at::text AS created_at, EXTRACT(EPOCH FROM created_at)::float8 AS created_epoch
  `;
  assert.ok(row, "Expected a fixture fingerprint to advance");
  return row;
}

async function ageKey(sql, payload, id) {
  const [row] = await sql`
    UPDATE public.enquiry_idempotency_keys
    SET created_at = clock_timestamp() - INTERVAL '25 hours'
    WHERE idempotency_key = ${payload.idempotencyKey} AND enquiry_id = ${id}
    RETURNING idempotency_key
  `;
  assert.ok(row, "Expected a fixture key to advance");
}

export async function runSubmissionTests({ sql, api, fixtures, check }) {
  await check("Initial submission, retry and conflict match persisted rows", async () => {
    const original = fixtures.make("submission");
    const formattedEmail = ` ${original.email.toUpperCase()} `;
    const before = await clock(sql);
    const webhookCalls = api.webhookCalls();
    const first = await api.submit({ ...original, email: formattedEmail });
    const enquiryId = assertAccepted(first);
    assert.equal(api.webhookCalls(), webhookCalls + 1, "The original submission forwards once");
    const after = await clock(sql);
    const saved = await assertPersisted(sql, fixtures, original, enquiryId);
    assert.equal(saved.enquiries.length, 1);
    assert.equal(saved.enquiry.email, fixtureEmail(original));
    assert.equal(saved.enquiry.full_name, original.fullName);
    assert.equal(saved.enquiry.primary_goal, original.primaryGoal);
    assert.equal(saved.enquiry.status, "new");
    assert.ok(saved.enquiry.submitted_at);
    assert.ok(saved.enquiry.created_epoch >= before && saved.enquiry.created_epoch <= after);

    const replay = await api.submit(original);
    assert.equal(assertAccepted(replay), enquiryId);
    assert.equal(api.webhookCalls(), webhookCalls + 1, "Only the original submission can forward");

    const changed = { ...original, primaryGoal: `${original.primaryGoal} changed` };
    const conflict = await api.submit(changed);
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body?.success, undefined);
    assert.deepEqual(await readState(sql, fixtures, original), {
      enquiries: saved.enquiries, key: saved.key, fingerprint: saved.fingerprint,
    });
    assert.equal(await readFingerprint(sql, fixtures.fingerprint(changed)), undefined);
    assert.equal(api.webhookCalls(), webhookCalls + 1);
  });

  await check("Normalized duplicates use remaining cooldown without renewing it", async () => {
    const original = fixtures.make("normalized", { countryCode: "+1", phoneNumber: "2025550142" });
    const enquiryId = assertAccepted(await api.submit(original));
    const fingerprint = await ageFingerprint(sql, fixtures, original, 2);
    const originalState = await readState(sql, fixtures, original);
    const formatted = { ...original, email: ` ${original.email.toUpperCase()} `, phoneNumber: "202-555-0142" };
    assert.equal(fixtures.fingerprint(formatted), fingerprint.fingerprint);
    const webhookCalls = api.webhookCalls();
    const first = await assertDuplicate(sql, api, fixtures.withKey(formatted, "duplicate-one"), fingerprint);
    const second = await assertDuplicate(sql, api, fixtures.withKey(formatted, "duplicate-two"), fingerprint);
    assert.ok(first < DUPLICATE_WINDOW_SECONDS);
    assert.ok(second <= first);
    assert.deepEqual(await readState(sql, fixtures, original), originalState);
    assert.deepEqual(originalState.enquiries.map((row) => row.id), [enquiryId]);
    assert.equal(api.webhookCalls(), webhookCalls);
  });

  await check("Returning contact can submit distinct goals and calling codes", async () => {
    const original = fixtures.make("returning", { countryCode: "+1", phoneNumber: "2025550173" });
    const changedGoal = fixtures.withKey({ ...original, primaryGoal: `${original.primaryGoal} changed` }, "goal");
    const changedCountry = fixtures.withKey({ ...original, countryCode: "+44" }, "country");
    const submitted = [];
    for (const payload of [original, changedGoal, changedCountry]) {
      const id = assertAccepted(await api.submit(payload));
      await assertPersisted(sql, fixtures, payload, id);
      submitted.push(id);
    }
    assert.equal(new Set(submitted).size, 3);
    assert.deepEqual(new Set((await readEnquiries(sql, original)).map((row) => row.id)), new Set(submitted));
  });
}

const FAULTS = {
  enquiry: { table: "enquiries", operation: "INSERT", column: "email" },
  key: { table: "enquiry_idempotency_keys", operation: "INSERT", column: "idempotency_key" },
  fingerprint: { table: "enquiry_submission_fingerprints", operation: "INSERT", column: "fingerprint" },
  foreign_key: { table: "enquiry_idempotency_keys", operation: "INSERT", column: "idempotency_key" },
  cleanup: { table: "enquiry_submission_fingerprints", operation: "DELETE", column: "fingerprint" },
};

async function withFixtureFault(sql, runId, stage, value, run) {
  assert.match(runId, /^[a-f0-9]{8,32}$/);
  assert.match(value, /^[a-zA-Z0-9@._+-]+$/);
  const { table, operation, column } = FAULTS[stage];
  const name = `ns_it_${runId}_${stage}`;
  const row = operation === "DELETE" ? "OLD" : "NEW";
  const action = stage === "foreign_key"
    ? `NEW.enquiry_id := 'ns-it-missing-${runId}'; RETURN NEW;`
    : "RAISE EXCEPTION 'controlled 03B-3 fixture failure' USING ERRCODE = '23514';";

  // Names are generated from a validated run ID and fixed stage. Each trigger
  // matches only its fixture's exact contact, key or fingerprint.
  await sql.transaction([
    sql.query(`CREATE FUNCTION public.${name}() RETURNS trigger LANGUAGE plpgsql AS $fault$
      BEGIN ${action} END; $fault$`),
    sql.query(`CREATE TRIGGER ${name} BEFORE ${operation} ON public.${table}
      FOR EACH ROW WHEN (${row}.${column} = '${value}') EXECUTE FUNCTION public.${name}()`),
  ]);
  try {
    await run();
  } finally {
    await sql.transaction([
      sql.query(`DROP TRIGGER ${name} ON public.${table}`),
      sql.query(`DROP FUNCTION public.${name}()`),
    ]);
  }
}

export async function runRollbackTests({ sql, api, fixtures, check }) {
  await check("PostgreSQL rejects an orphan idempotency key with SQLSTATE 23503", async () => {
    const payload = fixtures.make("fk-probe");
    await assert.rejects(async () => sql`
      INSERT INTO public.enquiry_idempotency_keys (idempotency_key, enquiry_id, payload_hash)
      VALUES (${payload.idempotencyKey}, ${`ns-it-missing-${fixtures.runId}`}, ${"0".repeat(64)})
    `, { code: "23503" });
    assert.equal(await readKey(sql, payload), undefined);
  });

  for (const stage of Object.keys(FAULTS)) {
    await check(`Failure at ${stage} rolls back the API submission and permits a retry`, async () => {
      const payload = fixtures.make(`rollback-${stage.replaceAll("_", "-")}`);
      let value = payload.idempotencyKey;
      let expired;
      if (stage === "enquiry") value = fixtureEmail(payload);
      if (stage === "fingerprint") value = fixtures.fingerprint(payload);
      if (stage === "cleanup") {
        expired = fixtures.make("cleanup-fault-marker");
        assertAccepted(await api.submit(expired));
        value = (await ageFingerprint(sql, fixtures, expired, 31)).fingerprint;
      }
      const webhookCalls = api.webhookCalls();
      await withFixtureFault(sql, fixtures.runId, stage, value, async () => {
        const failure = await api.submit(payload);
        assert.equal(failure.status, 500);
        assert.deepEqual(failure.body, { error: GENERIC_SAVE_ERROR });
        assert.deepEqual(await readState(sql, fixtures, payload), {
          enquiries: [], key: undefined, fingerprint: undefined,
        });
        assert.equal(api.webhookCalls(), webhookCalls);
        if (expired) assert.ok(await readFingerprint(sql, value));
      });

      const id = assertAccepted(await api.submit(payload));
      const state = await assertPersisted(sql, fixtures, payload, id);
      assert.equal(state.enquiries.length, 1);
      assert.equal(api.webhookCalls(), webhookCalls + 1);
      if (expired) assert.equal(await readFingerprint(sql, value), undefined);
    });
  }
}

export async function runExpiryTests({ sql, api, fixtures, check }) {
  await check("Ten-minute fingerprint expiry permits a fresh acceptance and restarts the window", async () => {
    const original = fixtures.make("fingerprint-expiry");
    const originalId = assertAccepted(await api.submit(original));
    const expired = await ageFingerprint(sql, fixtures, original, 11);
    assertAccepted(await api.submit(fixtures.make("unrelated-retention-probe")));
    assert.deepEqual(await readFingerprint(sql, expired.fingerprint), expired);

    const fresh = fixtures.withKey(original, "fingerprint-reuse");
    const freshId = assertAccepted(await api.submit(fresh));
    assert.notEqual(freshId, originalId);
    const state = await assertPersisted(sql, fixtures, fresh, freshId);
    assert.equal(state.enquiries.length, 2);
    assert.ok(state.fingerprint.created_epoch > expired.created_epoch);
    await assertDuplicate(sql, api, fixtures.withKey(original, "fingerprint-renewal-duplicate"), state.fingerprint);
    assert.equal(assertAccepted(await api.submit(original)), originalId);
    assert.deepEqual(await readFingerprint(sql, expired.fingerprint), state.fingerprint);
  });

  await check("Expired idempotency key can point to a new enquiry without overwriting the old one", async () => {
    const original = fixtures.make("idempotency-expiry");
    const originalId = assertAccepted(await api.submit(original));
    const state = await assertPersisted(sql, fixtures, original, originalId);
    const changed = { ...original, primaryGoal: `${original.primaryGoal} new request` };
    assert.equal((await api.submit(changed)).status, 409);
    await ageKey(sql, original, originalId);
    const newId = assertAccepted(await api.submit(changed));
    assert.notEqual(newId, originalId);
    const latest = await assertPersisted(sql, fixtures, changed, newId);
    assert.equal(latest.enquiries.length, 2);
    assert.deepEqual(latest.enquiries.find((row) => row.id === originalId), state.enquiry);
    assert.equal(assertAccepted(await api.submit(changed)), newId);
    assert.equal((await api.submit(original)).status, 409);
  });

  await check("Retention cleanup removes aged keys and fingerprints while preserving enquiries", async () => {
    const old = fixtures.make("cleanup-expiry");
    const oldId = assertAccepted(await api.submit(old));
    const live = fixtures.make("cleanup-live");
    assertAccepted(await api.submit(live));
    const liveState = await readState(sql, fixtures, live);
    await ageKey(sql, old, oldId);
    const expired = await ageFingerprint(sql, fixtures, old, 31);

    assertAccepted(await api.submit(fixtures.make("cleanup-expiry-trigger")));
    assert.equal(await readKey(sql, old), undefined);
    assert.equal(await readFingerprint(sql, expired.fingerprint), undefined);
    assert.deepEqual((await readEnquiries(sql, old)).map((row) => row.id), [oldId]);
    assert.deepEqual(await readState(sql, fixtures, live), liveState);
  });

  await check("Trash preserves replays and permanent deletion cascades the fixture key", async () => {
    const payload = fixtures.make("trash-expiry");
    const id = assertAccepted(await api.submit(payload));
    const initial = await assertPersisted(sql, fixtures, payload, id);
    const email = fixtureEmail(payload);
    const trashFixture = () => sql`
      UPDATE public.enquiries SET deleted_at = clock_timestamp(), status = 'closed'
      WHERE id = ${id} AND email = ${email} AND deleted_at IS NULL RETURNING id
    `;

    assert.deepEqual(await trashFixture(), [{ id }]);
    assert.equal(assertAccepted(await api.submit(payload)), id);
    assert.ok((await readEnquiries(sql, payload))[0].deleted_at);
    assert.deepEqual(await readKey(sql, payload), initial.key);

    assert.deepEqual(await sql`
      UPDATE public.enquiries SET deleted_at = NULL
      WHERE id = ${id} AND email = ${email} AND deleted_at IS NOT NULL RETURNING id
    `, [{ id }]);
    assert.equal(assertAccepted(await api.submit(payload)), id);
    assert.equal((await readEnquiries(sql, payload))[0].deleted_at, null);

    assert.deepEqual(await trashFixture(), [{ id }]);
    assert.deepEqual(await sql`
      DELETE FROM public.enquiries
      WHERE id = ${id} AND email = ${email} AND deleted_at IS NOT NULL AND status = 'closed' RETURNING id
    `, [{ id }]);
    assert.deepEqual(await readEnquiries(sql, payload), []);
    assert.equal(await readKey(sql, payload), undefined);
    assert.deepEqual(await readFingerprint(sql, initial.fingerprint.fingerprint), initial.fingerprint);
    await assertDuplicate(sql, api, payload, initial.fingerprint);
  });
}
