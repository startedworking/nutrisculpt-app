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
  reviewSweatAssessment,
  publicExerciseMeasurements,
  workoutRecoveryContext,
  reviewShortRecovery,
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
assert.equal(weightBasedDailyReference(70).litersPerDay, 2.5);
assert.equal(weightBasedDailyReference(50).mlPerDay, 1775);
assert.equal(weightBasedDailyReference(100).mlPerDay, 3550);
assert.equal(weightBasedDailyReference(null), null);
assert.equal(weightBasedDailyReference(0), null);
assert.equal(weightBasedDailyReference(-5), null);
assert.equal(weightBasedDailyReference(NaN), null);
assert.equal(weightBasedDailyReference(Infinity), null);

const u70 = weightBasedDailyReferenceUnits(70);
assert.equal(u70.liters, 2.5);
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
assert.equal(ex1.bodyMassChangePct, (-1 / 75) * 100);
assert.equal(ex1.remainingDeficitL, 1);
assert.equal(ex1.sweatLossL, 1.5);
assert.equal(ex1.sweatRateLph, 1.5);
assert.equal(ex1.hasDuration, true);
assert.equal(ex1.rapidRehydration, null);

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
assert.equal(ex3.bodyMassChangePct, (1 / 70) * 100);
assert.equal(ex3.sweatLossL, 0);
assert.equal(ex3.sweatRateLph, 0);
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
// R1A-01 and R1A-04. Missing measurements never stand in for measured zero.
const session = { preWeightKg: 70, postWeightKg: 69, durationMinutes: 30 };
const measure = (inputs) => exerciseHydrationCalculation({ ...session, ...inputs });
for (const partial of [{}, { fluidConsumedL: 0 }, { urinePassedL: 0 }, { fluidConsumedL: 0.5, urinePassedL: null }]) {
  const result = measure(partial);
  assert.equal(result.bodyMassChangeKg, -1);
  assert.equal(result.sweatLossL, null);
  assert.equal(result.sweatRateLph, null);
  assert.equal(result.rapidRehydration, null);
}
const zeros = { fluidConsumedL: 0, urinePassedL: 0 };
assert.equal(measure(zeros).sweatRateLph, 2);
assert.equal(measure({ ...zeros, fluidConsumedL: 0.5 }).sweatRateLph, 3);
assert.equal(measure({ ...zeros, postWeightKg: 70 }).sweatRateLph, 0);
assert.equal(measure({ preWeightKg: 70.1, postWeightKg: 70, fluidConsumedL: 0, urinePassedL: 0.1 }).sweatLossL, 0);
assert.equal(measure({ postWeightKg: 71 }).bodyMassChangeKg, 1);
const noTime = measure({ ...zeros, durationMinutes: undefined });
assert.equal(noTime.hasDuration, false);
assert.equal(noTime.sweatLossL, 1);
assert.equal(noTime.sweatRateLph, null);
assert.equal(measure({ ...zeros, durationMinutes: null }).sweatRateLph, null);

for (const suspect of [
  { preWeightKg: 75, postWeightKg: 7.5, durationMinutes: 60 },
  { preWeightKg: 75, postWeightKg: 7.5, ...zeros },
  { preWeightKg: 165, postWeightKg: 74 },
  { preWeightKg: 75, postWeightKg: 163 },
  { postWeightKg: 75, fluidConsumedL: 2, urinePassedL: 0 },
  { postWeightKg: 71, fluidConsumedL: 0 },
  { ...zeros, urinePassedL: 1.5 },
  { ...zeros, urinePassedL: 1.0001 },
  { ...zeros, urinePassedL: -0.5 },
  { ...zeros, fluidConsumedL: -0.5 },
  { fluidConsumedL: -1 },
  { urinePassedL: -1 },
  { preWeightKg: 0 },
  { postWeightKg: 0 },
  { durationMinutes: 0 },
  { durationMinutes: 0.5 },
]) assert.equal(measure(suspect), null);
for (const key of Object.keys({ ...session, ...zeros })) {
  for (const value of [-1, Infinity, -Infinity, NaN, "0"]) {
    assert.equal(measure({ ...zeros, [key]: value }), null, key);
  }
}
assert.equal(measure({ ...zeros, fluidConsumedL: Number.MAX_VALUE }), null);

