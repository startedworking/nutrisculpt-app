import Link from "next/link";
import { FIRST_CALL_MESSAGE } from "@/constants/coaching";
import { ENQUIRY_ENTRY_POINTS, enquiryJourneyHref } from "@/lib/enquiry-attribution.mjs";

const ContactSection = () => {
  return (
    <section
      id="contact"
      aria-labelledby="homepage-contact-title"
      className="bg-blue-800 py-14 text-white dark:bg-blue-950 sm:py-16"
    >
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <h2 id="homepage-contact-title" className="text-3xl font-bold tracking-tight sm:text-4xl">Connect to an Expert</h2>
          <p id="homepage-first-call" className="mt-3 max-w-prose leading-relaxed text-blue-100">
            {FIRST_CALL_MESSAGE}
          </p>
        </div>
        <Link
          href={enquiryJourneyHref("/expert-connect", { source: ENQUIRY_ENTRY_POINTS.homeContact, back: "/#contact" })}
          aria-describedby="homepage-first-call"
          className="inline-flex min-h-12 max-w-full shrink-0 items-center justify-center rounded-lg bg-white px-6 py-3 text-center font-semibold text-blue-900 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          Connect to an Expert
        </Link>
      </div>
    </section>
  );
};

export default ContactSection;
