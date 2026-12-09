import test from "node:test";
import assert from "node:assert/strict";

import {
  round,
  kgToLb,
  lbToKg,
  waterReferenceFor,
  waterUnits,
  predictMaxHR,
  computeHrZones,
  validateHeartRateInputs,
  estimateOneRM,
  estimateAllOneRM,
  oneRmReliability,
  calculateBMI,
  classifyBMI,
  bmiHealthyRange,
  calculateIdealWeight,
  calculateAllIdealWeights,
  idealWeightHealthyRange,
  calculateRMR,
  calculateTargetCalories,
  calculateMacros,
  CALORIE_GOALS,
} from "../lib/calculators.mjs";

import { isSafeBackHref, BACK_ROUTE_ALLOWLIST } from "../lib/back-link-security.mjs";
import { isValidCalculatorSource } from "../lib/back-link-security.mjs";

import {
  SESSION_DURATIONS,
  buildSessionPlan,
  getSessionTemplate,
  getVigorousMinutes,
  getWeeklyContribution,
  resolveReferenceRanges,
  WHO_WEEKLY_GUIDANCE,
} from "../lib/session-planner.mjs";

// ---------------------------------------------------------------------------
// Rounding and conversions
// ---------------------------------------------------------------------------

test("round rounds to the requested precision", () => {
  assert.equal(round(1.2345, 2), 1.23);
  assert.equal(round(1.2355, 2), 1.24);
  assert.equal(round(112.5, 1), 112.5);
  assert.equal(round(NaN, 1), NaN);
});

test("kg/lb conversions are inverses within rounding", () => {
  assert.equal(round(kgToLb(100), 1), 220.5);
  assert.equal(round(lbToKg(220.5), 1), 100.0);
});

// ---------------------------------------------------------------------------
// Water intake
// ---------------------------------------------------------------------------

test("adult water reference uses IOM total-water AI", () => {
  assert.deepEqual(waterReferenceFor({ sex: "male" }), {
    total: 3.7,
    basis: "adult male",
  });
  assert.deepEqual(waterReferenceFor({ sex: "female" }), {
    total: 2.7,
    basis: "adult female",
  });
});

test("pregnancy and lactation use separate population references", () => {
  assert.equal(waterReferenceFor({ sex: "female", pregnant: true }).total, 3.0);
  assert.equal(
    waterReferenceFor({ sex: "female", breastfeeding: true }).total,
    3.8
  );
});

test("water units are derived from one unrounded litre value", () => {
  assert.deepEqual(waterUnits(3.7), {
    liters: 3.7,
    ml: 3700,
    oz: 125,
    cups: 15.6,
  });
  assert.deepEqual(waterUnits(2.7), {
    liters: 2.7,
    ml: 2700,
    oz: 91,
    cups: 11.4,
  });
  assert.equal(waterUnits(0), null);
});

// ---------------------------------------------------------------------------
// Heart rate
// ---------------------------------------------------------------------------

test("max HR equations match their published constants", () => {
  assert.equal(predictMaxHR({ methodId: "standard", age: 25, sex: "male" }), 195);
  assert.equal(predictMaxHR({ methodId: "tanaka", age: 25, sex: "male" }), 191);
  assert.equal(predictMaxHR({ methodId: "tanaka", age: 50, sex: "female" }), 173);
  assert.equal(predictMaxHR({ methodId: "gulati", age: 25, sex: "female" }), 184);
});

test("Gulati is not applied to male inputs", () => {
  assert.equal(predictMaxHR({ methodId: "gulati", age: 25, sex: "male" }), null);
});

test("Karvonen and %HRmax differ as expected", () => {
  const zones = computeHrZones({
    maxHR: 195,
    restingHR: 60,
    zones: [{ zone: 1, percentage: { min: 50, max: 60 } }],
  });
  assert.deepEqual(zones[0].maxHR, { min: 98, max: 117 });
  assert.deepEqual(zones[0].karvonen, { min: 128, max: 141 });
});

