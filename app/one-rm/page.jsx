
"use client";

import ReadableSelect from "@/components/atoms/ReadableSelect";
import React, { useState, useMemo, useLayoutEffect } from "react";
import { motion, MotionConfig } from "framer-motion";
import { faDumbbell } from "@fortawesome/free-solid-svg-icons";
import { CalculatorResult, ResultAnnouncement, ResultMetric, ResultValue } from "@/components/atoms/CalculatorResult";
import InputField from "@/components/atoms/InputField";
import numericInputs from "@/components/atoms/numericInputs.module.css";
import UnitToggle from "@/components/pages/bmi/UnitToggle";
import ShareButton from "@/components/atoms/ShareButton";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { ONE_RM_EXERCISE_LABELS, strengthImageResult } from "@/lib/calculator-image-model.mjs";
import { StrengthLadder } from "@/components/atoms/CalculatorVisuals";
import { strengthLadder, strengthLoad } from "@/lib/calculator-visuals.mjs";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import { displayMeasurement, useBodyMeasurements } from "@/components/atoms/AdultEnergyInputs";
import {
  round,
  kgToLb,
  ONE_RM_FORMULAS,
  PRIMARY_ONE_RM_ID,
  estimateOneRM,
  estimateAllOneRM,
  oneRmReliability,
  evaluateOneRmInputPolicy,
  parseFiniteNumber,
  ONE_RM_EXERCISE_NAME_LIMIT,
  hasUnsafeExerciseNameCharacters,
  validateCustomExerciseName,
} from "@/lib/calculators.mjs";

// Training percentage ranges.
//
// Repetition ranges are approximate population means from a 2023 meta-regression
// (Nuzzo et al., Sports Medicine) and the long-standing repetition-maximum table.
// They describe what is often achievable, not what a given person will achieve.
// The same relative load does not guarantee a fixed training outcome.
const TRAINING_PERCENTAGES = [
  { percentage: 50, reps: "20–30+", purpose: "Endurance / technique", color: "text-green-700 dark:text-green-300" },
  { percentage: 60, reps: "15–22", purpose: "Muscular Endurance", color: "text-emerald-700 dark:text-emerald-300" },
  { percentage: 70, reps: "11–16", purpose: "Hypertrophy range", color: "text-blue-700 dark:text-blue-300" },
  { percentage: 80, reps: "8–11", purpose: "Strength", color: "text-purple-700 dark:text-purple-300" },
  { percentage: 90, reps: "4–6", purpose: "Maximal strength", color: "text-orange-700 dark:text-orange-300" },
  { percentage: 95, reps: "2–3", purpose: "Maximal strength", color: "text-red-700 dark:text-red-300" },
];

const EXERCISE_CATEGORIES = [...ONE_RM_EXERCISE_LABELS, "Other"];

function rejectUnsafeExerciseInput(event, value) {
  if (!hasUnsafeExerciseNameCharacters(value)) return false;
  event.preventDefault();
  event.currentTarget.setCustomValidity("Enter a single-line exercise name without hidden control characters.");
  event.currentTarget.reportValidity();
  return true;
}

