"use client";

import "../calculators.css";
import ReadableSelect from "@/components/atoms/ReadableSelect";
import React, { useState, useMemo } from "react";
import { motion, MotionConfig } from "framer-motion";
import { faChartPie } from "@fortawesome/free-solid-svg-icons";
import { CalculatorResult, ResultAnnouncement, ResultMetric, ResultValue } from "@/components/atoms/CalculatorResult";
import InputField from "@/components/atoms/InputField";
import UnitToggle from "@/components/pages/bmi/UnitToggle";
import { EnergyAge, EnergyMeasurements, NutritionLifeStage, useBodyMeasurements } from "@/components/atoms/AdultEnergyInputs";
import ShareButton from "@/components/atoms/ShareButton";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { macroImageResult } from "@/lib/calculator-image-model.mjs";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import {
  calculateAdultEER,
  generalNutritionEligible,
  displayableEnergy,
  calculateMacros,
  isValidMacroDistribution,
  distributeMeals,
  mealShares,
  fitnessProteinGramsPerKg,
  ADULT_PAL_CATEGORIES,
  ADULT_PAL_DESCRIPTION_NOTE,
  MACRO_PRESETS,
  evaluateAdultAmdr,
  evaluateFitnessProtein,
  parseFiniteNumber,
} from "@/lib/calculators";

// Utility functions
const macroMetrics = [
  { key: "protein", label: "Protein", text: "text-red-700 dark:text-red-300", bar: "bg-red-600 dark:bg-red-400" },
  { key: "carbs", label: "Carbohydrates", text: "text-blue-700 dark:text-blue-300", bar: "bg-blue-600 dark:bg-blue-400" },
  { key: "fat", label: "Fat", text: "text-amber-800 dark:text-amber-300", bar: "bg-amber-600 dark:bg-amber-400" },
];

const round = (value, digits = 0) => {
  const p = Math.pow(10, digits);
  return Math.round(value * p) / p;
};

