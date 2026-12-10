import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  calculatorImage, closeCalculatorShare, downloadCalculatorPreview, openCalculatorShare,
  recordCalculatorCanvas, renderedCalculatorText, selectCalculatorResults,
} from "./fixtures/calculator-sharing";

const evidence = "test-results/stage-4c";
const capturing = process.env.NUTRISCULPT_STAGE4C_EVIDENCE === "1";
const chart = (page: Page, kind: string) => page.locator(`[data-chart="${kind}"]`);
const series = (view: Locator, id: string) => view.locator(`[data-series="${id}"]`);

function percentage(node: Locator, property: "width" | "height" | "left") {
  return node.evaluate((element, key) => parseFloat((element as HTMLElement).style[key]), property);
}

async function pixels(preview: Locator, points: [number, number][]) {
  return preview.evaluate(async (image: HTMLImageElement, at) => {
    const bitmap = await createImageBitmap(await (await fetch(image.currentSrc)).blob());
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return at.map(([x, y]) => "#" + Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3),
      (byte) => byte.toString(16).padStart(2, "0")).join(""));
  }, points);
}

async function fillEnergy(page: Page, goal = "-250") {
  await page.getByLabel("Age").fill("25");
  await page.getByLabel("Weight (kg)").fill("70");
  await page.getByLabel("Height(cm)").fill("170");
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");
  await page.locator('label:has-text("Goal") + select').selectOption(goal);
}

async function fillStrength(page: Page) {
  await page.getByLabel("Weight (kg)").fill("87");
  await page.getByLabel("Reps Performed").fill("10");
}

async function fillWeight(page: Page) {
  await page.getByLabel("Age").fill("26");
  await page.getByLabel("Height (cm)").fill("170");
}

async function fillDailyWater(page: Page) {
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.locator('input[name="gender"][value="male"]').check();
  await page.getByLabel("Body weight (kg)").fill("70");
}

async function fillHeart(page: Page) {
  await page.getByLabel("Age", { exact: true }).fill("40");
  await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("60");
}

test.beforeEach(async ({ page }) => {
  test.setTimeout(75_000);
  await recordCalculatorCanvas(page);
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.route(/\/_vercel\/insights\/script\.js|va\.vercel-scripts\.com/, (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }));
});

test("daily energy uses a shared zero scale for deficit, maintenance and surplus, with an optional PNG chart", async ({ page }) => {
  await page.goto("/calories");
  await fillEnergy(page);
  const energy = chart(page, "energy");
  const goal = page.locator('label:has-text("Goal") + select');
  const maintenance = await percentage(series(energy, "maintenance"), "width");
  expect(maintenance).toBeCloseTo(2956 / 40, 1);
  expect(await percentage(series(energy, "goal"), "width")).toBeCloseTo(2706 / 40, 1);
  expect(await percentage(series(energy, "resting"), "width")).toBeCloseTo(1643 / 40, 1);

  let dialog = await openCalculatorShare(page);
  const preview = await selectCalculatorResults(dialog);
  await expect(preview).toHaveAttribute("alt", /Goal-adjusted estimate: 2706 kcal\/day/);
  expect(await pixels(preview, [[450, 577], [700, 645]])).toEqual(["#ffffff", "#ffffff"]);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/Maintenance|2956|Resting|1643|4000/);
  await dialog.getByRole("checkbox", { name: "Include supporting energy estimates" }).check();
  await expect(preview).toHaveAttribute("alt", /Maintenance EER: 2956 kcal\/day/);
  expect(await pixels(preview, [[200, 577], [500, 577], [700, 645], [625, 713]])).toEqual(
    ["#64748b", "#e3eaf1", "#2b62b1", "#b46121"]);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-calories.png");
  await closeCalculatorShare(dialog);

  await goal.selectOption("0");
  await expect(energy.getByText("Goal estimate and maintenance EER")).toBeVisible();
  await expect(series(energy, "maintenance")).toHaveCount(0);
  expect(await percentage(series(energy, "goal"), "width")).toBe(maintenance);
  dialog = await openCalculatorShare(page);
  const equal = await selectCalculatorResults(dialog);
  await expect(equal).not.toHaveAttribute("alt", /equals maintenance EER/);
  await dialog.getByRole("checkbox", { name: "Include supporting energy estimates" }).check();
  await expect(equal).toHaveAttribute("alt", /equals maintenance EER/);
  expect(await renderedCalculatorText(dialog)).toContain("Goal estimate and maintenance EER");
  await closeCalculatorShare(dialog);
  await goal.selectOption("250");
  expect(await percentage(series(energy, "goal"), "width")).toBeCloseTo(3206 / 40, 1);
  expect(await percentage(series(energy, "maintenance"), "width")).toBe(maintenance);
  await page.getByRole("button", { name: /^Imperial/ }).click();
  expect(await percentage(series(energy, "goal"), "width")).toBeCloseTo(3206 / 40, 1);
  expect(await percentage(series(energy, "maintenance"), "width")).toBe(maintenance);
});