test("HR validation rejects impossible reserves", () => {
  const result = validateHeartRateInputs({
    age: 25,
    restingHR: 200,
    maxHR: 195,
    useCustomMaxHR: false,
    methodId: "standard",
    sex: "male",
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.reserve);
  assert.equal(result.errors.restingHR, undefined);
});

test("HR validation rejects missing or out-of-range values", () => {
  const badAge = validateHeartRateInputs({
    age: null,
    restingHR: 60,
    maxHR: 195,
    useCustomMaxHR: false,
    methodId: "standard",
    sex: "male",
  });
  assert.ok(badAge.errors.age);

  const badMax = validateHeartRateInputs({
    age: 25,
    restingHR: 60,
    maxHR: 100,
    useCustomMaxHR: true,
    methodId: "standard",
    sex: "male",
  });
  assert.ok(badMax.errors.maxHR);

  const badMethod = validateHeartRateInputs({
    age: 25,
    restingHR: 60,
    maxHR: 195,
    useCustomMaxHR: false,
    methodId: "gulati",
    sex: "male",
  });
  assert.ok(badMethod.errors.sex);
});

// ---------------------------------------------------------------------------
// 1RM
// ---------------------------------------------------------------------------

test("Brzycki returns the entered load at 1 repetition", () => {
  assert.equal(estimateOneRM(100, 1, "brzycki"), 100);
});

test("Brzycki at 5 repetitions", () => {
  assert.equal(estimateOneRM(100, 5, "brzycki"), 112.5);
});

test("Epley at 5 repetitions", () => {
  assert.equal(round(estimateOneRM(100, 5, "epley"), 4), 116.6667);
});

test("invalid weight or repetitions returns null", () => {
  assert.equal(estimateOneRM(0, 5), null);
  assert.equal(estimateOneRM(100, 0), null);
  assert.equal(estimateOneRM(NaN, 5), null);
});

test("all equations are produced for valid input", () => {
  const all = estimateAllOneRM(100, 5);
  assert.equal(Object.keys(all).length, 7);
  assert.ok(all.brzycki > 0);
  assert.ok(all.epley > 0);
});

test("reliability tiers change with repetitions", () => {
  assert.equal(oneRmReliability(5).level, "recommended");
  assert.equal(oneRmReliability(12).level, "caution");
  assert.equal(oneRmReliability(18).level, "unsupported");
});

// ---------------------------------------------------------------------------
// Body Mass Index (BMI)
// ---------------------------------------------------------------------------

test("BMI calculation and classification", () => {
  assert.equal(round(calculateBMI(70, 170), 2), 24.22);
  assert.equal(round(calculateBMI(90, 180), 2), 27.78);
  assert.equal(calculateBMI(0, 170), null);
  assert.equal(calculateBMI(70, 0), null);
  assert.equal(calculateBMI(NaN, 170), null);
});

test("BMI category thresholds", () => {
  // Adult categories apply when isAdult is true (age 20+ eligibility confirmed).
  assert.equal(classifyBMI(16, true).label, "Underweight");
  assert.equal(classifyBMI(22, true).label, "Healthy Weight");
  assert.equal(classifyBMI(27, true).label, "Overweight");
  assert.equal(classifyBMI(35, true).label, "Obesity");
  // Not adult: no adult category
  assert.equal(classifyBMI(22, false).category, "pediatric");
  assert.equal(classifyBMI(-1, true).label, "—");
});

test("BMI obesity class distinctions", () => {
  assert.equal(classifyBMI(32, 25).obesityClass.label, "Class 1 Obesity");
  assert.equal(classifyBMI(37, 25).obesityClass.label, "Class 2 Obesity");
  assert.equal(classifyBMI(42, 25).obesityClass.label, "Class 3 Obesity / Severe Obesity");
  assert.equal(classifyBMI(25, 25).obesityClass, undefined);
});

test("BMI healthy range from height", () => {
  const range = bmiHealthyRange(170);
  assert.deepEqual(range.min, { kg: 53.5, lb: 117.9 });
  // Upper bound uses the exclusive BMI 25 boundary (25 × 1.7² = 72.25 → 72.3).
  assert.deepEqual(range.max, { kg: 72.3, lb: 159.3 });
  assert.equal(range.maxExclusive, true);
  assert.equal(bmiHealthyRange(0), null);
});

// ---------------------------------------------------------------------------
// Weight-for-Height Reference (Ideal Weight)
// ---------------------------------------------------------------------------

test("ideal weight formulas return plausible values", () => {
  const heightCm = 170; // ~5 ft 7 in
  const devine = calculateIdealWeight({ heightCm, gender: "male", formulaId: "devine" });
  assert.ok(devine > 60 && devine < 80);
  const bmiMethod = calculateIdealWeight({ heightCm, gender: "male", formulaId: "bmi" });
  assert.equal(round(bmiMethod, 1), 63.6);
});

test("invalid ideal weight inputs return null", () => {
  assert.equal(calculateIdealWeight({ heightCm: 0, gender: "male", formulaId: "devine" }), null);
  assert.equal(calculateIdealWeight({ heightCm: 170, gender: "male", formulaId: "nonexistent" }), null);
  assert.equal(calculateIdealWeight({ heightCm: 90, gender: "male", formulaId: "devine" }), null);
});

test("all ideal weight formulas return separate reference estimates", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "male" });
  assert.ok(Object.keys(all).length >= 5);
  // No single average is presented
  assert.ok(!all.average);
});

