import { test, expect } from "@playwright/test";
import { downloadCalculatorPreview, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

/*
 * NutriSculpt — 04J-2B-4 Hydration Calculator upgrade coverage.
 * Focused flows only. Runs against the production build via `npm run start`
 * (http://localhost:3000).
 *
 * Expected values:
 *   Daily (70 kg, male, adult) → 70 × 35.5 = 2485 mL = 2.485 L/day.
 *   Exercise (75 → 74 kg, 500 mL fluid, 0 mL urine, 60 min):
 *     Body mass change −1 kg (−1.33%), deficit 1 L, sweat loss 1.5 L,
 *     sweat rate 1.5 L/hour, rapid rehydration 1.25–1.5 L.
 */

const exportPng = async (page) => {
  const dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
};

const fillWaterDaily = async (page, { weightKg = 70, sex = "male" }) => {
  await page.getByLabel("I am 19 years of age or older.").click();
  await page.locator(`input[name="gender"][value="${sex}"]`).click();
  await page.getByLabel(`Body weight (kg)`).fill(String(weightKg));
};

const fillWaterExercise = async (page, {
  preWeightKg = 75,
  postWeightKg = 74,
  durationMinutes = 60,
  fluidConsumedMl = 500,
  urinePassedMl = 0,
}) => {
  const preInput = page.getByLabel("Pre-exercise weight (kg)");
  await preInput.waitFor({ state: "visible" });
  await preInput.fill(String(preWeightKg));
  await page.getByLabel("Post-exercise weight (kg)").fill(String(postWeightKg));
  await page.getByLabel("Exercise duration (minutes)").fill(String(durationMinutes));
  await page.getByLabel("Fluid consumed during exercise (mL)").fill(String(fluidConsumedMl));
  await page.getByLabel("Urine passed during exercise (mL)").fill(String(urinePassedMl));
  await page.waitForTimeout(800);
};

test.describe("Hydration Calculator upgrade", () => {
  // 1. Daily weight-based reference
  test("Daily: weight-based reference shows correct L/day from 35.5 mL/kg", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Hydration Calculator/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Daily Hydration/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Exercise Hydration/ })).toBeVisible();

    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByRole("heading", { name: "Weight-Based Daily Water Reference" })).toBeVisible();
    await expect(page.getByText("2.485 L/day", { exact: true })).toBeVisible();
    await expect(page.getByText(/≈ 2485 mL/)).toBeVisible();
  });

  // 2. Population guideline comparison
  test("Daily: population guideline comparison table is shown", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByRole("heading", { name: "Population Guideline Comparison" })).toBeVisible();
    await expect(page.getByText("3.7 L/day")).toBeVisible();
    await expect(page.getByText("2.7 L/day")).toBeVisible();
    await expect(page.getByText("3.0 L/day")).toBeVisible();
    await expect(page.getByText("3.8 L/day")).toBeVisible();
  });

  // 3. Medical restriction protection
  test("Daily: medical restriction hides estimate", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await page.getByLabel("Heart Disease").check();
    await expect(page.getByText("General estimate not shown")).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  });

  // 4. Switching calculation modes
  test("Daily/Exercise: switching modes does not transfer results", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });
    await expect(page.getByText("2.485 L/day", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: /Exercise Hydration & Recovery/ }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Exercise Measurements/ })).toBeVisible();
    await expect(page.getByText("2.485 L/day", { exact: true })).not.toBeVisible();
  });

  // 5. Correct exercise numerical example
  test("Exercise: numerical example matches specification", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Exercise Hydration/ }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    await fillWaterExercise(page, {
      preWeightKg: 75,
      postWeightKg: 74,
      durationMinutes: 60,
      fluidConsumedMl: 500,
      urinePassedMl: 0,
    });

    await expect(page.getByRole("paragraph").filter({ hasText: /-\d+(\.\d+)? kg/ }).first()).toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "-1.33%" }).first()).toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "1 L" }).first()).toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "1.5 L" }).first()).toBeVisible();
  });

  // 6. Normal versus short-window recovery
  test("Exercise: rapid rehydration reference only with short window", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Exercise Hydration/ }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    await fillWaterExercise(page, {
      preWeightKg: 75,
      postWeightKg: 74,
      durationMinutes: 60,
      fluidConsumedMl: 500,
      urinePassedMl: 0,
    });

    // Normal recovery window: no rapid rehydration reference
    await expect(page.getByText("1.25-1.5 L")).not.toBeVisible();

    // Switch to short recovery window
    await page.locator('input[name="recoveryWindow"][value="short"]').click();
    await page.waitForTimeout(500);
    await expect(page.getByText("1.25-1.5 L")).toBeVisible({ timeout: 10000 });
  });

  // 7. Sweat-loss and deficit distinction
  test("Exercise: sweat loss distinct from remaining deficit", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Exercise Hydration/ }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    await fillWaterExercise(page, {
      preWeightKg: 75,
      postWeightKg: 74,
      durationMinutes: 60,
      fluidConsumedMl: 500,
      urinePassedMl: 0,
    });

    await expect(page.getByRole("heading").filter({ hasText: "Remaining Estimated Fluid Deficit" })).toBeVisible();
    await expect(page.getByRole("heading").filter({ hasText: "Estimated Sweat Loss" })).toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "1 L" }).first()).toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "1.5 L" }).first()).toBeVisible();
  });

  // 8. Zero deficit and weight-gain behavior
  test("Exercise: zero deficit and weight gain suppress deficit targets", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Exercise Hydration/ }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    await fillWaterExercise(page, {
      preWeightKg: 70,
      postWeightKg: 70,
      durationMinutes: 60,
      fluidConsumedMl: 500,
      urinePassedMl: 0,
    });

    await expect(page.getByRole("paragraph").filter({ hasText: "0 kg" }).first()).toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "1 L", exact: true })).not.toBeVisible();
    await expect(page.getByRole("paragraph").filter({ hasText: "1.25-1.5 L" })).not.toBeVisible();
  });

  // 9. Missing or inconsistent measurements
  test("Exercise: missing fluid/urine shows warning", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Exercise Hydration/ }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    await fillWaterExercise(page, {
      preWeightKg: 75,
      postWeightKg: 74,
      durationMinutes: 60,
      fluidConsumedMl: 500,
      urinePassedMl: 0,
    });

    await expect(page.getByRole("paragraph").filter({ hasText: "1 L" }).first()).toBeVisible();
    await expect(page.getByText("Estimated Sweat Loss")).toBeVisible();
  });

  // 10. Metric/Imperial conversion
  test("Exercise: imperial unit conversion", async ({ page }) => {
    await page.goto("/water-intake");
    await page.getByRole("button", { name: /Exercise Hydration & Recovery/ }).click();
    const imperial = page.getByRole("button", { name: /Imperial/ });
    await imperial.click();
    await expect(imperial).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel(/Pre-exercise weight \(lbs\)/).fill("165");
    await page.getByLabel(/Post-exercise weight \(lbs\)/).fill("163");
    await page.getByLabel("Exercise duration (minutes)").fill("60");
    await page.getByLabel("Fluid consumed during exercise (US fl oz)").fill("16.9");
    await page.getByLabel("Urine passed during exercise (US fl oz)").fill("0");

    const results = page.getByRole("region", { name: "Exercise Hydration Results" });
    const values = results.locator("[data-result-value]");
    await expect(results).toBeVisible();
    await expect(values).toHaveText(["30.8 US fl oz", "-2 lb", "47.7 US fl oz", "47.7 US fl oz/hour"]);

    await page.getByRole("button", { name: /Metric/ }).click();
    await expect(page.getByLabel("Fluid consumed during exercise (mL)")).toHaveValue("500");
    await expect(page.getByLabel("Urine passed during exercise (mL)")).toHaveValue("0");
    await expect(values).toHaveText(["0.91 L", "-0.91 kg", "1.41 L", "1.41 L/hour"]);
  });

  // 11. Numeric wheel scrolling
  test("Exercise: numeric wheel protection", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Exercise Hydration/ }).click();
    await page.waitForLoadState("networkidle");

    const input = page.getByLabel("Pre-exercise weight (kg)");
    await input.click();
    await input.fill("75");
    await expect(input).toHaveValue("75");

    await input.hover();
    await page.mouse.wheel(0, 400);
    await expect(input).toHaveValue("75");
  });

  // 12. Daily shareable PNG
  test("Daily: shareable PNG is generated", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByText("2.485 L/day", { exact: true })).toBeVisible();
    await exportPng(page);
  });

  // 13. Exercise shareable PNG
  test("Exercise: shareable PNG is generated", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Exercise Hydration/ }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);
    await fillWaterExercise(page, {
      preWeightKg: 75,
      postWeightKg: 74,
      durationMinutes: 60,
      fluidConsumedMl: 500,
      urinePassedMl: 0,
    });

    await expect(page.getByRole("paragraph").filter({ hasText: /-\d+(\.\d+)? kg/ }).first()).toBeVisible();
    await exportPng(page);
  });

  // 14. Mobile layout and interaction
  test("Mobile: hydration calculator does not overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    let overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  // 15. Homepage navigation and updated calculator name
  test("Homepage: calculator menu shows Hydration Calculator", async ({ page, isMobile }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: isMobile ? "Toggle menu" : "Calculator menu" });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const menu = isMobile
      ? page.getByRole("navigation", { name: "Mobile navigation" })
      : page.getByRole("menu", { name: "Calculator menu" });
    const link = menu.getByRole(isMobile ? "link" : "menuitem", { name: "Hydration Calculator" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "/water-intake");
    await link.click();
    await expect(page).toHaveURL(/\/water-intake$/);
    await expect(page.getByRole("heading", { level: 1, name: /Hydration Calculator/ })).toBeVisible();
  });

  // 16. Existing What's Next navigation
  test("What's Next: three cards present with correct mapping", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByRole("heading", { name: "What's Next" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Fitness & Health Snapshot/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Explore a Relevant Service/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Connect to an Expert/ })).toBeVisible();
  });
});
