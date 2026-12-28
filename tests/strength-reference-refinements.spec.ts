import { test, expect } from "@playwright/test";
import {
  calculatorImage, closeCalculatorShare, downloadCalculatorPreview, openCalculatorShare, recordCalculatorCanvas,
  renderedCalculatorText, selectCalculatorResults,
} from "./fixtures/calculator-sharing";

declare global {
  interface Window {
    oneRmTextBounds: Record<string, { top: number; right: number; bottom: number; size: number; fill: string }>;
  }
}

/*
 * NutriSculpt — 04F-2 1RM & Reference Weight refinement coverage.
 *
 * Focused flows only; full site regression deferred to 04J. Runs against the
 * production build via `npm run start` (http://localhost:3000).
 *
 * Expected values:
 *   1RM 80 kg × 10 reps → Brzycki 106.666… kg → 106.7 kg / 235.2 lb.
 *   Custom load 70% → 74.7 kg; 75% → 80 kg.
 *   Reference Weight 170 cm: range 53.5–72.3 kg / 117.9–159.3 lbs; BMI-22 63.6 kg / 140.2 lb.
 */

const fillOneRM = async (page, { exercise, customName, weight, reps }) => {
  if (exercise) {
    // The server-rendered picker can accept input before the client handles changes.
    await page.waitForFunction(() => !!document.documentElement.style.getPropertyValue("--site-header-height"));
    const picker = page.getByRole("combobox", { name: "Exercise (optional)" });
    await picker.selectOption(exercise);
    await expect(picker).toHaveValue(exercise);
  }
  if (customName != null) {
    await page.getByLabel("Exercise Name").fill(customName);
  }
  if (weight != null) await page.getByLabel("Weight (kg)").fill(String(weight));
  if (reps != null) await page.getByLabel("Reps Performed").fill(String(reps));
};

test("R1-C3 one repetition is a recorded load across results, speech, training tools and sharing", async ({ page }) => {
  await page.goto("/one-rm");
  await fillOneRM(page, { exercise: "Other", customName: "Test lift", weight: 100, reps: 1 });
  const reps = page.getByLabel("Reps Performed");
  const recorded = page.getByRole("region", { name: "Recorded load", exact: true });
  const comparison = page.getByRole("heading", { name: "Equation Comparison" });
  const ladder = page.locator('[data-chart="strength"]');
  for (const count of ["1", "5", "1"]) {
    await reps.fill(count);
    if (count === "1") {
      await expect(recorded.locator("[data-result-value]")).toHaveText("100 kg");
      await expect(recorded.getByRole("status")).toHaveText("Recorded load 100 kg for 1 repetition.");
      await expect(comparison).toHaveCount(0);
      await expect(ladder).toHaveCount(0);
      await expect(page.getByText("Training Weight Percentages")).toHaveCount(0);
      const dialog = await openCalculatorShare(page);
      await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
      await closeCalculatorShare(dialog);
    } else {
      const estimate = page.getByRole("region", { name: "Estimated 1RM Results" });
      await expect(estimate.locator("[data-result-value]").first()).toHaveText("112.5 kg");
      await expect(estimate).toContainText("Estimated using the Brzycki equation");
      await expect(comparison).toBeVisible();
      await expect(ladder).toBeVisible();
      const dialog = await openCalculatorShare(page);
      const preview = await selectCalculatorResults(dialog);
      await expect(preview).toHaveAttribute("alt", /112\.5 kg.*Brzycki/);
      await expect(preview).not.toHaveAttribute("alt", /Test lift/);
      await closeCalculatorShare(dialog);
    }
  }
});

