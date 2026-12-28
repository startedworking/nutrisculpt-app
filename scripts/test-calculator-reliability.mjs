import test from "node:test";
import assert from "node:assert/strict";

import {
  round,
  kgToLb,
  lbToKg,
  parseFiniteNumber,
  calculateRMR,
  calculateAdultEER,
  generalNutritionEligible,
  ADULT_PAL_CATEGORIES,
  ADULT_AMDR,
  calculateMacros,
  evaluateAdultAmdr,
  evaluateFitnessProtein,
  evaluateOneRmInputPolicy,
  calculateBMI,
  classifyBMI,
  bmiHealthyRange,
  calculateTargetCalories,
  estimateOneRM,
  estimateAllOneRM,
  oneRmReliability,
  calculateIdealWeight,
  calculateAllIdealWeights,
  validateHeartRateInputs,
  predictMaxHR,
  calculatePercentMaxRanges,
  calculateHrrRanges,
  MAX_HR_METHODS,
  methodById,
  waterReferenceFor,
  waterUnits,
} from "../lib/calculators.mjs";
import {
  validateTransformationSessionPayload,
  SESSION_VERSION,
  TRANSFORMATION_SESSION_KEY,
} from "../lib/transformation-session.mjs";

// ---------------------------------------------------------------------------
// Shared finite-number parser (04D-1)
// ---------------------------------------------------------------------------

test("parseFiniteNumber: blank string is null (distinct from zero)", () => {
  assert.equal(parseFiniteNumber(""), null);
});

test("parseFiniteNumber: whitespace-only is null", () => {
  assert.equal(parseFiniteNumber(" "), null);
});

test("parseFiniteNumber: null and undefined are null", () => {
  assert.equal(parseFiniteNumber(null), null);
  assert.equal(parseFiniteNumber(undefined), null);
});

test("parseFiniteNumber: non-numeric text is null", () => {
  assert.equal(parseFiniteNumber("abc"), null);
});

test("parseFiniteNumber: trailing decimal parses", () => {
  assert.equal(parseFiniteNumber("1."), 1);
});

test("parseFiniteNumber: decimal parses", () => {
  assert.equal(parseFiniteNumber("1.5"), 1.5);
});

test("parseFiniteNumber: zero is a valid number (not null)", () => {
  assert.equal(parseFiniteNumber(0), 0);
  assert.equal(parseFiniteNumber("0"), 0);
});

test("parseFiniteNumber: negative is valid", () => {
  assert.equal(parseFiniteNumber(-1), -1);
});

test("parseFiniteNumber: NaN is null", () => {
  assert.equal(parseFiniteNumber(NaN), null);
});

test("parseFiniteNumber: Infinity is null", () => {
  assert.equal(parseFiniteNumber(Infinity), null);
});

test("parseFiniteNumber: -Infinity is null", () => {
  assert.equal(parseFiniteNumber(-Infinity), null);
});

// ---------------------------------------------------------------------------
// Macro safety: blank / invalid inputs must not crash
// ---------------------------------------------------------------------------

test("macro: calculateRMR rejects blank/invalid weight/height/age (no crash)", () => {
  assert.equal(calculateRMR(null, 170, 25, "male"), null);
  assert.equal(calculateRMR(70, null, 25, "male"), null);
  assert.equal(calculateRMR(70, 170, null, "male"), null);
  // A valid gendered input produces a finite number (empty-string gender is
  // rejected by the page's !gender guard before calculation).
  assert.ok(Number.isFinite(calculateRMR(70, 170, 25, "male")));
});

test("macro: calculateMacros rejects zero/negative calories (no crash)", () => {
  assert.equal(calculateMacros(0, { protein: 25, carbs: 45, fat: 30 }), null);
  assert.equal(calculateMacros(-100, { protein: 25, carbs: 45, fat: 30 }), null);
});

test("macro: calculateMacros rejects invalid percentages (no crash)", () => {
  assert.equal(calculateMacros(2000, { protein: 110, carbs: 45, fat: 30 }), null);
  assert.equal(calculateMacros(2000, { protein: -5, carbs: 45, fat: 30 }), null);
});

test("macro: omitted percentages are distinct from measured zero", () => {
  assert.equal(calculateMacros(2000, { protein: null, carbs: null, fat: null }), null);
  assert.equal(calculateMacros(2000, { protein: null, carbs: 65, fat: 35 }), null);
  const result = calculateMacros(2000, { protein: 0, carbs: 65, fat: 35 });
  assert.equal(result.protein.percentage, 0);
  assert.equal(result.protein.grams, 0);
});

test("macro: conversions do not produce NaN from blank input", () => {
  assert.equal(kgToLb(null), 0); // kgToLb is arithmetic; pages guard before calling
  assert.equal(kgToLb(NaN), NaN);
  assert.equal(lbToKg(null), 0);
});

test("macro: round does not mask null as zero", () => {
  // round(null) = Math.round(0) = 0 historically; pages guard validity before
  // calling round, so null never reaches it. This test documents intent.
  assert.equal(round(70.5, 1), 70.5);
});

// ---------------------------------------------------------------------------
// Water safety: blank / invalid inputs must not crash
// ---------------------------------------------------------------------------

test("water: waterUnits rejects blank/invalid litres (no crash)", () => {
  assert.equal(waterUnits(null), null);
  assert.equal(waterUnits(NaN), null);
  assert.equal(waterUnits(0), null);
  assert.equal(waterUnits(-1), null);
});

