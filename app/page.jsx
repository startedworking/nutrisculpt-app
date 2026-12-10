import Image from "next/image";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBolt,
  faCheck,
  faHeartPulse,
  faPersonWalking,
  faRulerCombined,
} from "@fortawesome/free-solid-svg-icons";
import ContactSection from "@/components/atoms/ContactUs";
import HomepageMedia from "@/components/atoms/HomepageMedia";
import { CATEGORY_ICONS, QUALIFICATIONS, SERVICE_CATEGORIES } from "@/constants/services";
import { ENQUIRY_ENTRY_POINTS, enquiryJourneyHref, enquirySourceFromLink, serviceEntryPoint } from "@/lib/enquiry-attribution.mjs";

const container = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";
const heading = "text-3xl font-bold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-4xl";
const body = "leading-relaxed text-slate-600 dark:text-slate-300";
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300";
const primary = `inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-blue-700 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-blue-800 ${focus}`;
const secondary = `inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-900 hover:bg-blue-50 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800 ${focus}`;

const snapshotCategories = [
  { title: "Body Measurements", detail: "See your measurements in context with screening references.", icon: faRulerCombined, tone: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200", value: "22.9", unit: "kg/m²", metric: "Body mass index" },
  { title: "Physical Activity", detail: "Compare your reported aerobic and strength activity with general guidance.", icon: faPersonWalking, tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", value: "180", unit: "min/week", metric: "Moderate activity" },
  { title: "Energy & Nutrition", detail: "Review eligible estimates for energy, macros and total water.", icon: faBolt, tone: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200", value: "2,647", unit: "kcal/day", metric: "Estimated maintenance energy" },
  { title: "Exercise Intensity", detail: "Explore estimated heart-rate ranges and ways to gauge effort.", icon: faHeartPulse, tone: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200", value: "117–135", unit: "bpm", metric: "Estimated moderate intensity" },
];

const audiences = [
  ["General fitness", "Build a sustainable, well-rounded exercise habit."],
  ["Strength development", "Work on strength with progressive resistance training."],
  ["Movement & posture", "Work on mobility, alignment and everyday movement."],
  ["Health-focused exercise", "Exercise programming that accounts for individual health considerations."],
  ["Athletic performance", "Strength and conditioning for sport-specific goals."],
  ["Fitness education", "Learn exercise technique and how to train independently."],
  ["Senior Citizens", "Age-appropriate training for strength and independence."],
  ["Special populations", "Exercise support that complements appropriate medical care."],
];

const principles = [
  ["Individualized goals", "Programmes built around your abilities, needs and stage of life."],
  ["Thoughtful exercise selection", "Movements chosen for their relevance to your goals and circumstances."],
  ["Progressive training", "Adjustments to your programme as you develop your capabilities."],
  ["Coaching and accountability", "Guidance to help you practise consistently and build confidence."],
  ["Practical fitness education", "Learn how to make informed decisions about your own training."],
];

const journey = [
  ["Understand your starting point", "Complete your Fitness & Health Snapshot if you would like an overview."],
  ["Discuss your goals", "Explore your individual requirements with NutriSculpt."],
  ["Develop your approach", "Establish appropriate exercise goals and programming."],
  ["Train, learn and progress", "Develop your capabilities, knowledge and confidence."],
];

const formats = [
  ["In-person one-to-one coaching", "Personalized training sessions with guidance and real-time feedback on technique."],
  ["Online coaching", "Virtual one-to-one sessions with live feedback and customized programming."],
  ["Fitness Assessments & Consultations", "Individual assessment to understand your goals and movement needs."],
  ["Individualized programming", "Workout plans with progression tracking tailored to you."],
];

function HomeHero({ photo }) {
  return (
    <section id="hero" aria-labelledby="hero-title" className="overflow-hidden bg-gradient-to-br from-white via-white to-blue-50 py-12 dark:from-slate-950 dark:via-slate-950 dark:to-blue-950 sm:py-16 lg:py-20">
      <div className={`${container} grid items-center gap-9 lg:grid-cols-[1.18fr_1fr] lg:gap-12`}>
        <div>
          <h1 id="hero-title" className="max-w-3xl text-[clamp(2.65rem,6.3vw,5rem)] font-bold leading-[1.04] tracking-[-0.055em] text-slate-950 dark:text-white">
            Nourishing Bodies &amp; <span className="text-blue-700 dark:text-blue-300">Sculpting Greatness.</span>
          </h1>
          <p className={`mt-6 max-w-lg text-lg sm:text-xl ${body}`}>Personalized exercise coaching for strength, movement, health and long-term fitness.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={enquiryJourneyHref("/transformation", { source: ENQUIRY_ENTRY_POINTS.homeHero })} aria-describedby="transformation-cta-description" className={primary}>
              Start Your Transformation
              <FontAwesomeIcon icon={faArrowRight} className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link href={enquiryJourneyHref("/#services", { source: ENQUIRY_ENTRY_POINTS.homeServices })} className={secondary}>Explore Our Services</Link>
          </div>
          <p id="transformation-cta-description" className={`mt-3 text-sm ${body}`}>Get your personalized Fitness &amp; Health Snapshot.</p>
        </div>
        <HomepageMedia photo={photo} sizes="(min-width: 1024px) 44vw, 100vw" priority className="aspect-[1.65] rounded-[1.75rem] bg-blue-900 sm:aspect-[1.8] lg:aspect-[1.15]">
          <div aria-hidden="true" className="absolute inset-0 grid place-items-center overflow-hidden bg-gradient-to-br from-blue-600 via-blue-800 to-slate-950">
            <div className="absolute h-[115%] aspect-square rounded-full border border-white/25" />
            <div className="absolute h-[88%] aspect-square rounded-full border border-white/30" />
            <div className="absolute h-[63%] aspect-square rounded-full border border-white/35 bg-blue-100/10" />
            <div className="absolute bottom-0 left-0 right-0 h-px bg-white/50" />
            <div className="relative grid aspect-square h-[42%] place-items-center rounded-2xl bg-white shadow-2xl sm:rounded-3xl">
              <Image src="/logo.jpeg" alt="" width={144} height={144} sizes="(min-width: 1024px) 120px, 90px" priority className="h-auto w-[76%]" />
            </div>
          </div>
        </HomepageMedia>
      </div>
    </section>
  );
}

function SnapshotFeature() {
  return (
    <section id="fitness-health-snapshot" aria-labelledby="snapshot-title" className="scroll-mt-24 bg-slate-50 py-14 dark:bg-slate-900 sm:py-20">
      <div className={`${container} grid items-center gap-9 lg:grid-cols-[1fr_1fr] lg:gap-14`}>
        <div>
          <h2 id="snapshot-title" className={heading}>Discover Your Fitness &amp; Health Snapshot</h2>
          <p className={`mt-4 max-w-prose ${body}`}>Bring together your fitness measurements, activity habits and estimated nutrition requirements in one comprehensive overview.</p>
          <ul className="mt-7 grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {snapshotCategories.map(({ title, detail, icon, tone }) => (
              <li key={title} className="flex items-start gap-3">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tone}`}>
                  <FontAwesomeIcon icon={icon} className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-950 dark:text-white">{title}</h3>
                  <p className={`mt-1 text-sm ${body}`}>{detail}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className={`mt-7 text-sm ${body}`}>No account required. Download a PDF or customize a shareable image, with control over which results to include.</p>
          <Link href={enquiryJourneyHref("/transformation", { source: ENQUIRY_ENTRY_POINTS.homeSnapshot })} className={`mt-4 ${primary}`}>Get My Fitness &amp; Health Snapshot</Link>
        </div>
        <figure className="min-w-0 rounded-2xl border border-blue-100 bg-white p-4 shadow-md shadow-blue-900/5 dark:border-slate-700 dark:bg-slate-800 sm:p-6">
          <figcaption className="mb-4 border-b border-slate-200 pb-4 dark:border-slate-700">
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">Illustrative preview</p>
            <p className="mt-1 text-xl font-bold tracking-tight text-slate-950 dark:text-white">Fitness &amp; Health Snapshot</p>
          </figcaption>
          <dl className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {snapshotCategories.map(({ metric, value, unit, icon, tone }) => (
              <div key={metric} className="min-w-0 rounded-xl border border-slate-200 px-2.5 py-3 dark:border-slate-700 dark:bg-slate-900 sm:p-4">
                <dt className="flex flex-col items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 sm:text-sm">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ${tone}`}>
                    <FontAwesomeIcon icon={icon} className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  {metric}
                </dt>
                <dd className="mt-1.5 text-xl font-bold leading-tight tracking-tight tabular-nums text-slate-950 dark:text-white sm:text-2xl">
                  {value} <span className="inline-block text-xs font-medium tracking-normal text-slate-600 dark:text-slate-300">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className={`mt-3 text-xs ${body}`}>Example values for illustration.</p>
        </figure>
      </div>
    </section>
  );
}

function MeetYourCoach({ photo }) {
  return (
    <section id="qualifications" aria-labelledby="coach-title" className="scroll-mt-24 bg-white py-14 dark:bg-slate-950 sm:py-20">
      <div className={`${container} grid items-start gap-9 lg:grid-cols-2 lg:gap-16`}>
        <div>
          <h2 id="coach-title" className={heading}>Meet Your Coach</h2>
          <p className="mt-3 text-xl font-semibold text-blue-800 dark:text-blue-300">Ankit Yadav</p>
          {photo && <HomepageMedia photo={photo} sizes="(min-width: 1024px) 40vw, 100vw" className="mt-5 aspect-[4/3] max-w-md rounded-2xl bg-slate-100 dark:bg-slate-900" />}
          <p className={`mt-5 max-w-prose ${body}`}>My approach to fitness is built around understanding individuals, applying exercise science and helping people develop the confidence to move and train independently.</p>
          <p className="mt-5 max-w-prose border-l-2 border-blue-700 pl-4 leading-relaxed text-slate-800 dark:border-blue-400 dark:text-slate-100">I believe fitness should be adapted to the person, rather than expecting every person to adapt to the same fitness programme.</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900 sm:p-7">
          <h3 className="text-lg font-semibold text-slate-950 dark:text-white">Qualifications and education</h3>
          <dl className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
            {QUALIFICATIONS.map(({ name, status, note }) => (
              <div key={name} className="py-3.5">
                <dt className="font-semibold text-slate-950 dark:text-white">{name}</dt>
                <dd className={`mt-1 text-sm ${body}`}>{status}{note && ` · ${note}`}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function ServiceCard({ category, source }) {
  const href = enquiryJourneyHref(`/services/category/${category.slug}`, {
    source: source ?? serviceEntryPoint(category.slug, true), back: "/#services",
  });
  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800 sm:p-6">
      <HomepageMedia photo={category.photo} sizes="(min-width: 1024px) 28vw, (min-width: 640px) 45vw, 100vw" className={category.photo ? "mb-4 aspect-[16/9] rounded-xl" : "mb-4 grid h-12 w-12 place-items-center rounded-xl bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200"}>
        <FontAwesomeIcon icon={CATEGORY_ICONS[category.icon]} className="h-5 w-5" aria-hidden="true" />
      </HomepageMedia>
      <h3 className="text-lg font-bold leading-snug text-slate-950 dark:text-white">{category.title}</h3>
      <p className={`mb-5 mt-2 flex-1 text-sm ${body}`}>{category.description}</p>
      <Link href={href} aria-label={`Explore Service, ${category.title}`} className={`mt-auto w-full ${primary}`}>
        Explore Service <FontAwesomeIcon icon={faArrowRight} className="ml-2 h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </article>
  );
}

export default async function Home({ searchParams }) {
  const { source } = await searchParams;
  const serviceSource = enquirySourceFromLink(source);
  return (
    <>
      <HomeHero />
      <SnapshotFeature />
      <MeetYourCoach />

      <section id="who-we-help" aria-labelledby="audience-title" className="bg-slate-50 py-14 dark:bg-slate-900 sm:py-20">
        <div className={`${container} grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-12`}>
          <div>
            <h2 id="audience-title" className={heading}>Who We Help</h2>
            <p className={`mt-4 max-w-md ${body}`}>Coaching for people at different stages of life, from building a regular exercise habit to pursuing specific performance goals.</p>
          </div>
          <dl className="grid gap-x-7 sm:grid-cols-2">
            {audiences.map(([title, detail]) => (
              <div key={title} className="border-t border-slate-200 py-3 dark:border-slate-700">
                <dt className="font-semibold text-slate-950 dark:text-white">{title}</dt>
                <dd className={`mt-1 text-sm ${body}`}>{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="services" aria-labelledby="services-title" className="scroll-mt-24 bg-white py-14 dark:bg-slate-950 sm:py-20">
        <div className={container}>
          <h2 id="services-title" className={heading}>Our Services</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-6">
            {SERVICE_CATEGORIES.map((category, index) => (
              <li key={category.slug} className={`lg:col-span-2 ${index === 3 ? "lg:col-start-2" : ""} ${index === 4 ? "sm:col-span-2 sm:w-[calc(50%_-_0.625rem)] sm:justify-self-center lg:w-full" : ""}`}>
                <ServiceCard category={category} source={serviceSource} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="approach" aria-labelledby="approach-title" className="scroll-mt-24 bg-slate-900 py-14 text-white dark:bg-slate-800 sm:py-20">
        <div className={`${container} grid gap-8 lg:grid-cols-[1fr_1.35fr] lg:gap-16`}>
          <h2 id="approach-title" className="max-w-md text-3xl font-bold tracking-tight sm:text-4xl">The NutriSculpt Approach</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {principles.map(([title, detail]) => (
              <li key={title} className="flex items-start gap-3">
                <FontAwesomeIcon icon={faCheck} className="mt-1 h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-slate-300">{detail}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="fitness-journey" aria-labelledby="journey-title" className="bg-blue-50 py-14 dark:bg-slate-900 sm:py-20">
        <div className={container}>
          <h2 id="journey-title" className={heading}>Your Journey with NutriSculpt</h2>
          <p className={`mt-4 max-w-prose ${body}`}>The Snapshot is optional. You can contact NutriSculpt at any point to discuss your goals.</p>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {journey.map(([title, detail], index) => (
              <li key={title} className="border-t border-blue-300 pt-4 dark:border-blue-800">
                <span aria-hidden="true" className="text-sm font-bold text-blue-800 dark:text-blue-300">{index + 1}.</span>
                <h3 className="mt-2 font-semibold text-slate-950 dark:text-white">{title}</h3>
                <p className={`mt-1 text-sm ${body}`}>{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="how-we-work" aria-labelledby="formats-title" className="bg-white py-14 dark:bg-slate-950 sm:py-20">
        <div className={`${container} grid gap-6 lg:grid-cols-[1fr_1.65fr] lg:gap-12`}>
          <h2 id="formats-title" className={heading}>How We Work With You</h2>
          <dl className="grid gap-x-6 sm:grid-cols-2">
            {formats.map(([title, detail]) => (
              <div key={title} className="border-t border-slate-200 py-3.5 dark:border-slate-700">
                <dt className="font-semibold text-slate-950 dark:text-white">{title}</dt>
                <dd className={`mt-1 text-sm ${body}`}>{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <ContactSection />
    </>
  );
}
