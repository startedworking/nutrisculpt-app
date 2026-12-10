import { expect, test, type Locator, type Page } from "@playwright/test";
import { calculatorShareButton, closeCalculatorShare, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

const evidenceDir = "test-results/stage-4a";

const views = [
  { route: "bmi", title: "Your BMI Result", values: ["24.98 kg/m²", "74–100 kg"], desktop: 1440, mobile: 375, darkDesktop: false, sample: "01-bmi-desktop-light", setup: fillBmi, invalid: clearBmi },
  { route: "calories", title: "Daily Calorie Estimates", values: ["2706 kcal/day", "2956 kcal/day", "1643 kcal/day"], desktop: 1440, mobile: 390, darkDesktop: false, sample: "02-calories-desktop-light", setup: fillCalories, invalid: clearCalories },
  { route: "macros", title: "Daily Macronutrient Distribution", values: ["125g", "225g", "67g"], desktop: 1024, mobile: 412, darkDesktop: false, sample: "03-macros-mobile-dark", setup: fillMacros, invalid: clearMacros },
  { route: "one-rm", title: "Estimated 1RM Results", values: ["106.7 kg", "106.7 kg", "107 kg", "107 kg", "101 kg", "105 kg", "100 kg", "108 kg"], desktop: 1024, mobile: 320, darkDesktop: true, sample: "04-one-rm-small-mobile-light", setup: fillStrength, invalid: clearStrength },
  { route: "ideal-weight", title: "Weight-for-Height Reference Range", values: ["53.5 - 72.3 kg", "63.6 kg"], desktop: 1024, mobile: 360, darkDesktop: false, setup: fillReference, invalid: underageReference },
  { route: "water-intake", title: "Weight-Based Daily Water Reference", values: ["2.485 L/day"], desktop: 768, mobile: 390, darkDesktop: false, sample: "05-water-tablet-light", setup: fillWater, invalid: restrictWater },
  { route: "heart-rate", title: "Your Heart Rate Training Zones", values: ["180 bpm", "117 – 135 bpm", "137 – 173 bpm", "108 – 131 bpm", "132 – 167 bpm"], desktop: 1440, mobile: 430, darkDesktop: true, sample: "06-heart-rate-desktop-dark", setup: fillHeart, invalid: underageHeart },
];

test.beforeEach(async ({ page, baseURL }) => {
  const local = new URL(baseURL!).origin;
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === local || url.protocol === "data:" || url.protocol === "blob:"
      ? route.continue()
      : route.abort("blockedbyclient");
  });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
});

function result(page: Page, title: string) {
  return page.getByRole("region", { name: title, exact: true });
}

function values(panel: Locator) {
  return panel.locator("[data-result-value]");
}

async function expectNoOverflow(page: Page, panel: Locator) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  expect(await values(panel).evaluateAll((items) =>
    items.every((item) => item.scrollWidth <= item.clientWidth + 1 && item.getBoundingClientRect().width > 0),
  )).toBe(true);
}

async function changeTheme(page: Page, dark: boolean) {
  if (dark) await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.getByRole("button", { name: dark ? "Switch to light mode" : "Switch to dark mode" })).toBeVisible();
  await expect(page.locator(dark ? ".dark main" : "main:not(.dark main)")).toBeVisible();
}

async function fillBmi(page: Page) {
  await page.getByLabel("I am 20 years of age or older.").check();
  await page.getByLabel("Height (cm)").fill("200");
  await page.getByLabel("Weight (kg)").fill("99.9");
}

async function clearBmi(page: Page) {
  await page.getByLabel("I am 20 years of age or older.").uncheck();
}

async function fillCalories(page: Page) {
  await page.getByLabel("Age").fill("25");
  await page.getByLabel("Weight (kg)").fill("70");
  await page.getByLabel("Height(cm)").fill("170");
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");
  await page.locator('label:has-text("Goal") + select').selectOption("-250");
}

async function clearCalories(page: Page) {
  await page.getByLabel("Age").clear();
}

async function fillMacros(page: Page) {
  await page.getByRole("radio", { name: "Enter manually" }).check();
  await page.getByLabel("Daily Calorie Target").fill("2000");
}

async function clearMacros(page: Page) {
  await page.locator('label:has-text("Choose Preset") + select').selectOption("Custom");
  await page.getByLabel("Fat %").fill("40");
}

