import { test, expect } from "@playwright/test";
import { calculatorImage, downloadCalculatorPreview, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

/*
 * NutriSculpt — 04F-3 Water & Heart Rate refinement coverage.
 *
 * Focused flows only; full site regression deferred to 04J. Runs against the
 * production build via `npm run start` (http://localhost:3000).
 *
 * Expected values:
 *   Heart (Tanaka, age 40) → 208 − 0.7×40 = 180 bpm.
 *   Entered max HR 190 displays locally and offers the calculator-only image.
 *   Custom max 120 with resting 120 → reserve error only; %HRmax still shown.
 *   Water daily (70 kg, male, adult) → 70 × 35.5 = 2485 mL = 2.485 L/day;
 *     share label "TOTAL WATER REFERENCE".
 */

const fillHeart = async (page, { age, resting, customMax }) => {
  if (age != null) await page.getByLabel("Age").fill(String(age));
  if (resting != null) await page.getByLabel(/Resting Heart Rate/).fill(String(resting));
  if (customMax != null) {
    await page.getByLabel("Use known max heart rate").check();
    await page.getByLabel("Known Max Heart Rate (bpm)").fill(String(customMax));
  }
};

const fillWaterDaily = async (page, { weightKg = 70, sex = "male" }) => {
  await page.getByLabel("I am 19 years of age or older.").click();
  await page.locator(`input[name="gender"][value="${sex}"]`).click();
  await page.getByLabel(`Body weight (kg)`).fill(String(weightKg));
};

test.describe("Water & heart rate refinements", () => {
  // 1. Predicted max HR uses the estimate label and method detail
  test("Heart: predicted max HR shows estimated label and Tanaka detail", async ({ page }) => {
    await page.goto("/heart-rate");
    await fillHeart(page, { age: 40 });

    // Info box distinguishes an estimate from an entered value.
    const zones = page.getByRole("region", { name: "Your Heart Rate Training Zones" });
    await expect(zones.getByRole("heading", { name: "Estimated Maximum Heart Rate" })).toBeVisible();
    await expect(zones.getByText("180 bpm", { exact: true })).toBeVisible();
    await expect(page.getByText("About the methods")).toBeVisible();
    await expect(zones.getByText(/Estimated using Tanaka.*Individual maximum heart rate may vary/)).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Predicted maximum heart rate: 180 bpm/);
    await downloadCalculatorPreview(page, dialog);
  });

  // 2. Entered (measured) max HR uses the entered label and is not called an estimate
  test("Heart: entered max HR shows entered label and value", async ({ page }) => {
    await page.goto("/heart-rate");
    await fillHeart(page, { age: 40, customMax: 190 });

    const entered = page.getByRole("heading", { name: "Entered Maximum Heart Rate" }).locator("..");
    await expect(entered.getByText("190 bpm")).toBeVisible();
    await expect(entered.getByText(/without independent verification/)).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
    await expect(calculatorImage(dialog)).not.toHaveAttribute("alt", /190|Entered Maximum Heart Rate/i);
  });

  // 3. Reserve-only error keeps %HRmax but blocks Heart Rate Reserve
  test("Heart: reserve error blocks HRR only, %HRmax still shown", async ({ page }) => {
    await page.goto("/heart-rate");
    await fillHeart(page, { age: 40, customMax: 120, resting: 120 });

    await expect(page.getByRole("heading", { name: "% of Max HR (Moderate / Vigorous)" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Heart Rate Reserve (Karvonen)" })
    ).not.toBeVisible();
    await expect(
      page.getByText(/at or above your maximum heart rate/)
    ).toBeVisible();
  });

  // 4. Method explanation is present and lists the three equations
  test("Heart: method explanation lists the three prediction equations", async ({ page }) => {
    await page.goto("/heart-rate");
    await expect(page.getByText("About the methods")).toBeVisible();
    await expect(page.locator("li", { hasText: /Tanaka \(208/ })).toBeVisible();
    await expect(page.locator("li", { hasText: /Traditional \(220/ })).toBeVisible();
    await expect(page.locator("li", { hasText: /Gulati \(206/ })).toBeVisible();
  });

  // 5. Water daily weight-based reference with L/day and share card copy
  test("Water: daily weight-based reference shows L/day and a population-reference card", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByRole("heading", { name: "Weight-based survey comparison" })).toBeVisible();
    await expect(page.getByText("Approximately 2.5 L/day", { exact: true })).toBeVisible();
    await expect(page.getByText(/≈ 84 US fl oz · ≈ 10\.5 US cups/)).toBeVisible();
    await expect(page.getByText(/Don’t add the figures together/)).toBeVisible();

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /Weight-based comparison: 2\.5 L\/day.*food and beverages/);
    await expect(preview).not.toHaveAttribute("alt", /3\.7|\b70\b/);
    await dialog.getByRole("checkbox", { name: "Include the population reference" }).check();
    await expect(preview).toHaveAttribute("alt", /2\.5 L\/day.*Population reference: 3\.7 L\/day/);
    await downloadCalculatorPreview(page, dialog);
  });

  // 6. Medical restriction hides the estimate
  test("Water: context guidance updates and heart disease hides the estimate", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    // Heart disease (medical restriction) hides the estimate
    await page.getByLabel("Heart Disease").check();
    await expect(page.getByText("General estimate not shown")).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  });

  // Focused mobile layout check
  test("Mobile layout: heart and water pages do not overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/heart-rate");
    await fillHeart(page, { age: 40 });
    let overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.goto("/water-intake");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });
    overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