export default function OneRMCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // No default exercise: the selection provides context only and never changes
  // the prediction equation. Blank until the user chooses.
  const [exercise, setExercise] = useState("");
  const [customExercise, setCustomExercise] = useState("");
  const [reps, setReps] = useState(null);
  // Custom training-load percentage. This is an initial calculator setting
  // (70%), not a recommended training intensity.
  const [customPct, setCustomPct] = useState(70);

  // Interaction-aware validation: only show required-field warnings after the
  // visitor has meaningfully interacted with (blurred) a field.
  const [weightTouched, setWeightTouched] = useState(false);
  const [repsTouched, setRepsTouched] = useState(false);

  const { weight, changeWeight: handleWeightChange } = useBodyMeasurements();

  // The native picker is usable while the client bundle loads. Adopt the live
  // DOM values once, before the first React update can replace early input.
  useLayoutEffect(() => {
    const picker = document.getElementById("one-rm-exercise");
    const load = document.getElementById("one-rm-weight");
    const count = document.getElementById("one-rm-reps");
    if (picker.value) setExercise(picker.value);
    if (load.value) handleWeightChange(parseFiniteNumber(load.value), "kg");
    if (count.value) setReps(parseFiniteNumber(count.value));
  }, [handleWeightChange]);

  const exerciseName = exercise === "Other" ? validateCustomExerciseName(customExercise) : exercise;

  const weightKg = weight.kg;
  const weightValid = Number.isFinite(weightKg) && weightKg > 0;
  const repsInteger = Number.isInteger(reps);
  const policy = evaluateOneRmInputPolicy(reps);
  const repsValid = repsInteger && reps >= 1;
  const inputsValid = weightValid && repsValid && policy.allowed;

  const reliability = useMemo(
    () => (repsValid ? oneRmReliability(reps) : null),
    [repsValid, reps]
  );

  // Brzycki retains full precision for training loads and displays at the
  // same precision as the 100% load. The other six estimates keep their
  // whole-unit educational comparison.
  const oneRMResults = useMemo(() => {
    if (!inputsValid || reps === 1) return null;

    const all = estimateAllOneRM(weightKg, reps);
    const primaryValue = estimateOneRM(weightKg, reps, PRIMARY_ONE_RM_ID);
    if (!all || primaryValue === null) return null;

    const toUnitPair = (value) => ({
      kg: round(value, 0),
      lb: round(kgToLb(value), 0),
    });

    const equations = {};
    for (const formula of ONE_RM_FORMULAS) {
      const value = all[formula.id];
      if (value !== undefined) {
        equations[formula.id] = {
          ...(formula.id === PRIMARY_ONE_RM_ID ? strengthLoad(primaryValue, 100) : toUnitPair(value)),
          name: formula.name,
          note: formula.note,
        };
      }
    }

    const values = Object.values(all);
    const spread =
      values.length > 1
        ? { min: Math.min(...values), max: Math.max(...values) }
        : null;

    return {
      // Raw full-precision primary value; training calculations use this.
      primary: { value: primaryValue, method: PRIMARY_ONE_RM_ID },
      equations: equations,
      spread: spread
        ? { min: toUnitPair(spread.min), max: toUnitPair(spread.max) }
        : null,
    };
  }, [inputsValid, weightKg, reps]);

  // Calculate training weights based on the unrounded primary prediction.
  // Display precision for training loads may remain at one decimal, but the
  // load itself derives from the raw primary value.
  const trainingWeights = useMemo(() => {
    if (!oneRMResults) return [];

    return TRAINING_PERCENTAGES.map(({ percentage, reps: repRange, purpose, color }) => ({
      percentage,
      reps: repRange,
      purpose,
      color,
      weight: strengthLoad(oneRMResults.primary.value, percentage),
    }));
  }, [oneRMResults]);

  // Custom training load: raw (unrounded) estimated 1RM × selected % / 100.
  // The percentage is validated (30–100, finite); invalid input yields no load.
  const customPctValid =
    Number.isFinite(customPct) && customPct >= 30 && customPct <= 100;
  const customLoad = useMemo(() => {
    if (!oneRMResults) return null;
    return strengthLoad(oneRMResults.primary.value, customPct);
  }, [oneRMResults, customPct]);

  const loadUnit = unitSystem === "metric" ? "kg" : "lbs";
  const chartUnit = unitSystem === "metric" ? "kg" : "lb";
  const recorded = inputsValid && policy.level === "recorded";
  const primaryLoad = recorded ? displayMeasurement(weight, chartUnit)
    : oneRMResults?.equations[PRIMARY_ONE_RM_ID][chartUnit] ?? null;
  const loadLadder = strengthLadder(oneRMResults?.primary.value, chartUnit);

  const imageResult = useMemo(
    () => strengthImageResult(oneRMResults?.primary.value, unitSystem, reps, exercise, customExercise),
    [oneRMResults, unitSystem, reps, exercise, customExercise],
  );

  return (<MotionConfig reducedMotion="user">
    <div className="mx-auto max-w-4xl px-4 py-10 [overflow-wrap:anywhere] sm:px-6 lg:px-8">
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-8 text-center"
      >
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          One Rep Max Calculator
        </h1>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          Calculate your 1RM and training percentages for strength programming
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

        <div className="grid gap-6 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {/* Exercise Selection */}
          <div>
            <label htmlFor="one-rm-exercise" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Exercise <span className="text-xs font-normal text-gray-600 dark:text-gray-300">(optional)</span>
            </label>
            <ReadableSelect
              id="one-rm-exercise"
              defaultValue=""
              onChange={(e) => {
                const value = e.target.value;
                setExercise(value);
                // Do not silently reuse a custom name after changing exercises.
                if (value !== "Other") setCustomExercise("");
              }}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            >
              <option value="">Select exercise (optional)</option>
              {EXERCISE_CATEGORIES.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </ReadableSelect>
            {exercise === "Other" && (
              <div className="mt-2">
                <label
                  htmlFor="custom-exercise-name"
                  className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400"
                >
                  Exercise Name
                </label>
                <input
                  id="custom-exercise-name"
                  type="text"
                  value={customExercise}
                  onChange={(event) => {
                    const { value } = event.currentTarget;
                    if (rejectUnsafeExerciseInput(event, value)) return;
                    event.currentTarget.setCustomValidity("");
                    setCustomExercise(value.slice(0, ONE_RM_EXERCISE_NAME_LIMIT));
                  }}
                  onPaste={(event) => rejectUnsafeExerciseInput(event, event.clipboardData.getData("text"))}
                  onDrop={(event) => rejectUnsafeExerciseInput(event, event.dataTransfer.getData("text"))}
                  placeholder="e.g., Leg Press"
                  maxLength={ONE_RM_EXERCISE_NAME_LIMIT}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                />
                <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
                  {customExercise.length}/{ONE_RM_EXERCISE_NAME_LIMIT} characters
                </p>
              </div>
            )}
          </div>

          {/* Weight Input */}
          <InputField
            id="one-rm-weight"
            error={weightTouched && !weightValid ? "Enter a weight greater than 0." : undefined}
            label={`Weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
                value={displayMeasurement(weight, chartUnit)}
            onChange={(value) =>
              handleWeightChange(
                value,
                unitSystem === "metric" ? "kg" : "lb"
              )
            }
            onBlur={() => setWeightTouched(true)}
            type="number"
            placeholder={unitSystem === "metric" ? "80" : "176"}
            min="1"
          />

          {/* Reps Input */}
          <InputField
            id="one-rm-reps"
            error={repsTouched && !repsValid ? "Enter a whole repetition count between 1 and 15." :
              repsValid && policy.level === "unsupported" ? policy.note : undefined}
            label="Reps Performed"
            value={reps == null ? "" : reps}
            onChange={(value) => setReps(parseFiniteNumber(value))}
            onBlur={() => setRepsTouched(true)}
            type="number"
            placeholder="5"
            min="1"
            max="15"
            step="1"
          />
        </div>

        {/* Entered-load explanation */}
        <div className="mt-4 rounded-lg bg-blue-50 p-3 text-xs text-blue-900 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:ring-blue-900/40">
          <p className="font-medium">Weight used for the completed repetitions</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Barbell exercises: enter the total lifted load, including the bar.</li>
            <li>Dumbbell exercises: consistently enter either per-dumbbell or combined load and interpret the result accordingly.</li>
            <li>Machine exercises: the result relates to that machine&apos;s indicated resistance.</li>
            <li>Bodyweight exercises: added weight alone does not necessarily represent total resistance.</li>
            <li>Pull-up/Chin-up: estimating 1RM from bodyweight plus added resistance has clear limitations.</li>
                <li>Estimates assume a challenging set with consistent technique and few repetitions left. An easier set can underestimate capacity. You do not need to train to failure.</li>
          </ul>
          <p className="mt-1">No bodyweight is added automatically.</p>
        </div>

        {/* Disclaimer */}
        <div className="mt-6">
          <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40">
            <p>
              <strong>Safety Note:</strong> A single lift records the load. Multiple repetitions give an estimate. Always warm up
              properly, use proper form, and consider a spotter for heavy lifts. Beginners may
              benefit more from submaximal training and supervision than from maximal testing. Start
              conservatively and progress gradually.
            </p>
          </div>
        </div>
      </motion.div>

      <CalculatorResult title={recorded ? "Recorded load" : "Estimated 1RM Results"} icon={faDumbbell}>
        <ResultAnnouncement message={primaryLoad !== null
          ? recorded ? `Recorded load ${primaryLoad} ${loadUnit} for 1 repetition.`
            : `Estimated one-repetition maximum ${primaryLoad} ${loadUnit}.`
          : ""} />
        {!oneRMResults && !recorded ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Enter a valid weight and repetition count to calculate your 1RM.
          </p>
        ) : (
          <>
            <div className="min-w-0 rounded-xl bg-purple-50 p-4 dark:bg-purple-950/40">
              <h3 dir="auto" className={exerciseName ? "text-2xl font-bold leading-tight text-purple-800 dark:text-purple-200 [overflow-wrap:anywhere] sm:text-3xl" : "sr-only"}>
                {exerciseName || (recorded ? "Recorded load" : "Estimated one-rep maximum")}
              </h3>
              <ResultValue value={primaryLoad} unit={loadUnit} />
            </div>

            {oneRMResults && <StrengthLadder visual={loadLadder} selectedPercentage={customPct} selectedLoad={customLoad?.[chartUnit]} />}
            <div className="mt-3 space-y-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <p>
                {recorded
                  ? "Recorded load for 1 repetition (not necessarily a true maximal attempt)"
                  : `Estimated using the Brzycki equation. Based on a set of ${reps} repetitions.`}
              </p>
              {loadLadder && (
                <p>Loads use the unrounded estimate. Use them for comparison and choose loads appropriate to your abilities.</p>
              )}
              {oneRMResults && reliability && (
                <p>
                  <strong>{reliability.label}:</strong> {reliability.note}
                </p>
              )}
            </div>

            {oneRMResults && (
              <>
                <h3 className="mb-3 mt-5 text-base font-semibold">Equation Comparison</h3>
                <div className="flex flex-wrap gap-2 sm:gap-3 [&>div]:min-w-min [&>div]:max-w-full [&>div]:grow [&>div]:basis-[45%] sm:[&>div]:basis-[30%]">
                  {Object.entries(oneRMResults.equations).map(([id, result]) => (
                    <ResultMetric
                      key={id}
                      as="h4"
                      title={id === PRIMARY_ONE_RM_ID ? `${result.name} (primary)` : result.name}
                      className={id === PRIMARY_ONE_RM_ID ? "bg-blue-50 dark:bg-blue-950/40" : ""}
                    >
                      <ResultValue value={unitSystem === "metric" ? result.kg : result.lb} unit={loadUnit} compact />
                    </ResultMetric>
                  ))}
                </div>

                {oneRMResults.spread && (
                  <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
                    Equation spread:{" "}
                    {unitSystem === "metric" ? oneRMResults.spread.min.kg : oneRMResults.spread.min.lb}
                    –
                    {unitSystem === "metric" ? oneRMResults.spread.max.kg : oneRMResults.spread.max.lb}{" "}
                    {loadUnit} across the seven equations. This is a descriptive comparison, not a confidence interval.
                  </p>
                )}
              </>
            )}
          </>
        )}
        <ShareButton
          kind="one-rm"
          result={imageResult}
          scope={unitSystem}
          unavailableMessage={reps === 1 ? "At one repetition the calculator returns the load you entered. You can share the calculator card." : undefined}
          className="mt-4"
        />
      </CalculatorResult>

      {/* Educational explanation */}
      {oneRMResults && (
        <div className="mt-6">
          <ResultExplanation
            whatItMeans={
              <>
                {exerciseName ? (
                  <>
                    For <bdi className="font-semibold">{exerciseName}</bdi>, you
                    recorded a load of{" "}
                  </>
                ) : (
                  <>You recorded a load of </>
                )}
                <span className="font-semibold">
                  {unitSystem === "metric"
                    ? round(weightKg, 1)
                    : round(kgToLb(weightKg), 1)}{" "}
                  {unitSystem === "metric" ? "kg" : "lbs"}
                </span>{" "}
                and completed{" "}
                <span className="font-semibold">{reps} repetitions</span>. The
                primary estimate uses the <span className="font-semibold">Brzycki</span>{" "}
                equation to predict an estimated{" "}
                <span className="font-semibold">one-repetition maximum (1RM)</span> of{" "}
                <span className="font-semibold">
                  {primaryLoad} {loadUnit}
                </span>
                . The other six equations are shown for comparison only.
              </>
            }
            whyItMatters={
              <>
                A 1RM estimate helps you set training weights and track strength over time.
                Different relative loads are often used for different emphases, but the same load
                does not guarantee a specific outcome for every person or exercise.
              </>
            }
            limitations={
              <>
                Estimated 1RM values are predictions, not measurements. Accuracy depends on the
                exercise, testing conditions, technique, fatigue and training experience, and
                estimates become less reliable above about 10 repetitions. Different equations give
                  different results. The spread is descriptive and cannot establish a confidence interval.
                  A precise decimal does not make the prediction more certain.
                  These estimates are for programming education only. Beginners may benefit more from submaximal
                training and supervision.
              </>
            }
          />
        </div>
      )}

      {/* Training Percentages */}
      {oneRMResults && (
        <motion.div
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <h2 className="mb-2 text-center text-lg font-semibold">
            Training Weight Percentages
          </h2>
          <p className="mb-6 text-center text-xs text-gray-600 dark:text-gray-300">
            Loads are calculated from the primary (Brzycki) estimate. Repetition
            ranges are approximate population means, not guarantees; the same
            relative load does not guarantee a fixed number of repetitions and
            varies by exercise and individual.
          </p>

          <div className="space-y-3">
            {trainingWeights.map(({ percentage, reps: repRange, purpose, color, weight }) => (
              <div
                key={percentage}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 p-4 dark:bg-gray-700/50"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <div className="text-center">
                    <div className={`text-lg font-bold ${color}`}>
                      {percentage}%
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold">{purpose}</div>
                    <div className="text-sm text-gray-600 dark:text-gray-400">
                      ≈ {repRange} reps (approximate)
                    </div>
                  </div>
                </div>
                <div className="ml-auto text-right">
                  <div className="text-xl font-bold">
                    {unitSystem === "metric" ? weight.kg : weight.lb}
                    <span className="text-sm font-normal ml-1">
                      {unitSystem === "metric" ? "kg" : "lbs"}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Custom training load */}
          <div className="mt-6 rounded-lg bg-gray-50 p-4 dark:bg-gray-700/50">
            <h3 className="mb-1 text-center font-semibold">
              Calculate a Custom Training Load
            </h3>
            <p className="mb-3 text-center text-xs text-gray-600 dark:text-gray-300">
              Choose a percentage of your estimated 1RM. 70% is an initial
              calculator setting, not a recommended training intensity.
            </p>
            <div className={`${numericInputs.scope} flex flex-wrap items-center justify-center gap-4`}>
              <input
                type="range"
                min="30"
                max="100"
                step="1"
                value={customPctValid ? customPct : 70}
                onChange={(e) => setCustomPct(parseInt(e.target.value, 10))}
                className="min-w-[7rem] max-w-xs flex-1 accent-blue-600"
                aria-label="Custom training percentage"
              />
              <input
                type="number"
                inputMode="numeric"
                min="30"
                max="100"
                step="1"
                value={Number.isFinite(customPct) ? customPct : ""}
                onChange={(e) => setCustomPct(parseFiniteNumber(e.target.value))}
                className="w-20 min-w-[5ch] rounded-lg border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                aria-label="Custom training percentage value"
                aria-invalid={!customPctValid || undefined}
                aria-describedby={!customPctValid ? "percentage-error" : undefined}
              />
            </div>
            {!customPctValid && (
              <p id="percentage-error" className="mt-2 text-center text-xs text-red-700 dark:text-red-300">
                Enter a percentage between 30 and 100.
              </p>
            )}
            {customLoad && (
              <>
                <p className="mt-3 text-center text-lg font-bold">
                  {unitSystem === "metric" ? customLoad.kg : customLoad.lb}
                  <span className="text-sm font-normal ml-1">
                    {unitSystem === "metric" ? "kg" : "lbs"}
                  </span>
                </p>
                <p className="text-center text-xs text-gray-600 dark:text-gray-300">
                  Calculated load based on an estimated maximum, not a prescribed
                  training weight.
                </p>
              </>
            )}
            {customLoad && customPct >= 90 && (
              <p className="mt-2 text-center text-xs text-amber-700 dark:text-amber-300">
                Higher relative loads generally require greater technical
                proficiency, preparation and recovery. This calculated load is not
                a recommendation to attempt it.
                {customPct === 100
                  ? " At 100% this represents the estimated maximum, not an automatically safe or achievable attempt."
                  : ""}
              </p>
            )}
          </div>

          <p className="mt-4 text-xs text-gray-600 dark:text-gray-300">
            Loads are a percentage of an estimated 1RM. Actual repetitions you can complete vary
            with exercise, fatigue, technique and individual physiology. Hypertrophy can occur
            across a wide range of loads, and no single percentage is required for it.
          </p>
        </motion.div>
      )}

      {/* Tips Section */}
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, delay: 0.8 }}
        className="mt-8 rounded-xl bg-gradient-to-r from-orange-50 to-red-50 p-6 dark:from-orange-900/20 dark:to-red-900/20"
      >
        <h2 className="mb-4 text-lg font-semibold text-center">
          💪 Training Tips
        </h2>
        <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="font-medium text-blue-600 dark:text-blue-400">
              For Strength:
            </h3>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Compare loads for the same exercise and equipment.</li>
              <li>• Choose a load you can control throughout the movement.</li>
              <li>• Allow enough rest to maintain technique.</li>
              <li>• Base progression on performance and recovery, without a fixed weekly increase.</li>
            </ul>
          </div>
          <div className="space-y-2">
            <h3 className="font-medium text-purple-600 dark:text-purple-400">
              For Hypertrophy:
            </h3>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Muscle growth can occur across different loads.</li>
              <li>• A percentage alone cannot tell you how challenging a set will feel.</li>
              <li>• Match repetitions, rest and volume to your training experience and recovery.</li>
            </ul>
          </div>
        </div>
        
        <div className="mt-4 rounded-lg bg-red-100 p-4 dark:bg-red-900/30">
          <p className="text-sm text-red-800 dark:text-red-200">
            <strong>Important:</strong> Never attempt a true 1RM without proper preparation,
            spotters and experience. These calculations are for programming education only. If you
            are new to strength training, or have pain, injury or a medical limitation, seek
            qualified supervision rather than maximal testing.
          </p>
        </div>
      </motion.div>

      {/* Health Disclaimer */}
      <div className="mt-6">
        <HealthDisclaimer
          universalDisclaimer={
            <>
              A single repetition records the load you entered. Estimates from
              multiple repetitions use population formulas. These results are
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
            A recorded load or estimate cannot establish readiness for a maximum lift.
              Accuracy depends on the exercise, testing conditions, technique, fatigue and training
              experience, and is reduced above about 10 repetitions. Beginners may benefit more
              from submaximal training and supervision. Do not attempt maximal lifts if you are
              injured, experiencing pain or medically advised against strenuous exercise.
            </>
          }
        />
      </div>

      {/* Calculator Next Step */}
      <CalculatorNextStep calculatorId="one-rm" />

    </div>
  </MotionConfig>);
}
