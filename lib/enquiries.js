import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { getSql, getDatabaseConfig } from "./db.js";
import { ADMIN_TIME_ZONE, APPOINTMENT_WINDOWS, adminBusinessDate, followUpBucket, isAppointmentTime, isCalendarDate } from "./admin-enquiry-workspace.mjs";
import { ENQUIRY_ENTRY_POINTS, ENQUIRY_SOURCE_CODES, storedEnquirySource } from "./enquiry-attribution.mjs";
import { normalizeDiscoverySource } from "./enquiry-discovery.mjs";
import { normalizeClientTimeZone } from "./enquiry-time-zone.mjs";

const DATA_DIR = process.env.ENQUIRIES_DATA_PATH
  ? path.dirname(path.resolve(process.env.ENQUIRIES_DATA_PATH))
  : path.join(process.cwd(), "data");
const DATA_FILE = process.env.ENQUIRIES_DATA_PATH
  ? path.resolve(process.env.ENQUIRIES_DATA_PATH)
  : path.join(DATA_DIR, "enquiries.json");

export const STATUS_VALUES = ["new", "contacted", "consultation_scheduled", "closed"];
export const STATUS_LABELS = {
  new: "New",
  contacted: "Contacted",
  consultation_scheduled: "Consultation Scheduled",
  closed: "Closed",
};

function nowIso() {
  return new Date().toISOString();
}

function normalizeStatus(value) {
  if (value == null) return "new";
  const v = String(value).trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (STATUS_VALUES.includes(v)) return v;
  if (v === "consultation" || v === "scheduled" || v === "consultation_booked") return "consultation_scheduled";
  if (v === "in_progress" || v === "follow_up" || v === "followed_up" || v === "replied") return "contacted";
  if (v === "done" || v === "resolved" || v === "cancelled" || v === "canceled" || v === "lost") return "closed";
  if (v === "open" || v === "pending" || v === "received") return "new";
  return "new";
}

function safeString(v, max = 2000) {
  if (v == null) return "";
  return String(v).trim().slice(0, max);
}

