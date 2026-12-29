import Image from "next/image";
import "./homepage.css";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBolt,
  faCheck,
  faHeartPulse,
  faPersonWalking,
  faPersonRunning,
  faVideo,
  faRulerCombined,
} from "@fortawesome/free-solid-svg-icons";
import ContactSection from "@/components/atoms/ContactUs";
import HomepageMedia from "@/components/atoms/HomepageMedia";
import { APPROACH_PHOTO, HERO_PHOTO, SERVICE_PHOTOS } from "@/constants/coaching-media";
import { CATEGORY_ICONS, QUALIFICATIONS, SERVICE_CATEGORIES } from "@/constants/services";
import { ENQUIRY_ENTRY_POINTS, enquiryJourneyHref, enquirySourceFromLink, serviceEntryPoint } from "@/lib/enquiry-attribution.mjs";
import { FOUNDER, HOME_DESCRIPTION, publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata("/", `Fitness Coaching by ${FOUNDER}`, HOME_DESCRIPTION);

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
  ["General fitness", "Make exercise a regular part of your week."],
  ["Strength development", "Build strength with a plan that fits your starting point."],
  ["Movement & posture", "Practise moving, lifting and carrying with more confidence."],
  ["Health-focused exercise", "Stay active with a programme that accounts for your health and current ability."],
  ["Athletic performance", "Build strength and conditioning around the sport you play."],
  ["Fitness education", "Learn how to plan a session and adjust it as you go."],
  ["Senior Citizens", "Work on strength and balance for everyday activities."],
  ["Special populations", "Build up or return to activity with exercise that follows relevant guidance from your healthcare team."],
];

const journey = [
  ["Start with a free call", "We’ll talk about what you’d like help with and agree on any next steps and fees before you decide to go ahead."],
  ["Get to know your starting point", "I’ll ask what you enjoy, what’s got in the way before and how much time you really have. We’ll use your assessment to decide where to begin."],
  ["Make a plan that fits", "We’ll try the movements together and find versions that work for you. If something doesn’t feel right, tell me. That helps me coach you better."],
  ["Review and adjust together", "We’ll revisit your one-, three- and six-month goals. I’ll also ask what feels easier in your day and which exercises you actually look forward to."],
];

// Ankit’s anonymised accounts of three different clients, in his own voice.
const clientStories = [
  {
    icon: faPersonWalking,
    title: "A second walk",
    story: "When we started, even a short walk was difficult. Over time, this client could walk for 25 minutes. And after a short break, they could go for another 25.",
  },
  {
    icon: faVideo,
    title: "Ten squats over video",
    story: "One client I coached online found everyday movements difficult. As their range of motion improved, so did their squat. They worked up to ten full squats.",
  },
  {
    icon: faPersonRunning,
    title: "Back to running",
    story: "One client wanted to get back to running and do a pull-up without help. They got back to running 5 km. And that one pull-up? They could do several on their own.",
  },
];

const formats = [
  ["In-person one-to-one coaching", "Train with Ankit in South Mumbai and get feedback as you practise."],
  ["Online coaching", "Train one to one over video with exercises that fit the space and equipment you have."],
  ["Fitness Assessments & Consultations", "Get a clearer picture of your current fitness and which goals you want to work on."],
  ["Individualized programming", "Follow an exercise plan that fits your schedule, equipment and goals."],
];

