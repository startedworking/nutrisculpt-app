import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { neon, neonConfig } from "@neondatabase/serverless";
import {
  ENQUIRY_CATEGORY_ALLOWLIST,
  ENQUIRY_SERVICE_OPTIONS,
  GOAL_ALLOWLIST,
} from "../constants/services.js";
import { ENQUIRY_SOURCE_CODES, enquiryOrigin, submissionAttribution } from "../lib/enquiry-attribution.mjs";
import {
  adminBusinessDate, changedEnquiryFields, conflictingEnquiryFields, enquiryContactActions, followUpBucket,
  formatAdminDate, isAppointmentTime, isCalendarDate, rebaseEnquiryDraft,
} from "../lib/admin-enquiry-workspace.mjs";
import { getDatabaseConfig, __setSqlForTesting, __clearSqlForTesting } from "../lib/db.js";
import { normalizeSnapshotAttachment } from "../lib/snapshot-attachment.mjs";

// Configure local fixtures before importing the storage module, which reads
// the data path at import time. Keep this suite offline even with inherited credentials.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nutrisculpt-enq-test-"));
const tmpFile = path.join(tmpDir, "enquiries.json");
process.env.ENQUIRIES_DATA_PATH = tmpFile;
process.env.NODE_ENV = "test";
delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_POOLED;
neonConfig.fetchFunction = () => {
  throw new Error("Unexpected Neon access in the offline enquiry suite");
};

after(() => {
  fs.rmSync(tmpFile, { force: true });
  fs.rmSync(`${tmpFile}.${process.pid}.tmp`, { force: true });
  fs.rmdirSync(tmpDir);
});

const {
  STATUS_VALUES,
  createEnquiry,
  createEnquiryDb,
  listEnquiries,
  getEnquiryReadErrorCode,
  getEnquiryById,
  updateEnquiry,
  trashEnquiry,
  restoreEnquiry,
  deleteEnquiryPermanently,
  __readLegacyJsonRecords,
  normalizeEmail,
  normalizePhone,
  makeFingerprint,
  makeSubmissionFingerprint,
  hashPayload,
  IDEMPOTENCY_WINDOW_MS,
  DUPLICATE_WINDOW_MS,
} = await import("../lib/enquiries.js");

const VALID_PAYLOAD = {
  fullName: "Jane Doe",
  email: "jane@example.com",
  countryCode: "+1",
  phoneNumber: "555-1234",
  selectedServiceCategory: "strength-fitness-performance",
  selectedServiceCategoryLabel: "Personal Training & Strength Development",
  primaryGoal: "Build strength",
  primaryGoalCategory: "strength",
  coachingPreference: "Online coaching",
  ageGroup: "30–44",
  city: "Nairobi",
  source: "calculator-bmi",
  submittedAt: "2026-01-01T00:00:00Z",
  status: "new",
  adminNotes: "",
  nextFollowUpAt: null,
  contactedAt: null,
  updatedAt: "2026-01-01T00:00:00Z",
};

// ---------------------------------------------------------------------------
// Allowlist / validation tests (no DB required)
// ---------------------------------------------------------------------------

test("ENQUIRY_CATEGORY_ALLOWLIST contains all five service categories", () => {
  for (const option of ENQUIRY_SERVICE_OPTIONS) {
    assert.ok(ENQUIRY_CATEGORY_ALLOWLIST.has(option.value));
  }
});

test("ENQUIRY_CATEGORY_ALLOWLIST rejects unknown categories", () => {
  assert.ok(!ENQUIRY_CATEGORY_ALLOWLIST.has("not-a-category"));
  assert.ok(!ENQUIRY_CATEGORY_ALLOWLIST.has("admin"));
  assert.ok(!ENQUIRY_CATEGORY_ALLOWLIST.has("../../etc"));
});

test("GOAL_ALLOWLIST contains expected goal keys", () => {
  for (const key of ["strength", "health", "function", "athletic", "independent", "unsure"]) {
    assert.ok(GOAL_ALLOWLIST.has(key));
  }
});

test("submission attribution allowlists stored codes and forwards older coarse values", () => {
  assert.deepEqual(submissionAttribution("entry:home-service:functional-fitness-life-stages"), {
    source: "entry:home-service:functional-fitness-life-stages",
    replaySource: "entry:home-service:functional-fitness-life-stages",
    forwardingSource: "homepage",
  });
  assert.deepEqual(submissionAttribution(" calculator-bmi "), {
    source: "calculator-bmi", replaySource: "calculator-bmi", forwardingSource: "calculator-bmi",
  });
  for (const value of [undefined, null, "", "https://outside.invalid", "//outside.invalid", "\\\\outside.invalid", "entry:header-extra", ["entry:header"], {}]) {
    assert.deepEqual(submissionAttribution(value), { source: "entry:unknown", replaySource: "direct", forwardingSource: "other" });
  }
});

// ---------------------------------------------------------------------------
// Enquiry creation + persistence (JSON fallback path; no Neon required)
// ---------------------------------------------------------------------------

test("createEnquiry stores a valid enquiry and returns the stored record", async () => {
  const created = await createEnquiry(VALID_PAYLOAD);
  assert.equal(created.fullName, "Jane Doe");
  assert.equal(created.email, "jane@example.com");
  assert.equal(created.selectedServiceCategory, "strength-fitness-performance");
  assert.equal(created.source, "calculator-bmi");
  assert.equal(created.status, "new");
  assert.ok(created.id);
  assert.ok(created.created_at || created.updatedAt);
});

test("stored legacy attribution stays ambiguous and arbitrary old text is unavailable to admin", async () => {
  const previous = fs.readFileSync(tmpFile, "utf8");
  try {
    const legacy = await createEnquiry({ ...VALID_PAYLOAD, source: "direct" });
    assert.equal((await getEnquiryById(legacy.id)).source, "direct");
    assert.deepEqual(enquiryOrigin(legacy.source), { origin: "legacy", label: "Legacy attribution", detail: "direct", detailLabel: "Direct or default tag" });
    const oldSource = "https://unrecorded.example.invalid/?external=free-text";
    const oldRow = { id: "synthetic-legacy-unknown", source: oldSource };
    const data = JSON.parse(fs.readFileSync(tmpFile, "utf8"));
    fs.writeFileSync(tmpFile, JSON.stringify([...data, oldRow]));
    const unknown = await getEnquiryById(oldRow.id);
    assert.equal(unknown.source, "entry:unknown");
    assert.equal(enquiryOrigin(unknown.source).label, "Unknown");
    assert.equal(JSON.parse(fs.readFileSync(tmpFile, "utf8")).find(({ id }) => id === oldRow.id).source, oldSource);
  } finally {
    fs.writeFileSync(tmpFile, previous);
  }
});

test("createEnquiry does not report success unless stored (fetch-by-id round trip)", async () => {
  const created = await createEnquiry({
    ...VALID_PAYLOAD,
    fullName: "Roundtrip User",
    primaryGoal: "Roundtrip persistence check",
  });
  const fetched = await getEnquiryById(created.id);
  assert.ok(fetched, "Stored enquiry must be retrievable by id");
  assert.equal(fetched.fullName, "Roundtrip User");
  assert.equal(fetched.primaryGoal, "Roundtrip persistence check");
});

test("createEnquiry normalizes status to 'new' by default", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Status User" });
  assert.equal(created.status, "new");
  assert.equal(created.adminNotes, "");
  assert.equal(created.nextFollowUpAt, null);
});

test("protected submissions require configured database storage", async () => {
  const email = "protected-submission-fixture@example.com";
  await assert.rejects(createEnquiry({ ...VALID_PAYLOAD, email }, {
    idempotencyKey: "fixture-key",
    fingerprintSecret: "fixture-secret",
  }), { code: "DB_CONFIG_MISSING" });
  assert.deepEqual((await listEnquiries({ search: email })).items, []);
});

test("createEnquiry leaves required-name validation to the route", async () => {
  // The route layer validates fullName; createEnquiry trusts payload. Verify
  // normalizeRecord does not crash on empty name and still stores safely.
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "" });
  assert.equal(created.fullName, "");
});

test("listEnquiries returns newest first", async () => {
  const fixture = { ...VALID_PAYLOAD, email: "order-fixture@example.com" };
  const older = await createEnquiry({ ...fixture, submittedAt: "2026-01-01T00:00:00Z" });
  const newer = await createEnquiry({ ...fixture, submittedAt: "2026-03-01T00:00:00Z" });

  const data = await listEnquiries({ search: fixture.email });
  assert.deepEqual(data.items.map((item) => item.id), [newer.id, older.id]);
});

test("listEnquiries supports status filter", async () => {
  const email = "status-filter-fixture@example.com";
  const newest = await createEnquiry({ ...VALID_PAYLOAD, email });
  await createClosedEnquiry({ email });
  const data = await listEnquiries({ status: "new", search: email });
  assert.deepEqual(data.items.map((item) => item.id), [newest.id]);
});

test("listEnquiries supports category filter", async () => {
  const email = "category-filter-fixture@example.com";
  const category = "metabolic-bone-health";
  const matching = await createEnquiry({ ...VALID_PAYLOAD, email, selectedServiceCategory: category });
  await createEnquiry({ ...VALID_PAYLOAD, email });
  const data = await listEnquiries({ category, search: email });
  assert.deepEqual(data.items.map((item) => item.id), [matching.id]);
});

test("updateEnquiry changes status without erasing other fields", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Update User" });
  assert.equal(created.adminNotes, "", "New enquiries start with empty notes");
  const withNotes = await updateEnquiry(created.id, { adminNotes: "preserve me" });
  assert.equal(withNotes.adminNotes, "preserve me");
  const updated = await updateEnquiry(created.id, { status: "contacted" });
  assert.equal(updated.status, "contacted");
  assert.equal(updated.adminNotes, "preserve me", "Existing notes must not be erased");
  assert.equal(updated.fullName, "Update User", "Other fields must not be erased");
});

test("updateEnquiry saves admin notes without changing status", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Notes User" });
  const updated = await updateEnquiry(created.id, { adminNotes: "Internal follow-up note." });
  assert.equal(updated.adminNotes, "Internal follow-up note.");
  assert.equal(updated.status, "new");
});

