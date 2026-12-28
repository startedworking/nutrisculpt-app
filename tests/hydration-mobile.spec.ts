import { test, expect } from "@playwright/test";
import { closeCalculatorShare, openCalculatorShare, selectCalculatorResults, waitForCalculatorPreview } from "./fixtures/calculator-sharing";

const fillWaterDaily = async (page, { weightKg = 70, sex = "male" }) => {
  await page.getByLabel("I am 19 years of age or older.").click();
  await page.locator(`input[name="gender"][value="${sex}"]`).click();
  await page.getByLabel(`Body weight (kg)`).fill(String(weightKg));
};

test.describe("Hydration Calculator Mobile Chrome", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("Daily: inputs, results, and sharing work on mobile", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");

    // Verify no horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    // Fill daily form
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    // Verify results appear
    await expect(page.getByRole("heading", { name: /Weight-based survey comparison/ })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: /Population Guideline Comparison/ })).toBeVisible();

    const dialog = await openCalculatorShare(page);
    await expect(await waitForCalculatorPreview(dialog)).toHaveAttribute("alt", /Daily Water Reference/);
    await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Weight-based comparison: 2\.5 L\/day/);
    await expect(dialog.getByRole("button", { name: "Download image" })).toBeEnabled();
    await closeCalculatorShare(dialog);
  });

  test("Daily: medical restriction hides estimate on mobile", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");

    await fillWaterDaily(page, { weightKg: 70, sex: "male" });
    await expect(page.getByRole("heading", { name: /Weight-based survey comparison/ })).toBeVisible({ timeout: 10000 });

    // Select heart disease (medical restriction)
    await page.getByLabel(/Heart Disease/).check();
    await page.waitForTimeout(500);

    // Estimate should be hidden
    await expect(page.getByRole("heading", { name: /Weight-based survey comparison/ })).not.toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/General estimate not shown/)).toBeVisible();
  });
});
