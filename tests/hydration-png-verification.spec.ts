import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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
};

const verifyPngBuffer = (buffer) => {
  expect(buffer.subarray(0, 8).equals(pngSignature)).toBe(true);
  expect(buffer.length).toBeGreaterThan(5000); // Real PNGs should be larger
  return buffer;
};

test.describe("Hydration Calculator PNG verification (via screenshot)", () => {
  test("Daily: captures valid PNG from visible shareable card", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");

    await fillWaterDaily(page, { weightKg: 70, sex: "male" });
    await expect(page.getByRole("heading", { name: "Your Shareable Result" })).toBeVisible({ timeout: 10000 });

    // Capture the visible shareable card
    const card = page.locator('[data-shareable-card="true"]').first();
    await expect(card).toBeVisible();
    
    const buffer = await card.screenshot({ type: "png" });
    verifyPngBuffer(buffer);

    const tmpPath = path.join(__dirname, "..", "tmp", `daily-hydration-${Date.now()}.png`);
    fs.writeFileSync(tmpPath, buffer);
    console.log(`Daily PNG saved to: ${tmpPath} (${buffer.length} bytes)`);
  });

  test("Exercise: captures valid PNG from visible shareable card", async ({ page }) => {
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

    await expect(page.getByRole("heading", { name: "Your Shareable Result" })).toBeVisible({ timeout: 10000 });

    // Capture the visible shareable card
    const card = page.locator('[data-shareable-card="true"]').first();
    await expect(card).toBeVisible();
    
    const buffer = await card.screenshot({ type: "png" });
    verifyPngBuffer(buffer);

    const tmpPath = path.join(__dirname, "..", "tmp", `exercise-hydration-${Date.now()}.png`);
    fs.writeFileSync(tmpPath, buffer);
    console.log(`Exercise PNG saved to: ${tmpPath} (${buffer.length} bytes)`);
  });
});