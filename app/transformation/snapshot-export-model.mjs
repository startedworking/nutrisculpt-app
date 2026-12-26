export const BRAND = "NutriSculpt";
export const TAGLINE = "Nourishing Bodies & Sculpting Greatness.";
export const TITLE = "Fitness & Health Snapshot";
export const GENERAL_LIMITATION = "For education and screening. These estimates do not diagnose conditions, establish exercise readiness, or replace individual medical advice.";
export const NUTRITION_CONFIRMATION_GUIDANCE = "Additional life-stage confirmation is needed before general adult nutrition estimates can be displayed.";
export const GENERIC_IMAGE_MESSAGE = "Explore how body measurements, physical activity and nutrition estimates fit into a fitness and health assessment.";
export const PNG_LIMIT = 2;

const REFERENCES = {
  bmi: ["CDC adult BMI categories", "https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html"],
  waist: ["NICE NG246 — central adiposity screening", "https://www.nice.org.uk/guidance/ng246"],
  activity: ["WHO guidelines on physical activity and sedentary behaviour", "https://www.who.int/publications/i/item/9789240015128/"],
  energy: ["National Academies — Dietary Reference Intakes for Energy (2023)", "https://doi.org/10.17226/26818"],
  water: ["Institute of Medicine — Dietary Reference Intakes for Water and Electrolytes", "https://doi.org/10.17226/10925"],
  observedWater: ["Mallett et al. — Observed total water intake by kilogram of body weight", "https://doi.org/10.1111/1747-0080.12697"],
  hr: ["Tanaka et al. — Age-predicted maximal heart rate revisited", "https://pubmed.ncbi.nlm.nih.gov/11153730/"],
  reserve: ["ACSM position stand — heart rate reserve intensity bands", "https://pubmed.ncbi.nlm.nih.gov/21694556/"],
  intensity: ["CDC — Measuring physical activity intensity (talk test)", "https://www.cdc.gov/physical-activity-basics/measuring/index.html"],
};

export const PDF_SECTIONS = [
  ["goal", "Selected fitness goal", ["goal"]],
  ["body", "Body Measurements", ["bmi", "referenceWeight", "waistRatio"]],
  ["activity", "Physical Activity", ["aerobic", "strength"]],
  ["nutrition", "Energy & Nutrition", ["energy", "macro", "waterReference", "waterEstimate", "applicability"]],
  ["exercise", "Exercise Intensity", ["maximum", "moderate", "vigorous"]],
  ["observations", "Personalized observations", ["observations"]],
  ["services", "Suggested services", ["service", "expert"]],
];

export const PNG_SECTIONS = [
  ["goal", "Selected fitness goal", ["goal"]],
  ["bmi", "Body Mass Index", ["bmi"]],
  ["referenceWeight", "Weight-for-Height Reference", ["referenceWeight"]],
  ["waistRatio", "Waist-to-Height Ratio", ["waistRatio"]],
  ["activity", "Weekly aerobic activity", ["shareAerobic"]],
  ["strength", "Strength training frequency", ["shareStrength"]],
  ["energy", "Maintenance energy", ["energy"]],
  ["macro", "Macro distribution", ["macro"]],
  ["water", "Hydration reference", ["shareWater"]],
  ["exercise", "Estimated exercise intensity", ["shareExercise"]],
];

export const RAW_FIELDS = [
  ["age", "Age"],
  ["sex", "Equation-specific sex input"],
  ["height", "Height"],
  ["weight", "Weight"],
  ["waist", "Waist circumference"],
  ["resting", "Resting heart rate"],
  ["minutes", "Detailed activity inputs"],
];

function entry(label, value, note, references = [], chart) {
  return value ? { label, value, note, references, chart } : null;
}