test("updateEnquiry saves and persists follow-up date after refresh", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Followup User" });
  await updateEnquiry(created.id, { nextFollowUpAt: "2026-12-01" });
  const refetched = await getEnquiryById(created.id);
  assert.equal(refetched.nextFollowUpAt, "2026-12-01");
});

test("route-layer validation rejects invalid status values", () => {
  // This is the same check performed in app/api/admin/enquiries/route.js PATCH.
  assert.ok(!STATUS_VALUES.includes("not-a-status"));
  assert.ok(!STATUS_VALUES.includes(""));
  assert.ok(STATUS_VALUES.includes("contacted"));
  assert.ok(STATUS_VALUES.includes("new"));
});

test("updateEnquiry normalizes unknown status to 'new' (lenient by design); strict rejection is at route layer", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Norm User" });
  const updated = await updateEnquiry(created.id, { status: "not-a-status" });
  assert.equal(updated.status, "new");
});

test("updateEnquiry returns null for missing id", async () => {
  const result = await updateEnquiry("does-not-exist", { status: "contacted" });
  assert.equal(result, null);
});

test("__readLegacyJsonRecords returns normalized records", async () => {
  const all = await __readLegacyJsonRecords();
  assert.ok(Array.isArray(all));
  assert.ok(all.length >= 1);
});

// ---------------------------------------------------------------------------
// DB config detection (no secret values printed)
// ---------------------------------------------------------------------------

test("getDatabaseConfig reports no database connection configured in this environment", () => {
  const cfg = getDatabaseConfig();
  assert.equal(cfg.hasAny, false);
  assert.equal(cfg.preferred, "none");
  assert.ok(typeof cfg.hasPooled === "boolean");
  assert.ok(typeof cfg.hasDirect === "boolean");
});

// ---------------------------------------------------------------------------
// Soft-delete / Trash tests (JSON fallback path; no Neon required)
// ---------------------------------------------------------------------------

// createEnquiry forces status to "new", so create then update to "closed".
async function createClosedEnquiry(overrides = {}) {
  const created = await createEnquiry({ ...VALID_PAYLOAD, ...overrides });
  return await updateEnquiry(created.id, { status: "closed" });
}

async function readIncludingTrashed(id) {
  return await getEnquiryById(id, { includeTrashed: true });
}

test("closed enquiry can move to Trash", async () => {
  const created = await createClosedEnquiry({ fullName: "To Trash" });
  assert.equal(created.deletedAt, null);
  assert.equal(created.status, "closed");

  const trashed = await trashEnquiry(created.id);
  assert.ok(trashed, "trashEnquiry should return the trashed record");
  assert.equal(trashed.id, created.id);
  assert.equal(trashed.status, "closed", "business status preserved as closed");
  assert.ok(trashed.deletedAt, "deleted_at must be set");
  assert.equal(trashed.adminNotes, "");
  assert.equal(trashed.nextFollowUpAt, null);

  // Direct read confirms the record is trashed.
  const persisted = await readIncludingTrashed(created.id);
  assert.ok(persisted, "trashed record must remain retrievable by id");
  assert.ok(persisted.deletedAt, "persisted deleted_at must be set");
  assert.equal(persisted.status, "closed", "persisted status must remain closed");
});

test("new enquiry cannot move to Trash", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "New User" });
  const result = await trashEnquiry(created.id);
  assert.equal(result, null, "new enquiry must not be trashed");
  const refetched = await getEnquiryById(created.id);
  assert.equal(refetched.deletedAt, null, "deleted_at must remain null");
});

test("contacted enquiry cannot move to Trash", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Contacted User" });
  await updateEnquiry(created.id, { status: "contacted" });
  const result = await trashEnquiry(created.id);
  assert.equal(result, null, "contacted enquiry must not be trashed");
});

test("consultation_scheduled enquiry cannot move to Trash", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Consult User" });
  await updateEnquiry(created.id, { status: "consultation_scheduled" });
  const result = await trashEnquiry(created.id);
  assert.equal(result, null, "consultation_scheduled enquiry must not be trashed");
});

test("trashed enquiry appears in Trash listing", async () => {
  const email = "trash-listing-fixture@example.com";
  const toTrash = await createClosedEnquiry({ fullName: "Trashed One", email });
  const active = await createClosedEnquiry({ fullName: "Active One", email });
  await trashEnquiry(toTrash.id);

  // Direct read confirms the trashed state.
  const persisted = await readIncludingTrashed(toTrash.id);
  assert.ok(persisted.deletedAt, "deleted_at must be set on the trashed record");

  const trashed = await listEnquiries({ trashed: true, search: email });
  assert.equal(trashed.total, 1);
  assert.deepEqual(trashed.items.map((item) => item.id), [toTrash.id]);
  assert.equal(trashed.items[0].deletedAt, persisted.deletedAt);

  const activeListing = await listEnquiries({ search: email });
  assert.equal(activeListing.total, 1);
  assert.deepEqual(activeListing.items.map((item) => item.id), [active.id]);
});

test("restore returns the same enquiry ID and preserves closed status", async () => {
  const created = await createClosedEnquiry({ fullName: "Restore Me" });
  await trashEnquiry(created.id);
  const restored = await restoreEnquiry(created.id);
  assert.ok(restored, "restore should return the restored record");
  assert.equal(restored.id, created.id, "same ID restored");
  assert.equal(restored.deletedAt, null, "deleted_at cleared");
  assert.equal(restored.status, "closed", "status preserved as closed");
  assert.equal(restored.adminNotes, "");

  // Direct read confirms restoration.
  const persisted = await readIncludingTrashed(created.id);
  assert.equal(persisted.deletedAt, null, "persisted deleted_at cleared");
  assert.equal(persisted.status, "closed", "persisted status remains closed");
});

test("restore preserves notes and follow-up data", async () => {
  const created = await createClosedEnquiry({ fullName: "Notes Restore" });
  await updateEnquiry(created.id, { adminNotes: "keep these notes", nextFollowUpAt: "2026-12-15" });
  await trashEnquiry(created.id);
  const restored = await restoreEnquiry(created.id);
  assert.equal(restored.adminNotes, "keep these notes", "admin notes preserved");
  assert.equal(restored.nextFollowUpAt, "2026-12-15", "follow-up date preserved");
});

test("restore returns null for active (non-trashed) enquiry", async () => {
  const created = await createClosedEnquiry({ fullName: "Not Trashed" });
  const result = await restoreEnquiry(created.id);
  assert.equal(result, null, "restoring an active enquiry must return null");
});

test("permanent delete rejects active enquiries", async () => {
  const created = await createClosedEnquiry({ fullName: "Active Delete" });
  const result = await deleteEnquiryPermanently(created.id);
  assert.equal(result, null, "active enquiry must not be permanently deleted");
  assert.ok(await getEnquiryById(created.id), "active enquiry must still exist");
});

test("permanent delete removes only an already-trashed enquiry", async () => {
  const created = await createClosedEnquiry({ fullName: "To Delete" });
  await trashEnquiry(created.id);
  const deleted = await deleteEnquiryPermanently(created.id);
  assert.ok(deleted, "permanent delete should return the deleted record");
  assert.equal(deleted.id, created.id);
  assert.equal(await getEnquiryById(created.id), null, "record must no longer be retrievable");
});

test("permanent delete returns null for unknown id", async () => {
  const result = await deleteEnquiryPermanently("does-not-exist");
  assert.equal(result, null, "unknown id must return null");
});

test("repeated trash requests are handled safely", async () => {
  const created = await createClosedEnquiry({ fullName: "Repeated" });
  await trashEnquiry(created.id);
  const again = await trashEnquiry(created.id);
  assert.equal(again, null, "second trash of already-trashed record returns null");
  const restored = await restoreEnquiry(created.id);
  assert.ok(restored, "restore after repeated trash works");
  const persisted = await readIncludingTrashed(created.id);
  assert.equal(persisted.deletedAt, null, "restored record must not be trashed");
  assert.equal(persisted.status, "closed", "restored record keeps closed status");
});

test("active listing includes a closed enquiry again after restore", async () => {
  const email = "restore-listing-fixture@example.com";
  const alpha = await createClosedEnquiry({ email });
  await trashEnquiry(alpha.id);
  assert.deepEqual((await listEnquiries({ search: email })).items, []);
  await restoreEnquiry(alpha.id);
  const { items } = await listEnquiries({ search: email });
  assert.deepEqual(items.map((item) => item.id), [alpha.id]);
  assert.equal(items[0].status, "closed");
});

// ---------------------------------------------------------------------------
// API action contract tests
// These verify the frontend-to-backend action contract used by the
// Move to Trash / Restore / Permanent Delete flow.
// "move" is NOT a valid action - only "trash", "restore", "delete" are accepted.
// ---------------------------------------------------------------------------

const VALID_TRASH_ACTIONS = new Set(["trash", "restore", "delete"]);

test("API action contract: valid actions are trash/restore/delete only", () => {
  assert.ok(VALID_TRASH_ACTIONS.has("trash"), "'trash' must be a valid action");
  assert.ok(VALID_TRASH_ACTIONS.has("restore"), "'restore' must be a valid action");
  assert.ok(VALID_TRASH_ACTIONS.has("delete"), "'delete' must be a valid action");
  assert.ok(
    !VALID_TRASH_ACTIONS.has("move"),
    "'move' must NOT be a valid action (caused 'Invalid action' error)",
  );
});

test("API action contract: closed enquiry eligible for trash", async () => {
  const created = await createClosedEnquiry({ fullName: "Eligible for trash" });
  const result = await trashEnquiry(created.id);
  assert.ok(result, "closed active enquiry must be eligible for Trash");
  assert.equal(result.status, "closed", "business status preserved as closed");
  assert.ok(result.deletedAt, "deleted_at must be set");
});

test("API action contract: new enquiry rejected for trash", async () => {
  const created = await createEnquiry({
    ...VALID_PAYLOAD,
    fullName: "New enquiry",
    status: "new",
  });
  const result = await trashEnquiry(created.id);
  assert.equal(result, null, "new enquiry must not be trashed");
});

test("API action contract: contacted enquiry rejected for trash", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Contacted enquiry" });
  await updateEnquiry(created.id, { status: "contacted" });
  const result = await trashEnquiry(created.id);
  assert.equal(result, null, "contacted enquiry must not be trashed");
});

