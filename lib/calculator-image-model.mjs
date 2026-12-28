import {
  ADULT_WATER_AI, dailyWaterDisplay, literToFlOzHydration, supportedHydrationWeight, weightBasedDailyLiters,
  CALORIE_GOALS, compareEnteredTarget, calculatePercentMaxRanges, classifyBMI, displayableEnergy, evaluateAdultAmdr, evaluateOneRmInputPolicy,
  isValidMacroDistribution, kgToLb, methodById, round, validateCustomExerciseName,
} from "./calculators.mjs";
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
    description: "Explore estimated maintenance energy and how it differs from energy used at rest.",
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
    note: "Adult BMI is a screening measure. It cannot directly measure body fat or diagnose a condition. Life stage and muscle mass can affect interpretation.",
  };
}

export function calorieImageResult({ maintenance, resting, eligible, estimate = maintenance, goal, targetInput = "" }) {
  if (!eligible || estimate !== maintenance || !displayableEnergy(maintenance)) return null;
  const shown = Math.round(maintenance);
  const shownResting = displayableEnergy(resting) ? Math.round(resting) : null;
  const selected = CALORIE_GOALS.find(g => g.value === goal);
  const plan = compareEnteredTarget(maintenance, goal, targetInput);
  if (targetInput && !plan) return null;
  const maintenanceRow = row("Maintenance EER", shown, "kcal/day");
  const restingRow = shownResting ? row("Resting metabolic rate", shownResting, "kcal/day") : null;
  if (plan) {
    return {
      primary: [row(`${selected.label} · Entered target`, plan.target, "kcal/day")],
      optional: {
        ...option("Include supporting energy estimates", [maintenanceRow, restingRow].filter(Boolean)),
        visual: energyComparison({ maintenance: shown, resting: shownResting, enteredTarget: plan.target }),
      },
      privacy: "This includes your selected goal and the daily target you entered.",
      note: "Daily target entered by the user. NutriSculpt estimates maintenance and does not prescribe a change in intake.",
    };
  }
  return {
    primary: [maintenanceRow],
    optional: shownResting ? {
      ...option("Include supporting energy estimates", [restingRow]),
      visual: energyComparison({ maintenance: shown, resting: shownResting }),
    } : null,
    note: "2023 DRI maintenance estimate. Individual energy needs vary. No goal adjustment is applied.",
  };
}

export function macroImageResult(protein, carbohydrates, fat) {
  const nutrients = [["Protein", protein], ["Carbohydrates", carbohydrates], ["Fat", fat]];
  if (!nutrients.every(([, value]) => hasNumber(value?.grams) && hasNumber(value?.percentage))) return null;
  const shares = nutrients.map(([, value]) => value.percentage);
  const split = { protein: shares[0], carbs: shares[1], fat: shares[2] };
  if (!isValidMacroDistribution(split) || nutrients.some(([, value]) =>
    !Number.isSafeInteger(value.grams) || (value.grams === 0) !== (value.percentage === 0))) return null;
  return {
    primary: nutrients.map(([label, value]) => row(label, value.grams, "g/day")),
    optional: option("Label the energy shares", nutrients.map(([label, value]) => row(label, value.percentage, "%"))),
    visual: { kind: "macros", shares },
    privacy: "The grams and proportions can suggest an approximate daily energy total.",
    note: evaluateAdultAmdr(split).withinRange
      ? "An illustrative daily distribution. Individual nutrition needs vary."
      : "This example falls outside one or more adult macronutrient ranges. Individual needs vary.",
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
    note: "Estimated using the Brzycki equation. Illustrative loads use the unrounded estimate. Accuracy varies by exercise, effort and repetition count. No maximal lift is needed.",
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
    note: "Rounded weight endpoints for adult BMI 18.5 to under 25. This screening interval cannot set a personal target. Life stage can affect interpretation.",
  };
}

// Standalone daily water only. Keep the raw measurement and unrounded
// volume out of the shared model, even when the vessel is drawn to scale.
export function surveyWaterImageResult(weightKg, system, populationAmount) {
  if (!supportedHydrationWeight(weightKg)) return null;
  const display = dailyWaterDisplay(weightBasedDailyLiters(weightKg), system);
  if (!display) return null;
  const population = dailyWaterImageResult(populationAmount, system, "population");
  const unit = system === "imperial" ? "US fl oz" : "L";
  return {
    primary: [row("Weight-based comparison", display.value, display.unit)],
    visual: waterVessel(Number(display.value), unit, true),
    optional: population ? {
      ...option("Include the population reference", [row("Population reference", populationAmount, display.unit)]),
      description: "This comparison may suggest your reference group.",
    } : null,
    privacy: "The weight-based figure can suggest your approximate weight. Your weight is omitted.",
    note: "Approximate survey comparison for total water from food and beverages. Individual needs vary. This is not a drinking target.",
  };
}

export function dailyWaterImageResult(amount, system, basis) {
  if (basis !== "population" || !["metric", "imperial"].includes(system)) return null;
  const liters = Object.values(ADULT_WATER_AI).find(value => dailyWaterDisplay(value, system).value === amount);
  if (liters == null) return null;
  const unit = system === "imperial" ? "US fl oz" : "L";
  return {
    primary: [row("Total water reference", amount, `${unit}/day`)],
    visual: waterVessel(system === "imperial" ? literToFlOzHydration(liters) : liters, unit, true),
    note: "National Academies population Adequate Intake includes food and beverages. Use for comparison only. Individual needs vary.",
  };
}

// Legacy callers may pass a formatted deficit or a recovery range. Neither
// establishes eligibility for a personal exercise image.
export function exerciseWaterImageResult() {
  return null;
}

export function heartRateImageResult(predicted, percentRanges, isEntered, methodId) {
  const method = methodById(methodId);
  if (isEntered || !method || !positive(predicted) || !percentRanges) return null;
  const expected = calculatePercentMaxRanges(predicted);
  if (!expected || !["moderate", "vigorous"].every((key) =>
    percentRanges[key]?.min === expected[key].min && percentRanges[key]?.max === expected[key].max)) return null;
  const { moderate, vigorous } = expected;
  return {
    primary: [row("Predicted maximum heart rate", Math.round(predicted), "bpm")],
    optional: {
      ...option("Include percentage-of-maximum zones", [
        row("Moderate · % of maximum", range(moderate.min, moderate.max), "bpm"),
        row("Vigorous · % of maximum", range(vigorous.min, vigorous.max), "bpm"),
      ]),
      visual: heartRateSpectrum(predicted, percentRanges),
    },
    note: `${methodId === "standard" ? "Traditional (220 − age)" : method.short} estimate. Individual maximum heart rate may vary. These zones cannot establish exercise readiness.`,
  };
}

export function calculatorImageModel(kind, result, disclosure, includeSupporting) {
  const definition = CALCULATOR_IMAGES[kind];
  if (!definition || !Object.hasOwn(CALCULATOR_IMAGES, kind)) throw new Error("Unknown calculator image");
  const { route, title, accent, tint, introduction, description, topics } = definition;
  const identity = { kind, route, title, accent, tint, filename: `nutrisculpt-${route.slice(1)}.png` };
  if (!result || disclosure !== "results") {
    return { ...identity, introduction, description, topics };
  }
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
  const equivalents = model.visual?.kind === "strength"
    ? [`Illustrative load equivalents: ${model.visual.entries.map(({ percent, load }) => `${percent}% ${load} ${model.visual.unit}`).join(", ")}.`]
    : [];
  return [`NutriSculpt · ${model.title}.`, ...descriptions, ...equivalents, model.note].join(" ");
}
