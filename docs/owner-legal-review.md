# Owner Legal Review (Draft)

**Status:** Draft for owner review only. Not legal advice. Not approved for publication as final legal terms.

## Scope

This document extracts the current draft legal content from the NutriSculpt website codebase for owner review. It also records verified implementation facts, unresolved placeholders, and owner decisions required before release.

**Source files (current):**
- `app/privacy-policy/page.jsx` (`/privacy-policy`, "Privacy Notice")
- `app/terms/page.jsx` (`/terms`, "Terms of Use")
- `app/disclaimer/page.jsx` (`/disclaimer`, "Health & Fitness Disclaimer")

**Verification basis:** source inspection of application code and existing project documentation/scripts. No database mutations, no external endpoint calls, no deployment actions.

---

## 1. Privacy Notice (Current Draft)

### Page heading and status

# Privacy Notice

**Status: Draft — pending owner review and approval.** This notice describes how NutriSculpt handles information on this website. It will be finalized after the owner confirms the details marked below.

### 1. Information visitors provide

- **Coaching enquiries:** When you submit the "Connect to an Expert" form, we collect your full name, email address, optional phone number, age group, coaching preference, service category of interest, and your stated fitness goals.
- **Standalone calculator inputs:** Inputs you enter in standalone calculators (BMI, Calories, Macros, 1RM, Reference Weight, Water Intake, Heart Rate) are held in page state while you use the calculator and are used to generate estimates in your browser. They are not saved to browser storage by the calculator pages and are not transmitted to our servers by the calculator itself.
- **Transformation Snapshot:** If you complete the Fitness & Health Snapshot, the inputs you provided and the unit selection needed to restore that snapshot are saved in your browser's `sessionStorage`. This is used to restore the completed snapshot during the same browser session. It is not transmitted to our servers by the snapshot feature.
- **Theme preference:** Your light/dark mode choice is stored in `localStorage` on your device and applied on later visits.

### 2. Purposes of processing

- To respond to coaching enquiries and provide information about our services.
- To generate fitness-related estimates in your browser.
- To restore a completed Transformation Snapshot during the same browser session, if you completed it.
- To remember your theme preference on your device.
- To operate and understand general website usage (see Analytics below).

### 3. Browser-based calculator processing

Standalone calculators (BMI, Calories, Macros, 1RM, Reference Weight, Water Intake, Heart Rate) and the Fitness & Health Snapshot perform calculations in your browser using the information you enter. Standalone calculator inputs are held in page state while you use the page. No personal measurement data is transmitted to our servers by these calculator features unless you choose to submit the separate coaching enquiry form or use a sharing action that sends content to a service you select.

### 4. Transformation session storage

If you complete the Fitness & Health Snapshot, the inputs you provided and the selected unit system are saved to your browser's `sessionStorage` so the completed snapshot can be restored during the same browser session. This stored data is cleared when you use "Adjust Inputs", when invalid or incompatible stored data is detected, or when the browser session ends. It is not sent to our servers by the snapshot feature.

### 5. Theme preference storage

Your light/dark mode selection is stored in your browser's `localStorage` and applied on later visits from the same browser/device. It is not transmitted to our servers by the theme feature.

### 6. Hosting and service providers

- **Hosting:** Vercel (application hosting and deployment).
- **Database (enquiries):** Neon PostgreSQL (enquiry records and related anti-spam/idempotency records).
- **Analytics:** Vercel Web Analytics (when enabled by the deployed site configuration).
- **Fonts:** Google Fonts delivered through Next.js font optimization (`fonts.gstatic.com` font assets may be requested by the browser).
- **Icons:** Font Awesome icon packages bundled into the application build (not loaded from a Font Awesome CDN at runtime by the current code).
- **Optional enquiry forwarding:** Google Apps Script webhook forwarding may be used only when the required server-side configuration is present. The Neon database remains the source of truth for enquiry records shown in the admin dashboard.

**Owner action required:** Confirm which providers are active for the production deployment, whether enquiry forwarding is enabled, and what agreements/terms apply to each provider.

### 7. Sharing functionality and external platforms

