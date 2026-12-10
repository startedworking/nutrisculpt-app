import assert from "node:assert/strict";
import test from "node:test";
import {
  bmiHealthyRangeKg, calculateHrrRanges, calculateMacros, calculatePercentMaxRanges, classifyBMI, estimateOneRM,
  kgToLb, literToFlOzHydration, validateCustomExerciseName,
} from "../lib/calculators.mjs";
import { bmiGaugeAngle, formatAdultBmi, speakBmi } from "../lib/bmi-display.mjs";
import {
  CALCULATOR_IMAGES, bmiImageResult, calculatorImageModel, calorieImageResult, dailyWaterImageResult,
  describeCalculatorImage, exerciseWaterImageResult, heartRateImageResult, macroImageResult,
  referenceWeightImageResult, strengthImageResult,
} from "../lib/calculator-image-model.mjs";
import { calculatorShareLink, canShareCalculatorImage, copyCalculatorLink } from "../lib/calculator-sharing.mjs";
import {
  energyComparison, heartRateSpectrum, referenceWeightRuler, strengthLadder, strengthLoad, waterVessel,
} from "../lib/calculator-visuals.mjs";

for (const threshold of [18.5, 25, 30, 35, 40]) {
  test(`BMI formatting retains the raw class immediately around ${threshold}`, () => {
    const below = threshold - 0.0001;
    const above = threshold + 0.0001;
    assert.equal(formatAdultBmi(below), `<${threshold}`);
    assert.equal(speakBmi(formatAdultBmi(below)), `less than ${threshold}`);
    assert.equal(formatAdultBmi(threshold), String(threshold));
    assert.equal(formatAdultBmi(above), String(threshold));
    for (const bmi of [below, threshold, above]) {
      const classification = classifyBMI(bmi, true);
      const selected = bmiImageResult(bmi, true);
      assert.equal(selected.primary[0].label, classification.obesityClass?.label ?? classification.label);
      assert.equal(selected.primary[0].value, formatAdultBmi(bmi));
    }
  });
}

test("BMI ordinary rounding, extra precision and clipped visual are separate", () => {
  assert.equal(formatAdultBmi(22.943), "22.9");
  assert.equal(formatAdultBmi(24.975), "24.98");
  assert.equal(formatAdultBmi(0.001), "<0.01");
  assert.equal(bmiImageResult(24.975, false), null);
  assert.equal(bmiImageResult(65, true).primary[0].value, "65");
  assert.equal(bmiImageResult(65, true).visual.aboveScale, true);
  assert.equal(bmiGaugeAngle(0), Math.PI);
  assert.equal(bmiGaugeAngle(25), Math.PI / 2);
  assert.equal(bmiGaugeAngle(81), 0);
});

test("all default and ineligible image models only contain calculator context", () => {
  for (const kind of Object.keys(CALCULATOR_IMAGES)) {
    const result = { primary: [{ label: "Sensitive result", value: "123.789" }], optional: { rows: ["private"] } };
    const neutral = calculatorImageModel(kind, result, "calculator", true);
    assert.deepEqual(neutral, calculatorImageModel(kind, null, "results", true));
    assert.match(neutral.filename, /^nutrisculpt-[a-z-]+\.png$/);
    assert.doesNotMatch(JSON.stringify(neutral), /123\.789|Sensitive result|private/);
  }
});

test("calorie estimates grant only the requested supporting display fields", () => {
  const input = { estimate: 2706, maintenance: 2956, resting: 1643, eligible: true, age: 25, height: 170, weight: 70, activity: "active" };
  const result = calorieImageResult(input);
  const lead = calculatorImageModel("calories", result, "results", false);
  assert.equal(lead.primary[0].value, "2706");
  assert.deepEqual(lead.supporting, []);
  const optional = calculatorImageModel("calories", result, "results", true);
  assert.deepEqual(optional.supporting.map(({ value }) => value), ["2956", "1643"]);
  assert.doesNotMatch(JSON.stringify(optional), /"age"|"height"|"weight"|"activity"/);
  assert.equal(calorieImageResult({ ...input, eligible: false }), null);
});

