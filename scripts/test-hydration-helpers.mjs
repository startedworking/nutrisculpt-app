import assert from "node:assert";
import {
  weightBasedDailyReference,
  weightBasedDailyReferenceUnits,
  weightBasedDailyLiters,
  dailyWaterDisplay,
  formatLiters,
  formatWeightInput,
  formatFluidInput,
  fluidVolumeDisplay,
  fluidRateDisplay,
  massChangeDisplay,
  exerciseHydrationCalculation,
  waterReferenceFor,
  lifeStageWaterReference,
  ADULT_WATER_AI,
  waterUnits,
  lbToKgHydration,
  kgToLbHydration,
  flOzToLiterHydration,
  literToFlOzHydration,
  parseFiniteNumber,
} from "../lib/calculators.mjs";

assert.equal(weightBasedDailyReference(70).mlPerDay, 2485);
assert.equal(weightBasedDailyReference(70).litersPerDay, 2.49);
assert.equal(weightBasedDailyReference(50).mlPerDay, 1775);
assert.equal(weightBasedDailyReference(100).mlPerDay, 3550);
assert.equal(weightBasedDailyReference(null), null);
assert.equal(weightBasedDailyReference(0), null);
assert.equal(weightBasedDailyReference(-5), null);
assert.equal(weightBasedDailyReference(NaN), null);
assert.equal(weightBasedDailyReference(Infinity), null);

const u70 = weightBasedDailyReferenceUnits(70);
assert.equal(u70.liters, 2.49);
assert.equal(u70.ml, 2485);
assert.equal(u70.oz, round(2.485 * (33.814), 0));
assert.equal(u70.cups, round(2.485 * (4.227), 1));
assert.equal(weightBasedDailyReferenceUnits(null), null);
assert.equal(weightBasedDailyReferenceUnits(0), null);

assert.equal(waterReferenceFor({ sex: "male", pregnant: false, breastfeeding: false }).total, ADULT_WATER_AI.male);
assert.equal(waterReferenceFor({ sex: "female", pregnant: false, breastfeeding: false }).total, ADULT_WATER_AI.female);
assert.equal(waterReferenceFor({ sex: "female", pregnant: true, breastfeeding: false }).total, ADULT_WATER_AI.pregnancy);
assert.equal(waterReferenceFor({ sex: "female", pregnant: false, breastfeeding: true }).total, ADULT_WATER_AI.lactation);
assert.equal(waterReferenceFor({ sex: "", pregnant: false, breastfeeding: false }), null);
assert.equal(waterReferenceFor({ sex: "other", pregnant: false, breastfeeding: false }), null);
assert.equal(waterReferenceFor({ sex: "female", pregnant: true, breastfeeding: true }), null);

// Life-stage population references (pregnancy/breastfeeding need no weight):
const pregRef = lifeStageWaterReference("pregnant");
assert.equal(pregRef.basis, "pregnancy");
assert.equal(pregRef.liters, 3.0);
assert.equal(pregRef.liters, ADULT_WATER_AI.pregnancy);
const bfeedRef = lifeStageWaterReference("breastfeeding");
assert.equal(bfeedRef.basis, "lactation");
assert.equal(bfeedRef.liters, 3.8);
assert.equal(bfeedRef.liters, ADULT_WATER_AI.lactation);
// No combined numerical recommendation; neither/unselected defer to the
// weight-based reference and return no population reference here.
assert.equal(lifeStageWaterReference("both"), null);
assert.equal(lifeStageWaterReference("neither"), null);
assert.equal(lifeStageWaterReference(""), null);
assert.equal(lifeStageWaterReference(undefined), null);
// The two population references are never summed by the helper surface.
assert.notEqual(lifeStageWaterReference("pregnant").liters + lifeStageWaterReference("breastfeeding").liters, lifeStageWaterReference("both"));

