"use client";

import { useCallback, useState } from "react";
import InputField from "./InputField";
import ReadableSelect from "./ReadableSelect";
import {
  displayFeetInches, feetInchesToCm, kgToLbExact, lbToKgExact, round, validEnergyAge,
} from "@/lib/calculators.mjs";

export function EnergyAge({ age, onChange }) {
  return (
    <div>
      <InputField label="Age" value={age ?? ""} onChange={onChange}
        placeholder="25" min="19" step="1" aria-describedby="energy-age-help"
        validationMessage={age != null && !validEnergyAge(age) ? "Enter an age of 19 to 120 in whole years." : ""} />
      <p id="energy-age-help" className="mt-1 text-xs text-gray-600 dark:text-gray-300">
        Enter whole years from 19 to 120.
      </p>
    </div>
  );
}

export function NutritionLifeStage({ value, onChange }) {
  return (
    <div className="mt-4">
      <label htmlFor="nutrition-stage" className="mb-2 block text-sm font-medium">
        Are you currently pregnant or breastfeeding?
      </label>
      <ReadableSelect id="nutrition-stage" value={value} onChange={(e) => onChange(e.target.value)}
        aria-describedby="nutrition-stage-help" autoComplete="off"
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-700">
        <option value="">Select an option</option>
        <option value="neither">Neither</option>
        <option value="pregnant">Pregnant</option>
        <option value="breastfeeding">Breastfeeding</option>
        <option value="both">Both pregnant and breastfeeding</option>
        <option value="not_sure">Not sure</option>
        <option value="prefer_not">Prefer not to answer</option>
      </ReadableSelect>
      <p id="nutrition-stage-help" className="mt-1 text-sm text-gray-600 dark:text-gray-300">
        Optional. General adult estimates require an answer of Neither. For other circumstances, ask a qualified dietitian for individual guidance.
      </p>
    </div>
  );
}

// An entered measurement keeps its original precision across unit changes.
export function displayMeasurement(measurement, unit) {
  const value = measurement[unit];
  if (!Number.isFinite(value)) return "";
  return measurement.entered === unit || !Number.isFinite(round(value, 1)) ? value : round(value, 1);
}

export function useBodyMeasurements() {
  const [weight, setWeight] = useState({ kg: null, lb: null });
  const [height, setHeight] = useState({ cm: null, ft: null, in: null });

  const changeWeight = useCallback((value, unit) => {
    if (value == null) setWeight({ kg: null, lb: null });
    else if (unit === "kg") setWeight({ kg: value, lb: kgToLbExact(value), entered: unit });
    else setWeight({ kg: lbToKgExact(value), lb: value, entered: unit });
  }, []);

  function changeHeight(value, unit) {
    if (unit === "cm") {
      if (value == null || value <= 0) {
        setHeight({ cm: value, ft: null, in: null });
        return;
      }
      const { ft, inches } = displayFeetInches(value);
      setHeight({ cm: value, ft, in: inches, entered: unit });
      return;
    }
    const { ft, in: inches } = { ...height, [unit]: value };
    const cm = ft > 0 ? feetInchesToCm(ft, inches) : null;
    setHeight({ cm, ft, in: inches });
  }

  return { weight, height, changeWeight, changeHeight };
}

export function EnergyMeasurements({ measurements, unitSystem, heightLabel = "Height (cm)" }) {
  const { weight, height, changeWeight, changeHeight } = measurements;
  const metric = unitSystem === "metric";
  const weightUnit = metric ? "kg" : "lb";
  const weightHelp = weight.kg != null && (weight.kg < 20 || weight.kg > 300)
    ? "Check the units. Enter 20–300 kg (about 44–661 lb)." : "";
  const heightHelp = height.cm != null && (height.cm < 50 || height.cm > 250)
    ? "Check the units. Enter 50–250 cm or the equivalent in feet and inches." : "";
  return (
    <div className="min-w-0 space-y-4">
      <InputField label={`Weight (${metric ? "kg" : "lbs"})`} min="1"
        value={displayMeasurement(weight, weightUnit)} onChange={(value) => changeWeight(value, weightUnit)}
        placeholder={metric ? "70" : "154"} validationMessage={weightHelp} />
      {metric ? (
        <InputField label={heightLabel} value={displayMeasurement(height, "cm")} min="1" placeholder="170"
          onChange={(value) => changeHeight(value, "cm")} validationMessage={heightHelp} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <InputField label="Height (ft)" value={height.ft ?? ""} placeholder="5" min="1" step="1"
            onChange={(value) => changeHeight(value, "ft")}
            validationMessage={height.ft != null && !Number.isInteger(height.ft) ? "Enter whole feet." : heightHelp} />
          <InputField label="Height (in)" value={height.in ?? ""} placeholder="7" min="0"
            onChange={(value) => changeHeight(value, "in")}
            validationMessage={height.in >= 12 ? "Enter inches from 0 to less than 12." : heightHelp} />
        </div>
      )}
      <p className="text-xs text-gray-600 dark:text-gray-300">
        {metric ? "Use kilograms and centimetres. For example, enter 160 cm for 1.6 m." : "Use pounds, whole feet and inches below 12. Enter 0 for zero inches."}
      </p>
    </div>
  );
}
