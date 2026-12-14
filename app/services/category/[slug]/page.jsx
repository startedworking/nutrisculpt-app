import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faDumbbell,
  faBullseye,
  faClipboardList,
  faHeartPulse,
  faPersonWalking,
  faHands,
  faPerson,
  faBolt,
  faGaugeHigh,
  faBookOpen,
  faChartLine,
  faCalendarCheck,
} from "@fortawesome/free-solid-svg-icons";
import { SERVICE_CATEGORIES, CATEGORY_ICONS } from "@/constants/services";
import { FIRST_CALL_MESSAGE } from "@/constants/coaching";
import { SERVICE_PHOTOS } from "@/constants/coaching-media";
import { isSafeBackHref } from "@/lib/back-link-security";
import { publicMetadata } from "@/lib/public-metadata";
import { enquiryJourneyHref, enquirySourceFromLink, serviceEntryPoint } from "@/lib/enquiry-attribution.mjs";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import HomepageMedia from "@/components/atoms/HomepageMedia";

const BACK_LINK_CLASS = "inline-flex min-h-11 items-center gap-2 rounded text-blue-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 dark:text-blue-300 dark:focus-visible:outline-blue-300";
const HEALTH_FOCUSED_DISCLAIMER = "Exercise coaching supports general fitness and physical function alongside appropriate medical care. If you have a health condition or are returning after treatment or surgery, speak with your healthcare team about exercise guidance or clearance before starting. Follow their advice for diagnosis, treatment and rehabilitation.";

const AREA_ICONS = {
  "strength-fitness-performance": [faDumbbell, faBullseye, faClipboardList],
  "metabolic-bone-health": [faHeartPulse, faDumbbell, faPersonWalking],
  "pain-posture-movement": [faHands, faPerson, faPersonWalking],
  "functional-fitness-life-stages": [faDumbbell, faGaugeHigh, faBolt],
  "fitness-education-independence": [faBookOpen, faChartLine, faCalendarCheck],
};

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const category = SERVICE_CATEGORIES.find((item) => item.slug === slug);
  if (!category) {
    return publicMetadata(null, "Category Not Found", "Explore the available coaching services at NutriSculpt.");
  }

  return publicMetadata(`/services/category/${category.slug}`, category.title, category.description);
}

