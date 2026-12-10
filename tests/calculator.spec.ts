import { expect, test } from "@playwright/test";
import {
  calculatorImage, calculatorShareButton, closeCalculatorShare, downloadCalculatorPreview,
  openCalculatorShare, selectCalculatorResults,
} from "./fixtures/calculator-sharing";

const confirmAdult = (page) => page.getByLabel("I am 20 years of age or older.");

async function bmiMeasurements(page) {
  await page.goto("/bmi");
  await page.getByLabel("Weight (kg)").fill("80");
  await page.getByLabel("Height (cm)").fill("175");
}

test.describe("NutriSculpt calculator interactions and PNG export", () => {
  test("BMI: adult confirmation gates the result and personal sharing", async ({ page }) => {
    await bmiMeasurements(page);
    const panel = page.getByRole("region", { name: "Your BMI Result" });
    await expect(confirmAdult(page)).not.toBeChecked();
    await expect(panel.getByText(/Please confirm that you are 20 years/)).toBeVisible();
    await expect(panel.getByText("26.1", { exact: true })).not.toBeVisible();
    let dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
    await closeCalculatorShare(dialog);

    await confirmAdult(page).check();
    await expect(panel.locator("[data-result-value]").first()).toHaveText("26.1 kg/m²");
    dialog = await openCalculatorShare(page);
    await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /26\.1 kg\/m²/);
  });

  test("BMI: valid adults receive a neutral image before disclosing a result", async ({ page }) => {
    await bmiMeasurements(page);
    await confirmAdult(page).check();
    const dialog = await openCalculatorShare(page);
    await expect(calculatorImage(dialog)).toHaveAttribute("alt", /Body Mass Index/);
    await expect(calculatorImage(dialog)).not.toHaveAttribute("alt", /26\.1|Overweight/);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeEnabled();
  });

  test("BMI: share dialog close and reopen reset disclosure, and the public link stays unavailable", async ({ page }) => {
    await bmiMeasurements(page);
    await confirmAdult(page).check();
    let dialog = await openCalculatorShare(page);
    await selectCalculatorResults(dialog);
    await expect(dialog.getByRole("button", { name: "Copy calculator link" })).toHaveCount(0);
    await expect(dialog.getByText(/public calculator link is unavailable/)).toBeVisible();
    await closeCalculatorShare(dialog);

    await expect(calculatorShareButton(page)).toBeFocused();
    dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
    await expect(dialog.getByRole("button", { name: "Download image" })).toBeEnabled();
  });

  test("downloaded BMI PNG is a valid image matching the displayed preview", async ({ page }) => {
    await bmiMeasurements(page);
    await confirmAdult(page).check();
    const dialog = await openCalculatorShare(page);
    await selectCalculatorResults(dialog);
    await downloadCalculatorPreview(page, dialog, "nutrisculpt-bmi.png");
  });
});
