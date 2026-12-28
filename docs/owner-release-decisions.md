# Owner release decisions

Launch 3B and 3C · 25 December 2026 · Local review on `dev`

These decisions supersede the earlier questionnaire. Publication, Git closure, production access and deployment each require separate approval.

## Confirmed by Ankit

| Topic | Decision |
|---|---|
| Operator | Ankit Yadav, independent fitness professional operating under the NutriSculpt brand in South Mumbai, Maharashtra, India. No registered company. |
| Contact | Use the public email in [LINKS.email](../constants/index.js) for coaching and privacy requests. |
| Services | Initial consultation free for every service. International online coaching enquiries accepted. In-person coaching in South Mumbai. Subsequent scope and fees agreed individually outside the website. |
| Commercial scope | Free educational website and enquiry form. No checkout, subscriptions, automated paid booking, payments or advertising. No site cancellation fee, refund restriction or exclusive jurisdiction has been agreed. |
| Young people | A parent or lawful guardian manages enquiries for anyone under 18 and uses their own contact details. Age group remains optional. The declaration cannot verify identity or authority. |
| Enquiry lifecycle | Three calendar months of inactivity following last meaningful contact, then 30 days in Trash before manual permanent deletion. [Operating procedure and gaps](privacy-and-data-handling.md#manual-enquiry-retention) |
| Optional processing | Web Analytics off. Google Apps Script forwarding off by default. Public Snapshot attachments disabled. Aggregate counts inside the authenticated admin workspace are separate. |
| Content | Keep the approved personal story, service and qualification wording in [services.js](../constants/services.js), existing photos and public social destinations. Personal photography and client stories remain deferred until after launch, subject to permission. |

## Still to resolve

- Review the [legal pages and Indian privacy questions](owner-legal-review.md), including age assurance, verifiable consent, evidence of permission, notices, grievance contact and timelines, any required address disclosure, health information and the retention exception for legal obligations.
- Confirm who runs the daily retention check, handles requests in the published inbox and covers absences. Approve secure correction, backup handling, communication-provider copies, legal holds and incident response. Rehearse with fabricated data.
- Choose the host and approve the HTTPS origin. Confirm data locations, cross-border terms, subprocessors, access, logs, backup cycles, restore safeguards, trusted ingress and distributed rate limiting for both forms. Verify the actual production database schema independently. No provider configuration has been checked or changed here.
- Review professional scope and outstanding scientific restrictions separately. No claim of medical licensure or expansion of qualifications is authorised. Review any separate coaching agreement and consumer protections before accepting paid work.
- Follow the [controlled release checklist](controlled-release-checklist.md) for testing, approvals, rollback and continued protection of `dev`. No new service feature or tracking approval is implied.