function toIsoOrNull(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toDateOnlyOrNull(v) {
  if (!v) return null;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  // Retain compatibility with legacy JSON records that stored a timestamp.
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Contact normalization (Part 5)
// ---------------------------------------------------------------------------

function normalizeEmail(email) {
  if (!email) return "";
  return email.trim().toLowerCase();
}

function normalizePhone(countryCode, phoneNumber) {
  if (!phoneNumber) return "";
  const cc = (countryCode || "").trim();
  const digits = String(phoneNumber).replace(/\D/g, "");
  if (!digits) return "";
  return `${cc}${digits}`;
}

// Privacy-preserving fingerprint for duplicate detection.
// Uses HMAC-SHA256 with a secret so low-entropy values (phone numbers)
// cannot be reversed from the stored fingerprint.
function makeFingerprint(secret, ...parts) {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(JSON.stringify(parts));
  return hmac.digest("hex");
}

// Build the duplicate-detection fingerprint from normalized contact +
// service category + goal, so substantially identical enquiries within the
// time window are detected without storing raw contact details.
function makeSubmissionFingerprint(secret, email, countryCode, phoneNumber, category, goal) {
  return makeFingerprint(secret, normalizeEmail(email), normalizePhone(countryCode, phoneNumber), category || "", goal || "");
}

// ---------------------------------------------------------------------------
// Server-side idempotency and duplicate detection (Part 3, 4)
// These require database tables: enquiry_idempotency_keys and
// enquiry_submission_fingerprints (see migrations/003_add_idempotency.sql).
// ---------------------------------------------------------------------------

const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const PROTECTION_TABLES = new Set(["enquiry_idempotency_keys", "enquiry_submission_fingerprints"]);

function hashPayload(payload) {
  const sorted = {};
  Object.keys(payload)
    .filter((key) => key !== "submittedAt")
    .sort()
    .forEach((key) => {
      sorted[key] = payload[key];
    });
  return crypto.createHash("sha256").update(JSON.stringify(sorted)).digest("hex");
}
function normalizeRecord(raw) {
  const submittedAt = raw.submittedAt || raw.submitted_at || raw.createdAt || raw.created_at || raw.date || null;
  const updatedAt = raw.updatedAt || raw.updated_at || submittedAt || nowIso();
  const status = normalizeStatus(raw.status || raw.enquiryStatus || raw.enquiry_status);
  const contactedAt = raw.contactedAt || raw.contacted_at || null;
  return {
    id: safeString(raw.id || "", 100),
    fullName: safeString(raw.fullName || raw.full_name || raw.name || "", 120),
    email: safeString(raw.email || "", 254).toLowerCase(),
    countryCode: safeString(raw.countryCode || raw.country_code || "", 5),
    phoneNumber: safeString(raw.phoneNumber || raw.phone_number || raw.contact || raw.phone || "", 30),
    selectedServiceCategory: safeString(raw.selectedServiceCategory || raw.selected_service_category || raw.serviceCategory || raw.category || "not-sure", 80) || "not-sure",
    selectedServiceCategoryLabel: safeString(raw.selectedServiceCategoryLabel || raw.selected_service_category_label || raw.serviceCategoryLabel || "", 120),
    primaryGoal: safeString(raw.primaryGoal || raw.primary_goal || raw.goals || raw.reason || raw.message || "", 500),
    primaryGoalCategory: safeString(raw.primaryGoalCategory || raw.primary_goal_category || "", 40),
    coachingPreference: safeString(raw.coachingPreference || raw.coaching_preference || "", 80),
    ageGroup: safeString(raw.ageGroup || raw.age_group || "", 40),
    city: safeString(raw.city || "", 120),
    source: storedEnquirySource(raw.source || raw.entrySource),
    submittedAt: toIsoOrNull(submittedAt),
    status,
    deletedAt: toIsoOrNull(raw.deletedAt || raw.deleted_at || null),
    adminNotes: safeString(raw.adminNotes || raw.admin_notes || "", 2000),
    nextFollowUpAt: toDateOnlyOrNull(raw.nextFollowUpAt || raw.next_follow_up_at),
    contactedAt: toIsoOrNull(contactedAt),
    updatedAt: toIsoOrNull(updatedAt) || nowIso(),
  };
}

function normalizeDetailRecord(raw) {
  const clientTimeZone = normalizeClientTimeZone(raw.clientTimeZone);
  const discoverySource = normalizeDiscoverySource(raw.discoverySource);
  return {
    ...normalizeRecord(raw),
    ...(clientTimeZone && { clientTimeZone }),
    ...(discoverySource && { discoverySource }),
  };
}

// Return the DATE as ISO text so Neon never decodes it as local midnight.
// The formatting cast has no time zone. The stored column remains a DATE.
const ENQUIRY_COLUMNS = `
  id, full_name, email, country_code, phone_number, selected_service_category,
  selected_service_category_label, primary_goal, primary_goal_category, coaching_preference,
  age_group, city, source, submitted_at, status, admin_notes,
  to_char(next_follow_up_at::timestamp, 'YYYY-MM-DD') AS next_follow_up_at,
  contacted_at, created_at, updated_at, deleted_at
`;

const APPOINTMENT_SCHEMA_TTL_MS = 30_000;
const appointmentSchemaByClient = new WeakMap();

function appointmentAvailability(sql) {
  const now = Date.now();
  const cached = appointmentSchemaByClient.get(sql);
  if (cached && cached.expiresAt > now) return cached.result;
  const result = sql`
    WITH target AS (SELECT to_regclass('enquiries') AS enquiry_table), fields AS (
      SELECT COUNT(*) AS present, COUNT(*) FILTER (WHERE NOT a.attnotnull AND (
        (a.attname = 'consultation_date' AND a.atttypid = 'date'::regtype) OR
        (a.attname = 'consultation_time' AND a.atttypid = 'time without time zone'::regtype AND a.atttypmod = 0)
      )) AS compatible
      FROM pg_catalog.pg_attribute a CROSS JOIN target
      WHERE a.attrelid = enquiry_table AND a.attnum > 0 AND NOT a.attisdropped
        AND a.attname IN ('consultation_date', 'consultation_time')
    ), constraints AS (
      SELECT EXISTS (
        SELECT FROM pg_catalog.pg_constraint c CROSS JOIN target
        WHERE c.conrelid = enquiry_table AND c.conname = 'enquiries_consultation_time_requires_date'
          AND c.contype = 'c' AND c.convalidated
      ) AS appointment_check
    )
    SELECT CASE WHEN present = 0 AND NOT appointment_check THEN 'migration-required'
                WHEN compatible = 2 AND appointment_check THEN 'available'
                ELSE 'unavailable' END AS appointment_availability
    FROM fields CROSS JOIN constraints
  `.then(([row]) => row?.appointment_availability ?? "unavailable").catch((error) => {
    console.error("Admin appointment schema check failed", getEnquiryReadErrorCode(error));
    return "unavailable";
  });
  appointmentSchemaByClient.set(sql, { result, expiresAt: now + APPOINTMENT_SCHEMA_TTL_MS });
  return result;
}

function enquiryColumns(availability) {
  return availability === "available" ? `${ENQUIRY_COLUMNS},
    to_char(consultation_date::timestamp, 'YYYY-MM-DD') AS consultation_date,
    LEFT(consultation_time::text, 5) AS consultation_time` : ENQUIRY_COLUMNS;
}

function enquiryWorkspaceColumns(availability) {
  // JSON key lookups return NULL on schemas that predate migrations 006 and 007.
  return `${enquiryColumns(availability)},
    to_jsonb(enquiries)->>'client_time_zone' AS client_time_zone,
    to_jsonb(enquiries)->>'discovery_source' AS discovery_source`;
}

function rowToRecord(row, availability = undefined) {
  if (!row) return null;
  const record = normalizeDetailRecord({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    countryCode: row.country_code,
    phoneNumber: row.phone_number,
    selectedServiceCategory: row.selected_service_category,
    selectedServiceCategoryLabel: row.selected_service_category_label,
    primaryGoal: row.primary_goal,
    primaryGoalCategory: row.primary_goal_category,
    coachingPreference: row.coaching_preference,
    ageGroup: row.age_group,
    city: row.city,
    source: row.source,
    submittedAt: row.submitted_at,
    status: row.status,
    deletedAt: row.deleted_at,
    adminNotes: row.admin_notes,
    nextFollowUpAt: row.next_follow_up_at,
    contactedAt: row.contacted_at,
    updatedAt: row.updated_at,
    clientTimeZone: row.client_time_zone,
    discoverySource: row.discovery_source,
  });
  if (availability) record.appointmentAvailability = availability;
  if (availability === "available") {
    const date = isCalendarDate(row.consultation_date) ? row.consultation_date : null;
    record.appointment = { date, time: date && isAppointmentTime(row.consultation_time) ? row.consultation_time : null };
  }
  return record;
}

function shouldUseDb(requireDatabase = false) {
  const { hasAny } = getDatabaseConfig();
  if (hasAny) return true;
  if (requireDatabase || process.env.NODE_ENV === "production") {
    const err = new Error("Database is required for this enquiry operation.");
    err.code = "DB_CONFIG_MISSING";
    throw err;
  }
  return false; // local dev fallback to JSON when DB not configured
}

const READ_ERROR_CODES = new Set([
  "DB_CONFIG_MISSING", "28P01", "3D000", "42501", "42P01", "42703",
  "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "SELF_SIGNED_CERT_IN_CHAIN",
]);

export function getEnquiryReadErrorCode(error) {
  const transport = error?.sourceError;
  const code = [error?.code, transport?.code, transport?.cause?.code, error?.cause?.code]
    .find((value) => READ_ERROR_CODES.has(value));
  return code ?? (transport ? "DATABASE_TRANSPORT" : "UNCLASSIFIED");
}

async function ensureJsonStore() {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, "[]\n", "utf8");
  }
}

async function readAllJsonRaw() {
  await ensureJsonStore();
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAllJson(records) {
  await ensureJsonStore();
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(records, null, 2), "utf8");
  await fs.rename(tmp, DATA_FILE);
}