test("the strength ladder preserves off-step selections privately and converts raw-derived loads", async ({ page }) => {
  await page.goto("/one-rm");
  await fillStrength(page);
  const ladder = chart(page, "strength");
  const custom = page.getByLabel("Custom training percentage value");
  await custom.fill("75");
  await expect(ladder.getByText("Selected 75% · 87 kg")).toBeVisible();
  expect(await percentage(ladder.locator("[data-selection]").first(), "left")).toBe(75);
  const labels = ladder.locator("li strong");
  await expect(labels).toHaveText(["116 kg", "104.4 kg", "92.8 kg", "81.2 kg", "69.6 kg"]);
  expect(await percentage(series(ladder, "60"), "width")).toBe(60);

  let dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /90% 104\.4 kg/);
  const selectedAt75 = await downloadCalculatorPreview(page, dialog);
  expect(await pixels(calculatorImage(dialog), [[530, 744], [555, 744]])).toEqual(["#7455a6", "#e3eaf1"]);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/87 kg|75%|Selected|reps/);
  await closeCalculatorShare(dialog);
  await custom.fill("76");
  await expect(ladder.getByText(/Selected 76%/)).toBeVisible();
  dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  expect(await downloadCalculatorPreview(page, dialog)).toBe(selectedAt75);
  await closeCalculatorShare(dialog);

  await page.getByLabel("Reps Performed").fill("6");
  await expect(labels.first()).toHaveText("101 kg");
  await page.getByRole("button", { name: /^Imperial/ }).click();
  await expect(labels.first()).toHaveText("222.7 lb");
  dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /222\.7 lb/);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-one-rm.png");
  await closeCalculatorShare(dialog);
  await page.getByRole("button", { name: /^Metric/ }).click();
  await expect(labels.first()).toHaveText("101 kg");
});

test("the weight ruler moves both bounds with height and keeps the BMI 22 marker private", async ({ page }) => {
  await page.goto("/ideal-weight");
  await fillWeight(page);
  const ruler = chart(page, "weight");
  const interval = series(ruler, "interval");
  expect(await percentage(interval, "left")).toBeCloseTo(53.465 / 1.2, 1);
  const initial = await percentage(interval, "width");
  await expect(ruler.locator("[data-bmi22]")).toHaveCount(1);
  await expect(ruler.getByText("120", { exact: true })).toBeVisible();
  let dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /53\.5–72\.3 kg.*BMI 18\.5 to under 25/);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/BMI 22|63\.6/);
  expect(await pixels(calculatorImage(dialog), [[380, 627], [530, 627], [650, 627]])).toEqual(
    ["#e3eaf1", "#21835e", "#e3eaf1"]);
  const noHistory = await downloadCalculatorPreview(page, dialog);
  await closeCalculatorShare(dialog);
  await page.locator('input[name="gender"][value="male"]').check();
  dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  expect(await downloadCalculatorPreview(page, dialog)).toBe(noHistory);
  await closeCalculatorShare(dialog);

  const height = page.getByLabel("Height (cm)");
  await height.fill("190");
  expect(await percentage(interval, "left")).toBeCloseTo(66.785 / 1.2, 1);
  expect(await percentage(interval, "width")).toBeGreaterThan(initial);
  await expect(ruler.getByText("120", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Imperial/ }).click();
  await expect(ruler.getByText("147.2 lb")).toBeVisible();
  await expect(ruler.getByText("199.0 lb")).toBeVisible();
  await page.getByRole("button", { name: /^Metric/ }).click();
  await height.fill("260");
  await expect(ruler.getByText("200", { exact: true })).toBeVisible();
});

