import { test, expect } from "@playwright/test";
import * as fs from "fs";

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

// Download the PNG through the real share menu and verify the saved file is
// an actual PNG (not a screenshot of the card).
const downloadPng = async (page) => {
  await page.getByRole("button", { name: /Share Result/i }).click();
  await page.waitForTimeout(500);
  await expect(page.getByRole("button", { name: /Download Image/i })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download Image/i }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const buffer = fs.readFileSync(path!);
  expect(buffer.subarray(0, 8).equals(pngSignature)).toBe(true);
  expect(buffer.length).toBeGreaterThan(5000); // Real PNGs should be larger
  await expect(page.getByRole("button", { name: /Share Result/i })).toBeVisible({ timeout: 5000 });
};

test.describe("Hydration Calculator PNG download verification", () => {
  test("Daily: downloads a valid PNG (Metric)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");

    await fillWaterDaily(page, { weightKg: 70, sex: "male" });
    await expect(page.getByRole("heading", { name: "Your Shareable Result" })).toBeVisible({ timeout: 10000 });

    await downloadPng(page);
  });

  test("Daily: downloads a valid PNG (Imperial)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Imperial/ }).click();

    await fillWaterDaily(page, { weightKg: 154.3, sex: "male", unit: "lbs" });
    await expect(page.getByRole("heading", { name: "Your Shareable Result" })).toBeVisible({ timeout: 10000 });
    const card = page.locator('[data-shareable-card]').first();
    await expect(card).toContainText("US fl oz/day");

    await downloadPng(page);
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

    await expect(page.getByRole("heading", { name: "Your Shareable Result" })).toBeVisible({ timeout: 10000 });

    await downloadPng(page);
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

    await expect(page.getByRole("heading", { name: "Your Shareable Result" })).toBeVisible({ timeout: 10000 });
    const card = page.locator('[data-shareable-card]').first();
    await expect(card).toContainText("US fl oz");

    await downloadPng(page);
  });
});