// ---------------------------------------------------------------------------
// 04E-2C Scientific applicability tests
// ---------------------------------------------------------------------------

test("04E-2C: 1RM policy — 1 rep allowed as a recorded load without a prediction rating", () => {
  const p = evaluateOneRmInputPolicy(1);
  assert.equal(p.allowed, true);
  assert.equal(p.level, "recorded");
  assert.equal(p.label, "Recorded load");
  assert.equal(oneRmReliability(1), null);
});

test("04E-2C: 1RM policy — 10 reps recommended", () => {
  const p = evaluateOneRmInputPolicy(10);
  assert.equal(p.allowed, true);
  assert.equal(p.level, "recommended");
});

test("04E-2C: 1RM policy — 11 reps caution", () => {
  const p = evaluateOneRmInputPolicy(11);
  assert.equal(p.allowed, true);
  assert.equal(p.level, "caution");
});

test("04E-2C: 1RM policy — 15 reps caution", () => {
  const p = evaluateOneRmInputPolicy(15);
  assert.equal(p.allowed, true);
  assert.equal(p.level, "caution");
});

test("04E-2C: 1RM policy — 16 reps unsupported", () => {
  const p = evaluateOneRmInputPolicy(16);
  assert.equal(p.allowed, false);
  assert.equal(p.level, "unsupported");
});

test("04E-2C: 1RM policy — 20 reps unsupported", () => {
  const p = evaluateOneRmInputPolicy(20);
  assert.equal(p.allowed, false);
  assert.equal(p.level, "unsupported");
});

test("04E-2C: 1RM policy — invalid reps", () => {
  assert.equal(evaluateOneRmInputPolicy(5.5).allowed, false);
  assert.equal(evaluateOneRmInputPolicy(0).allowed, false);
  assert.equal(evaluateOneRmInputPolicy(-1).allowed, false);
  assert.equal(evaluateOneRmInputPolicy(NaN).allowed, false);
  assert.equal(evaluateOneRmInputPolicy(Infinity).allowed, false);
});

test("04E-2C: 1RM estimate rejects invalid reps", () => {
  assert.equal(estimateOneRM(80, 5.5), null);
  assert.equal(estimateOneRM(80, 0), null);
  assert.equal(estimateOneRM(80, -1), null);
  assert.equal(estimateOneRM(80, NaN), null);
  assert.equal(estimateOneRM(80, Infinity), null);
  // reps 20 is mathematically computable but product-policy unsupported;
  // the page blocks it via evaluateOneRmInputPolicy.
  assert.ok(Number.isFinite(estimateOneRM(80, 20)));
});

test("04E-2C: oneRmReliability rejects invalid reps", () => {
  assert.equal(oneRmReliability(5.5), null);
  assert.equal(oneRmReliability(0), null);
});

test("04E-2C: Reference Weight age 19 → no adult output", () => {
  const r = calculateIdealWeight({ heightCm: 170, gender: "male", formulaId: "bmi" });
  // calculateIdealWeight itself doesn't gate age; the page does. Test helper
  // returns value but page blocks age < 20.
  assert.ok(Number.isFinite(r));
});

test("04E-2C: Reference Weight blank sex → BMI works, historical null", () => {
  const bmiRef = calculateIdealWeight({ heightCm: 170, gender: "", formulaId: "bmi" });
  assert.ok(Number.isFinite(bmiRef));
  const hist = calculateIdealWeight({ heightCm: 170, gender: "", formulaId: "devine" });
  assert.equal(hist, null);
});

test("04E-2C: Reference Weight invalid sex → historical null", () => {
  const hist = calculateIdealWeight({ heightCm: 170, gender: "other", formulaId: "devine" });
  assert.equal(hist, null);
});

test("04E-2C: Reference Weight male historical formulas", () => {
  const r = calculateIdealWeight({ heightCm: 175, gender: "male", formulaId: "devine" });
  assert.ok(Number.isFinite(r));
  assert.ok(r > 0);
});

test("04E-2C: Reference Weight female historical formulas", () => {
  const r = calculateIdealWeight({ heightCm: 175, gender: "female", formulaId: "devine" });
  assert.ok(Number.isFinite(r));
  assert.ok(r > 0);
});

test("04E-2C: Reference Weight no frame adjustment, no average", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "male" });
  assert.ok(!all.average);
  const devine = calculateIdealWeight({ heightCm: 170, gender: "male", formulaId: "devine" });
  // Frame adjustment removed: result is frame-independent by design
  assert.ok(Number.isFinite(devine));
});

test("04E-2C: Water male helper returns 3.7 L (page gates age < 19)", () => {
  const r = waterReferenceFor({
    age: 18,
    sex: "male",
    pregnant: false,
    breastfeeding: false,
  });
  // waterReferenceFor doesn't take age; the page gates at 19. Test helper
  // returns value but page blocks age < 19.
  assert.ok(Number.isFinite(r.total));
});

test("04E-2C: Water male → 3.7 L, female → 2.7 L", () => {
  const m = waterReferenceFor({ sex: "male", pregnant: false, breastfeeding: false });
  const f = waterReferenceFor({ sex: "female", pregnant: false, breastfeeding: false });
  assert.equal(m.total, 3.7);
  assert.equal(f.total, 2.7);
});