test("daily water uses labelled volume, expands for larger estimates and respects restrictions", async ({ page }) => {
  await page.goto("/water-intake");
  const vessel = chart(page, "water");
  await expect(vessel).toHaveCount(0);
  await fillDailyWater(page);
  expect(await percentage(series(vessel, "volume"), "height")).toBeCloseTo(62.125);
  const weight = page.getByLabel("Body weight (kg)");
  await weight.fill("110");
  expect(await percentage(series(vessel, "volume"), "height")).toBeCloseTo(97.625);
  await weight.fill("160");
  await expect(vessel.getByText("8", { exact: true }).filter({ visible: true })).toBeVisible();
  expect(await percentage(series(vessel, "volume"), "height")).toBeCloseTo(71);
  await page.getByRole("button", { name: /^Imperial/ }).click();
  await expect(vessel.getByText("Volume scale (US fl oz)")).toBeVisible();
  const dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /192\.1 US fl oz\/day/);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
  await closeCalculatorShare(dialog);
  await page.getByLabel("Heart Disease").check();
  await expect(vessel).toHaveCount(0);
  const restricted = await openCalculatorShare(page);
  await expect(restricted.getByRole("radio", { name: "Include my results" })).toBeDisabled();
});

test("exercise water draws true zero and leaves the vessel unchanged when recovery is disclosed", async ({ page, isMobile }) => {
  await page.goto("/water-intake");
  await page.getByRole("button", { name: /Exercise Hydration & Recovery/ }).click();
  const vessel = chart(page, "water");
  await expect(vessel).toHaveCount(0);
  await page.getByLabel("Pre-exercise weight (kg)").fill("75");
  const post = page.getByLabel("Post-exercise weight (kg)");
  await post.fill("74");
  await page.locator('input[name="recoveryWindow"][value="short"]').check();
  expect(await percentage(series(vessel, "volume"), "height")).toBe(50);
  let dialog = await openCalculatorShare(page);
  const selected = await selectCalculatorResults(dialog);
  const points: [number, number][] = [[759, 550], [759, 600], [759, 728]];
  const fluidPixels = await pixels(selected, points);
  expect(fluidPixels).toEqual(["#edf8ff", "#65afe7", "#65afe7"]);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/1\.25|Short recovery/);
  await dialog.getByRole("checkbox", { name: /short-window/ }).check();
  await expect(selected).toHaveAttribute("alt", /1\.25–1\.5 L/);
  expect(await pixels(selected, points)).toEqual(fluidPixels);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png",
    capturing && !isMobile ? `${evidence}/exercise-hydration-result.png` : undefined);
  await closeCalculatorShare(dialog);

  await post.fill("75");
  await expect(page.getByRole("heading", { name: "No Estimated Fluid Deficit" })).toBeVisible();
  expect(await percentage(series(vessel, "volume"), "height")).toBe(0);
  dialog = await openCalculatorShare(page);
  const zero = await selectCalculatorResults(dialog);
  await expect(zero).toHaveAttribute("alt", /fluid deficit: 0 L/);
  expect(await pixels(zero, points)).toEqual(["#edf8ff", "#edf8ff", "#edf8ff"]);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
  await closeCalculatorShare(dialog);
  await post.clear();
  await expect(vessel).toHaveCount(0);
});

test("heart-rate methods share a reference scale and retain precise gaps, while shared PNGs exclude reserve", async ({ page }) => {
  await page.goto("/heart-rate");
  await fillHeart(page);
  const charts = chart(page, "heart-rate");
  await expect(charts).toHaveCount(2);
  const [maxChart, reserveChart] = [charts.nth(0), charts.nth(1)];
  expect(await percentage(series(maxChart, "moderate"), "left")).toBeCloseTo(48.75);
  expect(await percentage(series(maxChart, "moderate"), "width")).toBeCloseTo(7.5);
  expect(await percentage(series(maxChart, "vigorous"), "left")).toBeCloseTo(137 / 2.4);
  expect(await percentage(series(reserveChart, "moderate"), "left")).toBe(45);
  expect(await percentage(series(reserveChart, "vigorous"), "left")).toBeCloseTo(55);
  expect(await percentage(reserveChart.locator("[data-maximum]"), "left")).toBe(75);

  async function shareZones() {
    const dialog = await openCalculatorShare(page);
    const preview = await selectCalculatorResults(dialog);
    expect(await pixels(preview, [[555, 608], [597, 608], [637, 608]])).toEqual(["#ffffff", "#ffffff", "#ffffff"]);
    await dialog.getByRole("checkbox", { name: "Include percentage-of-maximum zones" }).check();
    await expect(preview).toHaveAttribute("alt", /117–135 bpm.*137–173 bpm/);
    expect(await pixels(preview, [[555, 608], [597, 608], [637, 608], [755, 608]])).toEqual(
      ["#2b62b1", "#e3eaf1", "#b33f62", "#10243a"]);
    const digest = await downloadCalculatorPreview(page, dialog, "nutrisculpt-heart-rate.png");
    await closeCalculatorShare(dialog);
    return digest;
  }
  const shared = await shareZones();
  await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("70");
  expect(await percentage(series(reserveChart, "moderate"), "left")).not.toBe(45);
  expect(await shareZones()).toBe(shared);
  await page.getByLabel("Age", { exact: true }).fill("50");
  expect(await percentage(series(maxChart, "moderate"), "left")).toBeCloseTo(112 / 2.4);
  expect(await percentage(maxChart.locator("[data-maximum]"), "left")).toBeCloseTo(173 / 2.4);
});

