# NutriSculpt privacy and data handling

## Current behavior

- Transformation calculates locally. Completed assessments use an allowlisted v2 `sessionStorage` payload with canonical measurements and selected categories. Review the precise inventory in [transformation-session.mjs](../lib/transformation-session.mjs). The payload excludes generated results, export choices, files, contact data, detailed activity minutes, resting HR, and the newer hydration life-stage and restriction responses.
- The Snapshot PDF and PNG are generated in the browser with the local logo. The default PDF and PNG have no opted-in results. PDF raw inputs have independent opt-ins, excluding raw life-stage and restriction responses. PNG never offers raw fields. Keep numerical eligibility, limitations and cleanup in each export path.
- After reload, require a fresh answer of **Neither** before presenting adult maintenance energy or illustrative macros where the life-stage question applies. Fresh and restored assessments use the same rule. Keep the answer and any derived confirmation state out of storage. Hydration still uses its separate eligibility checks. Returning to the assessment discards the old export selection and temporary preview, while previously downloaded files remain with the user.
- Keep measurements, medical responses and result values out of URLs, analytics, clipboard link payloads, filenames and referrals. Snapshot service and enquiry links carry only reviewed navigation context. Existing public-link actions for Snapshot require a verified generic public route. Never construct a personalized report URL.
- Expert Connect is a separate enquiry workflow. Its operational settings and release decisions are documented in the [README](../README.md), [owner release decisions](owner-release-decisions.md) and [owner legal review](owner-legal-review.md).

## Future work

Optional Snapshot-to-enquiry attachment and admin viewing require an approved consent design and separate privacy, security, database and integration verification. The current Snapshot CTA offers coaching enquiry navigation only.