test("manual macro energy and protein per kg are excluded while shares and zero grams remain valid", () => {
  const breakdown = calculateMacros(2176.54, { protein: 0, carbs: 65, fat: 35 });
  const model = calculatorImageModel("macros", macroImageResult(
    { ...breakdown.protein, manualCalories: 2176.54, proteinPerKg: 1.53 },
    breakdown.carbs, breakdown.fat,
  ), "results", true);
  assert.equal(model.primary[0].value, "0");
  assert.deepEqual(model.visual.shares, [0, 65, 35]);
  assert.deepEqual(model.supporting.map(({ value }) => value), ["0", "65", "35"]);
  assert.doesNotMatch(JSON.stringify(model), /2176\.54|1\.53|calories|perKg/i);
});

test("strength requires supported repetitions and opts in separately to a predefined name", () => {
  assert.equal(strengthImageResult(80, "metric", 1, "Bench Press"), null);
  assert.equal(strengthImageResult(80, "metric", 17, "Bench Press"), null);
  assert.equal(strengthImageResult(0.49, "metric", 5, "Bench Press"), null);
  assert.equal(strengthImageResult(107, "metric", 10, "Synthetic private lift").optional, null);
  const result = strengthImageResult(235, "imperial", 10, "Bench Press");
  assert.equal(result.primary[0].unit, "lb");
  assert.deepEqual(calculatorImageModel("one-rm", result, "results", false).supporting, []);
  const selected = calculatorImageModel("one-rm", result, "results", true);
  assert.equal(selected.supporting[0].value, "Bench Press");
  assert.doesNotMatch(describeCalculatorImage(selected), /10 reps|entered load/i);
});

test("custom names are trimmed, validated at the export boundary, and included only after name opt-in", () => {
  for (const name of ["Chest Press", "T-Bar Row", "45° Leg Press", "DB Chest Press", "Alternating DB Press", "ضغط الصدر", "लेग प्रेस", "نیم\u200cپرس", "<b>Press</b>"]) {
    const result = strengthImageResult(112.5, "metric", 5, "Other", ` ${name} `);
    assert.equal(validateCustomExerciseName(` ${name} `), name);
    assert.equal(result.optional.label, `Include the exercise name — ${name}`);
    const neutral = calculatorImageModel("one-rm", result, "calculator", true);
    const unnamed = calculatorImageModel("one-rm", result, "results", false);
    const named = calculatorImageModel("one-rm", result, "results", true);
    assert.equal(JSON.stringify(neutral).includes(name), false);
    assert.equal(JSON.stringify(unnamed).includes(name), false);
    assert.deepEqual(unnamed.visual, named.visual);
    assert.deepEqual(named.supporting, [{ label: "Exercise", value: name, unit: "" }]);
    assert.ok(describeCalculatorImage(named).includes(`Exercise: ${name}.`));
    assert.match(describeCalculatorImage(named), /Estimated one-rep maximum: 112\.5 kg.*100% 112\.5 kg.*Estimated using the Brzycki equation\./);
    assert.equal(named.filename, "nutrisculpt-one-rm.png");
  }
  assert.equal(strengthImageResult(100, "metric", 1, "Other", "Chest Press"), null);
  assert.equal(strengthImageResult(112.5, "metric", 5, "Squat", "Chest Press").optional.rows[0].value, "Squat");
});

test("blank, overlong, placeholder and unsafe custom names cannot enter the strength export model", () => {
  const invalid = [
    undefined, "", "   ", "Other", " other ", "W".repeat(21), "Chest\nPress", "Chest Press\r", "Chest\tPress",
    "Chest\u0000Press", "Chest\u007fPress", "Chest\u0085Press", "Chest\u2028Press", "Chest\u2029Press",
    "Chest\u202ePress", "Chest\u2067Press", "Chest\u200fPress", "Chest\u200bPress", "Chest\ud800Press", "\u200d",
  ];
  for (const name of invalid) {
    assert.equal(validateCustomExerciseName(name), "");
    const result = strengthImageResult(112.5, "metric", 5, "Other", name);
    assert.equal(result.optional, null);
    assert.deepEqual(calculatorImageModel("one-rm", result, "results", true).supporting, []);
  }
});