test("macro PNG segments cover the actual energy shares without requiring percentage labels", async ({ page }) => {
  await page.goto("/macros");
  await page.getByRole("radio", { name: "Enter manually" }).check();
  await page.getByLabel("Daily Calorie Target").fill("2176.54");
  const dialog = await openCalculatorShare(page);
  const preview = await selectCalculatorResults(dialog);
  const points: [number, number][] = [[324, 746], [326, 746], [711, 746], [713, 746]];
  const proportions = ["#b33f58", "#2b62b1", "#2b62b1", "#a86217"];
  expect(await pixels(preview, points)).toEqual(proportions);
  expect(await renderedCalculatorText(dialog)).not.toContain("25% of energy");
  await dialog.getByRole("checkbox", { name: "Label the energy shares" }).check();
  await expect(preview).toHaveAttribute("alt", /Protein: 25 %/);
  expect(await pixels(preview, points)).toEqual(proportions);
  await closeCalculatorShare(dialog);

  await page.locator('label:has-text("Choose Preset") + select').selectOption("High Protein");
  const updated = await openCalculatorShare(page);
  const revised = await selectCalculatorResults(updated);
  await expect(revised).toHaveAttribute("alt", /Protein: 190 g\/day/);
  expect(await pixels(revised, [[380, 746], [600, 746], [820, 746]])).toEqual(
    ["#b33f58", "#2b62b1", "#a86217"]);
});

const layouts = [
  { route: "calories", kind: "energy", fill: fillEnergy },
  { route: "one-rm", kind: "strength", fill: fillStrength },
  { route: "ideal-weight", kind: "weight", fill: fillWeight },
  { route: "water-intake", kind: "water", fill: fillDailyWater },
  { route: "heart-rate", kind: "heart-rate", fill: fillHeart },
];

for (const { route, kind, fill } of layouts) {
  test(`${route} chart fits at 320–1440px in both themes with large text`, async ({ page, isMobile }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/${route}`);
    await fill(page);
    const visual = chart(page, kind).first();
    for (const dark of [false, true]) {
      if (dark) await page.getByRole("button", { name: "Switch to dark mode" }).click();
      for (const width of [1440, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 850 });
        await page.evaluate((larger) => { document.documentElement.style.fontSize = larger ? "150%" : ""; }, width <= 390);
        await expect(visual).toBeVisible();
        expect(await visual.evaluate((node) => {
          const { left, right } = node.getBoundingClientRect();
          return left >= 0 && right <= window.innerWidth && node.scrollWidth <= node.clientWidth + 1;
        }), `${width}px · ${dark ? "dark" : "light"}`).toBe(true);
      }
      if (capturing && ((!isMobile && !dark) || (isMobile && dark))) {
        await page.setViewportSize({ width: isMobile ? 390 : 1440, height: 900 });
        await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
        const specimen = kind === "water" ? page.getByRole("region", { name: "Weight-Based Daily Water Reference" }) : visual;
        await specimen.scrollIntoViewIfNeeded();
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        const path = `${evidence}/${route}-${isMobile ? "mobile-dark" : "desktop-light"}.png`;
        if (isMobile && kind === "water") {
          await specimen.evaluate((node) => window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top - 85));
          await expect.poll(() => specimen.evaluate((node) => {
            const { top, bottom } = node.getBoundingClientRect();
            return top >= 64 && bottom <= window.innerHeight;
          })).toBe(true);
          await page.screenshot({ path, scale: "css" });
        } else {
          await specimen.screenshot({ path, scale: "css", style: "header { visibility: hidden; }" });
        }
      }
    }
  });
}
