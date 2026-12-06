"use client";

import React, { useState, useMemo } from "react";
import { motion } from "framer-motion";
import InputField from "@/components/atoms/InputField";
import UnitToggle from "@/components/pages/bmi/UnitToggle";
import ShareButton from "@/components/atoms/ShareButton";
import ResultCard from "@/components/atoms/ResultCard";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { useShareableImage } from "@/hooks/useShareableImage";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import {
  round,
  waterReferenceFor,
  waterUnits,
  ADULT_WATER_AI,
  weightBasedDailyReference,
  weightBasedDailyReferenceUnits,
  exerciseHydrationCalculation,
  lbToKgHydration,
  flOzToLiterHydration,
  parseFiniteNumber,
} from "@/lib/calculators.mjs";

// Activity and climate influence fluid needs, but the reference value is not
// changed by a fixed multiplier: sweat losses vary too much for that to be
// honest. These are context labels only.
const ACTIVITY_LEVELS = [
  { value: "typical", label: "Typical activity", description: "Mostly activities of daily living." },
  { value: "higher_activity", label: "Higher activity", description: "Regular exercise or a physically demanding job." },
  { value: "very_high_activity", label: "Very high activity", description: "Hard exercise most days, or a very physical job." },
];

const CLIMATE_CONDITIONS = [
  { value: "temperate", label: "Temperate", description: "Normal temperature and humidity." },
  { value: "hot_humid", label: "Hot or humid", description: "High temperature or humidity increases sweat losses." },
  { value: "cold", label: "Cold", description: "Low temperature; cold can blunt thirst." },
];

const ACTIVITY_GUIDANCE = {
  "": null,
  typical: "Ordinary daily activity: the reference value is unchanged. Drink to thirst and with meals.",
  higher_activity: "Regular exercise or a physically demanding job increases fluid losses. Keep fluids available before and during activity; the reference value is unchanged.",
  very_high_activity: "Prolonged or hard exercise with substantial sweating increases losses. Individualized hydration and electrolyte planning may be appropriate; the reference value is unchanged.",
};

const CLIMATE_GUIDANCE = {
  "": null,
  temperate: "Comfortable conditions: the reference value is unchanged.",
  hot_humid: "Warm or humid conditions increase sweat losses. Adjust your habits to the conditions; the reference value is unchanged.",
  cold: "Cold conditions can blunt thirst. Drink regularly even without thirst; the reference value is unchanged.",
};

// Health conditions are shown as cautions, not as automatic fluid adjustments.
// Prescribed fluid restrictions always take priority over a calculator.
const HEALTH_CONDITIONS = [
  {
    id: "fever",
    label: "Fever",
    severity: "caution",
    caution: "Fever increases fluid losses. Drink to thirst and seek medical advice if you cannot keep fluids down.",
  },
  {
    id: "vomiting",
    label: "Vomiting/Diarrhea",
    severity: "urgent",
    caution: "Vomiting or diarrhoea can cause significant fluid and electrolyte loss. Seek medical advice, especially for children and older adults; oral rehydration may be needed.",
  },
  {
    id: "bladderInfection",
    label: "Bladder Infection",
    severity: "caution",
    caution: "Follow your clinician's advice on fluid intake during a urinary infection.",
  },
  {
    id: "heartDisease",
    label: "Heart Disease",
    severity: "medical",
    caution: "Some heart conditions require a prescribed fluid restriction. Do not use this estimate; follow your healthcare provider's fluid allowance.",
  },
  {
    id: "kidneyDisease",
    label: "Kidney Disease",
    severity: "medical",
    caution: "Fluid needs vary widely in kidney disease and may be restricted. Do not use this estimate; follow your healthcare provider's advice.",
  },
];

const RECOVERY_WINDOWS = [
  { value: "normal", label: "Normal recovery", description: "Sufficient time before the next session." },
  { value: "short", label: "Short recovery window", description: "Another demanding session within about four hours." },
];