function makeEnquiryRecord(payload) {
  const now = nowIso();
  const record = normalizeDetailRecord({
    ...payload,
    id: crypto.randomUUID(),
    submittedAt: payload.submittedAt || now,
    status: "new",
    adminNotes: "",
    nextFollowUpAt: null,
    contactedAt: null,
    updatedAt: now,
  });
  if (payload.clientTimeZone != null && payload.clientTimeZone !== "" && !record.clientTimeZone) {
    throw new Error("Invalid client time zone.");
  }
  return record;
}

function isMissingProtectionTable(error) {
  if (error.code !== "42P01") return false;
  const relation = /^relation "([^"]+)" does not exist$/.exec(error.message)?.[1];
  return PROTECTION_TABLES.has(error.table) || PROTECTION_TABLES.has(relation);
}

function isMissingEnquiryColumn(error, column) {
  return error?.code === "42703" && (
    (error.table === "enquiries" && error.column === column) ||
    error.message === `column "${column}" of relation "enquiries" does not exist`
  );
}

async function createEnquiryDb(payload, { idempotencyKey, fingerprintSecret, replaySource, snapshotAttachment } = {}) {
  const sql = getSql();
  const record = makeEnquiryRecord(payload);
  const key = idempotencyKey ? String(idempotencyKey) : null;
  // Undefined properties are omitted by JSON.stringify, preserving hashes
  // for clients that leave optional fields unanswered.
  const enquiryHash = key ? hashPayload({
    ...payload,
    ...(replaySource && { source: replaySource }),
    clientTimeZone: record.clientTimeZone,
    discoverySource: record.discoverySource,
  }) : null;
  const payloadHash = key && snapshotAttachment
    ? makeFingerprint(fingerprintSecret, "snapshot-attachment-v1", enquiryHash, snapshotAttachment)
    : enquiryHash;
  const fingerprint = fingerprintSecret
    ? makeSubmissionFingerprint(
      fingerprintSecret, record.email, record.countryCode, record.phoneNumber,
      record.selectedServiceCategory, record.primaryGoal,
    )
    : null;
  const keyWindowSeconds = IDEMPOTENCY_WINDOW_MS / 1000;
  const duplicateWindowSeconds = DUPLICATE_WINDOW_MS / 1000;

  let results;
  try {
    results = await sql.transaction((tx) => {
      const queries = [];
      // Only the supplied options require their respective migration columns.
      const zoneColumn = tx.unsafe(record.clientTimeZone ? ", client_time_zone" : "");
      const zoneValue = record.clientTimeZone ? tx`, ${record.clientTimeZone}` : tx.unsafe("");
      const discoveryColumn = tx.unsafe(record.discoverySource ? ", discovery_source" : "");
      const discoveryValue = record.discoverySource ? tx`, ${record.discoverySource}` : tx.unsafe("");
      // Lock in key-then-fingerprint order, in separate namespaces. The write
      // gets a fresh Read Committed snapshot after both lock waits finish.
      if (key) queries.push(tx`
        SELECT pg_advisory_xact_lock(17301, hashtext(${key}))
      `);
      if (fingerprint) queries.push(tx`
        SELECT pg_advisory_xact_lock(17302, hashtext(${fingerprint}))
      `);

      queries.push(tx`
        WITH submission AS MATERIALIZED (
          SELECT ${key}::text AS idempotency_key, ${payloadHash}::text AS payload_hash,
                 ${fingerprint}::text AS fingerprint, clock_timestamp() AS checked_at,
                 ${keyWindowSeconds}::integer * INTERVAL '1 second' AS key_window,
                 ${duplicateWindowSeconds}::integer * INTERVAL '1 second' AS duplicate_window
        ),
        existing_key AS (
          SELECT k.enquiry_id, k.payload_hash
          FROM enquiry_idempotency_keys k
          JOIN submission s USING (idempotency_key)
          WHERE k.created_at > s.checked_at - s.key_window
        ),
        recent_fingerprint AS (
          SELECT f.created_at + s.duplicate_window AS expires_at
          FROM enquiry_submission_fingerprints f
          JOIN submission s USING (fingerprint)
          WHERE f.created_at > s.checked_at - s.duplicate_window
        ),
        inserted AS (
          INSERT INTO enquiries (
            id, full_name, email, country_code, phone_number,
            selected_service_category, selected_service_category_label,
            primary_goal, primary_goal_category, coaching_preference,
            age_group, city, source, submitted_at, status,
            admin_notes, next_follow_up_at, contacted_at, created_at, updated_at, deleted_at${zoneColumn}${discoveryColumn}
          )
          SELECT ${record.id}, ${record.fullName}, ${record.email}, ${record.countryCode}, ${record.phoneNumber},
                 ${record.selectedServiceCategory}, ${record.selectedServiceCategoryLabel},
                 ${record.primaryGoal}, ${record.primaryGoalCategory}, ${record.coachingPreference},
                 ${record.ageGroup}, ${record.city}, ${record.source}, ${record.submittedAt}::timestamptz, ${record.status},
                 ${record.adminNotes}, ${record.nextFollowUpAt}::date, ${record.contactedAt}::timestamptz,
                 s.checked_at, s.checked_at, ${record.deletedAt}::timestamptz${zoneValue}${discoveryValue}
          FROM submission s
          WHERE NOT EXISTS (SELECT FROM existing_key)
            AND NOT EXISTS (SELECT FROM recent_fingerprint)
          RETURNING *
        ),
        saved_key AS (
          INSERT INTO enquiry_idempotency_keys (idempotency_key, enquiry_id, payload_hash, created_at)
          SELECT s.idempotency_key, i.id, s.payload_hash, s.checked_at
          FROM inserted i CROSS JOIN submission s
          WHERE s.idempotency_key IS NOT NULL
          ON CONFLICT (idempotency_key) DO UPDATE
          SET enquiry_id = EXCLUDED.enquiry_id, payload_hash = EXCLUDED.payload_hash,
              created_at = EXCLUDED.created_at
        ),
        saved_fingerprint AS (
          INSERT INTO enquiry_submission_fingerprints (fingerprint, created_at)
          SELECT s.fingerprint, s.checked_at
          FROM inserted CROSS JOIN submission s
          WHERE s.fingerprint IS NOT NULL
          ON CONFLICT (fingerprint) DO UPDATE SET created_at = EXCLUDED.created_at
        )
        SELECT CASE
                 WHEN k.enquiry_id IS NOT NULL AND k.payload_hash = s.payload_hash THEN 'replay'
                 WHEN k.enquiry_id IS NOT NULL THEN 'conflict'
                 WHEN f.expires_at IS NOT NULL THEN 'duplicate'
                 WHEN i.id IS NOT NULL THEN 'created'
               END AS outcome,
               CASE
                 WHEN i.id IS NOT NULL THEN to_jsonb(i)
                 WHEN k.payload_hash = s.payload_hash THEN to_jsonb(original)
               END AS enquiry,
               CEIL(EXTRACT(EPOCH FROM (f.expires_at - s.checked_at)))::int AS retry_after_seconds
        FROM submission s
        LEFT JOIN existing_key k ON TRUE
        LEFT JOIN recent_fingerprint f ON TRUE
        LEFT JOIN inserted i ON TRUE
        LEFT JOIN enquiries original ON original.id = k.enquiry_id
      `);

      if (snapshotAttachment) {
        // Only a fresh insert uses this generated ID. Replays, conflicts and
        // rapid duplicates leave no matching row and cannot change an attachment.
        queries.push(tx`
          INSERT INTO enquiry_snapshot_attachments (enquiry_id, attachment)
          SELECT id, ${JSON.stringify(snapshotAttachment)}::jsonb
          FROM enquiries WHERE id = ${record.id}
        `);
      }

      // Reclaim a bounded number of expired rows after the submission write.
      // Skipping locked rows keeps maintenance from waiting on other writers.
      queries.push(tx`
        WITH removed_keys AS (
          DELETE FROM enquiry_idempotency_keys
          WHERE idempotency_key IN (
            SELECT idempotency_key FROM enquiry_idempotency_keys
            WHERE created_at <= statement_timestamp() - ${keyWindowSeconds}::integer * INTERVAL '1 second'
            ORDER BY created_at
            LIMIT 100 FOR UPDATE SKIP LOCKED
          )
        )
        DELETE FROM enquiry_submission_fingerprints
        WHERE fingerprint IN (
          SELECT fingerprint FROM enquiry_submission_fingerprints
          WHERE created_at <= statement_timestamp() - ${duplicateWindowSeconds * 3}::integer * INTERVAL '1 second'
          ORDER BY created_at
          LIMIT 100 FOR UPDATE SKIP LOCKED
        )
      `);
      return queries;
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (record.clientTimeZone && isMissingEnquiryColumn(error, "client_time_zone")) {
      throw Object.assign(new Error("Client time zone storage requires migration 006.", { cause: error }), {
        code: "CLIENT_TIME_ZONE_MIGRATION_REQUIRED",
        status: 503,
      });
    }
    if (record.discoverySource && isMissingEnquiryColumn(error, "discovery_source")) {
      throw Object.assign(new Error("Discovery source storage requires migration 007.", { cause: error }), {
        code: "DISCOVERY_SOURCE_MIGRATION_REQUIRED",
        status: 503,
      });
    }
    if (!isMissingProtectionTable(error)) throw error;
    throw Object.assign(new Error("Enquiry protection schema is unavailable.", { cause: error }), {
      code: "ENQUIRY_PROTECTION_UNAVAILABLE",
      status: 503,
    });
  }

  const result = results.at(snapshotAttachment ? -3 : -2)?.[0];
  if (result?.outcome === "conflict") {
    throw Object.assign(new Error("Idempotency key reused with different payload."), {
      code: "IDEMPOTENCY_CONFLICT",
      status: 409,
    });
  }
  if (result?.outcome === "duplicate") {
    throw Object.assign(new Error("Duplicate enquiry detected within the rate window."), {
      code: "DUPLICATE_ENQUIRY",
      status: 429,
      retryAfterSeconds: result.retry_after_seconds,
    });
  }
  if ((result?.outcome !== "created" && result?.outcome !== "replay") || !result.enquiry?.id) {
    throw new Error("Database did not return a saved enquiry.");
  }
  const saved = rowToRecord(result.enquiry);
  return result.outcome === "replay" ? { ...saved, replayed: true } : saved;
}

async function createEnquiryJson(payload) {
  const records = await readAllJsonRaw();
  const record = makeEnquiryRecord(payload);
  records.push(record);
  await writeAllJson(records);
  return record;
}

export async function createEnquiry(payload, options) {
  if (options?.snapshotAttachment && (!options.idempotencyKey || !options.fingerprintSecret)) {
    throw new Error("Snapshot attachments require protected database submission.");
  }
  if (shouldUseDb(Boolean(options?.idempotencyKey || options?.fingerprintSecret))) {
    return createEnquiryDb(payload, options);
  }
  return createEnquiryJson(payload);
}

export async function getEnquirySnapshotAttachment(id) {
  if (!getDatabaseConfig().hasAny) return null;
  try {
    const rows = await getSql()`
      SELECT a.attachment, e.submitted_at
      FROM enquiry_snapshot_attachments a JOIN enquiries e ON e.id = a.enquiry_id
      WHERE a.enquiry_id = ${id}
    `;
    return rows[0] ?? null;
  } catch (error) {
    if (error.code === "42P01" && (
      error.table === "enquiry_snapshot_attachments" ||
      error.message === 'relation "enquiry_snapshot_attachments" does not exist'
    )) return null;
    throw error;
  }
}

export async function removeEnquirySnapshotAttachment(id) {
  const rows = await getSql()`
    DELETE FROM enquiry_snapshot_attachments WHERE enquiry_id = ${id} RETURNING enquiry_id
  `;
  return rows.length > 0;
}

const FOLLOW_UP_OPERATORS = { overdue: "<", today: "=", upcoming: ">" };
const APPOINTMENT_DATE_OPERATORS = { today: "=", upcoming: ">", past: "<" };
const NEWEST_ORDER = "submitted_at DESC NULLS LAST, created_at DESC, id DESC";
const ENQUIRY_ORDER = {
  newest: NEWEST_ORDER,
  oldest: "submitted_at ASC NULLS LAST, created_at ASC, id ASC",
  "follow-up": `enquiries.next_follow_up_at ASC NULLS LAST, ${NEWEST_ORDER}`,
  trashed: `deleted_at DESC NULLS LAST, ${NEWEST_ORDER}`,
};

function buildWhereParts({ search, status, category, dateFrom, dateTo, trashed, followUp, today, appointmentWindow, availability }) {
  const clauses = [trashed ? "deleted_at IS NOT NULL" : "deleted_at IS NULL"];
  const params = [];
  let i = 0;
  if (status === "open") {
    clauses.push("status IS DISTINCT FROM 'closed'");
  } else if (status && status !== "all") {
    i += 1; clauses.push(`status = $${i}`); params.push(status);
  }
  if (category && category !== "all") {
    i += 1; clauses.push(`selected_service_category = $${i}`); params.push(category);
  }
  if (search && String(search).trim()) {
    i += 1;
    const q = String(search).trim().toLowerCase();
    clauses.push(`(strpos(LOWER(full_name), $${i}) > 0 OR strpos(LOWER(email), $${i}) > 0 OR strpos(LOWER(country_code || ' ' || phone_number), $${i}) > 0 OR strpos(LOWER(phone_number), $${i}) > 0)`);
    params.push(q);
  }
  if (dateFrom) {
    i += 1; clauses.push(`submitted_at >= ($${i}::date::timestamp AT TIME ZONE '${ADMIN_TIME_ZONE}')`); params.push(dateFrom);
  }
  if (dateTo) {
    i += 1; clauses.push(`submitted_at < (($${i}::date + 1)::timestamp AT TIME ZONE '${ADMIN_TIME_ZONE}')`); params.push(dateTo);
  }
  if (followUp) {
    clauses.push("status <> 'closed'", "next_follow_up_at IS NOT NULL");
    if (trashed) clauses.push("FALSE");
    if (Object.hasOwn(FOLLOW_UP_OPERATORS, followUp)) {
      i += 1;
      clauses.push(`next_follow_up_at ${FOLLOW_UP_OPERATORS[followUp]} $${i}::date`);
      params.push(today);
    }
  }
  if (appointmentWindow) {
    if (availability !== "available") {
      clauses.push("status = 'consultation_scheduled'");
    } else if (appointmentWindow === "awaiting") {
      clauses.push("status = 'consultation_scheduled'", "consultation_date IS NULL");
    } else {
      const operator = APPOINTMENT_DATE_OPERATORS[appointmentWindow];
      clauses.push("status IS DISTINCT FROM 'closed'", `consultation_date ${operator} $${params.length + 1}::date`);
      params.push(today);
    }
  }
  return { where: clauses.join(" AND "), params };
}

async function listEnquiriesDb({ search = "", status = "all", category = "all", dateFrom = "", dateTo = "", page = 1, pageSize = 20, trashed = false, followUp = "", sort = "newest", appointmentWindow = "", today } = {}) {
  const sql = getSql();
  const availability = await appointmentAvailability(sql);
  const p = Math.max(1, parseInt(page, 10) || 1);
  const ps = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
  const offset = (p - 1) * ps;
  const { where, params } = buildWhereParts({ search, status, category, dateFrom, dateTo, trashed, followUp, today, appointmentWindow, availability });
  const appointmentDirection = appointmentWindow === "past" ? "DESC" : "ASC";
  const order = sort === "appointment" && availability === "available"
    ? `enquiries.consultation_date ${appointmentDirection} NULLS LAST, enquiries.consultation_time ${appointmentDirection} NULLS LAST, ${NEWEST_ORDER}`
    : Object.hasOwn(ENQUIRY_ORDER, sort) ? ENQUIRY_ORDER[sort] : NEWEST_ORDER;

  const itemsQuery = `
    SELECT ${enquiryWorkspaceColumns(availability)} FROM enquiries
    WHERE ${where}
    ORDER BY ${order}
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
  `;
  const totalQuery = `SELECT COUNT(*)::int AS count FROM enquiries WHERE ${where}`;
  const countsQuery = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status = 'new')::int AS new,
      COUNT(*) FILTER (WHERE status = 'contacted')::int AS contacted,
      COUNT(*) FILTER (WHERE status = 'consultation_scheduled')::int AS consultation_scheduled,
      COUNT(*) FILTER (WHERE status = 'closed')::int AS closed
    FROM enquiries
    WHERE ${where}
  `;
  const byCatQuery = `SELECT selected_service_category AS category, COUNT(*)::int AS count FROM enquiries WHERE ${where} GROUP BY selected_service_category`;

  const [itemRows, totalRows, countRows, byCatRows] = await Promise.all([
    sql.query(itemsQuery, [...params, ps, offset]),
    sql.query(totalQuery, params),
    sql.query(countsQuery, params),
    sql.query(byCatQuery, params),
  ]);

  const items = itemRows.map((row) => rowToRecord(row, availability));
  const total = totalRows[0]?.count || 0;
  const c = countRows[0] || {};
  const counts = {
    total: c.total || 0,
    new: c.new || 0,
    contacted: c.contacted || 0,
    consultation_scheduled: c.consultation_scheduled || 0,
    closed: c.closed || 0,
  };
  const byCategory = {};
  for (const r of byCatRows) {
    if (r && r.category) byCategory[r.category] = r.count || 0;
  }
  return { items, total, page: p, pageSize: ps, totalPages: Math.max(1, Math.ceil(total / ps)), counts, byCategory, asOfDate: today, appointmentAvailability: availability };
}

function matchesSearch(record, q) {
  if (!q) return true;
  const hay = `${record.fullName} ${record.email} ${record.countryCode} ${record.phoneNumber}`.toLowerCase();
  return hay.includes(q.toLowerCase());
}

function matchesDate(record, from, to) {
  if (!from && !to) return true;
  const day = adminBusinessDate(record.submittedAt);
  return Boolean(day && (!from || day >= from) && (!to || day <= to));
}

function compareDates(left, right, ascending) {
  if (!left || !right) return Number(!left) - Number(!right);
  return ascending ? left.localeCompare(right) : right.localeCompare(left);
}

function sortEnquiries(a, b, sort) {
  if (sort === "follow-up") {
    const order = compareDates(a.nextFollowUpAt, b.nextFollowUpAt, true);
    if (order) return order;
  } else if (sort === "trashed") {
    const order = compareDates(a.deletedAt, b.deletedAt, false);
    if (order) return order;
  }
  const ascending = sort === "oldest";
  return compareDates(a.submittedAt, b.submittedAt, ascending) ||
    compareDates(a.createdAt, b.createdAt, ascending) ||
    (ascending ? a.id.localeCompare(b.id) : b.id.localeCompare(a.id));
}

async function listEnquiriesJson({ search = "", status = "all", category = "all", dateFrom = "", dateTo = "", page = 1, pageSize = 20, trashed = false, followUp = "", sort = "newest", today } = {}) {
  const all = (await readAllJsonRaw()).map(normalizeDetailRecord);
  const filtered = all.filter((r) => {
    if (Boolean(r.deletedAt) !== trashed) return false;
    if (status === "open" ? r.status === "closed" : status && status !== "all" && r.status !== status) return false;
    if (category && category !== "all" && r.selectedServiceCategory !== category) return false;
    if (!matchesSearch(r, search)) return false;
    if (!matchesDate(r, dateFrom, dateTo)) return false;
    if (followUp) {
      const bucket = followUpBucket(r, today);
      return followUp === "scheduled" ? Boolean(bucket) : bucket === followUp;
    }
    return true;
  });
  filtered.sort((a, b) => sortEnquiries(a, b, sort));
  const total = filtered.length;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const ps = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
  const start = (p - 1) * ps;
  const items = filtered.slice(start, start + ps);

  const counts = { total, new: 0, contacted: 0, consultation_scheduled: 0, closed: 0 };
  const byCategory = {};
  for (const r of filtered) {
    if (counts[r.status] != null) counts[r.status] += 1;
    byCategory[r.selectedServiceCategory] = (byCategory[r.selectedServiceCategory] || 0) + 1;
  }
  return { items, total, page: p, pageSize: ps, totalPages: Math.max(1, Math.ceil(total / ps)), counts, byCategory, asOfDate: today };
}

export async function listEnquiries(opts = {}) {
  if (opts.appointmentWindow && !Object.hasOwn(APPOINTMENT_WINDOWS, opts.appointmentWindow)) throw new TypeError("Invalid appointment window.");
  const filters = { ...opts, today: adminBusinessDate() };
  if (shouldUseDb()) return listEnquiriesDb(filters);
  if (filters.appointmentWindow) filters.status = "consultation_scheduled";
  return { ...(await listEnquiriesJson(filters)), appointmentAvailability: "unavailable" };
}

export async function getAdminEnquirySummary({ dateFrom = "", dateTo = "", includeRecent = true } = {}) {
  const sql = getSql();
  const availability = await appointmentAvailability(sql);
  const appointmentProjection = sql.unsafe(availability === "available" ? ", consultation_date" : "");
  const appointmentCounts = sql.unsafe(availability === "available" ? `,
        jsonb_build_object(
          'today', COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'closed' AND consultation_date = today)::int,
          'upcoming', COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'closed' AND consultation_date > today)::int,
          'past', COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'closed' AND consultation_date < today)::int,
          'awaiting', COUNT(*) FILTER (WHERE status = 'consultation_scheduled' AND consultation_date IS NULL)::int
        ) AS appointments` : "");
  const [summary] = await sql`
    WITH bounds AS (
      SELECT (statement_timestamp() AT TIME ZONE ${ADMIN_TIME_ZONE})::date AS today,
        ${dateFrom || null}::date AS from_day, ${dateTo || null}::date AS through_day,
        ${ADMIN_TIME_ZONE}::text AS business_zone, ${includeRecent}::boolean AS include_recent
    ), scoped AS (
      SELECT id, status, submitted_at, created_at, next_follow_up_at, selected_service_category, source, deleted_at${appointmentProjection}
      FROM enquiries CROSS JOIN bounds
      WHERE (from_day IS NULL OR submitted_at >= (from_day::timestamp AT TIME ZONE business_zone))
        AND (through_day IS NULL OR submitted_at < ((through_day + 1)::timestamp AT TIME ZONE business_zone))
    ), active AS (
      SELECT * FROM scoped WHERE deleted_at IS NULL
    ), origin_counts AS (
      SELECT CASE WHEN source = ANY(${ENQUIRY_SOURCE_CODES}::text[]) THEN source
                  ELSE ${ENQUIRY_ENTRY_POINTS.unknown}::text END AS origin,
        COUNT(*)::int AS count,
        COUNT(*) FILTER (WHERE status = 'new')::int AS new,
        COUNT(*) FILTER (WHERE status = 'contacted')::int AS contacted,
        COUNT(*) FILTER (WHERE status = 'consultation_scheduled')::int AS consultation_scheduled,
        COUNT(*) FILTER (WHERE status = 'closed')::int AS closed,
        COUNT(*) FILTER (WHERE status IS NULL OR status NOT IN ('new', 'contacted', 'consultation_scheduled', 'closed'))::int AS other
      FROM active GROUP BY 1
    ), totals AS (
      SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status IS DISTINCT FROM 'closed')::int AS "open",
        COUNT(*) FILTER (WHERE status = 'new')::int AS new,
        COUNT(*) FILTER (WHERE status = 'contacted')::int AS contacted,
        COUNT(*) FILTER (WHERE status = 'consultation_scheduled')::int AS consultations,
        COUNT(*) FILTER (WHERE status = 'closed')::int AS closed,
        COUNT(*) FILTER (WHERE status <> 'closed' AND next_follow_up_at = today)::int AS "dueToday",
        COUNT(*) FILTER (WHERE status <> 'closed' AND next_follow_up_at < today)::int AS overdue,
        COUNT(*) FILTER (WHERE status <> 'closed' AND next_follow_up_at > today)::int AS upcoming${appointmentCounts}
      FROM active CROSS JOIN bounds
    )
    SELECT totals.*, to_char(bounds.today::timestamp, 'YYYY-MM-DD') AS "asOfDate",
      (SELECT COUNT(*)::int FROM scoped WHERE deleted_at IS NOT NULL) AS trash,
      COALESCE((
        SELECT jsonb_object_agg(category, count) FROM (
          SELECT COALESCE(NULLIF(selected_service_category, ''), 'unspecified') AS category, COUNT(*)::int AS count
          FROM active GROUP BY 1
        ) categories
      ), '{}'::jsonb) AS "byCategory",
      COALESCE((SELECT jsonb_object_agg(origin, count) FROM origin_counts), '{}'::jsonb) AS "bySource",
      COALESCE((
        SELECT jsonb_object_agg(origin, jsonb_build_object(
          'new', new, 'contacted', contacted, 'consultation_scheduled', consultation_scheduled, 'closed', closed, 'other', other
        )) FROM origin_counts
      ), '{}'::jsonb) AS "bySourceStatus",
      CASE WHEN bounds.include_recent THEN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', recent.id, 'fullName', enquiry.full_name, 'submittedAt', recent.submitted_at,
          'category', recent.selected_service_category, 'status', recent.status
        ) ORDER BY recent.submitted_at DESC, recent.created_at DESC, recent.id DESC)
        FROM (
          SELECT submitted_at, created_at, id, selected_service_category, status
          FROM active WHERE submitted_at IS NOT NULL
          ORDER BY submitted_at DESC, created_at DESC, id DESC LIMIT 4
        ) recent JOIN enquiries enquiry ON enquiry.id = recent.id
      ), '[]'::jsonb) ELSE '[]'::jsonb END AS recent
    FROM totals CROSS JOIN bounds
  `;
  if (!summary) throw new Error("Enquiry summary unavailable.");
  return { ...summary, appointmentAvailability: availability, appointments: availability === "available" ? summary.appointments : null };
}

async function getEnquiryByIdDb(sql, id, availability, includeTrashed = false) {
  const columns = sql.unsafe(enquiryWorkspaceColumns(availability));
  const active = sql.unsafe(includeTrashed ? "" : " AND deleted_at IS NULL");
  const [row] = await sql`SELECT ${columns} FROM enquiries WHERE id = ${String(id)}${active} LIMIT 1`;
  return rowToRecord(row, availability);
}

export async function getEnquiryById(id, { includeTrashed = false } = {}) {
  if (shouldUseDb()) {
    const sql = getSql();
    return getEnquiryByIdDb(sql, id, await appointmentAvailability(sql), includeTrashed);
  }
  const all = (await readAllJsonRaw()).map(normalizeDetailRecord);
  return all.find((r) => r.id === id && (includeTrashed || r.deletedAt == null)) || null;
}

function enquiryConflict() {
  return Object.assign(new Error("Enquiry changed during editing."), { code: "ENQUIRY_CONFLICT" });
}

function appointmentError(code) {
  return Object.assign(new Error(code), { code });
}

async function updateEnquiryDb(id, updates, expectedUpdatedAt) {
  const sql = getSql();
  const editsAppointment = Object.hasOwn(updates, "appointment");
  const availability = await appointmentAvailability(sql);
  if (editsAppointment && availability !== "available") {
    throw appointmentError(availability === "migration-required" ? "APPOINTMENT_MIGRATION_REQUIRED" : "APPOINTMENT_UNAVAILABLE");
  }
  const current = await getEnquiryByIdDb(sql, id, availability);
  if (!current) return null;
  if (expectedUpdatedAt && expectedUpdatedAt !== current.updatedAt) throw enquiryConflict();
  const now = nowIso();

  let status = current.status;
  let contactedAt = current.contactedAt || null;
  if (updates.status != null) {
    const ns = normalizeStatus(updates.status);
    if (!STATUS_VALUES.includes(ns)) throw new Error("Invalid status");
    status = ns;
    if (ns === "contacted" && !current.contactedAt) contactedAt = now;
  }
  if (editsAppointment) {
    if (current.status === "closed") throw appointmentError("APPOINTMENT_CLOSED");
    const { date, time } = updates.appointment;
    if ((date !== null && !isCalendarDate(date)) || (time !== null && (!date || !isAppointmentTime(time)))) {
      throw appointmentError("APPOINTMENT_INVALID");
    }
    if (date && (date !== current.appointment.date || time !== current.appointment.time)) {
      if (updates.status != null && updates.status !== "consultation_scheduled") throw appointmentError("APPOINTMENT_STATUS_CONFLICT");
      status = "consultation_scheduled";
    }
  }

  let adminNotes = current.adminNotes || "";
  if (Object.prototype.hasOwnProperty.call(updates, "adminNotes")) {
    adminNotes = safeString(updates.adminNotes || "", 2000);
  }

  const nextFollowUpAt = Object.hasOwn(updates, "nextFollowUpAt")
    ? toDateOnlyOrNull(updates.nextFollowUpAt)
    : current.nextFollowUpAt;
  const appointmentUpdate = editsAppointment
    ? sql`consultation_date = ${updates.appointment.date}::date, consultation_time = ${updates.appointment.time}::time(0),`
    : sql.unsafe("");

  const rows = await sql`
    UPDATE enquiries SET
      ${appointmentUpdate}
      status = ${status},
      admin_notes = ${adminNotes},
      next_follow_up_at = ${nextFollowUpAt}::date,
      contacted_at = ${contactedAt},
      updated_at = GREATEST(clock_timestamp(), updated_at + INTERVAL '1 millisecond')
    WHERE id = ${String(id)} AND deleted_at IS NULL
      AND date_trunc('milliseconds', updated_at) = ${current.updatedAt}::timestamptz
    RETURNING ${sql.unsafe(enquiryWorkspaceColumns(availability))}
  `;
  if (!rows[0]) throw enquiryConflict();
  return rowToRecord(rows[0], availability);
}

async function trashEnquiryDb(id) {
  const sql = getSql();
  const availability = await appointmentAvailability(sql);
  const rows = await sql`
    UPDATE enquiries SET
      deleted_at = clock_timestamp(),
      updated_at = GREATEST(clock_timestamp(), updated_at + INTERVAL '1 millisecond')
    WHERE id = ${String(id)}
      AND deleted_at IS NULL
      AND status = 'closed'
    RETURNING ${sql.unsafe(enquiryColumns(availability))}
  `;
  return rowToRecord(rows[0], availability);
}

async function restoreEnquiryDb(id) {
  const sql = getSql();
  const availability = await appointmentAvailability(sql);
  const rows = await sql`
    UPDATE enquiries SET
      deleted_at = NULL,
      updated_at = GREATEST(clock_timestamp(), updated_at + INTERVAL '1 millisecond')
    WHERE id = ${String(id)}
      AND deleted_at IS NOT NULL
    RETURNING ${sql.unsafe(enquiryColumns(availability))}
  `;
  return rowToRecord(rows[0], availability);
}

async function deleteEnquiryPermanentlyDb(id) {
  const sql = getSql();
  const rows = await sql`
    DELETE FROM enquiries
    WHERE id = ${String(id)}
      AND deleted_at IS NOT NULL
    RETURNING ${sql.unsafe(ENQUIRY_COLUMNS)}
  `;
  return rows[0] ? rowToRecord(rows[0]) : null;
}

async function trashEnquiryJson(id) {
  const records = await readAllJsonRaw();
  const idx = records.findIndex((r) => String(r.id) === String(id));
  if (idx === -1) return null;
  const current = normalizeRecord(records[idx]);
  if (current.deletedAt != null || current.status !== "closed") return null;
  const now = nowIso();
  const next = { ...current, deletedAt: now, updatedAt: now };
  records[idx] = { ...records[idx], ...next, id: current.id || records[idx].id };
  await writeAllJson(records);
  return normalizeRecord(records[idx]);
}

async function restoreEnquiryJson(id) {
  const records = await readAllJsonRaw();
  const idx = records.findIndex((r) => String(r.id) === String(id));
  if (idx === -1) return null;
  const current = normalizeRecord(records[idx]);
  if (current.deletedAt == null) return null;
  const now = nowIso();
  const next = { ...current, deletedAt: null, updatedAt: now };
  records[idx] = { ...records[idx], ...next, id: current.id || records[idx].id };
  await writeAllJson(records);
  return normalizeRecord(records[idx]);
}

async function deleteEnquiryPermanentlyJson(id) {
  const records = await readAllJsonRaw();
  const idx = records.findIndex((r) => String(r.id) === String(id));
  if (idx === -1) return null;
  const current = normalizeRecord(records[idx]);
  if (current.deletedAt == null) return null;
  records.splice(idx, 1);
  await writeAllJson(records);
  return current;
}

async function updateEnquiryJson(id, updates, expectedUpdatedAt) {
  const records = await readAllJsonRaw();
  const idx = records.findIndex((r) => String(r.id) === String(id));
  if (idx === -1) return null;
  const current = normalizeRecord(records[idx]);
  if (current.deletedAt) return null;
  if (expectedUpdatedAt && expectedUpdatedAt !== current.updatedAt) throw enquiryConflict();
  const now = new Date(Math.max(Date.now(), Date.parse(current.updatedAt) + 1)).toISOString();

  const next = { ...current };
  if (updates.status != null) {
    const ns = normalizeStatus(updates.status);
    if (!STATUS_VALUES.includes(ns)) throw new Error("Invalid status");
    next.status = ns;
    if (ns === "contacted" && !current.contactedAt) next.contactedAt = now;
    else next.contactedAt = current.contactedAt || null;
  }
  if (Object.prototype.hasOwnProperty.call(updates, "adminNotes")) {
    next.adminNotes = safeString(updates.adminNotes || "", 2000);
  }
  if (Object.prototype.hasOwnProperty.call(updates, "nextFollowUpAt")) {
    next.nextFollowUpAt = toDateOnlyOrNull(updates.nextFollowUpAt);
  }
  next.updatedAt = now;

  records[idx] = { ...records[idx], ...next };
  records[idx].id = current.id || records[idx].id;
  records[idx].status = next.status;
  records[idx].adminNotes = next.adminNotes;
  records[idx].nextFollowUpAt = next.nextFollowUpAt;
  records[idx].contactedAt = next.contactedAt;
  records[idx].updatedAt = next.updatedAt;
  await writeAllJson(records);
  return normalizeDetailRecord(records[idx]);
}

let pendingJsonEdit = Promise.resolve();

export async function updateEnquiry(id, updates, { expectedUpdatedAt } = {}) {
  if (shouldUseDb()) return updateEnquiryDb(id, updates, expectedUpdatedAt);
  if (Object.hasOwn(updates, "appointment")) throw appointmentError("APPOINTMENT_UNAVAILABLE");
  const edit = pendingJsonEdit.then(() => updateEnquiryJson(id, updates, expectedUpdatedAt));
  pendingJsonEdit = edit.catch(() => {});
  return edit;
}

export async function trashEnquiry(id) {
  if (shouldUseDb()) return trashEnquiryDb(id);
  return trashEnquiryJson(id);
}

export async function restoreEnquiry(id) {
  if (shouldUseDb()) return restoreEnquiryDb(id);
  return restoreEnquiryJson(id);
}

export async function deleteEnquiryPermanently(id) {
  if (shouldUseDb()) return deleteEnquiryPermanentlyDb(id);
  return deleteEnquiryPermanentlyJson(id);
}

// Exposed for migration tooling (safe, no PII logging by callers required)
export async function __readLegacyJsonRecords() {
  return (await readAllJsonRaw()).map(normalizeRecord);
}

// Exposed for focused unit testing of anti-spam helpers.
export {
  normalizeEmail,
  normalizePhone,
  makeFingerprint,
  makeSubmissionFingerprint,
  hashPayload,
  createEnquiryDb,
  IDEMPOTENCY_WINDOW_MS,
  DUPLICATE_WINDOW_MS,
};

// Resolves the HMAC secret used for enquiry fingerprinting.
// In production a dedicated ENQUIRY_FINGERPRINT_SECRET is required; the
// ADMIN_SESSION_SECRET fallback is intentionally not accepted so the two
// concerns remain isolated. Returns null when no usable secret is configured.
export function resolveFingerprintSecret() {
  if (process.env.NODE_ENV === "production") {
    return process.env.ENQUIRY_FINGERPRINT_SECRET || null;
  }
  return process.env.ENQUIRY_FINGERPRINT_SECRET || process.env.ADMIN_SESSION_SECRET || null;
}