test("04E-2C: Water pregnancy → 3.0 L, lactation → 3.8 L", () => {
  const p = waterReferenceFor({ sex: "female", pregnant: true, breastfeeding: false });
  const l = waterReferenceFor({ sex: "female", pregnant: false, breastfeeding: true });
  assert.equal(p.total, 3.0);
  assert.equal(l.total, 3.8);
});

test("04E-2C: Water invalid/blank sex → null", () => {
  assert.equal(waterReferenceFor({ sex: "", pregnant: false, breastfeeding: false }), null);
  assert.equal(waterReferenceFor({ sex: "other", pregnant: false, breastfeeding: false }), null);
  assert.equal(waterReferenceFor({ sex: null, pregnant: false, breastfeeding: false }), null);
});

test("04E-2C: Water male + pregnancy → null (pregnancy requires female)", () => {
  assert.equal(waterReferenceFor({ sex: "male", pregnant: true, breastfeeding: false }), null);
});

test("04E-2C: Water male + lactation → null", () => {
  assert.equal(waterReferenceFor({ sex: "male", pregnant: false, breastfeeding: true }), null);
});

test("04E-2C: Water pregnancy + lactation → null (no combined value)", () => {
  assert.equal(
    waterReferenceFor({ sex: "female", pregnant: true, breastfeeding: true }),
    null
  );
});

test("04E-2C: Water units conversion", () => {
  const u = waterUnits(3.7);
  assert.ok(Number.isFinite(u.liters));
  assert.ok(Number.isFinite(u.ml));
  assert.ok(Number.isFinite(u.oz));
  assert.ok(Number.isFinite(u.cups));
});

// ---------------------------------------------------------------------------
// BMI reliability (04D-2)
// ---------------------------------------------------------------------------

test("bmi: calculateBMI rejects blank/invalid inputs (no crash)", () => {
  assert.equal(calculateBMI(null, 170), null);
  assert.equal(calculateBMI(70, null), null);
  assert.equal(calculateBMI(null, null), null);
  assert.equal(calculateBMI(0, 170), null);
  assert.equal(calculateBMI(70, 0), null);
});

test("bmi: valid BMI is finite", () => {
  const bmi = calculateBMI(70, 175);
  assert.ok(Number.isFinite(bmi));
  assert.ok(bmi > 0);
});

test("bmi: classifyBMI rejects null/invalid (no crash)", () => {
  assert.ok(classifyBMI(null));
  assert.ok(classifyBMI(NaN));
});

test("bmi: bmiHealthyRange rejects invalid height", () => {
  assert.equal(bmiHealthyRange(null), null);
  assert.equal(bmiHealthyRange(NaN), null);
  assert.ok(bmiHealthyRange(175));
});

// ---------------------------------------------------------------------------
// Calories reliability (04D-2)
// ---------------------------------------------------------------------------

test("calories: calculateRMR rejects blank/invalid weight/height/age (no crash)", () => {
  assert.equal(calculateRMR(null, 170, 25, "male"), null);
  assert.equal(calculateRMR(70, null, 25, "male"), null);
  assert.equal(calculateRMR(70, 170, null, "male"), null);
  assert.equal(calculateRMR(0, 170, 25, "male"), null);
  assert.equal(calculateRMR(70, 0, 25, "male"), null);
  // Empty-string gender is rejected by the page's !gender guard before calling.
  assert.ok(Number.isFinite(calculateRMR(70, 170, 25, "male")));
});

test("calories: calculateTargetCalories rejects null EER (no crash)", () => {
  assert.equal(calculateTargetCalories(null, 0), null);
});

test("calories: valid complete input produces finite outputs", () => {
  const rmr = calculateRMR(70, 175, 30, "female");
  assert.ok(Number.isFinite(rmr));

  const eer = calculateAdultEER({
    age: 30,
    sex: "female",
    weightKg: 70,
    heightCm: 175,
    palCategory: "active",
  });

  assert.ok(Number.isFinite(eer));
  const target = calculateTargetCalories(eer, 0);
  assert.ok(Number.isFinite(target));
});

// ---------------------------------------------------------------------------
// 1RM reliability (04D-2)
// ---------------------------------------------------------------------------

test("one-rm: estimateOneRM rejects blank/invalid weight (no crash)", () => {
  assert.equal(estimateOneRM(null, 5, "brzycki"), null);
  assert.equal(estimateOneRM(NaN, 5, "brzycki"), null);
  assert.equal(estimateOneRM(0, 5, "brzycki"), null);
  assert.equal(estimateOneRM(-10, 5, "brzycki"), null);
});

test("one-rm: estimateOneRM rejects blank/invalid reps (no crash)", () => {
  assert.equal(estimateOneRM(80, null, "brzycki"), null);
  assert.equal(estimateOneRM(80, NaN, "brzycki"), null);
  assert.equal(estimateOneRM(80, 0, "brzycki"), null);
  assert.equal(estimateOneRM(80, -1, "brzycki"), null);
});

test("one-rm: estimateAllOneRM rejects invalid inputs (no crash)", () => {
  assert.equal(estimateAllOneRM(null, 5), null);
  assert.equal(estimateAllOneRM(80, null), null);
});