// R1A-14. No intermediate display value feeds a second calculation.
const imperial = measure({
  preWeightKg: lbToKgHydration(165),
  postWeightKg: lbToKgHydration(163),
  fluidConsumedL: flOzToLiterHydration(16.9),
  urinePassedL: 0,
});
const metric = measure({
  preWeightKg: 74.84274105,
  postWeightKg: 73.93555631,
  fluidConsumedL: 0.49979264960625,
  urinePassedL: 0,
});
for (const result of [metric, imperial]) {
  assert.ok(Math.abs(result.remainingDeficitL - 0.90718474) < 1e-12);
  assert.ok(Math.abs(result.sweatLossL - 1.40697738960625) < 1e-12);
  assert.ok(Math.abs(result.sweatRateLph - 2.8139547792125) < 1e-12);
  assert.equal(fluidVolumeDisplay(result.remainingDeficitL, "imperial").value, "30.7");
  assert.equal(fluidVolumeDisplay(result.sweatLossL, "imperial").value, "47.6");
  assert.equal(fluidRateDisplay(result.sweatRateLph, "metric").value, "2.81");
  assert.equal(fluidRateDisplay(result.sweatRateLph, "imperial").value, "95.2");
  assert.equal(result.rapidRehydration, null);
}
// R1-D2. Test the proposed scope separately from both raw NATA arithmetic
// and the public allowlist. All quantities below are synthetic.
const confirmed = { ...session, ...zeros, eligibleAdult: true, hasRestriction: false, protocolConfirmed: true };
const assess = (overrides) => reviewSweatAssessment({ ...confirmed, ...overrides });
for (const [overrides, loss, rate] of [
  [{}, 1, 2],
  [{ preWeightKg: 80, postWeightKg: 78.401, durationMinutes: 60 }, 1.599, 1.599],
  [{ postWeightKg: 69.9, durationMinutes: 60, fluidConsumedL: 0.4 }, 0.5, 0.5],
  [{ postWeightKg: 69.8, durationMinutes: 60, fluidConsumedL: 2.8 }, 3, 3],
  [{ fluidConsumedL: 0.5 }, 1.5, 3],
  [{ durationMinutes: 120 }, 1, 0.5],
  [{ preWeightKg: 75, postWeightKg: 74, fluidConsumedL: 0.5, urinePassedL: 0.1, durationMinutes: 60 }, 1.4, 1.4],
  [{ preWeightKg: lbToKgHydration(165), postWeightKg: lbToKgHydration(163),
    fluidConsumedL: flOzToLiterHydration(16.9) }, 1.40697738960625, 2.8139547792125],
]) {
  const { status, estimate } = assess(overrides);
  assert.equal(status, "complete");
  assert.ok(Math.abs(estimate.sweatLossL - loss) < 1e-12);
  assert.ok(Math.abs(estimate.sweatRateLph - rate) < 1e-12);
  const visible = publicExerciseMeasurements({ ...confirmed, ...overrides });
  assert.deepStrictEqual(Object.keys(visible).sort(), ["bodyMassChangeKg", "bodyMassChangePct", "bodyMassLossPct", "status"]);
  assert.equal(visible.bodyMassLossPct, -visible.bodyMassChangePct);
}
assert.equal(assess({}).measurements.bodyMassLossPct, 100 / 70);
for (const [status, overrides] of [
  ["missing-fluid", { fluidConsumedL: null }], ["missing-fluid", { urinePassedL: undefined }],
  ["missing-duration", { durationMinutes: null }],
  ["duration", { durationMinutes: 29.9 }], ["duration", { durationMinutes: 120.1 }],
  ["invalid", { durationMinutes: 0 }], ["invalid", { durationMinutes: Infinity }],
  ["invalid", { preWeightKg: 75, postWeightKg: 7.5 }], ["invalid", { postWeightKg: 154 }],
  ["invalid", { fluidConsumedL: -1 }], ["invalid", { fluidConsumedL: NaN }],
  ["invalid", { urinePassedL: 1.1 }], ["invalid", { postWeightKg: 70.5 }],
  ["gain", { postWeightKg: 70.5, fluidConsumedL: 1 }],
  ["population", { eligibleAdult: undefined }], ["population", { eligibleAdult: false }],
  ["population", { hasRestriction: true }], ["population", { hasRestriction: undefined }],
  ["protocol", { protocolConfirmed: false }], ["protocol", { protocolConfirmed: "true" }],
  ["review", { postWeightKg: 70 }], ["review", { fluidConsumedL: 0.51 }],
  ["review", { postWeightKg: 69.9 }], ["review", { fluidConsumedL: 50, urinePassedL: 50 }],
  ["review", { preWeightKg: 100, postWeightKg: 98, durationMinutes: 60 }],
  ["review", { preWeightKg: 80, postWeightKg: 78.4, durationMinutes: 60 }],
  ["review", { preWeightKg: 80, postWeightKg: 78.399, durationMinutes: 60 }],
  ["review", { postWeightKg: 69.9, durationMinutes: 60, fluidConsumedL: 0.39999 }],
  ["review", { postWeightKg: 69.8, durationMinutes: 60, fluidConsumedL: 2.80001 }],
]) {
  const result = assess(overrides);
  assert.equal(result.status, status, JSON.stringify(overrides));
  assert.equal(result.estimate, null);
  if (status === "invalid") assert.equal(publicExerciseMeasurements({ ...confirmed, ...overrides }), null);
  if (status === "gain") assert.equal(result.measurements.bodyMassLossPct, 0);
}

