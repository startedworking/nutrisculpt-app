"use client";

import ReadableSelect from "@/components/atoms/ReadableSelect";
import React, { useState, useMemo } from "react";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import { faHeartPulse } from "@fortawesome/free-solid-svg-icons";
import { CalculatorResult, ResultAnnouncement, ResultMetric, ResultValue } from "@/components/atoms/CalculatorResult";
import InputField from "@/components/atoms/InputField";
import ShareButton from "@/components/atoms/ShareButton";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { heartRateImageResult } from "@/lib/calculator-image-model.mjs";
import { HeartRateSpectrum } from "@/components/atoms/CalculatorVisuals";
import { heartRateSpectrum } from "@/lib/calculator-visuals.mjs";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import {
  MAX_HR_METHODS,
  HR_INTENSITY_RANGES,
  RESTING_HR_MIN,
  RESTING_HR_MAX,
  validateHeartRateInputs,
  calculatePercentMaxRanges,
  calculateHrrRanges,
  methodById,
  parseFiniteNumber,
} from "@/lib/calculators.mjs";
import {
  SESSION_DURATIONS,
  DEFAULT_SESSION_DURATION,
  DEFAULT_SESSION_APPROACH,
  VIGOROUS_ACKNOWLEDGMENT_TEXT,
  WHO_WEEKLY_GUIDANCE,
  buildSessionPlan,
  getWeeklyContribution,
  resolveReferenceRanges,
} from "@/lib/session-planner.mjs";

// Training goals — educational categories that change guidance emphasis only,
// never the calculated heart rate ranges.
const TRAINING_GOALS = [
  {
    goal: "General Health",
    moderate: "Sustainable starting approach",
    vigorous: "Optional progression",
    guidance:
      "Build regular aerobic activity at a sustainable intensity. Progress gradually according to your fitness and tolerance.",
  },
  {
    goal: "Weight Management",
    moderate: "Sustainable activity volume",
    vigorous: "Optional progression",
    guidance:
      "Prioritize consistent physical activity, sustainable exercise volume and overall energy balance. No single exercise intensity guarantees greater weight loss.",
  },
  {
    goal: "Aerobic Endurance",
    moderate: "Aerobic foundation",
    vigorous: "Supplementary efforts",
    guidance:
      "Develop sustainable aerobic exercise capacity, with appropriately progressed higher-intensity efforts where suitable.",
  },
  {
    goal: "Aerobic Performance",
    moderate: "Aerobic foundation",
    vigorous: "Targeted efforts",
    guidance:
      "Combine aerobic foundation training with planned higher-intensity efforts and adequate recovery. Training intensity depends on your conditioning and sporting requirements.",
  },
];

// Planner guidance per training goal — deliberately worded differently from
// the 6A zone guidance to avoid verbatim repetition.
const PLANNER_GOAL_GUIDANCE = {
  "General Health":
    "Build a consistent aerobic exercise routine at a sustainable intensity and progress gradually.",
  "Weight Management":
    "Prioritize sustainable activity volume, consistency and overall energy balance. Higher intensity is not essential for successful weight management.",
  "Aerobic Endurance":
    "Develop aerobic exercise capacity through consistent conditioning, gradually progressing duration and intensity where appropriate.",
  "Aerobic Performance":
    "Combine aerobic foundation training with appropriately planned higher-intensity efforts and sufficient recovery according to your sport and conditioning.",
};
const NEUTRAL_PLANNER_GUIDANCE =
  "Build a consistent aerobic routine at a sustainable intensity, and progress gradually as your fitness allows.";

const intensityMetrics = [
  { id: "moderate", label: "Moderate Intensity", surface: "bg-blue-50 dark:bg-blue-950/40", text: "text-blue-800 dark:text-blue-200" },
  { id: "vigorous", label: "Vigorous Intensity", surface: "bg-rose-50 dark:bg-rose-950/35", text: "text-rose-800 dark:text-rose-200" },
];