When you use "Share Result", the site generates a result image on your device. Depending on the option you choose, the site may download the image, copy a summary link/text to your clipboard, open a sharing URL for a platform you selected (such as Pinterest, Facebook, WhatsApp, Instagram, or Snapchat), or use your device's native share dialog where available. The shared content can include the result summary and a link to the calculator page, and may reveal personal or fitness-related information you entered. We do not control how third-party platforms handle information you choose to share with them.

### 8. Analytics

The site includes Vercel Web Analytics in the application layout. The current implementation excludes admin routes from analytics events and removes query parameters from `/expert-connect` page/event URLs before sending. Analytics behavior also depends on deployment and provider configuration. Standard technical data handled by analytics or hosting providers may include information such as page URL/path, referrer, device/browser information, and IP address. The exact data processed by the provider should be confirmed against the provider's official documentation and account settings.

### 9. Security safeguards

- HTTPS is expected in deployed hosting environments.
- Enquiry submissions use client-generated idempotency keys and server-side idempotency checks.
- The enquiry form includes a hidden honeypot field.
- Referral/source values and goal/category values are validated against allowlists.
- Safe-return navigation uses an allowlist to reduce open-redirect risk.
- Duplicate enquiry detection uses HMAC-based fingerprints of normalized contact data; raw contact details are not stored in the fingerprint table.
- Admin access uses server-side authentication controls.

### 10. Data retention and deletion

**Owner action required:** Define and document retention periods and deletion handling for:

- Enquiry records stored in Neon PostgreSQL.
- Closed enquiries, Trash handling, and permanent deletion.
- Anti-spam/idempotency records (the code applies time windows for duplicate/idempotency checks; retention/cleanup policy should be confirmed).
- Analytics data held by the analytics provider.
- Hosting logs, backups, and any externally forwarded enquiry data.

Visitors may request access, correction, or deletion by contacting the business using the published privacy contact channel. Requests should be handled according to the owner-approved process. Deleting an enquiry from the primary database does not automatically remove data from backups, logs, analytics systems, or external systems that may have already received it.

### 11. Contact and privacy requests

**Owner action required:** Provide a verified privacy contact channel (e.g., `privacy@nutrisculpt.com` or a contact form link).

You may request access to, correction of, or deletion of your personal data. We will respond within a reasonable timeframe.

### 12. Business identity and jurisdiction

**Owner action required:** Confirm legal business name, registered address, company number, and applicable jurisdiction for data protection purposes.

### 13. Changes to this notice

We may update this notice. The "Last updated" date below will reflect the most recent revision. Material changes will be highlighted on the homepage.

Last updated: 25 November 2026 (draft)

---

## 2. Terms of Use (Current Draft)

### Page heading and status

# Terms of Use

**Status: Draft — pending owner review and approval.** These terms govern use of the NutriSculpt website. They will be finalized after the owner confirms the details marked below.

### 1. Scope and nature of the website

NutriSculpt provides a public website offering:

- Standalone fitness calculators (BMI, energy needs, macros, 1RM, reference weight, water intake, heart-rate zones).
- A multi-input Fitness & Health Snapshot combining several estimates.
- Information about exercise coaching services.
- An enquiry form ("Connect to an Expert") to request coaching information.

All calculator outputs are estimates based on published population-level formulas and the data you enter. They are for general educational and fitness guidance only. They are not medical diagnoses, individualized treatment plans, or guaranteed prescriptions.

### 2. Appropriate use

- You may use the calculators and Snapshot for personal, non-commercial reference.
- You may share your own results via the provided sharing functionality.
- You must not scrape, reverse-engineer, or republish the calculator logic or content without permission.
- You must not submit false, misleading, or harmful information through the enquiry form.

### 3. Enquiries and coaching services

Submitting an enquiry does not create a client relationship, guarantee a consultation, or commit NutriSculpt to provide services. It is an expression of interest. Any coaching engagement would be subject to a separate agreement.

**Owner action required:** If payment, refund, cancellation, or consultation policies exist, they should be added here or linked to a separate policy page.

### 4. Health and fitness disclaimer

Calculator outputs and website content do not constitute medical advice, diagnosis, or treatment. They do not replace the guidance of qualified healthcare professionals. If you have a medical condition, are pregnant, take medication, or have exercise restrictions, consult a healthcare provider before changing your diet, hydration, or exercise routine. In a medical emergency, contact emergency services immediately.