// R1-D2.1. The public projection can never return the internal range.
const workout = {
  intensity: "moderate", environment: "moderate", durationMinutes: 60, recoveryWindow: "short",
  eligibleAdult: true, hasRestriction: false, protocolConfirmed: true, hydratedStart: true,
  hoursUntilNextWorkout: 3, preWeightKg: 75, postWeightKg: 74,
};
const recovery = changes => reviewShortRecovery({ ...workout, ...changes });
const expected = { remainingDeficitL: 1, minL: 1.25, maxL: 1.5 };
assert.deepStrictEqual(recovery({}), expected);
assert.deepStrictEqual(recovery({ hoursUntilNextWorkout: 2, durationMinutes: 30 }), expected);
assert.deepStrictEqual(recovery({ hoursUntilNextWorkout: 3.99, durationMinutes: 120 }), expected);
const imperialRecovery = recovery({ preWeightKg: lbToKgHydration(165), postWeightKg: lbToKgHydration(163) });
assert.ok(Math.abs(imperialRecovery.remainingDeficitL - 0.90718474) < 1e-12);
assert.ok(Math.abs(imperialRecovery.minL - 1.133980925) < 1e-12);
assert.ok(Math.abs(imperialRecovery.maxL - 1.36077711) < 1e-12);
assert.deepStrictEqual(Object.keys(workoutRecoveryContext(workout)).sort(), ["measurements", "status"]);
assert.deepStrictEqual(Object.keys(workoutRecoveryContext(workout).measurements).sort(),
  ["bodyMassChangeKg", "bodyMassChangePct", "bodyMassLossPct"]);
for (const [status, changes] of [
  ["unmeasured", { preWeightKg: null, postWeightKg: undefined }],
  ["partial", { preWeightKg: null }], ["partial", { postWeightKg: undefined }],
  ["invalid", { postWeightKg: 7.5 }], ["invalid", { postWeightKg: 165 }],
  ["invalid", { preWeightKg: Infinity }], ["invalid", { postWeightKg: NaN }],
  ["invalid", { postWeightKg: -1 }], ["invalid", { incompleteNumber: true }],
  ["invalid", { durationMinutes: 0 }], ["invalid", { durationMinutes: Infinity }],
  ["context", { durationMinutes: null }], ["context", { environment: "" }],
  ["context", { intensity: "unknown" }], ["context", { recoveryWindow: null }],
  ["stable", { postWeightKg: 75 }], ["gain", { postWeightKg: 75.5 }],
  ["review", { preWeightKg: 80, postWeightKg: 78.4 }], ["invalid", { postWeightKg: 50 }], ["review", { postWeightKg: 60 }],
  ["review", { postWeightKg: 82 }], ["review", { preWeightKg: 180, postWeightKg: 177, durationMinutes: 30 }],
  ["restricted", { hasRestriction: true }], ["restricted", { hasRestriction: undefined }],
  ["unconfirmed", { eligibleAdult: false }], ["unconfirmed", { eligibleAdult: "true" }],
  ["unconfirmed", { protocolConfirmed: false }], ["unconfirmed", { protocolConfirmed: undefined }],
]) {
  const result = workoutRecoveryContext({ ...workout, ...changes });
  assert.equal(result.status, status, JSON.stringify(changes));
  if (status !== "stable" && status !== "gain") assert.equal(result.measurements, null);
  assert.equal(recovery(changes), null);
}
for (const changes of [
  { recoveryWindow: "normal" }, { durationMinutes: 29 }, { durationMinutes: 121 },
  { environment: "hot-humid" }, { environment: "cool" }, { intensity: "vigorous" }, { intensity: "light" },
  { hoursUntilNextWorkout: 1.99 }, { hoursUntilNextWorkout: 4 }, { hoursUntilNextWorkout: undefined },
  { hydratedStart: false }, { hydratedStart: undefined },
]) assert.equal(recovery(changes), null);