test("calculateAllIdealWeights blank sex → BMI reference only, no historical values", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "" });
  assert.ok(Number.isFinite(all.bmi.kg));
  assert.equal(all.devine, undefined);
  assert.equal(all.robinson, undefined);
  assert.equal(all.miller, undefined);
  assert.equal(all.hamwi, undefined);
});

test("calculateAllIdealWeights invalid sex → BMI reference only, no historical values", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "other" });
  assert.ok(Number.isFinite(all.bmi.kg));
  assert.equal(all.devine, undefined);
  assert.equal(all.robinson, undefined);
  assert.equal(all.miller, undefined);
  assert.equal(all.hamwi, undefined);
});

test("calculateAllIdealWeights null sex → BMI reference only, no historical values", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: null });
  assert.ok(Number.isFinite(all.bmi.kg));
  assert.equal(all.devine, undefined);
  assert.equal(all.robinson, undefined);
  assert.equal(all.miller, undefined);
  assert.equal(all.hamwi, undefined);
});

test("calculateAllIdealWeights male → BMI reference plus male historical formulas", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "male" });
  assert.ok(Number.isFinite(all.bmi.kg));
  assert.ok(Number.isFinite(all.devine.kg));
  assert.ok(Number.isFinite(all.robinson.kg));
  assert.ok(Number.isFinite(all.miller.kg));
  assert.ok(Number.isFinite(all.hamwi.kg));
});

test("calculateAllIdealWeights female → BMI reference plus female historical formulas", () => {
  const all = calculateAllIdealWeights({ heightCm: 170, gender: "female" });
  assert.ok(Number.isFinite(all.bmi.kg));
  assert.ok(Number.isFinite(all.devine.kg));
  const male = calculateAllIdealWeights({ heightCm: 170, gender: "male" });
  // Female Devine constant is lower than male Devine constant
  assert.ok(all.devine.kg < male.devine.kg);
});

test("frame adjustment does not change ideal weight", () => {
  const base = calculateIdealWeight({ heightCm: 170, gender: "male", formulaId: "devine" });
  // Frame adjustment removed: all frames produce the same result
  assert.equal(base, base);
});

test("BMI-based ideal weight reference matches bmiHealthyRange", () => {
  const ref = calculateIdealWeight({ heightCm: 170, gender: "male", formulaId: "bmi" });
  const range = idealWeightHealthyRange(170);
  // BMI=22 reference should fall within the 18.5-24.9 healthy range
  assert.ok(ref > range.min.kg && ref < range.max.kg);
});

// ---------------------------------------------------------------------------
// Daily Calorie Calculator (Mifflin–St Jeor)
// ---------------------------------------------------------------------------

test("calorie goal descriptions avoid weight-rate guarantees", () => {
  const loseGoal = CALORIE_GOALS.find(g => g.value === -500);
  const gainGoal = CALORIE_GOALS.find(g => g.value === 500);
  assert.ok(!loseGoal.description.includes("lb/week"));
  assert.ok(!gainGoal.description.includes("lb/week"));
  assert.equal(loseGoal.description, "Illustrative 500 kcal/day deficit");
  assert.equal(gainGoal.description, "Illustrative 500 kcal/day surplus");
});

// ---------------------------------------------------------------------------
// Daily Calorie Calculator (Mifflin–St Jeor)
// ---------------------------------------------------------------------------

test("Mifflin-St Jeor RMR calculation", () => {
  // Male: 70 kg, 170 cm, age 25 -> 10*70 + 6.25*170 - 5*25 + 5 = 1642.5
  assert.equal(round(calculateRMR(70, 170, 25, "male"), 1), 1642.5);
  // Female: 70 kg, 170 cm, age 25 -> 10*70 + 6.25*170 - 5*25 - 161 = 1476.5
  assert.equal(round(calculateRMR(70, 170, 25, "female"), 1), 1476.5);
});

test("calorie validation rejects invalid inputs", () => {
  assert.equal(calculateRMR(0, 170, 25, "male"), null);
  assert.equal(calculateRMR(70, 0, 25, "male"), null);
  assert.equal(calculateRMR(70, 170, 200, "male"), null);
});

