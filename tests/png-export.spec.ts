import { expect, test, type Page } from "@playwright/test";
import {
  closeCalculatorShare, downloadCalculatorPreview, openCalculatorShare,
  recordCalculatorCanvas, renderedCalculatorText, selectCalculatorResults, waitForCalculatorPreview,
} from "./fixtures/calculator-sharing";

const evidence = "test-results/stage-4b";

async function confirmBmi(page: Page, weight = "80", height = "175") {
  await page.getByLabel("Weight (kg)").fill(weight);
  await page.getByLabel("Height (cm)").fill(height);
  await page.getByLabel("I am 20 years of age or older.").check();
}

const cases = [
  {
    route: "bmi", mobile: 375, desktop: 1440, darkDesktop: false,
    result: /Overweight: 26\.1 kg\/m²/, drawn: "26.1", forbidden: /\b80\b|\b175\b|\d+%/,
    setup: confirmBmi,
  },
  {
    route: "calories", mobile: 390, desktop: 1024, darkDesktop: false,
    result: /Maintenance EER: 2956 kcal\/day/, drawn: "2956", forbidden: /\b170\b|\b70\b|\b25\b|\bactive\b|2706|Mild Weight Loss/i,
    optional: "Include supporting energy estimates", extra: /Resting metabolic rate[\s\S]*1643 kcal\/day[\s\S]*Maintenance EER[\s\S]*2956 kcal\/day/,
    hidden: /2706|1643/,
    setup: async (page: Page) => {
      await page.getByLabel("Age").fill("25");
      await page.getByLabel("Weight (kg)").fill("70");
      await page.getByLabel("Height(cm)").fill("170");
      await page.locator('input[name="gender"][value="male"]').check();
      await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");
      await page.locator('label:has-text("Goal") + select').selectOption("-250");
    },
  },
  {
    route: "macros", mobile: 412, desktop: 1440, darkDesktop: true,
    result: /Protein: 136 g\/day.*Carbohydrates: 245 g\/day.*Fat: 73 g\/day/, drawn: "136",
    forbidden: /2176\.54|g per kg|body weight/i, optional: "Label the energy shares",
    extra: /25% of energy[\s\S]*45% of energy[\s\S]*30% of energy/, hidden: /25% of energy/,
    setup: async (page: Page) => {
      await page.getByRole("radio", { name: "Enter manually" }).check();
      await page.getByLabel("Age", { exact: true }).fill("25");
      await page.locator("#nutrition-stage").selectOption("neither");
      await page.getByLabel("Daily Calorie Target").fill("2176.54");
    },
  },
  {
    route: "one-rm", mobile: 320, desktop: 1024, darkDesktop: true,
    result: /Estimated one-rep maximum: 106\.7 kg/, drawn: "106.7", forbidden: /\b80\b(?!%)|\b10\b|\breps\b/i,
    optional: "Include the exercise name", extra: /Bench Press\n106\.7\nkg/, hidden: /Bench Press/,
    setup: async (page: Page) => {
      await page.getByLabel("Weight (kg)").fill("80");
      await page.getByLabel("Reps Performed").fill("10");
      await page.locator('label:has-text("Exercise") + select').selectOption("Bench Press");
    },
  },
  {
    route: "ideal-weight", mobile: 360, desktop: 768, darkDesktop: true,
    result: /Approximate weight range: 53\.5–72\.3 kg/, drawn: "53.5–72.3", forbidden: /\b170\b|\b26\b|63\.6|kg\s*kg|Ideal Weight/i,
    setup: async (page: Page) => {
      await page.getByLabel("Age").fill("26");
      await page.getByLabel("Height (cm)").fill("170");
    },
  },
  {
    route: "water-intake", mobile: 390, desktop: 768, darkDesktop: true,
    result: /Weight-based comparison: 2\.5 L\/day/, drawn: "2.5",
    forbidden: /2\.485|\b70\b|\b(?:male|female)\b|pregnancy|lactation|restriction/i,
    optional: "Include the population reference", hidden: /3\.7|Population reference/i,
    extra: /2\.5[\s\S]*Population reference[\s\S]*3\.7/,
    setup: async (page: Page) => {
      await page.getByLabel("I am 19 years of age or older.").check();
      await page.locator('input[name="gender"][value="male"]').check();
      await page.getByLabel("Body weight (kg)").fill("70");
    },
  },
  {
    route: "heart-rate", mobile: 430, desktop: 1440, darkDesktop: false,
    result: /Predicted maximum heart rate: 180 bpm/, drawn: "180",
    forbidden: /\b40\b|\b61\b|109–131|Heart Rate Reserve|Karvonen|resting/i,
    optional: "Include percentage-of-maximum zones", extra: /117–135 bpm[\s\S]*137–173 bpm/, hidden: /117–135/,
    setup: async (page: Page) => {
      await page.getByLabel("Age", { exact: true }).fill("40");
      await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("61");
    },
  },
];