test.describe("Strength & reference refinements", () => {
  test("1RM: an unchecked custom exercise name stays in the local result", async ({ page }) => {
    await page.goto("/one-rm");
    await fillOneRM(page, { exercise: "Other", customName: "Leg Press", weight: 80, reps: 10 });

    await expect(page.getByText("106.7", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Leg Press", { exact: true }).first()).toBeVisible();
    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /Estimated one-rep maximum: 106\.7 kg/);
    await expect(preview).not.toHaveAttribute("alt", /Leg Press|10 reps|80 kg/);
    await expect(dialog.getByRole("checkbox", { name: "Include the exercise name — Leg Press", exact: true })).not.toBeChecked();
    await downloadCalculatorPreview(page, dialog);
  });

  test("1RM: blank and unsafe custom names stay out of sharing", async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/one-rm");
    await fillOneRM(page, { exercise: "Other", customName: "", weight: 100, reps: 5 });
    const name = page.getByLabel("Exercise Name");

    for (const value of ["Chest\nPress", "Chest\u202ePress"]) {
      const pasteRejected = await name.evaluate((input, unsafe) => {
        const clipboard = new DataTransfer();
        clipboard.setData("text/plain", unsafe);
        return !input.dispatchEvent(new ClipboardEvent("paste", {
          clipboardData: clipboard, cancelable: true, bubbles: true,
        }));
      }, value);
      expect(pasteRejected).toBe(true);
      await expect(name).toHaveValue("");
    }

    for (const value of ["", "   ", "Other"]) {
      await name.fill(value);
      const dialog = await openCalculatorShare(page);
      await dialog.getByRole("radio", { name: "Include my results" }).check();
      const result = calculatorImage(dialog);
      await expect(result).toHaveAttribute("alt", /Estimated one-rep maximum: 112\.5 kg/, { timeout: 12_000 });
      await expect(dialog.getByRole("checkbox")).toHaveCount(0);
      await expect(result).not.toHaveAttribute("alt", /Exercise:|Other|Custom Exercise/);
      await closeCalculatorShare(dialog);
    }
  });

  test("1RM: a maximum-length custom name fits the PNG at readable size", async ({ page }) => {
    await recordCalculatorCanvas(page);
    const wideName = "W".repeat(20);
    await page.addInitScript((name) => {
      window.oneRmTextBounds = {};
      const tracked = [name, "112.5", "kg", "Illustrative load equivalents", "67.5 kg"];
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (value, x, y, maxWidth) {
        if (this.canvas.width === 1080 && this.canvas.height === 1080 && (tracked.includes(value) || (y >= 826 && y < 990))) {
          const metrics = this.measureText(value);
          window.oneRmTextBounds[value] = {
            top: y - metrics.actualBoundingBoxAscent,
            right: x + metrics.actualBoundingBoxRight,
            bottom: y + metrics.actualBoundingBoxDescent,
            size: Number(this.font.match(/(\d+)px/)?.[1]),
            fill: String(this.fillStyle),
          };
        }
        if (maxWidth === undefined) fillText.call(this, value, x, y);
        else fillText.call(this, value, x, y, maxWidth);
      };
    }, wideName);
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto("/one-rm");
    await fillOneRM(page, { exercise: "Other", customName: wideName, weight: 100, reps: 5 });
    await expect(page.getByLabel("Exercise Name")).toHaveAttribute("maxlength", "20");
    const nameHeading = page.getByRole("heading", { name: wideName, exact: true });
    await expect(nameHeading).toHaveCSS("font-weight", "700");
    expect(await nameHeading.evaluate((heading) => {
      const reading = heading.parentElement!.querySelector("[data-result-value] > span")!;
      return heading.scrollWidth <= heading.clientWidth + 1
        && heading.getBoundingClientRect().bottom < reading.getBoundingClientRect().top
        && parseFloat(getComputedStyle(heading).fontSize) < parseFloat(getComputedStyle(reading).fontSize);
    })).toBe(true);

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await dialog.getByRole("checkbox", { name: `Include the exercise name — ${wideName}`, exact: true }).check();
    await expect(preview).toHaveAttribute("alt", new RegExp(`Exercise: ${wideName}\\.`));
    expect(await renderedCalculatorText(dialog)).toContain(`${wideName}\n112.5\nkg`);
    const bounds = await page.evaluate(() => window.oneRmTextBounds);
    const name = bounds[wideName];
    const weight = bounds["112.5"];
    const method = Object.entries(bounds).find(([line]) => line.startsWith("Estimated using the Brzycki equation."))![1];
    expect(name.fill).toBe("#624398");
    expect(name.top).toBeGreaterThan(305);
    expect(name.right).toBeLessThanOrEqual(970);
    expect(name.size).toBeGreaterThanOrEqual(40);
    expect(name.size).toBeLessThan(weight.size);
    expect(bounds.kg.size).toBeLessThan(weight.size);
    expect(name.bottom).toBeLessThan(weight.top);
    expect(weight.bottom).toBeLessThan(bounds["Illustrative load equivalents"].top);
    expect(bounds["67.5 kg"].bottom).toBeLessThan(method.top);
    expect(Math.max(...Object.values(bounds).map(({ bottom }) => bottom))).toBeLessThan(925);
    expect((await renderedCalculatorText(dialog)).split("\n").slice(-3).join(" ")).toMatch(/No maximal lift is needed\./);
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await downloadCalculatorPreview(page, dialog, "nutrisculpt-one-rm.png");
  });

  test("1RM: Brzycki, the 100% load and the announcement agree for fractional and whole estimates", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/one-rm");
    await fillOneRM(page, { exercise: "Squat", weight: 100, reps: 5 });
    const panel = page.getByRole("region", { name: "Estimated 1RM Results" });
    const primary = panel.getByRole("heading", { name: "Squat", exact: true }).locator("..");
    const comparison = panel.getByRole("heading", { name: "Brzycki (primary)", exact: true }).locator("..");
    const firstLoad = panel.locator('[data-chart="strength"] li').first();
    await expect(firstLoad).toContainText("100%");
    await expect(panel.locator('[data-chart="strength"] + div')).toContainText("Estimated using the Brzycki equation.");

    async function expectEstimate(value: string, unit: string) {
      const displayUnit = unit === "lb" ? "lbs" : unit;
      await expect(primary.locator("[data-result-value]")).toHaveText(`${value} ${displayUnit}`);
      await expect(comparison.locator("[data-result-value]")).toHaveText(`${value} ${displayUnit}`);
      await expect(firstLoad.locator("strong")).toHaveText(`${value} ${unit}`);
      await expect(panel.getByRole("status")).toHaveText(`Estimated one-repetition maximum ${value} ${displayUnit}.`);
    }

    await expectEstimate("112.5", "kg");
    await page.getByRole("button", { name: /^Imperial/ }).click();
    await expectEstimate("248", "lb");
    const imperial = await openCalculatorShare(page);
    await imperial.getByRole("radio", { name: "Include my results" }).check();
    await expect(calculatorImage(imperial)).toHaveAttribute("alt", /Estimated one-rep maximum: 248 lb.*100% 248 lb/, { timeout: 12_000 });
    await downloadCalculatorPreview(page, imperial, "nutrisculpt-one-rm.png");
    await closeCalculatorShare(imperial);
    await page.getByRole("button", { name: /^Metric/ }).click();
    await expectEstimate("112.5", "kg");
    await page.getByLabel("Weight (kg)").fill("80");
    await expectEstimate("90", "kg");
    await page.getByRole("button", { name: /^Imperial/ }).click();
    await expectEstimate("198.4", "lb");
  });

  // 2. Custom percentage updates the calculated training load
  test("1RM: custom percentage updates the calculated load from raw 1RM", async ({ page }) => {
    await page.goto("/one-rm");
    await fillOneRM(page, { exercise: "Squat", weight: 80, reps: 10 });

    // Default 70% → 106.666… × 0.70 = 74.7 kg.
    await expect(page.getByText(/74\.7/).first()).toBeVisible();

    // 75% → 80 kg.
    await page.getByLabel("Custom training percentage value").fill("75");
    await expect(page.getByText("80kg", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Calculated load based on an estimated maximum/)).toBeVisible();
  });

  // 3. Invalid/unsupported inputs remove the custom-load result
  test("1RM: unsupported reps remove the custom-load result", async ({ page }) => {
    await page.goto("/one-rm");
    await fillOneRM(page, { exercise: "Squat", weight: 80, reps: 10 });
    await expect(page.getByText("Calculate a Custom Training Load")).toBeVisible();

    // 20 reps is unsupported (> 15) → no results, no custom load.
    await page.getByLabel("Reps Performed").fill("20");
    await expect(page.getByText("Calculate a Custom Training Load")).not.toBeVisible();
    await expect(page.getByText(/Enter a valid weight and repetition count/)).toBeVisible();
  });

  // 4. Reference Weight Metric/Imperial results and share values agree
  test("Reference Weight: Metric/Imperial results and share agree", async ({ page }) => {
    await page.goto("/ideal-weight");
    await page.getByLabel("Height (cm)").fill("170");
    await page.getByLabel("Age").fill("20");

    await expect(page.getByText("53.5 - 72.3 kg").first()).toBeVisible();
    await expect(page.getByText("63.6 kg").first()).toBeVisible();

    await page.getByRole("button", { name: /Imperial/ }).click();
    await expect(page.getByText("117.9 - 159.3 lbs").first()).toBeVisible();
    await expect(page.getByText("140.2 lbs").first()).toBeVisible();

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /117\.9–159\.3 lb.*BMI 18\.5 to under 25/);
    await expect(preview).not.toHaveAttribute("alt", /140\.2|lbs lbs/);
    await downloadCalculatorPreview(page, dialog);
  });

  // 5. Historical formulas separate + applicability limitation
  test("Reference Weight: historical formulas separate and respect applicability", async ({ page }) => {
    await page.goto("/ideal-weight");
    await page.getByLabel("Height (cm)").fill("170");
    await page.getByLabel("Age").fill("20");
    await page.locator('input[name="gender"]').first().click();

    // At 170 cm the four historical formulas show, with no BMI duplicate.
    await expect(page.getByText("Robinson Formula")).toBeVisible();
    await expect(page.getByText("Miller Formula")).toBeVisible();
    await expect(page.getByText("Bmi Formula")).not.toBeVisible();

    // Below five feet (150 cm) historical formulas are suppressed.
    await page.getByLabel("Height (cm)").fill("150");
    await expect(
      page.getByText(/Historical formulas use height above five feet/)
    ).toBeVisible();
    await expect(page.getByText("Robinson Formula")).not.toBeVisible();
    // BMI-based range still available.
    await expect(page.getByText(/Weight-for-Height Reference Range/)).toBeVisible();
    await page.getByLabel("Height (cm)").fill("99");
    await expect(page.getByText("18.1 - 24.5 kg", { exact: true })).toBeVisible();
    await expect(page.getByText("21.6 kg", { exact: true })).toBeVisible();
    await expect(page.getByText("Robinson Formula")).toHaveCount(0);
    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /18\.1–24\.5 kg/);
    await expect(preview).not.toHaveAttribute("alt", /21\.6|99 cm/);
    await closeCalculatorShare(dialog);
    await page.getByLabel("Height (cm)").fill("152.4");
    await expect(page.getByText("Robinson Formula")).toBeVisible();
  });

  // 6. Manual Macro mode hides protein g/kg (no hidden body weight)
  test("Macro: manual mode does not show protein g/kg guidance", async ({ page }) => {
    await page.goto("/macros");
    // Enter a body weight in calculated mode first (creates a hidden weight).
    await page.getByLabel("Age").fill("25");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel("Height (cm)").fill("170");
    await page.locator('input[name="gender"]').first().click();
    await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");
    await expect(page.getByText(/g per kg body weight/)).toBeVisible();

    // Switch to manual calorie mode → protein g/kg context must disappear.
    await page.getByRole("radio", { name: "Enter manually" }).click();
    await page.getByLabel("Age", { exact: true }).fill("25");
    await page.locator("#nutrition-stage").selectOption("neither");
    await page.getByLabel("Daily Calorie Target").fill("2000");
    await expect(page.getByText("125g", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/g per kg body weight/)).not.toBeVisible();
  });

  // Focused mobile layout check
  test("Mobile layout: custom training controls and reference cards fit", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/one-rm");
    await fillOneRM(page, { exercise: "Other", customName: "Leg Press", weight: 80, reps: 10 });
    await expect(page.getByText("Calculate a Custom Training Load")).toBeVisible();
    let overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.goto("/ideal-weight");
    await page.getByLabel("Height (cm)").fill("170");
    await page.getByLabel("Age").fill("20");
    overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
