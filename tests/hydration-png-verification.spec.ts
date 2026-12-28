import { test, expect } from "@playwright/test";
import { downloadCalculatorPreview, openCalculatorShare, selectCalculatorResults, waitForCalculatorPreview } from "./fixtures/calculator-sharing";

const fillWaterDaily = async (page, { weightKg = 70, sex = "male", unit = "kg" }) => {
  await page.getByLabel("I am 19 years of age or older.").click();
  await page.locator(`input[name="gender"][value="${sex}"]`).click();
  await page.getByLabel(`Body weight (${unit})`).fill(String(weightKg));
};

const downloadPng = async (page, expected: RegExp) => {
  const dialog = await openCalculatorShare(page);
  const neutral = await waitForCalculatorPreview(dialog);
  await expect(neutral).toHaveAttribute("alt", /Daily Water Reference/);
  await expect(neutral).not.toHaveAttribute("alt", /\d|US fl oz|workout|recovery/i);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", expected);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
};

test.describe("Hydration Calculator PNG download verification", () => {
  test("Daily: downloads a valid PNG (Metric)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");

    await fillWaterDaily(page, { weightKg: 70, sex: "male" });
    await downloadPng(page, /Weight-based comparison: 2\.5 L\/day/);
  });

  test("Daily: downloads a valid PNG (Imperial)", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Imperial/ }).click();

    await fillWaterDaily(page, { weightKg: 154.3, sex: "male", unit: "lbs" });
    await downloadPng(page, /Weight-based comparison: 84\.0 US fl oz\/day/);
  });
});