assert.equal(waterUnits(3.7).liters, 3.7);
assert.equal(waterUnits(3.7).ml, 3700);
assert.equal(waterUnits(null), null);
assert.equal(waterUnits(NaN), null);
assert.equal(waterUnits(0), null);
assert.equal(waterUnits(-1), null);

// Exercise hydration: sweat loss, sweat rate, deficit, recovery.
// Normal example from the specification:
const ex1 = exerciseHydrationCalculation({
  preWeightKg: 75,
  postWeightKg: 74,
  fluidConsumedL: 0.5,
  urinePassedL: 0,
  durationMinutes: 60,
});
assert.equal(ex1.bodyMassChangeKg, -1);
assert.equal(ex1.bodyMassChangePct, -1.33);
assert.equal(ex1.remainingDeficitL, 1);
assert.equal(ex1.sweatLossL, 1.5);
assert.equal(ex1.sweatRateLph, 1.5);
assert.equal(ex1.measurementWarning, null);
assert.equal(ex1.hasDuration, true);
assert.deepEqual(ex1.rapidRehydration, { lower: 1.25, upper: 1.5 });

// No positive deficit (post >= pre):
const ex2 = exerciseHydrationCalculation({
  preWeightKg: 70,
  postWeightKg: 70,
  fluidConsumedL: 0.5,
  urinePassedL: 0,
  durationMinutes: 60,
});
assert.equal(ex2.bodyMassChangeKg, 0);
assert.equal(ex2.bodyMassChangePct, 0);
assert.equal(ex2.remainingDeficitL, 0);
assert.equal(ex2.rapidRehydration, null);

// Weight gain:
const ex3 = exerciseHydrationCalculation({
  preWeightKg: 70,
  postWeightKg: 71,
  fluidConsumedL: 1,
  urinePassedL: 0,
  durationMinutes: 60,
});
assert.equal(ex3.bodyMassChangeKg, 1);
assert.equal(ex3.bodyMassChangePct, 1.43);
assert.equal(ex3.remainingDeficitL, 0);
assert.equal(ex3.rapidRehydration, null);

// Missing fluid/urine measurements:
const ex4 = exerciseHydrationCalculation({
  preWeightKg: 75,
  postWeightKg: 74,
  fluidConsumedL: null,
  urinePassedL: null,
  durationMinutes: 60,
});
assert.equal(ex4.bodyMassChangeKg, -1);
assert.equal(ex4.remainingDeficitL, 1);
assert.equal(ex4.sweatLossL, null);
assert.equal(ex4.sweatRateLph, null);
assert.equal(ex4.measurementWarning, "Sweat loss requires both fluid consumed and urine passed measurements.");

// Negative sweat loss (inconsistent):
const ex5 = exerciseHydrationCalculation({
  preWeightKg: 70,
  postWeightKg: 75,
  fluidConsumedL: 2,
  urinePassedL: 0,
  durationMinutes: 60,
});
assert.equal(ex5.sweatLossL, -3);
assert.equal(ex5.measurementWarning, "Estimated sweat loss is negative; please check your measurements.");

// Invalid duration (zero, missing):
const ex6 = exerciseHydrationCalculation({
  preWeightKg: 75,
  postWeightKg: 74,
  fluidConsumedL: 0.5,
  urinePassedL: 0,
  durationMinutes: 0,
});
assert.equal(ex6.sweatRateLph, null);
assert.equal(ex6.hasDuration, false);

// Missing weight inputs:
assert.equal(exerciseHydrationCalculation({ preWeightKg: null, postWeightKg: 74 }), null);
assert.equal(exerciseHydrationCalculation({ preWeightKg: 75, postWeightKg: null }), null);
assert.equal(exerciseHydrationCalculation({}), null);

// Unit conversions (exact definitions: 1 lb = 0.45359237 kg,
// 1 US fl oz = 29.5735295625 mL):
assert.equal(round(lbToKgHydration(154), 2), round(154 * 0.45359237, 2));
assert.equal(round(kgToLbHydration(70), 1), 154.3);
assert.equal(round(flOzToLiterHydration(16.9), 3), round((16.9 * 29.5735295625) / 1000, 3));
assert.equal(round(literToFlOzHydration(2.485), 1), 84.0);