export default function HydrationCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // Calculation mode: "daily" or "exercise".
  const [mode, setMode] = useState("daily");
  // No calculation-affecting defaults: inputs start blank/unselected.
  const [gender, setGender] = useState("");
  const [age, setAge] = useState(null);
  const [weightKg, setWeightKg] = useState(null);
  const [activityContext, setActivityContext] = useState("");
  const [climateContext, setClimateContext] = useState("");
  const [isPregnant, setIsPregnant] = useState(false);
  const [isBreastfeeding, setIsBreastfeeding] = useState(false);
  const [selectedConditions, setSelectedConditions] = useState([]);

  // Exercise hydration inputs.
  const [preWeightKg, setPreWeightKg] = useState(null);
  const [postWeightKg, setPostWeightKg] = useState(null);
  const [exerciseDurationMinutes, setExerciseDurationMinutes] = useState(null);
  const [fluidConsumedL, setFluidConsumedL] = useState(null);
  const [urinePassedL, setUrinePassedL] = useState(null);
  const [recoveryWindow, setRecoveryWindow] = useState("normal");

  // Share functionality (two separate shareable card refs, one per mode).
  const dailyCardRef = React.useRef(null);
  const exerciseCardRef = React.useRef(null);
  const {
    generateImage: generateDailyImage,
    generateShareData: generateDailyShareData,
    validateResultForPrivacy: validateDailyResultForPrivacy,
  } = useShareableImage('water-intake-daily');
  const {
    generateImage: generateExerciseImage,
    generateShareData: generateExerciseShareData,
    validateResultForPrivacy: validateExerciseResultForPrivacy,
  } = useShareableImage('water-intake-exercise');

  const handleConditionChange = (conditionId) => {
    setSelectedConditions(prev =>
      prev.includes(conditionId)
        ? prev.filter(id => id !== conditionId)
        : [...prev, conditionId]
    );
  };

  const isAdult = Number.isFinite(age) && age >= 19;

  // Pregnancy and lactation are separate life-stage references; there is no
  // published combined AI for both together.
  const combinedLifeStage = isPregnant && isBreastfeeding;

  const selectedConditionData = useMemo(
    () => HEALTH_CONDITIONS.filter((c) => selectedConditions.includes(c.id)),
    [selectedConditions]
  );

  const hasMedicalRestriction = selectedConditionData.some(
    (c) => c.severity === "medical"
  );

  // ---------- Daily Hydration mode ----------
  const dailyReference = useMemo(() => {
    if (!isAdult || combinedLifeStage || !weightKg) return null;
    if (hasMedicalRestriction) return null;
    return weightBasedDailyReference(weightKg);
  }, [isAdult, weightKg, combinedLifeStage, hasMedicalRestriction]);

  const dailyReferenceUnits = useMemo(
    () => (dailyReference ? weightBasedDailyReferenceUnits(weightKg) : null),
    [dailyReference, weightKg]
  );

  const dailyShareResult = useMemo(() => {
    if (!dailyReferenceUnits || hasMedicalRestriction) return null;
    return validateDailyResultForPrivacy(
      {
        value: dailyReferenceUnits.liters,
        unit: "L/day",
        alternativeUnits: `${dailyReferenceUnits.ml} ml | ${dailyReferenceUnits.oz} fl oz | ${dailyReferenceUnits.cups} cups`,
      },
      ["age", "weightKg", "gender", "activityContext", "climateContext", "selectedConditions", "isPregnant", "isBreastfeeding"]
    );
  }, [dailyReferenceUnits, hasMedicalRestriction, validateDailyResultForPrivacy]);

  const dailyShareData = useMemo(() => {
    if (!dailyShareResult) return null;
    return generateDailyShareData(dailyShareResult);
  }, [dailyShareResult, generateDailyShareData]);

  const handleGenerateDailyImage = async () => {
    if (!dailyShareResult) throw new Error('No results to share');
    return await generateDailyImage();
  };

  // ---------- Exercise Hydration mode ----------
  const exerciseResult = useMemo(() => {
    if (!preWeightKg || !postWeightKg) return null;
    if (hasMedicalRestriction) return null;
    return exerciseHydrationCalculation({
      preWeightKg,
      postWeightKg,
      fluidConsumedL: fluidConsumedL ?? 0,
      urinePassedL: urinePassedL ?? 0,
      durationMinutes: exerciseDurationMinutes,
    });
  }, [preWeightKg, postWeightKg, fluidConsumedL, urinePassedL, exerciseDurationMinutes, hasMedicalRestriction]);

  const exerciseShareResult = useMemo(() => {
    if (!exerciseResult || hasMedicalRestriction) return null;
    return validateExerciseResultForPrivacy(
      {
        value: exerciseResult.remainingDeficitL,
        unit: "L",
        alternativeUnits: [
          exerciseResult.sweatLossL != null ? `Sweat loss ≈ ${exerciseResult.sweatLossL} L` : null,
          exerciseResult.sweatRateLph != null ? `Sweat rate ≈ ${exerciseResult.sweatRateLph} L/hour` : null,
          exerciseResult.rapidRehydration ? `Rapid rehydration ≈ ${exerciseResult.rapidRehydration.lower}–${exerciseResult.rapidRehydration.upper} L` : null,
        ].filter(Boolean).join(" | "),
      },
      ["preWeightKg", "postWeightKg", "fluidConsumedL", "urinePassedL", "exerciseDurationMinutes", "recoveryWindow", "selectedConditions"]
    );
  }, [exerciseResult, hasMedicalRestriction, validateExerciseResultForPrivacy]);

  const exerciseShareData = useMemo(() => {
    if (!exerciseShareResult) return null;
    return generateExerciseShareData(exerciseShareResult);
  }, [exerciseShareResult, generateExerciseShareData]);

  const handleGenerateExerciseImage = async () => {
    if (!exerciseShareResult) throw new Error('No results to share');
    return await generateExerciseImage();
  };

  const modeLabel = mode === "daily"
    ? "Daily Hydration"
    : "Exercise Hydration & Recovery";

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-8 text-center"
      >
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Hydration Calculator
        </h2>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          Explore your daily hydration needs and exercise-related fluid losses.
        </p>
      </motion.div>

      {/* Mode selector */}
      <div className="mb-6 rounded-xl border border-gray-300 bg-white p-2 shadow-sm dark:border-gray-600 dark:bg-gray-900">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-600 dark:text-gray-300">Calculation mode</span>
          <div className="flex gap-1">
            <button
              onClick={() => setMode("daily")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${mode === "daily" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"}`}
              role="button"
              aria-pressed={mode === "daily"}
            >
              Daily Hydration
            </button>
            <button
              onClick={() => setMode("exercise")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${mode === "exercise" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"}`}
              role="button"
              aria-pressed={mode === "exercise"}
            >
              Exercise Hydration &amp; Recovery
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          Daily mode gives a weight-based total-water reference. Exercise mode
          estimates sweat loss, fluid deficit and post-workout replacement from
          your measurements. Results do not transfer between modes.
        </p>
      </div>

      {/* Unit System Selector */}
      <div className="mb-6 flex justify-center">
        <UnitToggle unitSystem={unitSystem} onUnitChange={setUnitSystem} />
      </div>

      {/* ===================== DAILY HYDRATION MODE ===================== */}
      {mode === "daily" && (
        <>
          {/* Input Form */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
          >
            <div className="grid gap-6 sm:grid-cols-1 lg:grid-cols-2">
              {/* Basic Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Basic Information</h3>

                {/* Adult eligibility */}
                <div className="flex items-start gap-3 mb-4">
                  <input
                    id="hydration-eligibility"
                    type="checkbox"
                    checked={isAdult}
                    onChange={(e) => setAge(e.target.checked ? 25 : null)}
                    className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    aria-required="true"
                  />
                  <label
                    htmlFor="hydration-eligibility"
                    className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer select-none"
                  >
                    I am 19 years of age or older.
                  </label>
                </div>

                {/* Sex Selection */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Sex Used by Reference
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    The published total-water reference values are sex-specific.
                  </p>
                  <div className="flex gap-4">
                    {["male", "female"].map((g) => (
                      <label key={g} className="flex items-center">
                        <input
                          type="radio"
                          name="gender"
                          value={g}
                          checked={gender === g}
                          onChange={(e) => setGender(e.target.value)}
                          className="mr-2 h-4 w-4 text-blue-600"
                        />
                        <span className="capitalize text-sm font-medium">
                          {g}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Body weight */}
                <InputField
                  label={`Body weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
                  value={weightKg == null ? "" : weightKg}
                  onChange={(value) => setWeightKg(parseFiniteNumber(value))}
                  type="number"
                  placeholder={unitSystem === "metric" ? "70" : "154"}
                  min="1"
                />

                {/* Life-stage conditions (female only) */}
                {gender === "female" && (
                  <div className="space-y-3">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={isPregnant}
                        onChange={(e) => setIsPregnant(e.target.checked)}
                        className="mr-2 h-4 w-4 text-blue-600"
                      />
                      <span className="text-sm font-medium">Pregnant</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={isBreastfeeding}
                        onChange={(e) => setIsBreastfeeding(e.target.checked)}
                        className="mr-2 h-4 w-4 text-blue-600"
                      />
                      <span className="text-sm font-medium">Breastfeeding</span>
                    </label>
                    {combinedLifeStage && (
                      <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                        Separate pregnancy and lactation references exist; there
                        is no combined value for this selection.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Activity & Environment */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Activity & Environment</h3>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Activity Context
                  </label>
                  <select
                    value={activityContext}
                    onChange={(e) => setActivityContext(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="">Select activity context</option>
                    {ACTIVITY_LEVELS.map((level) => (
                      <option key={level.value} value={level.value}>
                        {level.label} — {level.description}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Climate Context
                  </label>
                  <select
                    value={climateContext}
                    onChange={(e) => setClimateContext(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="">Select climate context</option>
                    {CLIMATE_CONDITIONS.map((climate) => (
                      <option key={climate.value} value={climate.value}>
                        {climate.label} — {climate.description}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Activity and climate change your needs but are not used to
                  alter the reference value, because sweat losses vary too much
                  for a fixed adjustment.
                </p>
                {ACTIVITY_GUIDANCE[activityContext] && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    <span className="font-medium">Activity:</span>{" "}
                    {ACTIVITY_GUIDANCE[activityContext]}
                  </p>
                )}
                {CLIMATE_GUIDANCE[climateContext] && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    <span className="font-medium">Climate:</span>{" "}
                    {CLIMATE_GUIDANCE[climateContext]}
                  </p>
                )}
              </div>
            </div>

            {/* Health Conditions */}
            <div className="mt-6">
              <h3 className="mb-4 text-lg font-semibold">Health Conditions</h3>
              <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">
                Select any conditions that apply. These are shown as safety
                cautions and do not change the calculated estimate.
              </p>
              <div className="grid gap-3 sm:grid-cols-1 md:grid-cols-2">
                {HEALTH_CONDITIONS.map((condition) => (
                  <label key={condition.id} className="flex items-center">
                    <input
                      type="checkbox"
                      checked={selectedConditions.includes(condition.id)}
                      onChange={() => handleConditionChange(condition.id)}
                      className="mr-2 h-4 w-4 text-blue-600"
                    />
                    <span className="text-sm font-medium">{condition.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Disclaimer */}
            <div className="mt-6">
              <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40">
                <p>
                  <strong>Medical Disclaimer:</strong> This calculator provides
                  adult population reference values, not an individual
                  prescription. Needs vary with body size, activity, climate and
                  health. If you have heart or kidney disease, are pregnant or
                  breastfeeding, or have a prescribed fluid restriction, follow
                  your healthcare provider.
                </p>
              </div>
            </div>
          </motion.div>

          {/* Daily Results Section */}
          {!isAdult ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
            >
              <div className="text-center">
                <h3 className="mb-3 text-lg font-semibold">
                  {Number.isFinite(age) ? "Not available for this age" : "Age required"}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {Number.isFinite(age)
                    ? "This page currently provides adult hydration reference values for ages 19 and older."
                    : "Confirm that you are 19 years of age or older to see the daily hydration reference."}
                </p>
              </div>
            </motion.div>
          ) : (
            <div>
              {selectedConditionData.length > 0 && (
                <div className="mt-8 space-y-3">
                  {selectedConditionData.map((condition) => (
                    <div
                      key={condition.id}
                      className={`rounded-lg p-4 text-sm ring-1 ring-inset ${
                        condition.severity === "medical"
                          ? "bg-red-50 text-red-900 ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900/40"
                          : "bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40"
                      }`}
                    >
                      <strong>{condition.label}:</strong> {condition.caution}
                    </div>
                  ))}
                </div>
              )}

              {hasMedicalRestriction ? (
                <div className="mt-8 rounded-xl bg-red-50 p-6 text-center ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:ring-red-900/40">
                  <h3 className="mb-2 text-lg font-semibold text-red-900 dark:text-red-200">
                    General estimate not shown
                  </h3>
                  <p className="text-sm text-red-800 dark:text-red-300">
                    Because a heart or kidney condition is selected, a general
                    hydration estimate may not be safe to use. Follow your
                    healthcare provider&rsquo;s prescribed fluid allowance.
                  </p>
                </div>
              ) : !weightKg ? (
                <div className="mt-8 rounded-xl bg-gray-50 p-8 text-center dark:bg-gray-800/50">
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Enter your body weight to see the weight-based daily water
                    reference.
                  </p>
                </div>
              ) : (
                <div className="mt-8 grid gap-6 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.4 }}
                    className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                  >
                    <div className="text-center">
                      <h3 className="mb-4 text-lg font-semibold">
                        Weight-Based Daily Water Reference
                      </h3>
                      <p className="text-4xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                        {dailyReferenceUnits.liters} L/day
                      </p>
                      <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                        ≈ {dailyReferenceUnits.ml} mL &middot; ≈ {dailyReferenceUnits.oz} US fl oz &middot; ≈ {dailyReferenceUnits.cups} US cups
                      </p>
                      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                        Includes beverages and water contained in food (adult
                        population reference). This is not an individual
                        prescription or a plain-water drinking target.
                      </p>
                    </div>
                  </motion.div>

                  {/* Population reference comparison */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.4 }}
                    className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                  >
                    <div className="text-center">
                      <h3 className="mb-4 text-lg font-semibold">
                        Population Guideline Comparison
                      </h3>
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr>
                            <th className="px-2 py-1 text-xs font-semibold text-gray-600 dark:text-gray-300">Population</th>
                            <th className="px-2 py-1 text-xs font-semibold text-gray-600 dark:text-gray-300 text-right">Total Water</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-t border-gray-100 dark:border-gray-700">
                            <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300">Adult male</td>
                          <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300 text-right">{ADULT_WATER_AI.male.toFixed(1)} L/day</td>
                        </tr>
                        <tr className="border-t border-gray-100 dark:border-gray-700">
                          <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300">Adult female</td>
                          <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300 text-right">{ADULT_WATER_AI.female.toFixed(1)} L/day</td>
                        </tr>
                        <tr className="border-t border-gray-100 dark:border-gray-700">
                          <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300">Pregnancy</td>
                          <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300 text-right">{ADULT_WATER_AI.pregnancy.toFixed(1)} L/day</td>
                        </tr>
                        <tr className="border-t border-gray-100 dark:border-gray-700">
                          <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300">Lactation</td>
                          <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300 text-right">{ADULT_WATER_AI.lactation.toFixed(1)} L/day</td>
                          </tr>
                        </tbody>
                      </table>
                      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                        Adequate Intakes for total water from all beverages and
                        food (National Academies, 2005). Also consistent with
                        ICMR&ndash;NIN 2024 guidance of about 2 L/day from
                        drinking fluids for a generally healthy adult. Total
                        water is not the same as drinking-water target.
                      </p>
                    </div>
                  </motion.div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ===================== EXERCISE HYDRATION MODE ===================== */}
      {mode === "exercise" && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <div className="grid gap-6 sm:grid-cols-1 lg:grid-cols-2">
            {/* Exercise Measurements */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Exercise Measurements</h3>

              <InputField
                label={`Pre-exercise weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
                value={preWeightKg == null ? "" : preWeightKg}
                onChange={(value) => setPreWeightKg(parseFiniteNumber(value))}
                type="number"
                placeholder={unitSystem === "metric" ? "75" : "165"}
                min="1"
              />

              <InputField
                label={`Post-exercise weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
                value={postWeightKg == null ? "" : postWeightKg}
                onChange={(value) => setPostWeightKg(parseFiniteNumber(value))}
                type="number"
                placeholder={unitSystem === "metric" ? "74" : "163"}
                min="1"
              />

              <InputField
                label="Exercise duration (minutes)"
                value={exerciseDurationMinutes == null ? "" : exerciseDurationMinutes}
                onChange={(value) => setExerciseDurationMinutes(parseFiniteNumber(value))}
                type="number"
                placeholder="60"
                min="1"
              />

              <InputField
                label="Fluid consumed during exercise (mL)"
                value={fluidConsumedL == null ? "" : round(fluidConsumedL * 1000, 0)}
                onChange={(value) =>
                  setFluidConsumedL(
                    value == null || value === ""
                      ? null
                      : parseFiniteNumber(value) / 1000
                  )
                }
                type="number"
                placeholder="500"
                min="0"
              />

              <InputField
                label="Urine passed during exercise (mL)"
                value={urinePassedL == null ? "" : round(urinePassedL * 1000, 0)}
                onChange={(value) =>
                  setUrinePassedL(
                    value == null || value === ""
                      ? null
                      : parseFiniteNumber(value) / 1000
                  )
                }
                type="number"
                placeholder="0"
                min="0"
              />
            </div>

            {/* Recovery Window */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Recovery Context</h3>
              <div className="space-y-2">
                {RECOVERY_WINDOWS.map((rw) => (
                  <label key={rw.value} className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="radio"
                      name="recoveryWindow"
                      value={rw.value}
                      checked={recoveryWindow === rw.value}
                      onChange={(e) => setRecoveryWindow(e.target.value)}
                      className="mt-1 h-4 w-4 text-blue-600"
                    />
                    <div>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        {rw.label}
                      </span>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {rw.description}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Health Conditions */}
            <div className="mt-6">
              <h3 className="mb-4 text-lg font-semibold">Health Conditions</h3>
              <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">
                Select any conditions that apply. These are shown as safety
                cautions and do not change the calculated estimate.
              </p>
              <div className="grid gap-3 sm:grid-cols-1 md:grid-cols-2">
                {HEALTH_CONDITIONS.map((condition) => (
                  <label key={condition.id} className="flex items-center">
                    <input
                      type="checkbox"
                      checked={selectedConditions.includes(condition.id)}
                      onChange={() => handleConditionChange(condition.id)}
                      className="mr-2 h-4 w-4 text-blue-600"
                    />
                    <span className="text-sm font-medium">{condition.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Disclaimer */}
            <div className="mt-6">
              <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40">
                <p>
                  <strong>Medical Disclaimer:</strong> Exercise hydration
                  estimates are educational, not a prescription. If you have
                  heart or kidney disease, are pregnant or breastfeeding, or
                  have a prescribed fluid restriction, follow your healthcare
                  provider.
                </p>
              </div>
            </div>
          </div>

          {/* Exercise Results Section */}
          {!preWeightKg || !postWeightKg ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="mt-8 rounded-xl bg-gray-50 p-8 text-center dark:bg-gray-800/50"
            >
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Enter pre- and post-exercise body weight to see your exercise
                hydration results.
              </p>
            </motion.div>
          ) : (
            <div>
              {selectedConditionData.length > 0 && (
                <div className="mt-8 space-y-3">
                  {selectedConditionData.map((condition) => (
                    <div
                      key={condition.id}
                      className={`rounded-lg p-4 text-sm ring-1 ring-inset ${
                        condition.severity === "medical"
                          ? "bg-red-50 text-red-900 ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900/40"
                          : "bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40"
                      }`}
                    >
                      <strong>{condition.label}:</strong> {condition.caution}
                    </div>
                  ))}
                </div>
              )}

              {hasMedicalRestriction ? (
                <div className="mt-8 rounded-xl bg-red-50 p-6 text-center ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:ring-red-900/40">
                  <h3 className="mb-2 text-lg font-semibold text-red-900 dark:text-red-200">
                    General estimate not shown
                  </h3>
                  <p className="text-sm text-red-800 dark:text-red-300">
                    Because a heart or kidney condition is selected, a general
                    hydration estimate may not be safe to use. Follow your
                    healthcare provider&rsquo;s prescribed fluid allowance.
                  </p>
                </div>
              ) : exerciseResult ? (
                <div className="mt-8 grid gap-6 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                  {/* Body mass change */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.4 }}
                    className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                  >
                    <div className="text-center">
                      <h3 className="mb-2 text-lg font-semibold">
                        Body Mass Change
                      </h3>
                      <p className="text-4xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                        {exerciseResult.bodyMassChangeKg === 0
                          ? "0 kg"
                          : exerciseResult.bodyMassChangeKg >= 0
                            ? `+${exerciseResult.bodyMassChangeKg} kg`
                            : `${exerciseResult.bodyMassChangeKg} kg`}
                      </p>
                      <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                        {exerciseResult.bodyMassChangePct === 0
                          ? "0%"
                          : exerciseResult.bodyMassChangePct >= 0
                            ? `+${exerciseResult.bodyMassChangePct}%`
                            : `${exerciseResult.bodyMassChangePct}%`}
                      </p>
                      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                        Post-exercise weight minus pre-exercise weight. Not fat
                        loss.
                      </p>
                    </div>
                  </motion.div>

                  {/* Remaining fluid deficit */}
                  {exerciseResult.remainingDeficitL > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, delay: 0.4 }}
                      className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                    >
                      <div className="text-center">
                        <h3 className="mb-2 text-lg font-semibold">
                          Remaining Estimated Fluid Deficit
                        </h3>
                        <p className="text-4xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                          {exerciseResult.remainingDeficitL} L
                        </p>
                        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                          ≈ {exerciseResult.remainingDeficitL * 1000} mL
                        </p>
                        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                          Estimated from acute body mass loss (~1 kg mass
                          change ≈ 1 L fluid). Not a direct hydration
                          measurement.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {/* Estimated sweat loss */}
                  {exerciseResult.sweatLossL != null && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, delay: 0.4 }}
                      className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                    >
                      <div className="text-center">
                        <h3 className="mb-2 text-lg font-semibold">
                          Estimated Sweat Loss
                        </h3>
                        <p className="text-4xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                          {exerciseResult.sweatLossL} L
                        </p>
                        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                          ≈ {exerciseResult.sweatLossL * 1000} mL
                        </p>
                        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                          Pre − post weight + fluid consumed − urine passed.
                        </p>
                        {exerciseResult.measurementWarning && (
                          <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                            {exerciseResult.measurementWarning}
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {/* Estimated sweat rate */}
                  {exerciseResult.sweatRateLph != null && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, delay: 0.4 }}
                      className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                    >
                      <div className="text-center">
                        <h3 className="mb-2 text-lg font-semibold">
                          Estimated Sweat Rate
                        </h3>
                        <p className="text-4xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                          {exerciseResult.sweatRateLph} L/hour
                        </p>
                        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                          Sweat loss ÷ exercise duration
                        </p>
                        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                          One session&rsquo;s rate is not constant across every
                          workout.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {/* Rapid rehydration reference */}
                  {exerciseResult.rapidRehydration && recoveryWindow === "short" && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.6, delay: 0.4 }}
                      className="rounded-xl bg-amber-50 p-6 shadow-lg ring-1 ring-gray-100 dark:bg-amber-950/40 dark:ring-amber-900/40"
                    >
                      <div className="text-center">
                        <h3 className="mb-2 text-lg font-semibold text-amber-900 dark:text-amber-200">
                          Conditional Rapid-Rehydration Reference
                        </h3>
                        <p className="text-4xl font-extrabold tracking-tight text-amber-600 dark:text-amber-400">
                          {exerciseResult.rapidRehydration.lower}-{exerciseResult.rapidRehydration.upper} L
                        </p>
                        <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">
                          Approx. 125&ndash;150% of remaining fluid deficit for
                          short recovery windows. Distribute gradually&mdash;do
                          not drink all at once.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </div>
              ) : (
                <div className="mt-8 rounded-xl bg-gray-50 p-8 text-center dark:bg-gray-800/50">
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Enter pre- and post-exercise body weight to calculate your
                    exercise hydration results.
                  </p>
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}

      {/* Educational explanation */}
      {mode === "daily" && dailyReferenceUnits && !hasMedicalRestriction && (
        <div className="mt-6">
          <ResultExplanation
            whatItMeans={
              <>
                The weight-based daily water reference is{" "}
                {dailyReferenceUnits.liters} L/day ({dailyReferenceUnits.ml}
                ml), from all beverages and food, based on an observed adult
                population median of 35.5 mL/kg/day. It is an observational
                reference, not an individual requirement or drinking-water
                target.
              </>
            }
            whyItMatters={
              <>
                Adequate hydration supports circulation, temperature regulation,
                digestion and physical performance. For most healthy adults,
                thirst and normal drinking habits are sufficient. Your actual
                needs may differ depending on activity, climate, diet, body
                composition and health.
              </>
            }
            limitations={
              <>
                The study observed considerable variation (26.1&ndash;47.8
                mL/kg/day interquartile range). This reference does not apply
                to pregnancy, lactation, people with prescribed fluid
                restrictions, or those with heart or kidney disease. It is not
                a minimum intake threshold, a compulsory drinking target, or a
                medical prescription.
              </>
            }
          />
        </div>
      )}

      {/* Exercise educational explanation */}
      {mode === "exercise" && exerciseResult && !hasMedicalRestriction && (
        <div className="mt-6">
          <ResultExplanation
            whatItMeans={
              <>
                Body mass change of{" "}
                <span className="font-semibold">
                  {exerciseResult.bodyMassChangeKg >= 0 ? "+" : ""}
                  {exerciseResult.bodyMassChangeKg} kg
                </span>
                ({exerciseResult.bodyMassChangePct >= 0 ? "+" : ""}{exerciseResult.bodyMassChangePct}%)
                approximates acute fluid change.{" "}
                {exerciseResult.remainingDeficitL > 0 ? (
                  <>
                    Remaining estimated fluid deficit:{}&nbsp;
                    <span className="font-semibold">
                      {exerciseResult.remainingDeficitL} L
                    </span>.
                  </>
                ) : (
                  <>
                    No positive body mass deficit was measured.
                  </>
                )}
              </>
            }
            whyItMatters={
              <>
                Replace sweat losses gradually during recovery. Ordinary meals
                and gradual fluid intake support recovery after most workouts.
                For short recovery windows (within about four hours), a
                conditional rapid-rehydration reference of about 125&ndash;150%
                of the remaining deficit may be appropriate.
              </>
            }
            limitations={
              <>
                Body mass change may reflect factors other than fluid (gut
                contents, glycogen, etc.). Sweat rate from one session is not
                constant across every workout. People with heart or kidney
                disease, or prescribed fluid restrictions, must follow their
                healthcare provider rather than this estimate. Drinking far
                more than your body needs can cause exercise-associated
                hyponatremia, which can be serious.
              </>
            }
          />
        </div>
      )}

      {/* Hyponatremia warning */}
      <div className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-900 ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900/40">
        <p>
          <strong>Do not overdrink.</strong> Drinking far more fluid than your
          body needs, especially during prolonged exercise, can cause
          exercise-associated hyponatremia (low blood sodium), which can be
          serious. Drink according to thirst and replace sweat losses rather
          than forcing a fixed volume.
        </p>
      </div>

      {/* Shareable results section */}
      {mode === "daily" && dailyShareResult && (
        <div className="mt-8">
          <div className="text-center mb-6">
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              Your Shareable Result
            </h3>
            <p className="text-gray-600 dark:text-gray-300">
              Interactive fitness-inspired result card with animations
            </p>
          </div>
          <div className="flex justify-center px-2 sm:px-4">
            <div className="w-full max-w-xs sm:max-w-sm transform hover:scale-105 transition-transform duration-300">
              <ResultCard
                ref={dailyCardRef}
                type="water"
                value={dailyShareResult.value}
                category="Population reference"
                subtitle="Includes beverages and food"
                aspectRatio="square"
              />
            </div>
          </div>
          <div className="text-center mt-6">
            <ShareButton
              ref={dailyCardRef}
              onGenerateImage={handleGenerateDailyImage}
              shareData={dailyShareData}
              variant="secondary"
              className="mx-auto"
            />
          </div>
        </div>
      )}

      {mode === "exercise" && exerciseShareResult && (
        <div className="mt-8">
          <div className="text-center mb-6">
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              Your Shareable Result
            </h3>
            <p className="text-gray-600 dark:text-gray-300">
              Interactive fitness-inspired result card with animations
            </p>
          </div>
          <div className="flex justify-center px-2 sm:px-4">
            <div className="w-full max-w-xs sm:max-w-sm transform hover:scale-105 transition-transform duration-300">
              <ResultCard
                ref={exerciseCardRef}
                type="water"
                value={exerciseShareResult.value}
                category="Exercise hydration"
                subtitle={exerciseShareResult.alternativeUnits}
                aspectRatio="square"
              />
            </div>
          </div>
          <div className="text-center mt-6">
            <ShareButton
              ref={exerciseCardRef}
              onGenerateImage={handleGenerateExerciseImage}
              shareData={exerciseShareData}
              variant="secondary"
              className="mx-auto"
            />
          </div>
        </div>
      )}

      {/* Hidden Shareable Cards for Image Generation */}
      {dailyShareResult && (
        <div className="fixed -top-[9999px] -left-[9999px] pointer-events-none">
          <ResultCard
            ref={dailyCardRef}
            type="water"
            value={dailyShareResult.value}
            category="Population reference"
            subtitle="Includes beverages and food"
            aspectRatio="square"
          />
        </div>
      )}
      {exerciseShareResult && (
        <div className="fixed -top-[9999px] -left-[9999px] pointer-events-none">
          <ResultCard
            ref={exerciseCardRef}
            type="water"
            value={exerciseShareResult.value}
            category="Exercise hydration"
            subtitle={exerciseShareResult.alternativeUnits}
            aspectRatio="square"
          />
        </div>
      )}

      {/* Calculator Next Step */}
      <CalculatorNextStep calculatorId="water-intake" />
    </div>
  );
}
