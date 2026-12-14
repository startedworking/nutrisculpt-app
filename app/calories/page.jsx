"use client";

import ReadableSelect from "@/components/atoms/ReadableSelect";
import React, { useState, useMemo } from "react";
import { motion, MotionConfig } from "framer-motion";
import { faFire } from "@fortawesome/free-solid-svg-icons";
import { CalculatorResult, ResultAnnouncement, ResultMetric, ResultValue } from "@/components/atoms/CalculatorResult";
import InputField from "@/components/atoms/InputField";
import UnitToggle from "@/components/pages/bmi/UnitToggle";
import ShareButton from "@/components/atoms/ShareButton";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { calorieImageResult } from "@/lib/calculator-image-model.mjs";
import { EnergyComparison } from "@/components/atoms/CalculatorVisuals";
import { energyComparison } from "@/lib/calculator-visuals.mjs";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import {
  calculateRMR,
  calculateAdultEER,
  calculateTargetCalories,
  calculateMacros,
  ADULT_PAL_CATEGORIES,
  ADULT_PAL_DESCRIPTION_NOTE,
  CALORIE_GOALS,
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

export default function CalorieCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // No calculation-affecting defaults: every input starts blank/unselected.
  const [gender, setGender] = useState("");
  const [age, setAge] = useState(null);
  const [palCategory, setPalCategory] = useState(null);
  const [goal, setGoal] = useState(null);

  // Interaction-aware validation: only show required-field warnings after the
  // visitor has meaningfully interacted with (blurred) a field.
  const [genderTouched, setGenderTouched] = useState(false);
  const [palTouched, setPalTouched] = useState(false);
  const [goalTouched, setGoalTouched] = useState(false);

  // Store both metric and imperial values; null = blank / not provided.
  const [weight, setWeight] = useState({ kg: null, lb: null });
  const [height, setHeight] = useState({ cm: null, ft: null, in: null });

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

  const displayValue = (v) => (v == null ? "" : v);

  // Calculate calories only when every required input is valid. Returns null
  // for any invalid input so no NaN/0 leaks into rendering.
  // Maintenance energy now uses the 2023 DRI adult EER equation (age 19+);
  // Mifflin RMR is shown separately as a resting reference.
  const calorieResults = useMemo(() => {
    if (
      weight.kg == null ||
      height.cm == null ||
      age == null ||
      !gender ||
      palCategory == null ||
      goal == null
    ) {
      return { rmr: null, eer: null, goalAdjustedCalories: null, eerRaw: null, goalAdjustedRaw: null, inputsValid: false };
    }
    const computedRMR = calculateRMR(weight.kg, height.cm, age, gender);
    if (computedRMR == null) {
      return { rmr: null, eer: null, goalAdjustedCalories: null, eerRaw: null, goalAdjustedRaw: null, inputsValid: false };
    }
    const computedEER = calculateAdultEER({
      age,
      sex: gender,
      weightKg: weight.kg,
      heightCm: height.cm,
      palCategory,
    });
    if (computedEER == null) {
      return { rmr: null, eer: null, goalAdjustedCalories: null, eerRaw: null, goalAdjustedRaw: null, inputsValid: false };
    }
    // Goal adjustment and the macro example use the raw (full-precision) EER;
    // only display/share values are rounded to whole kcal/day.
    const computedGoalAdjusted = calculateTargetCalories(computedEER, goal);
    if (computedGoalAdjusted == null) {
      return { rmr: null, eer: null, goalAdjustedCalories: null, eerRaw: null, goalAdjustedRaw: null, inputsValid: false };
    }
    return {
      rmr: round(computedRMR),
      rmrRaw: computedRMR,
      eer: round(computedEER),
      goalAdjustedCalories: round(computedGoalAdjusted),
      eerRaw: computedEER,
      goalAdjustedRaw: computedGoalAdjusted,
      inputsValid: true,
    };
  }, [weight.kg, height.cm, age, gender, palCategory, goal]);
  const { rmr, rmrRaw, eer, goalAdjustedCalories, eerRaw, goalAdjustedRaw, inputsValid } = calorieResults;
  const energyVisual = inputsValid ? energyComparison({ estimate: goalAdjustedRaw, maintenance: eerRaw, resting: rmrRaw }) : null;

  const selectedPal = ADULT_PAL_CATEGORIES.find((p) => p.id === palCategory);
  const selectedGoal = CALORIE_GOALS.find((g) => g.value === goal);

  // Illustrative Balanced 25/45/30 macro example derived from the raw
  // (full-precision) goal-adjusted energy via the shared helper.
  const macroExample = useMemo(() => {
    if (!inputsValid || goalAdjustedRaw == null) return null;
    return calculateMacros(goalAdjustedRaw, { protein: 25, carbs: 45, fat: 30 });
  }, [inputsValid, goalAdjustedRaw]);

  // Sex coefficient explanation for Mifflin-St Jeor RMR equation
  const sexCoefficient = gender === "male" ? "+5" : "−161";
  const sexCoefficientLabel =
    gender === "male" ? "men" : "women";

  const imageResult = useMemo(() => calorieImageResult({
    estimate: calorieResults.goalAdjustedRaw,
    maintenance: calorieResults.eerRaw,
    resting: calorieResults.rmrRaw,
    eligible: calorieResults.inputsValid,
  }), [calorieResults]);

  const genderChecked = (g) => gender === g;

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-4xl px-4 py-10 [overflow-wrap:anywhere] sm:px-6 lg:px-8">
        <motion.div
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-8 text-center"
        >
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Daily Calorie Calculator
          </h1>
          <p className="mt-3 text-gray-600 dark:text-gray-300">
            Calculate your daily calorie needs based on your goals and activity
            level
          </p>
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
            Enter your own data for personalized results
          </p>
        </motion.div>

        {/* Input Form */}
        <motion.div
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          {/* Unit System Selector */}
          <div className="mb-6 flex justify-center">
            <UnitToggle unitSystem={unitSystem} onUnitChange={setUnitSystem} />
          </div>

          <h2 className="mb-4 text-lg font-semibold">Basic Information</h2>

          <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2">
            {/* Left column: sex and age */}
            <div className="min-w-0 space-y-4">

              {/* Gender Selection */}
              <div>
                <p id="equation-label" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Sex Used by Equation
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  The published energy equations use male/female sex-specific
                  coefficients. This selection is used only to choose the
                  equation.
                </p>
                <div role="radiogroup" aria-labelledby="equation-label" aria-invalid={genderTouched && !gender ? true : undefined} className="flex gap-4">
                  {["male", "female"].map((g) => (
                    <label key={g} className="flex items-center">
                      <input
                        type="radio"
                        name="gender"
                        aria-describedby={genderTouched && !gender ? "gender-error" : undefined}
                        value={g}
                        checked={genderChecked(g)}
                        onChange={(e) => setGender(e.target.value)}
                        onBlur={() => setGenderTouched(true)}
                        className="mr-2 h-4 w-4 text-blue-600"
                      />
                      <span className="text-sm font-medium capitalize">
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

              {/* Age */}
              <InputField
                label="Age"
                validationMessage={age != null && age < 19 ? "Enter an age of 19 or older for this energy estimate." : ""}
                value={displayValue(age)}
                onChange={(value) => setAge(parseFiniteNumber(value))}
                type="number"
                placeholder="25"
                min="19"
                max="120"
                unit="years"
              />

            </div>

            {/* Right column: weight and height */}
            <div className="min-w-0 space-y-4">
              {/* Weight */}
              <InputField
                label={`Weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
                value={displayValue(
                  unitSystem === "metric" ? weight.kg : weight.lb,
                )}
                onChange={(value) =>
                  handleWeightChange(
                    value,
                    unitSystem === "metric" ? "kg" : "lb",
                  )
                }
                type="number"
                placeholder={unitSystem === "metric" ? "70" : "154"}
                min="1"
                unit={unitSystem === "metric" ? "kg" : "lb"}
              />

              {/* Height */}
              {unitSystem === "metric" ? (
                <InputField
                  label="Height(cm)"
                  value={displayValue(height.cm)}
                  onChange={(value) => handleHeightChange(value, "cm")}
                  type="number"
                  placeholder="170"
                  min="1"
                  unit="cm"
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
                        value={displayValue(height.ft)}
                        onChange={(value) => handleHeightChange(value, "ft")}
                        type="number"
                        placeholder="5"
                        min="1"
                        unit="ft"
                      />
                    </div>
                    <div className="flex-1">
                      <InputField
                        label="Height (in)"
                        value={displayValue(height.in)}
                        onChange={(value) => handleHeightChange(value, "in")}
                        type="number"
                        placeholder="7"
                        min="0"
                        max="11"
                        unit="in"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Activity & Goals — full width */}
          <div className="mt-6 w-full">
                <h2 className="mb-4 text-lg font-semibold">Activity & Goals</h2>

                {/* Physical Activity Level (PAL) */}
                <div>
                  <label htmlFor="calories-activity" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Physical Activity Level
                  </label>
                  <ReadableSelect
                    id="calories-activity"
                    aria-invalid={palTouched && palCategory == null}
                    aria-describedby={palTouched && palCategory == null ? "calories-activity-help calories-activity-error" : "calories-activity-help"}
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
                  </ReadableSelect>
                  {palTouched && palCategory == null && (
                    <p id="calories-activity-error" className="mt-1 text-xs text-red-700 dark:text-red-300" role="alert">
                      Please select your physical activity category.
                    </p>
                  )}
                  <p id="calories-activity-help" className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    {ADULT_PAL_DESCRIPTION_NOTE}
                  </p>
                </div>

              {/* Goal Selection */}
              <div>
                <label htmlFor="calories-goal" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Goal
                </label>
                <ReadableSelect
                  id="calories-goal"
                  aria-invalid={goalTouched && goal == null}
                  aria-describedby={goalTouched && goal == null ? "calories-goal-error" : undefined}
                  value={goal == null ? "" : goal}
                  onChange={(e) => setGoal(parseFiniteNumber(e.target.value))}
                  onBlur={() => setGoalTouched(true)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                >
                  <option value="">Select a goal</option>
                  {CALORIE_GOALS.map((g) => (
                    <option key={g.value} value={g.value}>
                      {g.label} - {g.description}
                    </option>
                  ))}
                </ReadableSelect>
                {goalTouched && goal == null && (
                  <p id="calories-goal-error" className="mt-1 text-xs text-red-700 dark:text-red-300" role="alert">
                    Please select a goal.
                  </p>
                )}
              </div>
          </div>

          {/* Understanding the Calculation Methods — full-width information panel */}
          <div className="mt-6 w-full">
            <h2 className="mb-4 text-lg font-semibold">
              Understanding the Calculation Methods
            </h2>
            <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-900 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:ring-blue-900/40">
              <p className="font-medium mb-1">Mifflin–St Jeor Equation</p>
              <p className="text-sm">
                Mifflin–St Jeor estimates resting energy expenditure (RMR/REE),
                not basal metabolic rate (BMR):{" "}
                RMR = 10 × weight + 6.25 × height − 5 × age + sex coefficient.
                The sex coefficient is{" "}
                <span className="font-semibold">{sexCoefficient}</span>{" "}
                for {sexCoefficientLabel}. This is a biological variable in
                the published equation, not a statement about gender identity.
                Results are population-level estimates.
              </p>
              <p className="mt-2 text-sm">
                Estimated maintenance energy uses the 2023 National Academies
                Dietary Reference Intakes adult Estimated Energy Requirement
                (EER) equation at your selected activity category.
              </p>
            </div>
          </div>

          {/* Disclaimer */}
          <div className="mt-6">
            <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-900 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:ring-blue-900/40">
              <p>
                These calculations are estimates based on general formulas.
                Individual needs may vary based on metabolism, medical
                conditions, and other factors. Consult a healthcare professional
                or nutritionist for personalized advice.
              </p>
            </div>
          </div>
        </motion.div>

        <CalculatorResult title="Daily Calorie Estimates" icon={faFire} className="mt-8">
          <ResultAnnouncement message={inputsValid ? `Goal-adjusted estimate ${goalAdjustedCalories} kilocalories per day.` : ""} />
          {inputsValid ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(min-content,1fr))]">
              <ResultMetric title="Goal-Adjusted Estimate" className="bg-purple-50 dark:bg-purple-950/40 sm:col-span-2 lg:col-span-1">
                <ResultValue value={goalAdjustedCalories} unit="kcal/day" className="text-purple-800 dark:text-purple-200" />
                <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                  <span>Main planning result</span> · {selectedGoal?.label}
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {goal === 0
                    ? "No adjustment. This equals your maintenance estimate."
                    : `${selectedGoal?.description} relative to maintenance.`}
                </p>
              </ResultMetric>
              <ResultMetric title="Estimated Maintenance Energy">
                <ResultValue value={eer} unit="kcal/day" compact className="text-emerald-800 dark:text-emerald-300" />
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  2023 DRI Estimated Energy Requirement (EER) for adults at {selectedPal?.label.toLowerCase()} activity.
                </p>
              </ResultMetric>
              <ResultMetric title="Resting Metabolic Rate">
                <ResultValue value={rmr} unit="kcal/day" compact className="text-blue-800 dark:text-blue-300" />
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Estimated resting energy expenditure using Mifflin–St Jeor.
                </p>
              </ResultMetric>
            </div>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Complete your details above to see your calorie targets.
            </p>
          )}
          <EnergyComparison visual={energyVisual} />
          <ShareButton kind="calories" result={imageResult} scope={unitSystem} className="mt-4" />
        </CalculatorResult>

        {/* Educational explanation */}
        {inputsValid && (
          <div className="mt-6">
            <ResultExplanation
              whatItMeans={
                <>
                  Your{" "}
                  <span className="font-semibold">
                    Resting Metabolic Rate (RMR)
                  </span>{" "}
                  of {rmr} calories/day is the estimated energy your body
                  needs at rest for basic functions. Your estimated{" "}
                  <span className="font-semibold">
                    maintenance energy (EER)
                  </span>{" "}
                  of {eer} calories/day is based on the 2023 National Academies
                  Dietary Reference Intakes at your selected activity category.
                  Your goal-adjusted estimate of{" "}
                  {goalAdjustedCalories} calories/day is an illustrative
                  scenario for {selectedGoal?.label}.{selectedGoal?.description && ` ${selectedGoal.description}`}
                </>
              }
              whyItMatters={
                <>
                  Your maintenance energy is a starting reference, not a fixed
                  rule. Eating below it may support gradual weight loss, while
                  eating above it may support weight gain. Matching intake to
                  your goal, progress and how you feel is key — individual
                  needs vary substantially.
                </>
              }
              limitations={
                <>
                  These calculations are estimates based on general formulas.
                  Actual energy needs vary between individuals based on
                  metabolism, muscle mass, genetics, medical conditions, and
                  other factors. Use these numbers as a guide, not a fixed rule,
                  and adjust based on your progress and how you feel.
                </>
              }
            />
          </div>
        )}

        {/* Macronutrient Breakdown */}
        {inputsValid && macroExample && (
          <motion.div
            initial={{ y: 20 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.6, delay: 0.7 }}
            className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
          >
            <h2 className="mb-2 text-center text-lg font-semibold">
              Example Macronutrient Distribution
            </h2>
            <p className="mb-6 text-center text-xs text-gray-500 dark:text-gray-400">
              Illustrative Balanced split — Protein 25% / Carbohydrate 45% / Fat 30%.
              An example, not a mandatory dietary distribution.
            </p>
            <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  name: "Protein",
                  percentage: 25,
                  color: "text-red-700 dark:text-red-300",
                  bgColor: "bg-red-100 dark:bg-red-700/20",
                  calories: macroExample.protein.calories,
                  grams: macroExample.protein.grams,
                },
                {
                  name: "Carbohydrates",
                  percentage: 45,
                  color: "text-blue-700 dark:text-blue-300",
                  bgColor: "bg-blue-100 dark:bg-blue-700/20",
                  calories: macroExample.carbs.calories,
                  grams: macroExample.carbs.grams,
                },
                {
                  name: "Fats",
                  percentage: 30,
                  color: "text-yellow-800 dark:text-yellow-300",
                  bgColor: "bg-yellow-100 dark:bg-yellow-700/20",
                  calories: macroExample.fat.calories,
                  grams: macroExample.fat.grams,
                },
              ].map(({ name, percentage, color, bgColor, calories: kcal, grams }) => (
                <div
                  key={name}
                  className={`rounded-lg p-4 text-center ${bgColor}`}
                >
                  <h3 className={`text-lg font-bold ${color}`}>{name}</h3>
                  <p className="mt-1 text-sm font-semibold">{percentage}%</p>
                  <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                    {kcal} calories
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {grams}g per day
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Tips Section */}
        {inputsValid && (
          <motion.div
            initial={{ y: 20 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.6, delay: 0.8 }}
            className="mt-8 rounded-xl bg-gradient-to-r from-blue-50 to-purple-50 p-6 dark:from-blue-900/20 dark:to-purple-900/20"
          >
            <h2 className="mb-4 text-center text-lg font-semibold">
              💡 Quick Tips
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <h3 className="font-medium text-blue-700 dark:text-blue-300">
                  For Weight Loss:
                </h3>
                <ul className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                  <li>• Create a moderate calorie deficit</li>
                  <li>• Focus on protein to preserve muscle</li>
                  <li>• Stay hydrated and get adequate sleep</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="font-medium text-emerald-800 dark:text-emerald-300">
                  For Weight Gain:
                </h3>
                <ul className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                  <li>• Eat nutrient-dense, calorie-rich foods</li>
                  <li>• Include healthy fats and complex carbs</li>
                  <li>• Combine with strength training</li>
                </ul>
              </div>
            </div>
          </motion.div>
        )}

        {/* Health Disclaimer */}
        <div className="mt-6">
          <HealthDisclaimer
            universalDisclaimer={
              <>
                The results provided are estimates based on general population
                formulas and the information you have entered. They are
                intended for general educational and fitness guidance, not as
                a substitute for professional medical advice. Individual
                requirements may vary depending on age, body composition,
                activity level, lifestyle, health status and other personal
                factors. These values should be treated as a starting
                reference, not fixed targets. Health Notice: If you have an
                existing medical condition, metabolic disorder, are taking
                medication, are pregnant, or have specific dietary or exercise
                restrictions, consult a qualified healthcare professional
                before making changes to your diet, hydration or exercise
                routine. Remember: Your fitness journey is individual. Use
                these results as a starting point and adjust your approach
                based on your body&apos;s response and professional guidance.
              </>
            }
            specificCaution={
              <>
                Calorie estimates are not personalized medical or dietary
                prescriptions. Individual energy requirements may differ,
                particularly during pregnancy, breastfeeding, adolescence or
                when managing a medical or nutritional condition.
              </>
            }
          />
        </div>

        {/* Calculator Next Step */}
        <CalculatorNextStep calculatorId="calories" />

    </div>
    </MotionConfig>
  );
}
