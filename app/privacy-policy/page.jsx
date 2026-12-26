import Link from "next/link";
import { LINKS } from "@/constants";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/privacy-policy",
  "Privacy Notice",
  "How NutriSculpt handles coaching enquiries, calculator inputs, Snapshot storage and downloads, and how to contact Ankit Yadav about your information.",
);

const link = "text-blue-700 underline underline-offset-2 dark:text-blue-300";
const heading = "mb-3 text-xl font-semibold text-gray-900 dark:text-white";

export default function PrivacyPolicy() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 leading-relaxed text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
      <div className="mb-6">
        <Link href="/" className={link}>← Back to Homepage</Link>
      </div>
      <h1 className="mb-6 text-3xl font-bold text-gray-900 dark:text-white">Privacy Notice</h1>
      <p className="mb-6">
        I’m Ankit Yadav, an independent fitness professional based in South Mumbai, Maharashtra, India.
        I run NutriSculpt and handle enquiries and privacy requests. You can reach me at{" "}
        <a className={link} href={`mailto:${LINKS.email}`}>{LINKS.email}</a>.
      </p>

      <section className="mb-8 space-y-3">
        <h2 className={heading}>When you ask about coaching</h2>
        <p>
          You can use the calculators without contacting me. If you send an enquiry, I use the
          information below to understand what you’re looking for, reply and arrange follow-up.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Contact details.</strong> Please give your full name and at least one way to reach you.
            You can supply an email address, a phone number with its country code, or both.</li>
          <li><strong>Your interests.</strong> I receive your description of your goals and your service
            selection, which can be “Not sure”. A goal category may also carry over from the Snapshot.
            Please leave out diagnoses, medication lists, medical records and other sensitive details.</li>
          <li><strong>Optional context.</strong> Age group and coaching preference help me tailor my reply.
            You can add your city for in-person coaching. A time zone helps us discuss convenient times.
            Your device’s suggested zone is included only if you choose it.</li>
          <li><strong>How you found me.</strong> You can say how you heard about NutriSculpt.
            Separately, the site records the entry point for your enquiry, such as a calculator or
            service page. This helps me understand which pages and referrals lead to enquiries.
            Neither determines the service you choose.</li>
        </ul>
        <p>
          The form asks for permission to review and respond. The server checks your answer before
          saving an enquiry. It records the submission time and a reference number. I may add a status,
          private notes, contact and follow-up dates, and a consultation date and time.
        </p>
      </section>

      <section className="mb-8 space-y-3">
        <h2 className={heading}>Enquiries for someone under 18</h2>
        <p>
          A parent or lawful guardian must manage the enquiry and use their own name and contact
          details. Please choose “Under 18” for the young person and leave out their name, direct
          contact details and health information. Age group is optional. When “Under 18” is selected,
          the form requires an adult’s declaration. This check cannot verify age or guardianship.
        </p>
      </section>

      <section className="mb-8 space-y-3">
        <h2 className={heading}>What stays in your browser</h2>
        <p>
          The seven calculators and Fitness &amp; Health Snapshot calculate results on your device.
          The standalone calculators keep your answers in the open page. The site does not attach
          your Snapshot or calculator results to a coaching enquiry. Anything you type into the
          enquiry yourself will be sent when you submit it.
        </p>
        <p>
          To reopen a completed Snapshot in the same tab, the site uses browser session storage for
          the time saved, units, age, sex, measurements, goal, activity categories, strength frequency
          and general health considerations. Detailed activity minutes, resting pulse, life-stage and
          fluid-restriction answers are excluded. Use <strong>Adjust Inputs</strong> to remove the saved
          copy or <strong>Start Over</strong> to clear the assessment. Browsers can restore tabs, so
          clear the assessment before leaving a shared device.
        </p>
        <p>
          Your light or dark theme uses local storage across visits. You can clear site data in your
          browser. Navigation links may include the page you came from, a goal category or a service
          choice. These can appear in browser history and technical logs.
        </p>
      </section>

      <section className="mb-8 space-y-3">
        <h2 className={heading}>Images, PDFs and sharing</h2>
        <p>
          You choose whether to create a calculator image or a Snapshot image or PDF. Files are
          prepared in your browser. Review each selection before downloading or sharing. Results can
          reveal personal information even without your name. Your device, the app you choose and
          recipients may keep copies. Clearing the calculator or deleting an enquiry cannot recall them.
        </p>
      </section>

      <section className="mb-8 space-y-3">
        <h2 className={heading}>Who handles your information</h2>
        <p>
          The website host processes requests to deliver and protect the site. Enquiries are held
          in a PostgreSQL database provided by Neon. I use a sign-in protected workspace with
          time-limited sessions to manage them. Hosting and database providers may process information
          for operations, security and backups. Processing may take place outside your country.
        </p>
        <p>
          If we communicate by email, phone or WhatsApp, the relevant providers handle contact details
          and communications under their own terms. My contact email uses Gmail. Links to social
          platforms and other websites take you to services with their own privacy practices.
          This site carries no advertising. Optional web analytics and automatic forwarding
          of enquiries to other systems are off.
        </p>
        <p>
          Technical logs may include IP addresses, requested URLs, browser information, times and errors.
          To limit abuse and duplicate submissions, the site uses a hidden spam check, temporary
          request limits where available, retry identifiers and coded fingerprints of submissions.
          The retry check lasts 24 hours and the rapid duplicate check lasts 10 minutes. Older
          identifiers and fingerprints are cleaned up in batches on later submissions and can remain longer.
        </p>
      </section>

      <section className="mb-8 space-y-3">
        <h2 className={heading}>How long I keep enquiries</h2>
        <p>
          I manually review inactive enquiries and move them to Trash three calendar months after
          our last meaningful contact. If we never followed up, I count from your submission.
          An enquiry can be restored during its 30 days in Trash. After that period I manually
          delete it permanently from the enquiry database, unless the law requires me to keep it.
        </p>
        <p>
          Deletion from the workspace does not erase messages, technical logs or provider backups.
          These have separate retention periods and may persist until their own deletion or expiry.
        </p>
      </section>

      <section className="mb-8 space-y-3">
        <h2 className={heading}>Your choices and privacy requests</h2>
        <p>
          Email <a className={link} href={`mailto:${LINKS.email}`}>{LINKS.email}</a> to ask for
          access, correction or deletion, withdraw permission for follow-up or raise a concern.
          Include the contact method you used and the approximate date. Please don’t send identity
          documents or medical records with your request.
        </p>
        <p>
          I may need to confirm your identity or authority before sharing or changing anything.
          I’ll explain what I can do and any limits on deletion. If you withdraw permission,
          I may no longer be able to respond to the coaching enquiry.
        </p>
      </section>
      <p className="mb-6">
        <Link href="/terms" className={link}>Terms of Use</Link> ·{" "}
        <Link href="/disclaimer" className={link}>Health &amp; Fitness Disclaimer</Link>
      </p>
      <p className="text-sm">Last updated <time dateTime="2026-12-25">25 December 2026</time></p>
    </article>
  );
}