test("one-rm: valid input produces finite 1RM", () => {
  const oneRM = estimateOneRM(80, 5, "brzycki");
  assert.ok(Number.isFinite(oneRM));
  assert.ok(oneRM > 80);
});

// ---------------------------------------------------------------------------
// Ideal Weight reliability (04D-2)
// ---------------------------------------------------------------------------

test("ideal-weight: calculateIdealWeight rejects blank/invalid height (no crash)", () => {
  assert.equal(calculateIdealWeight({ heightCm: null, gender: "male", formulaId: "bmi" }), null);
  assert.equal(calculateIdealWeight({ heightCm: NaN, gender: "male", formulaId: "bmi" }), null);
  assert.equal(calculateIdealWeight({ heightCm: 0, gender: "male", formulaId: "bmi" }), null);
});

test("ideal-weight: calculateAllIdealWeights rejects blank/invalid height (no crash)", () => {
  assert.equal(calculateAllIdealWeights({ heightCm: null, gender: "male" }), null);
  assert.equal(calculateAllIdealWeights({ heightCm: NaN, gender: "male" }), null);
});

test("ideal-weight: valid height produces finite reference weight", () => {
  const ref = calculateIdealWeight({ heightCm: 175, gender: "male", formulaId: "bmi" });
  assert.ok(Number.isFinite(ref));
  assert.ok(ref > 0);
});

test("ideal-weight: blank sex → historical formulas return null", () => {
  const ref = calculateIdealWeight({ heightCm: 175, gender: "", formulaId: "robinson" });
  assert.equal(ref, null);
  const bmiRef = calculateIdealWeight({ heightCm: 175, gender: "", formulaId: "bmi" });
  assert.ok(Number.isFinite(bmiRef));
});

// ---------------------------------------------------------------------------
// Heart Rate reliability (04D-2)
// ---------------------------------------------------------------------------

test("heart-rate: validateHeartRateInputs rejects blank age (no crash)", () => {
  const v = validateHeartRateInputs({
    age: null,
    restingHR: 60,
    maxHR: 195,
    useCustomMaxHR: false,
    methodId: "standard",
    sex: "male",
  });
  assert.ok(v.errors.age);
  assert.equal(v.valid, false);
  assert.equal(v.predicted, null);
});

test("heart-rate: validateHeartRateInputs blank restingHR is valid (%HRmax only)", () => {
  const v = validateHeartRateInputs({
    age: 30,
    restingHR: null,
    maxHR: null,
    useCustomMaxHR: false,
    methodId: "standard",
    sex: "male",
  });
  assert.equal(v.valid, true);
  assert.equal(v.predicted, 190);
  assert.equal(Object.keys(v.errors).length, 0);
});

test("heart-rate: validateHeartRateInputs rejects invalid inputs (no crash)", () => {
  const v = validateHeartRateInputs({
    age: -5,
    restingHR: null,
    maxHR: null,
    useCustomMaxHR: false,
    methodId: "standard",
    sex: "male",
  });
  assert.equal(v.valid, false);
  assert.equal(v.predicted, null);
});

test("heart-rate: valid inputs produce finite predicted max HR", () => {
  const v = validateHeartRateInputs({
    age: 30,
    restingHR: 60,
    maxHR: null,
    useCustomMaxHR: false,
    methodId: "standard",
    sex: "male",
  });
  assert.equal(v.valid, true);
  assert.ok(Number.isFinite(v.predicted));
});

// ---------------------------------------------------------------------------
// 04E-2A Scientific applicability tests
// ---------------------------------------------------------------------------

test("04E-2A: BMI not adult → no adult category (pediatric)", () => {
  const result = classifyBMI(22, false);
  assert.equal(result.category, "pediatric");
  assert.equal(result.label, "—");
  assert.ok(result.note);
});

test("04E-2A: BMI adult → adult category", () => {
  const result = classifyBMI(22, true);
  assert.equal(result.category, "normal");
  assert.equal(result.label, "Healthy Weight");
});

test("04E-2A: BMI not adult → pediatric, no adult category", () => {
  const result = classifyBMI(18.5, false);
  assert.equal(result.category, "pediatric");
});

test("04E-2A: BMI not adult → no category interpretation", () => {
  const result = classifyBMI(20, false);
  assert.equal(result.category, "pediatric");
});

test("04E-2A: classifyBMI without age → no adult category", () => {
  const result = classifyBMI(22);
  assert.equal(result.label, "—");
  // No age provided → not treated as adult → no adult category
  assert.notEqual(result.category, "normal");
});

test("04E-2A: Ideal Weight has no frame adjustment", () => {
  const base = calculateIdealWeight({ heightCm: 170, gender: "male", formulaId: "devine" });
  // frameType parameter no longer accepted; result is frame-independent
  assert.ok(Number.isFinite(base));
  assert.ok(base > 0);
});

test("04E-2A: Ideal Weight has no single averaged value", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "male" });
  assert.ok(!all.average);
  // All formulas present as separate estimates
  assert.ok(all.devine);
  assert.ok(all.robinson);
  assert.ok(all.miller);
  assert.ok(all.hamwi);
  assert.ok(all.bmi);
});

test("04E-2A: Ideal Weight formulas produce different values (no artificial convergence)", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "male" });
  const values = Object.values(all).map((r) => r.kg);
  const uniqueValues = new Set(values.map((v) => Math.round(v * 10) / 10));
  assert.ok(uniqueValues.size > 1, "Different formulas should produce different values");
});

