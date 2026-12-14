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
  // Calories — adult EER + goal-adjusted estimate
  // ------------------------------------------------------------------
  test("Calories: adult age, explicit sex, DRI PAL, EER and goal-adjusted estimate", async ({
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
    await expect(page.getByText("Goal-Adjusted Estimate").first()).toBeVisible();
    // EER value rendered (whole kcal/day).
    await expect(page.getByText(/\d+ calories\/day/).first()).toBeVisible();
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
    await expect(preview).toHaveAttribute("alt", /118\.1–159\.7 lb/);
    await expect(preview).not.toHaveAttribute("alt", /lb lb|lb kg|Ideal Weight/i);
  });

  // ------------------------------------------------------------------
  // Water — distinguish the observational estimate from population adequate intakes.
  // ------------------------------------------------------------------
  test("Water: age 19+ and life-stage gates protect the 3.7 L and 2.7 L comparisons", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    const reference = page.getByRole("region", { name: "Weight-Based Daily Water Reference" });
    const table = page.getByRole("table", { name: "National Academies adequate intakes for total water" });
    await page.getByRole("radio", { name: /^male$/i }).check();
    await page.getByLabel("Body weight (kg)").fill("70");
    await expect(reference).toHaveCount(0);
    await expect(table).toHaveCount(0);

    await page.getByRole("checkbox", { name: "I am 19 years of age or older." }).check();
    await expect(reference.locator("[data-result-value]")).toHaveText("2.485 L/day");
    await expect(table.getByRole("row", { name: /Adult male/ }).getByRole("cell", { name: "3.7 L/day" })).toBeVisible();

    await page.getByRole("radio", { name: /^female$/i }).check();
    await expect(page.getByText(/Select a life stage above/)).toBeVisible();
    await expect(reference).toHaveCount(0);
    await expect(table).toHaveCount(0);
    await page.getByRole("radio", { name: "Neither", exact: true }).check();
    await expect(reference.locator("[data-result-value]")).toHaveText("2.485 L/day");
    await expect(table.getByRole("row", { name: /Adult female/ }).getByRole("cell", { name: "2.7 L/day" })).toBeVisible();
  });

  test("Water: blank sex permits a weight estimate with separate population comparisons", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.getByRole("checkbox", { name: "I am 19 years of age or older." }).check();
    const reference = page.getByRole("region", { name: "Weight-Based Daily Water Reference" });
    const table = page.getByRole("table", { name: "National Academies adequate intakes for total water" });
    await expect(page.getByText(/Enter your body weight to see the weight-based/)).toBeVisible();
    await expect(reference).toHaveCount(0);
    await expect(table).toHaveCount(0);
    await page.getByLabel("Body weight (kg)").fill("70");
    await expect(page.getByRole("radio", { name: /^(fe)?male$/i, checked: true })).toHaveCount(0);
    await expect(reference.locator("[data-result-value]")).toHaveText("2.485 L/day");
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
    await expect(water.getByText("Weight-based observational estimate").locator("..")).toContainText("2.49 L/day");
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
