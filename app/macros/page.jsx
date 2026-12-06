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
  calculateAdultEER,
  calculateMacros,
  isValidMacroDistribution,
  distributeMeals,
  fitnessProteinGramsPerKg,
  ADULT_PAL_CATEGORIES,
  ADULT_PAL_DESCRIPTION_NOTE,
  MACRO_PRESETS,
  evaluateAdultAmdr,
  evaluateFitnessProtein,
  parseFiniteNumber,
} from "@/lib/calculators";

// Utility functions
const round = (value, digits = 0) => {
  const p = Math.pow(10, digits);
  return Math.round(value * p) / p;
};

// Conversion utilities
const conversions = {
  kgToLb: (kg) => round(kg * 2.20462, 1),
  lbToKg: (lb) => round(lb / 2.20462, 1),
  cmToFtIn: (cm) => {
    const totalInches = cm / 2.54;
    const ft = Math.floor(totalInches / 12);
    const inches = round(totalInches % 12, 1);
    return { ft, in: inches };
  },
  ftInToCm: (ft, inches) => round((ft * 12 + inches) * 2.54, 1),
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

  // Interaction-aware validation: only show required-field warnings after the
  // visitor has meaningfully interacted with (blurred) a field.
  const [genderTouched, setGenderTouched] = useState(false);
  const [palTouched, setPalTouched] = useState(false);
  const [caloriesTouched, setCaloriesTouched] = useState(false);

  // Store both metric and imperial values; null = blank / not provided.
  const [weight, setWeight] = useState({ kg: null, lb: null });
  const [height, setHeight] = useState({ cm: null, ft: null, in: null });

  // Share functionality
  const { shareableCardRef, generateImage, generateShareData, validateResultForPrivacy } = useShareableImage('macros');

  // Weight handlers — convert only finite values; blank clears the pair.
  const handleWeightChange = (value, unit) => {
    const parsed = parseFiniteNumber(value);
    if (parsed == null) {
      setWeight({ kg: null, lb: null });
      return;
    }
    if (unit === "kg") {
      setWeight({ kg: parsed, lb: conversions.kgToLb(parsed) });
    } else {
      setWeight({ kg: conversions.lbToKg(parsed), lb: parsed });
    }
  };

  // Height handlers — convert only finite values; partial ft/in stays blank.
  const handleHeightChange = (value, unit) => {
    const parsed = parseFiniteNumber(value);
    if (parsed == null) {
      setHeight({ cm: null, ft: null, in: null });
      return;
    }
    if (unit === "cm") {
      const ftIn = conversions.cmToFtIn(parsed);
      setHeight({ cm: parsed, ft: ftIn.ft, in: ftIn.in });
    } else if (unit === "ft") {
      if (height.in == null) {
        setHeight({ cm: null, ft: parsed, in: null });
        return;
      }
      const cm = conversions.ftInToCm(parsed, height.in);
      setHeight({ cm, ft: parsed, in: height.in });
    } else if (unit === "in") {
      if (height.ft == null) {
        setHeight({ cm: null, ft: null, in: parsed });
        return;
      }
      const cm = conversions.ftInToCm(height.ft, parsed);
      setHeight({ cm, ft: height.ft, in: parsed });
    }
  };

  // Calculate calories using the 2023 DRI adult EER equation (age 19+).
  // Returns the raw (full-precision) EER, or null until every required input is
  // valid. The raw value feeds calculateMacros so Transformation and this page
  // agree; the rounded display value is derived separately.
  const calculatedEER = useMemo(() => {
    if (
      weight.kg == null ||
      height.cm == null ||
      age == null ||
      !gender ||
      palCategory == null
    ) {
      return null;
    }
    const computedEER = calculateAdultEER({
      age,
      sex: gender,
      weightKg: weight.kg,
      heightCm: height.cm,
      palCategory,
    });
    if (computedEER == null) return null;
    return computedEER;
  }, [weight.kg, height.cm, age, gender, palCategory]);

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
  const distributionValid =
    selectedPreset === "Custom"
      ? isValidMacroDistribution(customMacros)
      : true;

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

  // Adult AMDR (age 19+) status for the current macro split
  const adultAmdr = useMemo(() => {
    if (
      currentMacros.protein == null ||
      currentMacros.carbs == null ||
      currentMacros.fat == null
    ) {
      return null;
    }
    return evaluateAdultAmdr({
      protein: currentMacros.protein,
      carbs: currentMacros.carbs,
      fat: currentMacros.fat,
    });
  }, [currentMacros]);

  // Calculate macro breakdown using the shared helper. The full-precision EER
  // (not a rounded value) is the calculation input, matching Transformation.
  // Null when inputs are invalid or a custom distribution is invalid, so no
  // misleading or stale result is rendered.
  const macroBreakdown = useMemo(() => {
    const totalCalories = useCalculatedCalories ? calculatedEER : calories;
    if (totalCalories == null) return null;
    if (selectedPreset === "Custom") {
      if (!distributionValid) return null;
      return calculateMacros(totalCalories, customMacros);
    }
    const preset = MACRO_PRESETS.find(preset => preset.name === selectedPreset);
    if (!preset) return null;
    return calculateMacros(totalCalories, preset);
  }, [calculatedEER, calories, useCalculatedCalories, customMacros, selectedPreset, distributionValid]);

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
  const shareResult = useMemo(() => {
    if (!macroBreakdown || !distributionValid) return null;

    return validateResultForPrivacy({
      protein: macroBreakdown.protein.grams,
      carbs: macroBreakdown.carbs.grams,
      fat: macroBreakdown.fat.grams,
      totalCalories: useCalculatedCalories ? calculatedCalories : calories,
      preset: selectedPreset !== 'Custom' ? selectedPreset : 'Custom Split'
    }, ['weight', 'height', 'age', 'gender', 'activityLevel']); // Exclude sensitive input data
  }, [macroBreakdown, distributionValid, useCalculatedCalories, calculatedCalories, calories, selectedPreset, validateResultForPrivacy]);

  const shareData = useMemo(() => {
    if (!shareResult) return null;
    return generateShareData(shareResult);
  }, [shareResult, generateShareData]);

  const handleGenerateImage = async () => {
    if (!shareResult) throw new Error('No results to share');
    return await generateImage();
  };

  const macroValue = (macro) =>
    macroBreakdown ? macroBreakdown[macro].grams : "—";
  const macroCalories = (macro) =>
    macroBreakdown ? macroBreakdown[macro].calories : "—";
  const macroPct = (macro) =>
    macroBreakdown ? macroBreakdown[macro].percentage : "—";
  const barWidth = (macro) =>
    macroBreakdown ? macroBreakdown[macro].percentage : 0;

  // Illustrative meal distribution. Whole-gram totals reconcile exactly with
  // the displayed daily totals via the shared distributeMeals helper. Changing
  // the meal count affects only this section, never daily totals.
  const mealPlan = useMemo(() => {
    if (!macroBreakdown) return null;
    const protein = distributeMeals(macroBreakdown.protein.grams, mealCount);
    const carbs = distributeMeals(macroBreakdown.carbs.grams, mealCount);
    const fat = distributeMeals(macroBreakdown.fat.grams, mealCount);
    const totalCalories = useCalculatedCalories ? calculatedCalories : calories;
    const kcal =
      totalCalories != null ? distributeMeals(totalCalories, mealCount) : null;
    if (!protein || !carbs || !fat) return null;
    return { protein, carbs, fat, kcal };
  }, [macroBreakdown, mealCount, useCalculatedCalories, calculatedCalories, calories]);

  const mealLabels =
    mealCount === 3
      ? ["Breakfast", "Lunch", "Dinner"]
      : Array.from({ length: mealCount }, (_, i) => `Meal ${i + 1}`);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-8 text-center"
      >
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Macro Calculator
        </h2>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          Calculate your daily macronutrient distribution
        </p>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Enter your own data for personalized results
        </p>
      </motion.div>

      {/* Calorie Source Selection */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.1 }}
        className="mb-6 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
      >
        <h3 className="mb-4 text-lg font-semibold text-center">Calorie Target</h3>
        <div className="flex justify-center gap-4">
          <label className="flex items-center">
            <input
              type="radio"
              name="calorieSource"
              checked={useCalculatedCalories}
              onChange={() => setUseCalculatedCalories(true)}
              className="mr-2 h-4 w-4 text-blue-600"
            />
            <span className="text-sm font-medium">Calculate from body stats</span>
          </label>
          <label className="flex items-center">
            <input
              type="radio"
              name="calorieSource"
              checked={!useCalculatedCalories}
              onChange={() => setUseCalculatedCalories(false)}
              className="mr-2 h-4 w-4 text-blue-600"
            />
            <span className="text-sm font-medium">Enter manually</span>
          </label>
        </div>
      </motion.div>

      {/* Input Form */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
      >
        {useCalculatedCalories ? (
          <div className="w-full">
            {/* Unit System Selector */}
            <div className="mb-6 flex justify-center">
              <UnitToggle unitSystem={unitSystem} onUnitChange={setUnitSystem} />
            </div>

            <h3 className="mb-4 text-lg font-semibold">Basic Information</h3>

            <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2">
              {/* Left column: sex and age */}
              <div className="min-w-0 space-y-4">

                {/* Sex Selection */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Sex Used by Equation
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    The published energy equations use male/female sex-specific
                    coefficients. This selection is used only to choose the
                    equation.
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
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400" role="alert">
                      Please select your gender.
                    </p>
                  )}
                </div>

                {/* Age */}
                <InputField
                  label="Age"
                  value={age == null ? "" : age}
                  onChange={(value) => setAge(parseFiniteNumber(value))}
                  type="number"
                  placeholder="25"
                  min="1"
                  max="120"
                />
              </div>

              {/* Right column: weight and height */}
              <div className="min-w-0 space-y-4">
                {/* Weight */}
                <InputField
                  label={`Weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
                  value={unitSystem === "metric" ? (weight.kg == null ? "" : weight.kg) : (weight.lb == null ? "" : weight.lb)}
                  onChange={(value) =>
                    handleWeightChange(
                      value,
                      unitSystem === "metric" ? "kg" : "lb"
                    )
                  }
                  type="number"
                  placeholder={unitSystem === "metric" ? "70" : "154"}
                  min="1"
                />

                {/* Height */}
                {unitSystem === "metric" ? (
                  <InputField
                    label="Height (cm)"
                    value={height.cm == null ? "" : height.cm}
                    onChange={(value) => handleHeightChange(value, "cm")}
                    type="number"
                    placeholder="170"
                    min="1"
                  />
                ) : (
                  <div>
                    <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                      Height
                    </p>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <InputField
                          label="Height (ft)"
                          value={height.ft == null ? "" : height.ft}
                          onChange={(value) => handleHeightChange(value, "ft")}
                          type="number"
                          placeholder="5"
                          min="1"
                        />
                      </div>
                      <div className="flex-1">
                        <InputField
                          label="Height (in)"
                          value={height.in == null ? "" : height.in}
                          onChange={(value) => handleHeightChange(value, "in")}
                          type="number"
                          placeholder="7"
                          min="0"
                          max="11"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Physical Activity Level (PAL) — full width */}
            <div className="mt-6 w-full">
                <h3 className="text-lg font-semibold">Physical Activity Level</h3>
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Physical Activity Level
                  </label>
                  <select
                    value={palCategory == null ? "" : palCategory}
                    onChange={(e) => setPalCategory(e.target.value)}
                    onBlur={() => setPalTouched(true)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="">Select activity category</option>
                    {ADULT_PAL_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label} — {cat.description}
                      </option>
                    ))}
                  </select>
                  {palTouched && palCategory == null && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400" role="alert">
                      Please select your physical activity category.
                    </p>
                  )}
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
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
            </div>
          </div>
        ) : (
          <div className="max-w-md mx-auto">
            <InputField
              label="Daily Calorie Target"
              value={calories == null ? "" : calories}
              onChange={(value) => setCalories(parseFiniteNumber(value))}
              onBlur={() => setCaloriesTouched(true)}
              type="number"
              placeholder="2000"
              min="1"
            />
            {caloriesTouched && calories == null && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400" role="alert">
                Please enter a daily calorie target.
              </p>
            )}
          </div>
        )}

        {/* Macro Preset Selection */}
        <div className="mt-8">
          <h3 className="mb-4 text-lg font-semibold text-center">Macro Distribution</h3>
          <div className="mb-6">
            <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Choose Preset
            </label>
            <select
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
            </select>
          </div>

          {/* Adult AMDR status */}
          {adultAmdr && (
            <div className="mt-4 rounded-lg p-3 text-center">
              {adultAmdr.withinRange ? (
                <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
                  <p className="text-sm text-emerald-800 dark:text-emerald-300 font-medium">
                    Within adult AMDR reference ranges (19+)
                  </p>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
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
                    Reference: Protein 10–35% | Carbs 45–65% | Fat 20–35%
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
                value={customMacros.protein == null ? "" : customMacros.protein}
                onChange={(value) => handleMacroChange("protein", value)}
                type="number"
                min="1"
                max="100"
                placeholder="25"
              />
              <InputField
                label="Carbohydrates %"
                value={customMacros.carbs == null ? "" : customMacros.carbs}
                onChange={(value) => handleMacroChange("carbs", value)}
                type="number"
                min="1"
                max="100"
                placeholder="45"
              />
              <InputField
                label="Fat %"
                value={customMacros.fat == null ? "" : customMacros.fat}
                onChange={(value) => handleMacroChange("fat", value)}
                type="number"
                min="1"
                max="100"
                placeholder="30"
              />
            </div>
          )}

          {customValidationMessage && (
            <div className="mt-4 rounded-lg bg-amber-100 p-3 text-center dark:bg-amber-900/30">
              <p className="text-sm text-amber-800 dark:text-amber-200">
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

      {/* Results Section */}
      {macroBreakdown ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {/* Protein */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
          >
            <div className="text-center">
              <h3 className="mb-4 text-lg font-semibold">Protein</h3>
              <div className="mb-4">
                <p className="text-4xl font-extrabold tracking-tight text-red-600 dark:text-red-400">
                  {macroValue("protein")}g
                </p>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                  {macroCalories("protein")} calories ({macroPct("protein")}%)
                </p>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
                <div
                  className="bg-red-600 h-2 rounded-full dark:bg-red-400"
                  style={{ width: `${barWidth("protein")}%` }}
                ></div>
              </div>
              {proteinPerKgDisplay != null && (
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400 text-center">
                  ≈ {proteinPerKgDisplay} g per kg body weight — {proteinContextText}
                </p>
              )}
            </div>
          </motion.div>

          {/* Carbohydrates */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
          >
            <div className="text-center">
              <h3 className="mb-4 text-lg font-semibold">Carbohydrates</h3>
              <div className="mb-4">
                <p className="text-4xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                  {macroValue("carbs")}g
                </p>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                  {macroCalories("carbs")} calories ({macroPct("carbs")}%)
                </p>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
                <div
                  className="bg-blue-600 h-2 rounded-full dark:bg-blue-400"
                  style={{ width: `${barWidth("carbs")}%` }}
                ></div>
              </div>
            </div>
          </motion.div>

          {/* Fat */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
          >
            <div className="text-center">
              <h3 className="mb-4 text-lg font-semibold">Fat</h3>
              <div className="mb-4">
                <p className="text-4xl font-extrabold tracking-tight text-yellow-600 dark:text-yellow-400">
                  {macroValue("fat")}g
                </p>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                  {macroCalories("fat")} calories ({macroPct("fat")}%)
                </p>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
                <div
                  className="bg-yellow-600 h-2 rounded-full dark:bg-yellow-400"
                  style={{ width: `${barWidth("fat")}%` }}
                ></div>
              </div>
            </div>
          </motion.div>
        </div>
      ) : (
        <div className="mt-8 rounded-xl bg-gray-50 p-8 text-center dark:bg-gray-800/50">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Complete your details above to see your macro breakdown.
          </p>
        </div>
      )}

      {/* Educational explanation */}
      <div className="mt-6">
        <ResultExplanation
          whatItMeans={
            <>
              Macronutrients —{" "}
              <span className="font-semibold">protein</span>,{" "}
              <span className="font-semibold">carbohydrates</span>, and{" "}
              <span className="font-semibold">fats</span> — are the three main
              nutrients your body needs in large amounts. Your daily targets
              show how many grams of each you should eat based on your total
              calorie goal and chosen distribution.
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
              lifestyle, and health.               These are general examples —
              adjust based on your progress, energy levels, and personal
              preferences. Whole food sources matter more than exact gram
              counts.
            </>
          }
        />
      </div>

      {/* Enhanced Interactive Result Card Preview */}
      {shareResult && (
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
              <div className="w-full max-w-xs sm:max-w-sm transform hover:scale-105 transition-transform duration-300">
                <ResultCard
                  type="macro"
                  value={`${shareResult.protein}g • ${shareResult.carbs}g • ${shareResult.fat}g`}
                  category={shareResult.preset}
                  subtitle={`Protein • Carbs • Fat | ${shareResult.totalCalories} calories/day`}
                  aspectRatio="square"
                />
              </div>
            </div>
          </div>
          <div className="text-center mt-6">
            <ShareButton
              onGenerateImage={handleGenerateImage}
              shareData={shareData}
              variant="primary"
              className="mx-auto"
            />
          </div>
        </div>
      )}

      {/* Meal Distribution */}
      {macroBreakdown && mealPlan && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.7 }}
          className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <h3 className="mb-2 text-center text-lg font-semibold">
            Daily Meal Distribution (Example)
          </h3>
          <p className="mb-4 text-center text-xs text-gray-500 dark:text-gray-400">
            An example of dividing your daily macros across meals — not a recommendation.
          </p>

          <div className="mb-6 flex justify-center">
            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <span>Meals per day</span>
              <select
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

          <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {mealLabels.map((meal, i) => (
              <div key={meal} className="rounded-lg bg-gray-50 p-4 dark:bg-gray-700/50">
                <h4 className="mb-3 text-center font-semibold">{meal}</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>Protein:</span>
                    <span className="font-medium text-red-600 dark:text-red-400">
                      {mealPlan.protein[i]}g
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Carbs:</span>
                    <span className="font-medium text-blue-600 dark:text-blue-400">
                      {mealPlan.carbs[i]}g
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Fat:</span>
                    <span className="font-medium text-yellow-600 dark:text-yellow-400">
                      {mealPlan.fat[i]}g
                    </span>
                  </div>
                  {mealPlan.kcal && (
                    <div className="mt-2 pt-2 border-t border-gray-300 dark:border-gray-600">
                      <div className="flex justify-between font-semibold">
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
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.8 }}
        className="mt-8 rounded-xl bg-gradient-to-r from-emerald-50 to-blue-50 p-6 dark:from-emerald-900/20 dark:to-blue-900/20"
      >
        <h3 className="mb-4 text-lg font-semibold text-center">
          🥗 Macro Guidelines
        </h3>
        <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <h4 className="font-medium text-red-600 dark:text-red-400">
              Protein-containing foods:
            </h4>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Eggs, fish and lean meats</li>
              <li>• Yogurt, cottage cheese and paneer</li>
              <li>• Tofu, soy products and beans/lentils</li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-medium text-blue-600 dark:text-blue-400">
              Carbohydrate-containing foods:
            </h4>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Oats, whole grains, rice and quinoa</li>
              <li>• Fruits and vegetables</li>
              <li>• Potatoes and sweet potatoes</li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-medium text-yellow-600 dark:text-yellow-400">
              Unsaturated-fat sources:
            </h4>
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

      {/* Hidden Shareable Card for Image Generation */}
      {shareResult && (
        <div className="fixed -top-[9999px] -left-[9999px] pointer-events-none">
          <ResultCard
            ref={shareableCardRef}
            type="macro"
            value={`${shareResult.protein}g • ${shareResult.carbs}g • ${shareResult.fat}g`}
            category={shareResult.preset}
            subtitle={`Protein • Carbs • Fat | ${shareResult.totalCalories} calories/day`}
          />
        </div>
      )}
    </div>
  );
}