See also the dedicated Health & Fitness Disclaimer (`/disclaimer`).

### 5. Intellectual property

All website content (text, graphics, logos, calculator logic, code) is owned by NutriSculpt or its licensors. The brand name **NutriSculpt** and tagline **Nourishing Bodies & Sculpting Greatness** are proprietary. You may not use them without permission.

### 6. Third-party links

The website may link to external platforms (social media sharing, Font Awesome icons, Google Fonts, Vercel Analytics, Neon PostgreSQL, Google Apps Script). We are not responsible for their content, privacy practices, or terms.

### 7. Limitations of general information

The estimates and educational content on this website are based on population-level references. Individual needs vary due to genetics, body composition, health status, medications, lifestyle, and other factors. No calculator output should be treated as a fixed target or guarantee of outcomes.

### 8. Changes to these terms

We may update these terms. The "Last updated" date below will reflect the most recent revision. Continued use of the website after changes constitutes acceptance of the revised terms.

### 9. Governing law and jurisdiction

**Owner action required:** Specify the governing law and jurisdiction (e.g., "England and Wales", "State of Delaware, USA", etc.).

Last updated: 25 November 2026 (draft)

---

## 3. Health & Fitness Disclaimer (Current Draft)

### Page heading and status

# Health & Fitness Disclaimer

**Status: Draft — pending owner review and approval.** This disclaimer applies to all calculators, the Fitness & Health Snapshot, and educational content on the NutriSculpt website.

### 1. Estimates and population references

- All calculator outputs (BMI, energy needs, macronutrient distributions, 1RM, reference weight, water intake, heart-rate zones) are estimates derived from published population-level formulas.
- They do not measure your individual physiology, body composition, metabolic rate, or actual maximum heart rate.
- They are not individualized prescriptions, targets, or medical diagnoses.

### 2. Not a substitute for professional advice

- This website does not provide medical advice, diagnosis, or treatment.
- It does not replace consultation with a qualified healthcare professional (doctor, physiotherapist, registered dietitian, etc.).
- It does not replace the guidance of a certified exercise professional who has assessed you in person.

### 3. Existing medical advice takes precedence

If you have a diagnosed medical condition, metabolic disorder, heart condition, kidney disease, diabetes, eating disorder history, are pregnant or postpartum, take medication (especially heart-rate-altering medications such as beta blockers), or have specific dietary or exercise restrictions from a healthcare provider, that guidance takes precedence over any estimate or general information on this website.

### 4. Exercise and nutrition needs vary

- Individual responses to exercise and nutrition vary significantly.
- Population references (e.g., BMI 18.5–24.9, total water 3.7 L/day for men) describe groups, not individuals.
- Age-specific guidance for minors, older adults, and special populations is not fully implemented in these calculators.

### 5. Calculator-specific notes

- **BMI / Reference Weight:** Screening measures only. Do not account for muscle mass, bone density, body composition, or individual health status.
- **Energy / Macros:** Based on the 2023 DRI adult Estimated Energy Requirement and AMDR ranges. Not a weight-loss or weight-gain prescription.
- **1RM:** Prediction equations have inherent error. Not a measured maximum.
- **Water Intake:** Total-water population reference from beverages and food. Not an individualized drinking-water target. Fluid restrictions require medical guidance.
- **Heart Rate:** Age-predicted estimates (Tanaka, Gulati, Traditional). Actual maximum heart rate varies significantly. Zone percentages are general ranges, not measured thresholds.

### 6. NutriSculpt enquiries do not replace emergency care

Submitting a "Connect to an Expert" enquiry is not a way to obtain urgent medical help. If you experience chest pain or pressure, fainting or severe dizziness, unusual severe breathlessness, or other concerning symptoms during or after exercise, stop immediately and contact emergency services.

### 7. Use as a starting point

These estimates are intended as a starting reference for general fitness education and coaching discussions. Adjust your approach based on your body's response, professional guidance, and any medical restrictions.

### 8. Related pages

- Privacy Notice (`/privacy-policy`)
- Terms of Use (`/terms`)

