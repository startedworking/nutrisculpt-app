# NutriSculpt development roadmap

This order was specified in the 7D-4D handover. The [development state](development-state.md) records what has been implemented and verified. Items after current authorized work are proposals.

| Stage | Planned scope |
| --- | --- |
| 1 · Batch 7 | Complete Snapshot refinements, review PDF and PNG with the owner, complete final validation, then commit and push only with explicit owner approval. |
| 2 · Homepage | Restructure essential homepage content, establish a personalized hero and Meet Your Coach section, feature the Fitness & Health Snapshot, improve service and consultation actions, and refine responsive navigation. |
| 3 · Enquiry integration | Design Snapshot-to-enquiry consent and privacy, allow an optional selected Snapshot attachment, build the admin viewer, and verify database, security and integration behavior. |
| 3B-1 · Admin foundation | Audit functionality, security and reliability. Establish a dedicated admin shell and database-backed dashboard counts. Preserve existing enquiry and Snapshot safeguards. |
| 3B-2 · Admin dashboard experience | Complete. Overview, responsive enquiry management, secure Snapshot viewing and Kolkata-based follow-up reminders passed owner review and isolated verification. |
| 3B · Enquiry attribution and consultation scheduling | Complete. Private IST appointments, independent reminders, attribution and dashboard refinements passed the guarded PostgreSQL suite twice on the approved isolated target. |
| 4A · Standalone calculator results | Complete. All seven calculators use unified result cards and retain the existing calculations and optional Snapshot and enquiry journey. |
| 4B · Standalone calculator sharing and verification | Complete. The owner accepted the local 1080×1080 PNGs, neutral-first sharing and per-field privacy controls. Public origin, physical devices and native share sheets remain controlled release checks. |
| 4C · Personalized calculator visualizations | Complete through 4C-2. The owner accepted the BMI gauge, macro distribution and new energy, strength, weight, water and heart-rate charts. The 1RM refinements include consent-based custom exercise names, consistent precision and an exercise-first result layout. |
| 5 · Content and polish | Stage 5A covers local coaching copy, first-contact clarity and temporary section photography. Stage 5B covers optional client time zones and the private admin time display. Stage 5C adds optional self-reported discovery and form polish. Client experiences, further visual polish and analytics have separate checkpoints. |

Stage 1 local verification and owner review do not authorize a release. The [owner release decisions](owner-release-decisions.md), [legal review](owner-legal-review.md) and [release checklist](controlled-release-checklist.md) govern separate approvals.

Batch 7 closed with the eligibility correction in 7D-5A and the authorized 7E commit to `origin/dev`. Stage 2 closed with the owner-approved homepage commit `3f4a752` on `origin/dev`. Minor copy changes, photography and polish are deferred.

Stage 3 was committed and synchronized to `origin/dev` as `48962c6`. Stage 3B closed on `dev` at `8126ec9`. The owner passed 4/4 before 005, applied only 005 to the isolated target with 004 retained, and passed the combined suite 17/17 twice. The owner confirmed ordinary admin retrieval resumed and accepted the Overview design. [Isolated verification evidence](10d-isolated-neon-preflight.md#final-stage-3b-consolidated-verification)

Snapshot attachments remain disabled by default. Production migration 004, production migration 005 and public Snapshot activation are separate approval gates. Distributed admin login throttling, privacy and retention decisions, international consultation scope, analytics decisions and controlled release verification remain pre-launch work. [Controlled release checklist](controlled-release-checklist.md)

Premium 3D artwork and a hybrid result popup redesign remain deferred design ideas for a separate owner decision.

## Stage 5A · Coaching content and photography

Replace the temporary images with owner-approved NutriSculpt photography before the final pre-launch check. Add Ankit’s authentic portrait, then review the real photographs at desktop and mobile sizes in both themes. Check crops, alternative text, loading and layout stability before final sign-off. [Temporary photography inventory](development-state.md#stage-5a--coaching-content-and-section-photography)

## Stage 5 · International consultations

Asia/Kolkata remains the coach's business timezone. The admin-managed appointment workflow serves enquiries from clients in any timezone.

- Stage 5B offers an optional named time zone in Expert Connect. Visitors can choose their device zone explicitly or select another zone. The admin enquiry drawer shows coach and client dates and times for the same instant. Consultation dates without a time and follow-up reminders continue to use the Kolkata calendar date.
- Review shareable appointment details separately. The pre-launch review also covers the separately authorized client time-zone migration and the privacy notice. [Controlled release checklist](controlled-release-checklist.md#separate-database-migration-gates)

### Future self-service booking

- Configure coach availability in Asia/Kolkata, including working days, consultation hours, duration, buffers, holidays and unavailable dates. Show availability in the client's local timezone and enforce minimum booking notice.
- Confirm a timezone-aware appointment instant and prevent overlaps with atomic booking. Support confirmation, cancellation and rescheduling. Calendar integrations and automated reminders are optional.
- If the launch requires public self-service booking, plan its implementation and verification as a separate pre-launch requirement. The current workflow is admin-managed scheduling.

## Stage 5 · Future analytics

| Area | Planned scope |
| --- | --- |
| Discovery-source collection | Stage 5C collects an optional answer in Expert Connect and shows it in the private enquiry drawer. Choices include Instagram, YouTube, web search, recommendation, other social media and other. Unanswered and historical records display Unknown. Discovery totals and breakdowns require a separate analytics decision. |
| Campaign attribution | Define a small set of approved campaign and UTM values and how to attribute visits and enquiries to them. Keep campaign data separate from the website origin, self-reported discovery and service interest. |
| Traffic analytics | Define aggregate counts for public-page visits and sessions. Decide which landing pages and CTA events are needed, and exclude admin traffic, contact details and Snapshot data. |
| Visitor conversion analysis | Measure the share of eligible visitors or sessions with at least one successful enquiry. Use the same counting unit, date range and audience for both counts. Report documented consultation and paid outcomes separately. Closed remains an enquiry workflow status. |

## Pre-launch analytics review

Decide which Stage 5 measurements, if any, should be active at launch. For approved measurements, confirm the metric definitions, data collected, provider access, privacy notice, consent requirements and retention. Verify the selected behavior with synthetic traffic during controlled Preview review. Keep the website entry-point and workflow reports as the current baseline. [Privacy and data handling](privacy-and-data-handling.md#enquiry-attribution) · [Controlled release checklist](controlled-release-checklist.md#6-preview-functional-smoke-testing)

Future analytics can include consultation-to-client conversion, justified appointment history improvements, business performance, revenue metrics supported by actual data, and automated reporting.