function ZoneRanges({ title, ranges, percentages, basis, guidance, maximum }) {
  return (
    <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-700">
      <h3 className="mb-3 text-base font-semibold">{title}</h3>
      <HeartRateSpectrum visual={heartRateSpectrum(maximum, ranges)} />
      <div className="grid gap-3 sm:grid-cols-2">
        {intensityMetrics.map(({ id, label, surface, text }) => (
          <ResultMetric key={id} as="h4" title={label} className={surface}>
            <ResultValue value={`${ranges[id].min} – ${ranges[id].max}`} unit="bpm" compact className={text} />
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {percentages[id].min}–{percentages[id].max}% {basis}
            </p>
            {guidance && <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-200">{guidance[id]}</p>}
          </ResultMetric>
        ))}
      </div>
    </div>
  );
}

const SEGMENT_STYLES = {
  warmup: {
    bar: "bg-blue-300 dark:bg-blue-700",
    dot: "bg-blue-400 dark:bg-blue-500",
    text: "text-blue-950 dark:text-blue-100",
  },
  moderate: {
    bar: "bg-emerald-400 dark:bg-emerald-700",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    text: "text-emerald-950 dark:text-white",
  },
  vigorous: {
    bar: "bg-orange-400 dark:bg-orange-700",
    dot: "bg-orange-500 dark:bg-orange-400",
    text: "text-orange-950 dark:text-white",
  },
  cooldown: {
    bar: "bg-purple-300 dark:bg-purple-700",
    dot: "bg-purple-400 dark:bg-purple-500",
    text: "text-purple-950 dark:text-purple-100",
  },
};

export default function HeartRateZoneCalculator() {
  const [age, setAge] = useState(null);
  const [sex, setSex] = useState("");
  const [restingHR, setRestingHR] = useState(null);
  const [maxHR, setMaxHR] = useState(null);
  const [useCustomMaxHR, setUseCustomMaxHR] = useState(false);
  const [methodId, setMethodId] = useState("tanaka");
  // Neutral selection: no goal is silently assigned.
  const [selectedGoal, setSelectedGoal] = useState("");
  // Session planner state (04J-2B-6B).
  const [sessionDuration, setSessionDuration] = useState(DEFAULT_SESSION_DURATION);
  const [sessionApproach, setSessionApproach] = useState(DEFAULT_SESSION_APPROACH);
  const [vigorousAcknowledged, setVigorousAcknowledged] = useState(false);
  const [plannerMethod, setPlannerMethod] = useState("percent");
  const reduceMotion = useReducedMotion();

  // Interaction-aware validation: only show required-field warnings after the
  // visitor has meaningfully interacted with (blurred) a field.
  const [ageTouched, setAgeTouched] = useState(false);

  const method = methodById(methodId) || MAX_HR_METHODS[0];

  // Keep the selected method valid for the chosen sex.
  const handleSexChange = (nextSex) => {
    setSex(nextSex);
    if (method.requiresSex && nextSex !== method.requiresSex) {
      setMethodId("tanaka");
    }
  };

  const validation = useMemo(
    () =>
      validateHeartRateInputs({
        age,
        restingHR,
        maxHR,
        useCustomMaxHR,
        methodId,
        sex,
      }),
    [age, restingHR, maxHR, useCustomMaxHR, methodId, sex]
  );

  // Validation suppresses the maximum for core errors only. A bad optional
  // pulse cannot unlock HRR or remove independently eligible % Max HR.
  const effectiveMaxHR = validation.predicted;
  const coreValid = effectiveMaxHR != null;
  const reserveError = validation.errors.reserve || validation.errors.restingHR;
  // Percent-of-max-HR ranges (resting HR not required).
  const percentMaxRanges = useMemo(
    () => (coreValid && Number.isFinite(effectiveMaxHR) ? calculatePercentMaxRanges(effectiveMaxHR) : null),
    [coreValid, effectiveMaxHR]
  );

  const hrrRanges = useMemo(
    () => calculateHrrRanges(effectiveMaxHR, restingHR),
    [restingHR, effectiveMaxHR]
  );

  // Selected goal changes guidance emphasis only, never the numeric ranges.
  const goalEmphasis = selectedGoal
    ? TRAINING_GOALS.find((goal) => goal.goal === selectedGoal)
    : null;

  // --- Session planner derived state (04J-2B-6B) ---
  const hrrAvailable = !!hrrRanges;
  const referenceRanges = resolveReferenceRanges({
    methodId: plannerMethod,
    percentMaxRanges,
    hrrRanges,
    hrrUnavailableReason: reserveError || "Heart Rate Reserve requires a valid resting heart rate (30–120 bpm).",
  });
  const sessionPlan = coreValid && referenceRanges.available ? buildSessionPlan({
    duration: sessionDuration,
    approach: sessionApproach,
    vigorousAcknowledged,
  }) : null;
  const weeklyContribution = getWeeklyContribution(sessionPlan);
  const plannerGoalGuidance = selectedGoal
    ? PLANNER_GOAL_GUIDANCE[selectedGoal]
    : NEUTRAL_PLANNER_GUIDANCE;
  const formatRange = (range) => (range ? `${range.min}–${range.max} bpm` : "—");

  const imageResult = useMemo(
    () => heartRateImageResult(effectiveMaxHR, percentMaxRanges, useCustomMaxHR, methodId),
    [effectiveMaxHR, percentMaxRanges, useCustomMaxHR, methodId],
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
          Heart Rate Zone Calculator
        </h1>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          Estimate your maximum heart rate and training-intensity zones
        </p>
      </motion.div>

      {/* Input Form */}
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
      >
        <div className="grid gap-6 sm:grid-cols-1 lg:grid-cols-2">
          {/* Basic Information */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Basic Information</h2>

            {/* Sex Selection */}
            <div>
              <p id="equation-label" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Sex Used by Equation
              </p>
              <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
                The Gulati equation was derived in women; Tanaka and 220−age do
                not require a sex selection.
              </p>
              <div role="radiogroup" aria-labelledby="equation-label" aria-invalid={validation.errors.sex ? true : undefined} className="flex gap-4">
                {["male", "female"].map((g) => (
                  <label key={g} className="flex items-center">
                    <input
                      type="radio"
                      name="sex"
                      aria-describedby={validation.errors.sex ? "sex-error" : undefined}
                      value={g}
                      checked={sex === g}
                      onChange={(e) => handleSexChange(e.target.value)}
                      className="mr-2 h-4 w-4 text-blue-600"
                    />
                    <span className="capitalize text-sm font-medium">{g}</span>
                  </label>
                ))}
              </div>
              {validation.errors.sex && (
                <p id="sex-error" className="mt-1 text-xs text-red-700 dark:text-red-300">
                  {validation.errors.sex}
                </p>
              )}
            </div>

            {/* Age */}
            <InputField
              label="Age"
              error={ageTouched && validation.errors.age}
              aria-describedby="heart-age-help"
              value={age == null ? "" : age}
              onChange={(value) => { setAge(parseFiniteNumber(value)); setVigorousAcknowledged(false); }}
              onBlur={() => setAgeTouched(true)}
              type="number"
              placeholder="40"
              min="18"
              max="120"
              step="1"
            />
            <p id="heart-age-help" className="text-xs text-gray-600 dark:text-gray-300">
              Enter whole years from 18 to 120, including when you use a known maximum.
            </p>

            {/* Resting Heart Rate (optional) */}
            <InputField
              label="Resting Heart Rate (bpm) — optional"
              aria-describedby="resting-guide"
              error={reserveError}
              value={restingHR == null ? "" : restingHR}
              onChange={(value) => setRestingHR(parseFiniteNumber(value))}
              type="number"
              placeholder="60"
              min={RESTING_HR_MIN}
              max={RESTING_HR_MAX}
              step="1"
            />
            <p id="resting-guide" className="text-xs text-gray-600 dark:text-gray-300">
              Optional. For Heart Rate Reserve, enter a whole number from 30 to 120 bpm.
              Measure first thing in the morning before getting out of bed.
            </p>
          </div>

          {/* Max Heart Rate Configuration */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Maximum Heart Rate Method</h2>

            {/* Method Selection */}
            <div>
              <label htmlFor="prediction-method" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Prediction Method
              </label>
              <ReadableSelect
                id="prediction-method"
                disabled={useCustomMaxHR}
                aria-invalid={validation.errors.method ? true : undefined}
                aria-describedby={validation.errors.method ? "method-error" : undefined}
                value={methodId}
                onChange={(e) => setMethodId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              >
                {MAX_HR_METHODS.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    disabled={m.requiresSex && sex !== m.requiresSex}
                  >
                    {m.name}{" "}
                    {m.requiresSex && sex !== m.requiresSex ? "(women only)" : ""}
                  </option>
                ))}
              </ReadableSelect>
              {validation.errors.method && (
                <p id="method-error" className="mt-1 text-xs text-red-700 dark:text-red-300">
                  {validation.errors.method}
                </p>
              )}
            </div>

            <div className="rounded-lg bg-gray-50 p-3 text-xs text-gray-600 dark:bg-gray-700/50 dark:text-gray-400">
              <p className="font-medium text-gray-700 dark:text-gray-300">About the methods</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                <li>Tanaka (208 − 0.7 × age) is the default adult population estimate.</li>
                <li>Traditional (220 − age) is a commonly used alternative.</li>
                <li>Gulati (206 − 0.88 × age) was developed in women.</li>
                <li>Different methods can produce different estimates; none gives an exact individual maximum.</li>
              </ul>
            </div>

            {/* Custom Max HR Option */}
            <div>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={useCustomMaxHR}
                  onChange={(e) => { setUseCustomMaxHR(e.target.checked); setVigorousAcknowledged(false); }}
                  className="mr-2 h-4 w-4 text-blue-600"
                />
                <span className="text-sm font-medium">Use known max heart rate</span>
              </label>
            </div>

            {useCustomMaxHR && (
              <InputField
                label="Known Max Heart Rate (bpm)"
                error={validation.errors.maxHR}
                aria-describedby="heart-max-help"
                value={maxHR == null ? "" : maxHR}
                onChange={(value) => setMaxHR(parseFiniteNumber(value))}
                type="number"
                placeholder="195"
                min="120"
                max="250"
                step="1"
              />
            )}
            {useCustomMaxHR && (
              <p id="heart-max-help" className="text-xs text-gray-600 dark:text-gray-300">
                Enter your measured maximum as a whole number from 120 to 250 bpm.
              </p>
            )}
          </div>
        </div>

        {/* Info Box */}
        <div className="mt-6">
          <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/40">
            <p>
              <strong>Note:</strong> A properly conducted exercise test can
              provide a measured maximum heart rate. Age-predicted equations
              are estimates and may differ substantially from an individual&apos;s
              measured value.
            </p>
          </div>
        </div>
      </motion.div>

      <CalculatorResult title="Your Heart Rate Training Zones" icon={faHeartPulse} className="mt-8">
          <ResultAnnouncement key={String(coreValid)} message={percentMaxRanges
            ? `${useCustomMaxHR ? "Entered" : method.short + " estimated"} maximum heart rate ${Math.round(effectiveMaxHR)} beats per minute. Moderate percent-of-maximum range ${percentMaxRanges.moderate.min} to ${percentMaxRanges.moderate.max} beats per minute.`
          : ""}
        />
        {percentMaxRanges && (
          <ResultMetric title={useCustomMaxHR ? "Entered Maximum Heart Rate" : "Estimated Maximum Heart Rate"} className="mb-5 bg-blue-50 dark:bg-blue-950/40">
            <ResultValue value={Math.round(effectiveMaxHR)} unit="bpm" className="text-blue-800 dark:text-blue-200" />
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {useCustomMaxHR
                ? "Uses your entered value without independent verification."
                : `Estimated using ${method.name}. Individual maximum heart rate may vary.`}
            </p>
          </ResultMetric>
        )}

        {/* Training Goal — changes guidance emphasis only, never the ranges */}
        <div className="mb-6">
          <label
            htmlFor="training-goal"
            className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Training Goal
          </label>
          <ReadableSelect
            id="training-goal"
            value={selectedGoal}
            onChange={(e) => setSelectedGoal(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
          >
            <option value="">Select a training goal (optional)</option>
            {TRAINING_GOALS.map((goal) => (
              <option key={goal.goal} value={goal.goal}>
                {goal.goal}
              </option>
            ))}
          </ReadableSelect>
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
            Your selected goal changes the training guidance, not the
            calculated heart rate ranges.
          </p>
        </div>

        {!coreValid ? (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-900 ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900/40">
            <p className="font-semibold">Check your inputs</p>
            <ul className="mt-2 list-disc pl-5">
              {Object.values(validation.errors).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <strong>% of Max HR</strong> uses your maximum heart rate directly.{" "}
              <strong>Heart Rate Reserve (Karvonen)</strong> uses the difference between maximum and resting heart rate.
                The percentage method uses the ACSM 65–75% and 76–96% bands. Reserve uses 40–59% and 60–89%.
                Both use the unrounded maximum. Whole-beat endpoints are inclusive and move inward if rounding would make them overlap.
            </p>

            {percentMaxRanges && (
              <ZoneRanges
                title="% of Max HR (Moderate / Vigorous)"
                ranges={percentMaxRanges}
                maximum={effectiveMaxHR}
                percentages={HR_INTENSITY_RANGES.percentMax}
                basis="of max HR"
                guidance={goalEmphasis}
              />
            )}
            {hrrRanges && (
              <>
                <ZoneRanges
                  title="Heart Rate Reserve (Karvonen)"
                  ranges={hrrRanges}
                  maximum={effectiveMaxHR}
                  percentages={HR_INTENSITY_RANGES.hrr}
                  basis="of HRR"
                  guidance={goalEmphasis}
                />
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  Target HR = resting HR + intensity × (max HR − resting HR).
                </p>
              </>
            )}
            {!hrrRanges && Number.isFinite(effectiveMaxHR) && coreValid && (
              <p className="mt-3 text-xs text-gray-600 dark:text-gray-300">
                    {restingHR == null
                      ? "Enter a valid resting heart rate (30–120 bpm) to also calculate Heart Rate Reserve ranges."
                      : effectiveMaxHR <= restingHR
                        ? "Heart Rate Reserve is unavailable because your resting heart rate is at or above your maximum heart rate."
                        : "Only percentage-of-maximum ranges are available for these measurements."}
              </p>
            )}

            {/* Goal-specific guidance — emphasis only, ranges stay unchanged */}
            {goalEmphasis && (
              <div className="mt-6 rounded-lg bg-blue-50 p-4 text-sm text-blue-900 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:ring-blue-900/40">
                <p className="font-semibold">{goalEmphasis.goal}</p>
                <p className="mt-1">{goalEmphasis.guidance}</p>
              </div>
            )}
          </>
        )}
        <ShareButton
          kind="heart-rate"
          result={imageResult}
          scope={methodId}
          unavailableMessage={useCustomMaxHR ? "A personal image is available with a predicted maximum. You can share the calculator card." : undefined}
          className="mt-4"
        />
      </CalculatorResult>

      {/* Example Aerobic Session Planner (04J-2B-6B) */}
      {sessionPlan && (
        <motion.div
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <h2 className="mb-2 text-center text-lg font-semibold">
            Example Aerobic Session Planner
          </h2>
          <p className="mb-6 text-center text-sm text-gray-600 dark:text-gray-400">
                This example uses {useCustomMaxHR ? "your entered maximum" : `the ${method.short} prediction`}
                {referenceRanges.methodId === "hrr" ? " with Heart Rate Reserve." : " with percentage-of-maximum ranges."}
          </p>

          {/* Duration segmented control */}
          <div className="mb-6">
            <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
              Session duration
            </p>
            <div role="group" aria-label="Session duration" className="flex flex-wrap gap-2 [&>button]:flex-1 [&>button]:basis-[5ch]">
              {SESSION_DURATIONS.map((duration) => (
                <button
                  key={duration}
                  type="button"
                  aria-pressed={sessionDuration === duration}
                  onClick={() => setSessionDuration(duration)}
                  className={`min-h-11 rounded-lg px-2 py-3 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                    sessionDuration === duration
                      ? "bg-blue-600 text-white shadow"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
                  }`}
                >
                  {duration} min
                </button>
              ))}
            </div>
          </div>

          {/* Approach selection */}
          <div
            role="group"
            aria-label="Session approach"
            className="mb-6 grid gap-3 sm:grid-cols-2"
          >
            {[
              {
                id: "steady",
                name: "Steady Moderate-Intensity Activity",
                description:
                  "Maintain a sustainable aerobic intensity during the main conditioning phase.",
              },
              {
                id: "mixed",
                name: "Mixed-Intensity Activity",
                description:
                  "Combine moderate activity with shorter vigorous efforts and appropriate recovery periods.",
              },
            ].map((approach) => (
              <button
                key={approach.id}
                type="button"
                aria-pressed={sessionApproach === approach.id}
                onClick={() => setSessionApproach(approach.id)}
                className={`rounded-lg border p-4 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                  sessionApproach === approach.id
                    ? "border-blue-500 bg-blue-50 ring-1 ring-blue-300 dark:border-blue-400 dark:bg-blue-950/40 dark:ring-blue-700"
                    : "border-gray-200 bg-white hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:hover:bg-gray-700"
                }`}
              >
                <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                  {approach.name}
                </span>
                <span className="mt-1 block text-xs text-gray-600 dark:text-gray-400">
                  {approach.description}
                </span>
              </button>
            ))}
          </div>

          {/* Heart rate reference method */}
          <div className="mb-6">
            <label
              htmlFor="planner-method"
              className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Heart rate reference method
            </label>
            <ReadableSelect
              id="planner-method"
              value={referenceRanges.methodId}
              onChange={(e) => setPlannerMethod(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            >
              <option value="percent">
                Percentage of Maximum Heart Rate (% Max HR)
              </option>
              <option value="hrr" disabled={!hrrAvailable}>
                Heart Rate Reserve (Karvonen)
              </option>
            </ReadableSelect>
            {!hrrAvailable && !referenceRanges.fellBack && (
              <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
                Heart Rate Reserve is unavailable without a valid resting heart
                rate. The planner uses your % Max HR ranges instead.
              </p>
            )}
            {referenceRanges.fellBack && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-300" role="status">
                {referenceRanges.fallbackReason} Showing % Max HR ranges instead.
              </p>
            )}
          </div>

          {/* Goal-specific planner guidance */}
          <div className="mb-6 rounded-lg bg-blue-50 p-4 text-sm text-blue-900 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:ring-blue-900/40">
            <p className="font-semibold">
              {selectedGoal || "General aerobic guidance"}
            </p>
            <p className="mt-1">{plannerGoalGuidance}</p>
          </div>

          {/* Vigorous acknowledgment (mixed approach only) */}
          {sessionApproach === "mixed" && (
            <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/40">
              <label className="flex items-start gap-2">
                <input
                  id="vigorous-ack"
                  type="checkbox"
                  checked={vigorousAcknowledged}
                  onChange={(e) => setVigorousAcknowledged(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-amber-900 dark:text-amber-200">
                  {VIGOROUS_ACKNOWLEDGMENT_TEXT}
                </span>
              </label>
              <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
                This acknowledgment does not constitute medical clearance or an
                assessment of exercise readiness.
              </p>
            </div>
          )}

          {/* Breakdown or acknowledgment prompt */}
          {sessionPlan.needsVigorousAcknowledgment ? (
            <div
              role="status"
              className="rounded-lg bg-gray-50 p-4 text-sm text-gray-700 ring-1 ring-inset ring-gray-200 dark:bg-gray-700/50 dark:text-gray-200 dark:ring-gray-600"
            >
              Acknowledge the statement above to preview the mixed-intensity
              session example. You can return to steady moderate-intensity
              activity at any time.
            </div>
          ) : (
            <>
              <p className="mb-3 font-semibold text-gray-900 dark:text-white">
                {sessionDuration}-Minute Example Aerobic Session
              </p>

              {/* Proportional timeline */}
              <div
                className="flex min-h-10 w-full overflow-hidden rounded-lg"
                role="img"
                aria-label={`${sessionDuration}-minute example session: ${sessionPlan.segments
                  .map((s) => `${s.label} ${s.minutes} minutes`)
                  .join(", ")}`}
              >
                {sessionPlan.segments.map((segment) => (
                  <motion.div
                    key={segment.id}
                    layout
                    initial={false}
                    animate={{ flexGrow: segment.minutes }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 300, damping: 30 }
                    }
                    style={{ flexGrow: segment.minutes, flexBasis: 0 }}
                    className={`flex items-center justify-center ${SEGMENT_STYLES[segment.id].bar}`}
                  >
                    {segment.minutes / sessionDuration >= 0.15 && (
                      <span
                        className={`text-xs font-semibold ${SEGMENT_STYLES[segment.id].text}`}
                      >
                        {segment.minutes}m
                      </span>
                    )}
                  </motion.div>
                ))}
              </div>

              {/* Legend: duration, intensity, range, purpose */}
              <ul className="mt-4 space-y-3">
                {sessionPlan.segments.map((segment) => {
                  const range =
                    segment.id === "moderate"
                      ? formatRange(referenceRanges.moderate)
                      : segment.id === "vigorous"
                        ? formatRange(referenceRanges.vigorous)
                        : null;
                  return (
                    <li key={segment.id} className="flex gap-3">
                      <span
                        className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${SEGMENT_STYLES[segment.id].dot}`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                          {segment.label} — {segment.minutes} minutes —{" "}
                          {segment.intensity}
                          {range ? ` — ${range}` : ""}
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-400">
                          {segment.purpose}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {sessionApproach === "mixed" && (
                <p className="mt-4 text-xs text-gray-600 dark:text-gray-300">
                  The vigorous-effort allocation is illustrative. Shorter
                  efforts may be distributed throughout the conditioning phase
                  with suitable recovery periods. For mixed sessions, the
                  timeline represents cumulative time allocations, not a
                  required chronological sequence of moderate and vigorous
                  work.
                </p>
              )}
            </>
          )}

          <p className="mt-6 text-xs text-gray-600 dark:text-gray-300">
            These are educational session examples, not individualized exercise
            prescriptions. Adjust exercise intensity and duration according to
            your fitness, health status, symptoms and recovery. For
            interval-style exercise, heart rate may respond gradually;
            perceived exertion, symptoms and the talk test should also guide
            intensity, and you should not chase a heart rate target during
            short vigorous efforts.
          </p>
        </motion.div>
      )}

      {/* Weekly Physical Activity Guidance (04J-2B-6B) */}
      {coreValid && (
        <motion.div
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6, delay: 0.55 }}
          className="mt-6 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <h2 className="mb-4 text-center text-lg font-semibold">
            Weekly Physical Activity Guidance
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            General adult recommendations from the World Health Organization:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
            <li>
              Moderate-intensity aerobic activity: {WHO_WEEKLY_GUIDANCE.moderate.min}–
              {WHO_WEEKLY_GUIDANCE.moderate.max} minutes per week.
            </li>
            <li>
              Vigorous-intensity aerobic activity: {WHO_WEEKLY_GUIDANCE.vigorous.min}–
              {WHO_WEEKLY_GUIDANCE.vigorous.max} minutes per week.
            </li>
            <li>Or an equivalent combination of both.</li>
          </ul>
          <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
            One minute of vigorous-intensity activity approximately corresponds
            to two minutes of moderate-intensity activity when accounting for
            the general weekly aerobic activity guidelines.
          </p>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            Adults should perform muscle-strengthening activities involving all
            major muscle groups on at least two days per week.
          </p>
          <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">
            These are general adult health guidelines, not individualized
            weight-loss or athletic-performance programmes. Progress gradually;
            some physical activity is better than none. These ranges are not
            upper safety limits, and warm-up, cool-down or light recovery
            minutes are not automatically counted as moderate-intensity
            activity.
          </p>

          {weeklyContribution && (
            <div className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900/40">
              <p className="font-semibold">
                Potential contribution of this example session
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {weeklyContribution.vigorousMinutes > 0 && (
                  <li>
                    {weeklyContribution.vigorousMinutes} minutes of planned
                    vigorous activity.
                  </li>
                )}
                <li>
                  {weeklyContribution.moderateIsConditional ? "Up to " : ""}
                  {weeklyContribution.moderateMinutes} minutes of planned
                  moderate-intensity activity
                  {weeklyContribution.moderateIsConditional
                    ? ", depending on recovery intensity"
                    : ""}
                  .
                </li>
                <li>
                  {weeklyContribution.moderateEquivalentIsConditional
                    ? "Up to "
                    : "Approximately "}
                  {weeklyContribution.moderateEquivalentMinutes}{" "}
                  moderate-equivalent minutes
                  {weeklyContribution.moderateEquivalentIsConditional
                    ? " if all remaining conditioning minutes are actually moderate"
                    : ""}
                  .
                </li>
              </ul>
              <p className="mt-2 text-xs">
                Potential contributions based on the intensity actually
                achieved.
              </p>
            </div>
          )}

          <p className="mt-4 text-xs text-gray-600 dark:text-gray-300">
            References: WHO Guidelines on Physical Activity and Sedentary
            Behaviour (2020),{" "}
            <a
              href="https://www.who.int/publications/i/item/9789240015128"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline hover:text-blue-700 dark:text-blue-400"
            >
              who.int
            </a>
            ; Jakicic JM, Apovian CM, Barr-Anderson D, et al. Physical Activity
            and Excess Body Weight and Adiposity for Adults. ACSM Consensus
            Statement. Med Sci Sports Exerc. 2024;56(10):2076–2091,{" "}
            <a
              href="https://doi.org/10.1249/MSS.0000000000003520"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline hover:text-blue-700 dark:text-blue-400"
            >
              doi.org
            </a>
            . The 20/30/45/60-minute session templates and the illustrative 25%
            vigorous allocation are NutriSculpt educational examples, not WHO
            or ACSM recommendations.
          </p>
        </motion.div>
      )}

      {/* Talk Test */}
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, delay: 0.5 }}
        className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
      >
        <h2 className="mb-4 text-center text-lg font-semibold">Talk Test</h2>
        <p className="mb-4 text-center text-sm text-gray-600 dark:text-gray-400">
          A practical way to gauge intensity without a monitor. It is a general
          cue, not a replacement for medical evaluation.
        </p>
        <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2">
          <div className="rounded-lg bg-emerald-50 p-4 dark:bg-emerald-950/40">
            <h3 className="font-semibold text-emerald-700 dark:text-emerald-300">
              Moderate intensity
            </h3>
            <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
              You can talk comfortably but not sing.
            </p>
          </div>
          <div className="rounded-lg bg-red-50 p-4 dark:bg-red-950/40">
            <h3 className="font-semibold text-red-700 dark:text-red-300">
              Vigorous intensity
            </h3>
            <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
              Speaking more than a few words requires pausing for breath.
            </p>
          </div>
        </div>
      </motion.div>

      {/* Red flags */}
      <div className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-900 ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900/40">
        <p>
          <strong>Stop and seek urgent care</strong> for chest pain or
          pressure, fainting, severe dizziness, or severe or unusual
          breathlessness. These ranges are not a substitute for clinical
          assessment.
        </p>
      </div>

      {/* Educational explanation */}
      <div className="mt-6">
        <ResultExplanation
          whatItMeans={
            <>
              Heart rate zones are ranges of beats per minute used to describe different training intensities.
              The percent-of-maximum and Heart Rate Reserve ranges each use their own reference bands.
            </>
          }
          whyItMatters={
            <>
              Training in different zones produces different fitness benefits.
              Lower zones support recovery and endurance, while higher zones
              improve cardiovascular fitness, speed and power. Knowing your
              zones helps you structure workouts to match your goals. The Talk
              Test is a practical check: at moderate intensity you can talk but
              not sing; at vigorous intensity you can only manage a few words
              before pausing for breath.
            </>
          }
          limitations={
            <>
              Maximum heart rate formulas are population estimates with wide
              individual variation. A measured maximum is more accurate than an
              age-based prediction. Beta blockers and other heart-rate-altering
              medications, cardiovascular conditions, pregnancy, and
              clinician-prescribed exercise limits can make predicted ranges
              unreliable; in those cases, clinician-guided targets or perceived
              exertion may be more appropriate. Stress and other factors can
              affect heart rate readings, and no heart-rate monitor makes an
              age-predicted maximum heart rate equation more accurate. Standard
              zones do not identify lactate thresholds, VO₂max boundaries, or a
              fat-burning requirement, and no single zone guarantees fat loss.
            </>
          }
        />
      </div>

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
              These zones are estimates, not individually measured training
              thresholds. Beta blockers and other heart-rate-altering
              medications, cardiovascular conditions, and clinician-prescribed
              exercise limits can make standard ranges unreliable. Seek medical
              guidance before starting or changing exercise if you have
              relevant health concerns, and stop for chest pain, fainting,
              severe dizziness, or unusual breathlessness.
            </>
          }
        />
      </div>

      {/* Calculator Next Step */}
      <CalculatorNextStep calculatorId="heart-rate" />

    </div>
  </MotionConfig>);
}