for (const format of [fluidVolumeDisplay, fluidRateDisplay]) {
  assert.equal(format(-0.001, "metric"), null);
  assert.equal(format(0, "metric").value, "0");
  assert.equal(format(0.001, "metric").value, "<0.01");
  assert.equal(format(1, "invalid"), null);
  assert.equal(format(Number.MAX_VALUE, "imperial"), null);
}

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
// Keep the raw 92 lb conversion through every display calculation.
assert.equal(round(weightBasedDailyLiters(lbToKgHydration(92)), 3), 1.481);

const daily70 = dailyWaterDisplay(weightBasedDailyLiters(70), "metric");
assert.equal(daily70.value, "2.5");
assert.equal(daily70.liters, 2.485);
assert.equal(daily70.ml, 2485);
assert.equal(daily70.cups, 10.5);
assert.equal(daily70.flOz, 84);
assert.notEqual(daily70.flOz, round(literToFlOzHydration(Number(daily70.value)), 1));
for (const [kg, metric, imperial] of [
  [20, "0.7", "24.0"], [70, "2.5", "84.0"], [92, "3.3", "110.4"],
  [100, "3.6", "120.0"], [lbToKgHydration(92), "1.5", "50.1"],
]) {
  const raw = weightBasedDailyLiters(kg);
  for (const [unit, expected] of [["metric", metric], ["imperial", imperial]]) {
    const shown = dailyWaterDisplay(raw, unit);
    assert.equal(shown.value, expected);
    assert.equal(shown.liters, raw);
    assert.equal(shown.ml, Math.round(kg * 35.5));
  }
}
assert.equal(dailyWaterDisplay(2.485, "metric").unit, "L/day");
assert.equal(dailyWaterDisplay(2.485, "imperial").value, "84.0");
assert.equal(dailyWaterDisplay(2.485, "imperial").unit, "US fl oz/day");
assert.equal(dailyWaterDisplay(3.266, "imperial").value, "110.4");
assert.equal(dailyWaterDisplay(weightBasedDailyLiters(lbToKgHydration(92)), "imperial").value, "50.1");
assert.equal(dailyWaterDisplay(3.55, "metric").value, "3.6");
assert.equal(dailyWaterDisplay(3.55, "imperial").value, "120.0");
// Life-stage population references in both unit systems:
assert.equal(dailyWaterDisplay(3.0, "metric").value, "3.0");
assert.equal(dailyWaterDisplay(3.0, "imperial").value, "101.4");
assert.equal(dailyWaterDisplay(3.8, "metric").value, "3.8");
assert.equal(dailyWaterDisplay(3.8, "imperial").value, "128.5");
assert.equal(dailyWaterDisplay(null, "metric"), null);
assert.equal(dailyWaterDisplay(0, "imperial"), null);
assert.equal(dailyWaterDisplay(Number.MAX_VALUE, "metric"), null);
assert.equal(dailyWaterDisplay(3, "invalid"), null);
assert.equal(weightBasedDailyReferenceUnits(Number.MAX_VALUE), null);

// Display formatters:
assert.equal(formatLiters(2.485), "2.5");
assert.equal(formatLiters(3.55), "3.6");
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

console.info("PASS: test-hydration-helpers.mjs");

function round(value, digits = 1) {
  const p = Math.pow(10, digits);
  return Math.round(value * p) / p;
}
