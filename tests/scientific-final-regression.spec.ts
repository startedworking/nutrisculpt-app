import { test, expect, type Page } from "@playwright/test";
import { openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

/*
 * NutriSculpt — 04E-2G final numerical accuracy & session persistence coverage.
 *
 * Focused, high-risk regressions only. Full Desktop + Mobile site regression is
 * deferred to 04J. These tests run against the production build served by
 * `npm run start` (http://localhost:3000), NOT the broken Turbopack dev server.
 *
 * Exact numeric values are asserted (not just the presence of "kg"/"lbs").
 */

const fillByLabel = async (page, label, value) => {
  const byLabel = page.getByLabel(label);
  if ((await byLabel.count()) > 0) {
    const el = byLabel.first();
    const tag = await el.evaluate((n) => n.tagName);
    if (tag === "SELECT") await el.selectOption(value);
    else await el.fill(value);
    return;
  }
  const adj = page.locator(
    `label:has-text('${label}') + input, label:has-text('${label}') + select`
  );
  if ((await adj.count()) > 0) {
    const el = adj.first();
    const tag = await el.evaluate((n) => n.tagName);
    if (tag === "SELECT") await el.selectOption(value);
    else await el.fill(value);
    return;
  }
  await page.getByRole("radio", { name: value, exact: true }).first().click();
};

const maintenanceEnergy = (page: Page) => page.getByRole("article").filter({
  has: page.getByRole("heading", { name: "Estimated Maintenance Energy" }),
}).getByText(/^[\d,]+ kcal\/day$/);

test.describe("Scientific final regression", () => {
  // ------------------------------------------------------------------
  // 1. Transformation complete snapshot → reload → restored snapshot
  // ------------------------------------------------------------------
  test("Transformation: snapshot survives reload with matching results and PAL", async ({
    page,
  }) => {
    await page.goto("/transformation");

    await page.getByLabel("Age (years)").fill("30");
    await page.getByRole("radio", { name: /^male$/i }).check();
    await page.getByLabel("Physical Activity Level").selectOption("low_active");
    await page.getByLabel(/What would you like to work on/).selectOption("health");
    await page
      .getByLabel(/How much aerobic activity do you usually do each week/)
      .selectOption("150_299");
    await page.getByLabel(/Typical intensity/).selectOption("moderate");
    await page
      .getByLabel(/How many days per week do you perform strength-training exercises/)
      .selectOption("2");
    await page.getByLabel(/Weight \(kg\)/).fill("70");
    await page.getByLabel(/Height \(cm\)/).fill("175");

    await page.getByRole("button", { name: "View My Fitness & Health Snapshot" }).click();

    await expect(
      page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })
    ).toBeVisible();
    const energy = maintenanceEnergy(page);
    await expect(energy).toHaveText("2,755 kcal/day");
    const before = await energy.innerText();

    // Reload: the completed snapshot must be restored from session storage.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })
    ).toBeVisible();
    await expect(energy).toHaveText(before);

    // Adjust Inputs reveals the form with the restored PAL selection.
    await page.getByRole("button", { name: "Adjust Inputs" }).click();
    await expect(page.getByLabel("Physical Activity Level")).toHaveValue(
      "low_active"
    );
  });

  // ------------------------------------------------------------------
  // 2. Transformation → Expert Connect → return → snapshot restored
  // ------------------------------------------------------------------
  test("Transformation: snapshot restored after Expert Connect return", async ({
    page,
  }) => {
    await page.goto("/transformation");

    await page.getByLabel("Age (years)").fill("35");
    await page.getByRole("radio", { name: /^female$/i }).check();
    await page.getByLabel("Physical Activity Level").selectOption("active");
    await page.getByLabel(/What would you like to work on/).selectOption("strength");
    await page
      .getByLabel(/How much aerobic activity do you usually do each week/)
      .selectOption("75_149");
    await page.getByLabel(/Typical intensity/).selectOption("vigorous");
    await page
      .getByLabel(/How many days per week do you perform strength-training exercises/)
      .selectOption("3_4");
    await page.getByLabel(/Weight \(kg\)/).fill("65");
    await page.getByLabel(/Height \(cm\)/).fill("165");

    await page.getByRole("button", { name: /^Hydration & Health Considerations/ }).click();
    const lifeStage = page.getByLabel("Are you currently pregnant or breastfeeding?");
    const restriction = page.getByLabel(/Do you have a medical condition or prescribed fluid restriction/);
    await lifeStage.selectOption("neither");
    await restriction.selectOption("no");
    const submit = page.getByRole("button", { name: "View My Fitness & Health Snapshot" });
    await submit.click();
    await expect(
      page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })
    ).toBeVisible();
    const energy = maintenanceEnergy(page);
    await expect(energy).toHaveText("2,346 kcal/day");
    const before = await energy.innerText();
    const stored = await page.evaluate(() => sessionStorage.getItem("nutrisculpt:transformation:v2"));
    expect(stored).not.toBeNull();
    expect(stored).not.toMatch(/hydrationLifeStage|medicalRestriction|pregnant|breastfeeding/);

    // Navigate to Expert Connect and return via the in-app back link.
    const main = page.getByRole("main");
    await main.getByRole("link", { name: "Connect to an Expert", exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === "/expert-connect" &&
      url.searchParams.get("source") === "entry:snapshot" && url.searchParams.get("goal") === "strength");
    await main.getByRole("link", { name: /Back/ }).click();

    await expect(page).toHaveURL(/transformation/);
    await expect(
      page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })
    ).toBeVisible();
    // Restore the assessment, while requiring fresh consent-sensitive answers.
    const nutrition = page.getByRole("region", { name: "Energy & Nutrition" });
    await expect(nutrition).toContainText("Additional life-stage confirmation is needed");
    await expect(nutrition.getByText(/kcal\/day/)).toHaveCount(0);
    await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toHaveCount(0);
    await nutrition.getByRole("button", { name: "Confirm Nutrition Eligibility" }).click();
    await expect(lifeStage).toBeFocused();
    await expect(lifeStage).toHaveValue("");
    await expect(restriction).toHaveValue("");
    await expect(page.getByLabel("Physical Activity Level")).toHaveValue("active");
    await lifeStage.selectOption("neither");
    await restriction.selectOption("no");
    await submit.click();
    await expect(energy).toHaveText(before);
    await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toBeVisible();
  });

  // ------------------------------------------------------------------
  // 3. 1RM Imperial page/share numerical agreement (80 kg × 10 reps)
  // ------------------------------------------------------------------
  test("1RM: Metric 106.7 kg and Imperial 235.2 lb agree across page and share", async ({
    page,
  }) => {
    await page.goto("/one-rm");
    await page.getByLabel("Weight (kg)").fill("80");
    await page.getByLabel("Reps Performed").fill("10");

    // Metric primary display (Brzycki 106.666… → 106.7 kg).
    await expect(page.getByText("106.7", { exact: true }).first()).toBeVisible();

    // The same canonical input produces 235.2 lb in Imperial.
    await page.getByRole("button", { name: /Imperial/ }).click();
    await expect(page.getByText("235.2", { exact: true }).first()).toBeVisible();

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /Estimated one-rep maximum: 235\.2 lb/);
    await expect(preview).not.toHaveAttribute("alt", /106\.7 kg/);
  });

  // ------------------------------------------------------------------
  // 4. Reference Weight Imperial range + BMI-22 reference agreement
  // ------------------------------------------------------------------
  test("Reference Weight: Imperial range and BMI-22 reference convert correctly", async ({
    page,
  }) => {
    await page.goto("/ideal-weight");
    await page.getByLabel("Height (cm)").fill("170");
    await page.getByLabel("Age").fill("20");

    // Metric reference point and range (BMI 22 → 63.6 kg; 18.5–<25 → 53.5–72.3 kg).
    await expect(page.getByText("53.5 - 72.3 kg").first()).toBeVisible();
    await expect(page.getByText("63.6 kg").first()).toBeVisible();

    // Toggle to Imperial (canonical 170 cm persists).
    await page.getByRole("button", { name: /Imperial/ }).click();

    // Imperial range: 53.5 kg → 117.9 lb, 72.25 kg → 159.3 lb.
    await expect(page.getByText("117.9 - 159.3 lbs").first()).toBeVisible();
    // Imperial BMI-22 reference point: 63.6 kg → 140.2 lb.
    await expect(page.getByText("140.2 lbs").first()).toBeVisible();

    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", /117\.9–159\.3 lb/);
    await expect(preview).not.toHaveAttribute("alt", /140\.2/);
  });
});
