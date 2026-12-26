"use client";

import React, { useState, useMemo } from "react";
import { motion, MotionConfig } from "framer-motion";
import InputField from "@/components/atoms/InputField";
import UnitToggle from "@/components/pages/bmi/UnitToggle";
import ShareButton from "@/components/atoms/ShareButton";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import { CalculatorResult, ResultAnnouncement, ResultValue } from "@/components/atoms/CalculatorResult";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { dailyWaterImageResult } from "@/lib/calculator-image-model.mjs";
import { WaterVessel } from "@/components/atoms/CalculatorVisuals";
import { waterVessel } from "@/lib/calculator-visuals.mjs";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import {
  lifeStageWaterReference,
  ADULT_WATER_AI,
  weightBasedDailyLiters,
  dailyWaterDisplay,
  formatWeightInput,
  supportedHydrationWeight,
  lbToKgHydration,
  literToFlOzHydration,
  parseFiniteNumber,
} from "@/lib/calculators.mjs";
import {
  faDroplet,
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
  {
    id: "fluidRestriction",
    label: "Prescribed fluid restriction",
    severity: "medical",
    caution: "Follow the fluid allowance set by your care team.",
  },
];

const WEIGHT_HELP = "Check your units. This calculator supports weights from 20 to 300 kg (about 44 to 661 lb).";

function weightError(kg) {
  return kg != null && !supportedHydrationWeight(kg) ? WEIGHT_HELP : "";
}

// Without a sex selection, ask locally which life-stage reference applies.
// A blank response cannot confirm eligibility for the observed adult comparison.
const LIFE_STAGE_OPTIONS = [
  { value: "neither", label: "Neither" },
  { value: "pregnant", label: "Pregnant" },
  { value: "breastfeeding", label: "Breastfeeding" },
  { value: "both", label: "Both pregnant and breastfeeding" },
];

