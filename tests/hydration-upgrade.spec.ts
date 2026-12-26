import { test, expect } from "@playwright/test";
import { downloadCalculatorPreview, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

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

test("R1-D2 water population reference works without a weight and respects a prescribed fluid restriction", async ({ page }) => {
  await page.goto("/water-intake");
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.getByRole("radio", { name: /^female$/i }).check();
  await page.getByRole("radio", { name: "Neither" }).check();
  const primary = page.getByRole("region", { name: "Population Adequate Intake reference" });
  await expect(primary).toContainText("2.7 L/day");
  await expect(page.getByText("Weight-based survey comparison")).toHaveCount(0);
  await page.getByLabel("Body weight (kg)").fill("70");
  await expect(page.locator("[data-result-value]")).toHaveText(["Approximately 2.5 L/day", "2.7 L/day"]);
  await page.getByLabel("Prescribed fluid restriction").check();
  await expect(page.locator("[data-result-value], [data-chart=water]")).toHaveCount(0);
  const dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
});

test("R1-D2.2 legacy workout links and restored state only open Daily Hydration", async ({ page }) => {
  await page.goto("/water-intake?mode=exercise#workout");
  const subtitle = "Explore your daily total water intake based on your body weight, including water from food and beverages.";
  const dailyOnly = async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hydration Calculator");
    await expect(page.getByText(subtitle, { exact: true })).toBeVisible();
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", subtitle);
    await expect(page.getByLabel("Body weight (kg)")).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/Calculation mode|Workout|Recovery guidance|Pre-exercise|Post-exercise|Body Mass Change/i);
    await expect(page.getByRole("button", { name: "Daily Hydration" })).toHaveCount(0);
    await expect(page.locator('main input[type="number"]')).toHaveCount(1);
  };
  await dailyOnly();
  await page.evaluate(() => {
    sessionStorage.setItem("hydrationMode", "exercise");
    localStorage.setItem("hydrationMode", "workout");
    history.replaceState({ ...history.state, mode: "exercise" }, "", "/water-intake?mode=workout#exercise");
  });
  await page.reload();
  await dailyOnly();
  await fillWaterDaily(page, { weightKg: 70 });
  await expect(page.getByText("Approximately 2.5 L/day", { exact: true })).toBeVisible();
  await dailyOnly();
});

test("Daily water references and announcements stay clear at narrow widths", async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 320 : 412, height: 850 });
  await page.goto("/water-intake");
  if (isMobile) await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.evaluate(() => { document.documentElement.style.fontSize = "125%"; });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const status = page.locator('p[role="status"][aria-atomic="true"]');
  await fillWaterDaily(page, { weightKg: 70 });
  const daily = page.getByRole("region", { name: "Weight-based survey comparison" });
  await expect(daily).toContainText("Approximately 2.5 L/day");
  await expect(daily).toContainText(/food and beverages.*activity.*sweating and health/);
  await expect(page.getByText(/Don’t add the figures together/)).toBeVisible();
  await expect(status).toContainText("Approximately 2.5 L/day from food and beverages");
  await page.getByRole("button", { name: /Imperial/ }).click();
  await expect(daily).toContainText("Approximately 84.0 US fl oz/day");
  await expect(status).toContainText("Approximately 84.0 US fl oz/day");
  expect(await fits()).toBe(true);
  await page.getByRole("button", { name: /Metric/ }).click();
  const weight = page.getByLabel("Body weight (kg)");
  await weight.fill("7.5");
  await expect(daily).toHaveCount(0);
  await expect(status).not.toContainText(/Approximately|L\/day/);
  await weight.fill("92");
  await expect(status).toContainText("Approximately 3.3 L/day");

  await page.getByRole("button", { name: "What do these results mean?" }).press("Enter");
  await expect(page.getByText(/35\.5 mL per kilogram.*3266 mL\/day/)).toBeVisible();
  expect(await fits()).toBe(true);
});

test.describe("Hydration Calculator upgrade", () => {
  test("Daily: weight-based reference shows correct L/day from 35.5 mL/kg", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Hydration Calculator/ })).toBeVisible();
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByRole("heading", { name: "Weight-based survey comparison" })).toBeVisible();
    await expect(page.getByText("Approximately 2.5 L/day", { exact: true })).toBeVisible();
    await expect(page.getByText(/≈ 84 US fl oz · ≈ 10\.5 US cups/)).toBeVisible();
    await page.getByRole("button", { name: "What do these results mean?" }).click();
    await expect(page.getByText(/35\.5 mL per kilogram.*2485 mL\/day/)).toBeVisible();
  });

  test("Daily: population guideline comparison table is shown", async ({
    page,
  }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByRole("heading", { name: "Population Guideline Comparison" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "3.7 L/day" })).toBeVisible();
    await expect(page.getByText("2.7 L/day")).toBeVisible();
    await expect(page.getByText("3.0 L/day")).toBeVisible();
    await expect(page.getByText("3.8 L/day")).toBeVisible();
  });

  test("Daily: medical restriction hides estimate", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await page.getByLabel("Heart Disease").check();
    await expect(page.getByText("General estimate not shown")).toBeVisible();
    const dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  });

  test("Daily: numeric wheel protection", async ({ page }) => {
    await page.goto("/water-intake");
    const input = page.getByLabel("Body weight (kg)");
    await input.click();
    await input.fill("75");
    await expect(input).toHaveValue("75");

    await input.hover();
    await page.mouse.wheel(0, 400);
    await expect(input).toHaveValue("75");
  });

  test("Daily: shareable PNG is generated", async ({ page }) => {
    await page.goto("/water-intake");
    await page.waitForLoadState("networkidle");
    await fillWaterDaily(page, { weightKg: 70, sex: "male" });

    await expect(page.getByText("Approximately 2.5 L/day", { exact: true })).toBeVisible();
    await exportPng(page);
  });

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