// Accept display values and approved applicability decisions from the Snapshot.
export function snapshotExportEntries({
  goal, bmi, bmiCategory, referenceWeight, waistRatio, waistNote, limitedBody,
  aerobic, aerobicNote, equivalent, strength, strengthNote, energy, macros,
  waterEstimate, waterReference, shareWater, nutritionUnavailable, needsNutritionConfirmation, maximum,
  moderate, vigorous, observations, service,
}) {
  const bodyNote = limitedBody ? " Ask a clinician about interpretation." : "";
  const aerobicLimit = "General adult guidelines do not establish exercise readiness.";
  const waterLimit = "Total water includes food and beverages. Needs vary with activity, weather, sweating and health.";
  const hrLimit = "Estimates can differ from actual heart rates. The ranges do not establish exercise readiness.";
  // The current Snapshot supplies whole kcal in en-US display format.
  // Hydration restrictions are independent of nutrition eligibility.
  const validEnergy = !needsNutritionConfirmation && /^[1-9]\d{0,2}(?:,\d{3})* kcal\/day$/.test(energy);
  const macroValue = validEnergy && macros && [macros.protein, macros.carbs, macros.fat]
    .every((grams) => Number.isSafeInteger(grams) && grams > 0)
    ? `Protein ${macros.protein} g · Carbs ${macros.carbs} g · Fat ${macros.fat} g` : "";
  const hrNotes = {
    moderate: "Talk test: talking is possible, but singing comfortably may be difficult.",
    vigorous: "Talk test: speaking more than a few words requires pausing for breath.",
  };
  return {
    goal: entry("Selected fitness goal", goal),
    bmi: entry("Body Mass Index", bmi, [bmiCategory, "CDC adult screening. BMI does not directly measure body fat. Life stage matters." + bodyNote].filter(Boolean).join(". "), ["bmi"]),
    referenceWeight: entry("Weight-for-Height Reference", referenceWeight, "Rounded endpoints for adult BMI 18.5 to under 25 cannot set a personal weight target." + bodyNote, ["bmi"]),
    waistRatio: entry("Waist-to-Height Ratio", waistRatio, (waistNote || "Screening ratio only.") + bodyNote, ["waist"]),
    aerobic: entry("Weekly Aerobic Activity", aerobic, [aerobicNote, aerobicLimit].filter(Boolean).join(" "), ["activity"],
      equivalent == null ? undefined : { kind: "activity", fraction: Math.min(equivalent, 300) / 300 }),
    strength: entry("Strength Training", strength, [strengthNote, "Frequency alone cannot establish whether all guidelines are met."].filter(Boolean).join(" "), ["activity"]),
    // Separate PNG choices disclose only the activity type explicitly selected.
    shareAerobic: entry("Weekly aerobic activity", aerobic, equivalent == null
      ? "Quick estimate. Separate moderate and vigorous minutes are needed for an exact comparison."
      : "Moderate minutes plus twice vigorous minutes. This does not establish exercise readiness.", ["activity"]),
    shareStrength: entry("Strength training frequency", strength, "Frequency alone cannot establish whether all strength guidelines are met.", ["activity"]),
    energy: entry("Estimated Maintenance Energy", validEnergy && energy, "2023 EER estimated maintenance before any goal adjustment. Individual energy needs vary.", ["energy"]),
    macro: entry("Example Macronutrient Distribution", macroValue, "Illustrative 25% protein, 45% carbohydrate and 30% fat. Individual nutrition needs vary.", ["energy"], { kind: "macro" }),
    waterEstimate: entry("Weight-based survey comparison", waterEstimate, "Based on observed Australian adult intake of 35.5 mL/kg/day from food and beverages.", ["observedWater"]),
    waterReference: entry("Population Adequate Intake reference", waterReference, waterLimit + (waterEstimate ? " Do not add the figures together." : ""), ["water"]),
    shareWater: entry("Population Adequate Intake reference", shareWater, waterLimit + " National Academies comparison only.", ["water"]),
    applicability: nutritionUnavailable ? entry(
      "Applicability",
      needsNutritionConfirmation ? NUTRITION_CONFIRMATION_GUIDANCE : "Some numerical estimates are unavailable.",
      "General adult nutrition estimates may not apply. If you have a prescribed fluid limit, follow your clinician’s advice.",
    ) : null,
    maximum: entry("Estimated Maximum Heart Rate", maximum, `Tanaka age-prediction equation. ${hrLimit} Heart conditions, medication, and exercise restrictions can affect applicability. Seek appropriate clinical guidance. Stop and seek urgent care for chest pain or pressure, fainting, severe dizziness, or unusual severe breathlessness.`, ["hr"]),
    moderate: entry("Moderate Intensity", moderate, hrNotes.moderate, moderate?.includes("HRR") ? ["intensity", "reserve"] : ["intensity"]),
    vigorous: entry("Vigorous Intensity", vigorous, hrNotes.vigorous, vigorous?.includes("HRR") ? ["intensity", "reserve"] : ["intensity"]),
    shareExercise: entry("Estimated exercise intensity", [
      moderate && `Moderate: ${moderate.split("\n")[0]}`,
      vigorous && `Vigorous: ${vigorous.split("\n")[0]}`,
    ].filter(Boolean).join("\n"), "Tanaka estimate. Ranges cannot establish exercise readiness. Stop and seek urgent care for chest pain or pressure, fainting, severe dizziness or unusual severe breathlessness.", ["hr"]),
    observations: observations?.map(({ title, text }) => entry(title, text)),
    service: entry("Suggested NutriSculpt service", service, "Explore coaching aligned with your goals and individual circumstances."),
    expert: entry("Expert Connect", "Discuss your fitness goals and individual requirements with NutriSculpt."),
  };
}

export function prepareSnapshotExport(mode, entries, raw, selected, unitSystem) {
  const isPdf = mode === "pdf";
  const definitions = isPdf ? PDF_SECTIONS : PNG_SECTIONS;
  const available = definitions.flatMap(([id, title, keys]) => {
    const rows = keys.flatMap((key) => entries[key] || []);
    return rows.length ? [{ id, title, rows }] : [];
  });
  const requested = available.filter(({ id }) => selected.includes(id));
  const tooMany = !isPdf && requested.length > PNG_LIMIT;
  const sections = tooMany ? [] : requested;
  const availableRaw = isPdf ? RAW_FIELDS.filter(([key]) => raw[key] != null && raw[key] !== "") : [];
  const rawRows = availableRaw.flatMap(([key, label]) => selected.includes(`raw-${key}`)
    ? [{ label, value: raw[key] }]
    : []);
  const references = [...new Set(sections.flatMap(({ rows }) => rows.flatMap((row) => row.references)))].map((key) => REFERENCES[key]).filter(Boolean);
  return {
    available: available.map(({ id, title }) => ({ id, title })),
    availableRaw,
    tooMany,
    document: { sections, rawRows, references, unitSystem: isPdf ? unitSystem : undefined },
  };
}