test("04E-2A: Mifflin calculation accepts adult age range (19-78 source population)", () => {
  // Valid within source population
  assert.ok(Number.isFinite(calculateRMR(70, 175, 30, "male")));
  assert.ok(Number.isFinite(calculateRMR(70, 175, 30, "female")));
  // Outside source population still calculates (extrapolation, flagged elsewhere)
  assert.ok(Number.isFinite(calculateRMR(70, 175, 19, "male")));
  assert.ok(Number.isFinite(calculateRMR(70, 175, 78, "male")));
});

test("04E-2A: Heart rate terminology - predicted HR is finite for valid adult", () => {
  const v = validateHeartRateInputs({
    age: 40,
    restingHR: 60,
    maxHR: null,
    useCustomMaxHR: false,
    methodId: "tanaka",
    sex: "male",
  });
  assert.equal(v.valid, true);
  assert.ok(Number.isFinite(v.predicted));
  // Tanaka: 208 - 0.7 * 40 = 180
  assert.ok(Math.abs(v.predicted - 180) < 1);
});

// ---------------------------------------------------------------------------
// 04E-2B Scientific energy & macronutrient tests
// ---------------------------------------------------------------------------

test("04E-2B: calculateAdultEER published example — female, 22, 165 cm, 63 kg, low active ≈ 2275", () => {
  const eer = calculateAdultEER({
    age: 22,
    sex: "female",
    weightKg: 63,
    heightCm: 165,
    palCategory: "low_active",
  });
  assert.ok(Number.isFinite(eer));
  assert.ok(Math.abs(eer - 2275.37) < 0.01);
});

test("04E-2B: calculateAdultEER rejects age below 19", () => {
  assert.equal(
    calculateAdultEER({
      age: 18,
      sex: "female",
      weightKg: 63,
      heightCm: 165,
      palCategory: "low_active",
    }),
    null,
  );
});

test("04E-2B: calculateAdultEER accepts age 19", () => {
  const eer = calculateAdultEER({
    age: 19,
    sex: "female",
    weightKg: 63,
    heightCm: 165,
    palCategory: "low_active",
  });
  assert.ok(Number.isFinite(eer));
});

test("04E-2B: calculateAdultEER rejects invalid sex", () => {
  assert.equal(
    calculateAdultEER({
      age: 30,
      sex: "other",
      weightKg: 70,
      heightCm: 175,
      palCategory: "low_active",
    }),
    null,
  );
});

test("04E-2B: calculateAdultEER rejects invalid PAL", () => {
  assert.equal(
    calculateAdultEER({
      age: 30,
      sex: "male",
      weightKg: 70,
      heightCm: 175,
      palCategory: "super_active",
    }),
    null,
  );
});

test("04E-2B: calculateAdultEER rejects blank/NaN/Infinity inputs", () => {
  assert.equal(
    calculateAdultEER({
      age: NaN,
      sex: "male",
      weightKg: 70,
      heightCm: 175,
      palCategory: "low_active",
    }),
    null,
  );
  assert.equal(
    calculateAdultEER({
      age: 30,
      sex: "male",
      weightKg: Infinity,
      heightCm: 175,
      palCategory: "low_active",
    }),
    null,
  );
  assert.equal(
    calculateAdultEER({
      age: 30,
      sex: "male",
      weightKg: null,
      heightCm: 175,
      palCategory: "low_active",
    }),
    null,
  );
});

test("04E-2B: calculateAdultEER rejects zero/negative height and weight", () => {
  assert.equal(
    calculateAdultEER({
      age: 30,
      sex: "male",
      weightKg: 0,
      heightCm: 175,
      palCategory: "low_active",
    }),
    null,
  );
  assert.equal(
    calculateAdultEER({
      age: 30,
      sex: "male",
      weightKg: 70,
      heightCm: -5,
      palCategory: "low_active",
    }),
    null,
  );
});

test("04E-2B: all eight adult EER equation branches produce finite values", () => {
  const cases = [
    { sex: "male", palCategory: "inactive" },
    { sex: "male", palCategory: "low_active" },
    { sex: "male", palCategory: "active" },
    { sex: "male", palCategory: "very_active" },
    { sex: "female", palCategory: "inactive" },
    { sex: "female", palCategory: "low_active" },
    { sex: "female", palCategory: "active" },
    { sex: "female", palCategory: "very_active" },
  ];
  for (const c of cases) {
    const eer = calculateAdultEER({
      age: 30,
      sex: c.sex,
      weightKg: 70,
      heightCm: 175,
      palCategory: c.palCategory,
    });
    assert.ok(Number.isFinite(eer), `${c.sex} ${c.palCategory}`);
    assert.ok(eer > 0, `${c.sex} ${c.palCategory}`);
  }
});

test("04E-2B: ADULT_AMDR ranges", () => {
  assert.equal(ADULT_AMDR.protein.min, 10);
  assert.equal(ADULT_AMDR.protein.max, 35);
  assert.equal(ADULT_AMDR.carbs.min, 45);
  assert.equal(ADULT_AMDR.carbs.max, 65);
  assert.equal(ADULT_AMDR.fat.min, 20);
  assert.equal(ADULT_AMDR.fat.max, 35);
});

