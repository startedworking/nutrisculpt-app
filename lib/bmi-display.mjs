import { classifyBMI, round } from "./calculators.mjs";

export const BMI_GAUGE_MAX = 50;
export const BMI_GAUGE_COLORS = {
  underweight: "#3b82f6",
  normal: "#10b981",
  overweight: "#f59e0b",
  obesity: "#e11d48",
};

export function bmiGaugeAngle(value) {
  return Math.PI * (1 - Math.min(value, BMI_GAUGE_MAX) / BMI_GAUGE_MAX);
}

function classificationKey(classification) {
  return classification.obesityClass?.label ?? classification.category;
}

export function formatAdultBmi(value, fixed = false) {
  if (!Number.isFinite(value) || value <= 0) return null;
  const category = classificationKey(classifyBMI(value, true));
  const regular = round(value, 1);
  if (!Number.isFinite(regular)) return String(value);
  if (regular > 0 && classificationKey(classifyBMI(regular, true)) === category) {
    return fixed ? regular.toFixed(1) : String(regular);
  }

  // Show one more decimal only when it resolves a rounded category crossing.
  const precise = round(value, 2);
  if (precise > 0 && classificationKey(classifyBMI(precise, true)) === category) return String(precise);
  return `<${precise || 0.01}`;
}

export const WAIST_BOUNDARIES = [0.4, 0.5, 0.6];

export function formatWaistRatio(value) {
  if (!Number.isFinite(value) || value <= 0) return null;
  const boundary = WAIST_BOUNDARIES.find((limit) => value < limit && round(value, 2) >= limit);
  if (!boundary) return value.toFixed(2);
  const precise = round(value, 3);
  return precise < boundary ? precise.toFixed(3) : `<${boundary.toFixed(2)}`;
}

export function speakBmi(display) {
  return display?.startsWith("<") ? `less than ${display.slice(1)}` : display;
}
