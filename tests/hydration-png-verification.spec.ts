import { test, expect } from "@playwright/test";
import { downloadCalculatorPreview, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

const fillWaterDaily = async (page, { weightKg = 70, sex = "male", unit = "kg" }) => {
  await page.getByLabel("I am 19 years of age or older.").click();
  await page.locator(`input[name="gender"][value="${sex}"]`).click();
  await page.getByLabel(`Body weight (${unit})`).fill(String(weightKg));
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
};

const downloadPng = async (page, expected) => {
  const dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", expected);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
};

test.describe("Hydration Calculator PNG download verification", () => {
  test("Daily: downloads a valid PNG (Metric)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");

    await fillWaterDaily(page, { weightKg: 70, sex: "male" });
    await downloadPng(page, /2\.485 L\/day/);
  });

  test("Daily: downloads a valid PNG (Imperial)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Imperial/ }).click();

    await fillWaterDaily(page, { weightKg: 154.3, sex: "male", unit: "lbs" });
    await downloadPng(page, /US fl oz\/day/);
  });

  test("Exercise: downloads a valid PNG (Metric)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Exercise Hydration & Recovery" }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    await fillWaterExercise(page, {
      preWeightKg: 75,
      postWeightKg: 74,
      durationMinutes: 60,
      fluidConsumedMl: 500,
      urinePassedMl: 0,
    });

    await downloadPng(page, /Remaining estimated fluid deficit: 1 L/);
  });

  test("Exercise: downloads a valid PNG (Imperial)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Imperial/ }).click();
    await page.getByRole("button", { name: "Exercise Hydration & Recovery" }).click();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(300);

    await page.getByLabel("Pre-exercise weight (lbs)").fill("165.3");
    await page.getByLabel("Post-exercise weight (lbs)").fill("163.1");
    await page.getByLabel("Exercise duration (minutes)").fill("60");
    await page.getByLabel("Fluid consumed during exercise (US fl oz)").fill("16.9");
    await page.getByLabel("Urine passed during exercise (US fl oz)").fill("0");

    await downloadPng(page, /Remaining estimated fluid deficit: [\d.]+ US fl oz/);
  });
});