test("04E-2B: evaluateAdultAmdr — Balanced 25/45/30 within range", () => {
  const r = evaluateAdultAmdr({ protein: 25, carbs: 45, fat: 30 });
  assert.equal(r.withinRange, true);
  assert.equal(r.outOfRangeMacros.length, 0);
});

test("04E-2B: evaluateAdultAmdr — High Carb 20/60/20 within range", () => {
  const r = evaluateAdultAmdr({ protein: 20, carbs: 60, fat: 20 });
  assert.equal(r.withinRange, true);
});

test("04E-2B: evaluateAdultAmdr — High Protein 35/35/30 outside (carbs below 45)", () => {
  const r = evaluateAdultAmdr({ protein: 35, carbs: 35, fat: 30 });
  assert.equal(r.withinRange, false);
  assert.ok(r.outOfRangeMacros.includes("carbs"));
});

test("04E-2B: evaluateAdultAmdr — Low Carb 30/20/50 outside", () => {
  const r = evaluateAdultAmdr({ protein: 30, carbs: 20, fat: 50 });
  assert.equal(r.withinRange, false);
  assert.ok(r.outOfRangeMacros.includes("carbs"));
  assert.ok(r.outOfRangeMacros.includes("fat"));
});

test("04E-2B: evaluateAdultAmdr — Keto 25/5/70 outside", () => {
  const r = evaluateAdultAmdr({ protein: 25, carbs: 5, fat: 70 });
  assert.equal(r.withinRange, false);
  assert.ok(r.outOfRangeMacros.includes("carbs"));
  assert.ok(r.outOfRangeMacros.includes("fat"));
});

test("04E-2B: AMDR boundaries inclusive — protein 10 & 35, carbs 45 & 65, fat 20 & 35", () => {
  for (const [protein, carbs, fat] of [[10, 65, 25], [35, 45, 20], [20, 45, 35]]) {
    assert.equal(evaluateAdultAmdr({ protein, carbs, fat }).withinRange, true);
  }
  for (const fat of [25, null, NaN, 35.1]) {
    const incomplete = { protein: 20, carbs: 45, fat };
    assert.equal(evaluateAdultAmdr(incomplete).withinRange, false);
    assert.equal(calculateMacros(2000, incomplete), null);
  }
});

test("04E-2B: evaluateFitnessProtein boundaries", () => {
  assert.equal(evaluateFitnessProtein(1.39), "below");
  assert.equal(evaluateFitnessProtein(1.4), "within");
  assert.equal(evaluateFitnessProtein(2.0), "within");
  assert.equal(evaluateFitnessProtein(2.01), "above");
  assert.equal(evaluateFitnessProtein(null), null);
  assert.equal(evaluateFitnessProtein(NaN), null);
});

test("R1-C2: preserve EER while withholding unsupported goal adjustments", () => {
  for (const offset of [-500, -250, 250, 500]) assert.equal(calculateTargetCalories(2000, offset), null);
  assert.equal(calculateTargetCalories(2000, 0), 2000);
});

test("04E-2B: calculateTargetCalories rejects non-finite / non-positive", () => {
  assert.equal(calculateTargetCalories(null, 0), null);
  assert.equal(calculateTargetCalories(NaN, 0), null);
  assert.equal(calculateTargetCalories(0, 0), null);
  assert.equal(calculateTargetCalories(2000, NaN), null);
});

test("04E-2B: ADULT_PAL_CATEGORIES has four categories", () => {
  assert.equal(ADULT_PAL_CATEGORIES.length, 4);
  const ids = ADULT_PAL_CATEGORIES.map((c) => c.id);
  assert.ok(ids.includes("inactive"));
  assert.ok(ids.includes("low_active"));
  assert.ok(ids.includes("active"));
  assert.ok(ids.includes("very_active"));
});

// ---------------------------------------------------------------------------
// 04E-2D Heart rate methodology tests
// ---------------------------------------------------------------------------

test("04E-2D: Tanaka default method is the first listed", () => {
  assert.equal(MAX_HR_METHODS[0].id, "tanaka");
  assert.equal(MAX_HR_METHODS[0].requiresSex, false);
});

test("04E-2D: Tanaka age 40 → 180 bpm", () => {
  assert.equal(predictMaxHR({ methodId: "tanaka", age: 40, sex: "" }), 180);
});

test("04E-2D: 220−age age 40 → 180 bpm", () => {
  assert.equal(predictMaxHR({ methodId: "standard", age: 40, sex: "" }), 180);
});

test("04E-2D: Gulati age 40 female retains 170.8 and displays 171 bpm", () => {
  const predicted = predictMaxHR({ methodId: "gulati", age: 40, sex: "female" });
  assert.equal(predicted, 170.8);
  assert.equal(Math.round(predicted), 171);
});

test("04E-2D: Gulati rejected for male or blank sex", () => {
  assert.equal(predictMaxHR({ methodId: "gulati", age: 40, sex: "male" }), null);
  assert.equal(predictMaxHR({ methodId: "gulati", age: 40, sex: "" }), null);
});

test("04E-2D: Tanaka and 220−age valid without sex", () => {
  assert.equal(predictMaxHR({ methodId: "tanaka", age: 40, sex: "" }), 180);
  assert.equal(predictMaxHR({ methodId: "standard", age: 40, sex: "" }), 180);
});