async function fillStrength(page: Page) {
  await page.getByLabel("Weight (kg)").fill("80");
  await page.getByLabel("Reps Performed").fill("10");
}

async function clearStrength(page: Page) {
  await page.getByLabel("Reps Performed").clear();
}

async function fillReference(page: Page) {
  await page.getByLabel("Age").fill("25");
  await page.getByLabel("Height (cm)").fill("170");
}

async function underageReference(page: Page) {
  await page.getByLabel("Age").fill("19");
}

async function fillWater(page: Page) {
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.locator('input[name="gender"][value="male"]').check();
  await page.getByLabel("Body weight (kg)").fill("70");
}

async function restrictWater(page: Page) {
  await page.getByLabel("Heart Disease").check();
}

async function fillHeart(page: Page) {
  await page.getByLabel("Age", { exact: true }).fill("40");
  await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("60");
}

async function underageHeart(page: Page) {
  await page.getByLabel("Age", { exact: true }).fill("17");
}

for (const view of views) {
  test(`${view.route} shows current results and units without overflow or stale exports`, async ({ page, isMobile }, testInfo) => {
    await page.setViewportSize({ width: isMobile ? view.mobile : view.desktop, height: isMobile ? 844 : 920 });
    await page.goto(`/${view.route}`);
    await changeTheme(page, isMobile ? !view.darkDesktop : view.darkDesktop);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const panel = result(page, view.title);
    await expect(values(panel)).toHaveCount(0);
    await view.setup(page);
    await expect(values(panel)).toHaveText(view.values);
    await expect(panel).toHaveCSS("opacity", "1");
    await expect(panel).toHaveCSS("transform", "none");
    await expectNoOverflow(page, panel);
    await expect(calculatorShareButton(page)).toBeVisible();

    if (view.route === "macros") {
      for (const [label, percentage] of [["Protein", 25], ["Carbohydrates", 45], ["Fat", 30]] as const) {
        const metric = panel.getByRole("heading", { name: label, exact: true }).locator("..");
        await expect(metric).toContainText(`${percentage}% of daily energy`);
        const ratio = await metric.locator('[aria-hidden="true"] > div').evaluate((bar) =>
          100 * bar.getBoundingClientRect().width / bar.parentElement!.getBoundingClientRect().width,
        );
        expect(ratio).toBeCloseTo(percentage, 1);
      }
    }

    if (process.env.NUTRISCULPT_STAGE4A_EVIDENCE === "1") {
      const mobileSample = view.route === "macros" || view.route === "one-rm";
      if (view.sample && isMobile === mobileSample) {
        if (view.route === "bmi") {
          await page.getByLabel("Height (cm)").fill("175");
          await page.getByLabel("Weight (kg)").fill("70");
          await expect(values(panel).first()).toHaveText("22.9 kg/m²");
        }
        const sample = view.route === "bmi" ? panel.locator("..") : panel;
        await sample.screenshot({
          path: `${evidenceDir}/${view.sample}.png`,
          animations: "disabled",
          scale: "css",
          style: "header { visibility: hidden; }",
        });
      }
      if (view.route === "ideal-weight" && !isMobile) {
        const path = testInfo.outputPath("reference-weight-visual-check.png");
        await panel.screenshot({ path, animations: "disabled" });
        await testInfo.attach("reference-weight-visual-check", { path, contentType: "image/png" });
      }
    }

    await view.invalid(page);
    await expect(values(panel)).toHaveCount(0);
    const dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  });
}

test("BMI uses the unrounded input for the marker and share preview category across the threshold", async ({ page }) => {
  await page.goto("/bmi");
  await fillBmi(page);
  const panel = result(page, "Your BMI Result");
  const categories = page.getByRole("region", { name: "Adult BMI Categories" });
  const marker = categories.locator("[data-bmi-marker]");
  await expect(categories.getByText("18.5 to under 25", { exact: true })).toBeVisible();
  await expect(categories.getByText("25 to under 30", { exact: true })).toBeVisible();
  await expect(values(panel).first()).toHaveText("24.98 kg/m²");
  await expect(panel.getByRole("paragraph").filter({ hasText: /^Healthy Weight$/ })).toBeVisible();
  expect(Number(await marker.getAttribute("x2"))).toBeLessThan(108);
  const dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Healthy Weight: 24\.98 kg\/m²/);
  await closeCalculatorShare(dialog);

  await page.getByLabel("Weight (kg)").fill("100");
  await expect(panel.getByRole("paragraph").filter({ hasText: /^Overweight$/ })).toBeVisible();
  await expect(marker).toHaveAttribute("x2", "108");

  await page.getByLabel("Weight (kg)").fill("220");
  await expect(values(panel).first()).toHaveText("55 kg/m²");
  await expect(categories.getByText("Result exceeds the gauge scale.")).toBeVisible();
  await expect(marker).toHaveAttribute("x2", "164");
});

