// Pure calculation helpers shared by the calculators and their tests.
// These are deliberately free of React/DOM code so they can be tested
// deterministically with `node --test`.

export const round = (value, digits = 1) => {
  const p = Math.pow(10, digits);
  return Math.round(value * p) / p;
};

// Use the exact definition of a pound throughout, including hydration.
export const LB_TO_KG = 0.45359237;
export const KG_PER_LB = 1 / LB_TO_KG;
export const FL_OZ_TO_ML = 29.5735295625;
export const FL_OZ_PER_L = 1000 / FL_OZ_TO_ML;
export const CUPS_PER_L = FL_OZ_PER_L / 8;

export const kgToLb = (kg) => kg / LB_TO_KG;
export const lbToKg = (lb) => lb * LB_TO_KG;

// ---------------------------------------------------------------------------
// Exact unit-conversion constants and helpers (Transformation input boundary).
//
// Exact standard conversions:
//   1 lb = 0.45359237 kg
//   1 inch = 2.54 cm
//   1 foot = 12 inches
//
// Canonical internal units: weight → kilograms, height → centimeters,
// waist → centimeters. These helpers normalize at the input boundary so a
// single calculation path serves both Metric and Imperial.
// ---------------------------------------------------------------------------

export const KG_PER_LB_EXACT = KG_PER_LB;
export const CM_PER_INCH = 2.54;
export const INCHES_PER_FOOT = 12;

export const kgToLbExact = kgToLb;
export const lbToKgExact = lbToKg;

// A predominant intensity does not specify a minute-by-minute breakdown.
export function quickAerobicComparison(duration, intensity) {
  if (!duration || duration === "unsure") {
    return { text: "Your answers don't provide enough detail for a reliable comparison.", type: "neutral" };
  }
  if (duration === "none" || duration === "lt75") {
    return { text: "Your reported activity may be below the general adult recommendation.", type: "below" };
  }
  if (duration === "75_149") {
    return { text: "This range could fall below or reach 150 moderate-equivalent minutes. Enter moderate and vigorous minutes separately to compare.", type: "uncertain" };
  }
  if (["150_299", "gte300"].includes(duration) && ["moderate", "vigorous"].includes(intensity)) {
    return { text: "If all reported minutes were moderate or vigorous, the total reaches at least 150 moderate-equivalent minutes. An exact comparison needs separate minutes.", type: "minimum" };
  }
  return { text: "The intensity breakdown is needed for a more precise guideline comparison.", type: "uncertain" };
}