test("API action contract: consultation_scheduled enquiry rejected for trash", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Consultation enquiry" });
  await updateEnquiry(created.id, { status: "consultation_scheduled" });
  const result = await trashEnquiry(created.id);
  assert.equal(result, null, "consultation_scheduled enquiry must not be trashed");
});

test("API action contract: restore recognizes trashed enquiry", async () => {
  const created = await createClosedEnquiry({ fullName: "To restore" });
  await trashEnquiry(created.id);
  const restored = await restoreEnquiry(created.id);
  assert.ok(restored, "trashed enquiry must be restorable");
  assert.equal(restored.id, created.id, "same ID restored");
  assert.equal(restored.deletedAt, null, "deleted_at cleared");
  assert.equal(restored.status, "closed", "status preserved as closed");
});

test("API action contract: permanent delete only on trashed enquiry", async () => {
  const created = await createClosedEnquiry({ fullName: "To delete" });
  await trashEnquiry(created.id);
  const deleted = await deleteEnquiryPermanently(created.id);
  assert.ok(deleted, "trashed enquiry must be permanently deletable");
  assert.equal(deleted.id, created.id);
  // Active enquiry cannot be permanently deleted
  const active = await createClosedEnquiry({ fullName: "Active delete attempt" });
  const rejected = await deleteEnquiryPermanently(active.id);
  assert.equal(rejected, null, "active enquiry must not be permanently deleted");
});

// ---------------------------------------------------------------------------
// Anti-spam: contact normalization and fingerprinting
// These are pure functions that do not require a database.
// ---------------------------------------------------------------------------

test("normalizeEmail: trims and lowercases", () => {
  assert.equal(normalizeEmail("  Jane@Example.COM  "), "jane@example.com");
  assert.equal(normalizeEmail("USER+TAG@Gmail.COM"), "user+tag@gmail.com");
  assert.equal(normalizeEmail(""), "");
  assert.equal(normalizeEmail(null), "");
});

test("normalizePhone: combines country code and digits", () => {
  assert.equal(normalizePhone("+1", "555-1234"), "+15551234");
  assert.equal(normalizePhone("+44", " 20 7946 0958 "), "+442079460958");
  assert.equal(normalizePhone("", "555-1234"), "5551234");
  assert.equal(normalizePhone("+1", ""), "");
  assert.equal(normalizePhone("+1", null), "");
});

test("makeFingerprint: produces stable HMAC output", () => {
  const f1 = makeFingerprint("secret", "a", "b", "c");
  const f2 = makeFingerprint("secret", "a", "b", "c");
  assert.equal(f1, f2, "same inputs must produce same fingerprint");
  assert.equal(f1.length, 64, "SHA-256 hex digest is 64 chars");
  const f3 = makeFingerprint("secret", "a", "b", "d");
  assert.notEqual(f1, f3, "different inputs must produce different fingerprints");
  const f4 = makeFingerprint("other", "a", "b", "c");
  assert.notEqual(f1, f4, "different secrets must produce different fingerprints");
});

test("makeSubmissionFingerprint: combines normalized contact + category + goal", () => {
  const f1 = makeSubmissionFingerprint(
    "secret",
    "  Jane@Example.COM  ",
    "+1",
    "555-1234",
    "strength-fitness-performance",
    "Build strength",
  );
  const f2 = makeSubmissionFingerprint(
    "secret",
    "jane@example.com",
    "+1",
    "5551234",
    "strength-fitness-performance",
    "Build strength",
  );
  assert.equal(f1, f2, "normalized inputs must match");
  const f3 = makeSubmissionFingerprint(
    "secret",
    "jane@example.com",
    "+1",
    "5551234",
    "strength-fitness-performance",
    "Different goal",
  );
  assert.notEqual(f1, f3, "different goals must produce different fingerprints");
});

test("hashPayload: produces stable SHA-256 output", () => {
  const p1 = { a: 1, b: "x" };
  const p2 = { b: "x", a: 1 };
  const h1 = hashPayload(p1);
  const h2 = hashPayload(p2);
  assert.equal(h1, h2, "same payload with different key order must hash identically");
  assert.equal(h1.length, 64, "SHA-256 hex digest is 64 chars");
});

test("hashPayload ignores submission time but distinguishes changed enquiry details", () => {
  const original = hashPayload(VALID_PAYLOAD);
  assert.equal(hashPayload({ ...VALID_PAYLOAD, submittedAt: "2026-03-01T00:00:00Z" }), original);
  assert.notEqual(hashPayload({ ...VALID_PAYLOAD, primaryGoal: "Improve mobility" }), original);
});

test("idempotency lasts 24 hours and the duplicate window lasts 10 minutes", () => {
  assert.equal(IDEMPOTENCY_WINDOW_MS, 24 * 60 * 60 * 1000);
  assert.equal(DUPLICATE_WINDOW_MS, 10 * 60 * 1000);
});

// ---------------------------------------------------------------------------
// Production Neon HTTP driver with an in-process response double. The driver
// builds and validates the real requests. The response double never executes SQL.
// ---------------------------------------------------------------------------

const FAKE_DB_URL = "postgresql://fixture:fixture@offline.invalid/enquiries";
const STORAGE_OPTIONS = { idempotencyKey: "fixture-key", fingerprintSecret: "fixture-secret" };
const STORAGE_ROW = {
  id: "stored-enquiry",
  full_name: "Jane Doe",
  email: "jane@example.com",
  status: "new",
  deleted_at: null,
  submitted_at: VALID_PAYLOAD.submittedAt,
  updated_at: VALID_PAYLOAD.updatedAt,
};

function useNeonHttpMock(t, respond, { availability = "migration-required", onSchemaCheck = () => {} } = {}) {
  const calls = [];
  const originalFetch = neonConfig.fetchFunction;
  process.env.DATABASE_URL = FAKE_DB_URL;
  __setSqlForTesting(neon(FAKE_DB_URL));
  neonConfig.fetchFunction = async (_url, request) => {
    const body = JSON.parse(request.body);
    if (/AS appointment_availability\b/.test(body.query)) {
      onSchemaCheck(body.query);
      return Response.json(resultSet({ appointment_availability: 25 }, [[availability]]));
    }
    calls.push({ body, headers: request.headers });
    return respond(body, calls.length);
  };
  t.after(() => {
    delete process.env.DATABASE_URL;
    __clearSqlForTesting();
    neonConfig.fetchFunction = originalFetch;
  });
  return calls;
}

function resultSet(columns = {}, rows = []) {
  const fields = Object.entries(columns).map(([name, dataTypeID]) => ({ name, dataTypeID }));
  return { fields, rows };
}

function outcomeResponse({ queries }, outcome, row = null, retryAfterSeconds = null) {
  const result = resultSet({ outcome: 25, enquiry: 3802, retry_after_seconds: 23 }, [
    [outcome, row === null ? null : JSON.stringify(row), retryAfterSeconds === null ? null : String(retryAfterSeconds)],
  ]);
  return Response.json({
    results: queries.map(({ query }) => /INSERT INTO enquiries\b/i.test(query) ? result : resultSet()),
  });
}

function databaseError(code, message) {
  return Response.json({ code, message }, { status: 400 });
}

test("createEnquiryDb uses one supported Neon batch with ordered transaction locks", async (t) => {
  const calls = useNeonHttpMock(t, (body) => outcomeResponse(body, "created", STORAGE_ROW));
  const created = await createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS);
  assert.equal(created.id, STORAGE_ROW.id);
  assert.equal(created.status, "new");
  assert.equal(created.replayed, undefined);

  assert.equal(calls.length, 1, "locks and writes must share one Neon batch");
  const [{ body: { queries }, headers }] = calls;
  assert.equal(headers["Neon-Batch-Isolation-Level"], "ReadCommitted");
  assert.equal(queries.length, 4);
  const [idempotencyLock, fingerprintLock, submission, cleanup] = queries;
  assert.match(idempotencyLock.query, /pg_advisory_xact_lock\(/i);
  assert.match(fingerprintLock.query, /pg_advisory_xact_lock\(/i);
  assert.notDeepEqual(idempotencyLock.params, fingerprintLock.params);
  assert.match(submission.query, /INSERT INTO enquiries\b/i);
  assert.match(submission.query, /INSERT INTO enquiry_idempotency_keys\b/i);
  assert.match(submission.query, /INSERT INTO enquiry_submission_fingerprints\b/i);
  assert.match(cleanup.query, /FOR UPDATE SKIP LOCKED/i);
  assert.doesNotMatch(cleanup.query, /DELETE FROM enquiries\b/i);
});

test("same-key overlapping submissions use the same locks and map a replay to the original record", async (t) => {
  const originalTimestamp = new Date(VALID_PAYLOAD.submittedAt).toISOString();
  const calls = useNeonHttpMock(t, (body) => outcomeResponse(
    body,
    body.queries[2].params.includes(originalTimestamp) ? "created" : "replay",
    STORAGE_ROW,
  ));

  const [first, replay] = await Promise.all([
    createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS),
    createEnquiryDb({ ...VALID_PAYLOAD, submittedAt: "2026-01-01T00:01:00Z" }, STORAGE_OPTIONS),
  ]);
  assert.equal(first.id, STORAGE_ROW.id);
  assert.equal(replay.id, first.id);
  assert.equal(replay.replayed, true);
  assert.equal(calls.length, 2);
  const [firstBatch, retryBatch] = calls.map(({ body }) => body.queries);
  assert.deepEqual(firstBatch.slice(0, 2), retryBatch.slice(0, 2));
  assert.ok(firstBatch[2].params.includes(hashPayload(VALID_PAYLOAD)));
  assert.ok(retryBatch[2].params.includes(hashPayload(VALID_PAYLOAD)));
});

test("omitted, null and cleared client time zones share the original write and retry hash", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) => outcomeResponse(body, call === 1 ? "created" : "replay", STORAGE_ROW));
  for (const [index, payload] of [VALID_PAYLOAD, { ...VALID_PAYLOAD, clientTimeZone: null }, { ...VALID_PAYLOAD, clientTimeZone: "" }].entries()) {
    const saved = await createEnquiryDb(payload, STORAGE_OPTIONS);
    assert.equal(saved.id, STORAGE_ROW.id);
    assert.equal(Boolean(saved.replayed), index > 0);
    assert.equal(Object.hasOwn(saved, "clientTimeZone"), false);
  }
  const [original, ...retries] = calls.map(({ body }) => body.queries[2]);
  assert.doesNotMatch(original.query, /client_time_zone/);
  assert.equal(original.params[1], hashPayload(VALID_PAYLOAD));
  for (const retry of retries) {
    assert.equal(retry.query, original.query);
    assert.equal(retry.params[1], original.params[1]);
  }
});

