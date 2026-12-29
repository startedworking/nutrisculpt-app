import { test, expect } from "@playwright/test";
import { calculatorImage, closeCalculatorShare, downloadCalculatorPreview, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

/*
 * NutriSculpt — 04F-1 Calories & Macro output refinement coverage.
 *
 * Focused, high-risk flows only. Full Desktop + Mobile site regression is
 * deferred to 04J. Tests run against the production build served by
 * `npm run start` (http://localhost:3000), NOT the broken Turbopack dev server.
 *
 * Expected values (age 25, 70 kg, 170 cm, male, Active PAL):
 *   RMR = 1643, Maintenance EER = 2956
 *   Only maintenance is available. No deficit or surplus is prescribed.
 *   Balanced macros from raw EER: P185 / C333 / F99 g
 *   Manual 2000 kcal Balanced: P125 / C225 / F67 g
 */

const fillCaloriesInputs = async (page) => {
  await page.getByLabel("Age").fill("25");
  await page.getByLabel("Weight (kg)").fill("70");
  await page.getByLabel("Height(cm)").fill("170");
  await page.locator('input[name="gender"]').first().click();
  await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");
};

test.describe("Calorie & macro refinements", () => {
  // ------------------------------------------------------------------
  // 1. Goals leave the primary maintenance result intact.
  // ------------------------------------------------------------------
  test("Calories: maintenance stays visible for deficit and surplus goals", async ({
    page,
  }) => {
    await page.goto("/calories");
    await fillCaloriesInputs(page);
    const goalSelect = page.locator('label:has-text("Goal") + select');

    // A deficit must never become a personalised target.
    await goalSelect.selectOption("-250");
    await expect(page.getByText("2706", { exact: true })).toHaveCount(0);
    await expect(page.getByText("2956", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("1643", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/No deficit, surplus/)).toBeVisible();

    // Maintenance 0 → 2956 (no adjustment).
    await goalSelect.selectOption("0");
    await expect(page.getByText("2956", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Maintain Weight uses/)).toBeVisible();

    // The same restriction applies to a surplus.
    await goalSelect.selectOption("500");
    await expect(page.getByText("3456", { exact: true })).toHaveCount(0);
    await expect(page.getByText("2956", { exact: true }).first()).toBeVisible();
  });

  // ------------------------------------------------------------------
  // 2. Resting energy requires additional permission.
  // ------------------------------------------------------------------
  test("Calories: preview and PNG share maintenance and optional RMR only", async ({
    page,
  }) => {
    await page.goto("/calories");
    await fillCaloriesInputs(page);
    await page.locator('label:has-text("Goal") + select').selectOption("-250");

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /Maintenance EER: 2956 kcal\/day/);
    await expect(preview).not.toHaveAttribute("alt", /2706|1643/);
    await dialog.getByRole("checkbox", { name: "Include supporting energy estimates" }).check();
    await expect(preview).toHaveAttribute("alt", /Maintenance EER: 2956 kcal\/day.*Resting metabolic rate: 1643 kcal\/day/);
    await downloadCalculatorPreview(page, dialog);
  });

  // ------------------------------------------------------------------
  test("Calories: entered plans lead the result and consented image, and clear on goal change", async ({ page }) => {
    await page.goto("/calories");
    await fillCaloriesInputs(page);
    const goal = page.locator("#calories-goal");
    await goal.selectOption("250");
    const target = page.locator("#calories-target");
    await expect(target).toHaveValue("");
    await target.fill("2800");
    await expect(target).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("[data-result-value]")).toHaveCount(2);
    await target.fill("3120");
    await expect(page.locator("[data-result-value]")).toHaveText(["3120 kcal/day", "2956 kcal/day", "1643 kcal/day"]);
    await expect(page.getByText(/164 kcal\/day above/)).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(calculatorImage(dialog)).not.toHaveAttribute("alt", /3120|2956|1643|Mild Weight Gain/);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /Mild Weight Gain.*3120 kcal\/day/);
    await expect(preview).not.toHaveAttribute("alt", /2956|1643/);
    await dialog.getByRole("checkbox", { name: "Include supporting energy estimates" }).check();
    await expect(preview).toHaveAttribute("alt", /3120 kcal\/day.*2956 kcal\/day.*1643 kcal\/day/);
    await downloadCalculatorPreview(page, dialog, "nutrisculpt-calories.png");
    await closeCalculatorShare(dialog);
    await goal.selectOption("-250");
    await expect(target).toHaveValue("");
    await expect(page.locator("[data-result-value]")).toHaveCount(2);
    await target.fill("2800");
    await expect(page.getByText(/156 kcal\/day below/)).toBeVisible();
    await goal.selectOption("0");
    await expect(target).toHaveCount(0);
    await expect(page.locator("[data-result-value]")).toHaveCount(2);
  });

  // 3. Macro calculated + manual modes; invalid custom does not leak
  // ------------------------------------------------------------------
  test("Macro: calculated mode uses full-precision EER (P185/C333/F99)", async ({
    page,
  }) => {
    await page.goto("/macros");
    await page.getByLabel("Age").fill("25");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel("Height (cm)").fill("170");
    await page.locator('input[name="gender"]').first().click();
    await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");

    await expect(page.getByText(/Calculated Daily Calories:\s*2956/)).toBeVisible();
    await expect(page.getByText("185g", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("333g", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("99g", { exact: true }).first()).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /185 g\/day.*333 g\/day.*99 g\/day/);
  });

  test("Macro: invalid custom distribution shows message and leaks no results", async ({
    page,
  }) => {
    await page.goto("/macros");
    await page.getByRole("radio", { name: "Enter manually" }).click();
    await page.getByLabel("Age", { exact: true }).fill("25");
    await page.locator("#nutrition-stage").selectOption("neither");
    await page.getByLabel("Daily Calorie Target").fill("2000");
    await page.locator('label:has-text("Choose Preset") + select').selectOption("Custom");

    await page.getByLabel("Protein %").fill("25");
    await page.getByLabel("Carbohydrates %").fill("45");
    await page.getByLabel("Fat %").fill("40"); // total 110 → invalid

    await expect(page.getByText(/must add up to 100%/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Protein", exact: true })).not.toBeVisible();
    await expect(page.getByText("Daily Meal Distribution (Example)")).not.toBeVisible();
    let dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
    await closeCalculatorShare(dialog);

    await page.getByLabel("Fat %").fill("30");
    await expect(page.getByText("125g", { exact: true }).first()).toBeVisible();
    dialog = await openCalculatorShare(page);
    await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /125 g\/day/);
  });

  test("Macro: manual calorie mode and share PNG work", async ({ page }) => {
    await page.goto("/macros");
    await page.getByRole("radio", { name: "Enter manually" }).click();
    await page.getByLabel("Age", { exact: true }).fill("25");
    await page.locator("#nutrition-stage").selectOption("neither");
    await page.getByLabel("Daily Calorie Target").fill("2000");

    await expect(page.getByText("125g", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("225g", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("67g", { exact: true }).first()).toBeVisible();
    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /125 g\/day.*225 g\/day.*67 g\/day/);
    await expect(preview).not.toHaveAttribute("alt", /2000/);
    await downloadCalculatorPreview(page, dialog);
  });

  // ------------------------------------------------------------------
  // 4. Meal-count selection updates distribution, preserves daily totals
  // ------------------------------------------------------------------
  test("Macro: meal count changes distribution but not daily totals", async ({
    page,
  }) => {
    await page.goto("/macros");
    await page.getByRole("radio", { name: "Enter manually" }).click();
    await page.getByLabel("Age", { exact: true }).fill("25");
    await page.locator("#nutrition-stage").selectOption("neither");
    await page.getByLabel("Daily Calorie Target").fill("2000");

    // Default 3 meals: Breakfast/Lunch/Dinner present.
    await expect(page.getByText("Breakfast", { exact: true })).toBeVisible();
    await expect(page.getByText("Dinner", { exact: true })).toBeVisible();
    // Daily protein total unchanged.
    await expect(page.getByText("125g", { exact: true }).first()).toBeVisible();

    // The custom chevron occupies the rightmost 28px. Keep the digit outside it.
    const count = page.getByRole("combobox", { name: "Meals per day" });
    const fits = await count.evaluate((element: HTMLSelectElement) => {
      const style = getComputedStyle(element);
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = style.font;
      const available = element.clientWidth - parseFloat(style.paddingLeft) - Math.max(28, parseFloat(style.paddingRight));
      return Array.from(element.options).every(option => ctx.measureText(option.text).width <= available);
    });
    expect(fits).toBe(true);

    // Switch to 4 meals.
    await page.locator('label:has-text("Meals per day") select').selectOption("4");
    await expect(page.getByText("Meal 1", { exact: true })).toBeVisible();
    await expect(page.getByText("Meal 4", { exact: true })).toBeVisible();
    await expect(page.getByText("Breakfast", { exact: true })).not.toBeVisible();
    // Daily totals preserved.
    await expect(page.getByText("125g", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("225g", { exact: true }).first()).toBeVisible();
    // 125 g protein across 4 meals → 32/31/31/31 (sum 125).
    await expect(page.getByText("32g", { exact: true })).toBeVisible();
  });

  test("Macro: meal size patterns change only the example cards", async ({ page }) => {
    await page.goto("/macros");
    await page.getByRole("radio", { name: "Enter manually" }).click();
    await page.getByLabel("Age", { exact: true }).fill("25");
    await page.locator("#nutrition-stage").selectOption("neither");
    await page.getByLabel("Daily Calorie Target").fill("2000");

    const even = page.getByRole("radio", { name: "Even split" });
    const breakfast = page.getByRole("heading", { name: "Breakfast" }).locator("../..");
    await expect(even).toBeChecked();
    await page.getByRole("radio", { name: "Larger later" }).check();
    await expect(breakfast).toContainText("25% of daily totals");
    await expect(breakfast).toContainText("≈ 500");
    await page.getByRole("radio", { name: "Larger later" }).press("ArrowLeft");
    await expect(breakfast).toContainText("≈ 800");
    await expect(page.getByText("125g", { exact: true }).first()).toBeVisible();
    await page.locator("#meals-per-day").selectOption("4");
    await expect(page.getByText("35% of daily totals")).toBeVisible();
    await even.check();
    await expect(page.getByText(/% of daily totals/)).toHaveCount(0);
    await expect(page.getByText("≈ 500", { exact: true })).toHaveCount(4);
  });

  // ------------------------------------------------------------------
  // 5. Focused mobile layout check (changed surfaces, no horizontal scroll)
  // ------------------------------------------------------------------
  test("Mobile layout: calories share card and meal cards fit without overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/calories");
    await fillCaloriesInputs(page);
    await page.locator('label:has-text("Goal") + select').selectOption("-250");
    const dialog = await openCalculatorShare(page);
    await expect(calculatorImage(dialog)).toBeVisible();
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await closeCalculatorShare(dialog);
    let overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.goto("/macros");
    await page.getByRole("radio", { name: "Enter manually" }).click();
    await page.getByLabel("Age", { exact: true }).fill("25");
    await page.locator("#nutrition-stage").selectOption("neither");
    await page.getByLabel("Daily Calorie Target").fill("2000");
    await page.locator('label:has-text("Meals per day") select').selectOption("6");
    await expect(page.getByText("Meal 6", { exact: true })).toBeVisible();
    overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