export default async function ServiceCategory({ params, searchParams }) {
  const { slug } = await params;
  const { source, back, serviceReturnTo } = await searchParams;
  const category = SERVICE_CATEGORIES.find((c) => c.slug === slug);

  if (!category) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <div className="mb-6">
          <Link
            href="/#services"
            className={BACK_LINK_CLASS}
          >
            <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4" aria-hidden="true" />
            Back to Services
          </Link>
        </div>
        <h1 className="mb-6 text-3xl font-bold text-gray-900 dark:text-white">
          Category Not Found
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          The requested service category could not be found.
        </p>
      </div>
    );
  }

  const Icon = CATEGORY_ICONS[category.icon];
  const areaIcons = AREA_ICONS[category.slug] || [faDumbbell, faBullseye, faClipboardList];
  const photo = SERVICE_PHOTOS[category.slug];

  const resolvedSource = enquirySourceFromLink(source, serviceEntryPoint(category.slug));

  // Resolve context-aware return destination for the single top Back link.
  // Only validated internal routes are accepted; anything else falls back to
  // the homepage Our Services section (/#services).
  // serviceReturnTo preserves the original destination across an
  // expert-enquiry round-trip (Category -> Expert -> Back -> Category).
  const CALCULATOR_ROUTES = new Set([
    "/bmi",
    "/calories",
    "/macros",
    "/one-rm",
    "/ideal-weight",
    "/water-intake",
    "/heart-rate",
  ]);

  const rawBack = back || "";
  const backHref = isSafeBackHref(rawBack) ? rawBack : "";

  const rawServiceReturnTo = serviceReturnTo || "";
  const serviceReturnHref = isSafeBackHref(rawServiceReturnTo)
    ? rawServiceReturnTo
    : "";

  // Original return context survives the enquiry page; otherwise use the
  // direct back param; otherwise fall back to the homepage Services section.
  const finalBackHref = serviceReturnHref || backHref || "/#services";
  const returnToJourney = finalBackHref === "/transformation" ||
    (finalBackHref === "/#services" && Boolean(serviceReturnHref || backHref));
  const returnHref = returnToJourney
    ? enquiryJourneyHref(finalBackHref, { source: resolvedSource })
    : finalBackHref;

  let backLabel = "Back to Our Services";
  if (finalBackHref === "/transformation") {
    backLabel = "Back to Fitness Snapshot";
  } else if (CALCULATOR_ROUTES.has(finalBackHref)) {
    backLabel = "Back to Calculator";
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="mb-6">
        <Link
          href={returnHref}
          className={BACK_LINK_CLASS}
        >
          <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4" aria-hidden="true" />
          {backLabel}
        </Link>
      </div>

      <div className="mb-5 flex items-start gap-3 sm:items-center">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
          <FontAwesomeIcon icon={Icon} size="lg" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold leading-tight text-gray-900 [overflow-wrap:anywhere] dark:text-white sm:text-3xl">
          {category.title}
        </h1>
      </div>
      <div className="grid items-center gap-6 md:grid-cols-2">
        <div className="text-gray-600 dark:text-gray-300">
          <p className="text-lg font-medium leading-relaxed">{category.description}</p>
          <p className="mt-3 leading-relaxed">{category.detail}</p>
        </div>
        {photo && (
          <HomepageMedia
            photo={photo}
            sizes="(min-width: 896px) 420px, (min-width: 768px) 47vw, calc(100vw - 2rem)"
            className="aspect-video rounded-xl bg-gray-200 dark:bg-gray-800"
          />
        )}
      </div>

      {category.slug === "metabolic-bone-health" && (
        <div className="mt-6">
          <HealthDisclaimer universalDisclaimer={HEALTH_FOCUSED_DISCLAIMER} />
        </div>
      )}

      <section aria-labelledby="service-areas" className="mt-10 [overflow-wrap:anywhere]">
        <h2 id="service-areas" className="mb-5 text-2xl font-bold text-gray-900 dark:text-white">
          {category.areasHeading ?? "What We Help You With"}
        </h2>
        <div className="grid gap-5 md:grid-cols-3">
          {category.areas.map((area, index) => (
            <div
              key={area.title}
              className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
                <FontAwesomeIcon icon={areaIcons[index]} className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mb-2 text-lg font-semibold text-gray-900 dark:text-white">
                {area.heading ?? area.title}
              </h3>
              <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                {area.description}
              </p>
            </div>
          ))}
        </div>
        {category.areasNote && (
          <p className="mt-5 max-w-prose leading-relaxed text-gray-600 dark:text-gray-300">
            {category.areasNote}
          </p>
        )}
      </section>

      {category.nutrition && (
        <section aria-labelledby="nutrition-education" className="mt-8">
          <h2 id="nutrition-education" className="text-xl font-bold text-gray-900 dark:text-white">
            General nutrition education
          </h2>
          <p className="mt-2 max-w-prose leading-relaxed text-gray-600 dark:text-gray-300">
            {category.nutrition}
          </p>
        </section>
      )}

      <section aria-labelledby="service-enquiry" className="mt-12 rounded-xl border border-gray-200 bg-gray-50 p-6 text-center dark:border-gray-700 dark:bg-gray-800/60 sm:p-8">
        <h2 id="service-enquiry" className="text-2xl font-bold text-gray-900 dark:text-white">
          Ready to Work Toward Your Goals?
        </h2>
        <p id="service-first-call" className="mx-auto mt-3 max-w-2xl leading-relaxed text-gray-600 dark:text-gray-300">
          {FIRST_CALL_MESSAGE}
        </p>
        <div className="mt-6">
          <Link
            href={enquiryJourneyHref("/expert-connect", {
              category: category.slug, source: resolvedSource,
              back: `/services/category/${category.slug}`, serviceReturnTo: finalBackHref,
            })}
            aria-describedby="service-first-call"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-blue-700 px-6 py-3 font-bold text-white shadow transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300 sm:px-8"
          >
            Connect to an Expert
          </Link>
        </div>
      </section>
    </div>
  );
}
