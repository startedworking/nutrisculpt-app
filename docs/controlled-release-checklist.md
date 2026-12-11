# Controlled Release Checklist

**Status:** Documentation only. Do not execute deployment steps without explicit owner authorization.

## Preconditions (must be true before any deployment action)

- [ ] Owner has reviewed the actual website on a local/dev review build.
- [ ] Owner has completed `docs/owner-release-decisions.md`.
- [ ] Legal drafts (`/privacy-policy`, `/terms`, `/disclaimer`) are finalized and approved by owner/legal reviewer.
- [ ] No uncommitted code changes.
- [ ] `origin/dev` and `upstream/dev` reconciled as expected.
- [ ] Production release target remains `main` only after explicit owner approval.

## 1. Owner review of the actual website

- Review homepage, services, calculators, Transformation Snapshot, Expert Connect, admin login flow (authorized owner only), and legal pages.
- Confirm public copy, credentials, contact links, and service claims.
- Replace the temporary Stage 5A images before the final pre-launch check, then verify the real photos in both themes at desktop and mobile sizes. [Photography checkpoint](development-state.md#stage-5a--coaching-content-and-section-photography)
- Confirm the pre-launch international consultation and marketing analytics scope. If public self-service booking is required at launch, verify it as a separate implementation. [International consultations](development-roadmap.md#stage-5--international-consultations) · [Pre-launch analytics](development-roadmap.md#pre-launch-analytics-review)
- Record issues/approvals in `docs/owner-release-decisions.md`.

## 2. Approval and finalization of legal pages

- Confirm business identity, jurisdiction, privacy contact, retention, and service terms.
- Confirm analytics/forwarding/provider disclosures against actual deployment configuration.
- Update legal page copy only after owner approval.
- Run lint/build and relevant checks after legal copy changes.

## 3. Verification of required environment configuration

Verify in the target Vercel project/environment (values not recorded in repo):

- [ ] `DATABASE_URL` / `DATABASE_URL_POOLED` (as required by deployment design)
- [ ] `ADMIN_SESSION_SECRET`
- [ ] `ADMIN_EMAIL`
- [ ] `ADMIN_PASSWORD_HASH`
- [ ] `ENQUIRY_FINGERPRINT_SECRET`
- [ ] `GOOGLE_APPS_SCRIPT_URL` only if forwarding is explicitly approved/enabled
- [ ] `ENQUIRY_TRUSTED_IP_HEADER` only where trusted ingress overwrites it
- [ ] Set `NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN` only for an owner-approved public HTTPS origin. Verify that copied links contain only the expected calculator path and keep the link action unavailable when the origin is absent.
- [ ] No secret values committed to git or shared in logs
- [ ] `SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED` remains disabled until the separate Snapshot activation gate passes
- [ ] Distributed admin login throttling is enforced and verified across instances at trusted ingress or through shared enforcement. The current process-local limiter is a secondary control.

## 4. Isolated Preview database validation

- Use the dedicated Preview Neon branch/environment only (`nutrisculpt-preview` / `br-frosty-cherry-a1uq9j8k` as previously documented; re-verify before use).
- Confirm Preview env points to Preview DB only (never Production DB).
- Confirm required schema/migrations are present.
- Confirm no production data is used for Preview testing.
- Do not run destructive queries.

## 5. Controlled Preview deployment after authorization

- Obtain explicit owner authorization for Preview deployment.
- Deploy Preview from approved commit/branch.
- Confirm Preview URL, environment, and deployment target.

## 6. Preview functional smoke testing

- [ ] Homepage loads; navigation works.
- [ ] Legal pages load and show approved content.
- [ ] Calculator pages load and compute locally.
- [ ] Verify the neutral and opted-in calculator PNGs, copy-link availability, and manual share instructions in Firefox and WebKit as well as Chromium. Check physical phones, screen readers, native image sharing and cancellation where supported.
- [ ] Review the calculator charts at phone size and increased text size. Verify that shared-image labels, markers, scales and geometry use the disclosed results or approved static context.
- [ ] Transformation Snapshot save/restore/reset behaves as expected.
- [ ] Expert Connect submission succeeds and stores enquiry in Preview DB.
- [ ] Duplicate/idempotency protections behave as expected.
- [ ] Optional forwarding behavior matches owner decision (enabled/disabled).
- [ ] Admin login works with authorized credentials.
- [ ] Admin status update, Trash, Restore, Permanent Delete work in Preview.
- [ ] Admin Overview and filters agree on the Kolkata business date. Verify reminder editing and conflict recovery using synthetic records.
- [ ] Verify the admin shows scheduling as unavailable with the ordinary schema until separately approved migration 005 is installed. For a release that enables scheduling, verify the 005 date, time and constraint on the authorized target, then check the drawer and appointment groups with synthetic records. The Snapshot activation decision is independent. [Guarded isolated evidence procedure](10d-isolated-neon-preflight.md#final-stage-3b-consolidated-verification)
- [ ] Analytics behavior matches owner decision/environment.

## Separate database migration gates

- [ ] **Migration 004 · Snapshot storage.** Verify the intended release database identity and obtain separate authorization to install `004_add_enquiry_snapshot_attachments.sql`. Confirm the storage table, primary key, cascading foreign key and v1 check constraint. Keep public Snapshot intake disabled during schema verification. The approved isolated target already has 004 and its prior verification is recorded. [Isolated schema evidence](10d-isolated-neon-preflight.md#10d-2d-lifecycle-retest-after-migration-004)
- [ ] **Migration 005 · Consultation scheduling.** Verify the intended release database identity and obtain separate authorization to install `005_add_consultation_appointments.sql`. Confirm the nullable date, optional time and time-requires-date constraint. Before 005, the expected admin notice explains why appointment scheduling is unavailable. Ordinary enquiry management and Overview continue on the existing schema. The owner verified 005 and passed the combined suite twice on the isolated target. [Stage 3B isolated verification](10d-isolated-neon-preflight.md#final-stage-3b-consolidated-verification)

- [ ] **Migration 006 · Client time zones.** Obtain separate authorization and verify the isolated target before applying `006_add_client_time_zone.sql`. Before applying it, check that an ordinary synthetic enquiry can save and a selected zone returns a clear retry response without storing the enquiry. After applying it, verify the nullable column, selected and omitted values, same-key retry, duplicate protection, private detail readback and dates on either side of a daylight-saving transition. Timed appointments use the separately authorized 005 schema. Approve the public privacy notice for the optional field before release. [Stage 5B checkpoint](development-state.md#stage-5b--client-time-zones)
- [ ] **Migration 007 · Discovery source.** Obtain separate authorization and verify the isolated target before applying `007_add_discovery_source.sql`. Before applying it, verify that blank discovery answers can save and that a selected answer returns the recovery message. After applying it, verify the nullable column and allowed values, an older record, a blank answer, selected discovery alongside independent website attribution and service interest, same-key retries, and rapid-duplicate protection. Approve the public privacy notice for the optional discovery field before release. [Stage 5C checkpoint](development-state.md#stage-5c--optional-discovery-source)

## Separate Snapshot attachment activation gate

- [ ] Approve the privacy notice, granular consent wording, minors policy, access roles, retention, backup handling and applicable legal review.
- [ ] Confirm migration 004 is installed and verified on the release target before activating public intake. Authorized viewing and removal of stored attachments are available where 004 is installed while the public flag is off.
- [ ] Review provider request logging and forwarding, then obtain separate approval to set `SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED=true` under the controlled activation plan.
- [ ] Verify the public URL, Firefox, WebKit and physical-device journeys under the controlled release plan.
- [ ] Record who can pause intake and how to verify ordinary enquiries and authorized removal after the flag is disabled.

## 7. Final review of dev versus main

- Compare approved release commit on `dev` against `main`.
- Confirm only intended release changes are included.
- Confirm no secrets, local env files, or test artifacts are included.
- Reconfirm owner approval for promotion.

## 8. Explicit owner approval to promote to main

- [ ] Owner gives explicit written approval to promote/deploy to production.
- [ ] Release commit SHA recorded.
- [ ] Rollback owner/contact identified.

## 9. Production deployment

- Promote approved commit to `main` only after step 8.
- Deploy production with verified Production env vars.
- Confirm production uses Production Neon branch only (`br-dawn-forest-a141h1n9` as previously documented; re-verify).

## 10. Post-deployment smoke tests

- [ ] Public pages load over HTTPS.
- [ ] Legal pages show approved final text.
- [ ] Calculators and Transformation work.
- [ ] Expert Connect submission stores record in Production DB.
- [ ] Admin login and enquiry management work.
- [ ] Review ordinary admin retrieval and sanitized diagnostics during controlled verification. The historical Neon transport failure remains undetermined, and the owner confirmed ordinary retrieval resumed.
- [ ] No unintended external forwarding.
- [ ] Analytics behavior matches decision.

## 11. Rollback procedure

- If critical issue found: stop further changes, notify owner.
- Roll back to previous known-good Vercel production deployment.
- If data issue: preserve evidence, do not run destructive DB fixes without authorization.
- Document incident, impacted records/users, and required follow-up.
- Only apply forward fix after owner approval and validation.
