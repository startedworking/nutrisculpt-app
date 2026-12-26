import { test, expect } from "@playwright/test";
import { closeCalculatorShare, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

/*
 * NutriSculpt — 04E-2F targeted scientific integration coverage.
 *
 * High-risk scientific flows only. Full Desktop + Mobile site regression is
 * deferred to 04J Release Readiness. These tests run against the production
 * build served by `npm run start` (http://localhost:3000), NOT the broken
 * Turbopack dev server.
 */

test("R1-C2 energy rejects both invalid pairs and keeps maintenance independent of the 1014 example", async ({ page }) => {
  await page.goto("/calories");
  const age = page.getByLabel("Age", { exact: true });
  const weight = page.getByLabel("Weight (kg)");
  const height = page.getByLabel("Height(cm)");
  const values = page.locator("[data-result-value]");
  const chart = page.locator('[data-chart="energy"]');
  const stage = page.locator("#nutrition-stage");
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator("#calories-activity").selectOption("inactive");
  await page.locator("#calories-goal").selectOption("-500");
  await stage.selectOption("neither");
  for (const [years, kg, cm] of [["70", "30", "1.6"], ["120", "20", "50"]]) {
    await age.fill(years);
    await weight.fill(kg);
    await height.fill(cm);
    await height.blur();
    await expect(values).toHaveCount(0);
    await expect(chart).toHaveCount(0);
    await expect(page.getByText(/Check your measurements and units/)).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
    await closeCalculatorShare(dialog);
  }
  await age.fill("65");
  await weight.fill("45");
  await height.fill("150");
  await expect(values).toHaveText(["1514 kcal/day", "902 kcal/day"]);
  await expect(chart).toBeVisible();
  await expect(page.locator("body")).not.toContainText("1014");
  await expect(page.getByText("Example Macronutrient Distribution")).toHaveCount(0);
  const dialog = await openCalculatorShare(page);
  const preview = await selectCalculatorResults(dialog);
  await expect(preview).toHaveAttribute("alt", /Maintenance EER: 1514 kcal\/day/);
  await expect(preview).not.toHaveAttribute("alt", /1014|902|pregnan|female|breastfeed/i);
  await closeCalculatorShare(dialog);
  await page.locator("#calories-goal").selectOption("0");
  await expect(page.getByText("Example Macronutrient Distribution")).toBeVisible();
  await age.fill("79");
  await expect(values).toHaveCount(1);
  await expect(chart).toHaveCount(0);
  await expect(page.getByText(/available for ages 19–78/)).toBeVisible();
  await age.fill("65");
  await expect(values).toHaveCount(2);
  await stage.selectOption("pregnant");
  await expect(values).toHaveCount(0);
  await expect(chart).toHaveCount(0);
  const nextSteps = await page.locator("[data-next-step-card] a").evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(nextSteps).toHaveLength(3);
  expect(nextSteps.join(" ")).not.toMatch(/pregnan|breastfeed|life.?stage|neither|female/i);
  await expect(page.getByText("Example Macronutrient Distribution")).toHaveCount(0);
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: "1514" })).toHaveCount(0);
  expect(page.url()).toMatch(/\/calories$/);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/pregnan|breastfeed|neither|lifeStage/i);
});

for (const route of ["calories", "macros"]) {
  test("R1-C2 " + route + " requires applicable confirmation and complete imperial measurements", async ({ page }) => {
    await page.goto("/" + route);
    await page.getByRole("button", { name: /^Imperial/ }).click();
    await page.locator('input[name="gender"][value="female"]').check();
    await page.getByLabel("Age", { exact: true }).fill("19");
    await page.locator("#" + route + "-activity").selectOption("active");
    await page.getByLabel("Weight (lbs)").fill("140");
    const feet = page.getByLabel("Height (ft)");
    const inches = page.getByLabel("Height (in)");
    const stage = page.locator("#nutrition-stage");
    const output = page.locator("[data-result-value]");
    await feet.fill("5");
    await inches.fill("0");
    for (const value of ["", "pregnant", "breastfeeding", "both", "not_sure", "prefer_not"]) {
      await stage.selectOption(value);
      await expect(output).toHaveCount(0);
    }
    await stage.selectOption("neither");
    await expect(output.first()).toBeVisible();
    await feet.fill("5.5");
    await expect(output).toHaveCount(0);
    await feet.fill("5");
    await inches.fill("12");
    await expect(output).toHaveCount(0);
    await inches.clear();
    await expect(output).toHaveCount(0);
    await inches.fill("0");
    await expect(output.first()).toBeVisible();
    const before = await output.allTextContents();
    await page.getByRole("button", { name: /^Metric/ }).click();
    await expect(output).toHaveText(before);
    await page.locator('input[name="gender"][value="male"]').check();
    await page.locator('input[name="gender"][value="female"]').check();
    await expect(stage).toHaveValue("");
    await expect(output).toHaveCount(0);
  });
}