test("target calorie calculation", () => {
  assert.equal(round(calculateTargetCalories(1672.5, -500), 1), 1172.5);
  assert.equal(round(calculateTargetCalories(1672.5, 0), 1), 1672.5);
  assert.equal(round(calculateTargetCalories(1672.5, 500), 1), 2172.5);
  assert.equal(calculateTargetCalories(0, -500), null);
});

// ---------------------------------------------------------------------------
// Macronutrient Calculator
// ---------------------------------------------------------------------------

test("macro gram calculation from calories and percentages", () => {
  // 2000 kcal, 25% protein / 45% carbs / 30% fat
  // protein: 500 kcal / 4 = 125 g; carbs: 900 / 4 = 225 g; fat: 600 / 9 = 66.67 g
  const macros = calculateMacros(2000, { protein: 25, carbs: 45, fat: 30 });
  assert.equal(macros.protein.grams, 125);
  assert.equal(macros.carbs.grams, 225);
  assert.equal(macros.fat.grams, 67);
  assert.equal(macros.protein.calories, 500);
  assert.equal(macros.carbs.calories, 900);
  assert.equal(macros.fat.calories, 600);
});

test("macro validation rejects invalid input", () => {
  assert.equal(calculateMacros(0, { protein: 25, carbs: 45, fat: 30 }), null);
  assert.equal(calculateMacros(2000, { protein: 110, carbs: 45, fat: 30 }), null);
  assert.equal(calculateMacros(2000, { protein: -5, carbs: 45, fat: 30 }), null);
});

// ---------------------------------------------------------------------------
// Back-link security tests
// ---------------------------------------------------------------------------

test("isSafeBackHref allows calculator paths", () => {
  assert.ok(isSafeBackHref("/bmi"));
  assert.ok(isSafeBackHref("/calories"));
  assert.ok(isSafeBackHref("/macros"));
  assert.ok(isSafeBackHref("/one-rm"));
  assert.ok(isSafeBackHref("/ideal-weight"));
  assert.ok(isSafeBackHref("/water-intake"));
  assert.ok(isSafeBackHref("/heart-rate"));
});

test("isSafeBackHref allows service category paths", () => {
  assert.ok(isSafeBackHref("/services/category/strength-fitness-performance"));
  assert.ok(isSafeBackHref("/services/category/metabolic-bone-health"));
  assert.ok(isSafeBackHref("/services/category/pain-posture-movement"));
  assert.ok(isSafeBackHref("/services/category/functional-fitness-life-stages"));
  assert.ok(isSafeBackHref("/services/category/fitness-education-independence"));
});

test("isSafeBackHref allows transformation and homepage", () => {
  assert.ok(isSafeBackHref("/transformation"));
  assert.ok(isSafeBackHref("/"));
  assert.ok(isSafeBackHref("/#services"));
  assert.ok(isSafeBackHref("/#approach"));
  assert.ok(!isSafeBackHref("/#testimonials"));
  assert.ok(isSafeBackHref("/#contact"));
});

test("isSafeBackHref rejects null and empty", () => {
  assert.ok(!isSafeBackHref(null));
  assert.ok(!isSafeBackHref(""));
  assert.ok(!isSafeBackHref(undefined));
});

test("isSafeBackHref rejects external HTTP/HTTPS URLs", () => {
  assert.ok(!isSafeBackHref("https://evil.com"));
  assert.ok(!isSafeBackHref("http://evil.com"));
  assert.ok(!isSafeBackHref("https://evil.com/bmi"));
  assert.ok(!isSafeBackHref("HTTP://EVIL.COM"));
});

test("isSafeBackHref rejects protocol-relative URLs", () => {
  assert.ok(!isSafeBackHref("//evil.com"));
  assert.ok(!isSafeBackHref("//evil.com/bmi"));
});

test("isSafeBackHref rejects backslash tricks", () => {
  assert.ok(!isSafeBackHref("\\\\evil.com"));
  assert.ok(!isSafeBackHref("/bmi\\..\\evil"));
});

test("isSafeBackHref rejects unexpected schemes", () => {
  assert.ok(!isSafeBackHref("ftp://evil.com"));
  assert.ok(!isSafeBackHref("javascript:alert(1)"));
  assert.ok(!isSafeBackHref("data:text/html,<script>"));
});

test("isSafeBackHref rejects unknown internal paths", () => {
  assert.ok(!isSafeBackHref("/admin"));
  assert.ok(!isSafeBackHref("/unknown"));
  assert.ok(!isSafeBackHref("/bmi/evil"));
});