export default function MacroCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // No calculation-affecting defaults: every input starts blank/unselected.
  const [gender, setGender] = useState("");
  const [age, setAge] = useState(null);
  const [palCategory, setPalCategory] = useState(null);
  const [calories, setCalories] = useState(null);
  const [useCalculatedCalories, setUseCalculatedCalories] = useState(true);
  const [selectedPreset, setSelectedPreset] = useState("Balanced");
  const [customMacros, setCustomMacros] = useState({
    protein: null,
    carbs: null,
    fat: null,
  });
  // Display-only preference for the illustrative meal distribution (not a
  // nutritional recommendation). Changing this never alters daily totals.
  const [mealCount, setMealCount] = useState(3);
  const [mealPattern, setMealPattern] = useState("even");

  // Interaction-aware validation: only show required-field warnings after the
  // visitor has meaningfully interacted with (blurred) a field.
  const [genderTouched, setGenderTouched] = useState(false);
  const [palTouched, setPalTouched] = useState(false);
  const [caloriesTouched, setCaloriesTouched] = useState(false);

  const [lifeStage, setLifeStage] = useState("");
  const measurements = useBodyMeasurements();
  const { weight, height } = measurements;
  const eligible = generalNutritionEligible(age, useCalculatedCalories ? gender : null, lifeStage);
  const calculatedEER = eligible && useCalculatedCalories
    ? calculateAdultEER({ age, sex: gender, weightKg: weight.kg, heightCm: height.cm, palCategory })
    : null;
  function changeSource(calculated) {
    setUseCalculatedCalories(calculated);
    setLifeStage("");
  }

  // Whole-kcal display value for the calculated maintenance energy.
  const calculatedCalories =
    calculatedEER != null ? round(calculatedEER) : null;

  // Get current macro percentages
  const currentMacros = useMemo(() => {
    if (selectedPreset === "Custom") {
      return customMacros;
    }
    return MACRO_PRESETS.find(preset => preset.name === selectedPreset) || MACRO_PRESETS[0];
  }, [selectedPreset, customMacros]);

  const totalPercentage =
    currentMacros.protein == null ||
    currentMacros.carbs == null ||
    currentMacros.fat == null
      ? null
      : currentMacros.protein + currentMacros.carbs + currentMacros.fat;

  // A custom split is valid only when all three percentages are present, each
  // finite and within 0–100, and the total is 100% (decimal-tolerant). Presets
  // are always valid distributions.
  const distributionValid = isValidMacroDistribution(currentMacros);

  // Understandable message for an invalid custom distribution. No results,
  // meal distribution or share card are produced while this is shown.
  const customValidationMessage = (() => {
    if (selectedPreset !== "Custom" || distributionValid) return null;
    const { protein, carbs, fat } = customMacros;
    if (protein == null || carbs == null || fat == null) {
      return "Enter all three percentages to see your macro breakdown.";
    }
    if ([protein, carbs, fat].some((p) => !Number.isFinite(p) || p < 0 || p > 100)) {
      return "Each percentage must be between 0 and 100.";
    }
    return `Total: ${totalPercentage}% — percentages must add up to 100%.`;
  })();

  const totalCalories = useCalculatedCalories ? calculatedEER : calories;
  const macroBreakdown = useMemo(
    () => eligible && distributionValid ? calculateMacros(totalCalories, currentMacros) : null,
    [eligible, distributionValid, totalCalories, currentMacros]
  );
  const adultAmdr = macroBreakdown && evaluateAdultAmdr(currentMacros);

  // Fitness protein context (grams per kg body weight). Classification uses the
  // unrounded ratio so a raw value below 1.4 is not misclassified as "within"
  // merely because it displays as 1.4 (and likewise at the 2.0 boundary).
  // The numerator is the unrounded protein grams (raw calories × pct / 100 / 4),
  // not the already-rounded gram display value. In manual calorie mode the
  // protein g/kg context is hidden entirely so a previously entered (hidden)
  // body weight is never silently used.
  const proteinPerKgRaw = useMemo(() => {
    if (!useCalculatedCalories) return null;
    if (weight.kg == null || weight.kg <= 0) return null;
    if (calculatedEER == null || macroBreakdown == null) return null;
    return fitnessProteinGramsPerKg(
      calculatedEER,
      macroBreakdown.protein.percentage,
      weight.kg
    );
  }, [macroBreakdown, weight.kg, useCalculatedCalories, calculatedEER]);

  const proteinPerKgDisplay =
    proteinPerKgRaw != null ? round(proteinPerKgRaw, 1) : null;

  const fitnessProteinContext = useMemo(() => {
    if (proteinPerKgRaw == null) return null;
    return evaluateFitnessProtein(proteinPerKgRaw);
  }, [proteinPerKgRaw]);

  // Concise wording that stays accurate even when display rounding lands on a
  // reference boundary (e.g. raw 1.35 displays as 1.4 but is still below).
  const proteinContextText = (() => {
    if (fitnessProteinContext == null) return null;
    if (fitnessProteinContext === "below") {
      return proteinPerKgDisplay === 1.4
        ? "just below the commonly cited fitness reference range (1.4–2.0 g/kg)"
        : "below the commonly cited fitness reference range";
    }
    if (fitnessProteinContext === "above") {
      return proteinPerKgDisplay === 2.0
        ? "just above the commonly cited fitness reference range (1.4–2.0 g/kg)"
        : "above the commonly cited fitness reference range";
    }
    return "within the commonly cited fitness reference range";
  })();

  const handleMacroChange = (macro, value) => {
    setCustomMacros(prev => ({
      ...prev,
      [macro]: parseFiniteNumber(value),
    }));
  };

  // Prepare share data for macro results
  const imageResult = useMemo(
    () => macroImageResult(macroBreakdown?.protein, macroBreakdown?.carbs, macroBreakdown?.fat),
    [macroBreakdown],
  );

  // Illustrative meal distribution. Whole-gram totals reconcile exactly with
  // the displayed daily totals via the shared distributeMeals helper. Changing
  // the count or pattern affects only this section, never daily totals.
  const shares = mealShares(mealCount, mealPattern);
  const mealPlan = useMemo(() => {
    if (!macroBreakdown) return null;
    const protein = distributeMeals(macroBreakdown.protein.grams, mealCount, mealPattern);
    const carbs = distributeMeals(macroBreakdown.carbs.grams, mealCount, mealPattern);
    const fat = distributeMeals(macroBreakdown.fat.grams, mealCount, mealPattern);
    const totalCalories = useCalculatedCalories ? calculatedCalories : calories;
    const kcal =
      totalCalories != null ? distributeMeals(totalCalories, mealCount, mealPattern) : null;
    if (!protein || !carbs || !fat) return null;
    return { protein, carbs, fat, kcal };
  }, [macroBreakdown, mealCount, mealPattern, useCalculatedCalories, calculatedCalories, calories]);

  const mealLabels =
    mealCount === 3
      ? ["Breakfast", "Lunch", "Dinner"]
      : Array.from({ length: mealCount }, (_, i) => `Meal ${i + 1}`);

  return (<MotionConfig reducedMotion="user">
    <div className="ns-calculator calc-macros">
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6 }}
        className="calc-intro"
      >
        <h1>
          Macro <span>Calculator</span>
        </h1>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          Calculate your daily macronutrient distribution
        </p>
        <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
          Enter your own data for personalized results
        </p>
      </motion.div>

      {/* Calorie Source Selection */}
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, delay: 0.1 }}
        className="mb-6 calc-panel"
      >
        <h2 className="mb-4 text-lg font-semibold text-center">Calorie Source</h2>
        <div className="flex flex-wrap justify-center gap-4">
          <label className="flex items-center">
            <input
              type="radio"
              name="calorieSource"
              checked={useCalculatedCalories}
              onChange={() => changeSource(true)}
              className="mr-2 h-4 w-4 text-blue-600"
            />
            <span className="text-sm font-medium">Calculate from body stats</span>
          </label>
          <label className="flex items-center">
            <input
              type="radio"
              name="calorieSource"
              checked={!useCalculatedCalories}
              onChange={() => changeSource(false)}
              className="mr-2 h-4 w-4 text-blue-600"
            />
            <span className="text-sm font-medium">Enter manually</span>
          </label>
        </div>
      </motion.div>

      {/* Input Form */}
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="calc-panel"
      >
        {useCalculatedCalories ? (
          <div className="w-full">
            {/* Unit System Selector */}
            <div className="mb-6 flex justify-center">
              <UnitToggle unitSystem={unitSystem} onUnitChange={setUnitSystem} />
            </div>

            <h2 className="mb-4 text-lg font-semibold">Basic Information</h2>

            <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2">
              {/* Left column: sex and age */}
              <div className="min-w-0 space-y-4">

                {/* Sex Selection */}
                <div>
                  <p id="equation-label" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Sex Used by Equation
                  </p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  The equations use sex-specific coefficients. This choice
                  also determines whether a life-stage question applies.
                  </p>
                  <div role="radiogroup" aria-labelledby="equation-label" aria-invalid={genderTouched && !gender ? true : undefined} className="flex gap-4">
                  {["male", "female"].map((g) => (
                    <label key={g} className="flex items-center">
                      <input
                        type="radio"
                        name="gender"
                        aria-describedby={genderTouched && !gender ? "gender-error" : undefined}
                        value={g}
                        checked={gender === g}
                        onChange={(e) => { setGender(e.target.value); setLifeStage(""); }}
                        onBlur={() => setGenderTouched(true)}
                        className="mr-2 h-4 w-4 text-blue-600"
                      />
                      <span className="capitalize text-sm font-medium">
                        {g}
                      </span>
                    </label>
                  ))}
                </div>
                {genderTouched && !gender && (
                    <p id="gender-error" className="mt-1 text-xs text-red-700 dark:text-red-300" role="alert">
                      Please select your gender.
                    </p>
                  )}
                </div>

                <EnergyAge age={age} onChange={setAge} />
                {gender === "female" && <NutritionLifeStage value={lifeStage} onChange={setLifeStage} />}
              </div>
              <EnergyMeasurements measurements={measurements} unitSystem={unitSystem} />
            </div>

            {/* Physical Activity Level (PAL) — full width */}
            <div className="mt-6 w-full">
                <h2 className="text-lg font-semibold">Physical Activity Level</h2>
                <div>
                  <label htmlFor="macros-activity" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Physical Activity Level
                  </label>
                  <ReadableSelect
                    id="macros-activity"
                    aria-invalid={palTouched && palCategory == null}
                    aria-describedby={palTouched && palCategory == null ? "macros-activity-help macros-activity-error" : "macros-activity-help"}
                    value={palCategory == null ? "" : palCategory}
                    onChange={(e) => setPalCategory(e.target.value || null)}
                    onBlur={() => setPalTouched(true)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="">Select activity category</option>
                    {ADULT_PAL_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label} — {cat.description}
                      </option>
                    ))}
                  </ReadableSelect>
                  {palTouched && palCategory == null && (
                    <p id="macros-activity-error" className="mt-1 text-xs text-red-700 dark:text-red-300" role="alert">
                      Please select your physical activity category.
                    </p>
                  )}
                  <p id="macros-activity-help" className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    {ADULT_PAL_DESCRIPTION_NOTE}
                  </p>
                </div>
            </div>

            {/* Calculated result — full width */}
            <div className="mt-6 w-full rounded-lg bg-blue-50 p-4 text-center dark:bg-blue-950/40">
              <p className="text-sm font-medium text-blue-900 dark:text-blue-200">
                Calculated Daily Calories:{" "}
                {calculatedCalories != null ? calculatedCalories : "—"}
              </p>
              <p className="mt-1 text-sm">
                {calculatedEER != null ? "2023 DRI maintenance estimate in kcal/day."
                  : eligible && palCategory && height.cm != null && weight.kg != null
                    ? "Check the measurements and units. This combination cannot provide a reliable estimate." : ""}
              </p>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-md space-y-4">
            <EnergyAge age={age} onChange={setAge} />
            <NutritionLifeStage value={lifeStage} onChange={setLifeStage} />
            <InputField
              label="Daily Calorie Target"
              validationMessage={calories != null && !displayableEnergy(calories) ? "Check the amount. It must round to at least 1 kcal." : ""}
              error={caloriesTouched && calories == null ? "Please enter a daily calorie target." : undefined}
              value={calories == null ? "" : calories}
              onChange={(value) => setCalories(parseFiniteNumber(value))}
              onBlur={() => setCaloriesTouched(true)}
              type="number"
              placeholder="2000"
              min="1"
            />
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Use an amount you already have in kcal/day. This example cannot assess whether that amount meets your needs.
            </p>
          </div>
        )}

        {/* Macro Preset Selection */}
        <div className="mt-8">
          <h2 className="mb-4 text-lg font-semibold text-center">Macro Distribution</h2>
          <div className="mb-6">
            <label htmlFor="macros-preset" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Choose Preset
            </label>
            <ReadableSelect
              id="macros-preset"
              value={selectedPreset}
              onChange={(e) => setSelectedPreset(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            >
              {MACRO_PRESETS.map((preset) => (
                <option key={preset.name} value={preset.name}>
                  {preset.name} ({preset.protein}% / {preset.carbs}% / {preset.fat}%)
                </option>
              ))}
              <option value="Custom">Custom (user-defined)</option>
            </ReadableSelect>
          </div>

          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
            Presets illustrate the arithmetic of different splits. An adult reference range cannot establish personal suitability.
          </p>
          {/* Adult AMDR status */}
          {adultAmdr && (
            <div className="mt-4 rounded-lg p-3 text-center">
              {adultAmdr.withinRange ? (
                <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
                  <p className="text-sm text-emerald-800 dark:text-emerald-300 font-medium">
                    Within adult AMDR reference ranges (19+)
                  </p>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-1">
                    Protein {adultAmdr.protein.within ? "✓" : "✗"}&nbsp;|
                    Carbs {adultAmdr.carbs.within ? "✓" : "✗"}&nbsp;|
                    Fat {adultAmdr.fat.within ? "✓" : "✗"}
                  </p>
                </div>
              ) : (
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                  <p className="text-sm text-amber-800 dark:text-amber-300 font-medium">
                    Outside one or more adult AMDR reference ranges (19+)
                  </p>
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                    Outside:{' '}
                    {adultAmdr.outOfRangeMacros.join(", ")}{" "}
                    Reference: Protein 10–35% | Carbs 45–65% | Fat 20–35%.
                    This split falls outside those proportions. Discuss individual needs with a qualified dietitian.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Custom Macro Inputs */}
          {selectedPreset === "Custom" && (
            <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-3">
              <InputField
                label="Protein %"
                aria-invalid={customValidationMessage ? true : undefined}
                aria-describedby={customValidationMessage ? "distribution-error" : undefined}
                value={customMacros.protein == null ? "" : customMacros.protein}
                onChange={(value) => handleMacroChange("protein", value)}
                type="number"
                min="0"
                max="100"
                placeholder="25"
              />
              <InputField
                label="Carbohydrates %"
                aria-invalid={customValidationMessage ? true : undefined}
                aria-describedby={customValidationMessage ? "distribution-error" : undefined}
                value={customMacros.carbs == null ? "" : customMacros.carbs}
                onChange={(value) => handleMacroChange("carbs", value)}
                type="number"
                min="0"
                max="100"
                placeholder="45"
              />
              <InputField
                label="Fat %"
                aria-invalid={customValidationMessage ? true : undefined}
                aria-describedby={customValidationMessage ? "distribution-error" : undefined}
                value={customMacros.fat == null ? "" : customMacros.fat}
                onChange={(value) => handleMacroChange("fat", value)}
                type="number"
                min="0"
                max="100"
                placeholder="30"
              />
            </div>
          )}

          {customValidationMessage && (
            <div className="mt-4 rounded-lg bg-amber-100 p-3 text-center dark:bg-amber-900/30">
              <p id="distribution-error" className="text-sm text-amber-900 dark:text-amber-200">
                {customValidationMessage}
              </p>
            </div>
          )}

          {selectedPreset === "Keto" && (
            <div className="mt-4 rounded-lg bg-amber-100 p-3 text-center dark:bg-amber-900/30">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                The Keto preset is very low in carbohydrates (5%). This may not
                be suitable for everyone — consult a healthcare professional
                before starting a ketogenic diet.
              </p>
            </div>
          )}
        </div>
      </motion.div>

      <CalculatorResult title="Daily Macronutrient Distribution" icon={faChartPie} className="mt-8">
        <ResultAnnouncement key={String(!!macroBreakdown)}
          message={macroBreakdown ? `Illustrative distribution. ${macroBreakdown.protein.grams} grams protein, ${macroBreakdown.carbs.grams} grams carbohydrates and ${macroBreakdown.fat.grams} grams fat per day.` : ""}
        />
        {macroBreakdown ? (
          <>
            <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
              <strong>{useCalculatedCalories ? calculatedCalories : calories} kcal/day</strong> used for this illustrative distribution.
            </p>
            <div className="grid gap-3 md:flex md:flex-wrap md:[&>div]:min-w-min md:[&>div]:max-w-full md:[&>div]:flex-[1_1_30%]">
              {macroMetrics.map(({ key, label, text, bar }) => {
                const { grams, calories: energy, percentage } = macroBreakdown[key];
                return (
                  <ResultMetric key={key} title={label}>
                    <ResultValue value={grams} unit="g" className={text} />
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                      {energy} kcal/day · {percentage}% of daily energy
                    </p>
                    <div aria-hidden="true" className="mt-3 h-2 rounded-full bg-slate-200 dark:bg-slate-700">
                      <div className={`h-full rounded-full ${bar}`} style={{ width: `${percentage}%` }} />
                    </div>
                    {key === "protein" && proteinPerKgDisplay != null && (
                      <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                        ≈ {proteinPerKgDisplay} g per kg body weight · {proteinContextText} for exercising adults.
                      </p>
                    )}
                  </ResultMetric>
                );
              })}
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {eligible && distributionValid && totalCalories != null
              ? "Check the calorie amount and proportions. This example cannot be displayed reliably in whole grams."
              : "Complete your applicable details and a 100% split to see your macro breakdown."}
          </p>
        )}
        <ShareButton kind="macros" result={imageResult} scope={`${unitSystem}:${useCalculatedCalories}`} className="mt-4" />
      </CalculatorResult>

      {/* Educational explanation */}
      <div className="mt-6">
        <ResultExplanation
          whatItMeans={
            <>
              Macronutrients —{" "}
              <span className="font-semibold">protein</span>,{" "}
              <span className="font-semibold">carbohydrates</span>, and{" "}
              <span className="font-semibold">fats</span> — are the three main
              nutrients your body needs in large amounts. This example shows
              how the chosen calorie amount divides into grams of each nutrient.
              It cannot determine your individual dietary requirements.
            </>
          }
          whyItMatters={
            <>
              Protein supports muscle repair and maintenance. Carbohydrates
              are your body&apos;s main energy source. Fats are essential for
              hormone function and vitamin absorption. A balanced macro
              distribution helps support your fitness goals, whether that is
              losing weight, gaining muscle, or maintaining health.
            </>
          }
          limitations={
            <>
              There is no single best macro split for everyone. The right
              distribution depends on your activity level, training goals,
              lifestyle and health. Whole food sources matter more than exact gram counts.
            </>
          }
        />
      </div>

      {/* Meal Distribution */}
      {macroBreakdown && mealPlan && (
        <motion.div
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6, delay: 0.7 }}
          className="mt-8 calc-panel"
        >
          <h2 className="mb-2 text-center text-lg font-semibold">
            Daily Meal Distribution (Example)
          </h2>
          <p className="mb-4 text-center text-xs text-gray-500 dark:text-gray-400">
            An example of dividing your daily macros across meals — not a recommendation.
          </p>

          <div className="mb-6 flex justify-center">
            <label className="flex min-w-0 flex-wrap items-center justify-center gap-3 text-sm text-gray-700 dark:text-gray-300">
              <span>Meals per day</span>
              <select
                id="meals-per-day"
                value={mealCount}
                onChange={(e) => setMealCount(parseInt(e.target.value, 10))}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className="meal-pattern">
            <legend className="mx-auto mb-2 text-sm font-medium">Meal sizes</legend>
            <div>
              {[
                ["even", "Even split"],
                ["earlier", "Larger earlier"],
                ["later", "Larger later"],
              ].map(([value, label]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="mealPattern"
                    value={value}
                    checked={mealPattern === value}
                    onChange={() => setMealPattern(value)}
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="mt-2 text-center text-xs text-gray-400">
              Your daily totals stay the same.
            </p>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {mealLabels.map((meal, i) => (
              <div key={meal} className="rounded-lg bg-gray-50 p-4 dark:bg-gray-700/50">
                <div className="mb-3 text-center">
                  <h3 className="font-semibold">{meal}</h3>
                  {shares && <p className="mt-1 text-xs text-teal-200">{shares[i]}% of daily totals</p>}
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-2">
                    <span>Protein:</span>
                    <span className="font-medium text-red-700 dark:text-red-300">
                      {mealPlan.protein[i]}g
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-2">
                    <span>Carbs:</span>
                    <span className="font-medium text-blue-700 dark:text-blue-300">
                      {mealPlan.carbs[i]}g
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-2">
                    <span>Fat:</span>
                    <span className="font-medium text-yellow-800 dark:text-yellow-300">
                      {mealPlan.fat[i]}g
                    </span>
                  </div>
                  {mealPlan.kcal && (
                    <div className="mt-2 pt-2 border-t border-gray-300 dark:border-gray-600">
                      <div className="flex flex-wrap justify-between gap-x-2 font-semibold">
                        <span>Calories:</span>
                        <span>≈ {mealPlan.kcal[i]}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
            This is an example of dividing your daily macro distribution across
            meals. Meal frequency and distribution can be adjusted to suit
            individual preferences, training and daily routines. Calorie figures
            are approximate.
          </p>
        </motion.div>
      )}

      {/* Tips Section */}
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, delay: 0.8 }}
        className="mt-8 rounded-xl bg-gradient-to-r from-emerald-50 to-blue-50 p-6 dark:from-emerald-900/20 dark:to-blue-900/20"
      >
        <h2 className="mb-4 text-lg font-semibold text-center">
          🥗 Macro Guidelines
        </h2>
        <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <h3 className="font-medium text-red-700 dark:text-red-300">
              Protein-containing foods:
            </h3>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Eggs, fish and lean meats</li>
              <li>• Yogurt, cottage cheese and paneer</li>
              <li>• Tofu, soy products and beans/lentils</li>
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="font-medium text-blue-700 dark:text-blue-300">
              Carbohydrate-containing foods:
            </h3>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Oats, whole grains, rice and quinoa</li>
              <li>• Fruits and vegetables</li>
              <li>• Potatoes and sweet potatoes</li>
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="font-medium text-yellow-800 dark:text-yellow-300">
              Unsaturated-fat sources:
            </h3>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Nuts and seeds</li>
              <li>• Olive oil and other unsaturated vegetable oils</li>
              <li>• Avocados and oily fish</li>
            </ul>
          </div>
        </div>
      </motion.div>

      {/* Health Disclaimer */}
      <div className="mt-6">
        <HealthDisclaimer
          universalDisclaimer={
            <>
              The results provided are estimates based on general population
              formulas and the information you have entered. They are
              intended for general educational and fitness guidance, not as a
              substitute for professional medical advice. Individual
              requirements may vary depending on age, body composition,
              activity level, lifestyle, health status and other personal
              factors. These values should be treated as a starting reference,
              not fixed targets. Health Notice: If you have an existing medical
              condition, metabolic disorder, are taking medication, are
              pregnant, or have specific dietary or exercise restrictions,
              consult a qualified healthcare professional before making
              changes to your diet, hydration or exercise routine. Remember:
              Your fitness journey is individual. Use these results as a
              starting point and adjust your approach based on your body&apos;s
              response and professional guidance.
            </>
          }
          specificCaution={
            <>
              Macronutrient estimates are general nutritional references, not
              individualized dietary prescriptions. People with kidney disease,
              metabolic disorders or other conditions requiring dietary
              restrictions should seek guidance from a qualified healthcare
              professional or registered dietitian.
            </>
          }
        />
      </div>

      {/* Calculator Next Step */}
      <CalculatorNextStep calculatorId="macros" />

    </div>
  </MotionConfig>);
}