test("R1-C2 manual macros gate age, life stage, complete AMDR feedback and sharing", async ({ page }) => {
  await page.goto("/macros");
  await page.getByRole("radio", { name: "Enter manually" }).check();
  const stage = page.locator("#nutrition-stage");
  const age = page.getByLabel("Age", { exact: true });
  const values = page.locator("[data-result-value]");
  const positive = page.getByText(/Within adult AMDR/);
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(stage).toHaveAccessibleName("Are you currently pregnant or breastfeeding?");
  await expect(stage).toHaveAccessibleDescription(/Neither/);
  await age.focus();
  await age.press("Tab");
  await expect(stage).toBeFocused();
  await page.getByLabel("Daily Calorie Target").fill("2000");
  await expect(values).toHaveCount(0);
  await age.fill("18");
  await stage.selectOption("neither");
  await expect(values).toHaveCount(0);
  await stage.selectOption("breastfeeding");
  await age.fill("19");
  await expect(values).toHaveCount(0);
  await stage.selectOption("neither");
  await expect(values).toHaveText(["125g", "225g", "67g"]);
  await expect(positive).toBeVisible();
  await page.locator("#macros-preset").selectOption("Custom");
  await page.getByLabel("Protein %").fill("20");
  await page.getByLabel("Carbohydrates %").fill("45");
  await page.getByLabel("Fat %").fill("25");
  await expect(page.getByText(/Total: 90%/)).toBeVisible();
  await expect(positive).toHaveCount(0);
  await expect(values).toHaveCount(0);
  await expect(page.getByText("Daily Meal Distribution (Example)")).toHaveCount(0);
  let dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  await closeCalculatorShare(dialog);
  await page.getByLabel("Fat %").fill("35");
  await expect(positive).toBeVisible();
  await expect(values).toHaveText(["100g", "225g", "78g"]);
  await page.locator("#macros-preset").selectOption("Keto");
  await expect(positive).toHaveCount(0);
  await expect(page.getByText(/Outside one or more adult AMDR/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  dialog = await openCalculatorShare(page);
  const preview = await selectCalculatorResults(dialog);
  await expect(preview).toHaveAttribute("alt", /outside one or more adult macronutrient ranges/);
  await expect(preview).not.toHaveAttribute("alt", /2000|pregnan|breastfeed|neither/i);
  await closeCalculatorShare(dialog);
  await stage.selectOption("");
  await expect(values).toHaveCount(0);
  await expect(page.getByText("Daily Meal Distribution (Example)")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/pregnan|breastfeed|neither|lifeStage/i);
});

test("R1-C2 heart-rate bands, reserve fallback and entered maximum respect adult eligibility", async ({ page }) => {
  await page.goto("/heart-rate");
  const age = page.getByLabel("Age", { exact: true });
  const pulse = page.getByLabel(/Resting Heart Rate \(bpm\)/);
  const planner = page.getByRole("heading", { name: "Example Aerobic Session Planner" });
  const values = page.locator("[data-result-value]");
  const charts = page.locator('[data-chart="heart-rate"]');
  await age.fill("32");
  await expect(values).toHaveText(["186 bpm", "121 – 139 bpm", "141 – 178 bpm"]);
  await age.fill("60");
  await pulse.fill("116");
  await expect(values).toHaveText(["166 bpm", "108 – 125 bpm", "126 – 159 bpm", "136 – 145 bpm", "146 – 161 bpm"]);
  await expect(charts).toHaveCount(2);
  await page.locator("#planner-method").selectOption("hrr");
  await expect(page.getByText(/Tanaka prediction with Heart Rate Reserve/)).toBeVisible();
  await age.fill("35");
  for (const invalid of ["20", "150", "60.5", "183"]) {
    await pulse.fill(invalid);
    await expect(pulse).toHaveAttribute("aria-invalid", "true");
    await expect(charts).toHaveCount(1);
    await expect(page.locator("#planner-method")).toHaveValue("percent");
    await expect(page.getByText(/Tanaka prediction with percentage-of-maximum/)).toBeVisible();
  }
  await pulse.fill("60");
  await expect(charts).toHaveCount(2);
  await age.fill("121");
  await expect(planner).toHaveCount(0);
  await page.getByLabel("Use known max heart rate").check();
  await age.fill("12");
  const known = page.getByLabel("Known Max Heart Rate (bpm)");
  await known.fill("185");
  await expect(planner).toHaveCount(0);
  await expect(charts).toHaveCount(0);
  await expect(values).toHaveCount(0);
  await age.fill("18");
  await expect(planner).toBeVisible();
  await expect(charts).toHaveCount(2);
  await known.fill("120");
  await pulse.fill("119");
  await expect(pulse).toHaveAccessibleDescription(/too small/);
  await expect(charts).toHaveCount(1);
  await expect(page.locator("#planner-method")).toHaveValue("percent");
  const dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  await closeCalculatorShare(dialog);
  await age.clear();
  await expect(planner).toHaveCount(0);
});

test("R1-C3 imperial BMI keeps the raw category across unit switches, chart, speech and disclosure", async ({ page }) => {
  await page.goto("/bmi");
  await page.getByRole("button", { name: /^Imperial/ }).click();
  await page.getByLabel("I am 20 years of age or older.").check();
  const weight = page.getByLabel("Weight (lb)");
  const feet = page.getByPlaceholder("Feet");
  const inches = page.getByPlaceholder("Inches");
  const result = page.getByRole("region", { name: "Your BMI Result" });
  const marker = page.locator("[data-bmi-marker]");
  await weight.fill("164.4");
  await feet.fill("5");
  await inches.fill("8");
  for (const system of ["Imperial", "Metric", "Imperial"]) {
    await page.getByRole("button", { name: new RegExp("^" + system) }).click();
    await expect(result.locator("[data-result-value] span").first()).toHaveText("<25");
    await expect(result.getByRole("status")).toContainText(/less than 25.*Healthy Weight/);
    await expect(marker).toHaveCount(1);
    expect(Number(await marker.getAttribute("x2"))).toBeLessThan(108);
  }
  await expect(weight).toHaveValue("164.4");
  const dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Healthy Weight: less than 25 kg\/m²/);
  await closeCalculatorShare(dialog);
  for (const [ft, inch] of [["5.5", "8"], ["5", "15"], ["5", "-1"], ["5", ""]]) {
    await feet.fill(ft);
    await inches.fill(inch);
    await expect(result.locator("[data-result-value]")).toHaveCount(0);
    await expect(marker).toHaveCount(0);
  }
  const invalid = await openCalculatorShare(page);
  await expect(invalid.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  await closeCalculatorShare(invalid);
  await inches.fill("8");
  await expect(result.getByRole("status")).toContainText("less than 25");
});

for (const route of ["calories", "macros"]) {
  test("R1-C3 imperial " + route + " retains the original EER inputs", async ({ page }) => {
    await page.goto("/" + route);
    await page.getByRole("button", { name: /^Imperial/ }).click();
    await page.locator('input[name="gender"][value="male"]').check();
    await page.getByLabel("Age", { exact: true }).fill("35");
    await page.locator("#" + route + "-activity").selectOption("active");
    await page.getByLabel("Weight (lbs)").fill("164.4");
    await page.getByLabel("Height (ft)").fill("5");
    await page.getByLabel("Height (in)").fill("8");
    const values = page.locator("[data-result-value]");
    for (const system of ["Imperial", "Metric", "Imperial"]) {
      await page.getByRole("button", { name: new RegExp("^" + system) }).click();
      if (route === "calories") await expect(values.first()).toHaveText("2938 kcal/day");
      else await expect(values).toHaveText(["184g", "331g", "98g"]);
    }
    await expect(page.getByLabel("Weight (lbs)")).toHaveValue("164.4");
  });
}

test.describe("Scientific integration", () => {
  // ------------------------------------------------------------------
  // BMI — adult share eligibility
  // ------------------------------------------------------------------
  test("BMI: only confirmed adult results are available for disclosure", async ({ page }) => {
    await page.goto("/bmi");
    await page.getByLabel("Weight (kg)").fill("80");
    await page.getByLabel("Height (cm)").fill("175");
    await expect(page.getByText("26.1", { exact: true })).not.toBeVisible();
    let dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
    await closeCalculatorShare(dialog);

    await page.getByLabel("I am 20 years of age or older.").check();
    await expect(page.getByText("26.1", { exact: true }).first()).toBeVisible();
    dialog = await openCalculatorShare(page);
    await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Overweight: 26\.1 kg\/m²/);
  });

  // ------------------------------------------------------------------
  // Calories — adult EER without goal adjustments
  // ------------------------------------------------------------------
  test("Calories: adult age, explicit sex, DRI PAL, EER and resting comparison", async ({
    page,
  }) => {
    await page.goto("/calories");
    await page.getByLabel("Age").fill("25");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel("Height(cm)").fill("170");
    await page.locator('input[name="gender"]').first().click();
    await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");
    await page.locator('label:has-text("Goal") + select').selectOption("0");

    await expect(page.getByText("Estimated Maintenance Energy").first()).toBeVisible();
    await expect(page.getByText("Goal-Adjusted Estimate")).toHaveCount(0);
    // EER value rendered (whole kcal/day).
    await expect(page.locator("[data-result-value]")).toHaveText(["2956 kcal/day", "1643 kcal/day"]);
  });

  // ------------------------------------------------------------------
  // Macros — calculated EER mode, AMDR context, manual calories mode
  // ------------------------------------------------------------------
  test("Macros: calculated EER mode works, AMDR context appears", async ({
    page,
  }) => {
    await page.goto("/macros");
    await page.getByLabel("Age").fill("30");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel("Height (cm)").fill("175");
    await page.locator('input[name="gender"]').first().click();
    await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");

    await expect(page.getByText(/Calculated Daily Calories/)).toBeVisible();
    await expect(
      page.getByText(/adult AMDR reference ranges/)
    ).toBeVisible();
  });

  test("Macros: manual calories mode still works", async ({ page }) => {
    await page.goto("/macros");
    await page.getByRole("radio", { name: "Enter manually" }).click();
    await page.getByLabel("Age", { exact: true }).fill("25");
    await page.locator("#nutrition-stage").selectOption("neither");
    await page.getByLabel("Daily Calorie Target").fill("2000");
    await expect(page.getByLabel("Daily Calorie Target")).toBeVisible();
    await expect(page.getByLabel("Daily Calorie Target")).toHaveValue("2000");
    const distribution = page.getByRole("region", { name: "Daily Macronutrient Distribution" });
    await expect(distribution.getByText("2000 kcal/day", { exact: true })).toBeVisible();
    const carbs = distribution.getByRole("heading", { name: "Carbohydrates" });
    await expect(carbs).toBeVisible();
    await expect(carbs.locator("..").locator("[data-result-value]")).toHaveText("225g");
    await expect(carbs.locator("..")).toContainText("900 kcal/day · 45% of daily energy");
  });

  // ------------------------------------------------------------------
  // 1RM — rep policy and primary display precision
  // ------------------------------------------------------------------
  test("1RM: 10 reps allowed, 11–15 warning, 16 rejected, primary precision", async ({
    page,
  }) => {
    await page.goto("/one-rm");
    await page.getByLabel("Weight (kg)").fill("80");
    await page.getByLabel("Reps Performed").fill("10");

    // 10 reps allowed. The primary Brzycki display shows the estimate to one decimal.
    const estimate = page.getByRole("heading", { name: "Estimated one-rep maximum", exact: true });
    await expect(estimate).toBeAttached();
    await expect(page.getByText("106.7", { exact: true }).first()).toBeVisible();

    // 11–15 reps → lower-confidence caution note.
    await page.getByLabel("Reps Performed").fill("12");
    await expect(page.getByText(/Lower-confidence estimate/)).toBeVisible();

    // 16 reps → unsupported/rejected (no primary estimate shown).
    await page.getByLabel("Reps Performed").fill("16");
    await expect(page.getByText(/For a more useful 1RM estimate/)).toBeVisible();
    await expect(estimate).toHaveCount(0);
  });

  // ------------------------------------------------------------------
  // Reference Weight — age gate, sex requirement, share units
  // ------------------------------------------------------------------
  test("Reference Weight: age 19 blocked, age 20 allowed, blank sex BMI-only", async ({
    page,
  }) => {
    await page.goto("/ideal-weight");
    await page.getByLabel("Height (cm)").fill("170");

    // Age 19 → blocked.
    await page.getByLabel("Age").fill("19");
    await expect(
      page.getByText(/Reference Weight Not Available for Your Age/)
    ).toBeVisible();

    // Age 20 → allowed, BMI range works without sex.
    await page.getByLabel("Age").fill("20");
    await expect(page.getByText(/Weight-for-Height Reference Range/)).toBeVisible();
    await expect(page.getByText("53.5 - 72.3 kg").first()).toBeVisible();

    // Blank sex: BMI range works, no historical sex-specific values.
    await expect(
      page.getByText(/Historical Estimation Formulas/)
    ).not.toBeVisible();
  });

  test("Reference Weight: historical formulas require sex", async ({ page }) => {
    await page.goto("/ideal-weight");
    await page.getByLabel("Height (cm)").fill("170");
    await page.getByLabel("Age").fill("20");

    // No sex selected yet → historical section absent.
    await expect(
      page.getByText(/Historical Estimation Formulas/)
    ).not.toBeVisible();

    // Select a sex → historical formulas appear.
    await page.locator('input[name="gender"]').first().click();
    await expect(page.getByText(/Historical Estimation Formulas/)).toBeVisible();
    await expect(page.getByText(/Devine Formula/)).toBeVisible();
  });

  test("Reference Weight: Metric share unit correct, no duplicated unit", async ({
    page,
  }) => {
    await page.goto("/ideal-weight");
    await page.getByLabel("Height (cm)").fill("170");
    await page.getByLabel("Age").fill("20");
    await page.locator('input[name="gender"]').first().click();

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /53\.5–72\.3 kg/);
    await expect(preview).not.toHaveAttribute("alt", /kg kg|Ideal Weight/i);
  });

  test("Reference Weight: Imperial share unit correct, no duplicated unit", async ({
    page,
  }) => {
    await page.goto("/ideal-weight");
    await page.getByRole("button", { name: /Imperial/ }).click();
    await page.getByLabel("Height (ft)").fill("5");
    await page.getByLabel("Height (in)").fill("7");
    await page.getByLabel("Age").fill("20");
    await page.locator('input[name="gender"]').first().click();

    await expect(page.getByText(/Weight-for-Height Reference Range/)).toBeVisible();
    await expect(page.getByText(/\d+(\.\d+)? - \d+(\.\d+)? lbs/).first()).toBeVisible();

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /118\.1–159\.6 lb/);
    await expect(preview).not.toHaveAttribute("alt", /lb lb|lb kg|Ideal Weight/i);
  });

  // ------------------------------------------------------------------
  // Water — distinguish the observational estimate from population adequate intakes.
  // ------------------------------------------------------------------
  test("Water: age 19+ and life-stage gates protect the 3.7 L and 2.7 L comparisons", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    const reference = page.getByRole("region", { name: "Weight-based survey comparison" });
    const table = page.getByRole("table", { name: "National Academies adequate intakes for total water" });
    await page.getByRole("radio", { name: /^male$/i }).check();
    await page.getByLabel("Body weight (kg)").fill("70");
    await expect(reference).toHaveCount(0);
    await expect(table).toHaveCount(0);

    await page.getByRole("checkbox", { name: "I am 19 years of age or older." }).check();
    await expect(reference.locator("[data-result-value]")).toHaveText("Approximately 2.5 L/day");
    await expect(table.getByRole("row", { name: /Adult male/ }).getByRole("cell", { name: "3.7 L/day" })).toBeVisible();

    await page.getByRole("radio", { name: /^female$/i }).check();
    await expect(page.getByText(/Select a life stage above/)).toBeVisible();
    await expect(reference).toHaveCount(0);
    await expect(table).toHaveCount(0);
    await page.getByRole("radio", { name: "Neither", exact: true }).check();
    await expect(reference.locator("[data-result-value]")).toHaveText("Approximately 2.5 L/day");
    await expect(table.getByRole("row", { name: /Adult female/ }).getByRole("cell", { name: "2.7 L/day" })).toBeVisible();
  });

  test("Water: blank sex requires life-stage confirmation with separate population comparisons", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.getByRole("checkbox", { name: "I am 19 years of age or older." }).check();
    const reference = page.getByRole("region", { name: "Weight-based survey comparison" });
    const table = page.getByRole("table", { name: "National Academies adequate intakes for total water" });
    await expect(page.getByText(/Select a life stage above/)).toBeVisible();
    await expect(reference).toHaveCount(0);
    await expect(table).toHaveCount(0);
    await page.getByLabel("Body weight (kg)").fill("70");
    await expect(page.getByRole("radio", { name: /^(fe)?male$/i, checked: true })).toHaveCount(0);
    await expect(reference).toHaveCount(0);
    await page.getByRole("radio", { name: "Neither", exact: true }).check();
    await expect(reference.locator("[data-result-value]")).toHaveText("Approximately 2.5 L/day");
    await expect(table.getByRole("row", { name: /Adult male/ })).toContainText("3.7 L/day");
    await expect(table.getByRole("row", { name: /Adult female/ })).toContainText("2.7 L/day");

    // No weight-based hydration rule wording.
    await expect(page.locator("body")).not.toContainText("35 ml/kg");
    await expect(page.locator("body")).not.toContainText("33 ml/kg");
    await expect(page.locator("body")).not.toContainText(
      "adult weight-based rules should not be applied"
    );

    await expect(page.getByLabel("Body weight (kg)")).toHaveValue("70");
  });

  // ------------------------------------------------------------------
  // Heart Rate — Tanaka default, %HRmax without resting HR, HRR with resting HR
  // ------------------------------------------------------------------
  test("Heart Rate: Tanaka default works without sex; %HRmax without resting HR; HRR after resting HR", async ({
    page,
  }) => {
    await page.goto("/heart-rate");
    await page.getByLabel("Age").fill("40");
    // Tanaka default, no sex selected.

    // Tanaka age 40 → 180 bpm.
    await expect(page.getByText("180 bpm").first()).toBeVisible();

    // %HRmax works without resting HR.
    await expect(page.getByText("Moderate Intensity").first()).toBeVisible();
    await expect(page.getByText("Vigorous Intensity").first()).toBeVisible();
    await expect(page.getByText("117 – 135 bpm").first()).toBeVisible();

    // Resting HR added → HRR appears.
    await page.getByLabel("Resting Heart Rate (bpm) — optional").fill("60");
    await expect(page.getByText("Heart Rate Reserve (Karvonen)").first()).toBeVisible();
    await expect(page.getByText("108 – 131 bpm").first()).toBeVisible();
  });

  // ------------------------------------------------------------------
  // Transformation — one valid complete adult flow
  // ------------------------------------------------------------------
  test("Transformation: complete adult flow shows references, no legacy copy", async ({
    page,
  }) => {
    await page.goto("/transformation");

    await page.getByLabel("Age (years)").fill("30");
    await page.getByRole("radio", { name: /^male$/i }).check();
    await page.getByLabel("Physical Activity Level").selectOption("low_active");
    await page.getByLabel(/What would you like to work on/).selectOption("health");
    await page.getByLabel(/How much aerobic activity do you usually do each week/).selectOption("150_299");
    await page.getByLabel(/Typical intensity/).selectOption("moderate");
    await page.getByLabel(/How many days per week do you perform strength-training exercises/).selectOption("2");

    // Weight and height.
    await page.getByLabel(/Weight \(kg\)/).fill("70");
    await page.getByLabel(/Height \(cm\)/).fill("175");

    await page.getByRole("button", { name: /^Waist Measurement/ }).click();
    await page.getByLabel(/Waist Circumference \(cm\)/).fill("85");
    await page.getByRole("button", { name: /^Hydration & Health Considerations/ }).click();
    await page.getByLabel(/Do you have a medical condition or prescribed fluid restriction/).selectOption("no");

    await page.getByRole("button", { name: "View My Fitness & Health Snapshot" }).click();

    const card = (name: string) => page.getByRole("article").filter({
      has: page.getByRole("heading", { name, exact: true }),
    });
    await expect(card("Waist-to-Height Ratio").getByText("0.49 ratio")).toBeVisible();
    await expect(card("Estimated Maintenance Energy").getByText("2,755 kcal/day")).toBeVisible();
    const water = card("Daily Total Water Reference");
    await expect(water.getByText("Weight-based survey comparison").locator("..")).toContainText("Approximately 2.5 L/day");
    await expect(water.getByText("Population Adequate Intake reference").locator("..")).toContainText("3.7 L/day");
    await expect(card("Estimated Maximum Heart Rate").getByText("187 bpm")).toBeVisible();
    const intensity = page.getByRole("region", { name: "Exercise Intensity" });
    await expect(intensity.getByRole("heading", { name: "Moderate Intensity" })).toBeVisible();
    await expect(intensity.getByRole("heading", { name: "Vigorous Intensity" })).toBeVisible();

    // Legacy / unsupported copy must be absent.
    await expect(page.locator("body")).not.toContainText("33 ml/kg");
    await expect(page.locator("body")).not.toContainText("35 ml/kg");
    await expect(page.locator("body")).not.toContainText("Mifflin × activity factor");
    await expect(page.locator("body")).not.toContainText("220 − age");
  });
});
