import { customTrainingLoad, kgToLb, round } from "./calculators.mjs";

export const CHART_COLORS = {
  resting: "#64748b",
  maintenance: "#2b62b1",
  goal: "#b46121",
  strength: "#7455a6",
  reference: "#21835e",
  water: "#65afe7",
  moderate: "#2b62b1",
  vigorous: "#b33f62",
};

const positive = (value) => Number.isFinite(value) && value > 0;
const scaleFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function scaleLabel(value) {
  return value >= 10_000 ? value.toExponential(2).replace(/\.?(0+)e/, "e").replace("e+", "e") : scaleFormatter.format(value);
}

function graduatedScale(value, baseEnd) {
  const divisions = 4;
  let end = baseEnd;
  if (value > baseEnd) {
    const step = value / divisions;
    const magnitude = 10 ** Math.floor(Math.log10(step));
    const multiplier = [1, 2, 2.5, 3, 4, 5, 6, 8, 10].find((factor) => factor * magnitude >= step);
    const expanded = multiplier * magnitude * divisions;
    end = Number.isFinite(expanded) ? Math.max(expanded, value) : value;
  }
  return { end, ticks: [0, end / 4, end / 2, end * 0.75, end] };
}

export function energyComparison({ estimate, maintenance, resting }) {
  if (!positive(estimate)) return null;
  const equalMaintenance = estimate === maintenance;
  const entries = [
    { id: "resting", label: "Resting metabolic rate", value: resting },
    { id: "maintenance", label: "Maintenance EER", value: equalMaintenance ? null : maintenance },
    { id: "goal", label: equalMaintenance ? "Goal estimate and maintenance EER" : "Goal-adjusted estimate", value: estimate },
  ].filter(({ value }) => positive(value));
  if (entries.length < 2) return null;
  const largest = Math.max(...entries.map(({ value }) => value));
  return { kind: "energy", entries, equalMaintenance, axis: graduatedScale(largest, 4000) };
}

export function strengthLoad(estimateKg, percentage) {
  const kg = customTrainingLoad(estimateKg, percentage);
  return kg == null ? null : { kg: round(kg, 1), lb: round(kgToLb(kg), 1) };
}

export function strengthLadder(estimateKg, unit) {
  if (!positive(estimateKg)) return null;
  const entries = [100, 90, 80, 70, 60].map((percent) => ({
    percent,
    load: strengthLoad(estimateKg, percent)[unit],
  }));
  return entries.every(({ load }) => Number.isFinite(load)) ? { kind: "strength", entries, unit } : null;
}

export function referenceWeightRuler(lower, upper, unit, bmi22) {
  if (!Number.isFinite(lower) || lower < 0 || !positive(upper) || lower > upper) return null;
  return {
    kind: "weight",
    lower, upper, unit,
    axis: graduatedScale(upper, unit === "lb" ? 240 : 120),
    ...(Number.isFinite(bmi22) ? { bmi22 } : {}),
  };
}

export function waterVessel(volume, unit, daily) {
  if (!Number.isFinite(volume) || volume < 0) return null;
  const baseEnd = unit === "L" ? 2 : 80;
  return { kind: "water", volume, unit, axis: graduatedScale(volume, daily ? 2 * baseEnd : baseEnd) };
}

export function heartRateSpectrum(maximum, ranges) {
  if (!positive(maximum) || !ranges) return null;
  const bands = ["moderate", "vigorous"].map((id) => ({
    id, min: ranges[id]?.min, max: ranges[id]?.max,
  }));
  if (!bands.every(({ min, max }) => Number.isFinite(min) && Number.isFinite(max) && min >= 0 && min <= max)) return null;
  const largest = Math.max(maximum, ...bands.map(({ max }) => max));
  return { kind: "heart-rate", maximum, bands, axis: graduatedScale(largest, 240) };
}