Last updated: 25 November 2026 (draft)

---

## 4. Verified Implementation Facts (Source-Inspected)

| Area | Verified fact | Evidence |
|---|---|---|
| Calculator inputs | Standalone calculator pages hold inputs in React component state; no calculator-page `sessionStorage`/`localStorage` persistence found. | `app/*` calculator pages; repo search for storage usage |
| Transformation Snapshot | Completed snapshot saves `{version, savedAt, unitSystem, inputs, completed}` to `sessionStorage` key `nutrisculpt:transformation:v2`; restored only after validation; cleared on Adjust Inputs/reset/invalid/legacy/incompatible age. | `lib/transformation-session.mjs`, `app/transformation/page.jsx` |
| Theme preference | Dark mode preference stored in `localStorage` key `darkMode`; applied on mount. | `components/layouts/SiteLayout.jsx` |
| Enquiry storage | Submitted enquiries are stored in Neon PostgreSQL `enquiries` table; admin reads/updates from DB-backed store. | `lib/enquiries.js`, `lib/db.js`, `app/api/expert-connect/route.js` |
| Anti-spam/idempotency | Server stores idempotency keys and submission fingerprints in Neon tables; duplicate/idempotency windows enforced in code; honeypot and allowlists used. | `lib/enquiries.js`, `migrations/003_add_idempotency.sql`, `app/api/expert-connect/route.js` |
| Optional forwarding | If `GOOGLE_APPS_SCRIPT_URL` is configured and submission is not replayed, server attempts POST forwarding; failures are caught and do not block saved enquiry. No endpoint call made during this audit. | `app/api/expert-connect/route.js` |
| Analytics | Vercel Analytics component rendered in layout; admin routes excluded; `/expert-connect` query stripped before send. | `components/atoms/PrivacyAnalytics.jsx`, `app/layout.jsx` |
| External assets | Fonts via `next/font/google` (Geist/Geist_Mono). Font Awesome icons come from npm packages/bundled imports, not runtime CDN links. | `app/layout.jsx`, `package.json`, component imports |
| Sharing | Share button generates PNG client-side; can use Web Share API, clipboard, download, or platform share URLs selected by user. | `components/atoms/ShareButton.jsx` |
| Public social links | Instagram/YouTube links render only when `NEXT_PUBLIC_INSTA` / `NEXT_PUBLIC_YOUTUBE` are configured. | `constants/index.js`, `components/atoms/Footer.jsx`, `components/atoms/ContactUs.jsx` |

## 5. Unresolved Factual Placeholders / Unknowns

- Legal business name, structure, address/registration, jurisdiction.
- Privacy contact channel and responsible person/process.
- Retention periods for enquiries, trash, backups/logs, analytics, and any forwarded external copies.
- Whether Google Apps Script forwarding is configured/enabled in any deployed environment and what external system receives data.
- Whether Vercel Web Analytics is enabled/active in production/preview deployments.
- Final owner-approved professional credential wording.
- Approved social URLs, testimonials, client photos, and consent records.
- Consultation/booking/payment/refund/cancellation policies.

## 6. Owner Decisions Required Before Legal Finalization

- Approve business identity and jurisdiction disclosures.
- Approve privacy contact and data-request process.
- Approve retention/deletion policy, including Trash/permanent delete and backup/external-copy handling.
- Decide whether optional Google Apps Script forwarding is retained, disabled, or environment-limited.
- Decide analytics enablement and required notice/consent posture.
- Approve exact professional claims/credentials.
- Approve service terms (consultations, booking, payment, refunds, cancellations) or explicitly mark not applicable.
- Confirm external links/social accounts to publish.

## 7. Statements Requiring Professional Legal Review

- Privacy Notice adequacy for applicable data-protection laws and jurisdictions.
- Terms of Use enforceability, liability limitations, governing law, and dispute terms.
- Health/fitness disclaimer adequacy for coaching/fitness services and website calculator content.
- Minor/guardian handling language and consent requirements.
- Data processor/controller role descriptions and provider contract/DPA requirements.
- Retention, deletion, backup, and cross-border transfer disclosures.
- Any consumer, advertising, or professional-credential claims compliance.

**Not approved. Draft only.**
