import Link from "next/link";
import { LINKS } from "@/constants";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/terms",
  "Terms of Use",
  "Using NutriSculpt’s free fitness tools, asking about coaching and arranging a complimentary introductory consultation with Ankit Yadav.",
);

const link = "text-blue-700 underline underline-offset-2 dark:text-blue-300";
const heading = "mb-3 text-xl font-semibold text-gray-900 dark:text-white";

export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 leading-relaxed text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
      <div className="mb-6"><Link href="/" className={link}>← Back to Homepage</Link></div>
      <h1 className="mb-6 text-3xl font-bold text-gray-900 dark:text-white">Terms of Use</h1>
      <p className="mb-6">
        I’m Ankit Yadav, an independent fitness professional operating as NutriSculpt in
        South Mumbai, Maharashtra, India. These terms cover your use of this website.
      </p>
      <section className="mb-8 space-y-3">
        <h2 className={heading}>Using the website</h2>
        <p>
          You can explore my work and use the educational material, calculators and Fitness &amp;
          Health Snapshot free of charge. The site has no shopping cart, payments, subscriptions,
          paid booking system or advertising.
        </p>
      </section>
      <section className="mb-8 space-y-3">
        <h2 className={heading}>Asking about coaching</h2>
        <p>
          The initial consultation is free for every service. I welcome international enquiries for
          online coaching and offer in-person coaching in South Mumbai. Sending an enquiry lets us
          discuss your needs and availability. It does not book a session, start coaching or commit
          you to paying anything.
        </p>
        <p>
          If we decide to work together, we’ll agree on the coaching arrangements, schedule and
          fees individually outside the website before you decide to proceed.
        </p>
        <p>
          Please provide accurate information you have permission to share. For someone under 18,
          a parent or lawful guardian must make the enquiry and manage contact using their own
          details. See the <Link className={link} href="/privacy-policy">Privacy Notice</Link>.
        </p>
      </section>
      <section className="mb-8 space-y-3">
        <h2 className={heading}>Fitness and safety</h2>
        <p>
          The tools explain estimates and population references. They cannot assess whether an
          exercise, eating pattern or fluid intake is safe for you. Follow the eligibility information
          shown with each tool and seek appropriate medical clearance before exercising if your health
          or circumstances call for it. Exercise involves risk of injury. Results vary and no outcome
          is guaranteed.
        </p>
        <p>
          Read the <Link className={link} href="/disclaimer">Health &amp; Fitness Disclaimer</Link> for
          the limits of these tools. For urgent medical help, contact local emergency services.
        </p>
      </section>
      <section className="mb-8 space-y-3">
        <h2 className={heading}>Sharing and reasonable use</h2>
        <p>
          You may link to these pages, use the tools for personal reference and share your own exports.
          Check the contents before sharing. Respect other people’s privacy and keep their personal
          information out of your submissions.
        </p>
        <p>
          I and the respective rights holders retain rights in original text, branding, images,
          design and software. Please ask before republishing material or using it commercially,
          except where the law or a licence already permits it. Don’t imply endorsement, impersonate
          others, send spam, interfere with the site or attempt to access private records.
        </p>
      </section>
      <section className="mb-8 space-y-3">
        <h2 className={heading}>Other services and your rights</h2>
        <p>
          Linked websites, communication providers and apps you use to share files have their own
          terms and privacy practices. I don’t control their availability or content.
        </p>
        <p>
          Nothing in these terms limits consumer rights or remedies that apply to you by law.
          If you have a question or concern, email me at{" "}
          <a className={link} href={`mailto:${LINKS.email}`}>{LINKS.email}</a>.
        </p>
      </section>
      <p className="text-sm">Last updated <time dateTime="2026-12-25">25 December 2026</time></p>
    </article>
  );
}
