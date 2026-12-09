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
- [ ] `NEXT_PUBLIC_INSTA` / `NEXT_PUBLIC_YOUTUBE` only if approved public links exist
- [ ] No secret values committed to git or shared in logs
- [ ] `SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED` remains disabled until the separate Snapshot activation gate passes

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
- [ ] Transformation Snapshot save/restore/reset behaves as expected.
- [ ] Expert Connect submission succeeds and stores enquiry in Preview DB.
- [ ] Duplicate/idempotency protections behave as expected.
- [ ] Optional forwarding behavior matches owner decision (enabled/disabled).
- [ ] Admin login works with authorized credentials.
- [ ] Admin status update, Trash, Restore, Permanent Delete work in Preview.
- [ ] Analytics behavior matches owner decision/environment.

## Separate Snapshot attachment activation gate

- [ ] Approve the privacy notice, granular consent wording, minors policy, access roles, retention, backup handling and applicable legal review.
- [ ] Verify the target PostgreSQL identity and separately authorize migration 004 for production. Confirm the installed constraints after migration.
- [ ] Review provider request logging and forwarding, then separately authorize controlled activation.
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
- [ ] No unintended external forwarding.
- [ ] Analytics behavior matches decision.

## 11. Rollback procedure

- If critical issue found: stop further changes, notify owner.
- Roll back to previous known-good Vercel production deployment.
- If data issue: preserve evidence, do not run destructive DB fixes without authorization.
- Document incident, impacted records/users, and required follow-up.
- Only apply forward fix after owner approval and validation.