test("the displayed strength estimate matches its 100% load in both units", () => {
  for (const [weight, repetitions, kg, lb] of [[100, 5, "112.5", "248"], [80, 5, "90", "198.4"], [80, 10, "106.7", "235.2"]]) {
    const rawKg = estimateOneRM(weight, repetitions);
    for (const [system, expected] of [["metric", kg], ["imperial", lb]]) {
      const { primary: [primary], visual } = strengthImageResult(rawKg, system, repetitions, "Squat");
      assert.equal(primary.value, expected);
      assert.equal(visual.entries[0].percent, 100);
      assert.equal(String(visual.entries[0].load), expected);
    }
  }
  const unrounded = strengthImageResult(estimateOneRM(100.3, 6), "metric", 6, "Squat");
  assert.equal(unrounded.primary[0].value, "116.5");
  assert.equal(unrounded.visual.entries[1].load, 104.8);
});

test("reference weight describes rounded weight endpoints and the exact exclusive BMI boundary", () => {
  const result = referenceWeightImageResult(117.9, 159.3, "imperial", true);
  assert.deepEqual(result.primary[0], { label: "Approximate weight range", value: "117.9–159.3", unit: "lb" });
  assert.match(result.note, /Rounded weight endpoints for adult BMI 18\.5 to under 25/);
  assert.match(result.privacy, /height/);
  assert.equal(referenceWeightImageResult(117.9, 159.3, "imperial", false), null);
});

test("water modes retain daily total and true zero and restrict recovery support to the supplied short-window range", () => {
  assert.equal(dailyWaterImageResult("2.485", "metric").primary[0].value, "2.485");
  assert.equal(dailyWaterImageResult("84.0", "imperial").primary[0].unit, "US fl oz/day");
  assert.equal(dailyWaterImageResult(undefined, "metric"), null);
  assert.equal(exerciseWaterImageResult(undefined, "metric"), null);
  const zero = exerciseWaterImageResult("0.0", "imperial", { min: "1.25", max: "1.5" });
  assert.equal(zero.primary[0].value, "0.0");
  assert.equal(zero.optional, null);
  assert.equal(exerciseWaterImageResult("1", "metric", null).optional, null);
  const short = exerciseWaterImageResult("1", "metric", { min: "1.25", max: "1.5" });
  assert.deepEqual(calculatorImageModel("exercise-hydration", short, "results", false).supporting, []);
  assert.match(describeCalculatorImage(calculatorImageModel("exercise-hydration", short, "results", true)), /1\.25–1\.5 L/);
});

test("heart-rate share policy excludes entered max, resting pulse and reserve ranges", () => {
  const ranges = { moderate: { min: 117, max: 135 }, vigorous: { min: 137, max: 173 }, resting: 63, hrr: { min: 108, max: 131 } };
  assert.equal(heartRateImageResult(180, ranges, true), null);
  const model = calculatorImageModel("heart-rate", heartRateImageResult(180, ranges, false), "results", true);
  assert.deepEqual(model.supporting.map(({ value }) => value), ["117–135", "137–173"]);
  assert.match(describeCalculatorImage(model), /Predicted maximum heart rate: 180 bpm/);
  assert.doesNotMatch(JSON.stringify(model), /108|131|Resting heart rate|Karvonen|Heart Rate Reserve/);
});

test("energy bars use unrounded values on a common zero scale and combine equal maintenance", () => {
  const energy = { resting: 1642.5, maintenance: 2956.14 };
  for (const adjustment of [-250, 0, 250]) {
    const value = energy.maintenance + adjustment;
    const comparison = energyComparison({ ...energy, estimate: value });
    assert.deepEqual(comparison.axis.ticks, [0, 1000, 2000, 3000, 4000]);
    assert.equal(comparison.entries.at(-1).value, value);
    assert.equal(comparison.entries[0].value, energy.resting);
    assert.equal(comparison.entries.some(({ id }) => id === "maintenance"), adjustment !== 0);
  }
  assert.equal(energyComparison({ estimate: 1900 }), null);
  assert.ok(energyComparison({ estimate: 5800, resting: 2895 }).axis.end >= 5800);
});