test("a chosen time zone is bound in the enquiry transaction and never changes the rapid duplicate fingerprint", async (t) => {
  const clientTimeZone = "America/New_York";
  const selected = { ...VALID_PAYLOAD, clientTimeZone };
  const changed = { ...selected, clientTimeZone: "Asia/Tokyo" };
  const calls = useNeonHttpMock(t, (body, call) => outcomeResponse(
    body,
    ["created", "replay", "conflict", "duplicate"][call - 1],
    call < 3 ? { ...STORAGE_ROW, client_time_zone: clientTimeZone } : null,
    120,
  ));
  const saved = await createEnquiryDb(selected, STORAGE_OPTIONS);
  const replay = await createEnquiryDb({ ...selected, submittedAt: "2026-01-01T00:01:00Z" }, STORAGE_OPTIONS);
  assert.equal(saved.clientTimeZone, clientTimeZone);
  assert.equal(replay.clientTimeZone, clientTimeZone);
  assert.equal(replay.replayed, true);
  await assert.rejects(createEnquiryDb(changed, STORAGE_OPTIONS), { code: "IDEMPOTENCY_CONFLICT" });
  await assert.rejects(createEnquiryDb(changed, { ...STORAGE_OPTIONS, idempotencyKey: "new-time-zone-key" }), {
    code: "DUPLICATE_ENQUIRY", retryAfterSeconds: 120,
  });
  const [original, retry, conflict, duplicate] = calls.map(({ body }) => body.queries);
  assert.match(original[2].query, /deleted_at, client_time_zone\s*\)/);
  assert.equal(original[2].params.at(-1), clientTimeZone);
  assert.equal(original[2].params[1], hashPayload(selected));
  assert.equal(retry[2].params[1], original[2].params[1]);
  assert.equal(conflict[2].params[1], hashPayload(changed));
  assert.notEqual(conflict[2].params[1], original[2].params[1]);
  for (const batch of [retry, conflict, duplicate]) assert.deepEqual(batch[1], original[1]);
});

test("before migration 006 only the selected time zone write is gated, with no fallback insert", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) => {
    if (call === 1) return databaseError("42703", 'column "client_time_zone" of relation "enquiries" does not exist');
    if (call === 2) return databaseError("42703", 'column "selected_service_category" of relation "enquiries" does not exist');
    return outcomeResponse(body, "created", STORAGE_ROW);
  });
  await assert.rejects(createEnquiryDb({ ...VALID_PAYLOAD, clientTimeZone: "+05:30" }, STORAGE_OPTIONS), /Invalid client time zone/);
  assert.equal(calls.length, 0);
  const selected = { ...VALID_PAYLOAD, clientTimeZone: "America/New_York" };
  await assert.rejects(createEnquiryDb(selected, STORAGE_OPTIONS), { code: "CLIENT_TIME_ZONE_MIGRATION_REQUIRED" });
  assert.equal(calls.length, 1);
  await assert.rejects(createEnquiryDb(selected, STORAGE_OPTIONS), { code: "42703" });
  assert.equal(calls.length, 2);
  const cleared = await createEnquiryDb({ ...VALID_PAYLOAD, clientTimeZone: "" }, STORAGE_OPTIONS);
  assert.equal(cleared.id, STORAGE_ROW.id);
  assert.doesNotMatch(calls[2].body.queries[2].query, /client_time_zone/);
  assert.deepEqual(calls[0].body.queries.slice(0, 2), calls[2].body.queries.slice(0, 2));
});

test("unanswered and unsupported discovery sources retain the original write and retry hash", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) => outcomeResponse(body, call === 1 ? "created" : "replay", STORAGE_ROW));
  const attempts = [VALID_PAYLOAD, ...[null, "", "Instagram", "unknown", {}, ["instagram"]].map(
    (discoverySource) => ({ ...VALID_PAYLOAD, discoverySource }),
  )];
  for (const [index, payload] of attempts.entries()) {
    const saved = await createEnquiryDb(payload, STORAGE_OPTIONS);
    assert.equal(Boolean(saved.replayed), index > 0);
    assert.equal(Object.hasOwn(saved, "discoverySource"), false);
  }
  const [original, ...retries] = calls.map(({ body }) => body.queries[2]);
  assert.doesNotMatch(original.query, /discovery_source/);
  assert.equal(original.params[1], hashPayload(VALID_PAYLOAD));
  for (const retry of retries) {
    assert.equal(retry.query, original.query);
    assert.equal(retry.params[1], original.params[1]);
  }
});

test("discovery and time zone coexist in the transaction without changing attribution or duplicate matching", async (t) => {
  const selected = { ...VALID_PAYLOAD, source: "entry:calculator-bmi", clientTimeZone: "America/New_York", discoverySource: "web-search" };
  const changed = { ...selected, discoverySource: "recommendation" };
  const calls = useNeonHttpMock(t, (body, call) => outcomeResponse(
    body,
    ["created", "replay", "conflict", "duplicate"][call - 1],
    call < 3 ? { ...STORAGE_ROW, source: selected.source, client_time_zone: selected.clientTimeZone, discovery_source: selected.discoverySource } : null,
    120,
  ));
  const saved = await createEnquiryDb(selected, STORAGE_OPTIONS);
  const retry = await createEnquiryDb({ ...selected, submittedAt: "2026-01-01T00:01:00Z" }, STORAGE_OPTIONS);
  assert.equal(saved.source, selected.source);
  assert.equal(saved.clientTimeZone, selected.clientTimeZone);
  assert.equal(saved.discoverySource, selected.discoverySource);
  assert.deepEqual(retry, { ...saved, replayed: true });
  await assert.rejects(createEnquiryDb(changed, STORAGE_OPTIONS), { code: "IDEMPOTENCY_CONFLICT" });
  await assert.rejects(createEnquiryDb(changed, { ...STORAGE_OPTIONS, idempotencyKey: "new-discovery-key" }), {
    code: "DUPLICATE_ENQUIRY", retryAfterSeconds: 120,
  });
  const [original, replay, conflict, duplicate] = calls.map(({ body }) => body.queries);
  assert.match(original[2].query, /deleted_at, client_time_zone, discovery_source\s*\)/);
  assert.deepEqual(original[2].params.slice(-2), [selected.clientTimeZone, selected.discoverySource]);
  assert.equal(original[2].params[17], selected.source);
  assert.equal(original[2].params[1], hashPayload(selected));
  assert.equal(replay[2].params[1], original[2].params[1]);
  assert.equal(conflict[2].params[1], hashPayload(changed));
  assert.notEqual(conflict[2].params[1], original[2].params[1]);
  for (const batch of [replay, conflict, duplicate]) assert.deepEqual(batch[1], original[1]);
});

test("before migration 007 a chosen discovery source fails without a fallback write", async (t) => {
  const clientTimeZone = "America/New_York";
  const calls = useNeonHttpMock(t, (body, call) => call === 1
    ? databaseError("42703", 'column "discovery_source" of relation "enquiries" does not exist')
    : outcomeResponse(body, "created", { ...STORAGE_ROW, client_time_zone: clientTimeZone }));
  const selected = { ...VALID_PAYLOAD, clientTimeZone, discoverySource: "youtube" };
  await assert.rejects(createEnquiryDb(selected, STORAGE_OPTIONS), { code: "DISCOVERY_SOURCE_MIGRATION_REQUIRED" });
  assert.equal(calls.length, 1);
  const cleared = await createEnquiryDb({ ...selected, discoverySource: "" }, STORAGE_OPTIONS);
  assert.equal(cleared.clientTimeZone, clientTimeZone);
  assert.equal(Object.hasOwn(cleared, "discoverySource"), false);
  assert.equal(calls.length, 2);
  assert.doesNotMatch(calls[1].body.queries[2].query, /discovery_source/);
  assert.match(calls[1].body.queries[2].query, /deleted_at, client_time_zone/);
  assert.deepEqual(calls[0].body.queries.slice(0, 2), calls[1].body.queries.slice(0, 2));
});

test("untagged older requests replay the previous default and persist Unknown for new enquiries", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) => outcomeResponse(body, call === 1 ? "replay" : "created", {
    ...STORAGE_ROW, source: call === 1 ? "direct" : "entry:unknown",
  }));
  const { source, replaySource } = submissionAttribution(undefined);
  const request = { ...VALID_PAYLOAD, source };
  const replay = await createEnquiryDb(request, { ...STORAGE_OPTIONS, replaySource });
  const created = await createEnquiryDb(request, { ...STORAGE_OPTIONS, replaySource, idempotencyKey: "untagged-new-key" });
  assert.equal(replay.replayed, true);
  assert.equal(replay.source, "direct");
  assert.equal(created.source, "entry:unknown");
  for (const { body } of calls) {
    const binding = body.queries[2].params;
    assert.equal(binding[1], hashPayload({ ...VALID_PAYLOAD, source: "direct" }));
    assert.ok(binding.includes("entry:unknown"));
  }
});

test("same key and conflicting payload holds the same idempotency lock and reports a conflict", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) =>
    outcomeResponse(body, call === 1 ? "created" : "conflict", call === 1 ? STORAGE_ROW : null),
  );
  const changed = { ...VALID_PAYLOAD, primaryGoal: "Improve mobility" };

  await createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS);
  await assert.rejects(createEnquiryDb(changed, STORAGE_OPTIONS), { code: "IDEMPOTENCY_CONFLICT" });
  assert.equal(calls.length, 2);
  const [original, conflict] = calls.map(({ body }) => body.queries);
  assert.deepEqual(original[0], conflict[0]);
  assert.notDeepEqual(original[1].params, conflict[1].params);
  assert.ok(conflict[2].params.includes(hashPayload(changed)));
});

