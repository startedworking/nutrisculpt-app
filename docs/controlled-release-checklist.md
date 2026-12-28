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
- Keep current photography. Personal photography and client stories are deferred until after launch.
- Check the international online enquiry path and complimentary first consultation wording. Keep public paid booking and optional web analytics off. [Owner decisions](owner-release-decisions.md)
- Record issues/approvals in `docs/owner-release-decisions.md`.

## 2. Approval and finalization of legal pages

- Check the confirmed business identity, privacy contact and service terms against the site. Complete the [India and international legal review](owner-legal-review.md).
- Confirm responsibility for the [manual deletion and request procedure](privacy-and-data-handling.md#manual-enquiry-retention). Rehearse date calculations, later contact, Trash, restore, permanent deletion and provider copies using synthetic records on a separately authorised target. Resolve consent evidence, guardian verification, correction and applicable retention exceptions.
- Confirm analytics/forwarding/provider disclosures against actual deployment configuration.
- Update legal page copy only after owner approval.
- Run lint/build and relevant checks after legal copy changes.

## 3. Verification of required environment configuration

Hosting and the public origin are pending. Verify the following at the chosen host in each authorised environment. Keep actual values out of evidence.

- [ ] `DATABASE_URL` / `DATABASE_URL_POOLED` (as required by deployment design)
- [ ] `ADMIN_SESSION_SECRET`
- [ ] `ADMIN_EMAIL`
- [ ] `ADMIN_PASSWORD_HASH`
- [ ] `ENQUIRY_FINGERPRINT_SECRET`
- [ ] Leave `GOOGLE_APPS_SCRIPT_FORWARDING_ENABLED` and `GOOGLE_APPS_SCRIPT_URL` unset. Either change in processing or activation requires separate review. Verify no host-injected analytics or tracking.
- [ ] `ENQUIRY_TRUSTED_IP_HEADER` only where trusted ingress overwrites it
- [ ] Scope `NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN` to the approved production build only. Use a public HTTPS domain without credentials, port, path, query or fragment. No host fallback. Keep it absent on branches and previews. The build rejects nonproduction Vercel and Netlify contexts when supplied. Verify the actual host exposes the relevant environment markers. Never serve a production build on a preview alias without separate access and indexing controls.
- [ ] For `startedworking/nutrisculpt-app`, verify the project and the Production domain in Vercel. After release approval, set `NEXT_PUBLIC_NUTRISCULPT_CANONICAL_ORIGIN` to `https://nutrisculpt-app.vercel.app` in Production only. The build also needs Vercel's system variables `VERCEL_ENV=production` and `VERCEL_PROJECT_PRODUCTION_URL=nutrisculpt-app.vercel.app`. Do not manually override the system variables. Missing or conflicting markers keep this address unindexed. Never reuse a Preview build for this production change.
- [ ] Rebuild on origin changes. Confirm a single self-canonical and matching Open Graph URL for every public page, clean sitemap destinations and a matching robots sitemap declaration. Verify host aliases redirect to the approved domain. Check missing states, admin and APIs for no indexing, with authentication and access controls independent of robots rules. Verify public link copying only on the approved origin. Previews should omit URLs and sitemap destinations, disallow crawling and request no indexing.
- [ ] Confirm hosting regions, subprocessors, contracts, HTTPS, log redaction, incident handling, retention, backups and restore settings. Recheck database and communication providers. Confirm equivalent controls for `dev` if the provider does not honour `vercel.json`.
- [ ] No secret values committed to git or shared in logs
- [ ] `SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED` remains disabled until the separate Snapshot activation gate passes
- [ ] Distributed admin login throttling is enforced and verified across instances at trusted ingress or through shared enforcement. The current process-local limiter is a secondary control.
- [ ] Test each endpoint separately. Use the independent limits below unless the owner explicitly approves a shared budget.

### Launch 2 · Proposed Vercel Firewall configuration

**Proposed only.** Confirm hosted use is eligible under the [Hobby terms](https://vercel.com/legal/terms) before public release. [Vercel rate limits](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) allow one rate-limit rule on Hobby. Counters are regional. Publishing a rule or changing environments needs separate approval.

**One-rule option for owner review.** If approved, use the settings in steps 1–2 with one rule for both paths. Select Request Path → Is any of and enter all four path variants from the table. Use a shared limit of **5 POST requests per IP per 300 seconds**, fixed window, HTTP 429. Leave GET requests untouched. This reduces the admin budget from ten to five and lets one route consume the other route's allowance for everyone sharing an IP in the same region. Keep the existing application checks. If independent budgets are required, keep the two limits below and arrange shared storage or equivalent enforcement.

For the shared option, follow step 3 in Preview first. In step 4 use the same harmless fixtures with three login POSTs and two enquiry POSTs in one fresh window. Verify a sixth POST is blocked on either path, a GET still works, another IP is independent and the limit resets. Check that the blocked request never reaches the function. Apply step 5 before any production change.

**Original two-rule option for independent budgets**

1. In the authorized project open **Firewall → Configure → + New Rule**. Check for overlapping bypass rules and earlier terminating actions. Start in an isolated Preview environment. Use **Environment → Equals → Preview** and **Method → Equals → POST**. Combine these with the path condition below using **AND**. [Rule fields and operators](https://vercel.com/docs/vercel-firewall/vercel-waf/rule-configuration)
2. For each row choose **Rate Limit → Fixed Window**, counting key **IP** only, time window **300 seconds**, and action **Too Many Requests (429)**. Leave response conditions empty to count every matching POST, including retries and successes. Use independent rules so the two routes have separate budgets.

| Proposed name | Request Path → Is any of | Request limit per IP |
|---|---|---:|
| NutriSculpt admin login | `/api/admin/login`, `/api/admin/login/` | 10 |
| NutriSculpt public enquiries | `/api/expert-connect`, `/api/expert-connect/` | 5 |

3. Use **Save Rule → Review Changes**. Confirm the project, environments, actions and rule order. **Publish** changes live firewall policy and needs separate authorization. Log mode alone cannot demonstrate blocking. After Preview acceptance and separate production approval, apply the same limits to **Production** with the appropriate environment condition. Check all public hostnames. [Dashboard procedure](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)
4. In authorized Preview, verify each rule in a fresh window with same-origin synthetic requests from one IP in one region. Use an empty JSON object for login and a filled synthetic honeypot for enquiries so permitted requests stop at application validation (400), before authentication failure counting, enquiry IP counting or storage. Expect the next POST after 10 or 5 respectively to return 429 at the firewall. Check **Firewall → Overview** filtered by rule and confirm blocked requests do not invoke the function. Verify independent budgets for another IP and the other path, unaffected GETs, and recovery in a new window. Confirm the limit persists across different application instances in the same region. If instance distribution cannot be evidenced, record that check as pending.
5. Verify legitimate sign-in, enquiry submission and same-key retry separately with approved fixtures. Check shared-network false positives. Record only the environment, rule names, region, time, counts, status codes and redacted evidence of instance distribution. Do not capture request bodies, addresses, credentials or cookies. Verify production policy separately after authorization. If a rule blocks legitimate use, obtain approval to restore the previous policy and recheck both routes.

Keep the existing secondary controls. Login counts ten failed attempts in five minutes across each process and clears its history on success. Public enquiries count five submissions per five minutes per valid trusted IP in each process. Leave `ENQUIRY_TRUSTED_IP_HEADER` unset unless the actual ingress overwrites it with a single verified client IP. With no trusted address the application skips that IP check. Keep bounded requests, the honeypot, consent validation, idempotency and duplicate protection in place.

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
- Use the selected provider’s verified rollback procedure to return to the previous approved production deployment.
- If data issue: preserve evidence, do not run destructive DB fixes without authorization.
- Document incident, impacted records/users, and required follow-up.
- Only apply forward fix after owner approval and validation.
