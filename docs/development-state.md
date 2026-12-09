# NutriSculpt development state

## Resume point

- Stage 2 closed on `dev` at `3f4a752dc568b17d11705cd91d21cc06b079a25c`. The owner-approved 15-file commit was verified on live `origin/dev`. The committed Vercel configuration disables deployment from `dev`.
- Stage 3 is local and defaults to disabled. The next checkpoint is separate owner authorization for the isolated Neon verification phases in [privacy and data handling](privacy-and-data-handling.md). Stage 3 staging, commit, push, migration, feature activation and Stage 4 await separate authorization.
- Batch 7 was implemented and verified on `dev` from base commit `1ed61e9`.
- The local report `7D-4B3-TO-4C3-CONSOLIDATED-EVIDENCE.md` records the earlier Snapshot and export baseline. The owner accepted the 7D-4D visual refinements and approved targeted 7D-5 export changes and validation.

## 7D-4D checkpoints

- Documentation foundation recorded. The roadmap separates authorized local work from proposed stages.
- Baseline captured before presentation changes at 1366 CSS pixels and 100% zoom. Both open panels were 1118px wide and their first paragraphs were about 506px wide due to the shared paragraph constraint. Evidence is in `test-results/7D-4D/Before-geometry.json`.
- 7D-4D-1 and 7D-4D-2 are implemented. The Snapshot uses responsive education and disclaimer cards and a goal-based CTA section. The new cases check geometry, text selection, keyboard controls, category mappings and referral URLs.
- 7D-4D-3 specimen review is complete for the minimal, selected and Imperial PDFs and both PNGs. Windows rendered the three PDFs. The Imperial sample has a sparse last reference page for owner review. Export generation and selection code were preserved.
- Consolidated validation passed in Chromium with 81 of 81 Snapshot tests, including all 79 original cases. The local report `7D-4D-CONSOLIDATED-EVIDENCE.md` records the visual evidence and export inventory.

## 7D-5 final validation

- Batch 7 includes the Daily Calorie layout, Heart Rate guidance, and the shared numeric-input interaction standard. Transformation includes optional Page 1 inputs, canonical units, a session-scoped Snapshot, personalized observations, educational disclosures, service referrals and local exports.
- PDF goal headings and reference spacing are corrected. The PNG cards are balanced according to the number of explicitly selected groups. Export data filtering and eligibility rules remain unchanged.
- Lint and the relevant Node suites passed. The npm registry retry reported zero production dependency vulnerabilities.
- The final production build `kpb_Unw7G47LYiSL57Hau` returned HTTP 200 at `http://localhost:3000/transformation`. Chromium passed 84 Snapshot, 9 numeric-input, 12 standalone PNG, 7 Calorie/Macro and 7 Water/Heart Rate tests. Windows opened 17 sampled PDFs, and both selected PNG downloads matched their previews.
- Historical 7D-5 finding. Reload could re-enable the adult nutrition estimates when the non-persisted life-stage answer returned to unanswered. The owner approved the 7D-5A correction below.
- The exact proposed source commit inventory and verification evidence are recorded in the local report `7D-5-FINAL-CONSOLIDATED-EVIDENCE.md`. Proposed paths cover the four changed pages, Snapshot export files, shared numeric controls, durable tests, `AGENTS.md` and persistent project documentation. Local reports, generated exports and diagnostic scripts stay outside the proposed source commit.

## 7D-5A nutrition eligibility

- General adult energy and illustrative macros require an explicit **Neither** response in the applicable pathway, including after reload. The contextual action opens and focuses the existing optional input. Valid estimates use the same calculation and export model.
- The life-stage answer and confirmation state are temporary. Returning to the form closes the Snapshot and discards the existing preview. Current verified status and the updated commit inventory belong in the local report `7D-5A-ELIGIBILITY-SAFETY-EVIDENCE.md`.
- The final production build `Ojzi0s6ng7IU8_RMJcqix` returned HTTP 200 for Transformation. Chromium passed 88 Snapshot cases, including the 84-case 7D-5 baseline. Lint, relevant Node suites and the diff check passed. The previous reload finding is resolved on-screen and in the local exports.

## Verification practice

Use the focused `tests/transformation-snapshot-7c.spec.ts` with Chromium and the production server at `http://localhost:3000/transformation`. Run lint, `npm test`, and the relevant Node suites in `scripts/`. Run numeric-input and standalone PNG specs when those areas or their shared implementation change. Use the local final report for the suite inventory. Use synthetic inputs for visual evidence.