test("withheld calorie figures cannot change any portion of the export model", () => {
  const def = { estimate: 2706.19, eligible: true };
  const result = (maintenance, resting) => calorieImageResult({ ...def, maintenance, resting });
  const deficit = result(2956.19, 1642.51);
  const surplus = result(2456.19, 1791.37);
  const primary = calculatorImageModel("calories", deficit, "results", false);
  assert.deepEqual(primary, calculatorImageModel("calories", surplus, "results", false));
  assert.equal(primary.visual, undefined);
  const detailed = calculatorImageModel("calories", deficit, "results", true);
  assert.deepEqual(detailed.visual.entries.map(({ value }) => value), [1643, 2956, 2706]);
  assert.doesNotMatch(JSON.stringify(detailed), /2956\.19|1642\.51|2706\.19/);
  const maintenance = result(def.estimate, 1642.51);
  assert.doesNotMatch(describeCalculatorImage(calculatorImageModel("calories", maintenance, "results", false)), /maintenance EER/);
  assert.match(describeCalculatorImage(calculatorImageModel("calories", maintenance, "results", true)), /equals maintenance EER/);
});

test("macro geometry follows decimal energy shares independently of gram and energy text", () => {
  const shares = { protein: 20.125, carbs: 45.375, fat: 34.5 };
  const split = calculateMacros(2176.54, shares);
  const result = macroImageResult(split.protein, split.carbs, split.fat);
  const image = calculatorImageModel("macros", result, "results", false);
  assert.deepEqual(image.visual.shares, Object.values(shares));
  assert.deepEqual(image.primary.map(({ value }) => value), ["110", "247", "83"]);
  assert.deepEqual(image.supporting, []);
});

test("strength loads use the unrounded prediction, and only approved ladder entries enter the image", () => {
  const first = estimateOneRM(87, 10);
  assert.deepEqual(strengthLadder(first, "kg").entries, [
    { percent: 100, load: 116 }, { percent: 90, load: 104.4 }, { percent: 80, load: 92.8 },
    { percent: 70, load: 81.2 }, { percent: 60, load: 69.6 },
  ]);
  assert.equal(strengthLoad(first, 75.5).kg, 87.6);
  const next = estimateOneRM(80, 10);
  assert.equal(strengthLadder(next, "kg").entries[1].load, 96);
  assert.equal(strengthLadder(next, "lb").entries[1].load, 211.6);
  const model = calculatorImageModel("one-rm", strengthImageResult(next, "imperial", 10, "Bench Press"), "results", false);
  assert.deepEqual(model.visual, strengthLadder(next, "lb"));
  assert.match(describeCalculatorImage(model), /90% 211\.6 lb/);
  assert.doesNotMatch(JSON.stringify(model), new RegExp(`${next}|Bench Press|selected|repetitions"`));
});

test("reference weight intervals change position and span on the same scale, and public geometry uses rounded endpoints only", () => {
  const short = bmiHealthyRangeKg(160);
  const tall = bmiHealthyRangeKg(190);
  const first = referenceWeightRuler(short.min, short.max, "kg", 56.32);
  const second = referenceWeightRuler(tall.min, tall.max, "kg", 79.42);
  assert.deepEqual(first.axis, second.axis);
  assert.deepEqual(first.axis.ticks, [0, 30, 60, 90, 120]);
  assert.ok(first.lower < second.lower);
  assert.ok(first.upper - first.lower < second.upper - second.lower);
  const giant = bmiHealthyRangeKg(260);
  assert.ok(referenceWeightRuler(giant.min, giant.max, "kg").axis.end >= giant.max);

  const model = calculatorImageModel("ideal-weight", referenceWeightImageResult(
    kgToLb(tall.min), kgToLb(tall.max), "imperial", true,
  ), "results", true);
  assert.equal(model.visual.lower, 147.2);
  assert.equal(model.visual.upper, 199);
  assert.equal(model.visual.bmi22, undefined);
  assert.match(model.note, /BMI 18\.5 to under 25/);
});