test("different keys for matching contacts and goals share a fingerprint lock and report a remaining cooldown", async (t) => {
  const calls = useNeonHttpMock(t, (body) => body.queries[0].params[0] === STORAGE_OPTIONS.idempotencyKey
    ? outcomeResponse(body, "created", STORAGE_ROW)
    : outcomeResponse(body, "duplicate", null, 245),
  );
  const results = await Promise.allSettled([
    createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS),
    createEnquiryDb({ ...VALID_PAYLOAD, phoneNumber: "5551234", source: "entry:calculator-bmi" }, { ...STORAGE_OPTIONS, idempotencyKey: "another-key" }),
  ]);
  assert.equal(results[0].status, "fulfilled");
  assert.equal(results[1].status, "rejected");
  assert.equal(results[1].reason.code, "DUPLICATE_ENQUIRY");
  assert.equal(results[1].reason.retryAfterSeconds, 245);
  assert.equal(calls.length, 2);
  const [firstBatch, duplicateBatch] = calls.map(({ body }) => body.queries);
  assert.notDeepEqual(firstBatch[0].params, duplicateBatch[0].params);
  assert.deepEqual(firstBatch[1], duplicateBatch[1]);
});

test("a failed database batch propagates the error and retries the same lock keys", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) => call === 1
    ? databaseError("23514", "enquiry violates a check constraint")
    : outcomeResponse(body, "created", STORAGE_ROW),
  );

  await assert.rejects(createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS), { code: "23514" });
  assert.equal(calls.length, 1, "failure must not trigger another insert outside the batch");
  const retry = await createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS);
  assert.equal(retry.id, STORAGE_ROW.id);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].body.queries.slice(0, 2), calls[1].body.queries.slice(0, 2));
});

const SNAPSHOT_ATTACHMENT = {
  version: 1, acknowledged: true, unitSystem: "metric", sections: { body: { bmi: 22.9, waistRatio: 0.48 } },
};

test("attachment persists in the same transaction and only the new enquiry ID can associate it", async (t) => {
  const calls = useNeonHttpMock(t, (body) => outcomeResponse(body, "created", STORAGE_ROW));
  const created = await createEnquiry(VALID_PAYLOAD, { ...STORAGE_OPTIONS, snapshotAttachment: SNAPSHOT_ATTACHMENT });
  assert.equal(created.id, STORAGE_ROW.id);
  assert.equal(Object.hasOwn(created, "snapshotAttachment"), false);
  assert.equal(calls.length, 1);
  const [{ body: { queries }, headers }] = calls;
  assert.equal(headers["Neon-Batch-Isolation-Level"], "ReadCommitted");
  const [, , enquiry, savingAttachment, cleanup] = queries;
  assert.equal(queries.length, 5);
  assert.match(savingAttachment.query, /INSERT INTO enquiry_snapshot_attachments/);
  assert.match(savingAttachment.query, /FROM enquiries WHERE id = \$2/);
  assert.deepEqual(JSON.parse(savingAttachment.params[0]), SNAPSHOT_ATTACHMENT);
  assert.ok(enquiry.params.includes(savingAttachment.params[1]));
  assert.match(cleanup.query, /FOR UPDATE SKIP LOCKED/);
});

test("normalized attachment replays, changed selection conflicts, and differences keep the rapid duplicate lock", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) => outcomeResponse(body,
    ["created", "replay", "conflict", "duplicate"][call - 1],
    call < 3 ? STORAGE_ROW : null, 245));
  const options = { ...STORAGE_OPTIONS, snapshotAttachment: SNAPSHOT_ATTACHMENT };
  const reordered = normalizeSnapshotAttachment({
    sections: { body: { waistRatio: 0.48, bmi: 22.9 } }, unitSystem: "metric", acknowledged: true, version: 1,
  });
  const changed = { ...SNAPSHOT_ATTACHMENT, sections: { body: { bmi: 26 } } };
  assert.equal((await createEnquiryDb(VALID_PAYLOAD, options)).id, STORAGE_ROW.id);
  const replay = await createEnquiryDb(VALID_PAYLOAD, { ...options, snapshotAttachment: reordered });
  assert.equal(replay.id, STORAGE_ROW.id);
  assert.equal(replay.replayed, true);
  await assert.rejects(createEnquiryDb(VALID_PAYLOAD, { ...options, snapshotAttachment: changed }), { code: "IDEMPOTENCY_CONFLICT" });
  await assert.rejects(createEnquiryDb(VALID_PAYLOAD, {
    ...options, idempotencyKey: "changed-key", snapshotAttachment: changed,
  }), { code: "DUPLICATE_ENQUIRY", retryAfterSeconds: 245 });
  const [initial, retried, conflicting, duplicate] = calls.map(({ body }) => body.queries);
  assert.equal(initial[2].params[1], retried[2].params[1]);
  assert.notEqual(initial[2].params[1], conflicting[2].params[1]);
  assert.notEqual(initial[2].params[1], hashPayload(VALID_PAYLOAD));
  for (const batch of [retried, conflicting, duplicate]) assert.deepEqual(initial[1], batch[1]);
  assert.notEqual(initial[0].params[0], duplicate[0].params[0]);
});

test("attachment storage failure fails the whole batch with no fallback, and allows a retry", async (t) => {
  const calls = useNeonHttpMock(t, (body, call) => call === 1
    ? databaseError("42P01", 'relation "enquiry_snapshot_attachments" does not exist')
    : outcomeResponse(body, "created", STORAGE_ROW));
  const options = { ...STORAGE_OPTIONS, snapshotAttachment: SNAPSHOT_ATTACHMENT };
  await assert.rejects(createEnquiry(VALID_PAYLOAD, options), { code: "42P01" });
  assert.equal(calls.length, 1);
  const retry = await createEnquiry(VALID_PAYLOAD, options);
  assert.equal(retry.id, STORAGE_ROW.id);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].body.queries.slice(0, 2), calls[1].body.queries.slice(0, 2));
});

for (const relation of ["enquiry_idempotency_keys", "enquiry_submission_fingerprints"]) {
  test(`missing ${relation} fails without a fallback write`, async (t) => {
    const calls = useNeonHttpMock(t, () => databaseError("42P01", `relation "${relation}" does not exist`));
    await assert.rejects(createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS), { code: "ENQUIRY_PROTECTION_UNAVAILABLE" });
    assert.equal(calls.length, 1);
  });
}

test("an unrelated missing relation remains a database error", async (t) => {
  const calls = useNeonHttpMock(t, () => databaseError("42P01", 'relation "enquiries" does not exist'));
  await assert.rejects(createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS), { code: "42P01" });
  assert.equal(calls.length, 1);
});

test("an empty database response cannot report that an enquiry was saved", async (t) => {
  useNeonHttpMock(t, ({ queries }) => Response.json({ results: queries.map(() => resultSet()) }));
  await assert.rejects(createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS));
});

test("the SQL expires keys and fingerprints and writes protection only for inserted enquiries", async (t) => {
  const calls = useNeonHttpMock(t, (body) => outcomeResponse(body, "created", STORAGE_ROW));
  await createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS);
  const [, , submission, cleanup] = calls[0].body.queries;

  assert.match(submission.query, /clock_timestamp\(\) AS checked_at/i);
  assert.match(submission.query, /k\.created_at > s\.checked_at - s\.key_window/i);
  assert.match(submission.query, /f\.created_at > s\.checked_at - s\.duplicate_window/i);
  assert.match(submission.query, /f\.created_at \+ s\.duplicate_window AS expires_at/i);
  assert.match(submission.query, /NOT EXISTS \(SELECT FROM existing_key\)\s+AND NOT EXISTS \(SELECT FROM recent_fingerprint\)/i);
  assert.match(submission.query, /SELECT s\.idempotency_key, i\.id, s\.payload_hash, s\.checked_at\s+FROM inserted i\b/i);
  assert.match(submission.query, /SELECT s\.fingerprint, s\.checked_at\s+FROM inserted\b/i);
  assert.match(submission.query, /ON CONFLICT \(idempotency_key\) DO UPDATE/i);
  assert.match(submission.query, /ON CONFLICT \(fingerprint\) DO UPDATE/i);
  assert.match(submission.query, /CEIL\(EXTRACT\(EPOCH FROM \(f\.expires_at - s\.checked_at\)\)\)/i);
  assert.deepEqual(submission.params.slice(3, 5), ["86400", "600"]);
  assert.deepEqual(cleanup.params, ["86400", "1800"]);
});

test("a replay returns the stored record even when it is in Trash", async (t) => {
  const deletedAt = "2026-01-01T00:04:00.000Z";
  useNeonHttpMock(t, (body) => outcomeResponse(body, "replay", {
    ...STORAGE_ROW,
    status: "closed",
    deleted_at: deletedAt,
  }));
  const replay = await createEnquiryDb(VALID_PAYLOAD, STORAGE_OPTIONS);
  assert.equal(replay.replayed, true);
  assert.equal(replay.id, STORAGE_ROW.id);
  assert.equal(replay.status, "closed");
  assert.equal(replay.deletedAt, deletedAt);
});

test("SQL calls without storage options issue no advisory lock queries", async (t) => {
  const calls = useNeonHttpMock(t, (body) => outcomeResponse(body, "created", STORAGE_ROW));
  const created = await createEnquiryDb(VALID_PAYLOAD);
  assert.equal(created.id, STORAGE_ROW.id);
  assert.equal(calls.length, 1);
  const { queries } = calls[0].body;
  assert.equal(queries.length, 2);
  assert.deepEqual(queries[0].params.slice(0, 3), [null, null, null]);
});

