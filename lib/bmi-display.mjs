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

export function formatAdultBmi(value) {
  if (!Number.isFinite(value) || value <= 0) return null;
  const category = classificationKey(classifyBMI(value, true));
  const regular = round(value, 1);
  if (!Number.isFinite(regular)) return String(value);
  if (classificationKey(classifyBMI(regular, true)) === category) return String(regular);

  // Show one more decimal only when it resolves a rounded category crossing.
  const precise = round(value, 2);
  if (classificationKey(classifyBMI(precise, true)) === category) return String(precise);
  return `<${precise || 0.01}`;
}

export function speakBmi(display) {
  return display?.startsWith("<") ? `less than ${display.slice(1)}` : display;
}