function HomeHero({ photo }) {
  return (
    <section id="hero" aria-labelledby="hero-title" className="bg-gradient-to-br from-white via-white to-blue-50 py-12 dark:from-slate-950 dark:via-slate-950 dark:to-blue-950 sm:py-16 lg:py-20">
      <div className={`${container} grid items-center gap-9 lg:grid-cols-[1.18fr_1fr] lg:gap-12`}>
        <div className="min-w-0">
          {/* Chromium inserts spaces at the optional word breaks in the heading name. */}
          <h1 id="hero-title" aria-label="Nourishing Bodies &amp; Sculpting Greatness." className="max-w-3xl text-[clamp(2.65rem,6.3vw,5rem)] font-bold leading-[1.04] tracking-[-0.055em] text-slate-950 dark:text-white">
            <span className="inline-block max-w-full">Nourish<wbr />ing</span> Bodies &amp;{" "}
            <span className="text-blue-700 dark:text-blue-300">
              <span className="inline-block max-w-full">Sculpt<wbr />ing</span>{" "}
              <span className="inline-block max-w-full">Great<wbr />ness.</span>
            </span>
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
          <a href="#qualifications" className={`ns-founder mt-1 flex min-h-11 w-fit max-w-64 items-center rounded text-sm font-semibold text-blue-800 underline underline-offset-4 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-200 ${focus}`}>
            Meet Ankit, your coach
          </a>
        </div>
        <HomepageMedia photo={photo} unoptimized priority className="ns-hero-photo">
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
    <section id="fitness-health-snapshot" aria-labelledby="snapshot-title" className="bg-slate-50 py-14 dark:bg-slate-900 sm:py-20">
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
          <dl className="flex flex-wrap gap-2.5 sm:gap-3">
            {snapshotCategories.map(({ metric, value, unit, icon, tone }) => (
              <div key={metric} className="max-w-full grow basis-[calc(50%-0.5rem)] rounded-xl border border-slate-200 px-2.5 py-3 [overflow-wrap:break-word] dark:border-slate-700 dark:bg-slate-900 sm:p-4">
                <dt className="flex flex-col items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 sm:text-sm">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ${tone}`}>
                    <FontAwesomeIcon icon={icon} className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  {metric}
                </dt>
                <dd className="mt-1.5 text-xl font-bold leading-tight tracking-tight tabular-nums text-slate-950 dark:text-white sm:text-2xl">
                  <span className="whitespace-nowrap">{value}</span>{" "}<span className="inline-block text-xs font-medium tracking-normal text-slate-600 dark:text-slate-300">{unit}</span>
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
    <section id="qualifications" tabIndex={-1} aria-labelledby="coach-title" className="bg-white py-14 dark:bg-slate-950 sm:py-20">
      <div className={`${container} grid items-start gap-9 lg:grid-cols-2 lg:gap-16`}>
        <div>
          <h2 id="coach-title" className={heading}>Meet Your Coach</h2>
          <p className="mt-3 text-lg font-semibold text-blue-800 dark:text-blue-300">Ankit Yadav · Health &amp; Wellness Coach | Exercise Professional.</p>
          {photo && <HomepageMedia photo={photo} sizes="(min-width: 1024px) 40vw, 100vw" className="mt-5 aspect-[4/3] max-w-md rounded-2xl bg-slate-100 dark:bg-slate-900" />}
          <p className="ns-question mt-5 max-w-prose text-xl font-medium leading-snug text-slate-950 dark:text-white">What’s something you’d love to be able to do again? Or try for the very first time?</p>
          <p className={`mt-3 max-w-prose ${body}`}>Maybe it’s getting up from the floor after playing with your kids. Maybe it’s going for a run again. That’s where I’d like us to start.</p>
          <p className={`mt-3 max-w-prose ${body}`}>I’ve been training for nine years and coaching for five. I’ve worked one to one with 100+ clients and spent three of those five years coaching people with specific health or movement needs.</p>
          <p className={`mt-3 max-w-prose ${body}`}>I still learn from the people I coach. Sometimes a question you ask me during a session sends me back to the research.</p>
          <p className={`mt-3 max-w-prose ${body}`}>I coach in English and Hindi, online and in person in South Mumbai.</p>
          <Link href="#approach" className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-blue-800 underline underline-offset-4 dark:text-blue-300 ${focus}`}>
            Read about my approach
            <FontAwesomeIcon icon={faArrowRight} className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900 sm:p-7">
          <h3 className="text-lg font-semibold text-slate-950 dark:text-white">Qualifications</h3>
          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
            {QUALIFICATIONS.map(({ name }) => (
              <li key={name} className="flex items-baseline gap-3 py-3.5 font-semibold text-slate-950 dark:text-white">
                <FontAwesomeIcon icon={faCheck} className="h-3.5 w-3.5 shrink-0 self-center text-blue-700 dark:text-blue-300" aria-hidden="true" />
                {name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function ServiceCard({ category, source }) {
  const photo = SERVICE_PHOTOS[category.slug];
  const href = enquiryJourneyHref(`/services/category/${category.slug}`, {
    source: source ?? serviceEntryPoint(category.slug, true), back: "/#services",
  });
  return (
    <article className="ns-service flex h-full min-w-0 flex-col rounded-2xl border">
      <HomepageMedia photo={photo} sizes="(min-width: 1280px) 398px, (min-width: 1024px) calc(33.33vw - 32px), (min-width: 640px) calc(50vw - 34px), calc(100vw - 32px)" className={photo ? "aspect-[16/9] rounded-t-2xl bg-slate-900" : "mb-4 grid h-12 w-12 place-items-center rounded-xl bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200"}>
        <FontAwesomeIcon icon={CATEGORY_ICONS[category.icon]} className="h-5 w-5" aria-hidden="true" />
      </HomepageMedia>
      <h3 className="text-lg font-bold leading-snug text-slate-950 dark:text-white">{category.title}</h3>
      <p className={`mb-5 mt-2 flex-1 text-sm ${body}`}>{category.description}</p>
      <Link href={href} aria-label={`Explore Service, ${category.title}`} className={`mt-auto inline-flex min-h-12 items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${focus}`}>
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
      <HomeHero photo={HERO_PHOTO} />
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

      <section id="services" aria-labelledby="services-title" className="bg-white py-14 dark:bg-slate-950 sm:py-20">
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

      <section id="approach" aria-labelledby="approach-title" className="bg-slate-900 py-14 text-white dark:bg-slate-800 sm:py-20">
        <div className={`${container} grid items-center gap-8 lg:grid-cols-[1fr_0.9fr] lg:gap-16`}>
          <div>
            <h2 id="approach-title" className="text-3xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">The NutriSculpt Approach</h2>
            <p className="mt-5 max-w-prose leading-relaxed text-slate-200">I’ve watched people close to me struggle with everyday movement. I’ve also seen how much the people who love them worry, even when they don’t say it out loud.</p>
            <p className="ns-quote mt-5 max-w-prose border-l-2 border-blue-300 pl-4 text-xl font-medium leading-snug text-white sm:text-2xl">There’s a joy in being able to move without thinking twice about it.</p>
            <p className="mt-4 max-w-prose leading-relaxed text-slate-200">When someone tells me, “I want to enjoy my life,” I get it. So do I. I want to enjoy a meal with my family and have the energy to go for a walk with them afterwards. Both matter to me.</p>
            <p className="mt-4 max-w-prose leading-relaxed text-slate-200">That’s why I started NutriSculpt. I’ll explain what we’re working on, why I chose an exercise for you and how to change it, so you feel confident enough to keep training on your own.</p>
            <p className="ns-byline mt-4 text-sm font-semibold text-blue-200">Ankit Yadav</p>
          </div>
          <HomepageMedia photo={APPROACH_PHOTO} sizes="(min-width: 1280px) 545px, (min-width: 1024px) 45vw, calc(100vw - 2rem)" className="aspect-[16/10] rounded-2xl bg-slate-950" />
        </div>
      </section>

      <section id="fitness-journey" aria-labelledby="journey-title" className="bg-blue-50 py-14 dark:bg-slate-900 sm:py-20">
        <div className={container}>
          <h2 id="journey-title" className={`${heading} [overflow-wrap:anywhere]`}>Your Journey with NutriSculpt</h2>
          <p className={`mt-4 max-w-prose ${body}`}>The Snapshot is optional. If you decide to work with me after our call, we’ll agree on what your coaching will include.</p>
          <ol className="ns-steps grid grid-cols-1 lg:grid-cols-4">
            {journey.map(([title, detail], index) => (
              <li key={title}>
                <span aria-hidden="true">{index + 1}.</span>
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

      <section id="client-stories" aria-labelledby="stories-title">
        <div className={container}>
          <h2 id="stories-title" className={heading}>Client stories</h2>
          <p className={`mt-4 max-w-prose ${body}`}>I’ve shared these stories in my own words and left out names to protect each client’s privacy.</p>
          <div className="ns-stories">
            {clientStories.map(({ icon, title, story }) => (
              <article key={title}>
                <FontAwesomeIcon icon={icon} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{story}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <ContactSection />
    </>
  );
}