// Canonical daily litres (unrounded) and the expected display table:
assert.equal(weightBasedDailyLiters(70), 2.485);
assert.equal(weightBasedDailyLiters(92), 3.266);
assert.equal(weightBasedDailyLiters(100), 3.55);
assert.equal(weightBasedDailyLiters(null), null);
assert.equal(weightBasedDailyLiters(0), null);
assert.equal(weightBasedDailyLiters(-1), null);
// 92 lb → 41.7304... kg → 1.48143... L → 1.481 L/day display.
assert.equal(round(weightBasedDailyLiters(lbToKgHydration(92)), 3), 1.481);

assert.equal(dailyWaterDisplay(2.485, "metric").value, "2.485");
assert.equal(dailyWaterDisplay(2.485, "metric").unit, "L/day");
assert.equal(dailyWaterDisplay(2.485, "imperial").value, "84.0");
assert.equal(dailyWaterDisplay(2.485, "imperial").unit, "US fl oz/day");
assert.equal(dailyWaterDisplay(3.266, "imperial").value, "110.4");
assert.equal(dailyWaterDisplay(weightBasedDailyLiters(lbToKgHydration(92)), "imperial").value, "50.1");
assert.equal(dailyWaterDisplay(3.55, "metric").value, "3.55");
assert.equal(dailyWaterDisplay(3.55, "imperial").value, "120.0");
// Life-stage population references in both unit systems:
assert.equal(dailyWaterDisplay(3.0, "metric").value, "3.0");
assert.equal(dailyWaterDisplay(3.0, "imperial").value, "101.4");
assert.equal(dailyWaterDisplay(3.8, "metric").value, "3.8");
assert.equal(dailyWaterDisplay(3.8, "imperial").value, "128.5");
assert.equal(dailyWaterDisplay(null, "metric"), null);
assert.equal(dailyWaterDisplay(0, "imperial"), null);

// Display formatters:
assert.equal(formatLiters(2.485), "2.485");
assert.equal(formatLiters(3.55), "3.55");
assert.equal(formatLiters(3.0), "3.0");
assert.equal(formatWeightInput(70, "metric"), "70");
assert.equal(formatWeightInput(70, "imperial"), "154.3");
assert.equal(formatWeightInput(null, "imperial"), "");
assert.equal(formatFluidInput(0.5, "metric"), "500");
assert.equal(formatFluidInput(0.5, "imperial"), "16.9");
assert.equal(formatFluidInput(null, "metric"), "");
assert.deepEqual(fluidVolumeDisplay(1, "metric"), { value: "1", unit: "L" });
assert.deepEqual(fluidVolumeDisplay(1, "imperial"), { value: "33.8", unit: "US fl oz" });
assert.deepEqual(fluidRateDisplay(1.5, "metric"), { value: "1.5", unit: "L/hour" });
assert.deepEqual(fluidRateDisplay(1.5, "imperial"), { value: "50.7", unit: "US fl oz/hour" });
assert.deepEqual(massChangeDisplay(-1, "metric"), { value: -1, unit: "kg" });
assert.deepEqual(massChangeDisplay(-1, "imperial"), { value: -2.2, unit: "lb" });

// parseFiniteNumber:
assert.equal(parseFiniteNumber("70"), 70);
assert.equal(parseFiniteNumber(""), null);
assert.equal(parseFiniteNumber(null), null);
assert.equal(parseFiniteNumber("abc"), null);
assert.equal(parseFiniteNumber("7.5"), 7.5);

console.log("PASS: test-hydration-helpers.mjs");

function round(value, digits = 1) {
  const p = Math.pow(10, digits);
  return Math.round(value * p) / p;
}
