"use client";

import FormErrors, { focusFormTarget } from "@/components/atoms/FormErrors";
import ReadableSelect from "@/components/atoms/ReadableSelect";
import React, { useState, Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  CATEGORY_ICONS,
  GOAL_TO_SERVICE_MAP,
  GOAL_LABELS,
  ENQUIRY_SERVICE_OPTIONS,
  ENQUIRY_CATEGORY_ALLOWLIST,
  SERVICE_CATEGORIES,
} from "@/constants/services";
import { ENQUIRY_ENTRY_POINTS, enquiryJourneyHref, enquirySourceFromLink, isCalculatorEnquirySource } from "@/lib/enquiry-attribution.mjs";
import {
  kgToLbExact,
  lbToKgExact,
  cmToIn,
  inToCm,
  cmToFeetInches,
  feetInchesToCm,
  calculateAdultEER,
  calculateBMI,
  classifyBMI,
  bmiHealthyRange,
  ADULT_PAL_CATEGORIES,
  ADULT_PAL_DESCRIPTION_NOTE,
  calculateMacros,
  waterReferenceFor,
  predictMaxHR,
  calculatePercentMaxRanges,
  calculateHrrRanges,
  weightBasedDailyLiters,
  literToFlOzHydration,
} from "@/lib/calculators";
import {
  createTransformationSessionPayload,
  readTransformationSession,
  saveTransformationSession,
  clearTransformationSession,
  clearLegacyTransformationSession,
} from "@/lib/transformation-session";
import numericInputs from "@/components/atoms/numericInputs.module.css";
import SnapshotExport from "./SnapshotExport";
import { snapshotAttachmentCandidate } from "@/lib/snapshot-attachment.mjs";
import { clearSnapshotHandoff, offerSnapshotHandoff, useSnapshotAttachmentAvailability } from "@/lib/snapshot-attachment-handoff";
import { NUTRITION_CONFIRMATION_GUIDANCE, snapshotExportEntries } from "./snapshot-export-model.mjs";

const round1 = (value) => Math.round(value * 10) / 10;
const RESTING_HR_MIN = 30;
const RESTING_HR_MAX = 220;
const MIN_WEIGHT_KG = 20;
const MAX_WEIGHT_KG = 300;

function MeasurementSystemToggle({ unitSystem, onChange }) {
  return (
    <div className="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-gray-700" role="group" aria-label="Measurement system">
      {[
        { key: "metric", label: "Metric", fullLabel: "Metric (kg, cm)" },
        { key: "imperial", label: "Imperial", fullLabel: "Imperial (lb, ft/in)" },
      ].map(({ key, label, fullLabel }) => (
        <button
          key={key}
          type="button"
          className={`min-h-11 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 sm:px-4 dark:focus-visible:ring-blue-400 ${
            unitSystem === key
              ? "bg-white text-gray-900 shadow dark:bg-gray-900 dark:text-white"
              : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
          }`}
          onClick={() => onChange(key)}
          title={fullLabel}
          aria-pressed={unitSystem === key}
        >
          <span className="sm:hidden">{label}</span>
          <span className="hidden sm:inline">{fullLabel}</span>
        </button>
      ))}
    </div>
  );
}

// Visually secondary link to the corresponding standalone calculator.
// Never transfers raw assessment inputs through the URL.
const CalculatorLink = ({ href, label, className = "inline-flex items-center gap-1 rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800 dark:focus-visible:ring-offset-gray-800" }) => (
  <Link
    href={href}
    className={className}
  >
    {label}
    <svg aria-hidden="true" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>
  </Link>
);

const measurementActionClass = "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-left text-sm font-medium leading-snug text-blue-700 hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-gray-600 dark:text-blue-300 dark:hover:border-blue-700 dark:hover:bg-blue-950/50 dark:focus-visible:ring-offset-gray-800";

function MeasurementCard({ title, icon, children, footer, className = "" }) {
  return (
    <article className={`flex min-w-0 flex-col rounded-2xl border border-gray-200 bg-white p-4 text-sm leading-relaxed text-gray-700 shadow-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 sm:p-5 xl:p-6 ${className}`}>
      <h3 className="flex items-center gap-2.5 text-base font-medium leading-snug text-gray-900 dark:text-white">{icon}{title}</h3>
      <div className="mt-2 space-y-2.5">{children}</div>
      {footer && <div className="mt-auto pt-4">{footer}</div>}
    </article>
  );
}

function MeasurementValue({ value, unit }) {
  return (
    <p className="text-[1.75rem] font-semibold leading-tight tabular-nums text-gray-900 dark:text-gray-100 sm:text-[2rem]">
      {value}{unit && <> <span className="whitespace-nowrap text-sm font-medium text-gray-600 dark:text-gray-300">{unit}</span></>}
    </p>
  );
}

const snapshotIcons = {
  pulse: "M3 12h5l2.5-7 3 14 2.5-7H21",
  strength: "M7 12h10M4 8h3v8H4zM17 8h3v8h-3zM2 10v4m20-4v4",
  energy: "m13 2-9 12h7l-1 8 10-12h-7l1-8Z",
  water: "M12 2.5c3.5 4.5 6 8 6 11.5a6 6 0 0 1-12 0c0-3.5 2.5-7 6-11.5Z",
  heart: "M12 21 3.7 12.8a5.4 5.4 0 0 1 0-7.6 5.4 5.4 0 0 1 7.6 0l.7.7.7-.7a5.4 5.4 0 0 1 7.6 7.6L12 21Z",
  info: "M12 11v6m0-10v.1M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  target: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  ruler: "M3 7h18v10H3zM7 7v4m5-4v6m5-6v4",
  chat: "M20 11.5a7 7 0 0 1-7 7H6l1.8-3.2A7 7 0 1 1 20 11.5ZM9 11.5h6",
};

const snapshotIconTones = {
  emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  purple: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  rose: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
};

function SnapshotIcon({ name, tone, large }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-lg ${large ? "h-10 w-10" : "h-8 w-8"} ${snapshotIconTones[tone]}`}>
      <svg aria-hidden="true" className={large ? "h-5 w-5" : "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
        <path d={snapshotIcons[name]} />
      </svg>
    </span>
  );
}

function SnapshotSectionHeading({ id, icon, tone, children }) {
  return (
    <h2 id={id} className="mb-4 flex items-center gap-3 text-xl font-semibold text-gray-900 dark:text-white sm:text-2xl">
      <SnapshotIcon name={icon} tone={tone} large />
      {children}
    </h2>
  );
}

function SnapshotNote({ title, children }) {
  return (
    <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm leading-relaxed text-gray-700 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-300">
      <h3 className="font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
      <div className="mt-1 max-w-3xl space-y-1">{children}</div>
    </div>
  );
}

function SnapshotDisclosure({ id, title, subtitle, tone = "blue", children }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className={`mb-4 rounded-2xl border bg-white dark:bg-gray-800 ${tone === "amber" ? "border-amber-200 dark:border-amber-800" : "border-gray-200 dark:border-gray-700"}`}>
      <h2>
        <button type="button" id={`${id}-button`} aria-label={title} aria-describedby={`${id}-subtitle`} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)} className="flex w-full items-center gap-3 rounded-2xl p-4 text-left hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 dark:hover:bg-gray-700 sm:px-6">
          <SnapshotIcon name="info" tone={tone} large />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-gray-900 dark:text-white">{title}</span>
            <span id={`${id}-subtitle`} className="block text-sm font-normal text-gray-700 dark:text-gray-300">{subtitle}</span>
          </span>
          <svg aria-hidden="true" className={`h-4 w-4 shrink-0 ${expanded ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </h2>
      <div id={id} role="region" aria-labelledby={`${id}-button`} hidden={!expanded} className="space-y-4 border-t border-gray-200 p-4 text-sm leading-relaxed text-gray-700 dark:border-gray-700 dark:text-gray-300 sm:p-6">
        {children}
      </div>
    </section>
  );
}

function DisclosureCards({ cards }) {
  return (
    <div data-disclosure-grid className="grid gap-4 lg:grid-cols-2">
      {cards.map(({ title, icon, tone, content }) => (
        <article key={title} className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-900/60 sm:p-5">
          <h3 className="flex items-center gap-2.5 text-base font-semibold text-gray-900 dark:text-gray-100"><SnapshotIcon name={icon} tone={tone} />{title}</h3>
          <div className="mt-3 max-w-prose space-y-2.5">{content}</div>
        </article>
      ))}
    </div>
  );
}

function SnapshotDisclaimer() {
  return (
    <SnapshotDisclosure id="health-disclaimer-content" title="Important Information & Health Disclaimer" subtitle="Understand the applicability and safety limitations of your assessment." tone="amber">
      <DisclosureCards cards={[
        { title: "General applicability", icon: "info", tone: "blue", content: <p>These estimates use population formulas and the information you entered. Use them as a starting reference for general education and fitness. This summary cannot replace professional medical advice or provide an individualized medical or dietary prescription. Seek professional guidance before using these numbers to make significant changes.</p> },
        { title: "Medical considerations", icon: "heart", tone: "rose", content: <p>Consult a qualified healthcare professional before changing your diet, hydration or exercise if you have a medical condition or metabolic disorder, take medication, are pregnant, have dietary or exercise restrictions, or are recovering from injury. This is especially important with heart conditions, kidney disease, diabetes, fluid restrictions or a history of eating disorders.</p> },
        { title: "Exercise safety", icon: "pulse", tone: "amber", content: <p>Stop exercising and seek urgent care for chest pain or pressure, fainting, severe dizziness, unusual severe breathlessness or other concerning symptoms. Seek emergency care directly when needed.</p> },
        { title: "Individual requirements", icon: "target", tone: "purple", content: <p>Needs vary with age, body composition, activity, lifestyle, health and other factors. Use your response and professional guidance to adjust your approach. A qualified healthcare professional or certified trainer can help tailor general references to your needs.</p> },
      ]} />
    </SnapshotDisclosure>
  );
}

const nextStepActionClass = "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500 dark:focus-visible:outline-blue-300";

function SnapshotNextSteps({ goal, service, category, goalId, source, entries, unitSystem, attachmentsEnabled }) {
  const serviceDirectoryHref = enquiryJourneyHref("/#services", { source });
  const categoryHref = service ? enquiryJourneyHref(`/services/category/${service.slug}`, { source, back: "/transformation" }) : serviceDirectoryHref;
  const expertParams = attachmentsEnabled === false
    ? { category, goal: goalId, source, back: "/transformation" }
    : { source, back: "/transformation" };
  const expertHref = enquiryJourneyHref("/expert-connect", expertParams);
  const serviceIcon = service ? (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
      <FontAwesomeIcon icon={CATEGORY_ICONS[service.icon]} className="h-4 w-4" aria-hidden="true" />
    </span>
  ) : <SnapshotIcon name="info" tone="blue" />;

  return (
    <section aria-labelledby="snapshot-next" className="mt-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-6">
      <SnapshotSectionHeading id="snapshot-next" icon="target" tone="blue">Turn Your Insights Into Action</SnapshotSectionHeading>
      <p className="max-w-prose text-sm leading-relaxed text-gray-700 dark:text-gray-300">You&apos;ve understood your starting point. Now explore an approach that works for you.</p>
      <dl className="my-4 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 dark:border-blue-900 dark:bg-blue-950/50">
        <dt className="text-sm font-medium text-blue-800 dark:text-blue-200">Your selected fitness goal</dt>
        <dd className="mt-0.5 font-semibold text-gray-900 dark:text-white">{goal || "No goal selected"}</dd>
      </dl>
      <div data-next-step-cards className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <MeasurementCard title={service?.title || "Find a coaching option"} icon={serviceIcon} footer={
          <Link href={categoryHref} className={nextStepActionClass}>{service ? "Explore This Service" : "Explore Coaching Options"}</Link>
        }>
          {service && <p className="font-semibold text-blue-800 dark:text-blue-300">Suggested for your selected goal</p>}
          <p>{service?.shortDescription || "Browse the available services or discuss your starting point with NutriSculpt."}</p>
          {service && <ul className="list-disc space-y-1 pl-5">{service.areas.slice(0, 3).map(({ title }) => <li key={title}>{title}</li>)}</ul>}
        </MeasurementCard>
        <MeasurementCard title="Let's Discuss Your Fitness Goals" icon={<SnapshotIcon name="chat" tone="purple" />} footer={
          <Link href={expertHref} className={nextStepActionClass} onNavigate={() => {
            offerSnapshotHandoff(attachmentsEnabled === true ? snapshotAttachmentCandidate(entries, unitSystem) : null);
          }}>Connect to an Expert</Link>
        }>
          <p>Not sure where to begin? Connect with NutriSculpt to discuss your starting point and possible next steps.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Discuss your individual goals.</li>
            <li>Explore suitable coaching options.</li>
            <li>Understand possible next steps.</li>
          </ul>
        </MeasurementCard>
      </div>
      <Link href={serviceDirectoryHref} className="mt-2 inline-flex min-h-11 items-center rounded text-sm font-semibold text-blue-800 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300">Explore all NutriSculpt services</Link>
    </section>
  );
}