## 7E handover

The owner approved the 20-file Batch 7 commit inventory from the local 7D-5A evidence report and authorized the consolidated commit and push to `origin/dev`. The next planned stage is essential homepage work, including shared navigation at 768px, subject to separate owner authorization. The public Transformation URL, Firefox and WebKit coverage, physical-device checks and controlled-release verification remain outstanding. Production release requires separate authorization.

## Stage 2 homepage · 9A–9E

- Batch 7 was committed and pushed to `origin/dev` as `a256492368af32591bfa669b69c22832036ed6a1`. The owner authorized Stage 2 local homepage and navigation work on that base.
- The homepage now leads with the brand hero and an illustrative Snapshot, followed by Meet Your Coach, Who We Help, Services, Approach, the optional fitness journey, coaching formats and Expert Connect. The existing routes and referral context remain in use.
- The reusable local photo frame supports approved hero, coach and service imagery. The current hero uses the official logo and services use their category icons. Authentic client experiences await approved content.
- Before the header change, a 768px Chromium capture measured the top row at 64px and the wrapped Expert Connect control at 76px. The new header uses compact navigation below 1024px, removes the broken Testimonials destination and supports keyboard and pointer dismissal.
- Stage 2 local verification is complete. Build `MKbaOIJ6QwumMe_NKX6wo` is running at `http://localhost:3000`. Chromium passed 59 focused tests and Mobile Chrome emulation passed 12. The six widths in both themes showed zero horizontal overflow and no clipped header controls.
- The local report `STAGE-2-HOMEPAGE-CONSOLIDATED-EVIDENCE.md` records the verified implementation and 15-file commit inventory. The owner accepted the structural changes and deferred wording, photography and further polish.

## Stage 3 Snapshot enquiry · 10A–10D

- **10A** defines a versioned, minimized attachment drawn from eligible Snapshot values and a separate table linked to the enquiry. Only the literal server setting `SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED=true` enables public submission.
- **10B** adds a single-use in-memory handoff, no preset categories, a numerical preview, independent retention acknowledgement and explicit removal. Reviews and tests cover navigation traffic, temporary state and the existing enquiry protections. The public response and external forwarding use ordinary enquiry fields.
- **10C** adds an authenticated, on-demand private detail area with server-controlled interpretation text and confirmed removal. Trash retains the associated record. Permanent enquiry deletion is designed to cascade through migration 004.
- **10D** covers migration `004_add_enquiry_snapshot_attachments.sql`, local regressions and guarded before/after Neon cases. The owner verified rollback, concurrent writes and cascading deletion on the isolated branch. See 10E for the final status.
- The initial Stage 3 local baseline passed 112 focused Chromium tests, 11 Mobile Chrome tests, 81 core Node tests and 81 combined enquiry and Snapshot Node test entries on build `_hI-BlyJ2i2aeU9lBXFyw`.
- Public URL, Firefox, WebKit, physical-device and controlled-release checks remain outstanding. No release has been authorized.

## 10D-0 · Admin reliability and isolated preflight

- `dev` remains at `3f4a752dc568b17d11705cd91d21cc06b079a25c`. Snapshot attachments remain disabled and Stage 3 changes remain local.
- Redacted server logs show the existing admin list request failing in the Neon HTTP transport with `fetch failed`. The ordinary list query is independent of 004. A separately approved `SELECT 1 AS ok` succeeded through the pooled connection, establishing connectivity for the diagnostic process. The original admin failure remains unverified. No enquiry records were read during diagnosis.
- The admin list now reports temporary unavailability with a private 503 and logs only an allowlisted diagnostic code. The dashboard presents counts only after a successful response, distinguishes unauthorized and empty states, and cancels superseded requests. Malformed session cookies now return 401.
- Four focused Chromium admin tests and the offline Node list-query compatibility test passed. Lint, production build and diff check passed. Build `kSgle_wQUQoGI1d6aPaze` is running at `http://localhost:3000` with Snapshot attachments disabled.
- Before any database work, use the [isolated Neon preflight](10d-isolated-neon-preflight.md) to obtain the relevant approvals, match the branch and endpoint, and verify schema and emptiness. Stage 3B is on the roadmap after Stage 3 closure.

## 10D-1 · Isolated Neon target preparation