export default function HydrationCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // No calculation-affecting defaults: inputs start blank/unselected.
  const [gender, setGender] = useState("");
  const [isAdult, setIsAdult] = useState(false);
  const [dailyRevision, setDailyRevision] = useState(0);
  const [incompleteWeight, setIncompleteWeight] = useState(false);
  const [weightKg, setWeightKg] = useState(null);
  // Display strings for the unit-aware inputs. Canonical values (kg, L) are
  // never re-derived from rounded display text, so repeated unit switching
  // cannot introduce conversion drift.
  const [weightInput, setWeightInput] = useState("");
  // Life stage: "" (unselected), "neither", "pregnant", "breastfeeding", "both".
  const [lifeStage, setLifeStage] = useState("");
  const [selectedConditions, setSelectedConditions] = useState([]);

  // Unit switching only reformats the display strings from the canonical
  // values; the physical quantities are preserved exactly.
  const handleUnitChange = (next) => {
    if (next === unitSystem || !["metric", "imperial"].includes(next)) return;
    setWeightInput(formatWeightInput(weightKg, next));
    setUnitSystem(next);
  };

  const handleWeightChange = (value) => {
    setWeightInput(value == null ? "" : String(value));
    const n = parseFiniteNumber(value);
    setWeightKg(
      n == null ? null : unitSystem === "imperial" ? lbToKgHydration(n) : n
    );
  };

  const handleConditionChange = (conditionId) => {
    setSelectedConditions(prev =>
      prev.includes(conditionId)
        ? prev.filter(id => id !== conditionId)
        : [...prev, conditionId]
    );
  };

  const selectedConditionData = useMemo(
    () => HEALTH_CONDITIONS.filter((c) => selectedConditions.includes(c.id)),
    [selectedConditions]
  );

  const hasMedicalRestriction = selectedConditionData.some(
    (c) => c.severity === "medical"
  );

  // Pregnancy and breastfeeding use fixed National Academies population
  // Adequate Intake references (total water from food and beverages) and do
  // not require body weight. "Both" has no combined numerical recommendation.
  // Unknown sex also requires an explicit life-stage answer.
  const lifeStageReference = useMemo(
    () => lifeStageWaterReference(lifeStage),
    [lifeStage]
  );

  // Only the survey comparison requires weight. An invalid edit suspends
  // both comparisons and invalidates any pending image.
  const dailyResult = useMemo(() => {
    if (!isAdult) return { kind: "age" };
    if (hasMedicalRestriction) return { kind: "medical" };
    if (gender !== "male" && lifeStage === "") {
      return { kind: "select-life-stage" };
    }
    if (incompleteWeight || (weightKg != null && !supportedHydrationWeight(weightKg))) {
      return { kind: "invalid-weight" };
    }
    if (lifeStage === "both") return { kind: "combined" };
    if (lifeStageReference) {
      return {
        kind: "population",
        reference: lifeStageReference,
        liters: lifeStageReference.liters,
      };
    }
    return { kind: "adult", liters: gender ? ADULT_WATER_AI[gender] : null };
  }, [isAdult, hasMedicalRestriction, gender, lifeStage, lifeStageReference, weightKg, incompleteWeight]);

  const dailyDisplay = dailyWaterDisplay(dailyResult.liters, unitSystem);
  const survey = dailyResult.kind === "adult"
    ? dailyWaterDisplay(weightBasedDailyLiters(weightKg), unitSystem)
    : null;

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

  const handleGenderChange = (value) => {
    setGender(value);
    // A change of sex requires a fresh answer where applicable.
    setLifeStage("");
  };

  const dailyImage = dailyDisplay
    ? dailyWaterImageResult(dailyDisplay.value, unitSystem, "population")
    : null;

  const volumeUnit = unitSystem === "imperial" ? "US fl oz" : "L";
  const toVolumeUnit = unitSystem === "imperial" ? literToFlOzHydration : (liters) => liters;
  const vesselSource = survey ?? dailyDisplay;
  const dailyVessel = vesselSource && waterVessel(toVolumeUnit(vesselSource.liters), volumeUnit, true);
  let announcement = "";
  if (survey) announcement += `Weight-based survey comparison. Approximately ${survey.value} ${survey.unit} from food and beverages. `;
  if (dailyDisplay) announcement += `Population Adequate Intake for total water from food and beverages. ${dailyDisplay.value} ${dailyDisplay.unit}. `;
  if (survey && dailyDisplay) announcement += "Do not add the figures together.";

  return (<MotionConfig reducedMotion="user">
    <div className="mx-auto max-w-4xl px-4 py-10 [overflow-wrap:anywhere] sm:px-6 lg:px-8">
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-8 text-center"
      >
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Hydration Calculator
        </h1>
        <p className="mt-3 text-gray-600 dark:text-gray-300">
          Explore your daily total water intake based on your body weight, including water from food and beverages.
        </p>
      </motion.div>

      {/* Unit System Selector */}
      <div className="mb-6 flex justify-center">
        <UnitToggle unitSystem={unitSystem} onUnitChange={handleUnitChange} calculatorType="water-intake" />
      </div>

      {/* Input Form */}
      <motion.div
        initial={{ y: 20 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        onInput={(event) => {
          setDailyRevision((previous) => previous + 1);
          if (event.target.type === "number") setIncompleteWeight(event.target.validity.badInput);
        }}
      >
        <div className="grid gap-6 sm:grid-cols-1 lg:grid-cols-2">
          {/* Basic Information - compact layout */}
          <div className="space-y-5">
            <h2 className="text-lg font-semibold">Basic Information</h2>

            {/* Adult eligibility */}
            <div className="flex items-start gap-3">
              <input
                id="hydration-eligibility"
                type="checkbox"
                checked={isAdult}
                onChange={(e) => setIsAdult(e.target.checked)}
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
              <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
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
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Add your weight to compare with observed total water intake in Australian adults.
            </p>
            <InputField
              label={`Body weight (${unitSystem === "metric" ? "kg" : "lbs"})`}
              value={weightInput}
              onChange={handleWeightChange}
              type="number"
              placeholder={unitSystem === "metric" ? "70" : "154"}
              min="1"
              validationMessage={weightError(weightKg)}
            />

            {/* Blank sex also requires an explicit life-stage choice. */}
            {gender !== "male" && (
              <fieldset className="space-y-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Pregnancy &amp; Breastfeeding
                </legend>
                <p className="text-xs text-gray-600 dark:text-gray-300">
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
            <h2 className="text-lg font-semibold">Health Conditions</h2>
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
          initial={{ y: 20 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-8 rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
        >
          <div className="text-center">
            <h2 className="mb-3 text-lg font-semibold">
              Age required
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Confirm that you are 19 years of age or older to see the daily hydration reference.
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
              <h2 className="mb-2 text-lg font-semibold text-red-900 dark:text-red-200">
                General estimate not shown
              </h2>
              <p className="text-sm text-red-800 dark:text-red-300">
                A general hydration estimate may not apply. Follow your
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
              <h2 className="mb-2 text-lg font-semibold text-amber-900 dark:text-amber-200">
                Individualized Guidance
              </h2>
              <p className="text-sm text-amber-800 dark:text-amber-300">
                Separate pregnancy and breastfeeding references exist, but
                there is no combined numerical recommendation for both
                together. Follow your healthcare provider&rsquo;s
                individualized guidance.
              </p>
            </div>
          )}

          {dailyResult.kind === "population" && dailyDisplay && (
            <CalculatorResult
              title={dailyResult.reference.basis === "pregnancy" ? "Pregnancy Total-Water Reference" : "Breastfeeding Total-Water Reference"}
              icon={faDroplet}
              className="mt-8"
            >
              <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                <div className="min-w-0 flex-1 basis-56">
                  <ResultValue value={dailyDisplay.value} unit={dailyDisplay.unit} className="text-blue-800 dark:text-blue-200" />
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    ≈ {dailyDisplay.ml} mL · ≈ {dailyDisplay.flOz} US fl oz · ≈ {dailyDisplay.cups} US cups
                  </p>
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                    National Academies population Adequate Intake for total water from food and beverages.
                      The weight-based survey comparison does not apply here. Your needs can vary with activity, weather, sweating and health.
                  </p>
                </div>
                <WaterVessel visual={dailyVessel} />
              </div>
            </CalculatorResult>
          )}

          {dailyResult.kind === "invalid-weight" && (
            <p className="mt-4">{WEIGHT_HELP}</p>
          )}

          {dailyResult.kind === "adult" && (
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {survey && (
                <CalculatorResult title="Weight-based survey comparison" icon={faDroplet} className="md:col-span-2">
                  <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                    <div className="min-w-0 flex-1 basis-56">
                      <ResultValue
                        value={<><span className="block text-sm font-medium tracking-normal">Approximately{" "}</span>{survey.value}</>}
                        unit={survey.unit}
                        className="text-blue-800 dark:text-blue-200"
                      />
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                        ≈ {unitSystem === "metric" ? `${survey.flOz} US fl oz` : `${survey.litersText} L`} · ≈ {survey.cups} US cups
                      </p>
                      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                        This includes water from food and beverages. Your needs can vary with activity, heat, humidity, sweating and health.
                      </p>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                        Based on observed total water intake in an Australian adult survey (median 35.5 mL/kg/day). This isn’t a personal drinking target.
                      </p>
                    </div>
                    <WaterVessel visual={dailyVessel} />
                  </div>
                </CalculatorResult>
              )}

              <CalculatorResult title="Population Adequate Intake reference" icon={faDroplet} className="md:col-span-2">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="min-w-0 flex-1 basis-56">
                    {dailyDisplay ? <ResultValue value={dailyDisplay.value} unit={dailyDisplay.unit} /> : (
                      <p>Compare the groups below or select your sex to highlight a reference.</p>
                    )}
                    <p className="mt-2 text-sm">
                      The National Academies reference includes water from food and beverages.
                      It isn’t a target for drinking water alone. Needs vary with activity, weather, sweating and health.
                    </p>
                  </div>
                  {!survey && dailyVessel && <WaterVessel visual={dailyVessel} />}
                </div>
              </CalculatorResult>

              <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800 sm:p-6">
                <h2 className="mb-3 text-lg font-semibold">Population Guideline Comparison</h2>
                <table aria-label="National Academies adequate intakes for total water" className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className="py-2 font-semibold">Population</th>
                      <th scope="col" className="py-2 pl-2 text-right font-semibold">Total Water</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonRows.map((row) => (
                      <tr key={row.label} className="border-t border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300">
                        <th scope="row" className="py-2 text-left font-medium">{row.label}</th>
                        <td className="py-2 pl-2 text-right tabular-nums">{row.display.value} {row.display.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  Use these National Academies (2005) figures for comparison. Don’t add the figures together.
                  ICMR–NIN (2024) also gives general guidance of{" "}
                  {unitSystem === "imperial" ? "about 67.6 US fl oz/day" : "about 2 L/day"}{" "}
                  of drinking fluids for a generally healthy adult. These fluids already count toward total water.
                </p>
              </section>

              {/* Factors Affecting Hydration */}
              <motion.div
                initial={{ y: 20 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.6, delay: 0.4 }}
                className="rounded-xl bg-white p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700"
              >
                <div className="text-center">
                  <h2 className="mb-4 text-lg font-semibold flex items-center justify-center gap-2">
                    <FontAwesomeIcon icon={faRunning} className="text-blue-600 dark:text-blue-400" size="lg" />
                    Factors Affecting Hydration
                  </h2>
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
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </div>
      )}

      <ResultAnnouncement key={String(!!dailyDisplay)} message={announcement} />

      <ShareButton
        kind="water-intake"
        result={dailyImage}
        scope={`${unitSystem}:${dailyRevision}`}
        className="mt-6"
      />

      {/* Educational explanation */}
      {survey && (
        <div className="mt-6">
          <ResultExplanation
            whatItMeans={
              <>
                The Australian survey found a median total water intake of 35.5 mL per kilogram of body weight per day.
                For the weight you entered, that works out to about {survey.ml} mL/day.
                Each unit is rounded separately. This comparison can’t set a personal drinking target.
              </>
            }
            whyItMatters={
              <>
                Water in meals counts too. If you’re comparing your usual intake with these figures,
                include food and beverages and consider how much you sweat on different days.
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

      {dailyResult.kind === "population" && dailyDisplay && (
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

      {/* Hyponatremia warning */}
      <div className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-900 ring-1 ring-inset ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900/40">
        <p>
          <strong>Do not overdrink.</strong> Drinking far more fluid than your
          body needs, especially during prolonged exercise, can cause
          exercise-associated hyponatremia (low blood sodium), which can be
          serious. Avoid forcing a fixed volume. Follow any prescribed fluid limits.
        </p>
      </div>

      {/* Calculator Next Step */}
      <CalculatorNextStep calculatorId="water-intake" />
    </div>
  </MotionConfig>);
}