test.beforeEach(async ({ page }) => {
  await recordCalculatorCanvas(page);
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
});

for (const scenario of cases) {
  test(`${scenario.route} generates decoded neutral and explicitly selected 1080px PNGs with exact download parity`, async ({ page, isMobile, baseURL }) => {
    const local = new URL(baseURL!).origin;
    const external: string[] = [];
    const outboundPosts: string[] = [];
    await page.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      // The site already loads analytics. Stub its bare script so it cannot send telemetry.
      if (request.method() === "GET" && !url.search && (
        url.href === "https://va.vercel-scripts.com/v1/script.debug.js" ||
        (url.origin === local && url.pathname === "/_vercel/insights/script.js")
      )) return route.fulfill({ contentType: "text/javascript", body: "" });
      if (url.origin !== local && url.protocol !== "data:" && url.protocol !== "blob:") {
        external.push(url.origin);
        return route.abort("blockedbyclient");
      }
      if (request.method() !== "GET" && request.method() !== "HEAD") {
        outboundPosts.push(url.pathname);
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    await page.setViewportSize({ width: isMobile ? scenario.mobile : scenario.desktop, height: isMobile ? 844 : 920 });
    await page.goto(`/${scenario.route}`);
    const dark = isMobile ? !scenario.darkDesktop : scenario.darkDesktop;
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
    await expect(page.locator("html.dark")).toHaveCount(1);

    await scenario.setup(page);
    const storageBefore = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
    const dialog = await openCalculatorShare(page);
    const filename = `nutrisculpt-${scenario.route}.png`;
    await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: "Include my results" })).not.toBeChecked();
    await expect(await waitForCalculatorPreview(dialog)).not.toHaveAttribute("alt", scenario.result);
    expect(await renderedCalculatorText(dialog)).toMatch(/NutriSculpt[\s\S]*Nourishing Bodies & Sculpting Greatness/);
    expect(await renderedCalculatorText(dialog)).not.toContain(scenario.drawn);
    const capture = process.env.NUTRISCULPT_STAGE4B_EVIDENCE === "1";
    const capture4c = process.env.NUTRISCULPT_STAGE4C_EVIDENCE === "1";
    const neutral = await downloadCalculatorPreview(page, dialog, filename,
      capture && !isMobile && scenario.route === "bmi" ? `${evidence}/bmi-neutral.png` : undefined);

    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", scenario.result);
    const resultText = await renderedCalculatorText(dialog);
    expect(resultText).toContain(scenario.drawn);
    expect(resultText).not.toMatch(scenario.forbidden);
    if (scenario.optional) {
      expect(resultText).not.toMatch(scenario.hidden!);
      await dialog.getByRole("checkbox", { name: scenario.optional }).check();
      await expect.poll(() => renderedCalculatorText(dialog)).toMatch(scenario.extra!);
      expect(await renderedCalculatorText(dialog)).not.toMatch(scenario.forbidden);
    }
    const resultPath = !isMobile && (capture || capture4c)
      ? `${capture4c ? "test-results/stage-4c" : evidence}/${scenario.route}-result.png`
      : undefined;
    const selected = await downloadCalculatorPreview(page, dialog, filename, resultPath);
    expect(selected).not.toBe(neutral);

    const screenshot = !isMobile && scenario.route === "bmi" ? "dialog-bmi-desktop-dark"
      : !isMobile && scenario.route === "macros" ? "dialog-desktop-dark"
      : isMobile && scenario.route === "water-intake" ? "dialog-water-mobile-dark"
      : isMobile && scenario.route === "heart-rate" ? "dialog-mobile-dark"
      : null;
    if (capture && screenshot) await page.screenshot({ path: `${evidence}/${screenshot}.png`, scale: "css" });
    await expect.poll(() => dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await closeCalculatorShare(dialog);
    expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(storageBefore);
    expect(new URL(page.url()).search).toBe("");
    expect(outboundPosts).toEqual([]);
    expect(external).toEqual([]);
  });
}

