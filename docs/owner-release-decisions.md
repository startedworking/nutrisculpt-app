# Owner Release Decisions

**Status:** Owner input required. No decisions are inferred or approved.

## How to use

For each item, record the owner decision. Items marked **Blocks release: Yes** must be resolved/confirmed before controlled production release.

---

## A. Business identity

| Item | Current verified facts | Decision required | Options / notes | Blocks release |
|---|---|---|---|---|
| Legal operating name | Not present in code/legal drafts. Drafts use "NutriSculpt" as site/brand name only. | Provide legal business/entity name for legal pages and enquiries. | Individual name, registered company name, or other legal entity name. | Yes |
| Trading/brand name | `NutriSculpt` is used across site (`constants/index.js`, metadata, legal drafts). | Confirm "NutriSculpt" is the approved public trading/brand name. | Keep as-is / change. | Yes |
| Business structure | Not stated in code or docs. | Confirm legal structure. | Sole trader / individual coach / limited company / partnership / other. | Yes |
| Operating location and jurisdiction | Not stated. Terms/Privacy contain placeholders. | Confirm operating country/region and governing-law jurisdiction. | e.g. England and Wales / India / other jurisdiction (owner to specify). | Yes |
| Registration information | Not stated. | Confirm whether registration/company/tax IDs must be published. | Provide number(s) or confirm not applicable. | Depends (jurisdiction/structure) |

## B. Professional information

| Item | Current verified facts | Decision required | Options / notes | Blocks release |
|---|---|---|---|---|
| ACSM CPT status | Homepage qualification states "ACSM CPT — course completed" (`constants/services.js`). No certification-number claim. | Confirm course-completed is accurate and whether certification/exam-pass status may be claimed. | Keep "course completed" / update to certified / remove. | Yes (public claim accuracy) |
| Special-populations credential | Homepage states "Special Population Training — course completed". No issuer/title detail. | Confirm exact credential title, issuer, and completion/certification status. | Provide exact approved wording. | Yes |
| NSCA education status | Homepage states "NSCA — course content completed". | Confirm exact approved wording and status. | Keep / revise / remove. | Yes |
| Other public professional claims | Site also states "fitness coach" / "personal training" in metadata and content; no medical licensure claims observed. | Confirm all professional claims are accurate and permitted. | Approve current copy or provide revisions. | Yes |

## C. Privacy and data handling

| Item | Current verified facts | Decision required | Options / notes | Blocks release |
|---|---|---|---|---|
| Privacy contact channel | Placeholder in Privacy Notice. No privacy email/form configured in code. | Provide verified contact method for privacy requests. | Dedicated email / contact form / postal address / combination. | Yes |
| Enquiry retention period | No retention period configured in code; admin supports status/trash/permanent delete workflow. | Set retention period for active enquiries. | e.g. 6/12/24 months, or business-defined period. | Yes |
| Closed enquiry retention | Closed enquiries can be moved to Trash and permanently deleted by admin action (`app/api/admin/enquiries/route.js`, `lib/enquiries.js`). No automatic retention timer in code. | Set retention period before/after Trash. | Manual policy or future automation. | Yes |
| Trash/permanent deletion procedure | Admin can Trash only closed enquiries, restore, or permanently delete trashed enquiries with explicit confirmation. DB delete is permanent row delete. | Approve operational procedure and responsible person. | Manual admin procedure / documented SOP. | Yes |
| Backups and external copies | Code uses Neon DB; backups/logs/provider copies not controlled by app code. Optional Google Apps Script forwarding can create external copies when enabled. | Define handling for backups/logs/external copies after deletion requests. | Document provider limits/process. | Yes |
| Access/correction/deletion requests | Privacy draft states requests may be made; no automated workflow. | Approve request process, identity checks, response window, and owner responsible. | Email-based process with log. | Yes |
| Enquiries involving minors | Form shows under-18 notice requiring parent/guardian submission and own contact details (`app/expert-connect/page.jsx`). No DOB collected. | Confirm policy for minors/guardians and age threshold handling. | Keep current notice / add stricter refusal / add consent language. | Yes |
| Optional Google Apps Script forwarding | Implemented as optional server-side forward on non-replay submission when `GOOGLE_APPS_SCRIPT_URL` is configured (`app/api/expert-connect/route.js`). Local DB remains source of truth; forwarding failure does not fail saved enquiry. | Decide retain/disable/configure for Preview/Production. | Disable / enable with documented destination and owner access. | Yes |
| Analytics preferences | Vercel Web Analytics component is included; admin routes excluded and `/expert-connect` query stripped in code (`components/atoms/PrivacyAnalytics.jsx`). Production behavior depends on deployment/provider settings. | Confirm whether analytics remain enabled and what notice/consent posture is required. | Keep / disable / configure per environment. | Yes (before production) |
| Optional Snapshot attachment | Version 1 has passed isolated PostgreSQL verification. It uses separate voluntary acknowledgement and authenticated viewing. Selected health-related estimates are associated with an identifiable enquiry. Public intake defaults to disabled. | Approve data scope, purposes, wording, privacy notice, access roles, minors policy, retention and deletion schedule, backup handling and applicable legal review. Approve production migration and controlled activation separately. | Verify provider logging, backup behavior and target configuration before activation. | Yes (before Snapshot activation) |

