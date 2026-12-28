# 10D isolated Neon preflight

## Approval and target

Identify the approved isolated project, branch ID, endpoint and database before running the preflight. The 10D-1 checkpoint permits read-only target verification. Provisioning, synthetic test writes, migration 004, branch cleanup, live activation and deployment require separate authorization.

Check `nutrisculpt-03b3-schema-only` in the approved Neon project first. The README documents it as the earlier integration target. Reuse it if the owner confirms its schema-only origin, it remains dedicated and isolated, and the preflight confirms it is empty with 001–003 ready and 004 absent. Review its Console history for any restore that could have copied records. A blank parent field supports the check but also appears for the default branch and other root branches. [Neon schema-only branch behavior](https://neon.com/docs/guides/branching-schema-only)

If the earlier branch is absent or fails those checks, obtain authorization for an owner-created schema-only branch. In the approved project, open **Branches → New branch**, select a source schema with 001–003 and without 004, choose **Schema only**, and use `nutrisculpt-10d-schema-only` or an owner-approved equivalent. Set expiration so the branch remains available for both phases. The target must be ready, non-default, unprotected and non-production. In **Connect**, select the branch, dedicated test database and dedicated test role, switch pooling off, and copy the direct read-write endpoint. Keep the connection URL and management credential in the test shell. [Neon Console setup](https://neon.com/docs/guides/branching-schema-only)

The guarded harness checks Neon management metadata for the project and branch IDs and the relationship between the branch, endpoint and database. It requires the direct `ep-…` hostname, a verified writable compute, the expected database and active PostgreSQL schema `public`, and ordinary empty tables for `enquiries`, `enquiry_idempotency_keys`, `enquiry_submission_fingerprints` and `enquiry_snapshot_attachments` wherever present. Confirm the branch’s schema-only provenance and independence in the Console yourself. Emptiness and metadata alone do not establish that provenance.

## PowerShell setup for a future approved run

Use a fresh PowerShell process and Node 22 or newer. Enter only the approved test identifiers and credentials. The secure prompts avoid echoing secrets. Close this shell at the end. Use the ordinary app’s existing configuration only for a separately authorized, read-only diagnostic.

```powershell
node --version
$env:TEST_NEON_PROJECT_ID = Read-Host 'Approved Neon test project ID'
$env:TEST_NEON_BRANCH_ID = Read-Host 'Approved br- test branch ID'
$env:TEST_NEON_ENDPOINT_HOST = Read-Host 'Approved direct ep- compute hostname'
$env:TEST_DATABASE_NAME = Read-Host 'Approved test database name'
$env:TEST_NEON_API_KEY = [pscredential]::new('neon', (Read-Host 'Test management API key' -AsSecureString)).GetNetworkCredential().Password
$env:TEST_DATABASE_URL = [pscredential]::new('neon', (Read-Host 'Direct test PostgreSQL URL' -AsSecureString)).GetNetworkCredential().Password
```

The test URL must contain the test role and password and match the approved host and database exactly. The harness accepts TLS with `sslmode=require` or `verify-full` and optional `channel_binding=require`. Keep these process-only values out of `.env` files, logs and command history. The test runner starts its own loopback API with synthetic secrets and a loopback forwarding sink.

### Read-only isolated verification

Run this only after access to the identified isolated target has been approved. It prints only schema states after the metadata, database identity and boolean emptiness checks pass.

```powershell
@'
import { connectTestTarget, inspectProtectionSchema, TestTargetError } from "./scripts/enquiries-neon-target.mjs";
try {
  const { sql } = await connectTestTarget();
  const [schema] = await sql`
    SELECT to_regclass('public.enquiries') IS NOT NULL AS enquiries,
           EXISTS (
             SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'enquiries' AND column_name = 'deleted_at'
           ) AS has_trash_column,
           to_regclass('public.enquiry_snapshot_attachments') IS NOT NULL AS migration_004
  `;
  console.info({ ...schema, migration_003: await inspectProtectionSchema(sql) });
} catch (error) {
  console.error(error instanceof TestTargetError ? error.message : "Read-only preflight failed.");
  process.exitCode = 1;
}
'@ | node --input-type=module
```

Before testing, expect `enquiries: true`, `has_trash_column: true`, `migration_003: 'ready'` and `migration_004: false`. If the preflight finds missing 001–003 on a confirmed isolated branch, `node scripts/test-enquiries-neon-integration.mjs --setup` is the existing guarded setup command. It applies supported missing base/protection migrations and may issue a synthetic pre-003 test request. Treat it as a write phase. If 004 is already present, use a clean pre-004 branch for rollback testing instead of dropping its table.

### Approved write phases

1. **Before 004.** Run the command below. Expect the enabled synthetic submission to fail with the child table absent and the parent, replay key and rapid-duplicate fingerprint to remain absent. The disabled path rejects the attachment and successfully stores an ordinary synthetic enquiry on the original schema for cleanup.

   ```powershell
   node scripts/test-enquiries-neon-integration.mjs --test-snapshot-before-004
   ```

2. **Apply only 004** after separate authorization and a passing before-004 run. The exact PowerShell command below reuses the verified connection in the same process, checks emptiness and prerequisites again, and applies the existing file in one transaction in `public`. Stop on a nonzero exit. A statement failure rolls back that transaction.

   ```powershell
   @'
   import { readFile } from "node:fs/promises";
   import { connectTestTarget, inspectProtectionSchema, TestTargetError } from "./scripts/enquiries-neon-target.mjs";
   try {
     const { sql } = await connectTestTarget();
     if (await inspectProtectionSchema(sql) !== "ready") throw new TestTargetError("Migration 003 is required.");
     const [state] = await sql`SELECT to_regclass('public.enquiry_snapshot_attachments') IS NOT NULL AS installed`;
     if (state.installed) throw new TestTargetError("Migration 004 is already present. Stop and review the target.");
     const migration = await readFile("migrations/004_add_enquiry_snapshot_attachments.sql", "utf8");
     await sql.transaction((tx) => [
       tx`SET LOCAL search_path TO public`,
       tx`SET LOCAL lock_timeout = '5s'`,
       tx.query(migration),
     ]);
     console.info("Migration 004 applied to the verified isolated target.");
   } catch (error) {
     console.error(error instanceof TestTargetError ? error.message : "Migration 004 failed.");
     process.exitCode = 1;
   }
   '@ | node --input-type=module
   ```

3. **After 004.** Run these independently and stop on a nonzero exit. The attachment suite covers selected persistence, same-key replay, changed payload conflicts, rapid duplicates, forwarding exclusions, authenticated on-demand access, confirmed removal, Trash, Restore, permanent-delete cascade and concurrent submissions. The existing suite verifies ordinary protected enquiries.

   ```powershell
   node scripts/test-enquiries-neon-integration.mjs --test-snapshot
   node scripts/test-enquiries-neon-integration.mjs --test
   ```

The suites write only run-scoped synthetic enquiries and associated attachment/protection data. Some cases deliberately exercise follow-up status updates, deletion, expiry and advisory locks. Cleanup targets only tracked synthetic names, keys and fingerprints, with attachments removed by the parent cascade. The final guard verifies empty tables. If cleanup fails, keep the branch isolated and review the test failure before any further writes or branch deletion.

### 10D-2D lifecycle retest after migration 004

In the configured test PowerShell session, check the existing isolated schema, then rerun the Snapshot suite. The schema command reads Neon identity, table emptiness and PostgreSQL catalog metadata. It applies no migrations.

```powershell
if (
    ($env:TEST_NEON_BRANCH_ID -cne 'br-small-firefly-a1312952') -or
    ($env:TEST_NEON_ENDPOINT_HOST -cne 'ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech') -or
    ($env:TEST_DATABASE_NAME -cne 'neondb')
) {
    throw 'The test settings do not match the verified isolated Neon target.'
}
node scripts/test-enquiries-neon-integration.mjs --check-snapshot-schema
if ($LASTEXITCODE -ne 0) { throw 'Stop and review the isolated schema.' }
node scripts/test-enquiries-neon-integration.mjs --test-snapshot
```

If a lifecycle assertion fails, keep the operation line and the separate expected/actual diagnostic. Diagnostics report only HTTP status, row count or a boolean comparison. The successful 24-check ordinary enquiry suite can be reused.

The owner completed the guarded schema check and the corrected Snapshot suite on the target above. All 11 Snapshot checks passed, including all six concurrency scenarios. Fixture cleanup and empty-table teardown passed. The before-004 result remains 4/4 and the ordinary enquiry result remains 24/24. This verifies isolated behavior only. The production migration and public activation require separate authorization.

## 3B-2 guarded admin workspace verification

The owner passed the 3B-1 schema check and all 12 PostgreSQL checks on the same isolated branch. The first 3B-2 run again verified migration 004 and reported 6 passes and 1 failure. The workspace case returned the wrong calendar date after a PATCH. The six subsequent concurrency checks were not reached. Synthetic cleanup passed and the tables were empty.

Run from the repository root in the PowerShell session with the six existing `TEST_*` variables. Reuse the pinned identity from the earlier verified run and use dedicated test credentials. The first command checks catalog metadata, identity and emptiness. Separately approve the synthetic writes before running the second command.

```powershell
if (
    ($env:TEST_NEON_BRANCH_ID -cne 'br-small-firefly-a1312952') -or
    ($env:TEST_NEON_ENDPOINT_HOST -cne 'ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech') -or
    ($env:TEST_DATABASE_NAME -cne 'neondb')
) {
    throw 'The test settings do not match the verified isolated Neon target.'
}
node scripts/test-enquiries-neon-integration.mjs --check-snapshot-schema
if ($LASTEXITCODE -ne 0) { throw 'Stop and review the isolated schema check.' }
# Run this next line after approving the synthetic writes.
node scripts/test-enquiries-neon-integration.mjs --test-snapshot
```

For the follow-up date retest, reuse the target guard above and run `node scripts/test-enquiries-neon-integration.mjs --test-snapshot`. The separate migration schema check already passed. Keep migration 004 in place.

Expect 13 checks, including the half-open IST received-date interval, complete counts and distributions, follow-up buckets and pagination, consultation status filtering, the private stale-edit response and clearing a reminder. The workspace case checks the PostgreSQL `DATE` and the API's returned calendar date separately. The suite creates run-scoped synthetic records, cleans up tracked fixtures and verifies empty tables. On failure, record the operation, numeric or boolean comparison, and cleanup outcome. Reuse the before-004 and ordinary enquiry results.

The owner reported 13/13 passing on the corrected 3B-2 run. The date checks, admin aggregates, stale-edit protection, attachment lifecycle, deletion cascade and all six concurrency scenarios passed. Synthetic cleanup passed and the isolated tables were empty afterward.

### Final Stage 3B consolidated verification

The owner completed this guarded sequence on branch `br-small-firefly-a1312952`, direct host `ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech`, database `neondb`. The commands and separate approval points remain documented for reference. Each command checks the six test-only settings against the pinned target and verifies Neon project and endpoint metadata, the connected database and `public` schema, and empty enquiry tables. At the end of that run, the isolated target had both 004 and 005. The before-005 and apply-005 commands require 005 to be absent.

| Owner-run command | Verified result |
| --- | --- |
| `--test-before-005` | 4 checks passed, 0 failed. Ordinary admin reads worked and unsupported appointment edits were explicitly refused. The 003 and 004 schemas and empty tables were verified. |
| `--apply-005` | Applied only migration 005. Verified both nullable appointment columns and the validated time-requires-date constraint. Preserved migration 004. |
| `--test-stage-3b` first run | 17 checks passed, 0 failed. Synthetic fixture cleanup passed and isolated enquiry tables were empty. |
| `--test-stage-3b` second run | 17 checks passed, 0 failed. Synthetic fixture cleanup passed and isolated enquiry tables were empty. |

1. With authorization for read-only access to the isolated target, verify migrations 003 and 004, the absence of 005, ordinary admin reads and explicit rejection of an appointment write through the loopback app. Expect four checks including teardown on this empty target.

   ```powershell
   node scripts/test-enquiries-neon-integration.mjs --test-before-005
   ```

2. With separate authorization to migrate this isolated target, apply only 005. The command refuses a partial or already installed appointment schema and applies the file in one transaction. It then verifies the nullable `DATE`, nullable `TIME(0) WITHOUT TIME ZONE` and validated time-requires-date constraint with read-only catalog queries. It also verifies that tables are still empty.

   ```powershell
   node scripts/test-enquiries-neon-integration.mjs --apply-005
   ```

   If 005 is already installed on the approved target, use `node scripts/test-enquiries-neon-integration.mjs --check-005-schema` for read-only verification. Retain 004 and use the existing evidence for earlier migrations.

3. With authorization for synthetic writes, run the combined suite once. It checks 004 and 005 before inserting fixtures and covers the cases below alongside the existing consent, attachment, duplicate, concurrency and deletion regressions. Expect 17 checks including synthetic fixture cleanup and empty-table teardown. On a failure, review the operation and cleanup outcome before any further writes.

   ```powershell
   node scripts/test-enquiries-neon-integration.mjs --test-stage-3b
   ```

| Area | Assertions for the same guarded run |
| --- | --- |
| Enquiry attribution | The website entry point and chosen service persist independently. The longest service-card code round-trips. Legacy and Unknown remain distinct. Per-origin totals and workflow counts exclude Trash and respect the Kolkata received-date range. |
| Recent dashboard refinements | Open and Closed filters and counts agree with stored records. Reopening preserves the reminder. Received-date analytics have the right scope. The authorized Recent Enquiries lookup returns the selected record. |
| Consultation scheduling | Cover date-only and timed appointments in Asia/Kolkata, the stored date and time, status-only records, independent reminders, rescheduling and clearing, concurrent edits, status changes, Trash, Restore and reopening. |

Both final runs verified the protection and Snapshot schemas, ordered replays and attachment conflicts, rapid duplicate prevention and forwarding exclusions, authorized viewing and removal, Trash/Restore and the permanent-delete cascade, all six concurrency scenarios, whole-dataset totals, stale-edit protection, Kolkata day boundaries, and exact appointment date and time persistence. The guarded workspace case reads PostgreSQL origin and service columns independently, checks per-origin workflow statuses outside Trash and the IST date range, and verifies distinct current, Legacy and Unknown tags. The earlier 4/4 rollback, 24/24 ordinary enquiry, 11/11 Snapshot, 12/12 admin foundation and 13/13 pre-scheduling admin workspace results are separate historical runs. [Guarded workspace and consultation cases](../scripts/enquiries-neon-cases.mjs) · [Development state](development-state.md)

## Stage 5 isolated verification for 006 and 007

### Stage 5D owner execution record

Ankit completed the sequence on the approved isolated Neon test branch. The initial local preflight had stopped before connecting because the six dedicated test settings were unavailable. The owner-provided results below record the completed verification. The isolated target now has migrations 001–007, and all four enquiry tables were empty after teardown.

| Phase | Owner-provided result |
| --- | --- |
| Before-006 read-only check | Verified the expected isolated schema and empty enquiry tables. Exit code 0. |
| Before-006 synthetic run | 5 checks passed, 0 failed. Verified the expected schema, accepted blank optional fields, a 503 for a selected time zone, successful same-key retry after clearing it, run-scoped cleanup and empty tables after teardown. Exit code 0. |
| Isolated migration 006 | Applied successfully and verified the resulting empty isolated schema. Exit code 0. |
| Before-007 read-only check | Ankit confirmed the expected successful output. |
| Before-007 synthetic run | Ankit reported a successful run. The harness checks time-zone persistence and admin retrieval, discovery compatibility and recovery with the same key, and cleanup. |
| Isolated migration 007 | Ankit confirmed successful execution. |
| After-007 read-only check | Verified the configured isolated Neon target and empty tables. Exit code 0. |
| Final Stage 5 PostgreSQL suite | 5 checks passed, 0 failed. Exit code 0. Ankit supplied the five PASS lines below. |

The before-007 entries are owner summaries. The detailed assertions are documented in the harness. [Stage 5 cases](../scripts/enquiries-neon-cases.mjs)

```text
PASS isolated Stage 5 schema is ready for after-007
PASS combined Stage 5 values persist through a lost response and appear once in private admin
PASS admin retrieves an older-shaped enquiry with both options omitted
PASS remove only this run's fixtures
PASS isolated enquiry tables are empty after teardown
5 checks passed, 0 failed.
```

The combined case discards the first response and retries with the same key. It checks that one enquiry and its protection rows survive the retry, that forwarding happens once and omits the optional fields, and that PostgreSQL and authenticated admin detail and list retrieval agree on Australia/Adelaide, Instagram, BMI calculator origin and Personal Training service interest. The older-shaped fixture checks that both new columns are NULL and that admin detail omits both fields while preserving the source and received timestamp.

Use this evidence for Stage 5D closure. Production migrations 004, 005, 006 and 007, public Snapshot activation and deployment remain separate approval gates. [Development state](development-state.md#stage-5d--isolated-postgresql-verification) · [Controlled release checklist](controlled-release-checklist.md#separate-database-migration-gates)

### Procedure for a future approved isolated run

The before-006 commands require the schema from migrations 001–005. Expect `public.enquiries` with soft-delete and consultation columns, the two protection tables, and the Snapshot attachment table with its cascade and v1 constraint. The four tables must be empty. The starting schema has neither `client_time_zone` nor `discovery_source` and neither of their constraints. Obtain separate approval for the future run's project, branch, direct endpoint and database.

In Neon Console, match the approved project, branch ID, direct compute host, database and dedicated test role. Confirm that the branch is isolated and schema-only and review its history for restores or other copies of records. Use the [secure PowerShell setup above](#powershell-setup-for-a-future-approved-run). The six `TEST_*` settings identify the approved target for every command. Keep the same configuration throughout the sequence and stop on any nonzero exit.

Each command checks the test URL against its configured host and database, requires TLS, and verifies the branch and endpoint against Neon management metadata. This includes a ready, non-default, unprotected branch and its enabled direct read-write endpoint. PostgreSQL must report the same database with active schema `public` and empty ordinary enquiry tables. Each synthetic run then verifies the complete expected schema phase before opening the loopback worker. Teardown deletes only this run's tracked names, keys and fingerprints and checks emptiness again.

| Phase | Read-only preflight | Separately approved synthetic run | Expected result |
| --- | --- | --- | --- |
| Before 006 | `node scripts/test-enquiries-neon-integration.mjs --check-stage-5-schema before-006` | `node scripts/test-enquiries-neon-integration.mjs --test-before-006` | Five checks pass, including schema and cleanup. Both optional fields may be blank. A selected zone returns 503 with instructions to clear it and leaves no enquiry, replay key or duplicate fingerprint. Clearing it permits the same-key retry. |
| After 006, before 007 | `node scripts/test-enquiries-neon-integration.mjs --check-stage-5-schema before-007` | `node scripts/test-enquiries-neon-integration.mjs --test-before-007` | Five checks pass. A selected zone persists and appears in authenticated admin retrieval. A selected discovery answer returns 503 with no partial write. Clearing only discovery and retrying with the same key retains the zone. |
| After 007 | `node scripts/test-enquiries-neon-integration.mjs --check-stage-5-schema after-007` | `node scripts/test-enquiries-neon-integration.mjs --test-stage-5` | Five checks pass. The case discards the first response, reads the saved row, then replays the same key. One matching enquiry and one loopback forwarding call remain. PostgreSQL and authenticated admin retrieval agree on the selected time zone, Instagram, BMI calculator entry and Personal Training service interest. A separate older-shaped synthetic fixture has both new fields NULL and the admin representation omits them. |

Run the preflight and synthetic test in each row before advancing. Between rows, obtain separate authorization for the corresponding SQL file. The ordinary harness modes do not apply 006 or 007. If an authorized operator uses the command below, it repeats target and schema checks, applies exactly the named migration in one transaction, and verifies the resulting phase and emptiness. Defining this PowerShell here-string makes no connection.

```powershell
$stage5MigrationScript = @'
import { readFile } from "node:fs/promises";
import { assertStage5Schema, confirmEmptyTestTarget, connectTestTarget, TestTargetError } from "./scripts/enquiries-neon-target.mjs";

const migrations = new Map([
  ["006", { file: "006_add_client_time_zone.sql", before: "before-006", after: "before-007" }],
  ["007", { file: "007_add_discovery_source.sql", before: "before-007", after: "after-007" }],
]);
try {
  const number = process.argv[2];
  const migration = migrations.get(number);
  if (!migration) throw new TestTargetError("Select migration 006 or 007 explicitly.");
  const { sql } = await connectTestTarget();
  await assertStage5Schema(sql, migration.before);
  const statement = await readFile(`migrations/${migration.file}`, "utf8");
  await sql.transaction((tx) => [
    tx`SET LOCAL search_path TO public`,
    tx`SET LOCAL lock_timeout = '5s'`,
    tx.query(statement),
  ]);
  await assertStage5Schema(sql, migration.after);
  await confirmEmptyTestTarget(sql);
  console.info(`Migration ${number} and the resulting empty isolated schema were verified.`);
} catch (error) {
  console.error(error instanceof TestTargetError ? error.message : "Migration or post-migration verification failed. Review the isolated schema before retrying.");
  process.exitCode = 1;
}
'@
```

After the before-006 run and separate 006 approval, run `$stage5MigrationScript | node --input-type=module - 006`. After the before-007 run and separate 007 approval, run `$stage5MigrationScript | node --input-type=module - 007`. If an apply or post-apply check fails, run the authorized read-only schema check to establish the state before another write. Keep credentials in the test process environment and close the test shell when finished.

## Existing admin connection diagnostic

The original admin list failed in the Neon HTTP driver with `fetch failed` before a PostgreSQL response. The separately approved one-shot `SELECT 1 AS ok` later succeeded through the configured pooled connection. That probe verified connectivity and authentication for the diagnostic process. The original admin failure remains unverified, and the pooled connection is outside the isolated test setup.

### Ordinary runtime diagnostic

On the restarted local build, sign in as the authorized owner and open Overview and Enquiries. In the browser Network panel, check the HTTP status from `GET /api/admin/enquiries/summary` and `POST /api/admin/enquiries`. A successful read returns 200. If unavailable, report the two status numbers and any server line beginning `Admin enquiry summary failed` or `Admin enquiry list failed`.

After separate owner authorization, run this once from the repository root in PowerShell. It loads the ordinary production configuration, requires its selected pooled endpoint and refuses the known isolated test endpoint. The one read-only SQL statement checks connection, visible columns, SELECT privileges and the business date output format. It reads catalogue metadata only and reports booleans or a sanitized error code.

```powershell
@'
import nextEnv from "@next/env";
import { getSql, getDatabaseConfig } from "./lib/db.js";
import { getEnquiryReadErrorCode } from "./lib/enquiries.js";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const summaryColumns = ["id", "status", "submitted_at", "created_at", "next_follow_up_at",
  "selected_service_category", "source", "deleted_at"];
const listColumns = [...summaryColumns, "full_name", "email", "country_code", "phone_number",
  "selected_service_category_label", "primary_goal", "primary_goal_category", "coaching_preference",
  "age_group", "city", "admin_notes", "contacted_at", "updated_at"];

let approvedTarget = false;
try {
  const pooled = new URL(process.env.DATABASE_URL_POOLED);
  approvedTarget = getDatabaseConfig().preferred === "DATABASE_URL_POOLED" &&
    /^postgres(?:ql)?:$/.test(pooled.protocol) && /-pooler\./.test(pooled.hostname) &&
    pooled.hostname.replace(/-pooler(?=\.)/, "") !== "ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech";
} catch {
  // An incomplete or unparsable configuration must stop before a request.
}

if (!approvedTarget) {
  console.error("ORDINARY_POOLED_TARGET_GUARD_FAILED");
  process.exitCode = 1;
} else {
  try {
    const [[result]] = await getSql().transaction((sql) => [sql`
      WITH target AS (SELECT to_regclass('enquiries')::oid AS relation),
      attrs AS (
        SELECT a.attname::text AS name, a.atttypid,
               has_column_privilege(target.relation, a.attnum, 'SELECT') AS readable
        FROM target JOIN pg_catalog.pg_attribute a ON a.attrelid = target.relation
        WHERE a.attnum > 0 AND NOT a.attisdropped
      )
      SELECT true AS "connected", target.relation IS NOT NULL AS "enquiriesVisible",
        ${summaryColumns}::text[] <@ ARRAY(SELECT name FROM attrs) AS "summaryColumnsPresent",
        ${listColumns}::text[] <@ ARRAY(SELECT name FROM attrs) AS "listColumnsPresent",
        ${summaryColumns}::text[] <@ ARRAY(SELECT name FROM attrs WHERE readable) AS "summaryColumnsReadable",
        ${listColumns}::text[] <@ ARRAY(SELECT name FROM attrs WHERE readable) AS "listColumnsReadable",
        EXISTS (SELECT 1 FROM attrs WHERE name = 'next_follow_up_at' AND atttypid = 'date'::regtype) AS "followUpIsDate",
        (statement_timestamp() AT TIME ZONE 'Asia/Kolkata')::date::text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AS "overviewDateIsIso"
      FROM target
    `], { readOnly: true, fetchOptions: { signal: AbortSignal.timeout(12000) } });
    if (!result || !Object.values(result).every((value) => typeof value === "boolean")) {
      throw new Error("Unexpected diagnostic result");
    }
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(getEnquiryReadErrorCode(error));
    process.exitCode = 1;
  }
}
'@ | node --input-type=module
```