test("BMI adult confirmation is required to put a result on the image", async ({ page }) => {
  await page.goto("/bmi");
  await page.getByLabel("Weight (kg)").fill("80");
  await page.getByLabel("Height (cm)").fill("175");
  const dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  expect(await renderedCalculatorText(dialog)).not.toContain("26.1");
  await closeCalculatorShare(dialog);
  await confirmBmi(page);
  const allowed = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(allowed)).toHaveAttribute("alt", /26\.1 kg\/m²/);
});

test("reference weight renders the imperial units and exact adult BMI boundary", async ({ page }) => {
  await page.goto("/ideal-weight");
  await page.getByRole("button", { name: /^Imperial/ }).click();
  await page.getByLabel("Height (ft)").fill("5");
  await page.getByLabel("Height (in)").fill("7");
  await page.getByLabel("Age").fill("26");
  const dialog = await openCalculatorShare(page);
  const preview = await selectCalculatorResults(dialog);
  await expect(preview).toHaveAttribute("alt", /118\.1–159\.6 lb.*BMI 18\.5 to under 25/);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/lb lb|kg|Ideal Weight|\b26\b/i);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-ideal-weight.png");
});

test("BMI boundary shown on the page, gauge and actual image is consistent with raw classification", async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 375 : 1440, height: 920 });
  await page.goto("/bmi");
  await confirmBmi(page, "99.99", "200");
  const panel = page.getByRole("region", { name: "Your BMI Result" });
  await expect(panel.locator("[data-result-value] span").first()).toHaveText("<25");
  await expect(panel.getByRole("status")).toContainText("less than 25");
  const categories = page.getByRole("region", { name: "Adult BMI Categories" });
  await expect(categories.getByRole("img", { name: /Current BMI less than 25/ })).toBeVisible();
  expect(Number(await categories.locator("[data-bmi-marker]").getAttribute("x2"))).toBeLessThan(108);
  if (!isMobile && process.env.NUTRISCULPT_STAGE4B_EVIDENCE === "1") {
    await panel.locator("..").screenshot({ path: `${evidence}/bmi-boundary-on-screen.png`, style: "header { visibility: hidden; }" });
  }
  const dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Healthy Weight: less than 25 kg\/m²/);
  expect(await renderedCalculatorText(dialog)).toContain("<25");
  const boundaryPath = !isMobile && process.env.NUTRISCULPT_STAGE4B_EVIDENCE === "1"
    ? `${evidence}/bmi-boundary-result.png` : undefined;
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-bmi.png", boundaryPath);
  await closeCalculatorShare(dialog);
  const marker = categories.locator("[data-bmi-marker]");
  const boundaryX = await marker.getAttribute("x2");
  await page.getByRole("button", { name: /^Imperial/ }).click();
  await expect(marker).toHaveAttribute("x2", boundaryX!);
  await expect(panel.locator("[data-result-value] span").first()).toHaveText("<25");
  await page.getByRole("button", { name: /^Metric/ }).click();
  await page.getByLabel("Weight (kg)").fill("100");
  const thresholdDialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(thresholdDialog)).toHaveAttribute("alt", /Overweight: 25 kg\/m²/);
  await closeCalculatorShare(thresholdDialog);

  await page.getByLabel("Weight (kg)").fill("220");
  const aboveScale = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(aboveScale)).toHaveAttribute("alt", /Class 3 Obesity \/ Severe Obesity: 55 kg\/m²/);
  expect(await renderedCalculatorText(aboveScale)).toContain("Result exceeds gauge scale");
});
