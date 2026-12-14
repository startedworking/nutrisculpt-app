import Link from "next/link";
import { BRAND } from "@/constants";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/privacy-policy",
  "Privacy Notice",
  "Read NutriSculpt’s draft privacy notice about calculator inputs, Snapshot data, coaching enquiries and privacy requests.",
);

export default function PrivacyPolicy() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 [overflow-wrap:anywhere]">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-blue-600 hover:underline dark:text-blue-400"
        >
          <span>&larr;</span> Back to Homepage
        </Link>
      </div>

      <h1 className="mb-6 text-3xl font-bold text-gray-900 dark:text-white">
        Privacy Notice
      </h1>

      <p className="mb-6 text-gray-600 dark:text-gray-400">
        <strong>Status: Draft &mdash; pending owner review and approval.</strong> This
        notice describes how NutriSculpt handles information on this website.
        It will be finalized after the owner confirms the details marked below.
      </p>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          1. Information visitors provide
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li>
            <strong>Coaching enquiries:</strong> When you submit the &ldquo;Connect to
            an Expert&rdquo; form, we collect your full name, email address, optional
            phone number, age group, coaching preference, service category of
            interest, and your stated fitness goals.
          </li>
          <li>
            <strong>Standalone calculator inputs:</strong> Inputs you enter in
            standalone calculators (BMI, Calories, Macros, 1RM, Reference
            Weight, Water Intake, Heart Rate) are held in page state while you
            use the calculator and are used to generate estimates in your
            browser. They are not saved to browser storage by the calculator
            pages and are not transmitted to our servers by the calculator
            itself.
          </li>
          <li>
            <strong>Transformation Snapshot:</strong> If you complete the
            Fitness &amp; Health Snapshot, the inputs you provided and the
            unit selection needed to restore that snapshot are saved in your
            browser&apos;s <code>sessionStorage</code>. This is used to restore
            the completed snapshot during the same browser session. It is not
            transmitted to our servers by the snapshot feature.
          </li>
          <li>
            <strong>Theme preference:</strong> Your light/dark mode choice is
            stored in <code>localStorage</code> on your device and applied on
            later visits.
          </li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          2. Purposes of processing
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li>To respond to coaching enquiries and provide information about
            our services.</li>
          <li>To generate fitness-related estimates in your browser.</li>
          <li>To restore a completed Transformation Snapshot during the same
            browser session, if you completed it.</li>
          <li>To remember your theme preference on your device.</li>
          <li>To operate and understand general website usage (see Analytics
            below).</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          3. Browser-based calculator processing
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          Standalone calculators (BMI, Calories, Macros, 1RM, Reference
          Weight, Water Intake, Heart Rate) and the Fitness &amp; Health
          Snapshot perform calculations in your browser using the information
          you enter. Standalone calculator inputs are held in page state while
          you use the page. No personal measurement data is transmitted to our
          servers by these calculator features unless you choose to submit the
          separate coaching enquiry form or use a sharing action that sends
          content to a service you select.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          4. Transformation session storage
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          If you complete the Fitness &amp; Health Snapshot, the inputs you
          provided and the selected unit system are saved to your browser&apos;s
          <code>sessionStorage</code> so the completed snapshot can be restored
          during the same browser session. This stored data is cleared when you
          use &ldquo;Adjust Inputs&rdquo;, when invalid or incompatible stored
          data is detected, or when the browser session ends. It is not sent to
          our servers by the snapshot feature.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          5. Theme preference storage
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          Your light/dark mode selection is stored in your browser&apos;s
          <code>localStorage</code> and applied on later visits from the same
          browser/device. It is not transmitted to our servers by the theme
          feature.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          6. Hosting and service providers
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li><strong>Hosting:</strong> Vercel (application hosting and deployment).</li>
          <li><strong>Database (enquiries):</strong> Neon PostgreSQL (enquiry records and related anti-spam/idempotency records).</li>
          <li><strong>Analytics:</strong> Vercel Web Analytics (when enabled by the deployed site configuration).</li>
          <li><strong>Fonts:</strong> Google Fonts delivered through Next.js font optimization (<code>fonts.gstatic.com</code> font assets may be requested by the browser).</li>
          <li><strong>Icons:</strong> Font Awesome icon packages bundled into the application build (not loaded from a Font Awesome CDN at runtime by the current code).</li>
          <li><strong>Optional enquiry forwarding:</strong> Google Apps Script webhook forwarding may be used only when the required server-side configuration is present. The Neon database remains the source of truth for enquiry records shown in the admin dashboard.</li>
        </ul>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          <strong>Owner action required:</strong> Confirm which providers are
          active for the production deployment, whether enquiry forwarding is
          enabled, and what agreements/terms apply to each provider.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          7. Sharing functionality and external platforms
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          When you use &ldquo;Share Result&rdquo;, the site generates a result
          image on your device. Depending on the option you choose, the site
          may download the image, copy a summary link/text to your clipboard,
          open a sharing URL for a platform you selected (such as Pinterest,
          Facebook, WhatsApp, Instagram, or Snapchat), or use your device&apos;s
          native share dialog where available. The shared content can include
          the result summary and a link to the calculator page, and may reveal
          personal or fitness-related information you entered. We do not
          control how third-party platforms handle information you choose to
          share with them.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          8. Analytics
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          The site includes Vercel Web Analytics in the application layout. The
          current implementation excludes admin routes from analytics events and
          removes query parameters from <code>/expert-connect</code> page/event
          URLs before sending. Analytics behavior also depends on deployment and
          provider configuration. Standard technical data handled by analytics
          or hosting providers may include information such as page URL/path,
          referrer, device/browser information, and IP address. The exact data
          processed by the provider should be confirmed against the provider&apos;s
          official documentation and account settings.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          9. Security safeguards
        </h2>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5">
          <li>HTTPS is expected in deployed hosting environments.</li>
          <li>Enquiry submissions use client-generated idempotency keys and
            server-side idempotency checks.</li>
          <li>The enquiry form includes a hidden honeypot field.</li>
          <li>Referral/source values and goal/category values are validated
            against allowlists.</li>
          <li>Safe-return navigation uses an allowlist to reduce open-redirect
            risk.</li>
          <li>Duplicate enquiry detection uses HMAC-based fingerprints of
            normalized contact data; raw contact details are not stored in the
            fingerprint table.</li>
          <li>Admin access uses server-side authentication controls.</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          10. Data retention and deletion
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          <strong>Owner action required:</strong> Define and document retention
          periods and deletion handling for:
        </p>
        <ul className="space-y-2 text-gray-700 dark:text-gray-300 list-disc pl-5 mt-2">
          <li>Enquiry records stored in Neon PostgreSQL.</li>
          <li>Closed enquiries, Trash handling, and permanent deletion.</li>
          <li>Anti-spam/idempotency records (the code applies time windows for
            duplicate/idempotency checks; retention/cleanup policy should be
            confirmed).</li>
          <li>Analytics data held by the analytics provider.</li>
          <li>Hosting logs, backups, and any externally forwarded enquiry data.</li>
        </ul>
        <p className="mt-2 text-gray-700 dark:text-gray-300">
          Visitors may request access, correction, or deletion by contacting the
          business using the published privacy contact channel. Requests should
          be handled according to the owner-approved process. Deleting an
          enquiry from the primary database does not automatically remove data
          from backups, logs, analytics systems, or external systems that may
          have already received it.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          11. Contact and privacy requests
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          <strong>Owner action required:</strong> Provide a verified privacy
          contact channel (e.g., <code>privacy@nutrisculpt.com</code> or a
          contact form link).
        </p>
        <p className="mt-2 text-gray-700 dark:text-gray-300">
          You may request access to, correction of, or deletion of your
          personal data. We will respond within a reasonable timeframe.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          12. Business identity and jurisdiction
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          <strong>Owner action required:</strong> Confirm legal business name,
          registered address, company number, and applicable jurisdiction for
          data protection purposes.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold text-gray-900 dark:text-white">
          13. Changes to this notice
        </h2>
        <p className="text-gray-700 dark:text-gray-300">
          We may update this notice. The &ldquo;Last updated&rdquo; date below will reflect
          the most recent revision. Material changes will be highlighted on the
          homepage.
        </p>
      </section>

      <p className="text-sm text-gray-600 dark:text-gray-300">
        Last updated: <time dateTime="2026-11-25">25 November 2026</time>
        (draft)
      </p>
    </article>
  );
}