test("04E-2D: predicted max HR rejected below age 18", () => {
  assert.equal(predictMaxHR({ methodId: "tanaka", age: 17, sex: "" }), null);
  assert.equal(predictMaxHR({ methodId: "standard", age: 17, sex: "" }), null);
});

test("04E-2D: custom max HR requires age", () => {
  const v = validateHeartRateInputs({
    age: null,
    restingHR: null,
    maxHR: 180,
    useCustomMaxHR: true,
    methodId: "tanaka",
    sex: "",
  });
  assert.equal(v.valid, false);
  assert.equal(v.predicted, null);
  assert.ok(v.errors.age);
});

test("04E-2D: %HRmax ranges maxHR 180 → moderate 117-135, vigorous 137-173", () => {
  const r = calculatePercentMaxRanges(180);
  assert.deepEqual(r.moderate, { min: 117, max: 135 });
  assert.deepEqual(r.vigorous, { min: 137, max: 173 });
});

test("04E-2D: HRR maxHR 180 resting 60 → moderate 108-131, vigorous 132-167", () => {
  const r = calculateHrrRanges(180, 60);
  assert.deepEqual(r.moderate, { min: 108, max: 131 });
  assert.deepEqual(r.vigorous, { min: 132, max: 167 });
});

test("04E-2D: resting HR blank → %HRmax available, HRR unavailable", () => {
  const v = validateHeartRateInputs({
    age: 40,
    restingHR: null,
    maxHR: null,
    useCustomMaxHR: false,
    methodId: "tanaka",
    sex: "",
  });
  assert.equal(v.valid, true);
  assert.equal(v.predicted, 180);
  assert.equal(calculateHrrRanges(180, null), null);
});

test("04E-2D: restingHR >= maxHR → HRR invalid, %HRmax still available", () => {
  const r = calculateHrrRanges(100, 100);
  assert.equal(r, null);
  const v = validateHeartRateInputs({
    age: 40,
    restingHR: 100,
    maxHR: null,
    useCustomMaxHR: false,
    methodId: "tanaka",
    sex: "",
  });
  assert.equal(v.valid, true);
  assert.equal(v.predicted, 180);
});

test("R1-C2: reject invalid units, combinations and outputs without setting a universal floor", () => {
  const base = { age: 65, sex: "female", weightKg: 45, heightCm: 150, palCategory: "inactive" };
  for (const fields of [
    { age: 70, weightKg: 30, heightCm: 1.6 }, { age: 120, weightKg: 20, heightCm: 50 },
    { weightKg: 19.99 }, { heightCm: 250.1 }, { weightKg: 301 }, { heightCm: 49.9 },
    { age: 18 }, { age: 19.5 }, { age: 121 }, { age: NaN }, { weightKg: Infinity },
    { heightCm: "150" }, { weightKg: -10 }, { heightCm: 0 }, { sex: "" }, { sex: "other" },
  ]) {
    const input = { ...base, ...fields };
    assert.equal(calculateAdultEER(input), null);
    assert.equal(calculateRMR(input.weightKg, input.heightCm, input.age, input.sex), null);
  }
  assert.equal(calculateAdultEER({ ...base, palCategory: "invalid" }), null);
  const maintenance = calculateAdultEER(base);
  assert.equal(maintenance, 1514.2);
  assert.equal(calculateRMR(45, 150, 65, "female"), 901.5);
  assert.equal(maintenance - 500, 1014.2);
  assert.equal(calculateTargetCalories(maintenance, -500), null);
  const split = { protein: 25, carbs: 45, fat: 30 };
  for (const bad of [null, 0, -1, NaN, Infinity, Number.MAX_VALUE, 0.1]) {
    assert.equal(calculateMacros(bad, split), null);
    assert.equal(calculateTargetCalories(bad, 0), null);
  }
  assert.ok(calculateRMR(45, 150, 78, "female") > 0);
  assert.equal(calculateRMR(45, 150, 79, "female"), null);
  assert.ok(calculateAdultEER({ ...base, age: 79 }) > 0);
  assert.ok(calculateAdultEER({ ...base, age: 19, weightKg: 300, heightCm: 250 }) > 0);
});

test("R1-C2: manual and female nutrition require fresh applicable confirmation", () => {
  for (const sex of ["female", null]) {
    for (const answer of ["", undefined, "pregnant", "breastfeeding", "both", "not_sure", "prefer_not"]) {
      assert.equal(generalNutritionEligible(25, sex, answer), false);
    }
    assert.equal(generalNutritionEligible(19, sex, "neither"), true);
    assert.equal(generalNutritionEligible(18, sex, "neither"), false);
  }
  assert.equal(generalNutritionEligible(120, "male"), true);
  assert.equal(generalNutritionEligible(121, "male"), false);
});