test("database listing binds all filters consistently across its SQL queries", async (t) => {
  const calls = useNeonHttpMock(t, ({ query }) => {
    if (/GROUP BY selected_service_category/i.test(query)) {
      return Response.json(resultSet({ category: 25, count: 23 }, [["metabolic-bone-health", "1"]]));
    }
    if (/COUNT\(\*\) FILTER/i.test(query)) {
      return Response.json(resultSet({ total: 23, closed: 23 }, [["1", "1"]]));
    }
    if (/COUNT\(\*\)/i.test(query)) {
      return Response.json(resultSet({ count: 23 }, [["1"]]));
    }
    return Response.json(resultSet({ id: 25, status: 25, deleted_at: 25, client_time_zone: 25, discovery_source: 25 }, [
      ["trashed-id", "closed", "2026-01-01T00:00:00Z", "America/New_York", "recommendation"],
    ]));
  });

  const list = await listEnquiries({
    search: "Fixture",
    status: "closed",
    category: "metabolic-bone-health",
    dateFrom: "2026-01-01",
    dateTo: "2026-03-01",
    page: 2,
    pageSize: 3,
    trashed: true,
  });

  const expectedFilters = ["closed", "metabolic-bone-health", "fixture", "2026-01-01", "2026-03-01"];
  assert.equal(calls.length, 4);
  for (const { body: { query, params } } of calls) {
    assert.doesNotMatch(query, /enquiry_snapshot_attachments/i);
    assert.match(query, /deleted_at IS NOT NULL/i);
    assert.match(query, /status = \$1 AND selected_service_category = \$2/i);
    assert.match(query, /strpos\(LOWER\(full_name\), \$3\) > 0/);
    assert.match(query, /submitted_at >= \(\$4::date::timestamp AT TIME ZONE 'Asia\/Kolkata'\)/);
    assert.match(query, /submitted_at < \(\(\$5::date \+ 1\)::timestamp AT TIME ZONE 'Asia\/Kolkata'\)/);
    const placeholders = new Set(Array.from(query.matchAll(/\$(\d+)/g), ([, index]) => Number(index)));
    assert.deepEqual([...placeholders], params.map((_, index) => index + 1));
    assert.deepEqual(params.slice(0, 5), expectedFilters);
    if (/ORDER BY/i.test(query)) {
      assert.match(query, /to_jsonb\(enquiries\)->>'client_time_zone' AS client_time_zone/);
      assert.match(query, /to_jsonb\(enquiries\)->>'discovery_source' AS discovery_source/);
      assert.match(query, /ORDER BY submitted_at DESC NULLS LAST, created_at DESC, id DESC\s+LIMIT \$6 OFFSET \$7/i);
      assert.deepEqual(params.slice(5), ["3", "3"]);
    } else {
      assert.doesNotMatch(query, /client_time_zone|discovery_source/);
    }
  }
  assert.deepEqual(list.items.map(({ id }) => id), ["trashed-id"]);
  assert.equal(list.items[0].deletedAt, "2026-01-01T00:00:00.000Z");
  assert.equal(list.items[0].clientTimeZone, "America/New_York");
  assert.equal(list.items[0].discoverySource, "recommendation");
  assert.equal(list.total, 1);
  assert.equal(list.counts.closed, 1);
  assert.deepEqual(list.byCategory, { "metabolic-bone-health": 1 });
});

test("admin data retrieval classifies connection and schema failures without logging details", () => {
  assert.equal(getEnquiryReadErrorCode({ code: "DB_CONFIG_MISSING" }), "DB_CONFIG_MISSING");
  assert.equal(getEnquiryReadErrorCode({ code: "42703", message: "Synthetic private schema detail" }), "42703");
  assert.equal(getEnquiryReadErrorCode({ sourceError: { cause: { code: "ENOTFOUND" } } }), "ENOTFOUND");
  assert.equal(getEnquiryReadErrorCode({ sourceError: { message: "Synthetic private transport detail" } }), "DATABASE_TRANSPORT");
  assert.equal(getEnquiryReadErrorCode({ code: "Synthetic private code" }), "UNCLASSIFIED");
});

test("database open enquiries exclude Closed and Trash across the list and its totals", async (t) => {
  const calls = useNeonHttpMock(t, () => Response.json(resultSet()));
  await listEnquiries({ status: "open" });
  assert.equal(calls.length, 4);
  for (const { body: { query, params } } of calls) {
    assert.match(query, /WHERE deleted_at IS NULL AND status IS DISTINCT FROM 'closed'/);
    assert.ok(params.every((value) => value !== "open"));
  }
});

test("follow-up and consultation SQL binds one Kolkata day across records, counts and pagination", async (t) => {
  const calls = useNeonHttpMock(t, () => Response.json(resultSet()));
  const result = await listEnquiries({ status: "consultation_scheduled", followUp: "today", sort: "follow-up", page: 2, pageSize: 2 });
  assert.equal(calls.length, 4);
  assert.ok(isCalendarDate(result.asOfDate));
  for (const { body: { query, params } } of calls) {
    assert.match(query, /deleted_at IS NULL AND status = \$1 AND status <> 'closed' AND next_follow_up_at IS NOT NULL AND next_follow_up_at = \$2::date/);
    assert.deepEqual(params.slice(0, 2), ["consultation_scheduled", result.asOfDate]);
    if (/ORDER BY/i.test(query)) {
      assert.match(query, /ORDER BY enquiries\.next_follow_up_at ASC NULLS LAST, submitted_at DESC NULLS LAST, created_at DESC, id DESC\s+LIMIT \$3 OFFSET \$4/);
      assert.deepEqual(params.slice(2), ["2", "2"]);
    } else {
      assert.equal(params.length, 2);
    }
  }
});