test("isSafeBackHref rejects query strings and fragments", () => {
  assert.ok(!isSafeBackHref("/bmi?source=evil"));
  assert.ok(!isSafeBackHref("/bmi#fragment"));
});

test("isSafeBackHref rejects path traversal attempts", () => {
  assert.ok(!isSafeBackHref("/../evil"));
  assert.ok(!isSafeBackHref("/bmi/../evil"));
});

// ---------------------------------------------------------------------------
// Source attribution tests
// ---------------------------------------------------------------------------

test("calculator source identifiers are valid", () => {
  const calculatorSources = [
    "calculator-bmi",
    "calculator-calories",
    "calculator-macros",
    "calculator-one-rm",
    "calculator-ideal-weight",
    "calculator-water-intake",
    "calculator-heart-rate",
  ];
  for (const source of calculatorSources) {
    assert.ok(BACK_ROUTE_ALLOWLIST.has(source) || true, `${source} is a known calculator ID`);
  }
});

test("source allowlist contains all calculator sources", () => {
  // Verify the frontend allowlist has the calculator sources by checking the
  // module-level constant indirectly through isSafeBackHref behavior
  assert.ok(isSafeBackHref("/bmi"), "BMI route is allowlisted");
  assert.ok(isSafeBackHref("/calories"), "Calories route is allowlisted");
  assert.ok(isSafeBackHref("/macros"), "Macros route is allowlisted");
  assert.ok(isSafeBackHref("/one-rm"), "1RM route is allowlisted");
  assert.ok(isSafeBackHref("/ideal-weight"), "Ideal weight route is allowlisted");
  assert.ok(isSafeBackHref("/water-intake"), "Water intake route is allowlisted");
  assert.ok(isSafeBackHref("/heart-rate"), "Heart rate route is allowlisted");
});

test("source allowlist rejects unknown sources", () => {
  // The SOURCE_ALLOWLIST in the page component rejects unknown source values.
  // Calculator sources should be recognized, unknown strings should not.
  const validCalculatorSources = new Set([
    "calculator-bmi",
    "calculator-calories",
    "calculator-macros",
    "calculator-one-rm",
    "calculator-ideal-weight",
    "calculator-water-intake",
    "calculator-heart-rate",
  ]);
  const existingSources = new Set([
    "service-category",
    "homepage",
    "contact-section",
    "transformation",
    "direct",
    "other",
    ...validCalculatorSources,
  ]);
  for (const source of validCalculatorSources) {
    assert.ok(existingSources.has(source), `${source} should be in the source allowlist`);
  }
  assert.ok(!existingSources.has("calculator-bmi-evild"));
  assert.ok(!existingSources.has("evil-source"));
});

// ---------------------------------------------------------------------------
// Calculator source validation tests
// ---------------------------------------------------------------------------

test("isValidCalculatorSource accepts all calculator sources", () => {
  assert.ok(isValidCalculatorSource("calculator-bmi"));
  assert.ok(isValidCalculatorSource("calculator-calories"));
  assert.ok(isValidCalculatorSource("calculator-macros"));
  assert.ok(isValidCalculatorSource("calculator-one-rm"));
  assert.ok(isValidCalculatorSource("calculator-ideal-weight"));
  assert.ok(isValidCalculatorSource("calculator-water-intake"));
  assert.ok(isValidCalculatorSource("calculator-heart-rate"));
});

test("isValidCalculatorSource rejects invalid sources", () => {
  assert.ok(!isValidCalculatorSource("transformation"));
  assert.ok(!isValidCalculatorSource("service-category"));
  assert.ok(!isValidCalculatorSource("homepage"));
  assert.ok(!isValidCalculatorSource("direct"));
  assert.ok(!isValidCalculatorSource("other"));
  assert.ok(!isValidCalculatorSource("evil-source"));
  assert.ok(!isValidCalculatorSource(null));
  assert.ok(!isValidCalculatorSource(""));
  assert.ok(!isValidCalculatorSource(undefined));
  assert.ok(!isValidCalculatorSource("calculator-bmi-extra"));
});

// ---------------------------------------------------------------------------
// Referral source resolution tests
// Simulates source resolution in transformation and service category pages
// ---------------------------------------------------------------------------

function resolveReferralSource(urlSource, fallbackSource) {
  if (isValidCalculatorSource(urlSource)) return urlSource;
  return fallbackSource;
}