function IntensityCard({ title, ranges, reserve, maximumPercent, reservePercent, talkTest, tone }) {
  return (
    <MeasurementCard title={title} icon={<SnapshotIcon name="pulse" tone={tone} />}>
      <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
        <p className="font-semibold">Percentage of estimated maximum heart rate</p>
        {ranges && <p className="text-2xl font-semibold tabular-nums">{ranges.min} – {ranges.max} bpm</p>}
        <p>{maximumPercent} Max HR</p>
      </div>
      {reserve && (
        <div className="rounded-xl bg-gray-50 p-3 dark:bg-gray-900/60">
          <p className="font-semibold">Heart Rate Reserve method</p>
          <p className="text-2xl font-semibold tabular-nums">HRR: {reserve.min}–{reserve.max} bpm</p>
          <p>{reservePercent} HRR</p>
        </div>
      )}
      <p><strong>Talk test:</strong> {talkTest}</p>
    </MeasurementCard>
  );
}

function MacroDistribution({ protein, carbs, fat }) {
  const nutrients = [
    { name: "Protein", grams: protein, percent: 25, tile: "bg-rose-50 dark:bg-rose-950/40", segment: "bg-rose-700 text-white" },
    { name: "Carbohydrates", grams: carbs, percent: 45, tile: "bg-blue-50 dark:bg-blue-950/40", segment: "bg-blue-700 text-white" },
    { name: "Fat", grams: fat, percent: 30, tile: "bg-amber-50 dark:bg-amber-950/40", segment: "bg-amber-300 text-gray-950" },
  ];
  return (
    <>
      <dl className="flex flex-wrap gap-2 sm:gap-3">
        {nutrients.map(({ name, grams, percent, tile }) => (
          <div key={name} className={`max-w-full flex-1 basis-1/4 rounded-xl p-2 text-center sm:p-3 ${tile}`}>
            <dt className="break-words text-xs font-semibold sm:text-sm">{name}</dt>
            <dd className="break-words text-xl font-semibold tabular-nums text-gray-900 dark:text-white sm:text-2xl">{grams}g</dd>
            <dd className="text-xs">{percent}% of energy</dd>
          </div>
        ))}
      </dl>
      <div role="img" aria-label="Illustrative macronutrient proportions: Protein 25%, Carbohydrates 45%, Fat 30%." title="Illustrative macronutrient proportions" className="flex min-h-7 overflow-hidden rounded-lg text-xs font-semibold">
        {nutrients.map(({ name, percent, segment }) => (
          <span key={name} aria-hidden="true" className={`flex shrink-0 items-center justify-center ${segment}`} style={{ width: `${percent}%` }}>{percent}%</span>
        ))}
      </div>
    </>
  );
}

