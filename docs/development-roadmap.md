# NutriSculpt development roadmap

This order was specified in the 7D-4D handover. The [development state](development-state.md) records what has been implemented and verified. Items after current authorized work are proposals.

| Stage | Planned scope |
| --- | --- |
| 1 · Batch 7 | Complete Snapshot refinements, review PDF and PNG with the owner, complete final validation, then commit and push only with explicit owner approval. |
| 2 · Homepage | Restructure essential homepage content, establish a personalized hero and Meet Your Coach section, feature the Fitness & Health Snapshot, improve service and consultation actions, and refine responsive navigation. |
| 3 · Enquiry integration | Design Snapshot-to-enquiry consent and privacy, allow an optional selected Snapshot attachment, build the admin viewer, and verify database, security and integration behavior. |
| 3B · Admin Dashboard Improvements | After Stage 3 closure, audit functionality and security, add dedicated admin navigation, improve enquiry details and secure Snapshot viewing, and refine follow-up and consultation workflows. Improve actionable summaries, responsive layout and accessibility, then run consolidated isolated integration testing. Prioritize reliability and access control before visual polish. |
| 4 · Standalone calculators | Redesign shared calculator result cards, build a professional sharing dialog, align high-resolution PNG exports with their previews, and run calculator regressions. |
| 5 · Content and polish | Professional and service photography, personal content refinement, authentic client experiences with permission, and additional visual polish. |

Stage 1 local verification and owner review do not authorize a release. The [owner release decisions](owner-release-decisions.md), [legal review](owner-legal-review.md) and [release checklist](controlled-release-checklist.md) govern separate approvals.

Batch 7 closed with the eligibility correction in 7D-5A and the authorized 7E commit to `origin/dev`. Stage 2 closed with the owner-approved homepage commit `3f4a752` on `origin/dev`. Minor copy changes, photography and polish are deferred.

Stage 3 implementation and [isolated PostgreSQL verification](10d-isolated-neon-preflight.md) are complete. The changes remain local and the feature defaults to disabled. The next decision is owner approval of the Stage 3 commit inventory. Stage 3B follows Stage 3 closure and will begin with an admin reliability and access-control audit. Production migration, activation, privacy and consent wording, retention and minors policy, and controlled release verification require separate approval. Stage 4 also requires separate authorization.
