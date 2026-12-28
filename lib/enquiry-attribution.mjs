import { SERVICE_CATEGORIES } from "../constants/services.js";

export const ENQUIRY_ENTRY_POINTS = {
  homeHero: "entry:home-hero",
  homeSnapshot: "entry:home-snapshot",
  homeServices: "entry:home-services",
  homeContact: "entry:home-contact",
  header: "entry:header",
  footer: "entry:footer",
  snapshot: "entry:snapshot",
  direct: "entry:direct",
  unknown: "entry:unknown",
};

const calculatorLabels = {
  bmi: "BMI calculator",
  calories: "Calorie calculator",
  macros: "Macros calculator",
  "one-rm": "1RM calculator",
  "ideal-weight": "Reference weight calculator",
  "water-intake": "Hydration calculator",
  "heart-rate": "Heart rate calculator",
};

const legacyLabels = new Map([
  ["homepage", "Homepage tag"],
  ["contact-section", "Contact section tag"],
  ["transformation", "Fitness & Health Snapshot tag"],
  ["service-category", "Service category tag"],
  ["direct", "Direct or default tag"],
  ["other", "Other tag"],
  ...Object.entries(calculatorLabels).map(([id, label]) => [`calculator-${id}`, `${label} tag`]),
]);

function entry(origin, label, forwardingSource, detail = "", detailLabel = "") {
  return { origin, label, forwardingSource, detail, detailLabel };
}

const entryPoints = new Map([
  [ENQUIRY_ENTRY_POINTS.homeHero, entry("homepage", "Homepage", "homepage", "hero", "Hero Snapshot link")],
  [ENQUIRY_ENTRY_POINTS.homeSnapshot, entry("homepage", "Homepage", "homepage", "snapshot-section", "Snapshot section link")],
  [ENQUIRY_ENTRY_POINTS.homeServices, entry("homepage", "Homepage", "homepage", "hero-services", "Hero services link")],
  [ENQUIRY_ENTRY_POINTS.homeContact, entry("homepage", "Homepage", "contact-section", "contact-section", "Contact section")],
  [ENQUIRY_ENTRY_POINTS.header, entry("header", "Site header", "other")],
  [ENQUIRY_ENTRY_POINTS.footer, entry("footer", "Site footer", "other")],
  [ENQUIRY_ENTRY_POINTS.snapshot, entry("snapshot", "Fitness & Health Snapshot", "transformation")],
  [ENQUIRY_ENTRY_POINTS.direct, entry("direct", "Direct form entry", "direct")],
  [ENQUIRY_ENTRY_POINTS.unknown, entry("unknown", "Unknown", "other")],
]);

for (const [id, label] of Object.entries(calculatorLabels)) {
  entryPoints.set(calculatorEntryPoint(id), entry("calculator", "Calculator", `calculator-${id}`, id, label));
}
for (const { slug, title } of SERVICE_CATEGORIES) {
  entryPoints.set(serviceEntryPoint(slug), entry("service", "Service pages", "service-category", slug, title));
  entryPoints.set(serviceEntryPoint(slug, true), entry("homepage", "Homepage", "homepage", slug, `Service card · ${title}`));
}

export const ENQUIRY_SOURCE_CODES = [...entryPoints.keys(), ...legacyLabels.keys()];
const sourceCodes = new Set(ENQUIRY_SOURCE_CODES);

export function calculatorEntryPoint(id) {
  return `entry:calculator-${id}`;
}

export function serviceEntryPoint(slug, fromHome = false) {
  return fromHome ? `entry:home-service:${slug}` : `entry:service:${slug}`;
}

export function storedEnquirySource(value) {
  return sourceCodes.has(value) ? value : ENQUIRY_ENTRY_POINTS.unknown;
}

export function enquirySourceFromLink(values, fallback) {
  if (values == null || (Array.isArray(values) && values.length === 0)) return fallback;
  return storedEnquirySource(Array.isArray(values) && values.length === 1 ? values[0] : values);
}

export function isCalculatorEnquirySource(source) {
  return entryPoints.get(source)?.origin === "calculator" ||
    (legacyLabels.has(source) && source.startsWith("calculator-"));
}

export function enquiryJourneyHref(path, { category, goal, source, back, serviceReturnTo } = {}) {
  const [pathname, anchor] = path.split("#");
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ category, goal, source: source && storedEnquirySource(source), back, serviceReturnTo })) {
    if (value) query.set(key, value);
  }
  const search = query.toString();
  return `${pathname}${search ? `?${search}` : ""}${anchor ? `#${anchor}` : ""}`;
}

export function submissionAttribution(value) {
  const known = entryPoints.get(value);
  if (known) {
    return { source: value, replaySource: value, forwardingSource: known.forwardingSource };
  }
  const previous = typeof value === "string" ? value.trim().slice(0, 40) : "";
  if (legacyLabels.has(previous)) return { source: previous, replaySource: previous, forwardingSource: previous };
  // Older clients hashed a missing or unrecognised value as "direct".
  return { source: ENQUIRY_ENTRY_POINTS.unknown, replaySource: "direct", forwardingSource: "other" };
}

export function enquiryOrigin(source) {
  if (legacyLabels.has(source)) {
    return { origin: "legacy", label: "Legacy attribution", detail: source, detailLabel: legacyLabels.get(source) };
  }
  const { origin, label, detail, detailLabel } = entryPoints.get(storedEnquirySource(source));
  return { origin, label, detail, detailLabel };
}
