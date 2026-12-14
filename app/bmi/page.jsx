"use client";

import Gauge from "@/components/pages/bmi/Gauge";
import InputField from "@/components/atoms/InputField";
import React, { useMemo, useState } from "react";
import { faWeightScale } from "@fortawesome/free-solid-svg-icons";
import BMICategories, { bmiCategoryStyles } from "@/components/pages/bmi/BMICategories";
import UnitToggle from "@/components/pages/bmi/UnitToggle";
import ShareButton from "@/components/atoms/ShareButton";
import ResultExplanation from "@/components/atoms/ResultExplanation";
import HealthDisclaimer from "@/components/atoms/HealthDisclaimer";
import { formatAdultBmi, speakBmi } from "@/lib/bmi-display.mjs";
import { bmiImageResult } from "@/lib/calculator-image-model.mjs";
import CalculatorNextStep from "@/components/atoms/CalculatorNextStep";
import { CalculatorResult, ResultAnnouncement, ResultMetric, ResultValue } from "@/components/atoms/CalculatorResult";
import {
  calculateBMI,
  classifyBMI,
  bmiHealthyRange,
  parseFiniteNumber,
} from "@/lib/calculators";

// Utility functions
const round = (value, digits = 1) => {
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

export default function BmiCalculator() {
  const [unitSystem, setUnitSystem] = useState("metric");
  // No calculation-affecting defaults: every input starts blank/unselected.
  // Age is not part of the BMI formula; adult eligibility is confirmed via
  // an explicit checkbox rather than a numerical age field.
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(false);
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

  // Calculate BMI only when both measurements are valid.
  const bmi = useMemo(() => {
    if (weight.kg == null || height.cm == null) return null;
    return calculateBMI(weight.kg, height.cm);
  }, [weight.kg, height.cm]);

  const isAdult = eligibilityConfirmed;

  const classification = useMemo(() => {
    if (bmi == null) return { label: "—", color: "text-gray-500" };
    return classifyBMI(bmi, isAdult);
  }, [bmi, isAdult]);
  const { label, category, obesityClass } = classification;
  const healthyRange = useMemo(() => {
    if (height.cm == null) return null;
    return bmiHealthyRange(height.cm);
  }, [height.cm]);
  const weightUnit = unitSystem === "metric" ? "kg" : "lb";
  const unitLabel = unitSystem === "metric" ? "kg" : "lbs";
  const hasAdultResult = isAdult && bmi !== null;
  const displayedBmi = hasAdultResult ? formatAdultBmi(bmi) : null;
  const referenceRange = healthyRange ? `${healthyRange.min[weightUnit]}–${healthyRange.max[weightUnit]}` : null;

  const imageResult = useMemo(() => bmiImageResult(bmi, isAdult), [bmi, isAdult]);

  const displayValue = (v) => (v == null ? "" : v);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 [overflow-wrap:anywhere] sm:px-6 lg:px-8">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Body Mass Index Calculator
        </h1>
          <p className="mt-3 text-gray-600 dark:text-gray-300">
            Calculate your BMI and see the adult screening category.
          </p>
          <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
            Enter your own data for personalized results
          </p>
      </div>

      {/* Input Form */}
      <div className="rounded-xl bg-white p-4 sm:p-6 shadow-lg ring-1 ring-gray-100 dark:bg-gray-800 dark:ring-gray-700">
        {/* Unit System Selector */}
        <div className="mb-6 flex justify-center">
          <UnitToggle unitSystem={unitSystem} onUnitChange={setUnitSystem} />
        </div>

        {/* Input Fields */}
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-1 md:grid-cols-2">
          {unitSystem === "metric" ? (
            <>
              <InputField
                label="Weight (kg)"
                value={displayValue(weight.kg)}
                onChange={(value) => handleWeightChange(value, "kg")}
                type="number"
                placeholder="70"
                min="1"
              />
              <InputField
                label="Height (cm)"
                value={displayValue(height.cm)}
                onChange={(value) => handleHeightChange(value, "cm")}
                type="number"
                placeholder="170"
                min="1"
              />
            </>
          ) : (
            <>
              <InputField
                label="Weight (lb)"
                value={displayValue(weight.lb)}
                onChange={(value) => handleWeightChange(value, "lb")}
                type="number"
                placeholder="154"
                min="1"
              />
              <fieldset className="min-w-0">
                <legend className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Height
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  <InputField
                    label="Feet"
                    value={displayValue(height.ft)}
                    onChange={(value) => handleHeightChange(value, "ft")}
                    type="number"
                    placeholder="Feet"
                    min="1"
                  />
                  <InputField
                    label="Inches"
                    value={displayValue(height.in)}
                    onChange={(value) => handleHeightChange(value, "in")}
                    type="number"
                    placeholder="Inches"
                    min="0"
                    max="11"
                  />
                </div>
              </fieldset>
            </>
          )}

          {/* Adult eligibility confirmation */}
          <div className="flex items-start gap-3 mt-4">
            <input
              id="bmi-eligibility"
              type="checkbox"
              checked={eligibilityConfirmed}
              onChange={(e) => setEligibilityConfirmed(e.target.checked)}
              className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              aria-required="true"
            />
            <label
              htmlFor="bmi-eligibility"
              className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer select-none"
            >
              I am 20 years of age or older.
            </label>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              This calculator uses adult BMI reference categories and is intended
              for people aged 20 years and above.
            </p>
          </div>
        </div>

        <div className="mt-6">
          <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-900 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:ring-blue-900/40">
            <p>
              BMI is a screening measure for adults (age 20 and older) and does
              not diagnose body fatness or health. It may not be accurate for
              athletes, older adults, or pregnant women. BMI categories for
              children and teenagers are age- and sex-specific. Consult a
              healthcare professional for personalized advice.
            </p>
          </div>
        </div>
      </div>

      {/* Results Section */}
      <div className="mt-6 sm:mt-8 grid gap-4 sm:gap-6 md:grid-cols-2 md:items-start">
        {/* BMI Result */}
        <CalculatorResult title="Your BMI Result" icon={faWeightScale} delay={null}>
          <ResultAnnouncement message={hasAdultResult ? `BMI ${speakBmi(displayedBmi)} kilograms per square metre. ${obesityClass?.label ?? label}.` : ""} />
          {isAdult ? (
            <>
              {hasAdultResult ? (
                <>
                  <ResultValue value={displayedBmi} unit="kg/m²" accessibleValue={speakBmi(displayedBmi)} />
                  <p className={`mt-2 font-semibold ${bmiCategoryStyles[category].text}`}>
                    {label}{obesityClass && <span className="ml-1 text-sm font-normal">({obesityClass.label})</span>}
                  </p>
                  <p className="mb-4 mt-1 text-sm text-slate-600 dark:text-slate-300">Adult screening estimate based on weight and height.</p>
                </>
              ) : (
                <p className="my-4 text-sm text-slate-600 dark:text-slate-300">Enter your weight and height to see your adult BMI result.</p>
              )}
              {referenceRange && <ResultMetric title="Healthy weight range for your height">
                <ResultValue value={referenceRange} unit={unitLabel} compact />
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Rounded weight endpoints for adult BMI 18.5 to under 25.</p>
              </ResultMetric>}

              {/* Educational explanation */}
              {hasAdultResult && (
                <ResultExplanation
                  whatItMeans={
                    <>
                      Your BMI of{" "}
                      <span className="font-semibold">
                        {speakBmi(displayedBmi)}
                      </span>{" "}
                      places you in the{" "}
                      <span className="font-semibold">{label}</span>{" "}
                      {obesityClass && (
                        <>
                          <span className="text-xs font-normal ml-1 opacity-80">
                            ({obesityClass.label})
                          </span>
                        </>
                      )}
                      category. BMI is a simple, widely used screening tool
                      that relates body weight to height.
                    </>
                  }
                  whyItMatters={
                    <>
                      Maintaining a BMI within the{" "}
                      <span className="font-semibold">
                        18.5 to under 25
                      </span>{" "}
                      range is associated with lower risk of chronic diseases
                      such as heart disease, type 2 diabetes, and certain
                      cancers. Your healthy weight range for your height is{" "}
                      <span className="font-semibold">
                        {referenceRange} {unitLabel}
                      </span>.
                    </>
                  }
                  limitations={
                    <>
                      BMI is a screening tool and does not directly measure
                      body fat or distinguish between muscle and fat. It may
                      not be accurate for athletes, older adults, pregnant
                      women, or people with high muscle mass. Use it as one
                      piece of information, not a diagnosis. BMI categories
                      apply to adults only; children and teenagers use
                      age- and sex-specific percentile charts.
                    </>
                  }
                />
              )}

            </>
          ) : (
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900/50">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Please confirm that you are 20 years of age or older to see
                your adult BMI classification.
              </p>
            </div>
          )}
          <ShareButton kind="bmi" result={imageResult} scope={unitSystem} className="mt-4" />
        </CalculatorResult>

        {/* BMI Categories */}
        <section aria-labelledby="bmi-category-heading" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
          <h2 id="bmi-category-heading" className="mb-4 text-lg font-semibold">Adult BMI Categories</h2>
          {hasAdultResult && <div className="mb-4"><Gauge value={bmi} accessibleBmi={speakBmi(displayedBmi)} /></div>}
          <BMICategories />
        </section>
      </div>

      {/* Health Disclaimer */}
      <div className="mt-8">
        <HealthDisclaimer
          universalDisclaimer={
            <>
              The results provided are estimates based on general population
              formulas and the information you have entered. They are
              intended for general educational and fitness guidance, not as a
              substitute for professional medical advice. Individual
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
              BMI is a general screening measure and does not directly
              measure body fat or determine an individual&apos;s health status.
              Athletes, highly muscular individuals and people with different
              body compositions may need additional assessment.
            </>
          }
        />
      </div>

      {/* Calculator Next Step */}
      <CalculatorNextStep calculatorId="bmi" />

    </div>
  );
}