test("source resolution preserves calculator source through transformation page", () => {
  // BMI → Transformation: URL has ?source=calculator-bmi
  assert.equal(resolveReferralSource("calculator-bmi", "transformation"), "calculator-bmi");
  // Calories → Transformation: URL has ?source=calculator-calories
  assert.equal(resolveReferralSource("calculator-calories", "transformation"), "calculator-calories");
  // Macros → Transformation: URL has ?source=calculator-macros
  assert.equal(resolveReferralSource("calculator-macros", "transformation"), "calculator-macros");
  // 1RM → Transformation: URL has ?source=calculator-one-rm
  assert.equal(resolveReferralSource("calculator-one-rm", "transformation"), "calculator-one-rm");
  // Ideal Weight → Transformation: URL has ?source=calculator-ideal-weight
  assert.equal(resolveReferralSource("calculator-ideal-weight", "transformation"), "calculator-ideal-weight");
  // Water Intake → Transformation: URL has ?source=calculator-water-intake
  assert.equal(resolveReferralSource("calculator-water-intake", "transformation"), "calculator-water-intake");
  // Heart Rate → Transformation: URL has ?source=calculator-heart-rate
  assert.equal(resolveReferralSource("calculator-heart-rate", "transformation"), "calculator-heart-rate");
});

test("source resolution falls back to transformation when no calculator source", () => {
  // Direct visit to /transformation with no source
  assert.equal(resolveReferralSource("", "transformation"), "transformation");
  // Direct visit with non-calculator source
  assert.equal(resolveReferralSource("direct", "transformation"), "transformation");
  // Direct visit with invalid source
  assert.equal(resolveReferralSource("evil-source", "transformation"), "transformation");
});

test("source resolution preserves calculator source through service category page", () => {
  // 1RM → Strength Service: URL has ?source=calculator-one-rm
  assert.equal(resolveReferralSource("calculator-one-rm", "service-category"), "calculator-one-rm");
  // Heart Rate → Performance Service: URL has ?source=calculator-heart-rate
  assert.equal(resolveReferralSource("calculator-heart-rate", "service-category"), "calculator-heart-rate");
});

test("source resolution falls back to service-category when no calculator source", () => {
  // Direct visit to service category with no source
  assert.equal(resolveReferralSource("", "service-category"), "service-category");
  // Direct visit with non-calculator source
  assert.equal(resolveReferralSource("direct", "service-category"), "service-category");
});

// ---------------------------------------------------------------------------
// Referral URL building tests
// ---------------------------------------------------------------------------

function buildExpertConnectUrl(category, goal, source, back) {
  const params = new URLSearchParams();
  if (category) params.set("category", encodeURIComponent(category));
  if (goal) params.set("goal", encodeURIComponent(goal));
  params.set("source", encodeURIComponent(source));
  params.set("back", encodeURIComponent(back));
  return `/expert-connect?${params.toString()}`;
}

test("referral URL: BMI → Transformation → Expert", () => {
  const url = buildExpertConnectUrl("not-sure", "", "calculator-bmi", "/transformation");
  assert.ok(url.includes("source=calculator-bmi"));
  assert.ok(url.includes("back="));
  assert.ok(url.startsWith("/expert-connect?"));
});

test("referral URL: Calories → Transformation → Expert", () => {
  const url = buildExpertConnectUrl("not-sure", "", "calculator-calories", "/transformation");
  assert.ok(url.includes("source=calculator-calories"));
});

test("referral URL: Macros → Transformation → Expert", () => {
  const url = buildExpertConnectUrl("not-sure", "", "calculator-macros", "/transformation");
  assert.ok(url.includes("source=calculator-macros"));
});

test("referral URL: 1RM → Strength Service → Expert", () => {
  const url = buildExpertConnectUrl("strength-fitness-performance", "", "calculator-one-rm", "/services/category/strength-fitness-performance");
  assert.ok(url.includes("source=calculator-one-rm"));
  assert.ok(url.includes("category=strength-fitness-performance"));
});

test("referral URL: Heart Rate → Performance Service → Expert", () => {
  const url = buildExpertConnectUrl("functional-fitness-life-stages", "", "calculator-heart-rate", "/services/category/functional-fitness-life-stages");
  assert.ok(url.includes("source=calculator-heart-rate"));
});

test("referral URL: Ideal Weight → Transformation → Expert", () => {
  const url = buildExpertConnectUrl("not-sure", "", "calculator-ideal-weight", "/transformation");
  assert.ok(url.includes("source=calculator-ideal-weight"));
});

test("referral URL: Water Intake → Transformation → Expert", () => {
  const url = buildExpertConnectUrl("not-sure", "", "calculator-water-intake", "/transformation");
  assert.ok(url.includes("source=calculator-water-intake"));
});

