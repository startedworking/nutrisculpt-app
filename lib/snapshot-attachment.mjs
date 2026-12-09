import { GENERAL_LIMITATION } from "../app/transformation/snapshot-export-model.mjs";
import { GOAL_LABELS } from "../constants/services.js";

export const SNAPSHOT_ATTACHMENT_MAX_BYTES = 1024;
export const SNAPSHOT_ATTACHMENT_WARNING = "Self-reported information and estimated references, not medically verified measurements.";
export { GENERAL_LIMITATION };

const number = (min, max, scale = 1) => (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max &&
  Math.round(value * scale) / scale === value;

const sectionDefinitions = {
  goal: {
    title: "Fitness goal",
    fields: { choice: [(value) => typeof value === "string" && Object.hasOwn(GOAL_LABELS, value), "Selected fitness goal", (value) => GOAL_LABELS[value]] },
  },
  body: {
    title: "Body Measurements",
    note: "BMI does not directly measure body fat. These are screening measures. Life stage and individual circumstances can affect interpretation. NICE waist-to-height classifications apply to adults with a BMI below 35.",
    fields: {
      bmi: [number(1, 350, 10), "Body Mass Index", (value) => `${value.toFixed(1)} kg/m²`],
      waistRatio: [number(0.1, 3, 100), "Waist-to-Height Ratio", (value) => value.toFixed(2)],
    },
  },
  activity: {
    title: "Physical Activity",
    note: "The general adult aerobic reference is 150–300 moderate-equivalent minutes weekly. It does not establish exercise readiness or a safety limit.",
    fields: {
      equivalent: [number(0, 30240, 1000), "Weekly Aerobic Activity", (value) => `${value.toLocaleString("en-US")} moderate-equivalent min/week`],
    },
  },
  nutrition: {
    title: "Energy & Nutrition",
    note: "2023 EER estimated maintenance before any goal adjustment. Individual energy needs and the applicability of general adult estimates vary.",
    fields: {
      energy: [number(1, 10000), "Estimated Maintenance Energy", (value) => `${value.toLocaleString("en-US")} kcal/day`],
    },
  },
  exercise: {
    title: "Exercise Intensity",
    note: "The band is a rounded summary of the Tanaka age-prediction estimate. Estimates can differ from actual heart rates and do not establish exercise readiness. Heart conditions, medication and exercise restrictions can affect applicability. Seek appropriate clinical guidance. Stop and seek urgent care for chest pain or pressure, fainting, severe dizziness or unusual severe breathlessness.",
    fields: {
      maxBand: [(value) => number(100, 200)(value) && value % 10 === 0, "Estimated Maximum Heart Rate Band", (value) => `${value}–${value + 9} bpm`],
    },
  },
};

const record = (value) => value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;

export function normalizeSnapshotAttachment(input) {
  if (!record(input) || Object.keys(input).length !== 4 ||
      input.version !== 1 || input.acknowledged !== true ||
      !["metric", "imperial"].includes(input.unitSystem) || !record(input.sections)) return null;
  const inputKeys = Object.keys(input.sections);
  if (!inputKeys.length || inputKeys.some((key) => !Object.hasOwn(sectionDefinitions, key))) return null;
  const sections = {};
  for (const [id, { fields }] of Object.entries(sectionDefinitions)) {
    if (!Object.hasOwn(input.sections, id)) continue;
    const section = input.sections[id];
    if (!record(section)) return null;
    const keys = Object.keys(section);
    if (!keys.length || keys.some((key) => !Object.hasOwn(fields, key))) return null;
    sections[id] = {};
    for (const [key, [valid]] of Object.entries(fields)) {
      if (!Object.hasOwn(section, key)) continue;
      if (!valid(section[key])) return null;
      sections[id][key] = section[key] === 0 ? 0 : section[key];
    }
  }
  return { version: 1, acknowledged: true, unitSystem: input.unitSystem, sections };
}

export function readSnapshotAttachment(body, enabled) {
  if (!Object.hasOwn(body, "snapshotAttachment")) return { attachment: null };
  if (!enabled) return { error: "Snapshot attachments are unavailable." };
  const raw = body.snapshotAttachment;
  if (new TextEncoder().encode(JSON.stringify(raw)).length > SNAPSHOT_ATTACHMENT_MAX_BYTES) {
    return { error: "The Snapshot attachment is too large." };
  }
  const attachment = normalizeSnapshotAttachment(raw);
  return attachment ? { attachment } : { error: "Please review the selected Snapshot results and confirm your permission to share them." };
}

function parseDisplay(entry, pattern) {
  const match = entry?.value.match(pattern);
  return match ? Number(match[1].replaceAll(",", "")) : null;
}

export function snapshotAttachmentCandidate(entries, unitSystem) {
  if (!entries) return null;
  const maximum = parseDisplay(entries.maximum, /^(\d+) bpm$/);
  const candidates = {
    goal: { choice: Object.keys(GOAL_LABELS).find((id) => GOAL_LABELS[id] === entries.goal?.value) },
    body: {
      bmi: parseDisplay(entries.bmi, /^(\d+\.\d) kg\/m²$/),
      waistRatio: parseDisplay(entries.waistRatio, /^(\d+\.\d{2})$/),
    },
    activity: { equivalent: parseDisplay(entries.aerobic, /^([\d,]+(?:\.\d{1,3})?) moderate-equivalent min\/week$/) },
    nutrition: { energy: parseDisplay(entries.energy, /^([\d,]+) kcal\/day$/) },
    exercise: { maxBand: maximum === null ? null : Math.floor(maximum / 10) * 10 },
  };
  const sections = {};
  for (const [id, { fields }] of Object.entries(sectionDefinitions)) {
    const values = Object.entries(candidates[id]).filter(([key, value]) => fields[key][0](value));
    if (values.length) sections[id] = Object.fromEntries(values);
  }
  return Object.keys(sections).length ? { unitSystem, sections } : null;
}

export function describeSnapshotAttachment(attachment) {
  return Object.entries(attachment.sections).map(([id, values]) => {
    const { title, note, fields } = sectionDefinitions[id];
    return {
      id, title, note,
      rows: Object.entries(values).map(([key, value]) => {
        const [, label, format] = fields[key];
        return { label, value: format(value) };
      }),
    };
  });
}