function OptionalDetailCard({ id, title, description, icon, iconClassName, expanded, onToggle, status, children }) {
  return (
    <div className={`rounded-xl border bg-white shadow-sm transition-colors dark:bg-gray-800 ${expanded ? "border-blue-300 dark:border-blue-700" : "border-gray-200 dark:border-gray-700"}`}>
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={id}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-description${status ? ` ${id}-status` : ""}`}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-4 py-3.5 text-left transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 dark:hover:bg-gray-700/60 dark:focus-visible:outline-blue-400 sm:gap-4 sm:px-5"
        >
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconClassName}`}>
            <svg aria-hidden="true" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              {icon}
            </svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span id={`${id}-title`} className="text-base font-semibold leading-snug text-gray-900 dark:text-white">{title}</span>
              {status && (
                <span id={`${id}-status`} className={`rounded-full px-2 py-0.5 text-xs font-medium ${status === "Answered" ? "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200" : "bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200"}`}>
                  {status}
                </span>
              )}
            </span>
            <span id={`${id}-description`} className="mt-0.5 block text-sm leading-snug text-gray-600 dark:text-gray-300">{description}</span>
          </span>
          <svg aria-hidden="true" className={`h-5 w-5 shrink-0 text-gray-600 transition-transform motion-reduce:transition-none dark:text-gray-300 ${expanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h3>
      <div id={id} hidden={!expanded} className="space-y-4 border-t border-gray-200 px-4 py-4 dark:border-gray-700 sm:px-5">
        {expanded && children}
      </div>
    </div>
  );
}

function TransformationForm() {
  // Canonical internal units (source of truth): weight → kg, height → cm, waist → cm.
  // null means blank / not yet provided. These persist across unit toggles so
  // physical quantities never drift through repeated display conversions.
  const [canonical, setCanonical] = useState({
    weightKg: null,
    heightCm: null,
    waistCm: null,
  });
  const [unitSystem, setUnitSystem] = useState("metric");
  const [hydrationLifeStage, setHydrationLifeStage] = useState("");
  const [medicalRestriction, setMedicalRestriction] = useState("");
  const hydrationMedicalRestriction = medicalRestriction === "yes";
  const showHydrationNumerical = medicalRestriction === "no";
  const [activityReportingMode, setActivityReportingMode] = useState("estimate");
  const [detailedModerate, setDetailedModerate] = useState("");
  const [detailedVigorous, setDetailedVigorous] = useState("");
  const [restingHR, setRestingHR] = useState("");
  const [waistGroupOpen, setWaistGroupOpen] = useState(false);
  const [restingHRGroupOpen, setRestingHRGroupOpen] = useState(false);
  const [hydrationGroupOpen, setHydrationGroupOpen] = useState(false);

  // Categorical / non-measurement form fields (unchanged semantics).
  const [form, setForm] = useState({
    gender: "",
    age: "",
    palCategory: "",
    primaryGoal: "",
    aerobicActivity: "",
    aerobicIntensity: "",
    strengthFrequency: "",
    healthConsiderations: "",
  });

  // Raw imperial height display strings (feet / inches are two separate inputs).
  const [heightFt, setHeightFt] = useState("");
  const [heightIn, setHeightIn] = useState("");

  const [submitted, setSubmitted] = useState(false);
  const startOverDialog = useRef(null);
  const pendingFocus = useRef(null);

  useEffect(() => {
    if (pendingFocus.current) {
      focusFormTarget(pendingFocus.current);
      pendingFocus.current = null;
    }
  }, [submitted]);

  const reopenOptionalCard = (setOpen, fieldId) => {
    clearSnapshotHandoff();
    pendingFocus.current = fieldId;
    setOpen(true);
    setSubmitted(false);
  };

  useEffect(() => {
    if (unitSystem !== "imperial" || canonical.heightCm == null) return;
    const { ft, inches } = cmToFeetInches(canonical.heightCm);
    const displayInches = round1(inches);
    const carryFoot = displayInches === 12;
    setHeightFt((prev) => (prev === "" ? String(ft + Number(carryFoot)) : prev));
    setHeightIn((prev) => (prev === "" ? String(carryFoot ? 0 : displayInches) : prev));
  }, [unitSystem, canonical.heightCm]);
  const [attempt, setAttempt] = useState(0);
  const [invalidFields, setInvalidFields] = useState([]);
  // A partially typed number (for example a lone minus) also has value "".
  // Keep that distinct from intentionally skipping an optional field.
  const [incomplete, setIncomplete] = useState({});
  const checkOptionalNumber = (event) => {
    const { optionalNumber: key } = event.target.dataset;
    if (!key) return;
    const bad = event.target.validity.badInput;
    setIncomplete((current) => Boolean(current[key]) === bad ? current : { ...current, [key]: bad });
  };
  const [selectedServiceCategory, setSelectedServiceCategory] = useState("");

  const searchParams = useSearchParams();
  const resolvedSource = enquirySourceFromLink(searchParams.getAll("source"), ENQUIRY_ENTRY_POINTS.snapshot);
  const hasCalculatorReferral = isCalculatorEnquirySource(resolvedSource);
  const router = useRouter();
  const attachmentsEnabled = useSnapshotAttachmentAvailability(true);

  // Restore a completed Transformation snapshot from session storage on mount.
  // Runs only on the client, so SSR/initial render stays a blank form with no
  // hydration mismatch. Corrupted or stale storage is safely ignored.
  //
  // The current comprehensive snapshot uses adult reference methods and is
  // designed for ages 20 and above. A restored session with age below 20 must
  // not display an adult snapshot: clear it and return to the input state.
  // Legacy v1 payloads (pre-EER activity model) are never reinterpreted; they
  // are cleared on init/reset.
  useEffect(() => {
    clearLegacyTransformationSession();
    const stored = readTransformationSession();
    if (!stored) return;
    const { unitSystem, inputs } = stored;
    const restoredAge = parseFloat(inputs.age);
    if (!Number.isFinite(restoredAge) || restoredAge < 20) {
      clearTransformationSession();
      return;
    }
    setUnitSystem(unitSystem);
    setCanonical({
      weightKg: inputs.weightKg,
      heightCm: inputs.heightCm,
      waistCm: inputs.waistCm,
    });
    setForm((f) => ({
      ...f,
      age: inputs.age,
      gender: inputs.gender,
      palCategory: inputs.activity,
      primaryGoal: inputs.primaryGoal,
      aerobicActivity: inputs.aerobicActivity,
      aerobicIntensity: inputs.aerobicIntensity,
      strengthFrequency: inputs.strengthFrequency,
      healthConsiderations: inputs.healthConsiderations ?? "",
    }));
    setSelectedServiceCategory(
      GOAL_TO_SERVICE_MAP[inputs.primaryGoal] || "not-sure"
    );
    setSubmitted(true);
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    // Pregnancy/breastfeeding is female-specific. When the equation-specific
    // sex is switched to male, clear any incompatible life-stage selection so
    // associated hydration results are not silently carried over.
    if (name === "gender" && value === "male") {
      setHydrationLifeStage("");
    }
  };

  // ---------------------------------------------------------------------------
  // Measurement handlers: update canonical value from the current display unit.
  // ---------------------------------------------------------------------------

  const handleWeightChange = (value) => {
    const num = parseFloat(value);
    if (value === "" || !Number.isFinite(num) || num < 0) {
      setCanonical((p) => ({ ...p, weightKg: null }));
      return;
    }
    const kg = unitSystem === "metric" ? num : lbToKgExact(num);
    setCanonical((p) => ({ ...p, weightKg: kg }));
  };

  const handleHeightChange = (value) => {
    // Metric height input (cm).
    setHeightFt("");
    setHeightIn("");
    const num = parseFloat(value);
    if (value === "" || !Number.isFinite(num) || num <= 0) {
      setCanonical((p) => ({ ...p, heightCm: null }));
      return;
    }
    setCanonical((p) => ({ ...p, heightCm: num }));
  };

  const handleHeightFtChange = (value) => {
    setHeightFt(value);
    const ft = parseFloat(value);
    const inVal = parseFloat(heightIn);
    if (value === "" || heightIn === "" || !Number.isFinite(ft) || !Number.isFinite(inVal) || !Number.isInteger(ft) || ft < 0) {
      setCanonical((p) => ({ ...p, heightCm: null }));
      return;
    }
    setCanonical((p) => ({ ...p, heightCm: feetInchesToCm(ft, inVal) }));
  };

  const handleHeightInChange = (value) => {
    setHeightIn(value);
    const ft = parseFloat(heightFt);
    const inVal = parseFloat(value);
    if (heightFt === "" || value === "" || !Number.isFinite(ft) || !Number.isFinite(inVal) || inVal < 0 || inVal >= 12) {
      setCanonical((p) => ({ ...p, heightCm: null }));
      return;
    }
    setCanonical((p) => ({ ...p, heightCm: feetInchesToCm(ft, inVal) }));
  };

  const handleWaistChange = (value) => {
    const num = parseFloat(value);
    if (value === "" || !Number.isFinite(num)) {
      setCanonical((p) => ({ ...p, waistCm: null }));
      return;
    }
    const cm = unitSystem === "metric" ? num : inToCm(num);
    setCanonical((p) => ({ ...p, waistCm: cm }));
  };

  // ---------------------------------------------------------------------------
  // Unit system toggle: canonical values persist, only the display unit changes.
  // No conversion of an already-rounded display value, so no rounding drift.
  // ---------------------------------------------------------------------------

  const saveSnapshot = (displayUnit) => {
    saveTransformationSession(createTransformationSessionPayload({ unitSystem: displayUnit, canonical, form }));
  };

  const handleUnitChange = (newSystem) => {
    if (newSystem === unitSystem) return;
    setUnitSystem(newSystem);
    if (submitted) saveSnapshot(newSystem);
  };

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  // ---------------------------------------------------------------------------
  // Derived display representations (computed from canonical at render time).
  // ---------------------------------------------------------------------------

  const weightDisplay =
    canonical.weightKg == null
      ? ""
      : unitSystem === "metric"
        ? String(round1(canonical.weightKg))
        : String(round1(kgToLbExact(canonical.weightKg)));

  const waistDisplay =
    canonical.waistCm == null
      ? ""
      : unitSystem === "metric"
        ? String(round1(canonical.waistCm))
        : String(round1(cmToIn(canonical.waistCm)));

  const heightMetricDisplay = canonical.heightCm == null ? "" : String(round1(canonical.heightCm));

  // ---------------------------------------------------------------------------
  // Validation foundation: operates on canonical values plus active unit.
  // ---------------------------------------------------------------------------

  const validateForm = () => {
    const newErrors = {};

    const ageVal = parseFloat(form.age);
    if (!form.age || !Number.isFinite(ageVal) || ageVal < 20) {
      newErrors.age =
        "The current comprehensive snapshot uses adult reference methods and is designed for ages 20 and above.";
    } else if (ageVal > 120 || !Number.isInteger(ageVal)) {
      newErrors.age = "Enter your age in whole years, from 20 to 120.";
    }

    if (!form.gender) {
      newErrors.gender = "Please select the equation input needed for this estimate.";
    }

    const weightKg = canonical.weightKg;
    if (weightKg == null) {
      newErrors.weight = unitSystem === "metric"
        ? "Please enter a valid weight (kg)"
        : "Please enter a valid weight (lb)";
    } else if (weightKg < MIN_WEIGHT_KG || weightKg > MAX_WEIGHT_KG) {
      newErrors.weight = unitSystem === "metric"
        ? "Please enter a valid weight (20-300 kg)"
        : "Please enter a valid weight (approx. 44-661 lb)";
    }

    const heightCm = canonical.heightCm;
    if (unitSystem === "metric") {
      if (heightCm == null) {
        newErrors.height = "Please enter a valid height (cm)";
      } else if (heightCm < 50 || heightCm > 250) {
        newErrors.height = "Please enter a valid height (50-250 cm)";
      }
    } else {
      const ftVal = parseFloat(heightFt);
      const inVal = parseFloat(heightIn);
      if (heightFt === "" || heightIn === "") {
        newErrors.height = "Please enter both feet and inches";
      } else if (
        !Number.isInteger(ftVal) ||
        !Number.isFinite(inVal) ||
        ftVal < 0 ||
        inVal < 0 ||
        !Number.isInteger(inVal * 10) ||
        inVal >= 12
      ) {
        newErrors.height = "Use whole feet and 0–11.9 inches, with at most one decimal place.";
      } else if (heightCm == null || heightCm < 50 || heightCm > 250) {
        newErrors.height =
          "Please enter a valid height (50-250 cm / approx. 1'8\"-8'2\")";
      }
    }

    const waistCm = canonical.waistCm;
    if (incomplete.waist) {
      newErrors.waist = "Enter a waist measurement or leave this field blank.";
    } else if (waistCm != null) {
      if (waistCm <= 0) {
        newErrors.waist = "Please enter a valid waist circumference";
      } else if (unitSystem === "metric" && (waistCm < 40 || waistCm > 200)) {
        newErrors.waist = "Please enter a valid waist (40-200 cm)";
      } else if (unitSystem === "imperial" && (waistCm < 40 || waistCm > 200)) {
        // Canonical is cm; express the metric bounds in inches for the message.
        newErrors.waist = "Please enter a valid waist (approx. 16-79 in)";
      }
    }

    if (!ADULT_PAL_CATEGORIES.some((c) => c.id === form.palCategory)) {
      newErrors.palCategory = "Please select your physical activity category.";
    }

    // Preserve the native number limits even when a disclosure is collapsed.
    if (incomplete.resting || (restingHR !== "" && (!Number.isInteger(Number(restingHR)) ||
        Number(restingHR) < RESTING_HR_MIN || Number(restingHR) > RESTING_HR_MAX))) {
      newErrors.resting = "Enter a whole number from 30 to 220, or leave resting heart rate blank.";
    }
    if (activityReportingMode === "detailed") {
      for (const [key, value] of [["moderate", detailedModerate], ["vigorous", detailedVigorous]]) {
        if (incomplete[key] || (value !== "" && (!Number.isInteger(Number(value)) || Number(value) < 0))) {
          newErrors[key] = "Enter whole minutes, starting at 0, or leave this field blank.";
        }
      }
    }
    return newErrors;
  };

  const currentErrors = invalidFields.length ? validateForm() : {};
  const errors = Object.fromEntries(invalidFields.map((key) => [key, currentErrors[key]]));
  const errorFields = [
    ["gender", "transformation-gender-male", "Sex used by equation"],
    ["age", "transformation-age", "Age in years"],
    ["height", unitSystem === "metric" ? "transformation-height" :
      heightFt && Number.isInteger(Number(heightFt)) && Number(heightFt) >= 0
        ? "transformation-height-in" : "transformation-height-ft", "Height"],
    ["weight", "transformation-weight", "Weight"],
    ["palCategory", "transformation-pal", "Physical activity level"],
    ["moderate", "transformation-detailed-moderate", "Moderate activity minutes"],
    ["vigorous", "transformation-detailed-vigorous", "Vigorous activity minutes"],
    ["waist", "transformation-waist", "Waist circumference"],
    ["resting", "transformation-resting-hr", "Resting heart rate"],
  ];
  const revealField = (key) => {
    if (key === "waist") setWaistGroupOpen(true);
    if (key === "resting") setRestingHRGroupOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const invalid = Object.keys(validateForm());
    setInvalidFields(invalid);
    if (invalid.length) {
      invalid.forEach(revealField);
      setAttempt((count) => count + 1);
    } else {
      const suggestedCategory = GOAL_TO_SERVICE_MAP[form.primaryGoal] || "not-sure";
      setSelectedServiceCategory(suggestedCategory);
      saveSnapshot(unitSystem);
      pendingFocus.current = "transformation-snapshot-title";
      setSubmitted(true);
    }
  };

  const handleAdjustInputs = () => {
    clearSnapshotHandoff();
    clearTransformationSession();
    clearLegacyTransformationSession();
    setInvalidFields([]);
    setAttempt(0);
    pendingFocus.current = "transformation-form-title";
    setSubmitted(false);
  };

  // Start Over clears the Transformation assessment only. It preserves the
  // user's theme and measurement-system preference, and never touches
  // unrelated sessionStorage / localStorage keys or external records.
  const handleStartOver = () => {
    clearSnapshotHandoff();
    startOverDialog.current?.close();
    clearTransformationSession();
    pendingFocus.current = "transformation-form-title";
    setSubmitted(false);
    setInvalidFields([]);
    setAttempt(0);
    setIncomplete({});
    setSelectedServiceCategory("");
    setCanonical({ weightKg: null, heightCm: null, waistCm: null });
    setHeightFt("");
    setHeightIn("");
    setForm({
      gender: "",
      age: "",
      palCategory: "",
      primaryGoal: "",
      aerobicActivity: "",
      aerobicIntensity: "",
      strengthFrequency: "",
      healthConsiderations: "",
    });
    setActivityReportingMode("estimate");
    setDetailedModerate("");
    setDetailedVigorous("");
    setHydrationLifeStage("");
    setMedicalRestriction("");
    setRestingHR("");
    setWaistGroupOpen(false);
    setRestingHRGroupOpen(false);
    setHydrationGroupOpen(false);
  };

  // Physical Activity Level (PAL) categories — shared 2023 DRI adult model.
  const PAL_LEVELS = ADULT_PAL_CATEGORIES;

  const GOAL_OPTIONS = [
    { value: "strength", label: "Build strength and general fitness" },
    { value: "health", label: "Improve health-focused fitness" },
    { value: "function", label: "Move better and improve daily function" },
    { value: "athletic", label: "Improve athletic conditioning" },
    { value: "independent", label: "Learn to train independently" },
    { value: "unsure", label: "Not sure yet" },
  ];

  const AEROBIC_DURATION_OPTIONS = [
    { value: "none", label: "None" },
    { value: "lt75", label: "Less than 75 minutes" },
    { value: "75_149", label: "75–149 minutes" },
    { value: "150_299", label: "150–299 minutes" },
    { value: "gte300", label: "300 minutes or more" },
    { value: "unsure", label: "Not sure" },
  ];

  const AEROBIC_INTENSITY_OPTIONS = [
    { value: "moderate", label: "Mostly moderate" },
    { value: "vigorous", label: "Mostly vigorous" },
    { value: "mixed", label: "A mixture" },
    { value: "unsure", label: "Not sure" },
  ];

  const STRENGTH_FREQUENCY_OPTIONS = [
    { value: "0", label: "0 days" },
    { value: "1", label: "1 day" },
    { value: "2", label: "2 days" },
    { value: "3_4", label: "3–4 days" },
    { value: "5_plus", label: "5 or more days" },
    { value: "unsure", label: "Not sure" },
  ];

  const HEALTH_CONSIDERATIONS_OPTIONS = [
    { value: "yes", label: "Yes" },
    { value: "no", label: "No" },
    { value: "prefer_not", label: "Prefer not to say" },
  ];

  // ---------------------------------------------------------------------------
  // Canonical payload fed into the existing calculation logic (single path).
  // ---------------------------------------------------------------------------

  const weightKg = canonical.weightKg;
  const heightCm = canonical.heightCm;
  const waistCm = canonical.waistCm;
  const ageNum = parseFloat(form.age);

  const bmi = calculateBMI(weightKg, heightCm);
  const referenceWeight = bmiHealthyRange(heightCm);
  const referenceWeightUnit = unitSystem === "imperial" ? "lb" : "kg";
  const referenceWeightRange = referenceWeight
    ? `${referenceWeight.min[referenceWeightUnit].toFixed(1)} – ${referenceWeight.max[referenceWeightUnit].toFixed(1)}`
    : null;
  const hasGender = form.gender === "male" || form.gender === "female";
  const hasValidPal = ADULT_PAL_CATEGORIES.some((c) => c.id === form.palCategory);

  const showLifeStageQuestion = form.gender === "female";
  const isPregnantOrBreastfeeding =
    hydrationLifeStage === "pregnant" ||
    hydrationLifeStage === "breastfeeding" ||
    hydrationLifeStage === "both";
  const needsNutritionConfirmation =
    showLifeStageQuestion && hydrationLifeStage !== "neither" && !isPregnantOrBreastfeeding;

  // Maintenance energy via the shared 2023 DRI adult Estimated Energy
  // Requirement (EER). Life-stage confirmation is in memory, so an applicable
  // restored assessment needs a fresh eligible response before calculation.
  const eer = hasGender && ageNum && heightCm && weightKg && hasValidPal &&
    !isPregnantOrBreastfeeding && !needsNutritionConfirmation
    ? calculateAdultEER({
        age: ageNum,
        sex: form.gender,
        weightKg,
        heightCm,
        palCategory: form.palCategory,
      })
    : null;
  const maintenanceCalories = eer ? Math.round(eer) : 0;
  // Illustrative Balanced 25/45/30 split via the shared macro helper. The
  // full-precision EER is the calculation input; grams are rounded only for
  // display, matching the standalone Macro calculator's use of calculateMacros.
  // Sharing EER as the input also applies its eligibility gate to the macros.
  const macroBreakdown = eer
    ? calculateMacros(eer, { protein: 25, carbs: 45, fat: 30 })
    : null;
  const protein = macroBreakdown ? macroBreakdown.protein.grams : 0;
  const carbs = macroBreakdown ? macroBreakdown.carbs.grams : 0;
  const fat = macroBreakdown ? macroBreakdown.fat.grams : 0;

  const predictedMaxHR = hasGender && ageNum
    ? predictMaxHR({ methodId: "tanaka", age: ageNum, sex: form.gender })
    : null;
  const isHydrationEligibleAdult = (form.gender === "male" || form.gender === "female") && Number.isFinite(ageNum) && ageNum >= 19;
  // The male hydration reference does not use the life-stage question.
  const effectiveLifeStage = showLifeStageQuestion ? hydrationLifeStage : "neither";
  const hydrationWeightBasedLiters = (showHydrationNumerical && isHydrationEligibleAdult && effectiveLifeStage === "neither")
    ? weightBasedDailyLiters(weightKg)
    : null;

  let hydrationPopulationLiters = null;
  if (showHydrationNumerical && isHydrationEligibleAdult) {
    if (effectiveLifeStage === "neither") {
      const ref = waterReferenceFor({ sex: form.gender });
      hydrationPopulationLiters = ref ? ref.total : null;
    } else if (effectiveLifeStage === "pregnant" || effectiveLifeStage === "breastfeeding") {
      const ref = waterReferenceFor({
        sex: form.gender,
        pregnant: effectiveLifeStage === "pregnant",
        breastfeeding: effectiveLifeStage === "breastfeeding",
      });
      hydrationPopulationLiters = ref ? ref.total : null;
    }
  }
  const waterReferenceUnitPerDay = unitSystem === "metric" ? "L/day" : "US fl oz/day";
  const waterEstimateValue = hydrationWeightBasedLiters == null ? null : unitSystem === "metric"
    ? hydrationWeightBasedLiters.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : literToFlOzHydration(hydrationWeightBasedLiters).toFixed(1);
  const waterPopulationValue = hydrationPopulationLiters == null ? null : unitSystem === "metric"
    ? hydrationPopulationLiters.toFixed(1)
    : literToFlOzHydration(hydrationPopulationLiters).toFixed(1);
  const formatWaterReference = (liters, precision) => unitSystem === "metric"
    ? `${liters.toFixed(precision)} L`
    : `${literToFlOzHydration(liters).toFixed(1)} fl oz`;
  const percentMaxRanges = predictedMaxHR
    ? calculatePercentMaxRanges(predictedMaxHR)
    : null;

  const restingHRNum = restingHR === "" ? null : parseFloat(restingHR);
  const hrrRanges = (predictedMaxHR && Number.isInteger(restingHRNum) && restingHRNum >= RESTING_HR_MIN && restingHRNum <= RESTING_HR_MAX && restingHRNum < predictedMaxHR)
    ? calculateHrrRanges(predictedMaxHR, restingHRNum)
    : null;

  const detailedModerateNum = detailedModerate === "" ? null : parseFloat(detailedModerate);
  const detailedVigorousNum = detailedVigorous === "" ? null : parseFloat(detailedVigorous);
  const moderateEquivalent = (Number.isFinite(detailedModerateNum) && detailedModerateNum >= 0 &&
    Number.isFinite(detailedVigorousNum) && detailedVigorousNum >= 0)
    ? detailedModerateNum + 2 * detailedVigorousNum
    : null;

  let activityGuidance = null;
  if (moderateEquivalent != null) {
    if (moderateEquivalent < 150) {
      activityGuidance = "Below the general adult aerobic activity reference (150–300 min moderate-equivalent per week).";
    } else if (moderateEquivalent <= 300) {
      activityGuidance = "Within the general adult aerobic activity reference (150–300 min moderate-equivalent per week).";
    } else {
      activityGuidance = "Above the general adult aerobic activity reference (150–300 min moderate-equivalent per week).";
    }
  }

  const waistToHeightRatioRaw = waistCm && heightCm ? waistCm / heightCm : null;
  const waistToHeightRatio = waistToHeightRatioRaw != null
    ? waistToHeightRatioRaw.toFixed(2)
    : null;

  const moderateHRRange = percentMaxRanges
    ? {
        min: percentMaxRanges.moderate.min,
        max: percentMaxRanges.moderate.max,
      }
    : null;
  const vigorousHRRange = percentMaxRanges
    ? {
        min: percentMaxRanges.vigorous.min,
        max: percentMaxRanges.vigorous.max,
      }
    : null;

  const getAerobicComparison = () => {
    const { aerobicActivity, aerobicIntensity, age } = form;
    if (!aerobicActivity || aerobicActivity === "unsure" || !age) {
      return { text: "Your answers don't provide enough detail for a reliable comparison.", type: "neutral" };
    }
    if (aerobicActivity === "none") {
      return { text: "Your reported activity may be below the general adult recommendation.", type: "below" };
    }
    if (aerobicIntensity === "moderate" || aerobicIntensity === "vigorous") {
      if (aerobicActivity === "lt75") {
        return { text: "Your reported activity may be below the general adult recommendation.", type: "below" };
      }
      if (aerobicActivity === "75_149") {
        if (aerobicIntensity === "vigorous") {
          return { text: "Your reported activity range meets the minimum general adult vigorous recommendation.", type: "meets" };
        }
        return { text: "Your reported activity may be below the general adult recommendation.", type: "below" };
      }
      if (aerobicActivity === "150_299") {
        return { text: "Your reported activity range is consistent with the general adult aerobic activity recommendation.", type: "meets" };
      }
      if (aerobicActivity === "gte300") {
        return { text: "Your reported activity range exceeds the minimum general adult aerobic activity recommendation.", type: "exceeds" };
      }
    }
    if (aerobicIntensity === "mixed" || aerobicIntensity === "unsure") {
      return { text: "Without knowing the intensity breakdown, a precise comparison isn't possible.", type: "neutral" };
    }
    return { text: "Your answers don't provide enough detail for a reliable comparison.", type: "neutral" };
  };

  const getStrengthComparison = () => {
    const { strengthFrequency } = form;
    if (!strengthFrequency || strengthFrequency === "unsure") {
      return { text: "Your answers don't provide enough detail for a reliable comparison.", type: "neutral" };
    }
    if (strengthFrequency === "0" || strengthFrequency === "1") {
      return { text: "General guidance suggests muscle-strengthening activities on at least two days per week.", type: "below" };
    }
    if (strengthFrequency === "2" || strengthFrequency === "3_4" || strengthFrequency === "5_plus") {
      return { text: "Your reported frequency is consistent with the general recommendation of at least two days per week.", type: "meets" };
    }
    return { text: "Your answers don't provide enough detail for a reliable comparison.", type: "neutral" };
  };

  const aerobicComparison = getAerobicComparison();
  const needsIntensityBreakdown = form.aerobicIntensity === "mixed" && form.aerobicActivity &&
    form.aerobicActivity !== "unsure" && aerobicComparison.type === "neutral";
  const strengthComparison = getStrengthComparison();

  const refineActivity = () => reopenOptionalCard(
    () => setActivityReportingMode("detailed"), "transformation-detailed-moderate",
  );

  const incompleteDetailedActivity = activityReportingMode === "detailed" && moderateEquivalent == null;
  const observations = [
    needsIntensityBreakdown && activityReportingMode === "estimate"
      ? { title: "Aerobic activity breakdown", text: "A detailed breakdown of moderate and vigorous activity would allow a more precise guideline comparison.", icon: "pulse", action: refineActivity, label: "Refine activity information" }
      : { title: "Aerobic activity", text: activityReportingMode === "detailed"
          ? activityGuidance || "Enter both moderate and vigorous minutes to compare your activity with general guidelines."
          : aerobicComparison.type === "meets"
            ? "Your reported aerobic activity volume is consistent with the general adult guideline range. This comparison uses your approximate report."
            : aerobicComparison.text,
          icon: "pulse", action: incompleteDetailedActivity ? refineActivity : undefined, label: "Refine activity information" },
    { title: "Strength-training frequency", text: `${strengthComparison.text} Frequency alone cannot establish whether all guideline requirements are met.`, icon: "strength" },
    !waistToHeightRatio && !isPregnantOrBreastfeeding
      ? { title: "Optional waist measurement", text: "A waist measurement allows a waist-to-height ratio estimate.", icon: "info", action: () => reopenOptionalCard(setWaistGroupOpen, "transformation-waist"), label: "Open waist measurement" }
      : null,
  ].filter(Boolean);

  const suggestedService = SERVICE_CATEGORIES.find(({ slug }) => slug === selectedServiceCategory);
  const suggestedServiceName = ENQUIRY_SERVICE_OPTIONS.find(({ value }) => value === selectedServiceCategory)?.label;
  const selectedGoal = GOAL_LABELS[form.primaryGoal];

  const bmiClassification = bmi ? classifyBMI(bmi, ageNum >= 20) : null;
  const bmiCategory = bmiClassification
    ? (bmiClassification.obesityClass ? bmiClassification.obesityClass.label : bmiClassification.label)
    : null;

  const getWaistToHeightInterpretation = () => {
    if (!waistToHeightRatioRaw) return null;
    if (!bmi || !form.age || form.age < 20)
      return { category: null, note: "Not interpreted for ages below 20 or when BMI is unavailable." };
    if (bmi >= 35) return { category: null, bmiNote: true };
    if (waistToHeightRatioRaw >= 0.60) return { category: "High central adiposity" };
    if (waistToHeightRatioRaw >= 0.50) return { category: "Increased central adiposity" };
    if (waistToHeightRatioRaw >= 0.40) return { category: "Healthy central adiposity" };
    return { category: null, note: "Below the commonly referenced 0.40 central-adiposity reference point." };
  };

  const waistInterpretation = getWaistToHeightInterpretation();

  const waistValid =
    waistCm != null && waistCm >= 40 && waistCm <= 200;
  const restingHRValid = hrrRanges != null;
  const hydrationAnswered =
    medicalRestriction !== "" && (!showLifeStageQuestion || hydrationLifeStage !== "");
  const aerobicDurationLabel = form.aerobicActivity === "none" ? "0" : AEROBIC_DURATION_OPTIONS.find(({ value }) => value === form.aerobicActivity)?.label.replace(" minutes", "");
  const aerobicIntensityLabel = AEROBIC_INTENSITY_OPTIONS.find(({ value }) => value === form.aerobicIntensity)?.label;
  const strengthFrequencyLabel = STRENGTH_FREQUENCY_OPTIONS.find(({ value }) => value === form.strengthFrequency)?.label.replace(/ days?/g, "");
  const maintenanceValue = maintenanceCalories > 0 ? maintenanceCalories.toLocaleString("en-US") : null;
  const bmiValue = bmi > 0 ? bmi.toFixed(1) : null;
  const exportRange = (range, percentage, method) => range ? `${range.min}–${range.max} bpm (${percentage} ${method})` : "";
  const exportEntries = submitted ? snapshotExportEntries({
    goal: selectedGoal,
    bmi: bmiValue && `${bmiValue} kg/m²`,
    bmiCategory,
    referenceWeight: referenceWeightRange && `${referenceWeightRange} ${referenceWeightUnit}`,
    waistRatio: waistToHeightRatio,
    waistNote: [
      waistInterpretation?.category && `${waistInterpretation.category}.`,
      waistInterpretation?.note,
      "NICE classifications apply to adults with a BMI below 35 and are intended for screening.",
    ].filter(Boolean).join(" "),
    limitedBody: isPregnantOrBreastfeeding,
    aerobic: activityReportingMode === "detailed"
      ? moderateEquivalent != null && `${moderateEquivalent.toLocaleString("en-US")} moderate-equivalent min/week`
      : aerobicDurationLabel && form.aerobicActivity !== "unsure" && `${aerobicDurationLabel} minutes/week`,
    aerobicNote: activityReportingMode === "detailed"
      ? [activityGuidance, moderateEquivalent > 300 && "The 300-minute marker is a guideline reference, not a safety limit."].filter(Boolean).join(" ")
      : [aerobicIntensityLabel && `Reported intensity: ${aerobicIntensityLabel}.`, aerobicComparison.text].filter(Boolean).join(" "),
    equivalent: activityReportingMode === "detailed" ? moderateEquivalent : null,
    strength: strengthFrequencyLabel && form.strengthFrequency !== "unsure" && `${strengthFrequencyLabel} days/week`,
    strengthNote: strengthComparison.text,
    energy: maintenanceValue && `${maintenanceValue} kcal/day`,
    macros: macroBreakdown && { protein, carbs, fat },
    waterEstimate: waterEstimateValue && `${waterEstimateValue} ${waterReferenceUnitPerDay}`,
    waterReference: waterPopulationValue && `${waterPopulationValue} ${waterReferenceUnitPerDay}`,
    shareWater: effectiveLifeStage === "neither" && waterPopulationValue && `${waterPopulationValue} ${waterReferenceUnitPerDay}`,
    nutritionUnavailable: !waterPopulationValue || !maintenanceValue,
    needsNutritionConfirmation,
    maximum: predictedMaxHR && `${predictedMaxHR} bpm`,
    moderate: [exportRange(percentMaxRanges?.moderate, "65–75%", "Max HR"), exportRange(hrrRanges?.moderate, "40–59%", "HRR")].filter(Boolean).join("\n"),
    vigorous: [exportRange(percentMaxRanges?.vigorous, "76–96%", "Max HR"), exportRange(hrrRanges?.vigorous, "60–89%", "HRR")].filter(Boolean).join("\n"),
    observations,
    service: suggestedServiceName,
  }) : null;
  const imperialHeight = submitted && unitSystem === "imperial" ? cmToFeetInches(heightCm) : null;
  const exportRaw = {
    age: `${ageNum} years`,
    sex: form.gender === "female" ? "Female" : "Male",
    height: imperialHeight ? `${imperialHeight.ft} ft ${round1(imperialHeight.inches)} in` : `${heightMetricDisplay} cm`,
    weight: `${weightDisplay} ${referenceWeightUnit}`,
    waist: waistValid ? `${waistDisplay} ${unitSystem === "imperial" ? "in" : "cm"}` : null,
    resting: restingHRValid ? `${restingHRNum} bpm` : null,
    minutes: activityReportingMode === "detailed" && moderateEquivalent != null
      ? `Moderate: ${detailedModerateNum} min/week; vigorous: ${detailedVigorousNum} min/week`
      : null,
  };

  return (
    <>
      {hasCalculatorReferral && (
        <button
          onClick={handleBack}
          className="inline-flex items-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 dark:border-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          aria-label="Back to previous page"
        >
          <span className="mr-2">←</span> Back
        </button>
      )}

      {!submitted ? (
        <div className="mx-auto max-w-4xl px-4 py-10 [overflow-wrap:anywhere]">
          <div className="mb-6 text-center">
            {hasCalculatorReferral && (
              <button
                onClick={handleBack}
                className="inline-flex items-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 dark:border-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                aria-label="Back to previous page"
              >
                <span className="mr-2">←</span> Back
              </button>
            )}
            <h1 id="transformation-form-title" tabIndex={-1} className="text-3xl font-bold text-gray-900 dark:text-white mb-2 focus:outline-none">
              Start Your Transformation
            </h1>
            <p className="mb-4 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
              Discover your fitness-related measurements and explore your next steps.
            </p>
            <MeasurementSystemToggle unitSystem={unitSystem} onChange={handleUnitChange} />
          </div>
          <form noValidate onInput={checkOptionalNumber} onSubmit={handleSubmit} className={`${numericInputs.scope} space-y-6 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700`}>
            <FormErrors id="assessment-errors" attempt={attempt} errors={errors} fields={errorFields} onReveal={revealField} />
          <div className="space-y-4">
            <div className="border-b border-gray-200 pb-3 dark:border-gray-700">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Your Basic Details</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                Enter a few basic details to explore your estimated fitness-related metrics.
              </p>
            </div>

            <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2">
              <div className="min-w-0 space-y-6">
                <fieldset className="min-w-0">
                  <legend id="equation-label" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Sex Used by Equation
                  </legend>
                  <p id="equation-help" className="mt-1 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                    Used to select the applicable coefficients in published equations.
                  </p>
                  <div role="radiogroup" aria-labelledby="equation-label" aria-invalid={errors.gender ? true : undefined} className="mt-2 flex gap-4">
                    {["male", "female"].map((g) => (
                      <label key={g} className="flex items-center">
                        <input
                          type="radio"
                          name="gender"
                          id={`transformation-gender-${g}`}
                          required
                          aria-describedby={errors.gender ? "equation-help gender-error" : "equation-help"}
                          value={g}
                          checked={form.gender === g}
                          onChange={handleChange}
                          className="mr-2 h-4 w-4 text-blue-600"
                        />
                        <span className="text-sm font-medium capitalize">
                          {g}
                        </span>
                      </label>
                    ))}
                  </div>
                  {errors.gender && (
                    <p id="gender-error" className="mt-1 text-sm text-red-700 dark:text-red-300">
                      {errors.gender}
                    </p>
                  )}
                </fieldset>

                <div>
                  <label
                    htmlFor="transformation-age"
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Age (years)
                  </label>
                  <input
                    id="transformation-age"
                    required
                    type="number"
                    inputMode="numeric"
                    name="age"
                    value={form.age}
                    onChange={handleChange}
                    min="1"
                    max="120"
                    placeholder="e.g., 30"
                    className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 appearance-none"
                    aria-invalid={errors.age ? "true" : "false"}
                    aria-describedby={errors.age ? "age-error" : undefined}
                  />
                  {errors.age && (
                    <p id="age-error" className="mt-1 text-sm text-red-700 dark:text-red-300">
                      {errors.age}
                    </p>
                  )}
                </div>
              </div>

              <div className="min-w-0 space-y-6">
                <div>
                  <label
                    htmlFor={unitSystem === "metric" ? "transformation-height" : "transformation-height-ft"}
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Height {unitSystem === "metric" ? "(cm)" : ""}
                  </label>
                  {unitSystem === "metric" ? (
                    <input
                      id="transformation-height"
                      required
                      type="number"
                      inputMode="numeric"
                      name="height"
                      value={heightMetricDisplay}
                      onChange={(e) => handleHeightChange(e.target.value)}
                      min="50"
                      max="250"
                      step="0.1"
                      placeholder="e.g., 175"
                      className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 appearance-none"
                      aria-invalid={errors.height ? "true" : "false"}
                      aria-describedby={errors.height ? "height-error" : undefined}
                    />
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="transformation-height-ft">Feet (ft)</label>
                        <input
                          id="transformation-height-ft"
                          required
                          type="number"
                          inputMode="numeric"
                          name="heightFt"
                          value={heightFt}
                          onChange={(e) => handleHeightFtChange(e.target.value)}
                          min="0"
                          step="1"
                          placeholder="e.g., 5"
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 appearance-none"
                          aria-invalid={errors.height ? "true" : "false"}
                          aria-describedby={errors.height ? "height-error" : undefined}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="transformation-height-in">Inches (in)</label>
                        <input
                          id="transformation-height-in"
                          required
                          type="number"
                          inputMode="decimal"
                          name="heightIn"
                          value={heightIn}
                          onChange={(e) => handleHeightInChange(e.target.value)}
                          min="0"
                          max="11.9"
                          step="0.1"
                          placeholder="e.g., 9"
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 appearance-none"
                          aria-invalid={errors.height ? "true" : "false"}
                          aria-describedby={errors.height ? "height-error" : undefined}
                        />
                      </div>
                    </div>
                  )}
                  {errors.height && (
                    <p id="height-error" className="mt-1 text-sm text-red-700 dark:text-red-300">
                      {errors.height}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="transformation-weight"
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Weight {unitSystem === "metric" ? "(kg)" : "(lb)"}
                  </label>
                  <input
                    id="transformation-weight"
                    required
                    type="number"
                    inputMode="decimal"
                    name="weight"
                    value={weightDisplay}
                    onChange={(e) => handleWeightChange(e.target.value)}
                    min={unitSystem === "metric" ? MIN_WEIGHT_KG : round1(kgToLbExact(MIN_WEIGHT_KG))}
                    max={unitSystem === "metric" ? MAX_WEIGHT_KG : round1(kgToLbExact(MAX_WEIGHT_KG))}
                    step="0.1"
                    placeholder={unitSystem === "metric" ? "e.g., 70" : "e.g., 154"}
                    className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 appearance-none"
                    aria-invalid={errors.weight ? "true" : "false"}
                    aria-describedby={errors.weight ? "weight-error" : undefined}
                  />
                  {errors.weight && (
                    <p id="weight-error" className="mt-1 text-sm text-red-700 dark:text-red-300">
                      {errors.weight}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="transformation-pal"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Physical Activity Level
              </label>
              <p id="pal-help" className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                {ADULT_PAL_DESCRIPTION_NOTE}
              </p>
              <ReadableSelect
                id="transformation-pal"
                name="palCategory"
                required
                aria-invalid={errors.palCategory ? true : undefined}
                aria-describedby={errors.palCategory ? "pal-help pal-error" : "pal-help"}
                value={form.palCategory}
                onChange={handleChange}
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
              >
                <option value="">Select activity category</option>
                {PAL_LEVELS.map((level) => (
                  <option key={level.id} value={level.id}>
                    {level.label} — {level.description}
                  </option>
                ))}
              </ReadableSelect>
              {errors.palCategory && (
                <p id="pal-error" className="mt-1 text-sm text-red-700 dark:text-red-300">
                  {errors.palCategory}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-6 pt-6 border-t border-gray-200 dark:border-gray-700">
            <div className="border-b border-gray-200 dark:border-gray-700 pb-4">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Your Fitness Goals & Activity</h2>
            </div>

            <div>
              <label
                htmlFor="transformation-goal"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                What would you like to work on?
              </label>
              <ReadableSelect
                id="transformation-goal"
                name="primaryGoal"
                value={form.primaryGoal}
                onChange={handleChange}
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
              >
                <option value="">Select a goal</option>
                {GOAL_OPTIONS.map((goal) => (
                  <option key={goal.value} value={goal.value}>
                    {goal.label}
                  </option>
                ))}
              </ReadableSelect>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Weekly Aerobic Activity
              </p>
              <div
                role="radiogroup"
                aria-label="Weekly aerobic activity reporting"
                className="mt-2 flex w-full flex-wrap gap-1 rounded-xl border border-gray-300 bg-gray-100 p-1 dark:border-gray-600 dark:bg-gray-900"
              >
                {[
                  { mode: "estimate", label: "Quick estimate" },
                  { mode: "detailed", label: "Detailed breakdown" },
                ].map(({ mode, label }) => {
                  const selected = activityReportingMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setActivityReportingMode(mode)}
                      onKeyDown={(event) => {
                        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                        event.preventDefault();
                        const button = event.currentTarget;
                        const otherButton = button.nextElementSibling ?? button.previousElementSibling;
                        setActivityReportingMode(mode === "estimate" ? "detailed" : "estimate");
                        otherButton.focus();
                      }}
                      className={`flex min-h-12 flex-1 basis-[8ch] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-center text-sm font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-blue-400 dark:focus-visible:ring-offset-gray-900 sm:px-4 ${
                        selected
                          ? "bg-blue-600 text-white shadow-sm"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                      }`}
                    >
                      {label}
                      {selected && (
                        <svg aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>

              {activityReportingMode === "estimate" ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-2">
                    <label
                      htmlFor="transformation-aerobic"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      How much aerobic activity do you usually do each week?
                    </label>
                    <ReadableSelect
                      id="transformation-aerobic"
                      name="aerobicActivity"
                      value={form.aerobicActivity}
                      onChange={handleChange}
                      className="mt-auto w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                    >
                      <option value="">Select duration</option>
                      {AEROBIC_DURATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </ReadableSelect>
                  </div>

                  <div className="flex min-w-0 flex-col gap-2">
                    <label
                      htmlFor="transformation-intensity"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Typical intensity
                    </label>
                    <ReadableSelect
                      id="transformation-intensity"
                      name="aerobicIntensity"
                      value={form.aerobicIntensity}
                      onChange={handleChange}
                      aria-describedby="transformation-aerobic-guidance"
                      className="mt-auto w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                    >
                      <option value="">Select intensity</option>
                      {AEROBIC_INTENSITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </ReadableSelect>
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-2">
                    <label
                      htmlFor="transformation-detailed-moderate"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Moderate-intensity activity (minutes/week)
                    </label>
                    <input
                      id="transformation-detailed-moderate"
                      data-optional-number="moderate"
                      type="number"
                      inputMode="numeric"
                      value={detailedModerate}
                      onChange={(e) => setDetailedModerate(e.target.value)}
                      min="0"
                      step="1"
                      placeholder="e.g., 150"
                      aria-invalid={errors.moderate ? true : undefined}
                      aria-describedby={errors.moderate ? "transformation-aerobic-guidance moderate-error" : "transformation-aerobic-guidance"}
                      className="mt-auto w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                    />
                    {errors.moderate && <p id="moderate-error" className="mt-1 text-sm text-red-700 dark:text-red-300">{errors.moderate}</p>}
                  </div>

                  <div className="flex min-w-0 flex-col gap-2">
                    <label
                      htmlFor="transformation-detailed-vigorous"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Vigorous-intensity activity (minutes/week)
                    </label>
                    <input
                      id="transformation-detailed-vigorous"
                      data-optional-number="vigorous"
                      type="number"
                      inputMode="numeric"
                      value={detailedVigorous}
                      onChange={(e) => setDetailedVigorous(e.target.value)}
                      min="0"
                      step="1"
                      placeholder="e.g., 75"
                      aria-invalid={errors.vigorous ? true : undefined}
                      aria-describedby={errors.vigorous ? "transformation-aerobic-guidance vigorous-error" : "transformation-aerobic-guidance"}
                      className="mt-auto w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                    />
                    {errors.vigorous && <p id="vigorous-error" className="mt-1 text-sm text-red-700 dark:text-red-300">{errors.vigorous}</p>}
                  </div>
                </div>
              )}
              <div
                id="transformation-aerobic-guidance"
                className="mt-3 space-y-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm leading-relaxed text-gray-700 dark:border-gray-600 dark:bg-gray-900/50 dark:text-gray-300"
              >
                <p><strong>Moderate:</strong> Talking is possible, but singing may be difficult.</p>
                <p><strong>Vigorous:</strong> Speaking more than a few words requires pausing for breath.</p>
                {activityReportingMode === "detailed" && (
                  <p>Enter your weekly activity minutes separately without counting the same activity twice.</p>
                )}
              </div>
              {activityReportingMode === "detailed" && moderateEquivalent != null && (
                <div className="mt-3">
                  <p className="text-sm">
                    Moderate-equivalent: {moderateEquivalent} min/week
                  </p>
                  <div className="mt-2 h-2 w-full rounded bg-gray-200">
                    <div
                      className="h-2 rounded bg-blue-600"
                      style={{ width: `${Math.min((moderateEquivalent / 150) * 100, 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                    Moderate-equivalent = moderate minutes + (2 × vigorous minutes). Reference: 150 min/week.
                  </p>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="transformation-strength"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                How many days per week do you perform strength-training exercises?
              </label>
              <p className="mt-1 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                Examples include weights, resistance bands, bodyweight exercises and other muscle-strengthening activities.
              </p>
              <ReadableSelect
                id="transformation-strength"
                name="strengthFrequency"
                value={form.strengthFrequency}
                onChange={handleChange}
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
              >
                <option value="">Select frequency</option>
                {STRENGTH_FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </ReadableSelect>
            </div>
          </div>

          <div className="border-t border-gray-200 pt-3 dark:border-gray-700">
            <div className="mb-4">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Personalize Your Snapshot</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                Optional details help provide additional context and estimates. You can skip any section.
              </p>
            </div>

            <div className="space-y-3">
              <OptionalDetailCard
                id="waist-card-content"
                title="Waist Measurement"
                description="Calculate your waist-to-height ratio."
                icon={<path d="M4 6h16v12H4z M8 6v4m4-4v3m4-3v4" />}
                iconClassName="bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                expanded={waistGroupOpen}
                onToggle={() => setWaistGroupOpen((open) => !open)}
                status={waistValid ? "Added" : undefined}
              >
                <div>
                  <label htmlFor="transformation-waist" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Waist Circumference {unitSystem === "metric" ? "(cm)" : "(in)"}
                  </label>
                  <p id="waist-help" className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                    Use a flexible tape around your waist, without compressing the skin. Measure after breathing out normally.
                  </p>
                  <input
                    id="transformation-waist"
                    data-optional-number="waist"
                    type="number"
                    inputMode="decimal"
                    name="waist"
                    value={waistDisplay}
                    onChange={(e) => handleWaistChange(e.target.value)}
                    step="0.1"
                    placeholder={unitSystem === "metric" ? "e.g., 85" : "e.g., 33.5"}
                    className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 appearance-none"
                    aria-invalid={errors.waist ? "true" : "false"}
                    aria-describedby={errors.waist ? "waist-help waist-error" : "waist-help"}
                  />
                  {errors.waist && (
                    <p id="waist-error" className="mt-1 text-sm text-red-700 dark:text-red-300">
                      {errors.waist}
                    </p>
                  )}
                </div>
              </OptionalDetailCard>

              <OptionalDetailCard
                id="resting-hr-card-content"
                title="Resting Heart Rate"
                description="Personalize your heart rate zones with Heart Rate Reserve."
                icon={
                  <>
                    <path d="M20.5 13.5 12 21l-8.5-7.5A5.5 5.5 0 0 1 12 6.6a5.5 5.5 0 0 1 8.5 6.9Z" />
                    <path d="M3 12h5l2-3 3 6 2-3h6" />
                  </>
                }
                iconClassName="bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                expanded={restingHRGroupOpen}
                onToggle={() => setRestingHRGroupOpen((open) => !open)}
                status={restingHRValid ? "Added" : undefined}
              >
                <div>
                  <label htmlFor="transformation-resting-hr" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Resting heart rate (bpm)
                  </label>
                  <p id="resting-hr-help" className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                    Measure your pulse at rest (beats per minute). Heart Rate Reserve uses your resting heart rate to personalize moderate and vigorous intensity zones.
                  </p>
                  <input
                    id="transformation-resting-hr"
                    data-optional-number="resting"
                    type="number"
                    inputMode="numeric"
                    value={restingHR}
                    onChange={(e) => setRestingHR(e.target.value)}
                    min={RESTING_HR_MIN}
                    max={RESTING_HR_MAX}
                    step="1"
                    placeholder="e.g., 60"
                    className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 appearance-none"
                    aria-invalid={errors.resting ? true : undefined}
                    aria-describedby={errors.resting ? "resting-hr-help resting-error" : "resting-hr-help"}
                  />
                  {errors.resting && <p id="resting-error" className="mt-1 text-sm text-red-700 dark:text-red-300">{errors.resting}</p>}
                </div>
              </OptionalDetailCard>

              <OptionalDetailCard
                id="hydration-card-content"
                title="Hydration & Health Considerations"
                description="Explore applicable daily water references."
                icon={
                  <>
                    <path d="M12 3c-2.9 4.4-6 7.5-6 11a6 6 0 0 0 12 0c0-3.5-3.1-6.6-6-11Z" />
                    <path d="M9 15a3 3 0 0 0 3 2.5" />
                  </>
                }
                iconClassName="bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                expanded={hydrationGroupOpen}
                onToggle={() => setHydrationGroupOpen((open) => !open)}
                status={hydrationAnswered ? "Answered" : undefined}
              >
                {showLifeStageQuestion && (
                  <div>
                    <label htmlFor="transformation-life-stage" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Are you currently pregnant or breastfeeding?
                    </label>
                    <p id="hydration-life-stage-help" className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                      This question is optional. Where it applies, general adult energy and macro estimates require a response of Neither. Your response also helps determine which hydration reference applies.
                    </p>
                    <ReadableSelect
                      id="transformation-life-stage"
                      value={hydrationLifeStage}
                      onChange={(e) => setHydrationLifeStage(e.target.value)}
                      className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                      aria-describedby="hydration-life-stage-help"
                    >
                      <option value="">Select an option</option>
                      <option value="neither">Neither</option>
                      <option value="pregnant">Pregnant</option>
                      <option value="breastfeeding">Breastfeeding</option>
                      <option value="both">Both pregnant and breastfeeding</option>
                      <option value="not_sure">Not sure</option>
                      <option value="prefer_not">Prefer not to answer</option>
                    </ReadableSelect>
                  </div>
                )}
                <div>
                  <label htmlFor="transformation-medical-restriction" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Do you have a medical condition or prescribed fluid restriction that affects your water intake?
                  </label>
                  <p id="hydration-medical-help" className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                    Certain medical conditions and prescribed fluid restrictions require individualized hydration guidance.
                  </p>
                  <ReadableSelect
                    id="transformation-medical-restriction"
                    value={medicalRestriction}
                    onChange={(e) => setMedicalRestriction(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                    aria-describedby={medicalRestriction === "yes" ? "hydration-medical-help hydration-restriction-help" : "hydration-medical-help"}
                  >
                    <option value="">Select an option</option>
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                    <option value="not_sure">Not sure / Prefer not to answer</option>
                  </ReadableSelect>
                  {medicalRestriction === "yes" && (
                    <p id="hydration-restriction-help" className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                      Follow the fluid guidance provided by your healthcare professional.
                    </p>
                  )}
                </div>

                <fieldset aria-describedby="exercise-considerations-help">
                  <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Do you have any health-related considerations or exercise restrictions that may affect your exercise needs?
                  </legend>
                  <p id="exercise-considerations-help" className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                    Some fitness estimates may not apply to everyone. You do not need to share a diagnosis or medical history here.
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-4">
                    {HEALTH_CONSIDERATIONS_OPTIONS.map((opt) => (
                      <label key={opt.value} className="flex min-h-11 cursor-pointer items-center">
                        <input
                          type="radio"
                          name="healthConsiderations"
                          value={opt.value}
                          checked={form.healthConsiderations === opt.value}
                          onChange={handleChange}
                          className="mr-2 h-4 w-4 accent-blue-600"
                        />
                        <span className="text-sm font-medium">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </OptionalDetailCard>
            </div>
          </div>

          <div className="pt-6">
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 px-8 py-3 font-bold text-white shadow transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 flex items-center justify-center gap-2"
            >
              View My Fitness & Health Snapshot
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>
            </button>
            <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
              <svg aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.077A12 12 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
              <span>Life-stage information, medical restriction responses, resting heart rate and detailed activity minutes are not retained in saved session data.</span>
            </p>
          </div>
        </form>
      </div>
    ) : (
      <div className="mx-auto max-w-6xl px-4 py-8 [overflow-wrap:anywhere] sm:py-10">
        <header aria-labelledby="transformation-snapshot-title" className="mb-6 rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div className="p-4 sm:p-6">
            <div className="flex items-start gap-3 sm:items-center sm:gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 sm:h-14 sm:w-14">
                <svg aria-hidden="true" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <rect x="8" y="2.5" width="8" height="4" rx="1.5" />
                  <path d="M8 4.5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-13a2 2 0 0 0-2-2h-2M8 13l2.5 2.5L16 10" />
                </svg>
              </span>
              <div className="min-w-0">
                <h1 id="transformation-snapshot-title" tabIndex={-1} className="text-[1.75rem] font-bold leading-tight text-gray-900 focus:outline-none dark:text-white sm:text-[2rem]">
                  Your Fitness & Health Snapshot
                </h1>
                <p className="mt-1 max-w-prose text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                  A science-informed overview based on your reported information.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-3 dark:border-blue-900/60 dark:bg-blue-950/30 sm:px-4">
              <svg aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-700 dark:text-blue-300" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" />
              </svg>
              <dl className="min-w-0">
                <dt className="text-sm font-medium text-gray-700 dark:text-gray-300">Your selected fitness goal</dt>
                <dd className="text-base font-semibold text-gray-900 dark:text-white">{GOAL_LABELS[form.primaryGoal] || "No goal selected"}</dd>
              </dl>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-gray-200 px-4 py-3 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
            <div className="self-start sm:self-auto">
              <MeasurementSystemToggle unitSystem={unitSystem} onChange={handleUnitChange} />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3">
              <button
                type="button"
                onClick={handleAdjustInputs}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-800 sm:px-4"
              >
                <svg aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <path d="m14 6 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z" />
                </svg>
                Adjust Inputs
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => startOverDialog.current?.showModal()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-center text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 dark:focus-visible:ring-offset-gray-800 sm:px-4"
              >
                <svg aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <path d="M4 12a8 8 0 1 1 2.3 5.7M4 6v6h6" />
                </svg>
                Start Over
              </button>
            </div>
          </div>
          <SnapshotExport entries={exportEntries} raw={exportRaw} unitSystem={unitSystem} />
        </header>

        <dialog
          ref={startOverDialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-over-title"
          aria-describedby="start-over-description"
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
          className="m-auto w-11/12 max-w-md rounded-xl border border-gray-200 bg-white p-0 shadow-2xl backdrop:bg-gray-900/60 backdrop:backdrop-blur-sm dark:border-gray-700 dark:bg-gray-800"
        >
          <div className="p-5 sm:p-6">
            <h2 id="start-over-title" className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">Start a new assessment?</h2>
            <p id="start-over-description" className="mb-6 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
              This will clear your current assessment inputs and Snapshot results from this session.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => startOverDialog.current?.close()}
                className="min-h-11 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 dark:focus-visible:ring-offset-gray-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartOver}
                className="min-h-11 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 dark:border-red-500/30 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/50 dark:focus-visible:ring-offset-gray-800"
              >
                Start Over
              </button>
            </div>
          </div>
        </dialog>

          <section aria-labelledby="snapshot-body-measurements" className="mb-6">
            <h2 id="snapshot-body-measurements" className="mb-4 flex items-center gap-3 text-xl font-semibold text-gray-900 dark:text-white sm:text-2xl">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-900/30">
                <svg aria-hidden="true" className="h-5 w-5 text-blue-700 dark:text-blue-300" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <rect x="2.5" y="6" width="19" height="12" rx="2" />
                  <path d="M7 6v4m5-4v6m5-6v4" />
                </svg>
              </span>
              Body Measurements
            </h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
              <MeasurementCard
                title="Body Mass Index"
                footer={<CalculatorLink href="/bmi" label="Explore BMI Calculator" className={measurementActionClass} />}
              >
                <MeasurementValue value={bmiValue ?? "—"} unit={bmiValue ? "kg/m²" : undefined} />
                {bmiCategory && <p className="font-medium text-blue-700 dark:text-blue-300">{bmiCategory}</p>}
                <p>
                  BMI is a screening measure of weight relative to height. It does not directly measure body fat or overall fitness.
                </p>
                {isPregnantOrBreastfeeding && (
                  <p className="font-medium text-amber-800 dark:text-amber-200">Not an appropriate weight target during pregnancy or breastfeeding.</p>
                )}
              </MeasurementCard>

              <MeasurementCard
                title="Weight-for-Height Reference"
                footer={<CalculatorLink href="/ideal-weight" label="Explore Reference Weight Calculator" className={measurementActionClass} />}
              >
                <MeasurementValue value={referenceWeightRange || "—"} unit={referenceWeightRange ? referenceWeightUnit : undefined} />
                <p className="font-medium text-gray-800 dark:text-gray-200">Adult BMI 18.5 to under 25</p>
                <p>This population reference is intended for screening. It is not an individualized weight target.</p>
                {isPregnantOrBreastfeeding && (
                  <p className="font-medium text-amber-800 dark:text-amber-200">Not an applicable weight target during pregnancy or breastfeeding.</p>
                )}
              </MeasurementCard>

              <MeasurementCard
                title="Waist-to-Height Ratio"
                className="md:col-span-2 lg:col-span-1"
                footer={!waistToHeightRatio && (
                  <button
                    type="button"
                    onClick={() => reopenOptionalCard(setWaistGroupOpen, "transformation-waist")}
                    className={measurementActionClass}
                  >
                    <svg aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
                    Add waist measurement
                  </button>
                )}
              >
                {waistToHeightRatio ? (
                  <>
                    <MeasurementValue value={waistToHeightRatio} unit="ratio" />
                    <p>This ratio compares waist circumference with height.</p>
                    {waistInterpretation?.bmiNote ? (
                      <p>NICE classifications apply to adults with a BMI below 35. At higher BMI values, this ratio may provide limited additional information.</p>
                    ) : (
                      <p>
                        {waistInterpretation?.category && <><span className="font-medium text-gray-800 dark:text-gray-200">{waistInterpretation.category}.</span>{" "}</>}
                        {waistInterpretation?.note && `${waistInterpretation.note} `}
                        NICE guidance applies to adults with a BMI below 35 and is intended for screening.
                      </p>
                    )}
                    {isPregnantOrBreastfeeding && (
                      <p className="font-medium text-amber-800 dark:text-amber-200">Ask a clinician how to interpret this ratio during pregnancy or breastfeeding.</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-xl font-semibold text-gray-900 dark:text-gray-100">Not provided.</p>
                    <p>Add your optional waist measurement to compare waist circumference with height.</p>
                  </>
                )}
              </MeasurementCard>
            </div>
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm leading-relaxed text-gray-700 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-300">
              <svg aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-300" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" />
              </svg>
              <p className="max-w-prose">These measurements are screening references and do not independently establish body composition, overall health or fitness.</p>
            </div>
          </section>

          <section aria-labelledby="snapshot-activity" className="mb-6">
            <SnapshotSectionHeading id="snapshot-activity" icon="pulse" tone="emerald">Physical Activity</SnapshotSectionHeading>
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
              <MeasurementCard
                title="Weekly Aerobic Activity"
                icon={<SnapshotIcon name="pulse" tone="emerald" />}
                footer={(activityReportingMode === "estimate" && needsIntensityBreakdown) && (
                  <button type="button" className={measurementActionClass} onClick={refineActivity}>
                    Add detailed activity breakdown
                  </button>
                )}
              >
                {activityReportingMode === "detailed" ? (
                  moderateEquivalent != null ? (
                    <>
                      <MeasurementValue value={moderateEquivalent.toLocaleString("en-US")} unit="moderate-equivalent min/week" />
                      <p><strong>Detailed breakdown:</strong> {detailedModerateNum} moderate min/week + {detailedVigorousNum} vigorous min/week = {moderateEquivalent} moderate-equivalent min/week.</p>
                      <figure aria-label="Moderate-equivalent minutes per week guideline scale" className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-900/60">
                        <figcaption className="font-medium">General guideline range · 150–300 min/week</figcaption>
                        <div aria-hidden="true" className="relative mx-1.5 mt-3 h-3 rounded-full bg-gray-200 dark:bg-gray-700">
                          <span className="absolute inset-y-0 left-1/2 right-0 rounded-r-full bg-emerald-300 dark:bg-emerald-700" />
                          <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-blue-700 ring-1 ring-blue-700 dark:border-gray-900 dark:bg-blue-300 dark:ring-blue-300" style={{ left: `${Math.min(moderateEquivalent, 300) / 3}%` }} />
                        </div>
                        <div className="mt-1 flex justify-between text-xs tabular-nums"><span>0</span><span>150</span><span>300</span></div>
                        <p className="mt-2">{activityGuidance}</p>
                        {moderateEquivalent > 300 && <p>Reported activity extends beyond this scale. The 300-minute marker is a guideline reference rather than a safety limit.</p>}
                      </figure>
                    </>
                  ) : <p>Additional details needed. Enter both moderate and vigorous minutes for a guideline comparison.</p>
                ) : (
                  <>
                    <MeasurementValue value={aerobicDurationLabel || "Not provided"} unit={form.aerobicActivity && form.aerobicActivity !== "unsure" ? "minutes/week" : undefined} />
                    <p>Reported intensity: {aerobicIntensityLabel || "Not provided"}</p>
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-900/60">
                      <p className="font-semibold">{needsIntensityBreakdown ? "Precise comparison unavailable" : "Guideline comparison"}</p>
                      <p>{needsIntensityBreakdown ? "The intensity breakdown is needed for a more precise guideline comparison." : aerobicComparison.text}</p>
                    </div>
                  </>
                )}
              </MeasurementCard>
              <MeasurementCard title="Strength Training" icon={<SnapshotIcon name="strength" tone="emerald" />}>
                <MeasurementValue value={strengthFrequencyLabel || "Not provided"} unit={form.strengthFrequency && form.strengthFrequency !== "unsure" ? "days/week" : undefined} />
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-900/60">
                  <p className="font-semibold">{strengthComparison.type === "meets" ? "Consistent with frequency guidance" : "Guideline comparison"}</p>
                  <p>{strengthComparison.text}</p>
                </div>
                <p>Frequency alone cannot establish whether all guideline requirements are met.</p>
              </MeasurementCard>
            </div>
            <SnapshotNote title="General adult activity guidelines">
              <p>The weekly aerobic guideline is 150–300 minutes at moderate intensity, 75–150 minutes at vigorous intensity, or an equivalent combination. The strength guideline covers all major muscle groups on at least two days each week.</p>
              <p>These population guidelines do not assess individual readiness or prescribe exercise. <a className="underline underline-offset-2" href="https://www.who.int/publications/i/item/9789240015128/">WHO activity guidelines</a></p>
            </SnapshotNote>
          </section>

          <section aria-labelledby="snapshot-nutrition" className="mb-6">
            <SnapshotSectionHeading id="snapshot-nutrition" icon="energy" tone="purple">Energy &amp; Nutrition</SnapshotSectionHeading>
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
              <MeasurementCard title="Estimated Maintenance Energy" icon={<SnapshotIcon name="energy" tone="purple" />} footer={needsNutritionConfirmation ? (
                <button type="button" className={measurementActionClass} onClick={() => reopenOptionalCard(setHydrationGroupOpen, "transformation-life-stage")}>Confirm Nutrition Eligibility</button>
              ) : <CalculatorLink href="/calories" label="Explore Daily Calorie Calculator" className={measurementActionClass} />}>
                {needsNutritionConfirmation ? (
                  <p>{NUTRITION_CONFIRMATION_GUIDANCE}</p>
                ) : isPregnantOrBreastfeeding ? (
                  <p>Energy and nutrient requirements differ during pregnancy and breastfeeding. This general adult estimate is not applicable.</p>
                ) : maintenanceCalories > 0 ? (
                  <>
                    <MeasurementValue value={maintenanceValue} unit="kcal/day" />
                    <p className="font-medium text-purple-700 dark:text-purple-300">2023 EER methodology</p>
                    <p>Estimated daily energy requirement based on your reported measurements and activity category. This is a maintenance estimate before any goal adjustment.</p>
                  </>
                ) : <p>Please provide your inputs and activity category to calculate maintenance energy.</p>}
              </MeasurementCard>

              <MeasurementCard title="Daily Total Water Reference" icon={<SnapshotIcon name="water" tone="blue" />} footer={
                medicalRestriction !== "yes" && effectiveLifeStage !== "both" && (medicalRestriction === "no" || isHydrationEligibleAdult)
                  ? <CalculatorLink href="/water-intake" label="Explore Hydration Calculator" className={measurementActionClass} />
                  : undefined
              }>
                {medicalRestriction === "yes" ? <p>Medical fluid restriction: follow clinician advice.</p>
                  : effectiveLifeStage === "both" ? <p>Individualized guidance; no single numerical target.</p>
                  : hydrationPopulationLiters == null ? (
                    <>
                      <p className="font-semibold">Additional details needed</p>
                      <p>Answer the optional hydration questions to view your water reference.</p>
                      <button type="button" className={measurementActionClass} onClick={() => reopenOptionalCard(setHydrationGroupOpen, "transformation-medical-restriction")}>Complete hydration details</button>
                    </>
                  ) : (
                    <>
                      {hydrationWeightBasedLiters != null && (
                        <div className="rounded-xl bg-blue-50 p-3 dark:bg-blue-950/40">
                          <p className="font-medium text-blue-800 dark:text-blue-200">Weight-based observational estimate</p>
                          <MeasurementValue
                            value={waterEstimateValue}
                            unit={waterReferenceUnitPerDay}
                          />
                        </div>
                      )}
                      <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                        <p className="font-medium">Population Adequate Intake reference</p>
                        <p className="text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                          {waterPopulationValue} <span className="text-sm font-medium">{waterReferenceUnitPerDay}</span>
                        </p>
                        {effectiveLifeStage === "pregnant" && <p>Pregnancy reference</p>}
                        {effectiveLifeStage === "breastfeeding" && <p>Breastfeeding reference</p>}
                      </div>
                      <p>These references describe total water from food and beverages. They do not prescribe an individual fluid intake.</p>
                    </>
                  )}
              </MeasurementCard>

              <MeasurementCard title="Example Macronutrient Distribution" className="lg:col-span-2" footer={!needsNutritionConfirmation && <CalculatorLink href="/macros" label="Explore Macro Calculator" className={measurementActionClass} />}>
                {needsNutritionConfirmation ? (
                  <p>Available after life-stage confirmation.</p>
                ) : isPregnantOrBreastfeeding ? (
                  <p>Macronutrient needs change during pregnancy and breastfeeding. This illustrative distribution is not applicable.</p>
                ) : macroBreakdown ? (
                  <>
                    <p>Illustrative 25/45/30 split based on estimated maintenance energy. This example is not an individualized nutrition prescription.</p>
                    <MacroDistribution protein={protein} carbs={carbs} fat={fat} />
                  </>
                ) : <p>Macronutrient distribution requires a valid maintenance calorie estimate.</p>}
              </MeasurementCard>
            </div>
            <SnapshotNote title="Applicability of adult nutrition estimates">
              <p>General adult estimate — requirements may differ during pregnancy or breastfeeding. Certain medical conditions may require individualized nutrition or fluid guidance.</p>
            </SnapshotNote>
          </section>

          <section aria-labelledby="snapshot-exercise" className="mb-6">
            <SnapshotSectionHeading id="snapshot-exercise" icon="heart" tone="rose">Exercise Intensity</SnapshotSectionHeading>
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
              <MeasurementCard title="Estimated Maximum Heart Rate" className="lg:col-span-2" icon={<SnapshotIcon name="heart" tone="rose" />}>
                <MeasurementValue value={predictedMaxHR ?? "—"} unit={predictedMaxHR ? "bpm" : undefined} />
                <p className="font-semibold">Tanaka age-prediction equation</p>
                <p>Actual maximum heart rate may differ significantly from this population estimate. The estimate cannot establish an individual exercise ceiling.</p>
              </MeasurementCard>
              <IntensityCard title="Moderate Intensity" ranges={percentMaxRanges?.moderate} reserve={hrrRanges?.moderate} maximumPercent="65–75%" reservePercent="40–59%" talkTest="Talking is possible, but singing comfortably may be difficult." tone="emerald" />
              <IntensityCard title="Vigorous Intensity" ranges={percentMaxRanges?.vigorous} reserve={hrrRanges?.vigorous} maximumPercent="76–96%" reservePercent="60–89%" talkTest="Speaking more than a few words requires pausing for breath." tone="rose" />
            </div>
            <SnapshotNote title="Interpreting the two methods">
              <p>These are two different heart rate estimation methods. Their ranges may differ, and neither establishes your readiness for vigorous exercise. Heart Rate Reserve estimates incorporate resting heart rate.</p>
              {!hrrRanges && restingHR !== "" && <p>Heart Rate Reserve is unavailable for the reported resting heart rate. Check the measurement and the resting heart rate guidance.</p>}
              {!hrrRanges && restingHR === "" && predictedMaxHR && !isPregnantOrBreastfeeding && (
                <button type="button" className={measurementActionClass} onClick={() => reopenOptionalCard(setRestingHRGroupOpen, "transformation-resting-hr")}>Add resting heart rate</button>
              )}
              <p>Cardiovascular conditions, heart-rate-altering medication, pregnancy, or exercise restrictions can affect applicability. Seek appropriate clinical guidance.</p>
              <p>Stop and seek urgent care for chest pain or pressure, fainting, severe dizziness, or unusual severe breathlessness.</p>
            </SnapshotNote>
            <div className="mt-4">
              <MeasurementCard title="Explore Heart Rate Training" footer={<CalculatorLink href="/heart-rate" label="Explore Heart Rate Calculator" className={measurementActionClass} />}>
                <p>Compare calculation methods, training goals and example aerobic sessions.</p>
              </MeasurementCard>
            </div>
          </section>

          <section aria-labelledby="snapshot-observations" className="mb-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-6">
            <SnapshotSectionHeading id="snapshot-observations" icon="info" tone="blue">Understanding Your Snapshot</SnapshotSectionHeading>
            <p className="text-sm text-gray-700 dark:text-gray-300">Key observations based on your reported information.</p>
            <ul className="mt-4 divide-y divide-gray-200 dark:divide-gray-700">
              {observations.map(({ title, text, icon, action, label }) => (
                <li key={title} className="flex items-start gap-3 py-3">
                  <SnapshotIcon name={icon} tone="blue" />
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-white">{title}</h3>
                    <p className="max-w-prose text-sm leading-relaxed text-gray-700 dark:text-gray-300">{text}</p>
                    {action && <button type="button" onClick={action} className={`mt-2 ${measurementActionClass}`}>{label}</button>}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <div className="mt-6">
            <SnapshotDisclosure id="result-explanation-content" title="What do these results mean?" subtitle="Understand the calculation methods, reference ranges and limitations.">
              <div className="rounded-xl bg-blue-50 px-4 py-3 dark:bg-blue-950/50">
                <h3 className="font-semibold text-gray-900 dark:text-white">What this means</h3>
                <p className="mt-1 max-w-[75ch]">Your Fitness &amp; Health Snapshot brings together four kinds of estimates. Each adds context about your starting point and the questions you may want to explore next.</p>
              </div>
              <DisclosureCards cards={[
                {
                  title: "Body Measurements", icon: "ruler", tone: "blue", content: <>
                    <p>Your BMI of {bmiValue || "—"} {bmiCategory && `(${bmiCategory})`} is a screening measure. The weight-for-height reference of {referenceWeightRange ? `${referenceWeightRange} ${referenceWeightUnit}` : "—"} uses an adult BMI of 18.5 to under 25. {waistToHeightRatio ? `Your waist-to-height ratio is ${waistToHeightRatio}.` : "Waist-to-height ratio requires the optional waist measurement."}</p>
                    <p>These population references cannot measure fitness, body composition, muscle mass or bone density, or define an individual target. Children, adolescents, and pregnant or postpartum people require separate interpretation. Interpret results alongside function and health, especially for older adults with frailty or sarcopenia.</p>
                    <p>The <a className="font-medium underline underline-offset-2" href="https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity">NICE waist-to-height guidance</a> applies to adults with BMI below 35. A ratio from 0.5 can indicate increased central adiposity. Diagnosis of cardiovascular disease or diabetes requires separate evaluation.</p>
                  </>
                },
                {
                  title: "Physical Activity", icon: "pulse", tone: "emerald", content: <>
                    {activityReportingMode === "detailed"
                      ? <p>{moderateEquivalent != null ? `Your reported aerobic activity is ${moderateEquivalent.toLocaleString("en-US")} moderate-equivalent min/week.` : "Both moderate and vigorous minutes are needed for an exact moderate-equivalent comparison."}</p>
                      : <p>Your quick aerobic estimate uses reported duration and intensity ranges. An exact moderate-equivalent total requires a detailed breakdown.</p>}
                    <p>Your reported strength-training frequency {strengthFrequencyLabel && form.strengthFrequency !== "unsure" ? `(${strengthFrequencyLabel} days/week)` : "(not reported)"} and aerobic activity are compared with <a className="font-medium underline underline-offset-2" href="https://www.who.int/publications/i/item/9789240015128/">general adult activity guidance</a>. Strength frequency alone cannot establish whether effort and major muscle-group guidance are met. The comparison uses general adult guidance across adult ages.</p>
                  </>
                },
                {
                  title: "Energy & Nutrition", icon: "energy", tone: "purple", content: <>
                    <p>{maintenanceValue ? `Estimated maintenance energy is ${maintenanceValue} kcal/day.` : "A general adult maintenance estimate is unavailable."} The <a className="font-medium underline underline-offset-2" href="https://doi.org/10.17226/26818">2023 DRI adult Estimated Energy Requirement</a> uses your selected activity category. The estimate provides a maintenance reference before any weight-change adjustment.</p>
                    <p>{macroBreakdown ? `The illustrative 25% protein, 45% carbohydrate and 30% fat split corresponds to ${protein} g protein, ${carbs} g carbohydrate and ${fat} g fat.` : "The illustrative 25% protein, 45% carbohydrate and 30% fat split requires a valid maintenance estimate."}</p>
                    <p>{hydrationPopulationLiters != null ? `The population total-water reference is ${formatWaterReference(hydrationPopulationLiters, 1)}/day.` : "A population total-water reference is unavailable."} Total water includes food and beverages. Heart failure, kidney disease or fluid restrictions require individual medical guidance.</p>
                  </>
                },
                {
                  title: "Exercise Intensity", icon: "heart", tone: "rose", content: <>
                    <p>The <a className="font-medium underline underline-offset-2" href="https://pubmed.ncbi.nlm.nih.gov/11153730/">Tanaka estimate</a> gives a predicted maximum of {predictedMaxHR ? `${predictedMaxHR} bpm` : "—"}. {percentMaxRanges && `General ranges by percentage of maximum are ${percentMaxRanges.moderate.min}–${percentMaxRanges.moderate.max} bpm (moderate) and ${percentMaxRanges.vigorous.min}–${percentMaxRanges.vigorous.max} bpm (vigorous).`} Heart Rate Reserve uses a valid resting heart rate as an additional input. Actual maximum and intensity thresholds can differ substantially.</p>
                    <p>With the talk test, you can talk but may struggle to sing at moderate intensity. At vigorous intensity you may only manage a few words before pausing for breath.</p>
                    <p>Cardiovascular conditions, heart-rate-altering medicines such as beta blockers, pregnancy, and exercise restrictions can affect which ranges are appropriate.</p>
                  </>
                },
              ]} />
              <div className="rounded-xl border border-gray-200 px-4 py-3 dark:border-gray-700">
                <h3 className="font-semibold text-gray-900 dark:text-white">Using your Snapshot</h3>
                <p className="mt-1 max-w-[75ch]">Use these results together as a starting point. The activity comparison can help identify areas to explore, the nutrition estimates can inform planning, and the intensity references can help you discuss an appropriate training approach.</p>
              </div>
            </SnapshotDisclosure>
          </div>

          <div className="mt-6">
            <SnapshotDisclaimer />
          </div>

          <SnapshotNextSteps goal={selectedGoal} service={suggestedService} category={selectedServiceCategory} goalId={form.primaryGoal} source={resolvedSource} entries={exportEntries} unitSystem={unitSystem} attachmentsEnabled={attachmentsEnabled} />
        </div>
      )}
    </>
  );
}

export default function Transformation() {
  return (
    <Suspense fallback={
      <div className="mx-auto min-h-screen max-w-4xl px-4 py-10 text-center">
        <p role="status">Loading Fitness &amp; Health Snapshot…</p>
      </div>
    }>
      <TransformationForm />
    </Suspense>
  );
}
