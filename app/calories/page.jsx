"use client";

import "../calculators.css";
import ReadableSelect from "@/components/atoms/ReadableSelect";
import React, { useState, useMemo } from "react";
import { motion, MotionConfig } from "framer-motion";
import { faFire } from "@fortawesome/free-solid-svg-icons";
import { CalculatorResult, ResultAnnouncement, ResultMetric, ResultValue } from "@/components/atoms/CalculatorResult";
import { EnergyAge, EnergyMeasurements, NutritionLifeStage, useBodyMeasurements } from "@/components/atoms/AdultEnergyInputs";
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
  compareEnteredTarget,
  calculateMacros,
  ADULT_PAL_CATEGORIES,
  ADULT_PAL_DESCRIPTION_NOTE,
  CALORIE_GOALS,
  generalNutritionEligible,
  parseFiniteNumber,
} from "@/lib/calculators";

export default function CalorieCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // No calculation-affecting defaults: every input starts blank/unselected.
  const [gender, setGender] = useState("");
  const [age, setAge] = useState(null);
  const [palCategory, setPalCategory] = useState(null);
  const [goal, setGoal] = useState(null);
  const [targetInput, setTargetInput] = useState("");
  const [lifeStage, setLifeStage] = useState("");

  // Interaction-aware validation: only show required-field warnings after the
  // visitor has meaningfully interacted with (blurred) a field.
  const [genderTouched, setGenderTouched] = useState(false);
  const [palTouched, setPalTouched] = useState(false);

  const measurements = useBodyMeasurements();
  const { weight: { kg: weightKg }, height: { cm: heightCm } } = measurements;
  const eligible = generalNutritionEligible(age, gender, lifeStage);
  const eer = eligible ? calculateAdultEER({ age, sex: gender, weightKg, heightCm, palCategory }) : null;
  const resting = eer == null ? null : calculateRMR(weightKg, heightCm, age, gender);
  const inputsValid = eer != null;
  const selectedPal = ADULT_PAL_CATEGORIES.find((p) => p.id === palCategory);
  const selectedGoal = CALORIE_GOALS.find((g) => g.value === goal);
  const plan = compareEnteredTarget(eer, goal, targetInput);
  const targetError = inputsValid && targetInput && !plan
    ? "Check the number and goal. Enter a positive whole daily amount that matches the direction of the selected goal."
    : "";
  const energyVisual = energyComparison({ maintenance: eer, resting, enteredTarget: plan?.target });
  const exampleEnergy = calculateTargetCalories(eer, goal);
  const macroExample = calculateMacros(exampleEnergy, { protein: 25, carbs: 45, fat: 30 });
  const imageResult = useMemo(() => calorieImageResult({ maintenance: eer, resting, eligible, goal, targetInput }),
    [eer, resting, eligible, goal, targetInput]);

  const genderChecked = (g) => gender === g;

  return (
    <MotionConfig reducedMotion="user">
      <div className="ns-calculator calc-calories">
        <motion.div
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6 }}
          className="calc-intro"
        >
          <h1>
            Daily Calorie <span>Calculator</span>
          </h1>
          <p className="mt-3 text-gray-600 dark:text-gray-300">
          Compare estimated maintenance energy with energy used at rest.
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
          className="calc-panel"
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
                  The energy equations use sex-specific coefficients. This choice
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
                        checked={genderChecked(g)}
                        onChange={(e) => { setGender(e.target.value); setLifeStage(""); }}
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

              <EnergyAge age={age} onChange={setAge} />
              {gender === "female" && <NutritionLifeStage value={lifeStage} onChange={setLifeStage} />}
            </div>
            <EnergyMeasurements measurements={measurements} unitSystem={unitSystem} heightLabel="Height(cm)" />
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
                    aria-describedby="calories-goal-help"
                  value={goal == null ? "" : goal}
                  onChange={(e) => { setGoal(parseFiniteNumber(e.target.value)); setTargetInput(""); }}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                >
                  <option value="">Select a goal</option>
                  {CALORIE_GOALS.map((g) => (
                    <option key={g.value} value={g.value}>
                        {g.label}
                    </option>
                  ))}
                </ReadableSelect>
                  <p id="calories-goal-help" className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                    Optional. Choosing a goal alone keeps the estimate at maintenance.
                  </p>
                  {selectedGoal && goal !== 0 && inputsValid && (
                    <div className="mt-4">
                      <label htmlFor="calories-target" className="mb-2 block text-sm font-medium">
                        Daily target agreed with your dietitian (kcal/day, optional)
                      </label>
                      <input id="calories-target" type="text" inputMode="numeric" autoComplete="off"
                        value={targetInput} onChange={(e) => setTargetInput(e.target.value)}
                        aria-invalid={!!targetError} aria-describedby="target-guidance"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white" />
                      <p id="target-guidance" className={`mt-2 text-sm ${targetError ? "text-red-300" : "text-slate-300"}`}>
                        {targetError || "Enter the full daily amount, not the difference. If you don’t have a plan, leave this blank."}
                      </p>
                    </div>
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
                Mifflin–St Jeor estimates resting energy expenditure (RMR/REE).
                The equation uses 10 × weight in kg + 6.25 × height in cm − 5 × age,
                plus 5 for men or minus 161 for women. The study included adults aged 19–78.
                Resting energy alone cannot set an intake minimum.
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
          <ResultAnnouncement key={String(inputsValid)} message={inputsValid ? `Estimated maintenance energy ${Math.round(eer)} kilocalories per day.` : ""} />
          {inputsValid ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {plan && (
                <ResultMetric title={`${selectedGoal.label} · Your entered target`} className="sm:col-span-2 dark:bg-blue-950/40">
                  <ResultValue value={plan.target} unit="kcal/day" className="text-blue-200" />
                  <p className="mt-2 text-sm text-slate-300" role="status">
                    {Math.abs(plan.difference)} kcal/day {plan.difference > 0 ? "above" : "below"} estimated maintenance.
                    {" "}This comparison uses the target you entered.
                  </p>
                </ResultMetric>
              )}
              <ResultMetric title="Estimated Maintenance Energy" className="bg-purple-50 dark:bg-purple-950/40">
                <ResultValue value={Math.round(eer)} unit="kcal/day" className="text-purple-800 dark:text-purple-200" />
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  2023 DRI Estimated Energy Requirement (EER) for adults at {selectedPal?.label.toLowerCase()} activity.
                </p>
              </ResultMetric>
              <ResultMetric title="Resting Metabolic Rate">
                {resting != null && <ResultValue value={Math.round(resting)} unit="kcal/day" compact className="text-blue-800 dark:text-blue-300" />}
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {resting == null ? "The resting comparison is available for ages 19–78."
                    : "Estimated energy at rest using Mifflin–St Jeor."}
                </p>
              </ResultMetric>
              {selectedGoal && !plan && (
                <p className="text-sm sm:col-span-2" role="status">
                  {goal === 0 ? "Maintain Weight uses the maintenance estimate."
                    : `${selectedGoal.label} is a goal for discussion. No deficit, surplus or goal-adjusted macro plan has been calculated.`}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {eligible && selectedPal && weightKg != null && heightCm != null
                ? "Check your measurements and units. This combination cannot provide a reliable estimate."
                : "Complete the applicable details above to see your maintenance estimate."}
            </p>
          )}
          <EnergyComparison visual={energyVisual} />
          <ShareButton kind="calories" result={imageResult} unavailableMessage={targetError || undefined} scope={`${unitSystem}:${goal}`} className="mt-4" />
        </CalculatorResult>

        {/* Educational explanation */}
        {inputsValid && (
          <div className="mt-6">
            <ResultExplanation
              whatItMeans="Maintenance includes everyday movement and physical activity. Resting energy covers basic functions at rest."
              whyItMatters="An illustrative change in intake cannot predict your individual response. Your maintenance estimate stays independent of the goal you select."
              limitations="These population estimates vary with health, body composition and activity. Ask a qualified dietitian about a suitable intake for your circumstances."
            />
          </div>
        )}

        {/* Macronutrient Breakdown */}
        {inputsValid && macroExample && (
          <motion.div
            initial={{ y: 20 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.6, delay: 0.7 }}
            className="mt-8 calc-panel"
          >
            <h2 className="mb-2 text-center text-lg font-semibold">
              Example Macronutrient Distribution
            </h2>
            <p className="mb-6 text-center text-xs text-gray-500 dark:text-gray-400">
              Illustrative Balanced split of maintenance energy — Protein 25% / Carbohydrate 45% / Fat 30%.
              Your individual needs may differ.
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
                  <li>• Discuss your goals and individual energy needs with a dietitian</li>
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