test("keyboard users can expand explanations and dismiss the existing share menu at increased text size", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto("/bmi");
  await changeTheme(page, true);
  await fillBmi(page);
  const panel = result(page, "Your BMI Result");
  await expect(panel.getByRole("status")).toContainText("BMI 24.98 kilograms per square metre. Healthy Weight.");
  await page.addStyleTag({ content: "html { font-size: 150%; }" });
  await expectNoOverflow(page, panel);

  const explanation = panel.getByRole("button", { name: "What do these results mean?" });
  const controlled = page.locator(`[id="${await explanation.getAttribute("aria-controls")}"]`);
  await explanation.focus();
  await page.keyboard.press("Space");
  await expect(explanation).toBeFocused();
  await expect(explanation).toHaveAttribute("aria-expanded", "true");
  await expect(explanation).toHaveCSS("outline-style", "solid");
  await expect(controlled.getByText(/does not directly measure body fat/)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(explanation).toHaveAttribute("aria-expanded", "false");
  await expect(controlled).toHaveAttribute("inert", "");

  const share = calculatorShareButton(page);
  await page.keyboard.press("Tab");
  await expect(share).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Share Body Mass Index" });
  const close = dialog.getByRole("button", { name: "Close share dialog" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(share).toBeFocused();
});

test("heart-rate ranges preserve the planner duration, recovery phases and vigorous acknowledgement", async ({ page }) => {
  await page.goto("/heart-rate");
  await fillHeart(page);
  const panel = result(page, "Your Heart Rate Training Zones");
  await page.getByRole("button", { name: "30 min" }).click();
  await expect(page.getByRole("button", { name: "30 min" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Heart rate reference method").selectOption("hrr");
  await page.getByRole("button", { name: /Mixed-Intensity Activity/ }).click();
  await expect(page.getByText(/Acknowledge the statement above to preview/)).toBeVisible();
  const acknowledgment = page.locator("#vigorous-ack");
  await acknowledgment.check();
  await expect(page.getByText(/Acknowledge the statement above to preview/)).toHaveCount(0);
  await expect(page.getByText(/Warm-up/i).first()).toBeVisible();
  await expect(page.getByText(/Cool-down/i).first()).toBeVisible();
  await expect(values(panel)).toHaveText(["180 bpm", "117 – 135 bpm", "137 – 173 bpm", "108 – 131 bpm", "132 – 167 bpm"]);
});

test("exercise hydration distinguishes recorded zero from a fluid deficit and retains valid sweat estimates", async ({ page }) => {
  await page.goto("/water-intake");
  await page.getByRole("button", { name: /Exercise Hydration & Recovery/ }).click();
  await page.getByLabel("Pre-exercise weight (kg)").fill("75");
  const post = page.getByLabel("Post-exercise weight (kg)");
  await post.fill("75");
  await page.getByLabel("Exercise duration (minutes)").fill("60");
  await page.getByLabel("Fluid consumed during exercise (mL)").fill("500");
  await page.getByLabel("Urine passed during exercise (mL)").fill("0");
  const panel = result(page, "Exercise Hydration Results");
  await expect(values(panel)).toHaveText(["0 L", "0 kg", "0.5 L", "0.5 L/hour"]);
  await expect(panel.getByRole("heading", { name: "No Estimated Fluid Deficit" })).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Remaining Estimated Fluid Deficit" })).toHaveCount(0);
  await post.fill("74");
  await expect(values(panel)).toHaveText(["1 L", "-1 kg", "1.5 L", "1.5 L/hour"]);
  await post.clear();
  await expect(values(panel)).toHaveCount(0);
});