## D. Public website content

| Item | Current verified facts | Decision required | Options / notes | Blocks release |
|---|---|---|---|---|
| Instagram URL | No Instagram URL configured in code; footer/contact render social links only when `NEXT_PUBLIC_INSTA` is set (`components/atoms/Footer.jsx`, `components/atoms/ContactUs.jsx`, `constants/index.js`). | Provide approved Instagram URL or confirm none. | Add env value / leave absent. | No (unless owner requires) |
| YouTube URL | No YouTube URL configured in code; rendered only when `NEXT_PUBLIC_YOUTUBE` is set. | Provide approved YouTube URL or confirm none. | Add env value / leave absent. | No |
| Testimonials | No testimonials found in inspected public pages. | Confirm whether testimonials will be published. | None / provide approved testimonials with consent. | No (blocks if testimonials added later without consent) |
| Client photographs | No client-photo gallery/testimonial images identified in inspected public content. | Confirm whether client photos will be published. | None / provide approved images and consent records. | No (blocks if added without consent) |

## E. Service policies

| Item | Current verified facts | Decision required | Options / notes | Blocks release |
|---|---|---|---|---|
| Introductory consultations | The website offers an enquiry form. The private admin workspace supports internal appointment dates and optional IST times when migration 005 is installed. The public pricing and booking policy is still to be decided. | Confirm whether introductory consultations are offered. | Yes/no; if yes define conditions. | Yes (if promoted/offered) |
| International consultations | The coach's business timezone is Asia/Kolkata. Client timezone collection, dual-timezone display and self-service booking are roadmap items. | Confirm the launch scope for international scheduling and whether clients need public self-service booking at launch. | Use the admin-managed workflow or separately plan and verify public booking. [International consultation roadmap](development-roadmap.md#stage-5--international-consultations) | Yes (before launch) |
| Paid or free consultations | No pricing/payment flow on website. | Confirm free/paid/not offered. | Free / paid / varies / not offered. | Yes (if offered) |
| Booking/cancellation procedures | No booking/cancellation policy on site. | Confirm procedure or state not applicable. | Link/add policy if applicable. | Yes (if bookings accepted) |
| Online/in-person arrangements | Service content and enquiry form mention in-person/online options. No specific locations/availability policy. | Confirm delivery modes, locations, and availability boundaries. | Online only / in-person only / both / location-specific. | Yes |
| Payment/refund terms | No payment or refund terms on site; Terms draft has placeholder note. | Confirm if payments/refunds apply and provide terms. | Not applicable / provide approved policy. | Yes (if payments accepted) |

---

## Decision log (owner to complete)

- Decision date:
- Reviewed by:
- Approved for legal publication:
- Approved for production release:
- Notes:
