import { classifyBMI, evaluateOneRmInputPolicy, kgToLb, round, validateCustomExerciseName } from "./calculators.mjs";
import { BMI_GAUGE_MAX, formatAdultBmi, speakBmi } from "./bmi-display.mjs";
import {
  energyComparison, heartRateSpectrum, referenceWeightRuler, strengthLadder, waterVessel,
} from "./calculator-visuals.mjs";

export const CALCULATOR_IMAGES = {
  bmi: {
    title: "Body Mass Index",
    route: "/bmi",
    accent: "#176e68",
    tint: "#e3f5ef",
    introduction: "Understand adult BMI",
    description: "See how body mass index relates weight to height and how the adult screening categories are interpreted.",
    topics: ["Adult BMI", "Screening categories"],
  },
  calories: {
    title: "Daily Calorie Estimates",
    route: "/calories",
    accent: "#99501b",
    tint: "#fff0dc",
    introduction: "Explore daily energy needs",
    description: "Compare estimated resting energy, maintenance energy and planning estimates for different goals.",
    topics: ["Daily energy", "Maintenance"],
  },
  macros: {
    title: "Daily Macronutrients",
    route: "/macros",
    accent: "#385ba1",
    tint: "#edf2ff",
    introduction: "Understand a macro split",
    description: "See how protein, carbohydrates and fat contribute to daily energy and compare their amounts in grams.",
    topics: ["Protein", "Carbohydrates", "Fat"],
  },
  "one-rm": {
    title: "One-Rep Max Estimate",
    route: "/one-rm",
    accent: "#624398",
    tint: "#f2ebff",
    introduction: "Estimate strength for training",
    description: "Explore what a submaximal set can tell you about an estimated one-repetition maximum and its limitations.",
    topics: ["Strength training", "Brzycki estimate"],
  },
  "ideal-weight": {
    title: "Reference Weight",
    route: "/ideal-weight",
    accent: "#216b4d",
    tint: "#e7f6ed",
    introduction: "Explore weight-for-height ranges",
    description: "See how adult BMI is used to describe population weight ranges and why individual goals can differ.",
    topics: ["Adult reference", "BMI interpretation"],
  },
  "water-intake": {
    title: "Daily Water Reference",
    route: "/water-intake",
    accent: "#185e92",
    tint: "#e5f4ff",
    introduction: "Understand total water intake",
    description: "Explore daily hydration references, including the water that comes from food and beverages.",
    topics: ["Daily hydration", "Total water"],
  },
  "exercise-hydration": {
    title: "Exercise Hydration",
    route: "/water-intake",
    accent: "#185e92",
    tint: "#e5f4ff",
    introduction: "Explore fluid changes in exercise",
    description: "Understand how a single exercise session can inform estimates of fluid deficit and recovery.",
    topics: ["Exercise hydration", "Fluid deficit"],
  },
  "heart-rate": {
    title: "Heart Rate Training Zones",
    route: "/heart-rate",
    accent: "#9d385a",
    tint: "#fcebf2",
    introduction: "Understand exercise intensity",
    description: "Explore adult maximum heart-rate estimates and how different methods describe training intensity.",
    topics: ["Maximum heart rate", "Intensity zones"],
  },
};

export const ONE_RM_EXERCISE_LABELS = ["Squat", "Bench Press", "Deadlift", "Overhead Press", "Row", "Pull-up/Chin-up"];

const row = (label, value, unit = "") => ({ label, value: String(value), unit });
const hasNumber = (value) => Number.isFinite(value) && value >= 0;
const positive = (value) => hasNumber(value) && value > 0;
const weightUnit = (system) => system === "imperial" ? "lb" : "kg";
const range = (min, max) => `${min}–${max}`;
const option = (label, rows) => ({ label, rows });

export function bmiImageResult(bmi, adult) {
  if (!adult || !positive(bmi)) return null;
  const { label, category, obesityClass } = classifyBMI(bmi, true);
  return {
    primary: [row(obesityClass?.label ?? label, formatAdultBmi(bmi), "kg/m²")],
    // The illustration only needs an approximate position in its display range.
    visual: { kind: "bmi", category, marker: Math.min(bmi, BMI_GAUGE_MAX), aboveScale: bmi > BMI_GAUGE_MAX },
    note: "Adult BMI is a screening measure. It cannot directly measure body fat or diagnose a condition.",
  };
}

export function calorieImageResult({ estimate, maintenance, resting, eligible }) {
  if (!eligible || !positive(estimate)) return null;
  const shown = round(estimate, 0);
  if (shown <= 0) return null;
  const shownMaintenance = positive(maintenance) ? round(maintenance, 0) : null;
  const shownResting = positive(resting) ? round(resting, 0) : null;
  const details = [];
  if (positive(shownMaintenance) && shownMaintenance !== shown) details.push(row("Maintenance EER", shownMaintenance, "kcal/day"));
  if (positive(shownResting)) details.push(row("Resting metabolic rate", shownResting, "kcal/day"));
  return {
    primary: [row("Goal-adjusted estimate", shown, "kcal/day")],
    optional: details.length ? {
      ...option("Include supporting energy estimates", details),
      visual: energyComparison({ estimate: shown, maintenance: shownMaintenance, resting: shownResting }),
    } : null,
    note: "A daily planning estimate for adults. Individual energy needs vary.",
  };
}

export function macroImageResult(protein, carbohydrates, fat) {
  const nutrients = [["Protein", protein], ["Carbohydrates", carbohydrates], ["Fat", fat]];
  if (!nutrients.every(([, value]) => hasNumber(value?.grams) && hasNumber(value?.percentage))) return null;
  const shares = nutrients.map(([, value]) => value.percentage);
  if (shares.reduce((sum, share) => sum + share, 0) <= 0 || shares.some((share) => share > 100)) return null;
  return {
    primary: nutrients.map(([label, value]) => row(label, value.grams, "g/day")),
    optional: option("Label the energy shares", nutrients.map(([label, value]) => row(label, value.percentage, "%"))),
    visual: { kind: "macros", shares },
    privacy: "The grams and proportions can suggest an approximate daily energy total.",
    note: "An illustrative daily distribution. Individual nutrition needs vary.",
  };
}

export function strengthImageResult(estimateKg, system, reps, exercise, customExercise) {
  if (!positive(estimateKg) || reps < 2 || !evaluateOneRmInputPolicy(reps).allowed) return null;
  const unit = weightUnit(system);
  const estimateInUnit = unit === "lb" ? kgToLb(estimateKg) : estimateKg;
  // Preserve the existing result-sharing eligibility at the smallest loads.
  if (!positive(round(estimateInUnit, 0))) return null;
  const visual = strengthLadder(estimateKg, unit);
  const estimate = visual?.entries[0].load ?? round(estimateInUnit, 1);
  const customName = exercise === "Other" ? validateCustomExerciseName(customExercise) : "";
  const name = customName || (ONE_RM_EXERCISE_LABELS.includes(exercise) ? exercise : "");
  const label = customName ? `Include the exercise name — ${customName}` : "Include the exercise name";
  return {
    primary: [row("Estimated one-rep maximum", estimate, unit)],
    optional: name ? {
      ...option(label, [row("Exercise", name)]),
      description: customName ? "Your entered exercise name will appear in the shared image." : undefined,
    } : null,
    visual,
    privacy: "The image includes illustrative load equivalents from 60% to 100% of the estimate.",
    note: "Estimated using the Brzycki equation. Illustrative loads use the unrounded estimate. Error tends to increase at higher repetition counts. A maximal lift is unnecessary.",
  };
}

export function referenceWeightImageResult(min, max, system, eligible) {
  if (!eligible || !positive(min) || !positive(max) || min > max) return null;
  const unit = weightUnit(system);
  const lower = round(min, 1);
  const upper = round(max, 1);
  return {
    primary: [row("Approximate weight range", range(lower.toFixed(1), upper.toFixed(1)), unit)],
    visual: referenceWeightRuler(lower, upper, unit),
    privacy: "A weight-for-height range can suggest your approximate height.",
    note: "Rounded weight endpoints for adult BMI 18.5 to under 25. Use this range as population context.",
  };
}