export function moderateEquivalentMinutes(moderate, vigorous) {
  if (![moderate, vigorous].every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  const total = moderate + 2 * vigorous;
  return Number.isSafeInteger(total) ? total : null;
}

// ---------------------------------------------------------------------------
// Shared finite-number parser (input reliability foundation).
//
// Calculator input handlers receive raw values from <input type="number">:
// blank → null, a number, or NaN (e.g. "abc", "7.", "7.5"). Blank and zero
// must remain distinct states, and NaN/Infinity must never reach calculation
// or rendering.
//
// parseFiniteNumber returns:
//   null  → blank / null / undefined / non-numeric / NaN / ±Infinity
//   number → a finite parsed number (zero is a valid number)
// ---------------------------------------------------------------------------

export const parseFiniteNumber = (value) => {
  if (value == null) return null;
  const trimmed = String(value).trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

export const cmToIn = (cm) => cm / CM_PER_INCH;
export const inToCm = (inches) => inches * CM_PER_INCH;

export const cmToFeetInches = (cm) => {
  if (!Number.isFinite(cm) || cm <= 0) return { ft: 0, inches: 0 };
  const totalInches = cm / CM_PER_INCH;
  const ft = Math.floor(totalInches / INCHES_PER_FOOT);
  const inches = totalInches % INCHES_PER_FOOT;
  return { ft, inches };
};

// Round only for a displayed feet/inches pair, including raw-input PDF rows.
export function displayFeetInches(cm) {
  const { ft, inches } = cmToFeetInches(cm);
  const shown = round(inches, 1);
  return shown === 12 ? { ft: ft + 1, inches: 0 } : { ft, inches: shown };
}

export const feetInchesToCm = (ft, inches) => {
  if (!Number.isInteger(ft) || ft < 0 || !Number.isFinite(inches) || inches < 0 || inches >= 12) return null;
  const cm = (ft * INCHES_PER_FOOT + inches) * CM_PER_INCH;
  return Number.isFinite(cm) ? cm : null;
};
export const literToOz = (liters) => (liters * 1000) / FL_OZ_TO_ML;
export const literToCups = (liters) => liters * CUPS_PER_L;
export const ozToLiter = (oz) => (oz * FL_OZ_TO_ML) / 1000;
export const cupsToLiter = (cups) => cups / CUPS_PER_L;

// ---------------------------------------------------------------------------
// Hydration
//
// Reference values are population Adequate Intakes (AI) for total water from
// all beverages and food (Institute of Medicine, 2005). They describe a
// population, not an individual prescription.
//
// Sex-specific adult AI values apply from age 19. Pregnancy and lactation are
// separate life-stage references; there is no combined AI for both together.
// ---------------------------------------------------------------------------

export const ADULT_WATER_AI = {
  male: 3.7,
  female: 2.7,
  pregnancy: 3.0,
  lactation: 3.8,
};

export function waterReferenceFor({ sex, pregnant = false, breastfeeding = false }) {
  // Require an explicit sex selection; do not fall back to female.
  if (sex !== "male" && sex !== "female") {
    return null;
  }
  // Pregnancy and lactation are separate life-stage references; there is no
  // published combined AI for both together. They apply to female only.
  if (pregnant && breastfeeding) {
    return null;
  }
  if (pregnant) {
    if (sex !== "female") return null;
    return { total: ADULT_WATER_AI.pregnancy, basis: "pregnancy" };
  }
  if (breastfeeding) {
    if (sex !== "female") return null;
    return { total: ADULT_WATER_AI.lactation, basis: "lactation" };
  }
  return {
    total: sex === "male" ? ADULT_WATER_AI.male : ADULT_WATER_AI.female,
    basis: sex === "male" ? "adult male" : "adult female",
  };
}

// Life-stage selection for the daily hydration calculator.
// "pregnant" and "breastfeeding" use fixed National Academies population
// Adequate Intake references for total water from food and beverages; body
// weight is not required. There is no published combined reference for both
// together, so "both", "neither", and an unselected life stage return null
// (the weight-based observational reference covers "neither" instead).
export function lifeStageWaterReference(lifeStage) {
  if (lifeStage === "pregnant") {
    return { basis: "pregnancy", liters: ADULT_WATER_AI.pregnancy };
  }
  if (lifeStage === "breastfeeding") {
    return { basis: "lactation", liters: ADULT_WATER_AI.lactation };
  }
  return null;
}

// Convert one unrounded litre value into every displayed unit, rounding each
// only once so the units stay mathematically consistent.
export function waterUnits(liters) {
  if (!Number.isFinite(liters) || liters <= 0) return null;
  return {
    liters: round(liters, 1),
    ml: round(liters * 1000, 0),
    oz: round(literToOz(liters), 0),
    cups: round(literToCups(liters), 1),
  };
}

// ---------------------------------------------------------------------------
// Hydration: daily weight-based reference (observational, not a prescription)
//
// Source: Analysis of the Australian 2011–2013 National Nutrition and
// Physical Activity Survey (published 2021, DOI: 10.1111/1747-0080.12697).
// Adult population median total-water intake: 35.5 mL/kg/day (IQR 26.1–47.8
// mL/kg/day). These are observed intakes, not established individual
// requirements, not a minimum threshold, and not a drinking-water target.
// ---------------------------------------------------------------------------

// Weight-based total-water reference in mL/day: body weight (kg) × 35.5.
// Returns null for invalid/non-positive weight.
export function weightBasedDailyReference(weightKg) {
  const liters = weightBasedDailyLiters(weightKg);
  if (liters == null) return null;
  return {
    mlPerDay: round(weightKg * 35.5, 0),
    litersPerDay: round(liters, 1),
  };
}

// Convert each comparison independently before rounding for display.
export function weightBasedDailyReferenceUnits(weightKg) {
  const ref = weightBasedDailyReference(weightKg);
  if (!ref) return null;
  const liters = weightBasedDailyLiters(weightKg);
  return {
    liters: ref.litersPerDay,
    ml: ref.mlPerDay,
    oz: round(literToFlOzHydration(liters), 0),
    cups: round(literToCups(liters), 1),
  };
}

// Canonical (unrounded) daily litres for the weight-based reference.
// All unit displays are derived from this single value so repeated unit
// switching cannot introduce conversion drift.
export function weightBasedDailyLiters(weightKg) {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return null;
  const liters = (weightKg * 35.5) / 1000;
  return Number.isFinite(liters) ? liters : null;
}

// The daily reference is approximate. Round each display unit independently
// from canonical litres, never from the rounded litre label.
export function formatLiters(liters) {
  return round(liters, 1).toFixed(1);
}

export function dailyWaterDisplay(liters, unitSystem) {
  if (!isHydrationUnit(unitSystem) || !Number.isFinite(liters) || liters <= 0) return null;
  const flOz = round(literToFlOzHydration(liters), 1);
  const ml = round(liters * 1000, 0);
  const cups = round(literToCups(liters), 1);
  if (![flOz, ml, cups].every(Number.isFinite)) return null;
  const litersText = formatLiters(liters);
  const imperial = unitSystem === "imperial";
  return {
    system: unitSystem,
    value: imperial ? flOz.toFixed(1) : litersText,
    unit: imperial ? "US fl oz/day" : "L/day",
    flOz,
    ml,
    cups,
    liters,
    litersText,
  };
}

const isHydrationUnit = (unit) => unit === "metric" || unit === "imperial";

// Reuse the site's supported weight entry range (transformation-session.mjs).
// This checks data entry only. It cannot establish fitness for a recovery plan.
export const supportedHydrationWeight = (kg) => Number.isFinite(kg) && kg >= 20 && kg <= 300;

// Display string for a weight input in the selected unit system. Values are
// derived from the canonical kilograms; rounded text is never re-parsed, so
// switching units repeatedly preserves the exact physical weight.
export function formatWeightInput(weightKg, unitSystem) {
  if (!Number.isFinite(weightKg) || !isHydrationUnit(unitSystem)) return "";
  const value = unitSystem === "imperial" ? kgToLbHydration(weightKg) : weightKg;
  const rounded = round(value, 1);
  return Number.isFinite(rounded) ? String(rounded || value) : "";
}

// Display string for a fluid-volume input (canonical litres) in the selected
// unit system: whole mL (metric) or US fl oz to 1 dp (imperial).
export function formatFluidInput(liters, unitSystem) {
  if (!Number.isFinite(liters) || !isHydrationUnit(unitSystem)) return "";
  const imperial = unitSystem === "imperial";
  const value = imperial ? literToFlOzHydration(liters) : liters * 1000;
  const rounded = round(value, imperial ? 1 : 0);
  return Number.isFinite(rounded) ? String(rounded || value) : "";
}

// Round only the final reading in the requested unit. A measured zero is valid.
export function fluidVolumeDisplay(liters, unitSystem) {
  if (!Number.isFinite(liters) || liters < 0 || !isHydrationUnit(unitSystem)) return null;
  const imperial = unitSystem === "imperial";
  const value = imperial ? literToFlOzHydration(liters) : liters;
  const rounded = round(value, imperial ? 1 : 2);
  if (!Number.isFinite(rounded)) return null;
  return {
    value: value > 0 && rounded === 0
      ? imperial ? "<0.1" : "<0.01"
      : imperial ? rounded.toFixed(1) : String(rounded),
    unit: imperial ? "US fl oz" : "L",
  };
}

export function fluidRateDisplay(litersPerHour, unitSystem) {
  const volume = fluidVolumeDisplay(litersPerHour, unitSystem);
  return volume && { value: volume.value, unit: `${volume.unit}/hour` };
}

// Display value + unit for acute body mass change (canonical kg).
export function massChangeDisplay(bodyMassChangeKg, unitSystem) {
  if (!Number.isFinite(bodyMassChangeKg) || !isHydrationUnit(unitSystem)) return null;
  if (unitSystem === "imperial") {
    return { value: round(kgToLbHydration(bodyMassChangeKg), 1), unit: "lb" };
  }
  return { value: round(bodyMassChangeKg, 2), unit: "kg" };
}

// ---------------------------------------------------------------------------
// Exercise hydration: short-session mass balance, NATA (2017), Table 2.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC5634236/
// Field measurement limitations: Baker (2017), Table 3.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC5371639/
//
// Body mass change approximates fluid change: ~1 kg acute mass change ≈
// 1 L fluid. Sweat loss = pre − post + fluid consumed − urine passed.
// Sweat rate = sweat loss / exercise duration (hours). These calculations
// alone do not establish the applicability of any fluid replacement rule.
// ---------------------------------------------------------------------------

// Imperial conversion helpers (canonical internal units: kg, L, minutes).
// Exact definitions: 1 lb = 0.45359237 kg; 1 US fl oz = 29.5735295625 mL.
export const lbToKgHydration = lbToKg;
export const kgToLbHydration = kgToLb;
export const flOzToLiterHydration = ozToLiter;
export const literToFlOzHydration = literToOz;

// Canonical session arithmetic for verification. No personalised recovery
// quantity is authorised. Only recorded measurements may reach the page.
export function exerciseHydrationCalculation({
  preWeightKg,
  postWeightKg,
  fluidConsumedL,
  urinePassedL,
  durationMinutes,
}) {
  if (!supportedHydrationWeight(preWeightKg) || !supportedHydrationWeight(postWeightKg)) return null;

  // Ask for a unit/decimal check if interpreting the larger reading as pounds
  // would bring the two weights closer. Never auto-correct either reading.
  const larger = Math.max(preWeightKg, postWeightKg);
  const smaller = Math.min(preWeightKg, postWeightKg);
  if (Math.abs(lbToKgHydration(larger) - smaller) < larger - smaller) return null;

  for (const liters of [fluidConsumedL, urinePassedL]) {
    if (liters != null && (!Number.isFinite(liters) || liters < 0 || liters * 1000 > Number.MAX_SAFE_INTEGER)) return null;
  }
  // The existing duration control accepts sessions of at least one minute.
  const hasDuration = durationMinutes != null;
  if (hasDuration && (!Number.isFinite(durationMinutes) || durationMinutes < 1)) return null;

  const bodyMassChangeKg = postWeightKg - preWeightKg;
  const bodyMassChangePct = (bodyMassChangeKg / preWeightKg) * 100;
  const remainingDeficitL = bodyMassChangeKg < 0 ? -bodyMassChangeKg : 0;

  // Even with unknown urine, a gain greater than known intake cannot
  // balance under this approximation. A gain on its own is not an error.
  if (fluidConsumedL != null && preWeightKg + fluidConsumedL < postWeightKg) return null;
  let sweatLossL = null;
  let sweatRateLph = null;
  if (fluidConsumedL != null && urinePassedL != null) {
    // Recognise an exactly balanced weigh-in (e.g. 70.1 kg - 0.1 L = 70 kg)
    // without rounding either input or masking a small negative difference.
    const netIntakeL = fluidConsumedL - urinePassedL;
    sweatLossL = bodyMassChangeKg !== 0 && preWeightKg + netIntakeL === postWeightKg
      ? 0
      : netIntakeL - bodyMassChangeKg;
    if (!Number.isFinite(sweatLossL) || sweatLossL < 0) return null;
    if (hasDuration) {
      sweatRateLph = sweatLossL / (durationMinutes / 60);
      if (!Number.isFinite(sweatRateLph)) return null;
    }
  }

  return {
    bodyMassChangeKg,
    bodyMassChangePct,
    bodyMassLossPct: bodyMassChangePct < 0 ? -bodyMassChangePct : 0,
    remainingDeficitL,
    sweatLossL,
    sweatRateLph,
    hasDuration,
    rapidRehydration: null,
  };
}

// Narrow review population, not clinical cutoffs. See scientific-standards.md.
// Only the review tests consume the numeric estimate. No client option can
// switch the public projection below to a personal sweat or recovery result.
export function reviewSweatAssessment(input) {
  const record = exerciseHydrationCalculation(input);
  if (!record) return { status: "invalid", measurements: null, estimate: null };

  const { bodyMassChangeKg, bodyMassChangePct, bodyMassLossPct, sweatLossL, sweatRateLph } = record;
  const measurements = { bodyMassChangeKg, bodyMassChangePct, bodyMassLossPct };
  const hold = (status) => ({ status, measurements, estimate: null });
  if (sweatLossL == null) return hold("missing-fluid");
  if (sweatRateLph == null) return hold("missing-duration");
  if (bodyMassChangeKg > 0) return hold("gain");
  if (input.durationMinutes < 30 || input.durationMinutes > 120) return hold("duration");
  if (input.eligibleAdult !== true || input.hasRestriction !== false) return hold("population");
  if (input.protocolConfirmed !== true) return hold("protocol");

  // Require a review if the result depends on subtracting urine from
  // an unusually large gross balance (including offsetting unit mistakes).
  const hours = input.durationMinutes / 60;
  const grossLoss = input.fluidConsumedL - bodyMassChangeKg;
  // Compare in the original mass/volume scale. Allow only floating-point
  // noise from conversion and subtracting close weights (80 to 78.4 = 2%).
  // This never changes the measurements or the estimated loss or rate.
  const epsilon = 4 * Number.EPSILON * input.preWeightKg;
  if (-bodyMassChangeKg >= input.preWeightKg * 0.02 - epsilon ||
      sweatLossL < 0.5 * hours - epsilon || sweatLossL > 3 * hours + epsilon ||
      grossLoss > 4 * hours + epsilon) {
    return hold("review");
  }
  return { status: "complete", measurements, estimate: { sweatLossL, sweatRateLph } };
}

export function publicExerciseMeasurements(input) {
  const { status, measurements } = reviewSweatAssessment(input);
  return measurements && { ...measurements, status };
}

// The workout page uses net mass change only. Never infer drinks, urine,
// sweat rate or a replacement volume from the workout context.
export function workoutRecoveryContext({
  durationMinutes, intensity, environment, recoveryWindow, preWeightKg, postWeightKg,
  eligibleAdult, hasRestriction, protocolConfirmed, incompleteNumber,
}) {
  const hold = (status) => ({ status, measurements: null });
  if (hasRestriction !== false) return hold("restricted");
  if (incompleteNumber || (durationMinutes != null &&
      (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > Number.MAX_SAFE_INTEGER))) {
    return hold("invalid");
  }
  for (const mass of [preWeightKg, postWeightKg]) {
    if (mass != null && !supportedHydrationWeight(mass)) return hold("invalid");
  }
  const pair = preWeightKg != null && postWeightKg != null;
  const record = pair ? exerciseHydrationCalculation({ preWeightKg, postWeightKg }) : null;
  if (pair && !record) return hold("invalid");
  if (!durationMinutes || !["light", "moderate", "vigorous"].includes(intensity) ||
      !["cool", "moderate", "hot-humid"].includes(environment) ||
      !["normal", "short"].includes(recoveryWindow)) return hold("context");
  if (!pair) return hold(preWeightKg == null && postWeightKg == null ? "unmeasured" : "partial");

  const { bodyMassChangeKg, bodyMassChangePct, bodyMassLossPct } = record;
  // Retain the R1-D2 review boundary. A large change in either direction
  // merits a recheck, not an extrapolation to a drinking quantity.
  const epsilon = 4 * Number.EPSILON * preWeightKg;
  if (Math.abs(bodyMassChangeKg) >= preWeightKg * 0.02 - epsilon ||
      -bodyMassChangeKg > 4 * (durationMinutes / 60) + epsilon) return hold("review");
  if (eligibleAdult !== true || protocolConfirmed !== true) return hold("unconfirmed");
  return {
    status: bodyMassChangeKg > 0 ? "gain" : bodyMassChangeKg < 0 ? "loss" : "stable",
    measurements: { bodyMassChangeKg, bodyMassChangePct, bodyMassLossPct },
  };
}

// Internal evaluation only. No page, announcement, chart or image consumes
// this function. NATA (2017) distinguishes limited recovery (<4 h). SDA's
// 125–150% example concerns the remaining deficit over approximately 2–4 h.
// Require independent confirmation of timing and starting hydration.
export function reviewShortRecovery(input) {
  const { status, measurements } = workoutRecoveryContext(input);
  if (status !== "loss" || input.recoveryWindow !== "short" || input.hydratedStart !== true ||
      !Number.isFinite(input.hoursUntilNextWorkout) || input.hoursUntilNextWorkout < 2 ||
      input.hoursUntilNextWorkout >= 4 || input.durationMinutes < 30 || input.durationMinutes > 120 ||
      input.intensity !== "moderate" || input.environment !== "moderate") return null;

  // Approximate net kg lost as litres at the immediate post-workout weigh-in.
  // In-session intake is already reflected on the scale. Never add it again.
  const remainingDeficitL = -measurements.bodyMassChangeKg;
  return { remainingDeficitL, minL: remainingDeficitL * 1.25, maxL: remainingDeficitL * 1.5 };
}

// ---------------------------------------------------------------------------
// Heart rate
//
// Adult age-predicted maximum heart rate methods. All methods are estimates
// with wide individual variation; a measured maximum is more accurate.
// ---------------------------------------------------------------------------

export const MAX_HR_METHODS = [
  {
    id: "tanaka",
    name: "Tanaka (208 − 0.7 × age)",
    short: "Tanaka",
    formula: (age) => 208 - 0.7 * age,
    requiresSex: false,
    note: "An adult population estimate with individual variation.",
  },
  {
    id: "standard",
    name: "Traditional (220 − age)",
    short: "220 − age",
    formula: (age) => 220 - age,
    requiresSex: false,
    note: "Widely used but less accurate, especially in older adults.",
  },
  {
    id: "gulati",
    name: "Gulati (206 − 0.88 × age)",
    short: "Gulati",
    formula: (age) => 206 - 0.88 * age,
    requiresSex: "female",
    note: "Derived in women; not validated for men.",
  },
];

export const HR_INTENSITY_RANGES = {
  // Percent-of-maximum-heart-rate reference bands (method-specific; do not
  // apply to Heart Rate Reserve).
  percentMax: {
    moderate: { min: 65, max: 75 },
    vigorous: { min: 76, max: 96 },
  },
  // Heart Rate Reserve / Karvonen reference bands.
  hrr: {
    moderate: { min: 40, max: 59 },
    vigorous: { min: 60, max: 89 },
  },
};

export function methodById(methodId) {
  return MAX_HR_METHODS.find((m) => m.id === methodId) || null;
}

export function predictMaxHR({ methodId, age, sex }) {
  const method = methodById(methodId);
  if (!method) return null;
  // Tanaka and 220−age do not require sex; Gulati is women-only.
  if (method.requiresSex && sex !== method.requiresSex) return null;
  if (!isHeartRateAge(age)) return null;
  const value = method.formula(age);
  return Number.isFinite(value) && value > 0 ? value : null;
}

// Calculator input limits, not clinical reference intervals. The broader
// Snapshot has its own minimum age of 20 for adult body measurements.
export const isHeartRateAge = (age) => Number.isInteger(age) && age >= 18 && age <= 120;
export const RESTING_HR_MIN = 30;
export const RESTING_HR_MAX = 120;
export const validRestingHR = (value) =>
  Number.isInteger(value) && value >= RESTING_HR_MIN && value <= RESTING_HR_MAX;

// Inclusive whole-bpm endpoints. Round each raw bound to nearest (ties up).
// If both inner bounds round to the same beat, move each inward. Never
// extend a band across the source gap, or present a single-beat range.
function intensityBands(maximum, resting, fractions) {
  if (!Number.isFinite(maximum) || maximum <= resting || maximum > 250) return null;
  const at = (pct) => resting + (maximum - resting) * pct / 100;
  const lowerEnd = at(fractions.moderate.max);
  const upperStart = at(fractions.vigorous.min);
  const collision = Math.round(lowerEnd) === Math.round(upperStart);
  const moderate = {
    min: Math.round(at(fractions.moderate.min)),
    max: collision ? Math.floor(lowerEnd) : Math.round(lowerEnd),
  };
  const vigorous = {
    min: collision ? Math.ceil(upperStart) : Math.round(upperStart),
    max: Math.round(at(fractions.vigorous.max)),
  };
  if (moderate.min <= resting || moderate.min >= moderate.max ||
      moderate.max >= vigorous.min || vigorous.min >= vigorous.max ||
      vigorous.max > maximum) return null;
  return { moderate, vigorous };
}

export function calculatePercentMaxRanges(maxHR) {
  return intensityBands(maxHR, 0, HR_INTENSITY_RANGES.percentMax);
}

export function calculateHrrRanges(maxHR, restingHR) {
  return validRestingHR(restingHR)
    ? intensityBands(maxHR, restingHR, HR_INTENSITY_RANGES.hrr)
    : null;
}

// Backward-compatible zone table retained for any legacy consumers. New code
// should use calculatePercentMaxRanges / calculateHrrRanges instead.
const roundPct = (base, pct) => Math.round(base * (pct / 100));
export const HR_ZONES_LEGACY = [
  {
    zone: 1,
    name: "Recovery",
    percentage: { min: 50, max: 60 },
  },
  {
    zone: 2,
    name: "Aerobic Base",
    percentage: { min: 60, max: 70 },
  },
  {
    zone: 3,
    name: "Aerobic",
    percentage: { min: 70, max: 80 },
  },
  {
    zone: 4,
    name: "Lactate Threshold",
    percentage: { min: 80, max: 90 },
  },
  {
    zone: 5,
    name: "Maximal Effort",
    percentage: { min: 90, max: 100 },
  },
];

export function computeHrZones({ maxHR, restingHR, zones }) {
  if (!zones || !zones.length) return null;
  if (!Number.isFinite(maxHR) || maxHR <= 0) return null;
  return zones.map((zone) => {
    const min = roundPct(maxHR, zone.percentage.min);
    const max = roundPct(maxHR, zone.percentage.max);
    return {
      ...zone,
      maxHR: { min, max },
      karvonen: restingHR != null && Number.isFinite(restingHR) && maxHR > restingHR
        ? {
            min: Math.round(restingHR + (zone.percentage.min / 100) * (maxHR - restingHR)),
            max: Math.round(restingHR + (zone.percentage.max / 100) * (maxHR - restingHR)),
          }
        : null,
    };
  });
}

export function validateHeartRateInputs({
  age,
  restingHR,
  maxHR,
  useCustomMaxHR,
  methodId,
  sex,
}) {
  const errors = {};
  const method = methodById(methodId);

  if (!isHeartRateAge(age)) errors.age = "Enter your age in whole years from 18 to 120.";
  if (useCustomMaxHR) {
    if (!Number.isInteger(maxHR) || maxHR < 120 || maxHR > 250) {
      errors.maxHR = "Enter a whole measured maximum from 120 to 250 bpm.";
    }
  } else if (!method) {
    errors.method = "Invalid calculation method.";
  } else if (method.requiresSex && sex !== method.requiresSex) {
    errors.sex = "Gulati was derived in women. Check the equation input or choose another method.";
  } else if (sex && sex !== "male" && sex !== "female") {
    errors.sex = "Select a valid sex.";
  }

  const predicted = Object.keys(errors).length ? null
    : useCustomMaxHR ? maxHR : predictMaxHR({ methodId, age, sex });
  if (restingHR != null) {
    if (!validRestingHR(restingHR)) {
      errors.restingHR = "Enter a whole resting pulse from 30 to 120 bpm or leave it blank.";
    } else if (predicted != null && restingHR >= predicted) {
      errors.reserve = "Maximum heart rate must be higher than resting heart rate.";
    } else if (predicted != null && !calculateHrrRanges(predicted, restingHR)) {
      errors.reserve = "The reserve is too small to show distinct whole-beat ranges.";
    }
  }
  return { valid: Object.keys(errors).length === 0, errors, predicted, method };
}

// ---------------------------------------------------------------------------
// One-repetition maximum
// ---------------------------------------------------------------------------

export const ONE_RM_FORMULAS = [
  {
    id: "brzycki",
    name: "Brzycki",
    formula: (weight, reps) => (weight * 36) / (37 - reps),
    note: "Widely used; most stable at low repetitions.",
  },
  {
    id: "epley",
    name: "Epley",
    formula: (weight, reps) => weight * (1 + reps / 30),
    note: "Common alternative; tends to read slightly higher at low reps.",
  },
  {
    id: "lander",
    name: "Lander",
    formula: (weight, reps) => weight / (1.013 - 0.0267123 * reps),
    note: "Validated in several submaximal studies.",
  },
  {
    id: "lombardi",
    name: "Lombardi",
    formula: (weight, reps) => weight * Math.pow(reps, 0.1),
    note: "Simple power-law model.",
  },
  {
    id: "mayhew",
    name: "Mayhew",
    formula: (weight, reps) => (100 * weight) / (52.2 + 41.9 * Math.exp(-0.055 * reps)),
    note: "Exponential model; can read high at very low reps.",
  },
  {
    id: "oconnor",
    name: "O'Conner",
    formula: (weight, reps) => weight * (1 + 0.025 * reps),
    note: "Linear model; tends to underestimate at higher reps.",
  },
  {
    id: "wathan",
    name: "Wathan",
    formula: (weight, reps) => (100 * weight) / (48.8 + 53.8 * Math.exp(-0.075 * reps)),
    note: "Exponential model; often performs well across a wide range.",
  },
];

export const PRIMARY_ONE_RM_ID = "brzycki";
export const ONE_RM_RELIABLE_MAX_REPS = 10;
export const ONE_RM_UNSUPPORTED_MAX_REPS = 15;

// NutriSculpt product applicability policy for repetition counts.
//
// 1 rep: record the load without estimating a maximum.
// 2–10 reps: better-supported range (estimate allowed).
// 11–15 reps: lower-confidence warning (estimate allowed).
// >15 reps: unsupported (no estimate).
//
// 15 is a NutriSculpt product boundary, not a universal biological cutoff.
// Evidence supports substantially greater caution once rep counts exceed
// about 10; no exact biological cutoff is implied.
export function evaluateOneRmInputPolicy(reps) {
  if (!Number.isFinite(reps) || !Number.isInteger(reps) || reps < 1) {
    return { allowed: false, level: "invalid", label: "Invalid reps" };
  }
  if (reps === 1) {
    return { allowed: true, level: "recorded", label: "Recorded load" };
  }
  if (reps <= ONE_RM_RELIABLE_MAX_REPS) {
    return {
      allowed: true,
      level: "recommended",
      label: "Better-supported range",
      note: "Estimates are generally more dependable when based on 10 or fewer repetitions.",
    };
  }
  if (reps <= ONE_RM_UNSUPPORTED_MAX_REPS) {
    return {
      allowed: true,
      level: "caution",
      label: "Lower-confidence estimate",
      note: "Prediction error tends to increase at higher repetition counts. Treat this result as a rough programming estimate.",
    };
  }
  return {
    allowed: false,
    level: "unsupported",
    label: "Not supported",
    note: "For a more useful 1RM estimate, use a load you can perform for 15 or fewer repetitions. Estimates are better supported at 10 or fewer.",
  };
}

export function estimateOneRM(weight, reps, formulaId = PRIMARY_ONE_RM_ID) {
  if (!Number.isFinite(weight) || weight <= 0) return null;
  if (!Number.isFinite(reps) || reps < 1 || !Number.isInteger(reps)) return null;
  const formula = ONE_RM_FORMULAS.find((f) => f.id === formulaId);
  if (!formula) return null;
  // One repetition records the load. No equation may raise it to a prediction.
  if (reps === 1) return weight;
  if (formula.id === "brzycki" && reps >= 37) return null;
  const value = formula.formula(weight, reps);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function estimateAllOneRM(weight, reps) {
  if (!Number.isFinite(weight) || weight <= 0) return null;
  if (!Number.isFinite(reps) || reps < 1 || !Number.isInteger(reps)) return null;
  if (reps === 1) return null;
  const out = {};
  for (const formula of ONE_RM_FORMULAS) {
    const value = estimateOneRM(weight, reps, formula.id);
    if (value !== null) out[formula.id] = value;
  }
  return out;
}

export function oneRmReliability(reps) {
  if (!Number.isFinite(reps) || reps < 2 || !Number.isInteger(reps)) return null;
  if (reps <= ONE_RM_RELIABLE_MAX_REPS) {
    return {
      level: "recommended",
      label: "Better-supported range",
      note: "Submaximal 1RM prediction is generally more dependable when the estimate is based on 10 or fewer repetitions.",
    };
  }
  if (reps <= ONE_RM_UNSUPPORTED_MAX_REPS) {
    return {
      level: "caution",
      label: "Lower-confidence estimate",
      note: "Prediction error tends to increase at higher repetition counts. Treat this result as a rough programming estimate.",
    };
  }
  return {
    level: "unsupported",
    label: "Not supported",
    note: "For a more useful 1RM estimate, use a load you can perform for 15 or fewer repetitions. Estimates are better supported at 10 or fewer.",
  };
}

// ---------------------------------------------------------------------------
// Body Mass Index (BMI)
//
// Adult CDC categories use unrounded kg/m². The healthy weight interval
// includes BMI 18.5 and excludes 25. Classes change at 30, 35 and 40.
// ---------------------------------------------------------------------------

export const BMI_CATEGORIES = [
  { min: 0, max: 18.5, label: "Underweight", category: "underweight", color: "text-amber-500" },
  { min: 18.5, max: 25, label: "Healthy Weight", category: "normal", color: "text-emerald-600" },
  { min: 25, max: 30, label: "Overweight", category: "overweight", color: "text-orange-600" },
  { min: 30, max: Infinity, label: "Obesity", category: "obesity", color: "text-rose-600" },
];

export function calculateBMI(weightKg, heightCm) {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return null;
  if (!Number.isFinite(heightCm) || heightCm <= 0) return null;
  // Work directly in centimetres to avoid an extra division before squaring.
  const value = (weightKg * 10000) / (heightCm * heightCm);
  return Number.isFinite(value) && value > 0 ? value : null;
}

// CDC adult BMI categories apply to age 20+.
// Ages 2-19 require sex- and age-specific BMI-for-age percentile interpretation.
// Under age 2: no standard BMI category interpretation.
// This function returns adult categories only when age >= 20; otherwise it
// signals that categorical interpretation is not applicable.
export function classifyBMI(bmi, isAdult) {
  if (!Number.isFinite(bmi) || bmi <= 0) {
    return { label: "—", category: "unknown", color: "text-gray-500" };
  }
  if (!isAdult) {
    return {
      label: "—",
      category: "pediatric",
      color: "text-gray-500",
      note: "BMI-for-age percentile interpretation is required for ages 2-19.",
    };
  }
  for (const category of BMI_CATEGORIES) {
    if (bmi >= category.min && bmi < category.max) {
      if (category.label === "Obesity") {
        let obesityClass;
        if (bmi < 35) {
          obesityClass = { label: "Class 1 Obesity" };
        } else if (bmi < 40) {
          obesityClass = { label: "Class 2 Obesity" };
        } else {
          obesityClass = { label: "Class 3 Obesity / Severe Obesity" };
        }
        return { ...category, obesityClass };
      }
      return category;
    }
  }
  return BMI_CATEGORIES[BMI_CATEGORIES.length - 1];
}

export function bmiHealthyRangeKg(heightCm) {
  if (!Number.isFinite(heightCm) || heightCm <= 0) return null;
  const area = heightCm * heightCm;
  return { min: (18.5 * area) / 10000, max: (25 * area) / 10000 };
}

export function bmiHealthyRange(heightCm) {
  const range = bmiHealthyRangeKg(heightCm);
  if (!range) return null;
  const { min: minKg, max: maxKg } = range;
  return {
    min: { kg: round(minKg, 1), lb: round(kgToLb(minKg), 1) },
    max: { kg: round(maxKg, 1), lb: round(kgToLb(maxKg), 1) },
    maxExclusive: true,
  };
}

// ---------------------------------------------------------------------------
// Weight-for-Height Reference (Reference Weight Estimates)
//
// Historical estimation formulas (height in inches above 5 ft = 60 in):
//   Robinson: men 52 + 1.9×(in−60), women 49 + 1.7×(in−60)
//   Miller:   men 56.2 + 1.41×(in−60), women 53.1 + 1.36×(in−60)
//   Devine:   men 50 + 2.3×(in−60),  women 45.5 + 2.3×(in−60)
//   Hamwi:    men 48 + 2.7×(in−60),  women 45.5 + 2.2×(in−60)
//   BMI:      22 × height(m)^2 (illustration within the adult reference interval)
//
// These are historical population-level reference formulas, not a personal
// ideal weight. No frame-size adjustment is applied: the commonly cited
// small/medium/large ±10% rule has no defensible primary scientific source.
// No single average is presented: different formulas can produce different
// values and none defines a biologically "ideal" weight.
// ---------------------------------------------------------------------------

export const IDEAL_WEIGHT_FORMULAS = {
  robinson: (heightCm, gender) => {
    const heightInches = heightCm / 2.54;
    return gender === "male" ? 52 + 1.9 * (heightInches - 60) : 49 + 1.7 * (heightInches - 60);
  },
  miller: (heightCm, gender) => {
    const heightInches = heightCm / 2.54;
    return gender === "male" ? 56.2 + 1.41 * (heightInches - 60) : 53.1 + 1.36 * (heightInches - 60);
  },
  devine: (heightCm, gender) => {
    const heightInches = heightCm / 2.54;
    return gender === "male" ? 50 + 2.3 * (heightInches - 60) : 45.5 + 2.3 * (heightInches - 60);
  },
  hamwi: (heightCm, gender) => {
    const heightInches = heightCm / 2.54;
    return gender === "male" ? 48 + 2.7 * (heightInches - 60) : 45.5 + 2.2 * (heightInches - 60);
  },
  bmi: (heightCm) => {
    const heightM = heightCm / 100;
    return 22 * heightM * heightM;
  },
};

export function calculateIdealWeight({ heightCm, gender, formulaId }) {
  if (!Number.isFinite(heightCm) || heightCm <= 0) return null;
  if (formulaId !== "bmi" && !historicalFormulasApplicable(heightCm)) return null;
  const formula = IDEAL_WEIGHT_FORMULAS[formulaId];
  if (!formula) return null;
  // Sex-specific historical formulas require an explicit sex selection.
  // BMI-based range does not require sex.
  if (formulaId !== "bmi" && gender !== "male" && gender !== "female") {
    return null;
  }
  const result = formulaId === "bmi" ? formula(heightCm) : formula(heightCm, gender);
  if (!Number.isFinite(result) || result <= 0) return null;
  return result;
}

export function calculateAllIdealWeights({ heightCm, gender }) {
  if (!Number.isFinite(heightCm) || heightCm <= 0) return null;
  const results = {};
  // BMI reference requires no sex; always included for valid adult height.
  const bmiResult = IDEAL_WEIGHT_FORMULAS.bmi(heightCm);
  if (Number.isFinite(bmiResult) && bmiResult > 0) {
    results.bmi = {
      kg: round(bmiResult, 1),
      lb: round(kgToLb(bmiResult), 1),
    };
  }
  // Sex-specific historical formulas require an explicit valid sex. Blank or
  // invalid sex must not silently fall through to the female constants.
  if (historicalFormulasApplicable(heightCm) && (gender === "male" || gender === "female")) {
    for (const formulaId of ["robinson", "miller", "devine", "hamwi"]) {
      const formula = IDEAL_WEIGHT_FORMULAS[formulaId];
      const result = formula(heightCm, gender);
      if (!Number.isFinite(result) || result <= 0) continue;
      results[formulaId] = {
        kg: round(result, 1),
        lb: round(kgToLb(result), 1),
      };
    }
  }
  return results;
}

export function idealWeightHealthyRange(heightCm) {
  return bmiHealthyRange(heightCm);
}

// Historical reference formulas (Robinson, Miller, Devine, Hamwi) are defined
// relative to five feet (60 in = 152.4 cm). Their published applicability does
// not support extrapolation below five feet, so historical estimates are
// suppressed below this height as a conservative product policy. The BMI-based
// reference range and BMI-22 reference point remain available for valid adults.
export const HISTORICAL_MIN_HEIGHT_CM = 152.4;

export function historicalFormulasApplicable(heightCm) {
  return Number.isFinite(heightCm) && heightCm >= HISTORICAL_MIN_HEIGHT_CM;
}

// ---------------------------------------------------------------------------
// Daily Calorie Calculator (Mifflin–St Jeor resting energy expenditure)
//
// Mifflin estimates resting energy expenditure (RMR/REE), not basal metabolic
// rate (BMR) and not total daily energy expenditure (TDEE).
//
// RMR (men)   = 10×weight + 6.25×height − 5×age + 5
// RMR (women) = 10×weight + 6.25×height − 5×age − 161
// ---------------------------------------------------------------------------

export const ADULT_PAL_CATEGORIES = [
  {
    id: "inactive",
    label: "Inactive",
    description: "Mostly activities of daily living with little additional occupational or recreational activity.",
  },
  {
    id: "low_active",
    label: "Low Active",
    description: "Some additional activity beyond daily living.",
  },
  {
    id: "active",
    label: "Active",
    description: "Substantial regular activity beyond daily living.",
  },
  {
    id: "very_active",
    label: "Very Active",
    description: "High levels of occupational and/or recreational activity, including vigorous activity.",
  },
];

export const ADULT_PAL_DESCRIPTION_NOTE =
  "Activity categories are approximate. Daily occupation, transport, recreation and overall movement all contribute.";

// Adult PAL ranges (approximate context, not user-measurable precisely):
//   Inactive:       1.00 ≤ PAL < 1.53
//   Low Active:     1.53 ≤ PAL < 1.68
//   Active:         1.68 ≤ PAL < 1.85
//   Very Active:    1.85 ≤ PAL < 2.50

export const validEnergyAge = (age) => Number.isInteger(age) && age >= 19 && age <= 120;

// Use the site's existing adult measurement entry ranges. Life stage stays
// local to the page and must be confirmed where no sex coefficient is used.
export const generalNutritionEligible = (age, sex, lifeStage) =>
  validEnergyAge(age) && (sex === "male" || ((sex === "female" || sex == null) && lifeStage === "neither"));

function validEnergyInputs(age, sex, weightKg, heightCm) {
  return validEnergyAge(age) && (sex === "male" || sex === "female") &&
    Number.isFinite(weightKg) && weightKg >= 20 && weightKg <= 300 &&
    Number.isFinite(heightCm) && heightCm >= 50 && heightCm <= 250;
}

function mifflin(weightKg, heightCm, age, sex) {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
}

// Reject values which cannot be represented as positive whole kcal in a
// result. This guards numerical representation, not dietary adequacy.
export const displayableEnergy = (value) =>
  Number.isFinite(value) && Number.isSafeInteger(Math.round(value)) && Math.round(value) > 0;

export function calculateAdultEER({ age, sex, weightKg, heightCm, palCategory }) {
  if (!validEnergyInputs(age, sex, weightKg, heightCm)) return null;
  // Even individually valid fields can conflict. A nonpositive resting
  // calculation calls for rechecking the combination. Never floor EER at RMR.
  if (!displayableEnergy(mifflin(weightKg, heightCm, age, sex))) return null;

  let result;
  if (sex === "male") {
    switch (palCategory) {
      case "inactive": result = 753.07 - 10.83 * age + 6.50 * heightCm + 14.10 * weightKg; break;
      case "low_active": result = 581.47 - 10.83 * age + 8.30 * heightCm + 14.94 * weightKg; break;
      case "active": result = 1004.82 - 10.83 * age + 6.52 * heightCm + 15.91 * weightKg; break;
      case "very_active": result = -517.88 - 10.83 * age + 15.61 * heightCm + 19.11 * weightKg; break;
      default: return null;
    }
  } else {
    switch (palCategory) {
      case "inactive": result = 584.90 - 7.01 * age + 5.72 * heightCm + 11.71 * weightKg; break;
      case "low_active": result = 575.77 - 7.01 * age + 6.60 * heightCm + 12.14 * weightKg; break;
      case "active": result = 710.25 - 7.01 * age + 6.54 * heightCm + 12.34 * weightKg; break;
      case "very_active": result = 511.83 - 7.01 * age + 9.07 * heightCm + 12.56 * weightKg; break;
      default: return null;
    }
  }

  return displayableEnergy(result) ? result : null;
}

export const ADULT_AMDR = {
  protein: { min: 10, max: 35 },
  carbs: { min: 45, max: 65 },
  fat: { min: 20, max: 35 },
};

export function evaluateAdultAmdr(percentages) {
  const out = {};
  for (const macro of Object.keys(ADULT_AMDR)) {
    const range = ADULT_AMDR[macro];
    const pct = percentages?.[macro];
    const isFiniteNumber = Number.isFinite(pct);
    out[macro] = {
      pct,
      within: isFiniteNumber && pct >= range.min && pct <= range.max,
      min: range.min,
      max: range.max,
    };
  }
  const entries = Object.entries(out);
  out.withinRange = isValidMacroDistribution(percentages) && entries.every(([, v]) => v.within);
  out.outOfRangeMacros = entries.filter(([, v]) => !v.within).map(([k]) => k);
  return out;
}

export function evaluateFitnessProtein(gramsPerKg) {
  if (!Number.isFinite(gramsPerKg)) return null;
  if (gramsPerKg < 1.4) return "below";
  if (gramsPerKg <= 2.0) return "within";
  return "above";
}

// ---------------------------------------------------------------------------
// Simplified Mifflin–St Jeor. Limit the standalone resting comparison to
// the study's 19–78 age span. Older adults may still have a maintenance EER.
export function calculateRMR(weightKg, heightCm, age, gender) {
  if (!validEnergyInputs(age, gender, weightKg, heightCm) || age > 78) return null;
  const result = mifflin(weightKg, heightCm, age, gender);
  return displayableEnergy(result) ? result : null;
}

export const CALORIE_GOALS = [
  { value: -500, label: "Lose Weight", description: "Illustrative 500 kcal/day deficit" },
  { value: -250, label: "Mild Weight Loss", description: "Illustrative 250 kcal/day deficit" },
  { value: 0, label: "Maintain Weight", description: "Maintenance estimate" },
  { value: 250, label: "Mild Weight Gain", description: "Illustrative 250 kcal/day surplus" },
  { value: 500, label: "Gain Weight", description: "Illustrative 500 kcal/day surplus" },
];

// Compare a supplied daily plan with EER. Goal option values are identifiers,
// never amounts to add or subtract. No automatic weight-change prescription.
export function compareEnteredTarget(maintenance, goal, input) {
  if (!displayableEnergy(maintenance) || !CALORIE_GOALS.some(g => g.value === goal) || goal === 0) return null;
  if (typeof input !== "string" || !/^[1-9]\d{0,4}$/.test(input)) return null;
  const target = Number(input);
  const difference = target - Math.round(maintenance);
  if (Math.sign(difference) !== Math.sign(goal)) return null;
  return { target, difference };
}

export function calculateTargetCalories(maintenanceEnergy, goalAdjustment) {
  // Retain the goal choices but never issue an unreviewed deficit or surplus.
  return goalAdjustment === 0 && displayableEnergy(maintenanceEnergy) ? maintenanceEnergy : null;
}

// ---------------------------------------------------------------------------
// Macronutrient Calculator
//
// Energy density: protein 4 kcal/g, carbohydrates 4 kcal/g, fat 9 kcal/g.
// Grams = (total calories × percentage / 100) ÷ calories per gram.
// ---------------------------------------------------------------------------

export const MACRO_PRESETS = [
  { name: "Balanced", protein: 25, carbs: 45, fat: 30 },
  { name: "High Protein", protein: 35, carbs: 35, fat: 30 },
  { name: "Low Carb", protein: 30, carbs: 20, fat: 50 },
  { name: "Keto", protein: 25, carbs: 5, fat: 70 },
  { name: "High Carb", protein: 20, carbs: 60, fat: 20 },
];

export const CALORIES_PER_GRAM = { protein: 4, carbs: 4, fat: 9 };

export function calculateMacros(totalCalories, percentages) {
  if (!displayableEnergy(totalCalories) || !isValidMacroDistribution(percentages)) return null;
  const { protein, carbs, fat } = percentages;
  const out = {};
  for (const [macro, pct] of [["protein", protein], ["carbs", carbs], ["fat", fat]]) {
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return null;
    const kcal = totalCalories * (pct / 100);
    out[macro] = {
      percentage: pct,
      calories: round(kcal, 0),
      grams: round(kcal / CALORIES_PER_GRAM[macro], 0),
    };
    // A positive allocation that displays as zero grams is misleading.
    if (pct > 0 && out[macro].grams === 0) return null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Custom macro distribution validation
//
// A valid custom split requires all three percentages present, each finite and
// within 0–100, and a total of 100% (with a small floating-point tolerance for
// decimal entries). Invalid splits must not produce a distribution, meal plan
// or share card.
// ---------------------------------------------------------------------------

export function isValidMacroDistribution(percentages, tolerance = 1e-9) {
  if (!percentages || typeof percentages !== "object") return false;
  const { protein, carbs, fat } = percentages;
  for (const pct of [protein, carbs, fat]) {
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return false;
  }
  return Math.abs(protein + carbs + fat - 100) <= tolerance;
}

// ---------------------------------------------------------------------------
// Example proportions for the meal cards only. The daily calculation is unchanged.
const LARGER_LATER = {
  2: [40, 60],
  3: [25, 35, 40],
  4: [15, 20, 30, 35],
  5: [10, 15, 20, 25, 30],
  6: [10, 12, 15, 18, 21, 24],
};

export function mealShares(meals, pattern) {
  if (!Number.isInteger(meals) || meals < 2 || meals > 6) return null;
  const shares = [...LARGER_LATER[meals]];
  if (pattern === "later") return shares;
  if (pattern === "earlier") return shares.reverse();
  return null;
}

// Meal distribution helper
//
// Distributes a whole-gram daily total across a selected meal count so the
// displayed per-meal grams sum exactly to the displayed daily total. Uses
// deterministic remainder allocation (earlier meals first for even splits).
// Returns null for an invalid meal count or a non-finite/negative total.
// Calorie figures derived from this remain approximate.
// ---------------------------------------------------------------------------

export function distributeMeals(totalGrams, meals, pattern = "even") {
  if (!Number.isInteger(meals) || meals < 1 || meals > 12) return null;
  if (!Number.isFinite(totalGrams) || totalGrams < 0) return null;
  const total = Math.round(totalGrams);
  if (pattern !== "even") {
    const shares = mealShares(meals, pattern);
    if (!shares) return null;
    // Use integer hundredths and give spare units to the largest fractions.
    // Ties go to the larger share so reversing the pattern mirrors the cards.
    const units = shares.map(share => total * share);
    const portions = units.map(value => Math.floor(value / 100));
    const spare = total - portions.reduce((sum, value) => sum + value, 0);
    const order = shares.map((_, i) => i).sort((a, b) =>
      (units[b] % 100) - (units[a] % 100) || shares[b] - shares[a]
    );
    for (const i of order.slice(0, spare)) portions[i] += 1;
    return portions;
  }
  const base = Math.floor(total / meals);
  let remainder = total - base * meals;
  const out = [];
  for (let i = 0; i < meals; i++) {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    out.push(base + extra);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1RM custom exercise + custom training load helpers
// ---------------------------------------------------------------------------

export const ONE_RM_EXERCISE_NAME_LIMIT = 20;

export function hasUnsafeExerciseNameCharacters(value) {
  // Keep the joiners required by some writing systems. Reject other format
  // controls, line separators, and unpaired surrogate code units.
  return /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value.replace(/[\u200c\u200d]/g, ""));
}

export function validateCustomExerciseName(value) {
  if (typeof value !== "string" || hasUnsafeExerciseNameCharacters(value)) return "";
  const name = value.trim();
  if (name.length > ONE_RM_EXERCISE_NAME_LIMIT || /^other$/i.test(name) || !/[\p{L}\p{N}\p{S}]/u.test(name)) return "";
  return name;
}

// The local result can identify a custom exercise while the name is blank or invalid.
export function resolveExerciseName(exercise, customName) {
  if (exercise === "Other") return validateCustomExerciseName(customName) || "Custom Exercise";
  return exercise || "";
}

// Custom training load = raw (unrounded) estimated 1RM × percentage / 100.
// Returns null for invalid inputs or a percentage outside 30–100.
export function customTrainingLoad(rawOneRM, percentage) {
  if (!Number.isFinite(rawOneRM) || rawOneRM <= 0) return null;
  if (!Number.isFinite(percentage) || percentage < 30 || percentage > 100) return null;
  return (rawOneRM * percentage) / 100;
}

// Raw (unrounded) protein grams-per-kg from raw daily calories and the protein
// percentage. Used for fitness-reference classification before display rounding.
export function fitnessProteinGramsPerKg(rawCalories, proteinPercentage, weightKg) {
  if (!Number.isFinite(rawCalories) || rawCalories <= 0) return null;
  if (!Number.isFinite(proteinPercentage) || proteinPercentage < 0 || proteinPercentage > 100) {
    return null;
  }
  if (!Number.isFinite(weightKg) || weightKg <= 0) return null;
  const rawProteinGrams = (rawCalories * (proteinPercentage / 100)) / 4;
  return rawProteinGrams / weightKg;
}