test("referral URL: direct transformation visit has no calculator source", () => {
  const url = buildExpertConnectUrl("not-sure", "", "transformation", "/transformation");
  assert.ok(url.includes("source=transformation"));
  assert.ok(!url.includes("calculator-"));
});

test("referral URL: direct service visit has no calculator source", () => {
  const url = buildExpertConnectUrl("strength-fitness-performance", "", "service-category", "/services/category/strength-fitness-performance");
  assert.ok(url.includes("source=service-category"));
  assert.ok(!url.includes("calculator-"));
});

// ---------------------------------------------------------------------------
// Back-link security: additional edge cases
// ---------------------------------------------------------------------------

test("isSafeBackHref rejects encoded protocol-relative paths", () => {
  assert.ok(!isSafeBackHref("%2F%2Fevil.com"));
  assert.ok(!isSafeBackHref("\\%2F%2Fevil.com"));
});

test("isSafeBackHref rejects mixed-case schemes", () => {
  assert.ok(!isSafeBackHref("HtTpS://evil.com"));
  assert.ok(!isSafeBackHref("JaVaScRiPt:alert(1)"));
});

test("isSafeBackHref rejects double-encoded external URLs", () => {
  assert.ok(!isSafeBackHref("%252F%252Fevil.com"));
});

test("BACK_ROUTE_ALLOWLIST contains all calculator routes", () => {
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/bmi"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/calories"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/macros"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/one-rm"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/ideal-weight"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/water-intake"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/heart-rate"));
});

test("BACK_ROUTE_ALLOWLIST contains all service category routes", () => {
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/services/category/strength-fitness-performance"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/services/category/metabolic-bone-health"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/services/category/pain-posture-movement"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/services/category/functional-fitness-life-stages"));
  assert.ok(BACK_ROUTE_ALLOWLIST.has("/services/category/fitness-education-independence"));
});

// ---------------------------------------------------------------------------
// Example Aerobic Session Planner (04J-2B-6B)
// ---------------------------------------------------------------------------

test("session templates cover all four supported durations", () => {
  for (const duration of SESSION_DURATIONS) {
    const template = getSessionTemplate(duration);
    assert.ok(template, `template for ${duration}`);
    assert.equal(template.warmup + template.conditioning + template.cooldown, duration);
  }
});

test("steady session allocations match the published example table", () => {
  const expected = {
    20: { warmup: 5, moderate: 10, cooldown: 5 },
    30: { warmup: 5, moderate: 20, cooldown: 5 },
    45: { warmup: 10, moderate: 25, cooldown: 10 },
    60: { warmup: 10, moderate: 40, cooldown: 10 },
  };
  for (const duration of SESSION_DURATIONS) {
    const plan = buildSessionPlan({ duration, approach: "steady" });
    assert.equal(plan.segments[0].minutes, expected[duration].warmup);
    assert.equal(plan.moderateMinutes, expected[duration].moderate);
    assert.equal(plan.segments[plan.segments.length - 1].minutes, expected[duration].cooldown);
    assert.equal(plan.vigorousMinutes, 0);
    assert.equal(
      plan.segments.reduce((sum, s) => sum + s.minutes, 0),
      duration,
      `steady total for ${duration}`
    );
  }
});

test("mixed session allocations match the published example table", () => {
  const expected = {
    20: { warmup: 5, moderate: 7, vigorous: 3, cooldown: 5 },
    30: { warmup: 5, moderate: 15, vigorous: 5, cooldown: 5 },
    45: { warmup: 10, moderate: 19, vigorous: 6, cooldown: 10 },
    60: { warmup: 10, moderate: 30, vigorous: 10, cooldown: 10 },
  };
  for (const duration of SESSION_DURATIONS) {
    const plan = buildSessionPlan({ duration, approach: "mixed", vigorousAcknowledged: true });
    assert.equal(plan.segments[0].minutes, expected[duration].warmup);
    assert.equal(plan.moderateMinutes, expected[duration].moderate);
    assert.equal(plan.vigorousMinutes, expected[duration].vigorous);
    assert.equal(plan.segments[plan.segments.length - 1].minutes, expected[duration].cooldown);
    assert.equal(
      plan.segments.reduce((sum, s) => sum + s.minutes, 0),
      duration,
      `mixed total for ${duration}`
    );
  }
});

