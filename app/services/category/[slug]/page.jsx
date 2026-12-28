import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowRight,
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
import "./service.css";

const container = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";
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
  const accent = category.title.lastIndexOf(" & ");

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
    <div className="ns-detail">
      <div className={`${container} ns-detail-intro`}>
        <Link href={returnHref} className="ns-detail-back">
          <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4 shrink-0" aria-hidden="true" />
          {backLabel}
        </Link>
        <div className="ns-detail-story">
          <div>
            <div className="ns-detail-symbol" aria-hidden="true">
              <FontAwesomeIcon icon={Icon} className="h-6 w-6" />
            </div>
            <h1>
              {accent < 0 ? category.title : (
                <>{category.title.slice(0, accent)}<span>{category.title.slice(accent)}</span></>
              )}
            </h1>
            <p className="ns-detail-lead">{category.description}</p>
          </div>
          {photo && (
            <HomepageMedia
              photo={photo}
              sizes="(min-width: 1280px) 548px, (min-width: 1024px) 43vw, (min-width: 640px) calc(100vw - 3rem), calc(100vw - 2rem)"
              className="ns-detail-photo"
            />
          )}
          <p className="ns-detail-voice">{category.detail}</p>
        </div>
        {category.slug === "metabolic-bone-health" && (
          <HealthDisclaimer className="ns-detail-disclaimer" universalDisclaimer={HEALTH_FOCUSED_DISCLAIMER} />
        )}
      </div>

      <div className="ns-detail-support">
        <div className={container}>
          <section aria-labelledby="service-areas">
            <h2 id="service-areas">{category.areasHeading ?? "What We Help You With"}</h2>
            <div className="ns-detail-areas">
              {category.areas.map((area, index) => (
                <div key={area.title}>
                  <span aria-hidden="true">
                    <FontAwesomeIcon icon={areaIcons[index]} className="h-5 w-5" />
                  </span>
                  <h3>{area.heading ?? area.title}</h3>
                  <p>{area.description}</p>
                </div>
              ))}
            </div>
            {category.areasNote && <p className="ns-detail-note">{category.areasNote}</p>}
          </section>
          {category.nutrition && (
            <section aria-labelledby="nutrition-education" className="ns-detail-education">
              <h2 id="nutrition-education">General nutrition education</h2>
              <p>{category.nutrition}</p>
            </section>
          )}
        </div>
      </div>

      <section aria-labelledby="service-enquiry" className="ns-detail-enquiry">
        <div className={`${container} flex flex-wrap items-center justify-between gap-7`}>
          <div className="min-w-0 flex-auto lg:flex-1">
            <h2 id="service-enquiry">Ready to Work Toward Your Goals?</h2>
            <p id="service-first-call" className="mt-4 max-w-prose">{FIRST_CALL_MESSAGE}</p>
          </div>
          <Link
            href={enquiryJourneyHref("/expert-connect", {
              category: category.slug, source: resolvedSource,
              back: `/services/category/${category.slug}`, serviceReturnTo: finalBackHref,
            })}
            aria-describedby="service-first-call"
            className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-lg px-6 py-3 text-center font-semibold text-white sm:w-auto"
          >
            Connect to an Expert
            <FontAwesomeIcon icon={faArrowRight} className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