test("water vessels use labelled volume scales, expand for large valid results, and distinguish zero from invalid", () => {
  assert.deepEqual(waterVessel(2.485, "L", true).axis.ticks, [0, 1, 2, 3, 4]);
  assert.equal(waterVessel(3.905, "L", true).volume, 3.905);
  assert.ok(waterVessel(5.68, "L", true).axis.end > 5.68);
  assert.ok(waterVessel(literToFlOzHydration(3.905), "US fl oz", true).axis.end >= 132);
  assert.equal(waterVessel(0, "L", false).volume, 0);
  assert.equal(waterVessel(null, "L", false), null);
  assert.equal(waterVessel(-1, "L", false), null);
  const result = exerciseWaterImageResult("1.01", "metric", { min: "1.26", max: "1.52" });
  const basic = calculatorImageModel("exercise-hydration", result, "results", false);
  const recovery = calculatorImageModel("exercise-hydration", result, "results", true);
  assert.deepEqual(basic.visual, recovery.visual);
  assert.doesNotMatch(JSON.stringify(basic), /1\.26|1\.52|Short recovery/);
});

test("heart-rate spectra preserve each method's exact endpoints and positive gaps", () => {
  const maximum = 180;
  const percentMax = calculatePercentMaxRanges(maximum);
  const reserve = heartRateSpectrum(maximum, calculateHrrRanges(maximum, 60));
  const percent = heartRateSpectrum(maximum, percentMax);
  assert.deepEqual(percent.axis, reserve.axis);
  assert.deepEqual(percent.bands.map(({ min, max }) => [min, max]), [[117, 135], [137, 173]]);
  assert.deepEqual(reserve.bands.map(({ min, max }) => [min, max]), [[108, 131], [132, 167]]);
  assert.ok(heartRateSpectrum(250, calculatePercentMaxRanges(250)).axis.end >= 250);

  const result = heartRateImageResult(maximum, { ...percentMax, resting: 60, reserve }, false);
  assert.equal(calculatorImageModel("heart-rate", result, "results", false).visual, undefined);
  assert.deepEqual(calculatorImageModel("heart-rate", result, "results", true).visual, percent);
  assert.equal(heartRateImageResult(250, calculatePercentMaxRanges(250), true), null);
});

test("public calculator links only use an explicitly configured HTTPS origin and a known route", () => {
  const origin = "https://fitness.example.org";
  assert.equal(calculatorShareLink(`${origin}/`, "bmi"), `${origin}/bmi`);
  assert.equal(calculatorShareLink(origin, "exercise-hydration"), `${origin}/water-intake`);
  assert.equal(calculatorShareLink(origin, "bmi?weight=80"), null);
  for (const bad of [undefined, "", "https://localhost", "https://127.0.0.1", "https://172.16.0.1", "https://[::1]",
    "https://app.internal", "https://build-branch.vercel.app", "https://build.pages.dev", "https://a.dev.local",
    "http://fitness.example.org", `${origin}:8443`, `${origin}/some/path`, `${origin}?age=35`, `${origin}#age35`, "https://user@fitness.example.org"]) {
    assert.equal(calculatorShareLink(bad, "bmi"), null);
  }
});

test("clipboard only receives the generic link and reports unavailability and rejection accurately", async () => {
  const link = calculatorShareLink("https://fitness.example.org", "macros");
  let copied;
  assert.equal(await copyCalculatorLink(link, { writeText: async (value) => { copied = value; } }), true);
  assert.equal(copied, "https://fitness.example.org/macros");
  assert.equal(await copyCalculatorLink(null, { writeText: () => assert.fail("unexpected copy") }), false);
  assert.equal(await copyCalculatorLink(link), false);
  assert.equal(await copyCalculatorLink(link, { writeText: () => Promise.reject(new Error("permission denied")) }), false);
});

test("native capability is checked on the actual PNG file and handles unavailable or throwing checks", () => {
  const file = new File([new Blob(["fixture"], { type: "image/png" })], "nutrisculpt-bmi.png", { type: "image/png" });
  assert.equal(canShareCalculatorImage(file, {}), false);
  assert.equal(canShareCalculatorImage(file, { share() {} }), false);
  assert.equal(canShareCalculatorImage(file, { share() {}, canShare: ({ files }) => files[0] === file }), true);
  assert.equal(canShareCalculatorImage(file, { share() {}, canShare: () => { throw new Error("disabled"); } }), false);
});