- `dev` remains at `3f4a752dc568b17d11705cd91d21cc06b079a25c`. The ordinary app reports Snapshot attachments disabled. Stage 3 changes remain local.
- `nutrisculpt-03b3-schema-only` is the documented reuse candidate. Its current branch status, provenance, credentials, database, endpoint, emptiness and migration state are unverified. A new schema-only target is needed only if the candidate is unavailable or unsuitable.
- The guarded read-only preflight stopped at configuration validation. All six required `TEST_*` variables were absent in the current process. No Neon management or database requests were made during the preflight.
- The rollback, persistence, idempotency, concurrency, removal and cascade cases are prepared. Before writes, the owner must confirm the branch in Neon Console and run the read-only preflight with dedicated test credentials. Expect the base tables and 003 ready with 004 absent. Authorize the before-004 synthetic run separately from migration 004 and the after-004 run. Follow the [runbook](10d-isolated-neon-preflight.md) at that point.

## 10D-2B · Before-004 PostgreSQL integration passed

- The owner ran the guarded before-004 integration test on branch `br-small-firefly-a1312952`, direct endpoint `ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech`, database `neondb`.
- Result was 4 passed, 0 failed. The protection schema was ready. With the attachment table absent, PostgreSQL rolled back the enquiry, idempotency key and fingerprint. Synthetic fixture cleanup passed and the isolated enquiry tables were empty afterward.
- The owner proceeded to migration 004 and after-004 verification on this same isolated target. The ordinary application's Snapshot attachments remained disabled.

## 10D-2D · Snapshot lifecycle integration correction

- The owner reports migration 004 applied on branch `br-small-firefly-a1312952`, endpoint `ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech`, database `neondb`. The before-004 suite passed 4/4, the ordinary suite passed 24/24, and the Snapshot suite passed 4 checks with one lifecycle failure. All reported fixture cleanup and empty-table checks passed.
- The owner-run output retained only `ERR_ASSERTION`, so its exact assertion line is unavailable. Offline reproduction confirmed that the old test server returned 403 to signed admin requests before body validation. The harness used a numeric loopback origin, while Next.js exposed a `localhost` request URL and had not been told the bound port. The worker now passes its actual port to Next.js and sends admin requests through the matching `localhost` URL. Application authentication, origin checks, confirmations, persistence and migration files are unchanged.
- Lifecycle assertions identify the operation and report only HTTP statuses, row counts or boolean comparisons. The new `--check-snapshot-schema` command checks the existing 004 columns and constraints on the guarded target without making writes.
- The offline loopback regression passed five HTTP checks in one test. The matching origin reached body validation, a foreign origin still returned 403, unauthorized access returned 401, and both missing-confirmation checks returned 400. Lint, Node syntax and diff checks passed. No PostgreSQL connection was opened for this correction.
- The [10D-2D runbook commands](10d-isolated-neon-preflight.md#10d-2d-lifecycle-retest-after-migration-004) were prepared for the owner. The successful retest is recorded below.

## 10E · Stage 3 final review and commit preparation

- Stage 3 implementation and isolated PostgreSQL verification are complete. The owner applied 004 only to the isolated target recorded above. Read-only catalog checks confirmed both columns, the primary key, the cascading foreign key, and the v1 check constraint. Before-004 rollback passed 4/4, ordinary enquiries passed 24/24, and the corrected Snapshot run passed 11/11.
- The Snapshot evidence covers ordered replay, changed-attachment conflict, rapid duplicate protection, forwarding exclusions, authenticated on-demand viewing, independent removal and replay after removal, Trash, Restore, permanent deletion and the child-row cascade. All six attachment concurrency scenarios passed. Synthetic fixtures were removed and the isolated tables were empty after teardown. The exact assertion from the earlier truncated failure remains unknown.
- The Stage 3 changes are local on `dev` from `3f4a752dc568b17d11705cd91d21cc06b079a25c`. The next action is owner approval of the exact commit inventory. Stage 3B follows closure and has not started. Activated use requires the separate production migration, approval of privacy and consent wording, minors and retention policy, provider backup and log handling, and controlled release verification.
- Final local verification passed 105 focused Node test entries and 32 browser checks, comprising 19 Chromium and 13 Mobile Chrome emulation checks. Lint, production build, inventory and whitespace checks passed. Build `HcRKH7k1ui4w62cfHWwZ4` runs at `http://localhost:3000` with attachments disabled. Live `origin/dev` matches the committed baseline and no paths are staged.
