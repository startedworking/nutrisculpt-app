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

## Existing admin connection diagnostic

The original admin list failed in the Neon HTTP driver with `fetch failed` before a PostgreSQL response. The separately approved one-shot `SELECT 1 AS ok` later succeeded through the configured pooled connection. That probe verified connectivity and authentication for the diagnostic process. The original admin failure remains unverified, and the pooled connection is outside the isolated test setup.