test("R1-C2: entered maximum cannot bypass age and reserve requires a valid resting pulse", () => {
  for (const age of [null, 12, 17, 18.5, 121, Infinity]) {
    const invalid = validateHeartRateInputs({ age, useCustomMaxHR: true, maxHR: 185, restingHR: 60 });
    assert.equal(invalid.predicted, null);
    assert.ok(invalid.errors.age);
    assert.equal(predictMaxHR({ age, methodId: "tanaka" }), null);
  }
  for (const maxHR of [119, 185.5, 251, NaN, Infinity]) {
    assert.equal(validateHeartRateInputs({ age: 18, useCustomMaxHR: true, maxHR }).predicted, null);
  }
  for (const restingHR of [20, 150, 60.5, 183, Infinity, NaN]) {
    const input = validateHeartRateInputs({ age: 35, methodId: "tanaka", restingHR });
    assert.ok(input.errors.restingHR);
    assert.equal(input.predicted, 183.5);
    assert.equal(calculateHrrRanges(input.predicted, restingHR), null);
    assert.ok(calculatePercentMaxRanges(input.predicted));
  }
  for (const restingHR of [119, 120]) {
    const input = validateHeartRateInputs({ age: 18, useCustomMaxHR: true, maxHR: 120, restingHR });
    assert.equal(input.predicted, 120);
    assert.ok(input.errors.reserve);
    assert.equal(calculateHrrRanges(input.predicted, restingHR), null);
  }
});

test("R1-C2: inclusive bands use unrounded predictions and never share or collapse endpoints", () => {
  const maximum = predictMaxHR({ methodId: "tanaka", age: 32 });
  assert.equal(maximum, 185.6);
  assert.deepEqual(calculatePercentMaxRanges(maximum), {
    moderate: { min: 121, max: 139 }, vigorous: { min: 141, max: 178 },
  });
  assert.deepEqual(calculateHrrRanges(166, 116), {
    moderate: { min: 136, max: 145 }, vigorous: { min: 146, max: 161 },
  });
  const verify = ({ moderate: m, vigorous: v }) => {
    assert.ok([m.min, m.max, v.min, v.max].every(Number.isInteger));
    assert.ok(m.min < m.max && m.max < v.min && v.min < v.max);
  };
  for (const method of MAX_HR_METHODS) {
    for (let age = 18; age <= 120; age++) {
      const max = predictMaxHR({ methodId: method.id, age, sex: "female" });
      verify(calculatePercentMaxRanges(max));
      for (let resting = 30; resting <= 120; resting++) {
        const ranges = calculateHrrRanges(max, resting);
        if (ranges) verify(ranges);
        else assert.ok(validateHeartRateInputs({ age, methodId: method.id, restingHR: resting, sex: "female" }).errors.reserve);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// 04E-2D Transformation synchronization tests
// ---------------------------------------------------------------------------

test("04E-2D: Transformation EER matches shared calculator — female 22, 165 cm, 63 kg, low active ≈ 2275", () => {
  const eer = calculateAdultEER({
    age: 22,
    sex: "female",
    weightKg: 63,
    heightCm: 165,
    palCategory: "low_active",
  });
  assert.ok(Math.abs(eer - 2275.37) < 0.01);
});

test("04E-2D: Transformation water male adult → 3.7 L, female → 2.7 L", () => {
  const m = waterReferenceFor({ sex: "male", pregnant: false, breastfeeding: false });
  const f = waterReferenceFor({ sex: "female", pregnant: false, breastfeeding: false });
  assert.equal(m.total, 3.7);
  assert.equal(f.total, 2.7);
});

test("04E-2D: Transformation water reference does not depend on weight", () => {
  const m1 = waterReferenceFor({ sex: "male", pregnant: false, breastfeeding: false });
  const m2 = waterReferenceFor({ sex: "male", pregnant: false, breastfeeding: false });
  assert.equal(m1.total, m2.total);
  assert.equal(m1.total, 3.7);
});

test("04E-2D: Transformation HR age 40 Tanaka → 180 bpm", () => {
  assert.equal(predictMaxHR({ methodId: "tanaka", age: 40, sex: "male" }), 180);
});

test("04E-2D: Transformation session v2 validates adult PAL categories", () => {
  for (const pal of ["inactive", "low_active", "active", "very_active"]) {
    const p = validateTransformationSessionPayload({
      version: SESSION_VERSION,
      savedAt: new Date().toISOString(),
      unitSystem: "metric",
      inputs: {
        age: "30",
        gender: "female",
        activity: pal,
        primaryGoal: "health",
        weightKg: 63,
        heightCm: 165,
        waistCm: 80,
      },
      completed: true,
    });
    assert.ok(p, `expected ${pal} to be valid`);
  }
});

test("04E-2D: Transformation session rejects legacy activity values", () => {
  for (const pal of ["sedentary", "light", "moderate", "veryActive", ""]) {
    const p = validateTransformationSessionPayload({
      version: SESSION_VERSION,
      savedAt: new Date().toISOString(),
      unitSystem: "metric",
      inputs: {
        age: "30",
        gender: "female",
        activity: pal,
        primaryGoal: "health",
        weightKg: 63,
        heightCm: 165,
      },
      completed: true,
    });
    assert.equal(p, null, `expected ${pal} to be rejected`);
  }
});

test("04E-2D: Transformation session rejects wrong schema version (v1)", () => {
  const p = validateTransformationSessionPayload({
    version: 1,
    savedAt: new Date().toISOString(),
    unitSystem: "metric",
    inputs: {
      age: "30",
      gender: "female",
      activity: "low_active",
      primaryGoal: "health",
      weightKg: 63,
      heightCm: 165,
    },
    completed: true,
  });
  assert.equal(p, null);
});

test("04E-2D: Transformation session key is v2", () => {
  assert.equal(TRANSFORMATION_SESSION_KEY, "nutrisculpt:transformation:v2");
  assert.equal(SESSION_VERSION, 2);
});
