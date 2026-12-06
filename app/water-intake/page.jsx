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
  lifeStageWaterReference,
  ADULT_WATER_AI,
  weightBasedDailyLiters,
  dailyWaterDisplay,
  formatWeightInput,
  formatFluidInput,
  fluidVolumeDisplay,
  fluidRateDisplay,
  massChangeDisplay,
  exerciseHydrationCalculation,
  lbToKgHydration,
  flOzToLiterHydration,
  parseFiniteNumber,
} from "@/lib/calculators.mjs";
import {
  faDumbbell,
  faSun,
  faAppleAlt,
  faRunning,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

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

// Life-stage selection for female users. An unselected state ("") is NOT the
// same as "neither": an explicit choice is required before a numerical result
// is shown. "both" has no combined numerical recommendation.
const LIFE_STAGE_OPTIONS = [
  { value: "neither", label: "Neither" },
  { value: "pregnant", label: "Pregnant" },
  { value: "breastfeeding", label: "Breastfeeding" },
  { value: "both", label: "Both pregnant and breastfeeding" },
];

export default function HydrationCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // Calculation mode: "daily" or "exercise".
  const [mode, setMode] = useState("daily");
  // No calculation-affecting defaults: inputs start blank/unselected.
  const [gender, setGender] = useState("");
  const [age, setAge] = useState(null);
  const [weightKg, setWeightKg] = useState(null);
  // Display strings for the unit-aware inputs. Canonical values (kg, L) are
  // never re-derived from rounded display text, so repeated unit switching
  // cannot introduce conversion drift.
  const [weightInput, setWeightInput] = useState("");
  // Life stage: "" (unselected), "neither", "pregnant", "breastfeeding", "both".
  const [lifeStage, setLifeStage] = useState("");
  const [selectedConditions, setSelectedConditions] = useState([]);

  // Exercise hydration inputs (canonical kg / L / minutes + display strings).
  const [preWeightKg, setPreWeightKg] = useState(null);
  const [preWeightInput, setPreWeightInput] = useState("");
  const [postWeightKg, setPostWeightKg] = useState(null);
  const [postWeightInput, setPostWeightInput] = useState("");
  const [exerciseDurationMinutes, setExerciseDurationMinutes] = useState(null);
  const [fluidConsumedL, setFluidConsumedL] = useState(null);
  const [fluidConsumedInput, setFluidConsumedInput] = useState("");
  const [urinePassedL, setUrinePassedL] = useState(null);
  const [urinePassedInput, setUrinePassedInput] = useState("");
  const [recoveryWindow, setRecoveryWindow] = useState("normal");

  // Unit switching only reformats the display strings from the canonical
  // values; the physical quantities are preserved exactly.
  const handleUnitChange = (next) => {
    if (next === unitSystem) return;
    setWeightInput(formatWeightInput(weightKg, next));
    setPreWeightInput(formatWeightInput(preWeightKg, next));
    setPostWeightInput(formatWeightInput(postWeightKg, next));
    setFluidConsumedInput(formatFluidInput(fluidConsumedL, next));
    setUrinePassedInput(formatFluidInput(urinePassedL, next));
    setUnitSystem(next);
  };

  const handleWeightChange = (value) => {
    setWeightInput(value == null ? "" : String(value));
    const n = parseFiniteNumber(value);
    setWeightKg(
      n == null ? null : unitSystem === "imperial" ? lbToKgHydration(n) : n
    );
  };

  const handlePreWeightChange = (value) => {
    setPreWeightInput(value == null ? "" : String(value));
    const n = parseFiniteNumber(value);
    setPreWeightKg(
      n == null ? null : unitSystem === "imperial" ? lbToKgHydration(n) : n
    );
  };

  const handlePostWeightChange = (value) => {
    setPostWeightInput(value == null ? "" : String(value));
    const n = parseFiniteNumber(value);
    setPostWeightKg(
      n == null ? null : unitSystem === "imperial" ? lbToKgHydration(n) : n
    );
  };

  const handleFluidConsumedChange = (value) => {
    setFluidConsumedInput(value == null ? "" : String(value));
    const n = parseFiniteNumber(value);
    if (n == null) {
      setFluidConsumedL(null);
      return;
    }
    setFluidConsumedL(
      unitSystem === "imperial" ? flOzToLiterHydration(n) : n / 1000
    );
  };

  const handleUrinePassedChange = (value) => {
    setUrinePassedInput(value == null ? "" : String(value));
    const n = parseFiniteNumber(value);
    if (n == null) {
      setUrinePassedL(null);
      return;
    }
    setUrinePassedL(
      unitSystem === "imperial" ? flOzToLiterHydration(n) : n / 1000
    );
  };

  // Share functionality (two separate shareable card refs, one per mode).
  // The hook-owned refs must be attached to the hidden export cards so
  // generateImage() can capture them.
  const {
    shareableCardRef: dailyShareableCardRef,
    generateImage: generateDailyImage,
    generateShareData: generateDailyShareData,
    validateResultForPrivacy: validateDailyResultForPrivacy,
  } = useShareableImage('water-intake-daily');
  const {
    shareableCardRef: exerciseShareableCardRef,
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

  const selectedConditionData = useMemo(
    () => HEALTH_CONDITIONS.filter((c) => selectedConditions.includes(c.id)),
    [selectedConditions]
  );

  const hasMedicalRestriction = selectedConditionData.some(
    (c) => c.severity === "medical"
  );

  // ---------- Daily Hydration mode ----------
  // Pregnancy and breastfeeding use fixed National Academies population
  // Adequate Intake references (total water from food and beverages) and do
  // not require body weight. "Both" has no combined numerical recommendation.
  // An unselected life stage is not treated as "neither": female users must
  // choose explicitly before a numerical result is displayed.
  const lifeStageReference = useMemo(
    () => lifeStageWaterReference(lifeStage),
    [lifeStage]
  );

  // Single conditional-result model so no render path can dereference a null
  // weight-based result. Priority: age eligibility, medical restriction, an
  // explicit life-stage choice for female users, combined life stage, the
  // fixed population reference, then the weight-based reference. Each
  // numerical result carries canonical (unrounded) litres; display units are
  // derived from that single value.
  const dailyResult = useMemo(() => {
    if (!isAdult) return { kind: "age" };
    if (hasMedicalRestriction) return { kind: "medical" };
    if (gender === "female" && lifeStage === "") {
      return { kind: "select-life-stage" };
    }
    if (lifeStage === "both") return { kind: "combined" };
    if (lifeStageReference) {
      return {
        kind: "population",
        reference: lifeStageReference,
        liters: lifeStageReference.liters,
      };
    }
    const liters = weightBasedDailyLiters(weightKg);
    if (liters == null) return { kind: "enter-weight" };
    return { kind: "weight", liters };
  }, [
    isAdult,
    hasMedicalRestriction,
    gender,
    lifeStage,
    lifeStageReference,
    weightKg,
  ]);

  // One display formatter feeds the visible result, the shareable preview,
  // the hidden export card, and the share text so they always agree.
  const dailyDisplay = useMemo(
    () =>
      dailyResult.kind === "weight" || dailyResult.kind === "population"
        ? dailyWaterDisplay(dailyResult.liters, unitSystem)
        : null,
    [dailyResult, unitSystem]
  );

  // Population Guideline Comparison rows follow the selected unit system.
  const comparisonRows = useMemo(
    () =>
      [
        { label: "Adult male", liters: ADULT_WATER_AI.male },
        { label: "Adult female", liters: ADULT_WATER_AI.female },
        { label: "Pregnancy", liters: ADULT_WATER_AI.pregnancy },
        { label: "Lactation", liters: ADULT_WATER_AI.lactation },
      ].map((row) => ({
        ...row,
        display: dailyWaterDisplay(row.liters, unitSystem),
      })),
    [unitSystem]
  );

  const dailyShareResult = useMemo(() => {
    if (!isAdult || hasMedicalRestriction || !dailyDisplay) return null;
    return validateDailyResultForPrivacy(
      {
        value: dailyDisplay.value,
        unit: dailyDisplay.unit,
        alternativeUnits:
          dailyDisplay.system === "imperial"
            ? `${dailyDisplay.litersText} L | ${dailyDisplay.cups} US cups`
            : `${dailyDisplay.ml} mL | ${dailyDisplay.cups} US cups`,
      },
      ["age", "weightKg", "gender", "selectedConditions", "lifeStage"]
    );
  }, [dailyDisplay, isAdult, hasMedicalRestriction, validateDailyResultForPrivacy]);

  const dailyShareData = useMemo(() => {
    if (!dailyShareResult) return null;
    return generateDailyShareData(dailyShareResult);
  }, [dailyShareResult, generateDailyShareData]);

  const handleGenerateDailyImage = async () => {
    if (!dailyShareResult) throw new Error('No results to share');
    return await generateDailyImage();
  };

  const handleGenderChange = (value) => {
    setGender(value);
    // Life-stage selections only apply to female; clear stale state on change.
    setLifeStage("");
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

  const exerciseDisplay = useMemo(() => {
    if (!exerciseResult) return null;
    const otherSystem = unitSystem === "imperial" ? "metric" : "imperial";
    return {
      mass: massChangeDisplay(exerciseResult.bodyMassChangeKg, unitSystem),
      pct: exerciseResult.bodyMassChangePct,
      deficit: fluidVolumeDisplay(exerciseResult.remainingDeficitL, unitSystem),
      deficitAlt: fluidVolumeDisplay(exerciseResult.remainingDeficitL, otherSystem),
      sweatLoss:
        exerciseResult.sweatLossL != null
          ? fluidVolumeDisplay(exerciseResult.sweatLossL, unitSystem)
          : null,
      sweatLossAlt:
        exerciseResult.sweatLossL != null
          ? fluidVolumeDisplay(exerciseResult.sweatLossL, otherSystem)
          : null,
      sweatRate:
        exerciseResult.sweatRateLph != null
          ? fluidRateDisplay(exerciseResult.sweatRateLph, unitSystem)
          : null,
      rapid: exerciseResult.rapidRehydration
        ? {
            lower: fluidVolumeDisplay(exerciseResult.rapidRehydration.lower, unitSystem),
            upper: fluidVolumeDisplay(exerciseResult.rapidRehydration.upper, unitSystem),
          }
        : null,
      measurementWarning: exerciseResult.measurementWarning,
    };
  }, [exerciseResult, unitSystem]);

  const exerciseShareResult = useMemo(() => {
    if (!exerciseDisplay || !exerciseDisplay.deficit || hasMedicalRestriction) {
      return null;
    }
    return validateExerciseResultForPrivacy(
      {
        value: exerciseDisplay.deficit.value,
        unit: exerciseDisplay.deficit.unit,
        alternativeUnits: [
          exerciseDisplay.sweatLoss
            ? `Sweat loss ≈ ${exerciseDisplay.sweatLoss.value} ${exerciseDisplay.sweatLoss.unit}`
            : null,
          exerciseDisplay.sweatRate
            ? `Sweat rate ≈ ${exerciseDisplay.sweatRate.value} ${exerciseDisplay.sweatRate.unit}`
            : null,
          exerciseDisplay.rapid
            ? `Rapid rehydration ≈ ${exerciseDisplay.rapid.lower.value}–${exerciseDisplay.rapid.upper.value} ${exerciseDisplay.rapid.lower.unit}`
            : null,
        ].filter(Boolean).join(" | "),
      },
      ["preWeightKg", "postWeightKg", "fluidConsumedL", "urinePassedL", "exerciseDurationMinutes", "recoveryWindow", "selectedConditions"]
    );
  }, [exerciseDisplay, hasMedicalRestriction, validateExerciseResultForPrivacy]);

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
        <UnitToggle unitSystem={unitSystem} onUnitChange={handleUnitChange} calculatorType="water-intake" />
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
              {/* Basic Information - compact layout */}
              <div className="space-y-5">
                <h3 className="text-lg font-semibold">Basic Information</h3>

                {/* Adult eligibility */}
                <div className="flex items-start gap-3">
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
                    Sex
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Used for comparison with sex-specific population hydration guidelines.
                  </p>
                  <div className="flex gap-4 mt-2">
                    {["male", "female"].map((g) => (
                      <label key={g} className="flex items-center">
                        <input
                          type="radio"
                          name="gender"
                          value={g}
                          checked={gender === g}
                          onChange={(e) => handleGenderChange(e.target.value)}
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
                  value={weightInput}
                  onChange={handleWeightChange}
                  type="number"
                  placeholder={unitSystem === "metric" ? "70" : "154"}
                  min="1"
                />

                {/* Life-stage selection (female only) */}
                {gender === "female" && (
                  <fieldset className="space-y-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                    <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Pregnancy &amp; Breastfeeding
                    </legend>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Hydration references differ during pregnancy and
                      breastfeeding. Select the option that applies to you.
                    </p>
                    <div className="space-y-2">
                      {LIFE_STAGE_OPTIONS.map((option) => (
                        <label
                          key={option.value}
                          className="flex items-center cursor-pointer"
                        >
                          <input
                            type="radio"
                            name="lifeStage"
                            value={option.value}
                            checked={lifeStage === option.value}
                            onChange={() => setLifeStage(option.value)}
                            className="mr-2 h-4 w-4 text-blue-600"
                          />
                          <span className="text-sm font-medium">
                            {option.label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </div>

              {/* Health Conditions */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Health Conditions</h3>
                <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">
                  Select any applicable conditions. Some conditions may require individualized hydration guidance and prevent general estimates from being displayed.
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

              {dailyResult.kind === "medical" && (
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
              )}

              {dailyResult.kind === "select-life-stage" && (
                <div className="mt-8 rounded-xl bg-gray-50 p-8 text-center dark:bg-gray-800/50">
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Select a life stage above to see the applicable daily
                    hydration reference.
                  </p>
                </div>
              )}

              {dailyResult.kind === "combined" && (
                <div className="mt-8 rounded-xl bg-amber-50 p-6 text-center ring-1 ring-inset ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40">
                  <h3 className="mb-2 text-lg font-semibold text-amber-900 dark:text-amber-200">
                    Individualized Guidance
                  </h3>
                  <p className="text-sm text-amber-800 dark:text-amber-300">
                    Separate pregnancy and breastfeeding references exist, but
                    there is no combined numerical recommendation for both
                    together. Follow your healthcare provider&rsquo;s
                    individualized guidance.
                  </p>
                </div>
              )}

              {dailyResult.kind === "population" && dailyDisplay && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.4 }}
                  className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                >
                  <div className="text-center">
                    <h3 className="mb-4 text-lg font-semibold">
                      {dailyResult.reference.basis === "pregnancy"
                        ? "Pregnancy Total-Water Reference"
                        : "Breastfeeding Total-Water Reference"}
                    </h3>
                    <p className="text-4xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                      {dailyDisplay.value} {dailyDisplay.unit}
                    </p>
                    <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                      ≈ {dailyDisplay.ml} mL &middot; ≈ {dailyDisplay.flOz} US fl oz &middot; ≈ {dailyDisplay.cups} US cups
                    </p>
                    <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                      National Academies population Adequate Intake for total
                      water from food and beverages. This population reference
                      includes water from food and beverages. The weight-based
                      observational equation is not used for this life stage.
                    </p>
                  </div>
                </motion.div>
              )}

              {dailyResult.kind === "enter-weight" && (
                <div className="mt-8 rounded-xl bg-gray-50 p-8 text-center dark:bg-gray-800/50">
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Enter your body weight to see the weight-based daily water
                    reference.
                  </p>
                </div>
              )}

              {dailyResult.kind === "weight" && dailyDisplay && (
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
                        {dailyDisplay.value} {dailyDisplay.unit}
                      </p>
                      <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                        ≈ {dailyDisplay.ml} mL &middot; ≈ {dailyDisplay.flOz} US fl oz &middot; ≈ {dailyDisplay.cups} US cups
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
                          {comparisonRows.map((row) => (
                            <tr
                              key={row.label}
                              className="border-t border-gray-100 dark:border-gray-700"
                            >
                              <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300">
                                {row.label}
                              </td>
                              <td className="px-2 py-1 text-sm text-gray-700 dark:text-gray-300 text-right">
                                {row.display.value} {row.display.unit}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                        Adequate Intakes for total water from all beverages and
                        food (National Academies, 2005). ICMR&ndash;NIN 2024
                        provides general drinking-fluid guidance of{" "}
                        {unitSystem === "imperial"
                          ? "about 67.6 US fl oz/day"
                          : "about 2 L/day"}{" "}
                        for a generally healthy adult. Total water is not the
                        same as a drinking-water target.
                      </p>
                    </div>
                  </motion.div>

                  {/* Factors Affecting Hydration */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.4 }}
                    className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
                  >
                    <div className="text-center">
                      <h3 className="mb-4 text-lg font-semibold flex items-center justify-center gap-2">
                        <FontAwesomeIcon icon={faRunning} className="text-blue-600 dark:text-blue-400" size="lg" />
                        Factors Affecting Hydration
                      </h3>
                      <div className="space-y-4 text-left text-sm">
                        <div className="flex gap-3">
                          <FontAwesomeIcon icon={faDumbbell} className="text-blue-600 dark:text-blue-400 mt-1" size="sm" />
                          <div>
                            <p className="font-medium text-gray-700 dark:text-gray-300">Physical Activity</p>
                            <p className="text-gray-600 dark:text-gray-400">
                              Exercise and sweating can increase fluid requirements. Individual losses depend on exercise duration, intensity and sweat rate.
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-3">
                          <FontAwesomeIcon icon={faSun} className="text-blue-600 dark:text-blue-400 mt-1" size="sm" />
                          <div>
                            <p className="font-medium text-gray-700 dark:text-gray-300">Climate</p>
                            <p className="text-gray-600 dark:text-gray-400">
                              Hot or humid conditions can increase hydration demands. Requirements vary between individuals and environments.
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-3">
                          <FontAwesomeIcon icon={faAppleAlt} className="text-blue-600 dark:text-blue-400 mt-1" size="sm" />
                          <div>
                            <p className="font-medium text-gray-700 dark:text-gray-300">Diet</p>
                            <p className="text-gray-600 dark:text-gray-400">
                              Water contained in food contributes to total daily water intake.
                            </p>
                          </div>
                        </div>
                        <div className="pt-4 border-t border-gray-100 dark:border-gray-700">
                          <p className="font-medium text-gray-700 dark:text-gray-300">Exercise Hydration</p>
                          <p className="text-gray-600 dark:text-gray-400 mb-3">
                            For personalized sweat loss, fluid deficit and post-workout replacement estimates based on your measurements.
                          </p>
                          <button
                            onClick={() => setMode("exercise")}
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                          >
                            <FontAwesomeIcon icon={faRunning} size="sm" />
                            Explore Exercise Hydration
                          </button>
                        </div>
                      </div>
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
                value={preWeightInput}
                onChange={handlePreWeightChange}
                type="number"
                placeholder={unitSystem === "metric" ? "75" : "165"}
                min="1"
              />

              <InputField
                label={`Post-exercise weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
                value={postWeightInput}
                onChange={handlePostWeightChange}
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
                label={`Fluid consumed during exercise (${unitSystem === "metric" ? "mL" : "US fl oz"})`}
                value={fluidConsumedInput}
                onChange={handleFluidConsumedChange}
                type="number"
                placeholder={unitSystem === "metric" ? "500" : "16.9"}
                min="0"
              />

              <InputField
                label={`Urine passed during exercise (${unitSystem === "metric" ? "mL" : "US fl oz"})`}
                value={urinePassedInput}
                onChange={handleUrinePassedChange}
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
                Select any applicable conditions. Some conditions may require individualized hydration guidance and prevent general estimates from being displayed.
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
                        {exerciseDisplay.mass.value === 0
                          ? `0 ${exerciseDisplay.mass.unit}`
                          : exerciseDisplay.mass.value > 0
                          ? `+${exerciseDisplay.mass.value} ${exerciseDisplay.mass.unit}`
                          : `${exerciseDisplay.mass.value} ${exerciseDisplay.mass.unit}`}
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
                          {exerciseDisplay.deficit.value} {exerciseDisplay.deficit.unit}
                        </p>
                        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                          ≈ {exerciseDisplay.deficitAlt.value} {exerciseDisplay.deficitAlt.unit}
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
                          {exerciseDisplay.sweatLoss.value} {exerciseDisplay.sweatLoss.unit}
                        </p>
                        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                          ≈ {exerciseDisplay.sweatLossAlt.value} {exerciseDisplay.sweatLossAlt.unit}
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
                          {exerciseDisplay.sweatRate.value} {exerciseDisplay.sweatRate.unit}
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
                          {exerciseDisplay.rapid.lower.value}-{exerciseDisplay.rapid.upper.value} {exerciseDisplay.rapid.lower.unit}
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
      {mode === "daily" && dailyResult.kind === "weight" && dailyDisplay && (
        <div className="mt-6">
          <ResultExplanation
            whatItMeans={
              <>
                The weight-based daily water reference is{" "}
                {dailyDisplay.value} {dailyDisplay.unit} ({dailyDisplay.ml}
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

      {mode === "daily" && dailyResult.kind === "population" && dailyDisplay && (
        <div className="mt-6">
          <ResultExplanation
            whatItMeans={
              <>
                The{" "}
                {dailyResult.reference.basis === "pregnancy"
                  ? "pregnancy"
                  : "breastfeeding"}{" "}
                total-water reference is{" "}
                {dailyDisplay.value} {dailyDisplay.unit}, a National
                Academies population Adequate Intake that includes water from
                food and beverages. The weight-based observational equation is
                not used for this life stage.
              </>
            }
            whyItMatters={
              <>
                Adequate hydration supports circulation, temperature regulation,
                digestion and physical performance, and needs can change during
                pregnancy and breastfeeding. This is a population reference, not
                an individual prescription.
              </>
            }
            limitations={
              <>
                This reference does not override your healthcare provider&rsquo;s
                advice, a prescribed fluid restriction, or guidance for heart or
                kidney disease. There is no combined numerical reference for
                being both pregnant and breastfeeding; individualized guidance
                applies.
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
                type="water"
                value={dailyShareResult.value}
                unit={dailyShareResult.unit}
                category="Population reference"
                subtitle="Includes beverages and food"
                aspectRatio="square"
              />
            </div>
          </div>
          <div className="text-center mt-6">
            <ShareButton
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
                type="water"
                value={exerciseShareResult.value}
                unit={exerciseShareResult.unit}
                category="Exercise hydration"
                subtitle={exerciseShareResult.alternativeUnits}
                aspectRatio="square"
              />
            </div>
          </div>
          <div className="text-center mt-6">
            <ShareButton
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
            ref={dailyShareableCardRef}
            type="water"
            value={dailyShareResult.value}
            unit={dailyShareResult.unit}
            category="Population reference"
            subtitle="Includes beverages and food"
            aspectRatio="square"
          />
        </div>
      )}
      {exerciseShareResult && (
        <div className="fixed -top-[9999px] -left-[9999px] pointer-events-none">
          <ResultCard
            ref={exerciseShareableCardRef}
            type="water"
            value={exerciseShareResult.value}
            unit={exerciseShareResult.unit}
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