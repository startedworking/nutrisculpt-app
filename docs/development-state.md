# NutriSculpt development state

## Resume point

- The owner approved one combined Stage 5A–5C Git closure on `dev` from `28f9f8b5c9d0a90195ea1c754055fb42da7d7fae`. The 37-path scope includes the Stage 5A mobile readability refinement and all seven reviewed WebPs. Database and deployment decisions are separate. [Stage 5C checkpoint](#stage-5c--optional-discovery-source)
- Stage 5B is ready for local owner review on `dev`. Optional client time zones and the private dual-time drawer are verified against build `a8mxjjDlOnEBVYn91McST`. Migration 006 awaits separate authorization. [Stage 5B checkpoint](#stage-5b--client-time-zones)
- Stage 5A is local on `dev` from the accepted Stage 4 commit `28f9f8b5c9d0a90195ea1c754055fb42da7d7fae`. Review the coaching copy and temporary photography before any Git closure. [Stage 5A checkpoint](#stage-5a--coaching-content-and-section-photography)
- Stage 2 closed on `dev` at `3f4a752dc568b17d11705cd91d21cc06b079a25c`. The owner-approved 15-file commit was verified on live `origin/dev`. The committed Vercel configuration disables deployment from `dev`.
- Stage 3 was committed and synchronized to `origin/dev` at `48962c668a42dd060764bb03b865b1f135629d63`. Stage 3B closed and synchronized on `dev` at `8126ec9ecc22c1a799fc022726cf433aa3c24b57`. Stage 4A uses that committed baseline.
- Public Snapshot attachment intake remains disabled. Production migrations 004 and 005 and public Snapshot activation each require separate authorization. The controlled release checklist records the remaining approvals and verification.
- Batch 7 was implemented and verified on `dev` from base commit `1ed61e9`.
- The local report `7D-4B3-TO-4C3-CONSOLIDATED-EVIDENCE.md` records the earlier Snapshot and export baseline. The owner accepted the 7D-4D visual refinements and approved targeted 7D-5 export changes and validation.

## Stage 4A · Standalone calculator results

- Seven standalone calculators share the result section, metric layout, visible units and polite result announcements. The BMI marker and export styling follow the existing full-precision adult classification. Macro bars show real energy shares and heart-rate zones display the existing intensity bands separately from the maximum heart rate and session planner.
- This checkpoint introduced a keyboard-accessible modal for the then-current 640×640 capture card. Stage 4B replaced that capture with the local 1080×1080 renderer. The comprehensive Snapshot, its A4 PDF and 1080×1080 PNG, and its enquiry attachment setting retain the Stage 3B baseline.
- The focused pass covered 71 core Node tests, 131 additional Node entries and 77 distinct browser checks per project in Chromium and Mobile Chrome emulation. The PNG and offline attribution suites used production build `15qggkoqOa0KvLnI0MKSj`. A focused webpack dev pass verified the final BMI band labels and export. Synthetic screenshots and the local verification report are in `test-results/stage-4a/`.
- The owner accepted the Stage 4A visual review and authorized the Stage 4B implementation.

## Stage 4B · Standalone calculator sharing

- The seven calculators generate branded 1080×1080 PNGs locally. The neutral image is the initial choice, and each session requires explicit selection of eligible results and any supporting details. Preview, download and native sharing all use the current PNG bytes. Changes to the result, units or disclosure invalidate the old preview.
- BMI formatting uses extra precision or a boundary qualifier when ordinary rounding would imply a different class. The adult category panel now includes the gauge. Macros show the daily energy used for the distribution. Heart-rate method groups have clearer separation and the active prediction explains individual variation.
- One-repetition loads and entered maximum heart rates offer the neutral image. Hydration requires the short recovery window before optional rapid-rehydration content is available. Generic calculator links remain unavailable until the owner approves and configures a public HTTPS origin.
- Final build `zSsRX7KlwUBJHM5BBfRot` passed 170 focused calculator browser checks, 10 Snapshot checks and both offline attribution checks. The repeated mobile Snapshot PNG layout case passed with a longer encoding wait and the same assertions. Node passed 71 core and 155 additional checks, and lint and whitespace checks passed. The canonical link and clipboard scenarios passed in an isolated synthetic fixture.
- The standalone sharing evidence is under `test-results/stage-4b/`. Snapshot export and public attachment release gates are independent of standalone sharing.

## Stage 4C · Personalized calculator visualizations

- The seven standalone calculators use the existing BMI dial and macro proportions, a zero-based energy comparison, a strength load ladder, a reference-weight ruler, water-volume vessels and separate heart-rate methods. The charts use canonical results on screen and selected export values for shared geometry. The exercise vessel distinguishes a recorded zero deficit from an unavailable result.
- Final production build `3_x7lnvqPMmogKct-xRIm` passed 156 calculator, 10 focused Snapshot and 6 referral and offline attribution browser checks across Chromium and Mobile Chrome emulation. Node passed 71 core and 163 focused entries. Lint and whitespace checks passed. The eight synthetic downloads and contact sheet are under `test-results/stage-4c/`. The BMI and Macros specimens match their approved Stage 4B files byte for byte.
- Stage 4C brought the cumulative implementation inventory to 47 paths. Public Snapshot attachments are disabled.

## Stage 4C-1 · 1RM sharing and display

- Eligible 1RM sharing offers predefined and validated custom exercise names through a separate unchecked choice that identifies the custom name. The 20-character field limit and plain-text rendering apply. The neutral default, consent reset, one-repetition restriction and file-only native sharing are verified.
- The Brzycki estimate, its matching comparison entry, the announcement and the 100% load use the same precision in both units. For 100 kg and five repetitions, the result and the 100% load display 112.5 kg. Other equations and the raw inputs to training-load calculations retain their existing behavior.
- Production build `8D1LuDnVCNoyVP105PkB8` verified 36 distinct focused Playwright checks across Chromium and Mobile Chrome emulation. Three test cases passed a focused rerun in both projects after an exact locator and longer PNG assertion waits were applied. Core Node passed 71 checks, focused Node passed 35, and affected lint and whitespace checks passed. The Chest Press dialog screenshot and test reports are under `test-results/stage-4c-1/`.

## Stage 4C-2 · 1RM visual hierarchy

- The 1RM result leads with a bold purple exercise name when available and the estimate remains the largest reading. Shared images with the name withheld lead with the weight. The Brzycki attribution and limitations follow the proportional ladder. Both the estimate and the 100% row display 112.5 kg for a synthetic 100 kg set of five repetitions.
- Production build `RCpgdL55uqUQTJxyabdkE` passed 32 focused Playwright checks across Chromium and Mobile Chrome emulation, including measured text fit for a 20-character exercise name. Core Node passed 71 checks and focused Node passed 35. Lint and whitespace checks passed. The two reviewed 1080×1080 downloads and browser results are under `test-results/stage-4c-2/`.
- The local production review route is `http://localhost:3000/one-rm`.

## Stage 4 closure

- The owner accepted the completed Stage 4A through 4C-2 implementation on 11 December 2026. The approved inventory comprises 47 paths for one closure commit on `dev` based on `8126ec9ecc22c1a799fc022726cf433aa3c24b57`, with `origin/dev` as the synchronization target.
- Stage 5 · Content and polish is the next planned stage. Premium 3D illustrations and a hybrid result popup remain deferred. International consultation, analytics and booking decisions are tracked in the roadmap. [Development roadmap](development-roadmap.md)
- Release still requires a verified canonical public origin, Firefox and WebKit, physical devices, screen readers and real native share sheets. Admin security review, distributed throttling, database transport reliability and privacy, consent, retention and minors decisions remain open. Production migrations 004 and 005 and public Snapshot attachment activation each require separate approval. Controlled release verification and rollback planning remain required. [Controlled release checklist](controlled-release-checklist.md)

## Stage 5A · Coaching content and section photography

- The homepage introduces Ankit briefly with the two documented qualifications. His story appears in the existing Our Approach section. The shared coaching journey starts with a free call and explains how he and the client agree on goals, assessments, a plan and reviews. The five service pages explain practical goals, adaptations and independent training. General nutrition education appears alongside the education offer.
- The approved first-call wording appears at the homepage and service enquiry actions and beside the Expert Connect submit button. The homepage footer uses the owner-confirmed Instagram, YouTube and email destinations. The existing service slugs and enquiry attribution remain in use.
- Core Node passed 71 checks. The focused enquiry and Snapshot Node suites passed 89 entries. Focused lint and Git whitespace checks passed.
- Production build `UdcVazsSzVDfoKg5z9rqV` serves `http://127.0.0.1:3100/` with public Snapshot attachments disabled. The shared-directory attempt stopped during page-data collection while port 3000 became occupied. The isolated build used the original cached Geist and Geist Mono assets after Google Fonts access was blocked. The port 3000 listener was left alone.
- Playwright covered 180 distinct checks across Chromium and Pixel 7 emulation. The first run passed 176, including all 12 Stage 5A checks. Four attribution cases could click the homepage contact action while Next.js was loading the service page. After scoping the test locator to the service enquiry section, the unchanged persistence assertions passed all 60 attribution cases in the rerun. The synthetic journeys verified calculator origin and independent service selection.
- Both themes passed photo loading, frame stability, headings, keyboard navigation and CTA checks. Optimized photo responses measured 11,660–91,128 bytes. At 412 CSS pixels, the existing native service picker truncates long selected labels and the goal field clips the last line of its placeholder. Evidence covers Chromium and mobile emulation. Desktop and mobile captures are under `test-results/stage-5a/review/`, with the complete matrix under `test-results/stage-5a/browser/` and build and test reports under `test-results/stage-5a/checks/`.

### Temporary photography and replacement

The seven local WebPs were created with the built-in OpenAI ImageGen tool from text prompts. Output rights follow the applicable OpenAI terms. [OpenAI Terms of Use](https://openai.com/policies/terms-of-use/#content) · [Local prompt set](../test-results/stage-5a/checks/imagegen-prompts.txt)

| Temporary image in `public/coaching/` | Placement | Owner photography to capture |
| --- | --- | --- |
| `home-hero.webp` | Homepage hero | Wide view of the actual South Mumbai coaching space and equipment |
| `our-approach.webp` | Our Approach | Ankit planning a session or setting out equipment, with a blank or fabricated plan |
| `personal-strength.webp` | Personal Training card and detail page | Ankit demonstrating a lift on the equipment he coaches with |
| `health-focused.webp` | Special Populations card and detail page | Ankit demonstrating a supported sit-to-stand using a stable chair |
| `functional-movement.webp` | Movement and Posture card and detail page | Ankit demonstrating a low step-up or a carry |
| `athletic-conditioning.webp` | Athletic Performance card and detail page | Ankit demonstrating a conditioning drill at the training venue |
| `independent-training.webp` | Independent Training card and detail page | Ankit demonstrating an exercise in an actual home-training setup |

Add Ankit’s authentic portrait to Meet Your Coach when available. Replace the seven temporary images before the final pre-launch check, then include the real photos in the final visual and accessibility review. The next action for this checkpoint is owner review of the local copy and photography. [Development roadmap](development-roadmap.md#stage-5a--coaching-content-and-photography)

### Expert Connect mobile readability

- The native service picker keeps the official option names and values. On narrow screens, a wrapping readout below the picker shows the complete preselected or newly chosen service. Assistive technology reads the selection from the picker. The goal examples appear as persistent instructions associated with the textarea, with the character counter below it.
- Isolated production build `KUDqEBIKaNIP_QFQ6wjlU` serves `http://127.0.0.1:3101/expert-connect` with public Snapshot attachments disabled. All 130 focused Playwright checks passed in Chromium and Pixel 7 emulation, including 60 attribution checks. The readability matrix covered 320 and 412 CSS pixels in both themes with 100% and 200% form text. The longest service wrapped, keyboard changes updated the readout, the instructions stayed available after typing, and the page had zero horizontal overflow in the matrix.
- The 160 Node checks, focused ESLint and Git whitespace checks passed. The 412 px light-theme comparison uses the original Stage 5A build and the new review build with the same longest service preselected. [Before and after](../test-results/stage-5a/mobile-readability/review/before-and-after-412.png) · [Browser results](../test-results/stage-5a/mobile-readability/checks/playwright.log)
- The pass is local and unstaged on `dev` at `28f9f8b5c9d0a90195ea1c754055fb42da7d7fae`. The next action is owner review of the form and comparison. Client stories are deferred for owner discussion, and personalized photography is scheduled before the final pre-launch review.

## Stage 5B · Client time zones

- Expert Connect starts with an empty optional named time zone. Visitors can choose any supported zone, use the device suggestion explicitly, change the selection or clear it. Browsers without a supported-zone list can enter a named zone. Validation and the existing submission use the chosen name. The Stage 5A form guidance and attribution remain in use.
- Migration 006 adds a nullable, length-constrained `client_time_zone` to `enquiries`. The protected insert saves a chosen zone in the enquiry transaction. An omitted, empty or cleared zone retains the previous idempotency payload and SQL shape. Rapid-duplicate matching retains its existing inputs. The private list and detail can read older schemas. A chosen zone before 006 produces a retryable response with instructions to clear the field or try later. Forwarding uses its existing field allowlist.
- The private drawer labels admin and client dates and local times for received, first-contacted and timed appointment instants. UTC offsets distinguish daylight-saving changes. Timed appointments use the Asia/Kolkata wall time from migration 005. Date-only appointment and follow-up fields retain their existing calendar-date meaning. Older records use the existing IST display.
- The isolated production build on `http://127.0.0.1:3102/expert-connect` passed 184 Playwright checks, 92 per project in Chromium and Pixel 7 emulation. The 10 Stage 5B cases covered explicit selection and clearing, submitted and older records, invalid values, lost-response retry, independent service attribution, keyboard operation, DST, half-hour offsets and a date rollover. The 172 Node checks, focused lint and whitespace checks passed. A 320 px dark-theme review checked the public field and a manual-entry fallback test rejected an invalid zone before issuing a request.
- All changes remain local and unstaged on `dev` from `28f9f8b5c9d0a90195ea1c754055fb42da7d7fae`. Stage 5B touched 17 paths and the cumulative Stage 5 inventory is 35. Public Snapshot attachments remain disabled. The next action is owner review, followed by separately authorized migration 006 verification on an isolated target and approval of the public privacy notice before release. [Exact inventory](../test-results/stage-5b/checks/path-inventory.txt) · [Runtime evidence](../test-results/stage-5b/review/) · [Controlled release checklist](controlled-release-checklist.md#separate-database-migration-gates)

### Stage 5 closure compatibility checks

- The offline pre-006 test confirmed that a selected time zone cannot be saved without its column. Clearing the time zone uses the ordinary submission path. The closure rerun also passed the pre-007 transaction test, including retention of the selected time zone when clearing discovery against the preceding schema. [Focused Node results](../test-results/stage-5c/closure/schema-node.log)
- Using production build `A3iak-B8stMigf1UlfklD` and the offline pre-007 fixture, a selected discovery answer returned HTTP 503 and saved zero enquiries. The form kept the selected answer and displayed “We couldn't save your answer about how you heard about NutriSculpt. Clear that answer to send the enquiry, or try again later.” Clearing the answer and retrying with the same submission key returned HTTP 200, saved one ordinary enquiry and retained the BMI entry point. [Browser evidence](../test-results/stage-5c/closure/pre-007-browser-confirmed.log)

## Stage 5C · Optional discovery source

- The existing `source` column and Enquiry origin labels describe the website entry point. `selected_service_category` describes service interest. The previous Discovery source row always displayed Unknown. Migrations 001–006 have no discovery field, so migration 007 adds nullable `discovery_source` with the six allowed self-reported choices. Migration 006 remains dedicated to client time zones.
- Expert Connect starts with a blank discovery picker. The options are Instagram, YouTube, Web search, Recommendation, Other social media and Other. A visitor can change or clear the answer. The compact optional field group retains the Stage 5A mobile form guidance and Stage 5B time-zone field. The private drawer displays the selected answer alongside the website origin and service interest. Older, blank and unrecognized answers display Unknown.
- A selected answer is saved in the protected enquiry transaction and covered by the idempotency payload. The old payload shape and retry hash apply when discovery is omitted, cleared or unrecognized. Rapid-duplicate matching retains its existing inputs. Before 007, the API asks the visitor to clear the answer or retry later. The private admin workspace accepts older schemas. The public response, forwarding and analytics use their established field allowlists.
- Production build `A3iak-B8stMigf1UlfklD` serves `http://127.0.0.1:3103/expert-connect`. All 175 offline Node checks and focused lint passed. Playwright passed 192 distinct checks, 96 each in Chromium and Pixel 7 emulation. The first pass recorded 189 passes and three test failures. The fixture now uses the actual localhost origin, and the homepage origin check waits for the updated service link. The 122 admin and attribution checks passed the rerun on the same build. The eight Stage 5C cases and the extended 320/412 px, light/dark, 100/200% form-text matrix passed. The fabricated Instagram, BMI and Personal Training example retained all three values through a lost-response retry and private drawer readback.
- Stage 5C touched 16 paths within the 37-path owner-approved Stage 5 closure. After the Git closure, the next database checkpoint is separately authorized isolated PostgreSQL verification for pending migrations 006 and 007. The existing migration, privacy notice and release gates remain in effect. Client stories await owner discussion, and personalized photography is scheduled before the final pre-launch review. [Exact inventory](../test-results/stage-5c/checks/path-inventory.txt) · [Review screenshots](../test-results/stage-5c/review/) · [Controlled release checklist](controlled-release-checklist.md#separate-database-migration-gates)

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

## 3B-1 · Admin foundation

- Stage 3 was committed and pushed to `origin/dev` as `48962c668a42dd060764bb03b865b1f135629d63`. The 3B-1 changes are local. The authenticated admin uses a separate responsive workspace with Overview, Enquiries, Trash, website, theme and sign-out controls. Follow-ups and Consultations are marked as planned for 3B-2.
- Private searches use request bodies. Date filters and follow-up counts use UTC. Lists keep complete matching totals and deterministic paging. Overview returns one database-backed aggregate response spanning active status, due/overdue/upcoming follow-ups, Trash, service interest and referral source. Closed enquiries are excluded from follow-up totals. Consultation counts represent the current status.
- Admin edit requests require the version loaded with the enquiry. A stale or concurrent edit cannot replace the current row. The drawer keeps unsaved values when a recoverable error occurs. Closed-only Trash, Restore, typed permanent-deletion confirmation and existing Snapshot protections remain in use. Login attempts are bounded per app process and session responses are private. The transport incident from 10D-0 remains unconfirmed.
- Next dotenv interpolation can alter literal dollar separators in PBKDF2 hashes unless they are escaped. The browser fixture preserves its generated synthetic hash after dotenv loading. No local or deployed configuration was edited.
- The owner verified migration 004 and passed all 12 PostgreSQL checks at `br-small-firefly-a1312952`, `ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech`, database `neondb`. The run covered whole-dataset aggregates, stale-edit protection, attachment viewing and removal, Trash, Restore, permanent deletion cascade and all six attachment concurrency scenarios. Synthetic fixture cleanup and the empty-table teardown passed.
- The 3B-1 local baseline passed 76 Node test entries, 9 desktop Chromium tests, 7 Mobile Chrome emulation tests, lint, production build and whitespace checks. Local production build `uf_NqesJd09qqsgu7EkRW` served with public attachments disabled.

## 3B-2 · Admin dashboard and enquiry management

- The dedicated workspace has working Overview, Enquiries, Follow-ups, Consultations and Trash destinations. Overview reports complete non-Trash totals, includes Closed as its own status, links to actionable enquiry and reminder lists, and shows real status, service and referral counts. The recent projection is limited to four submissions and gives the received timestamp, service and status.
- Enquiry views use private body-based search, status and service filters, received-date bounds, deterministic sorting and pagination. The drawer shows contact and enquiry context, notes, status and a date-only follow-up reminder. Follow-ups use the `Asia/Kolkata` business date and exclude closed and trashed records. Consultations use the existing scheduled status. Follow-up dates indicate reminders for outreach.
- Validated phone and email actions use the selected contact destination. Copy includes usable email and phone only. A stale edit returns the latest editable fields and revision to the authorized editor. The drawer retains the draft, asks the editor to resolve overlaps, and requires an explicit save against the latest revision. Existing authentication, origin checks, on-demand Snapshot viewing and confirmed removal, Trash, Restore and permanent deletion protections apply.
- Expired list, Overview and detail requests return to sign-in with a session-expiry notice. Successful empty data, an unavailable response and pending loads have separate feedback.
- The initial local verification passed 81 focused Node checks and 32 Playwright checks across desktop Chromium and Mobile Chrome emulation. Lint, production build and whitespace checks passed. Build `WacXAo0d5jZUrfBtvNaqH` served with public attachments disabled and unsigned admin requests redirected to sign-in.
- The original admin transport failure remains undetermined. Distributed admin login throttling is a production release requirement. The public URL, Firefox, WebKit, physical devices and controlled release remain separate verification steps. The final Stage 3B review is recorded below.

### Targeted follow-up date correction

- The owner verified migration 004 on the same isolated target. The first 3B-2 Snapshot run reported 6 passes and 1 failure. Replay, changed-attachment conflict, duplicate protection, forwarding limits, attachment lifecycle, deletion cascade, admin aggregates, stale-edit protection and synthetic cleanup passed. The tables were empty after teardown. The workspace test failed when it compared the submitted date with the PATCH response. The six subsequent concurrency checks were not reached.
- The installed Neon driver reproduced the failure offline. It decoded a PostgreSQL `DATE` as local midnight. The application then took the UTC date from that timestamp. In Kolkata, a stored `2026-01-02` became `2026-01-01` in the returned record. The update path could also reuse that shifted day during a notes-only edit.
- Admin queries now return the stored date as ISO calendar text. The edit path binds the validated string directly as `DATE`, and clearing binds `NULL`. Lists, updates, conflict lookups and Trash operations share the date projection. The date comparisons still use Kolkata's current calendar day. The PostgreSQL case separately checks raw stored calendar text, the PATCH response, list retrieval and the conflict response. The schema and the original equality expectation are preserved.
- The isolated driver regression reproduced the date shift before the correction. Afterward, all 12 targeted offline Node checks and all 6 focused browser checks passed. The guarded case passed its syntax check. Lint, one production build and whitespace checks passed. Build `aI19Dl4xXcjYZxFc0Djkc` is running on port 3000 and returns false for public Snapshot availability.
- The owner completed the guarded retest on the pinned isolated branch and reported 13/13 passing. Kolkata date integrity, admin aggregates, stale-edit protection, attachment lifecycle, deletion cascade and all six concurrency scenarios passed. Synthetic fixture cleanup passed and the tables were empty after teardown. Migration 004 is already verified on that isolated branch.

### Ordinary local admin retrieval

- The owner reported that Overview showed unavailable totals on the ordinary local production build. The service on port 3000 matched build `aI19Dl4xXcjYZxFc0Djkc`, and both admin routes rejected unsigned requests with private 401 responses. The public attachment flag was false.
- Ordinary production configuration loaded both database URLs and preferred the pooled one. The driver initialized locally and the selected endpoint differed from the isolated test endpoint. The isolated worker uses a dedicated direct URL. Client initialization verifies configuration shape only.
- The ordinary server log recorded `Admin enquiry list failed DATABASE_TRANSPORT`. That is the list's 503 branch and indicates that the Neon HTTP request failed before a PostgreSQL response. The list reached the same failure layer observed in 10D-0. The prior summary handler dropped its server error, so the underlying transport cause and the exact cause of the Overview failure remain unverified.
- The summary and list SQL use `enquiries` and its base and soft-delete columns from migrations 001 and 002. Migration 003 supports submission protection. The two read paths are independent of migration 004. Enquiries, Follow-ups, Consultations and Trash share the list endpoint. Overview's GET has no same-origin check. The list's POST retains its existing origin check.
- Both routes now log an allowlisted database error code or a generic transport or unclassified code. The HTTP error and cache policy are unchanged. The [ordinary runtime diagnostic](10d-isolated-neon-preflight.md#ordinary-runtime-diagnostic) requires separate approval for a single catalogue-only read through the existing pooled connection.
- Four focused Node checks and six Playwright checks passed. Lint, one production build and whitespace checks passed. The verified NutriSculpt listener was replaced with build `T0c-A1wGzuG-I82OxfC8w` on port 3000. Unsigned reads return private 401 responses and public attachments remain disabled. The next check is owner sign-in on this build and HTTP status verification for Overview and Enquiries.
- The owner subsequently confirmed that Overview and ordinary enquiry retrieval resumed. The historical transport failure's underlying cause is still unknown.

### Final dashboard and drawer refinements

- Enquiries starts with Open records. The explicit All non-Trash option and the Total Enquiries card include Closed. Closed Enquiries has its own navigation destination, filters, pagination and drawer. Reopen as New prepares a status change for the existing revision-checked Save action. Closed-only Trash and confirmation behavior continue to apply.
- Overview metric cards link to their corresponding views or status filters. The sidebar displays whole-dataset counts for Open Enquiries, Follow-ups, Consultations, Closed and Trash after a successful summary response. The previous Overview Trash button was removed. Refresh shows the last successful update in IST. Tabs and cards remain accessible when counts are unavailable.
- Authorized Recent Enquiries shows the name, service interest, received date and status. Opening a row fetches its active details by identifier in a private same-origin POST body. The summary reserves these fields for Overview. Counts-only summary requests and analytics omit recent rows. Analytics date bounds apply to the breakdowns by received date in Kolkata, with an inclusive end day. All-date metrics and navigation counts retain their full scope.
- In the prior running build, the dark drawer used the browser's default light calendar indicator. Its native segmented field accepted segment-by-segment entry in Chromium, but typing an entire ISO date produced an unintended value. The open dialog also allowed background wheel scrolling. The drawer now accepts direct ISO typing and a visible native calendar action, validates real dates, accepts clearing, and scrolls independently beneath a persistent header. The verified date persistence and revision rules remain in use.
- Local verification for this checkpoint passed 15 focused offline Node checks and 32 Playwright checks across desktop Chromium and Mobile Chrome emulation. Both themes passed keyboard entry, a trusted native picker selection, exact request and response dates, clearing and backdrop scroll locking. Lint, one production build and whitespace checks passed. Build `Q47GjssLMMl73RGy1uSD0` served port 3000 with public Snapshot attachments disabled. The owner subsequently passed the dashboard assertions in the final isolated runs.
- Consultation reminders and appointments remain separate. The additive date and optional time schema was implemented and verified in the final checkpoint below. [Appointment storage proposal](../STAGE-3B-ADMIN-CONSOLIDATED-EVIDENCE.md#consultation-appointment-storage-proposal)

### Enquiry attribution and analytics audit

- The old form used generic values in `enquiries.source`. The header, footer and home contact CTA said Homepage. Snapshot could lose its tag on the service path. Untagged forms with a category were treated as service-page entries. Overview called these values referral sources.
- The stored entry-point code now identifies a website origin and, where applicable, its specific CTA, calculator or service page. Participating links preserve the first entry point, including scoped return links. An explicit new enquiry CTA can start a new journey. A service choice or category prefill does not determine origin. Historical recognized codes remain legacy tags. Unrecognized old values and invalid new values report Unknown.
- The authenticated summary groups stored codes and workflow statuses for enquiries outside Trash. Received-date filters still use the half-open Asia/Kolkata interval. Discovery stays Unknown because there is no discovery question or external-referrer collection. The summary measures enquiries, and Closed counts describe the workflow.
- The audit uses the existing `source` column and requires no migration. The owner subsequently verified PostgreSQL storage, independent service interest, Legacy and Unknown separation, workflow statuses, Trash exclusion and IST date filtering in both combined runs. Snapshot attachment intake remains disabled.
- Offline Node tests passed 156/156. The focused browser runs passed 87 distinct Chromium cases and 17 Mobile Chrome cases. Lint, the guarded syntax checks, the production build and whitespace checks passed. Build `cwgw0z0PiCC_lKxV-3Qee` served port 3000. These results cover the attribution audit. [Entry-point matrix and verification](../STAGE-3B-ADMIN-CONSOLIDATED-EVIDENCE.md#enquiry-attribution-and-analytics-audit)
- The Stage 5 and pre-launch roadmap tracks future discovery, campaign, traffic and conversion work. [Future analytics roadmap](development-roadmap.md#stage-5--future-analytics)

### Final consultation scheduling and Stage 3B review

- The private drawer now supports appointment date and optional 24-hour IST time alongside the independent outreach reminder. Appointment edits share the enquiry revision. Dated scheduling sets Consultation scheduled, clearing the date clears the time, and status changes retain stored appointments. Closed and trashed records keep their history outside the appointment groups.
- Migration 005 is additive. The app detects scheduling capability through cached schema metadata. Before 005, ordinary enquiries, status-only consultations and analytics use the existing schema. The UI explains why scheduling is unavailable and the API refuses unsupported appointment writes. Snapshot attachments remain independently disabled.
- Today, Upcoming, Past and Awaiting scheduling use the Kolkata business date. Appointment counts and links in Consultations and Overview are separate from workflow status totals. The prior attribution audit and responsive dashboard behavior were retained.
- The consolidated pass passed 89 offline Node cases, 24 Chromium and 24 Mobile Chrome emulation cases, lint, one production build and Git whitespace checks. Local build `38QyeS2-w7LyNdzmmyIGv` serves port 3000. The unsigned admin redirect, private 401 and false public attachment flag were confirmed. The historical Neon transport cause remains undetermined.
- On the verified isolated Neon target `br-small-firefly-a1312952` at `ep-frosty-king-a1ignz13.ap-southeast-1.aws.neon.tech`, database `neondb`, the owner passed `--test-before-005` with 4/4 checks, including ordinary reads and explicit rejection of an unsupported appointment edit. The owner applied only migration 005 and verified the nullable date and time columns and time-requires-date constraint. Migration 004 was preserved.
- The owner ran `--test-stage-3b` twice. Both runs passed 17/17, including consultation date and time persistence, independent reminders, grouping, concurrent edits, status changes, Trash and Restore, and the existing Snapshot protections and six concurrency scenarios. Synthetic fixture cleanup passed and the isolated enquiry tables were empty after each run. [Final guarded evidence](10d-isolated-neon-preflight.md#final-stage-3b-consolidated-verification)
- The guarded workspace case checks persisted calculator origin and independent service interest, readback of the longest homepage service-card code, distinct Legacy and Unknown counts, per-origin workflow totals outside Trash, and the Kolkata received-date boundary. These checks belong to both 17/17 runs. The earlier 4/4 before-004, 24/24 ordinary enquiry, 11/11 Snapshot, 12/12 admin foundation and 13/13 pre-scheduling workspace results remain recorded as separate runs.

### Owner Overview review

- The owner accepted the Overview design, confirmed that ordinary Overview and enquiry retrieval had resumed, and found the displayed totals internally consistent. The owner observed nine under Legacy attribution. This count covers recognized older source tags outside Trash in the displayed received-date range. The 30 synthetic Chromium cases tested the versioned website entry-point tags from current links and independent service selection. A new enquiry through a recognized old link can still carry a Legacy tag. The aggregate does not establish the creation dates of those records.
- The migration 005 notice is expected on the ordinary database before scheduling is installed. The latest local build still reports public Snapshot attachments disabled. The consent, storage and authorized viewer are implemented. Migration 004, migration 005 and public Snapshot activation each have separate release approval and verification. [Release checklist](controlled-release-checklist.md#separate-database-migration-gates)
- Stage 3B closure preserves the current 58-file inventory. Stage 4 is ready for owner review of this closure. The Stage 5 roadmap records international consultation and pre-launch booking requirements alongside future analytics. [Combined inventory](../STAGE-3B-ADMIN-CONSOLIDATED-EVIDENCE.md#final-exact-combined-commit-inventory) · [International consultation roadmap](development-roadmap.md#stage-5--international-consultations)