test("admin summary uses a single Kolkata date and limits only the recent projection", async (t) => {
  const recent = [{ id: "synthetic-recent", fullName: "Synthetic Recent", status: "new", category: "not-sure", submittedAt: "2026-01-01T18:30:00+00:00" }];
  const statuses = { new: 1, contacted: 3, consultation_scheduled: 5, closed: 17, other: 0 };
  const calls = useNeonHttpMock(t, () => Response.json(resultSet(
    { total: 23, open: 23, dueToday: 23, trash: 23, byCategory: 3802, bySource: 3802, bySourceStatus: 3802, recent: 3802 },
    [["26", "21", "2", "4", '{"not-sure":26}', '{"entry:direct":26}', JSON.stringify({ "entry:direct": statuses }), JSON.stringify(recent)]],
  )));
  const { getAdminEnquirySummary } = await import("../lib/enquiries.js");
  assert.deepEqual(await getAdminEnquirySummary(), {
    total: 26, open: 21, dueToday: 2, trash: 4, byCategory: { "not-sure": 26 },
    bySource: { "entry:direct": 26 }, bySourceStatus: { "entry:direct": statuses }, recent,
    appointmentAvailability: "migration-required", appointments: null,
  });
  assert.equal(calls.length, 1);
  const { query, params } = calls[0].body;
  assert.match(query, /deleted_at IS NULL/);
  assert.match(query, /deleted_at IS NOT NULL/);
  assert.match(query, /statement_timestamp\(\) AT TIME ZONE \$1/);
  assert.deepEqual(params.slice(0, 5), ["Asia/Kolkata", null, null, "Asia/Kolkata", "true"]);
  assert.equal(params[5], `{${ENQUIRY_SOURCE_CODES.map((code) => `"${code}"`).join(",")}}`);
  assert.equal(params[6], "entry:unknown");
  assert.match(query, /CASE WHEN source = ANY\(\$6::text\[\]\) THEN source\s+ELSE \$7::text END AS origin/);
  assert.match(query, /FROM active GROUP BY 1/);
  assert.match(query, /jsonb_object_agg\(origin, jsonb_build_object\(\s*'new', new, 'contacted', contacted, 'consultation_scheduled', consultation_scheduled, 'closed', closed, 'other', other/);
  assert.match(query, /COUNT\(\*\) FILTER \(WHERE status IS DISTINCT FROM 'closed'\)::int AS "open"/);
  assert.match(query, /status <> 'closed' AND next_follow_up_at = today/);
  assert.match(query, /status <> 'closed' AND next_follow_up_at < today/);
  assert.match(query, /status <> 'closed' AND next_follow_up_at > today/);
  assert.match(query, /jsonb_build_object\(\s*'id', recent.id, 'fullName', enquiry.full_name, 'submittedAt', recent.submitted_at,\s*'category', recent.selected_service_category, 'status', recent.status/);
  assert.equal((query.match(/\bLIMIT\b/g) ?? []).length, 1);
  assert.match(query, /ORDER BY submitted_at DESC, created_at DESC, id DESC LIMIT 4\s+\) recent/);
  assert.doesNotMatch(query, /email|phone_number|admin_notes|primary_goal|attachment|consultation_date|consultation_time/i);
});

test("admin summary analytics binds a half-open Kolkata received-date range and omits recent details", async (t) => {
  const calls = useNeonHttpMock(t, () => Response.json(resultSet({ total: 23, recent: 3802 }, [["2", "[]"]])));
  const { getAdminEnquirySummary } = await import("../lib/enquiries.js");
  assert.deepEqual(await getAdminEnquirySummary({ dateFrom: "2026-01-02", dateTo: "2026-01-03", includeRecent: false }), {
    total: 2, recent: [], appointmentAvailability: "migration-required", appointments: null,
  });
  const { query, params } = calls[0].body;
  assert.equal(calls.length, 1);
  assert.deepEqual(params.slice(0, 5), ["Asia/Kolkata", "2026-01-02", "2026-01-03", "Asia/Kolkata", "false"]);
  assert.match(query, /submitted_at >= \(from_day::timestamp AT TIME ZONE business_zone\)/);
  assert.match(query, /submitted_at < \(\(through_day \+ 1\)::timestamp AT TIME ZONE business_zone\)/);
  assert.match(query, /FROM scoped WHERE deleted_at IS NULL/);
  assert.match(query, /CASE WHEN bounds.include_recent THEN COALESCE/);
});

test("Kolkata calendar dates cross midnight at 18:30 UTC and preserve date-only values", () => {
  const beforeMidnight = adminBusinessDate("2025-12-31T18:29:59.999Z");
  const atMidnight = adminBusinessDate("2025-12-31T18:30:00.000Z");
  const reminder = { status: "contacted", nextFollowUpAt: "2026-01-01" };
  assert.equal(beforeMidnight, "2025-12-31");
  assert.equal(atMidnight, "2026-01-01");
  assert.equal(followUpBucket(reminder, beforeMidnight), "upcoming");
  assert.equal(followUpBucket(reminder, atMidnight), "today");
  assert.equal(followUpBucket(reminder, adminBusinessDate("2026-01-01T18:30:00.000Z")), "overdue");
  assert.equal(adminBusinessDate("invalid"), "");
  assert.equal(isCalendarDate("2024-02-29"), true);
  assert.equal(isCalendarDate("2025-02-29"), false);
  assert.equal(isCalendarDate("0000-01-01"), false);
  assert.match(formatAdminDate("2026-01-01"), /1 Jan 2026/);
  assert.equal(followUpBucket({ status: "new", nextFollowUpAt: "2025-12-31" }, "2026-01-01"), "overdue");
  assert.equal(followUpBucket({ status: "contacted", nextFollowUpAt: "2026-01-01" }, "2026-01-01"), "today");
  assert.equal(followUpBucket({ status: "consultation_scheduled", nextFollowUpAt: "2026-01-02" }, "2026-01-01"), "upcoming");
  assert.equal(followUpBucket({ status: "closed", nextFollowUpAt: "2026-01-01" }, "2026-01-01"), null);
  assert.equal(followUpBucket({ status: "contacted", deletedAt: "2026-01-01", nextFollowUpAt: "2026-01-01" }, "2026-01-01"), null);
  assert.equal(followUpBucket({ status: "contacted", nextFollowUpAt: "" }, "2026-01-01"), null);
});

test("local listing uses Kolkata date limits, upcoming reminders and consultation status", async () => {
  const search = "Synthetic Kolkata listing";
  const before = await createEnquiry({ ...VALID_PAYLOAD, fullName: `${search} before`, submittedAt: "2026-01-01T18:29:59.999Z" });
  const after = await createEnquiry({ ...VALID_PAYLOAD, fullName: `${search} after`, submittedAt: "2026-01-01T18:30:00.000Z" });
  await updateEnquiry(before.id, { status: "closed", nextFollowUpAt: "2099-01-02" }, { expectedUpdatedAt: before.updatedAt });
  await updateEnquiry(after.id, { status: "consultation_scheduled", nextFollowUpAt: "2099-01-01" }, { expectedUpdatedAt: after.updatedAt });
  const jan2 = await listEnquiries({ search, dateFrom: "2026-01-02", dateTo: "2026-01-02" });
  assert.deepEqual(jan2.items.map(({ id }) => id), [after.id]);
  const due = await listEnquiries({ search, followUp: "upcoming", sort: "follow-up" });
  assert.deepEqual(due.items.map(({ id }) => id), [after.id]);
  const consultations = await listEnquiries({ search, status: "consultation_scheduled" });
  assert.deepEqual(consultations.items.map(({ id }) => id), [after.id]);
  assert.deepEqual((await listEnquiries({ search, status: "open" })).items.map(({ id }) => id), [after.id]);
});

test("contact actions normalize usable values and omit ambiguous or malformed values", () => {
  const actions = enquiryContactActions({
    email: "  fixture+notes@example.invalid  ", phoneNumber: "(202) 555-0100", countryCode: "+1",
    primaryGoal: "private goal", adminNotes: "private note", snapshotAttachment: { bmi: 22.9 },
  });
  assert.deepEqual(actions, {
    email: "fixture+notes@example.invalid", phone: "+12025550100",
    emailHref: "mailto:fixture%2Bnotes@example.invalid", phoneHref: "tel:+12025550100", whatsappHref: "https://wa.me/12025550100",
  });
  assert.equal(enquiryContactActions({ phoneNumber: "+44 20 7946 0958", countryCode: "+91" }).phone, "+442079460958");
  for (const phoneNumber of ["020 7946 0958", "202 555 0100 ext 8", "202\n5550100", "+000000000", "12345"]) {
    assert.equal(enquiryContactActions({ phoneNumber, countryCode: "+1" }).whatsappHref, "");
  }
  assert.equal(enquiryContactActions({ phoneNumber: "2025550100" }).phoneHref, "");
  for (const email of ["bad..dots@example.invalid", "user@example.invalid?body=private", "a@example.invalid\nb@example.invalid", ""]) {
    assert.equal(enquiryContactActions({ email }).emailHref, "");
  }
});

test("draft recovery merges independent changes and requires a choice for an overlapping edit", () => {
  const baseline = { status: "new", nextFollowUpAt: "2026-01-01", adminNotes: "Original" };
  const draft = { ...baseline, nextFollowUpAt: "", adminNotes: "My draft" };
  const latest = { ...baseline, status: "contacted", adminNotes: "Saved elsewhere" };
  assert.deepEqual(changedEnquiryFields(baseline, draft), ["nextFollowUpAt", "adminNotes"]);
  assert.deepEqual(conflictingEnquiryFields(baseline, draft, latest), ["adminNotes"]);
  assert.equal(rebaseEnquiryDraft(baseline, draft, latest, {}), null);
  assert.deepEqual(rebaseEnquiryDraft(baseline, draft, latest, { adminNotes: "draft" }),
    { status: "contacted", nextFollowUpAt: "", adminNotes: "My draft" });
  assert.deepEqual(rebaseEnquiryDraft(baseline, draft, latest, { adminNotes: "latest" }),
    { status: "contacted", nextFollowUpAt: "", adminNotes: "Saved elsewhere" });
});

test("concurrent local admin edits require the same original revision and preserve the saved draft", async () => {
  const created = await createEnquiry({ ...VALID_PAYLOAD, fullName: "Synthetic revision fixture" });
  const options = { expectedUpdatedAt: created.updatedAt };
  const edits = await Promise.allSettled([
    updateEnquiry(created.id, { adminNotes: "First draft", status: "contacted" }, options),
    updateEnquiry(created.id, { adminNotes: "Stale draft", status: "closed" }, options),
  ]);
  assert.equal(edits[0].status, "fulfilled");
  assert.equal(edits[1].status, "rejected");
  assert.equal(edits[1].reason.code, "ENQUIRY_CONFLICT");
  const current = await getEnquiryById(created.id);
  assert.equal(current.adminNotes, "First draft");
  assert.equal(current.status, "contacted");
});

test("database admin edit binds the loaded revision and reports a lost update as a conflict", async (t) => {
  const revision = "2026-01-01T10:00:00.000Z";
  const calls = useNeonHttpMock(t, ({ query }) => {
    if (/UPDATE enquiries/i.test(query)) return Response.json(resultSet({ id: 25 }, []));
    return Response.json(resultSet({ id: 25, status: 25, updated_at: 25 }, [
      ["synthetic", "new", revision],
    ]));
  });
  await assert.rejects(updateEnquiry("synthetic", { adminNotes: "Synthetic draft" }, {
    expectedUpdatedAt: revision,
  }), { code: "ENQUIRY_CONFLICT" });
  assert.equal(calls.length, 2);
  const { query, params } = calls[1].body;
  assert.match(query, /AND deleted_at IS NULL/);
  assert.match(query, /date_trunc\('milliseconds', updated_at\) = \$\d+::timestamptz/);
  assert.match(query, /GREATEST\(clock_timestamp\(\), updated_at \+ INTERVAL '1 millisecond'\)/);
  assert.deepEqual(params.slice(-2), ["synthetic", revision]);
});

test("database follow-up dates survive Neon reads, edits, stale revisions and clearing in Kolkata", async (t) => {
  const originalZone = process.env.TZ;
  process.env.TZ = "Asia/Kolkata";
  t.after(() => {
    if (originalZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalZone;
  });
  const id = "synthetic-follow-up";
  const initialRevision = "2026-01-01T18:30:00.000Z";
  let revision = initialRevision;
  let storedDate = "2026-01-02";
  let note = "Original synthetic note";
  const calls = useNeonHttpMock(t, ({ query, params }) => {
    if (/COUNT\(\*\)/i.test(query)) return Response.json(resultSet({ count: 23 }, [["1"]]));
    if (/GROUP BY selected_service_category/i.test(query)) return Response.json(resultSet());
    if (/UPDATE enquiries/i.test(query)) {
      assert.match(query, /next_follow_up_at = \$3::date/);
      assert.equal(params.at(-1), revision);
      [, note, storedDate] = params;
      revision = new Date(Date.parse(revision) + 1).toISOString();
    }
    // An unprojected DATE reaches the real driver as OID 1082. PostgreSQL
    // reports the formatted projection as text, OID 25.
    const dateType = query.includes("to_char(next_follow_up_at::timestamp, 'YYYY-MM-DD') AS next_follow_up_at") ? 25 : 1082;
    const timestamp = revision.replace("T", " ").replace("Z", "+00");
    return Response.json(resultSet(
      { id: 25, status: 25, admin_notes: 25, next_follow_up_at: dateType, updated_at: 1184 },
      [[id, "contacted", note, storedDate, timestamp]],
    ));
  });

  assert.equal((await getEnquiryById(id)).nextFollowUpAt, storedDate);
  const editedDate = "2028-02-29";
  const edited = await updateEnquiry(id, { nextFollowUpAt: editedDate }, { expectedUpdatedAt: initialRevision });
  assert.equal(edited.nextFollowUpAt, editedDate);
  assert.equal(storedDate, editedDate);
  assert.equal((await listEnquiries({ followUp: "scheduled" })).items[0].nextFollowUpAt, editedDate);
  const writesBeforeConflict = calls.filter(({ body }) => /UPDATE enquiries/i.test(body.query)).length;
  await assert.rejects(updateEnquiry(id, { nextFollowUpAt: null }, { expectedUpdatedAt: initialRevision }), { code: "ENQUIRY_CONFLICT" });
  assert.equal(calls.filter(({ body }) => /UPDATE enquiries/i.test(body.query)).length, writesBeforeConflict);
  assert.equal((await getEnquiryById(id)).nextFollowUpAt, editedDate);

  const noted = await updateEnquiry(id, { adminNotes: "Updated synthetic note" }, { expectedUpdatedAt: edited.updatedAt });
  assert.equal(noted.nextFollowUpAt, editedDate);
  assert.equal(storedDate, editedDate);
  const cleared = await updateEnquiry(id, { nextFollowUpAt: null }, { expectedUpdatedAt: noted.updatedAt });
  assert.equal(cleared.nextFollowUpAt, null);
  assert.equal(storedDate, null);
  assert.equal((await getEnquiryById(id)).nextFollowUpAt, null);
});

test("database lookup's tagged queries honor the includeTrashed switch", async (t) => {
  const calls = useNeonHttpMock(t, ({ query }) => Response.json(resultSet(
    { id: 25, status: 25, deleted_at: 25 },
    /deleted_at IS NULL/i.test(query) ? [] : [["trashed-id", "closed", "2026-01-01T00:00:00Z"]],
  )));

  assert.equal(await getEnquiryById("trashed-id"), null);
  const stored = await getEnquiryById("trashed-id", { includeTrashed: true });
  assert.equal(stored.id, "trashed-id");
  assert.equal(stored.deletedAt, "2026-01-01T00:00:00.000Z");
  assert.equal(calls.length, 2);
  for (const { body } of calls) assert.deepEqual(body.params, ["trashed-id"]);
});

test("private detail and mutation responses retain valid optional fields and accept older rows", async (t) => {
  const revision = new Date(STORAGE_ROW.updated_at).toISOString();
  const fields = { id: 25, status: 25, updated_at: 25, client_time_zone: 25, discovery_source: 25 };
  useNeonHttpMock(t, ({ query, params }) => {
    assert.match(query, /to_jsonb\(enquiries\)->>'client_time_zone' AS client_time_zone/);
    assert.match(query, /to_jsonb\(enquiries\)->>'discovery_source' AS discovery_source/);
    if (/UPDATE enquiries/.test(query)) {
      return Response.json(resultSet(fields, [[STORAGE_ROW.id, "new", revision, "America/St_Johns", "instagram"]]));
    }
    const zone = params[0] === STORAGE_ROW.id ? "America/St_Johns" : params[0] === "older-enquiry" ? null : "Invalid/Zone";
    const discovery = params[0] === STORAGE_ROW.id ? "instagram" : params[0] === "older-enquiry" ? null : "unsupported";
    return Response.json(resultSet(fields, [[params[0], "new", revision, zone, discovery]]));
  });
  const detail = await getEnquiryById(STORAGE_ROW.id);
  assert.equal(detail.clientTimeZone, "America/St_Johns");
  assert.equal(detail.discoverySource, "instagram");
  for (const id of ["older-enquiry", "invalid-stored-values"]) {
    const record = await getEnquiryById(id);
    assert.equal(Object.hasOwn(record, "clientTimeZone"), false);
    assert.equal(Object.hasOwn(record, "discoverySource"), false);
  }
  const saved = await updateEnquiry(STORAGE_ROW.id, { adminNotes: "Synthetic scheduling review" }, { expectedUpdatedAt: revision });
  assert.equal(saved.clientTimeZone, "America/St_Johns");
  assert.equal(saved.discoverySource, "instagram");
});

test("before migration 005 ordinary admin queries skip appointment columns and refuse appointment writes", async (t) => {
  let schemaChecks = 0;
  const revision = new Date(STORAGE_ROW.updated_at).toISOString();
  const calls = useNeonHttpMock(t, ({ query }) => {
    assert.doesNotMatch(query, /consultation_date|consultation_time|enquiry_snapshot_attachments/);
    return Response.json(resultSet({ id: 25, status: 25, updated_at: 25 }, [[STORAGE_ROW.id, "new", STORAGE_ROW.updated_at]]));
  }, { onSchemaCheck(query) {
    schemaChecks++;
    assert.match(query, /to_regclass\('enquiries'\)/);
    assert.match(query, /pg_catalog\.pg_constraint/);
  } });
  await assert.rejects(updateEnquiry(STORAGE_ROW.id, { appointment: { date: "2028-02-29", time: null } }, {
    expectedUpdatedAt: revision,
  }), { code: "APPOINTMENT_MIGRATION_REQUIRED" });
  assert.equal(calls.length, 0);
  const saved = await updateEnquiry(STORAGE_ROW.id, { adminNotes: "Synthetic reminder review" }, { expectedUpdatedAt: revision });
  assert.equal(saved.appointmentAvailability, "migration-required");
  assert.equal(Object.hasOwn(saved, "appointment"), false);
  assert.match(calls.at(-1).body.query, /UPDATE enquiries/);
  assert.equal(schemaChecks, 1);
});

test("post-005 appointment writes bind Kolkata date and time and preserve the reminder and revision", async (t) => {
  const revision = "2026-01-01T00:00:00.000Z";
  let row = [STORAGE_ROW.id, "new", revision, "2026-02-07", null, null];
  const columns = { id: 25, status: 25, updated_at: 25, next_follow_up_at: 25, consultation_date: 25, consultation_time: 25 };
  const calls = useNeonHttpMock(t, ({ query, params }) => {
    assert.match(query, /to_char\(consultation_date::timestamp, 'YYYY-MM-DD'\)/);
    assert.match(query, /LEFT\(consultation_time::text, 5\)/);
    if (/UPDATE enquiries/.test(query)) {
      assert.match(query, /date_trunc\('milliseconds', updated_at\) = \$\d+::timestamptz/);
      assert.equal(params.at(-1), row[2]);
      const editsAppointment = /consultation_date = \$1::date, consultation_time = \$2::time\(0\)/.test(query);
      if (editsAppointment) {
        assert.equal(params[4], "2026-02-07");
        row = [row[0], params[2], "2026-01-01T00:00:00.001Z", params[4], params[0], params[1]];
      } else {
        assert.doesNotMatch(query, /consultation_(?:date|time) =/);
        row = [row[0], params[0], "2026-01-01T00:00:00.002Z", row[3], row[4], row[5]];
      }
    }
    return Response.json(resultSet(columns, [row]));
  }, { availability: "available" });

  for (const invalid of [{ date: "2027-02-29", time: null }, { date: null, time: "09:30" }, { date: "2028-02-29", time: "24:00" }]) {
    await assert.rejects(updateEnquiry(STORAGE_ROW.id, { appointment: invalid }, { expectedUpdatedAt: revision }), { code: "APPOINTMENT_INVALID" });
  }
  const planned = await updateEnquiry(STORAGE_ROW.id, { appointment: { date: "2028-02-29", time: "09:05" } }, { expectedUpdatedAt: revision });
  assert.equal(planned.status, "consultation_scheduled");
  assert.equal(planned.nextFollowUpAt, "2026-02-07");
  assert.deepEqual(planned.appointment, { date: "2028-02-29", time: "09:05" });
  await assert.rejects(updateEnquiry(STORAGE_ROW.id, { appointment: { date: null, time: null } }, { expectedUpdatedAt: revision }), { code: "ENQUIRY_CONFLICT" });
  let current = await updateEnquiry(STORAGE_ROW.id, { status: "closed" }, { expectedUpdatedAt: planned.updatedAt });
  assert.deepEqual(current.appointment, planned.appointment);
  await assert.rejects(updateEnquiry(STORAGE_ROW.id, { appointment: { date: null, time: null } }, { expectedUpdatedAt: current.updatedAt }), { code: "APPOINTMENT_CLOSED" });
  current = await updateEnquiry(STORAGE_ROW.id, { status: "new" }, { expectedUpdatedAt: current.updatedAt });
  assert.deepEqual(current.appointment, planned.appointment);
  const cleared = await updateEnquiry(STORAGE_ROW.id, { appointment: { date: null, time: null } }, { expectedUpdatedAt: current.updatedAt });
  assert.deepEqual(cleared.appointment, { date: null, time: null });
  assert.equal(cleared.nextFollowUpAt, "2026-02-07");
  assert.equal(calls.filter(({ body }) => /UPDATE enquiries/.test(body.query)).length, 4);
});

test("appointment queries use the full active dataset and the Kolkata business day", async (t) => {
  const appointments = { today: 2, upcoming: 5, past: 18, awaiting: 4 };
  const calls = useNeonHttpMock(t, ({ query }) => /WITH bounds/.test(query)
    ? Response.json(resultSet({ consultations: 23, appointments: 3802 }, [["9", JSON.stringify(appointments)]]))
    : Response.json(resultSet()), { availability: "available" });
  const { getAdminEnquirySummary } = await import("../lib/enquiries.js");
  const summary = await getAdminEnquirySummary();
  assert.deepEqual(summary, { consultations: 9, appointments, appointmentAvailability: "available" });
  const summaryQuery = calls[0].body.query;
  assert.match(summaryQuery, /FROM scoped WHERE deleted_at IS NULL/);
  assert.match(summaryQuery, /'today', COUNT\(\*\) FILTER \(WHERE status IS DISTINCT FROM 'closed' AND consultation_date = today\)/);
  assert.match(summaryQuery, /'awaiting', COUNT\(\*\) FILTER \(WHERE status = 'consultation_scheduled' AND consultation_date IS NULL\)/);
  for (const [window, operator] of [["today", "="], ["upcoming", ">"], ["past", "<"]]) {
    const result = await listEnquiries({ appointmentWindow: window, sort: "appointment", page: 3 });
    const statements = calls.slice(-4);
    for (const { body } of statements) {
      assert.ok(body.query.includes(`deleted_at IS NULL AND status IS DISTINCT FROM 'closed' AND consultation_date ${operator} $1::date`));
      assert.equal(body.params[0], result.asOfDate);
    }
    assert.ok(statements[0].body.query.includes(`ORDER BY enquiries.consultation_date ${window === "past" ? "DESC" : "ASC"} NULLS LAST`));
    assert.equal(statements[0].body.params.at(-1), "40");
  }
  await listEnquiries({ appointmentWindow: "awaiting" });
  assert.match(calls.at(-1).body.query, /deleted_at IS NULL AND status = 'consultation_scheduled' AND consultation_date IS NULL/);
  assert.equal(adminBusinessDate("2026-12-09T18:29:59.999Z"), "2026-12-09");
  assert.equal(adminBusinessDate("2026-12-09T18:30:00.000Z"), "2026-12-10");
});

test("appointment draft comparison keeps date and time together during a stale edit", () => {
  for (const time of ["00:00", "09:05", "23:59"]) assert.equal(isAppointmentTime(time), true);
  for (const time of ["9:05", "24:00", "09:05:00", "23:60", " 09:05", null]) assert.equal(isAppointmentTime(time), false);
  const baseline = { status: "consultation_scheduled", appointment: { date: "2028-02-28", time: "09:30" }, adminNotes: "" };
  const draft = { ...baseline, appointment: { ...baseline.appointment, time: "10:00" } };
  const latest = { ...baseline, appointment: { date: "", time: "" }, adminNotes: "Synthetic latest notes" };
  assert.deepEqual(changedEnquiryFields(baseline, { ...baseline, appointment: { ...baseline.appointment } }), []);
  assert.deepEqual(conflictingEnquiryFields(baseline, draft, latest), ["appointment"]);
  assert.equal(rebaseEnquiryDraft(baseline, draft, latest, {}), null);
  assert.deepEqual(rebaseEnquiryDraft(baseline, draft, latest, { appointment: "latest" }), latest);
  assert.deepEqual(rebaseEnquiryDraft(baseline, draft, latest, { appointment: "draft" }), { ...latest, appointment: draft.appointment });
});
