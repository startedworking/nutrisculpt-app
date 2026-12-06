"use client";

import React, { useState, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import InputField from "@/components/atoms/InputField";
import ShareButton from "@/components/atoms/ShareButton";
import ResultCard from "@/components/atoms/ResultCard";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { useShareableImage } from "@/hooks/useShareableImage";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import {
  MAX_HR_METHODS,
  HR_INTENSITY_RANGES,
  predictMaxHR,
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

const SEGMENT_STYLES = {
  warmup: {
    bar: "bg-blue-300 dark:bg-blue-700",
    dot: "bg-blue-400 dark:bg-blue-500",
    text: "text-blue-950 dark:text-blue-100",
  },
  moderate: {
    bar: "bg-emerald-400 dark:bg-emerald-600",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    text: "text-white",
  },
  vigorous: {
    bar: "bg-orange-400 dark:bg-orange-600",
    dot: "bg-orange-500 dark:bg-orange-400",
    text: "text-white",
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

  // Share functionality
  const { shareableCardRef, generateImage, generateShareData, validateResultForPrivacy } = useShareableImage('heart-rate');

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

  // Use either custom or predicted max HR.
  const effectiveMaxHR = validation.predicted;

  // A resting-HR reserve error (max ≤ resting) must not remove valid %HRmax
  // results; only the core inputs (age/method/sex, or a valid custom max HR)
  // gate %HRmax. The reserve error only blocks Heart Rate Reserve.
  const onlyReserveError =
    !validation.valid &&
    Object.keys(validation.errors).length === 1 &&
    Boolean(validation.errors.reserve);
  const coreValid = validation.valid || onlyReserveError;

  // Percent-of-max-HR ranges (resting HR not required).
  const percentMaxRanges = useMemo(
    () => (coreValid && Number.isFinite(effectiveMaxHR) ? calculatePercentMaxRanges(effectiveMaxHR) : null),
    [coreValid, effectiveMaxHR]
  );

  // Heart-rate-reserve ranges (resting HR required, must be positive and below max).
  const hrrRanges = useMemo(
    () =>
      Number.isFinite(restingHR) && restingHR > 0 && Number.isFinite(effectiveMaxHR) && effectiveMaxHR > restingHR
        ? calculateHrrRanges(effectiveMaxHR, restingHR)
        : null,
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
    hrrUnavailableReason:
      !Number.isFinite(restingHR) || restingHR <= 0
        ? "Heart Rate Reserve requires a valid resting heart rate (30–120 bpm)."
        : "Heart Rate Reserve is unavailable because your resting heart rate is at or above your maximum heart rate.",
  });
  const sessionPlan = buildSessionPlan({
    duration: sessionDuration,
    approach: sessionApproach,
    vigorousAcknowledged,
  });
  const weeklyContribution = getWeeklyContribution(sessionPlan);
  const plannerGoalGuidance = selectedGoal
    ? PLANNER_GOAL_GUIDANCE[selectedGoal]
    : NEUTRAL_PLANNER_GUIDANCE;
  const formatRange = (range) => (range ? `${range.min}–${range.max} bpm` : "—");

  // Share only privacy-safe fields: max HR, method, ranges. No age/sex/resting HR/medical info.
  const shareResult = useMemo(() => {
    if (!percentMaxRanges) return null;

    return validateResultForPrivacy(
      {
        goal: selectedGoal || "Heart Rate Zones",
        maxHR: effectiveMaxHR,
        // Concise, complete card label that fits without truncation while still
        // distinguishing an entered (measured) max HR from a predicted estimate.
        maxHRLabel: useCustomMaxHR ? "ENTERED MAX HR" : "HRMAX ESTIMATE",
        method: method.name,
        methodDetail: useCustomMaxHR ? "Entered value" : method.short,
      },
      ["age", "sex", "restingHR"] // Exclude sensitive input data
    );
  }, [percentMaxRanges, selectedGoal, effectiveMaxHR, useCustomMaxHR, method.name, method.short, validateResultForPrivacy]);

  const shareData = useMemo(() => {
    if (!shareResult) return null;
    return generateShareData(shareResult);
  }, [shareResult, generateShareData]);

  const handleGenerateImage = async () => {
    if (!shareResult) throw new Error('No results to share');
    return await generateImage();
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-8 text-center"
      >
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Heart Rate Zone Calculator
        </h2>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          Estimate your maximum heart rate and training-intensity zones
        </p>
      </motion.div>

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

            {/* Sex Selection */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Sex Used by Equation
              </label>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                The Gulati equation was derived in women; Tanaka and 220−age do
                not require a sex selection.
              </p>
              <div className="flex gap-4">
                {["male", "female"].map((g) => (
                  <label key={g} className="flex items-center">
                    <input
                      type="radio"
                      name="sex"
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
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {validation.errors.sex}
                </p>
              )}
            </div>

            {/* Age */}
            <InputField
              label="Age"
              value={age == null ? "" : age}
              onChange={(value) => setAge(parseFiniteNumber(value))}
              onBlur={() => setAgeTouched(true)}
              type="number"
              placeholder="40"
              min="18"
              max="120"
            />
            {ageTouched && validation.errors.age && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {validation.errors.age}
              </p>
            )}

            {/* Resting Heart Rate (optional) */}
            <InputField
              label="Resting Heart Rate (bpm) — optional"
              value={restingHR == null ? "" : restingHR}
              onChange={(value) => setRestingHR(parseFiniteNumber(value))}
              type="number"
              placeholder="60"
              min="30"
              max="120"
            />
            {validation.errors.restingHR && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {validation.errors.restingHR}
              </p>
            )}
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Optional. Required only for Heart Rate Reserve ranges. Measure
              first thing in the morning before getting out of bed.
            </p>
          </div>

          {/* Max Heart Rate Configuration */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Estimated Maximum Heart Rate</h3>

            {/* Method Selection */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Prediction Method
              </label>
              <select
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
              </select>
              {validation.errors.method && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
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

            <div className="rounded-lg bg-blue-50 p-4 text-center dark:bg-blue-950/40">
              <p className="text-sm font-medium text-blue-900 dark:text-blue-200">
                {useCustomMaxHR ? "Entered Maximum Heart Rate" : "Estimated Maximum Heart Rate"}:{" "}
                {validation.valid && Number.isFinite(effectiveMaxHR)
                  ? `${effectiveMaxHR} bpm`
                  : "—"}
              </p>
              <p className="mt-1 text-xs text-blue-800 dark:text-blue-300">
                {useCustomMaxHR
                  ? "Your entered value is used directly; it is not independently verified."
                  : `${method.name}. ${method.note}`}
              </p>
            </div>

            {/* Custom Max HR Option */}
            <div>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={useCustomMaxHR}
                  onChange={(e) => setUseCustomMaxHR(e.target.checked)}
                  className="mr-2 h-4 w-4 text-blue-600"
                />
                <span className="text-sm font-medium">Use known max heart rate</span>
              </label>
            </div>

            {useCustomMaxHR && (
              <InputField
                label="Known Max Heart Rate (bpm)"
                value={maxHR == null ? "" : maxHR}
                onChange={(value) => setMaxHR(parseFiniteNumber(value))}
                type="number"
                placeholder="195"
                min="120"
                max="250"
              />
            )}
            {validation.errors.maxHR && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {validation.errors.maxHR}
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

      {/* Heart Rate Zones */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.4 }}
        className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
      >
        <h3 className="mb-6 text-center text-lg font-semibold">
          Your Heart Rate Training Zones
        </h3>

        {/* Training Goal — changes guidance emphasis only, never the ranges */}
        <div className="mb-6">
          <label
            htmlFor="training-goal"
            className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Training Goal
          </label>
          <select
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
          </select>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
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
            <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
              Two methods are shown. <strong>% of Max HR</strong> applies the
              percentage directly to estimated maximum heart rate.
              <strong>Heart Rate Reserve (Karvonen)</strong> applies the
              percentage to the difference between maximum and resting heart
              rate. They are alternative estimates, not equivalent
              prescriptions.
            </p>

            {/* % of Max HR */}
            <div className="mb-6">
              <h4 className="mb-3 text-lg font-semibold">
                % of Max HR (Moderate / Vigorous)
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div
                  className={`rounded-lg p-4 border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 ${
                    goalEmphasis
                      ? "ring-1 ring-blue-300 dark:ring-blue-700"
                      : ""
                  }`}
                >
                  <h5 className="font-medium text-blue-900 dark:text-blue-200 mb-2">
                    Moderate Intensity
                    {goalEmphasis && (
                      <span className="ml-2 inline-flex items-center rounded-full bg-white/70 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-800">
                        {goalEmphasis.moderate}
                      </span>
                    )}
                  </h5>
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mb-1">
                    {percentMaxRanges?.moderate.min} –{" "}
                    {percentMaxRanges?.moderate.max} bpm
                  </p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    65–75% of estimated max HR
                  </p>
                </div>
                <div
                  className={`rounded-lg p-4 border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 ${
                    goalEmphasis
                      ? "ring-1 ring-red-300 dark:ring-red-700"
                      : ""
                  }`}
                >
                  <h5 className="font-medium text-red-900 dark:text-red-200 mb-2">
                    Vigorous Intensity
                    {goalEmphasis && (
                      <span className="ml-2 inline-flex items-center rounded-full bg-white/70 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:text-red-300 dark:ring-red-800">
                        {goalEmphasis.vigorous}
                      </span>
                    )}
                  </h5>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400 mb-1">
                    {percentMaxRanges?.vigorous.min} –{" "}
                    {percentMaxRanges?.vigorous.max} bpm
                  </p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    76–96% of estimated max HR
                  </p>
                </div>
              </div>
            </div>

            {/* HRR / Karvonen */}
            {hrrRanges && (
              <div className="mb-6">
                <h4 className="mb-3 text-lg font-semibold">
                  Heart Rate Reserve (Karvonen)
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div
                    className={`rounded-lg p-4 border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 ${
                      goalEmphasis
                        ? "ring-1 ring-emerald-300 dark:ring-emerald-700"
                        : ""
                    }`}
                  >
                    <h5 className="font-medium text-emerald-900 dark:text-emerald-200 mb-2">
                      Moderate Intensity
                      {goalEmphasis && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-white/70 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-800">
                          {goalEmphasis.moderate}
                        </span>
                      )}
                    </h5>
                    <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                      {hrrRanges.moderate.min} –{" "}
                      {hrrRanges.moderate.max} bpm
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      40–59% HRR
                    </p>
                  </div>
                  <div
                    className={`rounded-lg p-4 border border-orange-200 dark:border-orange-800 bg-orange-50 dark:bg-orange-900/20 ${
                      goalEmphasis
                        ? "ring-1 ring-orange-300 dark:ring-orange-700"
                        : ""
                    }`}
                  >
                    <h5 className="font-medium text-orange-900 dark:text-orange-200 mb-2">
                      Vigorous Intensity
                      {goalEmphasis && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-white/70 px-2 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-inset ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-800">
                          {goalEmphasis.vigorous}
                        </span>
                      )}
                    </h5>
                    <p className="text-2xl font-bold text-orange-600 dark:text-orange-400 mb-1">
                      {hrrRanges.vigorous.min} –{" "}
                      {hrrRanges.vigorous.max} bpm
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      60–89% HRR
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                  Target HR = resting HR + intensity × (max HR − resting HR).
                </p>
              </div>
            )}
            {!hrrRanges && Number.isFinite(effectiveMaxHR) && coreValid && (
              <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                {!Number.isFinite(restingHR) || restingHR <= 0
                  ? "Enter a valid resting heart rate (30–120 bpm) to also calculate Heart Rate Reserve ranges."
                  : effectiveMaxHR <= restingHR
                    ? "Heart Rate Reserve is unavailable because your resting heart rate is at or above your maximum heart rate."
                    : "Enter your resting heart rate to also calculate Heart Rate Reserve ranges."}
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
      </motion.div>

      {/* Example Aerobic Session Planner (04J-2B-6B) */}
      {coreValid && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <h3 className="mb-2 text-center text-lg font-semibold">
            Example Aerobic Session Planner
          </h3>
          <p className="mb-6 text-center text-sm text-gray-600 dark:text-gray-400">
            Explore how an aerobic exercise session could be structured using
            your estimated heart rate ranges.
          </p>

          {/* Duration segmented control */}
          <div className="mb-6">
            <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
              Session duration
            </p>
            <div role="group" aria-label="Session duration" className="grid grid-cols-4 gap-2">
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
            <select
              id="planner-method"
              value={plannerMethod}
              onChange={(e) => setPlannerMethod(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            >
              <option value="percent">
                Percentage of Maximum Heart Rate (% Max HR)
              </option>
              <option value="hrr" disabled={!hrrAvailable}>
                Heart Rate Reserve (Karvonen)
              </option>
            </select>
            {!hrrAvailable && (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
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
                className="flex h-10 w-full overflow-hidden rounded-lg"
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
                <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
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

          <p className="mt-6 text-xs text-gray-500 dark:text-gray-400">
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
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.55 }}
          className="mt-6 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <h3 className="mb-4 text-center text-lg font-semibold">
            Weekly Physical Activity Guidance
          </h3>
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
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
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

          <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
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
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.5 }}
        className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
      >
        <h3 className="mb-4 text-center text-lg font-semibold">Talk Test</h3>
        <p className="mb-4 text-center text-sm text-gray-600 dark:text-gray-400">
          A practical way to gauge intensity without a monitor. It is a general
          cue, not a replacement for medical evaluation.
        </p>
        <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2">
          <div className="rounded-lg bg-emerald-50 p-4 dark:bg-emerald-950/40">
            <h4 className="font-semibold text-emerald-700 dark:text-emerald-300">
              Moderate intensity
            </h4>
            <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
              You can talk comfortably but not sing.
            </p>
          </div>
          <div className="rounded-lg bg-red-50 p-4 dark:bg-red-950/40">
            <h4 className="font-semibold text-red-700 dark:text-red-300">
              Vigorous intensity
            </h4>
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
              Your estimated maximum heart rate is{" "}
              <strong>
                {Number.isFinite(effectiveMaxHR) ? `${effectiveMaxHR} bpm` : "—"}
              </strong>{" "}
              {useCustomMaxHR
                ? " (your entered value)"
                : ` (${method.name})`}. Your heart rate training zones are
              ranges of heartbeats per minute that correspond to different
              training intensities.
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
              exertion may be more appropriate. Standard zones do not identify
              lactate thresholds, VO₂max boundaries, or a fat-burning
              requirement, and no single zone guarantees fat loss.
            </>
          }
        />
      </div>

      {/* Tips Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.8 }}
        className="mt-8 rounded-xl bg-gradient-to-r from-red-50 to-orange-50 p-6 dark:from-red-900/20 dark:to-orange-900/20"
      >
        <h3 className="mb-4 text-lg font-semibold text-center">
          ❤️ Heart Rate Training Tips
        </h3>
        <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <h4 className="font-medium text-red-600 dark:text-red-400">
              Getting Started:
            </h4>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• A reliable heart-rate monitor can help track heart rate during exercise, but it does not make an age-predicted HRmax equation more accurate.</li>
              <li>• Start with lower zones and progress</li>
              <li>• Allow time for adaptation</li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-medium text-orange-600 dark:text-orange-400">
              During Training:
            </h4>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Stay within your target zone</li>
              <li>• Listen to your body</li>
              <li>• Include recovery periods</li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-medium text-yellow-600 dark:text-yellow-400">
              Important Notes:
            </h4>
            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Factors like stress affect HR</li>
              <li>• Medication can influence readings</li>
              <li>• Consult professionals if needed</li>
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
              <ResultCard
                type="heart"
                value={shareResult.maxHR}
                unit="bpm"
                category={shareResult.goal}
                label={shareResult.maxHRLabel}
                details={[{ label: "Method", value: shareResult.methodDetail }]}
                aspectRatio="square"
              />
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

      {/* Calculator Next Step */}
      <CalculatorNextStep calculatorId="heart-rate" />

      {/* Hidden Shareable Card for Image Generation */}
      {shareResult && (
        <div className="fixed -top-[9999px] -left-[9999px] pointer-events-none">
          <ResultCard
            ref={shareableCardRef}
            type="heart"
            value={shareResult.maxHR}
            unit="bpm"
            category={shareResult.goal}
            label={shareResult.maxHRLabel}
            details={[{ label: "Method", value: shareResult.methodDetail }]}
          />
        </div>
      )}
    </div>
  );
}