function waterValue(value) {
  return /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(String(value)) && hasNumber(Number(value));
}

export function dailyWaterImageResult(amount, system) {
  if (!waterValue(amount) || Number(amount) <= 0) return null;
  const unit = system === "imperial" ? "US fl oz" : "L";
  return {
    primary: [row("Total water reference", amount, `${unit}/day`)],
    visual: waterVessel(Number(amount), unit, true),
    note: "Total water includes food and beverages. This is an adult reference and individual fluid needs vary.",
  };
}

export function exerciseWaterImageResult(deficit, system, shortRecoveryRange) {
  if (!waterValue(deficit)) return null;
  const unit = system === "imperial" ? "US fl oz" : "L";
  const rapid = Number(deficit) > 0 && waterValue(shortRecoveryRange?.min) && waterValue(shortRecoveryRange?.max);
  return {
    primary: [row("Remaining estimated fluid deficit", deficit, unit)],
    optional: rapid
      ? option("Include the short-window recovery reference", [row("Short recovery only · drink gradually", range(shortRecoveryRange.min, shortRecoveryRange.max), unit)])
      : null,
    visual: waterVessel(Number(deficit), unit, false),
    note: "An estimate for this exercise session. Follow any fluid limits prescribed by your healthcare provider.",
  };
}

export function heartRateImageResult(predicted, percentRanges, isEntered) {
  if (isEntered || !positive(predicted) || !percentRanges) return null;
  const { moderate, vigorous } = percentRanges;
  return {
    primary: [row("Predicted maximum heart rate", predicted, "bpm")],
    optional: {
      ...option("Include percentage-of-maximum zones", [
        row("Moderate · % of maximum", range(moderate.min, moderate.max), "bpm"),
        row("Vigorous · % of maximum", range(vigorous.min, vigorous.max), "bpm"),
      ]),
      visual: heartRateSpectrum(predicted, percentRanges),
    },
    note: "Individual maximum heart rate may vary. Estimated zones provide training context and do not establish exercise readiness.",
  };
}

export function calculatorImageModel(kind, result, disclosure, includeSupporting) {
  const definition = CALCULATOR_IMAGES[kind];
  if (!definition || !Object.hasOwn(CALCULATOR_IMAGES, kind)) throw new Error("Unknown calculator image");
  const { route, title, accent, tint, introduction, description, topics } = definition;
  const identity = { kind, route, title, accent, tint, filename: `nutrisculpt-${route.slice(1)}.png` };
  if (!result || disclosure !== "results") return { ...identity, introduction, description, topics };
  const supporting = includeSupporting ? result.optional : null;
  return {
    ...identity,
    primary: result.primary,
    supporting: supporting?.rows ?? [],
    // Optional graphics travel with the same disclosure as their numerical rows.
    visual: result.visual ?? supporting?.visual,
    note: result.note,
  };
}

export function describeCalculatorImage(model) {
  if (!model.primary) return `NutriSculpt · ${model.title}. ${model.description}`;
  const rows = model.kind === "one-rm" ? [...model.supporting, ...model.primary] : [...model.primary, ...model.supporting];
  const descriptions = rows.map(({ label, value, unit }) => {
    const reading = model.kind === "bmi" ? speakBmi(value) : value;
    return `${label}: ${reading}${unit ? ` ${unit}` : ""}.`;
  });
  if (model.visual?.kind === "energy" && model.visual.equalMaintenance) {
    descriptions.push("The goal-adjusted estimate equals maintenance EER.");
  }
  const equivalents = model.visual?.kind === "strength"
    ? [`Illustrative load equivalents: ${model.visual.entries.map(({ percent, load }) => `${percent}% ${load} ${model.visual.unit}`).join(", ")}.`]
    : [];
  return [`NutriSculpt · ${model.title}.`, ...descriptions, ...equivalents, model.note].join(" ");
}