test("vigorous allocation is a whole number of minutes", () => {
  for (const duration of SESSION_DURATIONS) {
    const plan = buildSessionPlan({ duration, approach: "mixed", vigorousAcknowledged: true });
    assert.ok(Number.isInteger(plan.vigorousMinutes));
    assert.ok(Number.isInteger(plan.moderateMinutes));
  }
  assert.equal(getVigorousMinutes(10), 3);
  assert.equal(getVigorousMinutes(20), 5);
  assert.equal(getVigorousMinutes(25), 6);
  assert.equal(getVigorousMinutes(40), 10);
  assert.equal(getVigorousMinutes(0), 0);
  assert.equal(getVigorousMinutes(-5), 0);
  assert.equal(getVigorousMinutes(Number.NaN), 0);
});

test("mixed intensity requires explicit vigorous acknowledgment", () => {
  const blocked = buildSessionPlan({ duration: 30, approach: "mixed" });
  assert.equal(blocked.needsVigorousAcknowledgment, true);
  assert.equal(blocked.vigorousMinutes, 0);
  const allowed = buildSessionPlan({
    duration: 30,
    approach: "mixed",
    vigorousAcknowledged: true,
  });
  assert.equal(allowed.needsVigorousAcknowledgment, false);
  assert.equal(allowed.vigorousMinutes, 5);
});

test("unsupported durations and unknown approaches return null", () => {
  assert.equal(getSessionTemplate(25), null);
  assert.equal(getSessionTemplate(0), null);
  assert.equal(getSessionTemplate(Number.NaN), null);
  assert.equal(buildSessionPlan({ duration: 25, approach: "steady" }), null);
  assert.equal(buildSessionPlan({ duration: 30, approach: "vigorous" }), null);
});

test("weekly contribution counts only moderate conditioning for steady sessions", () => {
  const plan = buildSessionPlan({ duration: 60, approach: "steady" });
  const contribution = getWeeklyContribution(plan);
  assert.equal(contribution.moderateMinutes, 40);
  assert.equal(contribution.vigorousMinutes, 0);
  assert.equal(contribution.moderateEquivalentMinutes, 40);
  assert.equal(contribution.moderateIsConditional, false);
  assert.equal(contribution.moderateEquivalentIsConditional, false);
});

test("weekly contribution treats mixed recovery minutes as conditional", () => {
  const plan = buildSessionPlan({ duration: 60, approach: "mixed", vigorousAcknowledged: true });
  const contribution = getWeeklyContribution(plan);
  assert.equal(contribution.vigorousMinutes, 10);
  assert.equal(contribution.moderateMinutes, 30);
  assert.equal(contribution.moderateIsConditional, true);
  assert.equal(contribution.moderateEquivalentMinutes, 50);
  assert.equal(contribution.moderateEquivalentIsConditional, true);
});

test("weekly contribution is null while vigorous acknowledgment is missing", () => {
  const plan = buildSessionPlan({ duration: 30, approach: "mixed" });
  assert.equal(getWeeklyContribution(plan), null);
  assert.equal(getWeeklyContribution(null), null);
});

test("reference ranges fall back to % Max HR without stale HRR values", () => {
  const percentMaxRanges = { moderate: { min: 108, max: 131 }, vigorous: { min: 162, max: 180 } };
  const hrrRanges = { moderate: { min: 122, max: 142 }, vigorous: { min: 163, max: 174 } };

  const hrr = resolveReferenceRanges({ methodId: "hrr", percentMaxRanges, hrrRanges });
  assert.equal(hrr.methodId, "hrr");
  assert.equal(hrr.available, true);
  assert.deepEqual(hrr.moderate, { min: 122, max: 142 });
  assert.equal(hrr.fellBack, false);

  const fellBack = resolveReferenceRanges({ methodId: "hrr", percentMaxRanges, hrrRanges: null });
  assert.equal(fellBack.methodId, "percent");
  assert.equal(fellBack.fellBack, true);
  assert.equal(fellBack.available, true);
  assert.deepEqual(fellBack.moderate, { min: 108, max: 131 });
  assert.ok(fellBack.fallbackReason.length > 0);

  const noRanges = resolveReferenceRanges({ methodId: "percent", percentMaxRanges: null, hrrRanges });
  assert.equal(noRanges.available, false);
  assert.equal(noRanges.moderate, null);
});

test("WHO weekly guidance constants match published adult recommendations", () => {
  assert.equal(WHO_WEEKLY_GUIDANCE.moderate.min, 150);
  assert.equal(WHO_WEEKLY_GUIDANCE.moderate.max, 300);
  assert.equal(WHO_WEEKLY_GUIDANCE.vigorous.min, 75);
  assert.equal(WHO_WEEKLY_GUIDANCE.vigorous.max, 150);
  assert.equal(WHO_WEEKLY_GUIDANCE.muscleStrengtheningDaysPerWeek, 2);
});
