import { test, expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SESSION_KEY = "nutrisculpt:transformation:v2";
const EXPORT_ARTIFACTS = "test-results/7D-5A/exports";
const NUTRITION_GUIDANCE = "Additional life-stage confirmation is needed before general adult nutrition estimates can be displayed.";

function measurementButtons(page: Page) {
  const group = page.getByRole("group", { name: "Measurement system" });
  return {
    group,
    metric: group.getByRole("button", { name: /^Metric\b/ }),
    imperial: group.getByRole("button", { name: /^Imperial\b/ }),
  };
}

async function boxOf(locator: Locator) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Expected visible geometry for ${locator}`);
  return box;
}

function cardHeader(page: Page, title: string) {
  return page.getByRole("button", { name: new RegExp(`^${title}`) });
}

async function openCard(page: Page, title: string) {
  const header = cardHeader(page, title);
  if (await header.getAttribute("aria-expanded") !== "true") {
    await header.click();
  }
  await expect(header).toHaveAttribute("aria-expanded", "true");
}

async function ensureHydrationOpen(page: Page) {
  await openCard(page, "Hydration & Health Considerations");
  await expect(page.locator("#transformation-medical-restriction")).toBeVisible();
}

async function ensureRestingHROpen(page: Page) {
  await openCard(page, "Resting Heart Rate");
  await expect(page.locator("#transformation-resting-hr")).toBeVisible();
}

async function ensureWaistOpen(page: Page) {
  await openCard(page, "Waist Measurement");
  await expect(page.locator("#transformation-waist")).toBeVisible();
}

async function fillBase(page: Page, { includeHealth = true } = {}) {
  await page.locator('input[name="age"]').fill("40");
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  if (includeHealth) {
    await ensureHydrationOpen(page);
    await page.locator('input[name="healthConsiderations"][value="no"]').check();
  }
}

async function submitSnapshot(page: Page) {
  await page.getByRole("button", { name: /View My Fitness & Health Snapshot/ }).click();
  await expect(page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })).toBeVisible();
}

async function bodyText(page: Page) {
  return (await page.textContent("body")) || "";
}

async function setActivityMode(page: Page, mode: "detailed" | "estimate") {
  await page.getByRole("radio", { name: mode === "detailed" ? "Detailed breakdown" : "Quick estimate" }).click();
}

async function setLifeStage(page: Page, value: string) {
  await ensureHydrationOpen(page);
  await page.locator("#transformation-life-stage").selectOption(value);
}

async function setMedical(page: Page, value: string) {
  await ensureHydrationOpen(page);
  await page.locator("#transformation-medical-restriction").selectOption(value);
}

async function setRestingHRInput(page: Page, value: number) {
  await ensureRestingHROpen(page);
  await page.locator("#transformation-resting-hr").fill(String(value));
}

test("R1-C3 imperial category and EER agree across Snapshot, opt-in PDF and PNG after switching units", async ({ page }, testInfo) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('[name="age"]').fill("35");
  await page.locator('[name="palCategory"]').selectOption("active");
  const { metric, imperial } = measurementButtons(page);
  await imperial.click();
  await page.locator('[name="weight"]').fill("164.4");
  await page.locator('[name="heightFt"]').fill("5");
  await page.locator('[name="heightIn"]').fill("8");
  await submitSnapshot(page);
  const inputs = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).inputs, SESSION_KEY);
  expect(inputs.weightKg).toBeCloseTo(164.4 * 0.45359237, 10);
  expect(inputs.heightCm).toBeCloseTo(172.72, 10);
  await metric.click();
  const bmi = page.getByRole("heading", { name: "Body Mass Index" }).locator("..");
  await expect(bmi).toContainText("<25");
  await expect(bmi).toContainText("Healthy Weight");
  expect(await bodyText(page)).toContain("2,938 kcal/day");
  const pdf = await openExport(page, "Download My Snapshot");
  await pdf.getByRole("checkbox", { name: "Body Measurements" }).check();
  const { text } = inspectPdf((await downloadedFile(page, pdf.getByRole("button", { name: "Download PDF" }),
    "R1-C3-imperial-" + testInfo.project.name + ".pdf")).bytes);
  expect(text).toContain("<25 kg/m²");
  expect(text).toContain("Healthy Weight");
  // The upper reference endpoint happens to round to the same value as the input.
  expect(text).toContain("55.2 – 74.6 kg");
  expect(text.replace("55.2 – 74.6 kg", "")).not.toMatch(/Personal inputs selected|164\.4 lb|74\.6 kg|172\.7 cm|35 years/);
  await pdf.getByRole("button", { name: "Cancel" }).click();
  const dialog = await openExport(page, "Share My Snapshot");
  await dialog.getByRole("checkbox", { name: "Body Mass Index" }).check();
  const image = dialog.getByRole("img", { name: /NutriSculpt Fitness/ });
  await expect(image).toHaveAttribute("alt", /<25 kg\/m².*Healthy Weight.*screening/);
  await expect(image).not.toHaveAttribute("alt", /164\.4 lb|74\.6 kg|172\.7 cm|35 years/);
  inspectPng((await downloadedFile(page, dialog.getByRole("button", { name: "Download Image" }),
    "R1-C3-imperial-" + testInfo.project.name + ".png")).bytes);
});

test("R1-C3 raw screening limits and near-boundary displays survive Adjust Inputs", async ({ page }, testInfo) => {
  await page.goto("/transformation");
  await fillBase(page);
  await ensureWaistOpen(page);
  const bmi = page.getByRole("heading", { name: "Body Mass Index" }).locator("..");
  const ratio = page.getByRole("heading", { name: "Waist-to-Height Ratio" }).locator("..");
  for (const [height, kg, waist, value, category, ratioValue, interpretation] of [
    ["170", "72.2", "84.9", "24.98", "Healthy Weight", "0.499", "Healthy"],
    ["170", "101.1", "101.9", "34.98", "Class 1 Obesity", "0.599", "Increased"],
    ["200", "74", "80", "18.5", "Healthy Weight", "0.40", "Healthy"],
    ["200", "100", "100", "25.0", "Overweight", "0.50", "Increased"],
    ["200", "120", "120", "30.0", "Class 1 Obesity", "0.60", "High"],
    ["200", "140", "100", "35.0", "Class 2 Obesity", "0.50", ""],
    ["200", "160", "120", "40.0", "Class 3 Obesity", "0.60", ""],
  ]) {
    await page.locator('input[name="height"]').fill(height);
    await page.locator('input[name="weight"]').fill(kg);
    await page.locator("#transformation-waist").fill(waist);
    await submitSnapshot(page);
    await expect(bmi).toContainText(value);
    await expect(bmi).toContainText(category);
    await expect(ratio).toContainText(ratioValue);
    if (interpretation) await expect(ratio).toContainText(interpretation + " central adiposity");
    else {
      await expect(ratio).toContainText("At higher BMI values");
      await expect(ratio).not.toContainText(/(Healthy|Increased|High) central adiposity/);
    }
    if (height === "170") {
      const pdf = await openExport(page, "Download My Snapshot");
      await pdf.getByRole("checkbox", { name: "Body Measurements" }).check();
      const { text } = inspectPdf((await downloadedFile(page, pdf.getByRole("button", { name: "Download PDF" }),
        "R1-C3-screening-" + kg + "-" + testInfo.project.name + ".pdf")).bytes);
      expect(text).toContain(value + " kg/m²");
      expect(text).toContain(category);
      expect(text).toContain(ratioValue + " " + interpretation + " central adiposity");
      expect(text).not.toContain("Personal inputs selected");
      await pdf.getByRole("button", { name: "Cancel" }).click();
      const png = await openExport(page, "Share My Snapshot");
      await png.getByRole("checkbox", { name: "Body Mass Index" }).check();
      await png.getByRole("checkbox", { name: "Waist-to-Height Ratio" }).check();
      const image = png.getByRole("img", { name: /NutriSculpt Fitness/ });
      await expect(image).toHaveAttribute("alt", /Waist-to-Height Ratio.*NICE.*below 35/);
      const description = await image.getAttribute("alt");
      expect(description).toContain(value + " kg/m²");
      expect(description).toContain(category);
      expect(description).toContain(ratioValue + ". " + interpretation + " central adiposity");
      inspectPng((await downloadedFile(page, png.getByRole("button", { name: "Download Image" }),
        "R1-C3-screening-" + kg + "-" + testInfo.project.name + ".png")).bytes);
      await page.keyboard.press("Escape");
    }
    await page.getByRole("button", { name: "Adjust Inputs" }).click();
  }
});

test("R1-C3 rounded imperial height carries into the next foot only in the opted-in PDF", async ({ page }, testInfo) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('input[name="height"]').fill("182.8");
  await submitSnapshot(page);
  await measurementButtons(page).imperial.click();
  const dialog = await openExport(page, "Download My Snapshot");
  await dialog.getByRole("checkbox", { name: "Height", exact: true }).check();
  const { text } = inspectPdf((await downloadedFile(page, dialog.getByRole("button", { name: "Download PDF" }),
    "R1-C3-height-" + testInfo.project.name + ".pdf")).bytes);
  expect(text).toContain("6 ft 0 in");
  expect(text).not.toMatch(/5 ft 12|182\.8 cm|70 kg/);
  expect(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).inputs.heightCm, SESSION_KEY)).toBe(182.8);
});

test("R1-C3 detailed minutes replace quick answers, blank goals restore and activity sharing is explicit", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('[name="primaryGoal"]').selectOption("");
  await page.locator('[name="aerobicActivity"]').selectOption("none");
  await page.locator('[name="strengthFrequency"]').selectOption("1");
  await setActivityMode(page, "detailed");
  const moderate = page.locator("#transformation-detailed-moderate");
  const vigorous = page.locator("#transformation-detailed-vigorous");
  await moderate.fill("15");
  await vigorous.fill("60");
  await submitSnapshot(page);
  const activity = page.getByRole("region", { name: "Physical Activity" });
  await expect(activity).toContainText("135 moderate-equivalent min/week");
  await expect(activity).toContainText("Below the general adult aerobic activity reference");
  const saved = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).inputs, SESSION_KEY);
  for (const key of ["aerobicActivity", "aerobicIntensity", "activityReportingMode", "detailedModerate", "detailedVigorous", "hydrationLifeStage", "medicalRestriction"]) {
    expect(saved).not.toHaveProperty(key);
  }
  const png = await openExport(page, "Share My Snapshot");
  const preview = png.getByRole("img", { name: /NutriSculpt Fitness/ });
  await expect(png.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await png.getByRole("checkbox", { name: "Strength training frequency" }).check();
  await expect(preview).toHaveAttribute("alt", /Strength training frequency.*1 day\/week.*Frequency alone/);
  await expect(preview).not.toHaveAttribute("alt", /135|1 days|Weekly aerobic/);
  await png.getByRole("checkbox", { name: "Weekly aerobic activity" }).check();
  await expect(preview).toHaveAttribute("alt", /135 moderate-equivalent.*twice vigorous.*Strength training frequency.*1 day\/week/);
  await expect(preview).not.toHaveAttribute("alt", /15 moderate|60 vigorous/);
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(activity).toContainText("Additional details needed");
  await expect(activity).not.toContainText(/0 minutes\/week|135 moderate-equivalent/);
  const restored = await openExport(page, "Share My Snapshot");
  await expect(restored.getByRole("checkbox", { name: "Weekly aerobic activity" })).toHaveCount(0);
  await restored.getByRole("checkbox", { name: "Strength training frequency" }).check();
  await expect(restored.getByRole("img", { name: /NutriSculpt Fitness/ })).toHaveAttribute("alt", /Strength training frequency.*1 day\/week/);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Adjust Inputs" }).click();
  await expect(page.locator('[name="primaryGoal"]')).toHaveValue("");
  await expect(page.getByRole("radio", { name: "Detailed breakdown" })).toBeChecked();
  await expect(moderate).toHaveValue("");
  await expect(vigorous).toHaveValue("");
  await moderate.fill("0");
  await vigorous.fill("75");
  await submitSnapshot(page);
  await expect(activity).toContainText("150 moderate-equivalent min/week");
});

test("loads transformation form and has CTA target", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "Start Your Transformation" })).toBeVisible();
  await expect(page.locator('input[name="age"]')).toBeVisible();
});

test("metric snapshot core results agree with standalone calculators", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("Body Measurements");
  expect(body).toContain("22.9");
  await expect(page.getByRole("heading", { name: "Weight-for-Height Reference" })).toBeVisible();
  expect(body).toContain("56.7 – 76.6 kg");
  expect(body).toContain("2,647");
  expect(body).toContain("165g");
  expect(body).toContain("298g");
  expect(body).toContain("88g");
  expect(body).toContain("Illustrative 25/45/30 split");
});

test("imperial snapshot loads and produces equivalent results", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await page.locator('button[title="Imperial (lb, ft/in)"]').click();
  await page.waitForSelector('input[name="heightFt"]', { state: "visible" });
  await page.locator('input[name="heightFt"]').fill("5");
  await page.locator('input[name="heightIn"]').fill("9");
  await page.locator('input[name="weight"]').fill("154.324");
  await setMedical(page, "no");
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("22.8");
  expect(body).toContain("2,649");
  expect(body).toContain("Weight-based survey comparisonApproximately 84.0 US fl oz/day");
  expect(body).toContain("Population Adequate Intake reference125.1 US fl oz/day");
});

async function hydrateAndSubmit(
  page: Page,
  { gender = "male", lifeStage = null, medical = null }: { gender?: string; lifeStage?: string | null; medical?: string | null } = {},
) {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("30");
  await page.locator(`input[name="gender"][value="${gender}"]`).check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  if (lifeStage !== null) {
    await setLifeStage(page, lifeStage);
  }
  if (medical !== null) {
    await setMedical(page, medical);
  }
  await submitSnapshot(page);
  return await bodyText(page);
}

test("R1-D1 Snapshot hydration distinguishes the personal report from the population-only share", async ({ page }, testInfo) => {
  await hydrateAndSubmit(page, { medical: "no" });
  const card = page.getByRole("heading", { name: "Daily Total Water Reference", exact: true }).locator("..");
  await expect(card).toContainText("Approximately 2.5 L/day");
  await expect(card).toContainText(/Population Adequate Intake reference.*3\.7 L\/day.*Weight-based survey comparison.*2\.5 L\/day/s);
  await expect(card).toContainText("Don’t add the figures together.");
  await measurementButtons(page).imperial.click();
  await expect(card).toContainText("Approximately 84.0 US fl oz/day");
  await expect(card).toContainText("125.1 US fl oz/day");
  const pdf = await openExport(page, "Download My Snapshot");
  await expect(pdf.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await pdf.getByRole("checkbox", { name: "Energy & Nutrition" }).check();
  const { text } = inspectPdf((await downloadedFile(page, pdf.getByRole("button", { name: "Download PDF" }),
    "R1-D1-hydration-" + testInfo.project.name + ".pdf")).bytes);
  expect(text).toContain("Approximately 84.0 US fl oz/day");
  expect(text).toContain("125.1 US fl oz/day");
  expect(text).toContain("Do not add the figures together.");
  expect(text).not.toMatch(/Personal inputs selected|154\.3 lb|70 kg/);
  await pdf.getByRole("button", { name: "Cancel" }).click();

  const dialog = await openExport(page, "Share My Snapshot");
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: "Hydration reference" }).check();
  const image = dialog.getByRole("img", { name: /NutriSculpt Fitness/ });
  await expect(image).toHaveAttribute("alt", /Population Adequate Intake reference.*125\.1 US fl oz\/day.*comparison only/);
  await expect(image).not.toHaveAttribute("alt", /84\.0|35\.5|154\.3|pregnan|breastfeed|male|restriction/i);
  inspectPng((await downloadedFile(page, dialog.getByRole("button", { name: "Download Image" }),
    "R1-D1-hydration-" + testInfo.project.name + ".png")).bytes);
});

test("hydration eligible adult male shows weight-based and population reference", async ({ page }) => {
  const body = await hydrateAndSubmit(page, { gender: "male", lifeStage: null, medical: "no" });
  expect(body).toContain("Weight-based survey comparisonApproximately 2.5 L/day");
  expect(body).toContain("Population Adequate Intake reference3.7 L/day");
});

test("hydration eligible adult female shows female population reference", async ({ page }) => {
  const body = await hydrateAndSubmit(page, { gender: "female", lifeStage: "neither", medical: "no" });
  expect(body).toContain("Weight-based survey comparisonApproximately 2.5 L/day");
  expect(body).toContain("Population Adequate Intake reference2.7 L/day");
});

test("hydration pregnancy uses population reference not weight-based", async ({ page }) => {
  const body = await hydrateAndSubmit(page, { gender: "female", lifeStage: "pregnant", medical: "no" });
  expect(body).toContain("Population Adequate Intake reference3.0 L/day");
  expect(body).not.toContain("Weight-based survey comparison");
});

test("hydration breastfeeding uses lactation reference not weight-based", async ({ page }) => {
  const body = await hydrateAndSubmit(page, { gender: "female", lifeStage: "breastfeeding", medical: "no" });
  expect(body).toContain("Population Adequate Intake reference3.8 L/day");
  expect(body).not.toContain("Weight-based survey comparison");
});

test("hydration both life stages shows no combined numerical target", async ({ page }) => {
  const body = await hydrateAndSubmit(page, { gender: "female", lifeStage: "both", medical: "no" });
  expect(body).toContain("Individualized guidance; no single numerical target.");
});

test("hydration medical restriction yes suppresses numerical references", async ({ page }) => {
  const body = await hydrateAndSubmit(page, { gender: "male", lifeStage: null, medical: "yes" });
  expect(body).toContain("Medical fluid restriction");
  expect(body).not.toContain("Weight-based survey comparison");
  expect(body).not.toContain("Population Adequate Intake reference");
});

test("hydration medical restriction not sure / prefer not to answer gives neutral guidance", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("30");
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  await setMedical(page, "not_sure");
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).not.toContain("Weight-based survey comparison");
  expect(body).not.toContain("Population Adequate Intake reference");
});

test("hydration missing life-stage gives neutral guidance", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("30");
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  // Leave life-stage unanswered and medical unanswered.
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).not.toContain("Weight-based survey comparison");
});

test("detailed aerobic activity moderate-equivalent and guidance in snapshot", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await setActivityMode(page, "detailed");
  await page.locator("#transformation-detailed-moderate").fill("90");
  await page.locator("#transformation-detailed-vigorous").fill("30");
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("90 moderate min/week + 30 vigorous min/week = 150 moderate-equivalent min/week.");
  expect(body).toContain("Within the general adult aerobic activity reference");
});

test("detailed aerobic activity explicit zero", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await setActivityMode(page, "detailed");
  await page.locator("#transformation-detailed-moderate").fill("0");
  await page.locator("#transformation-detailed-vigorous").fill("0");
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("0 moderate min/week + 0 vigorous min/week = 0 moderate-equivalent min/week.");
});

test("switching activity reporting mode does not retain stale detailed values", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await setActivityMode(page, "detailed");
  await page.locator("#transformation-detailed-moderate").fill("90");
  await page.locator("#transformation-detailed-vigorous").fill("30");
  await setActivityMode(page, "estimate");
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).not.toContain("90 moderate min/week + 30 vigorous min/week = 150 moderate-equivalent min/week.");
});

for (const [age, resting, expected] of [
  [32, 60, ["186 bpm", "121 – 139 bpm", "141 – 178 bpm", "HRR: 110–134 bpm", "HRR: 135–172 bpm"]],
  [60, 116, ["166 bpm", "136–145 bpm", "146–161 bpm"]],
  [120, 120, ["124 bpm", "81 – 93 bpm", "94 – 119 bpm", "Heart Rate Reserve is unavailable"]],
] as const) {
  test("R1-C2 Snapshot uses unrounded heart-rate bands at age " + age, async ({ page }) => {
    await page.goto("/transformation");
    await fillBase(page);
    await page.locator('input[name="age"]').fill(String(age));
    await setRestingHRInput(page, resting);
    await submitSnapshot(page);
    const body = await bodyText(page);
    for (const value of expected) expect(body).toContain(value);
    if (age === 120) expect(body).not.toContain("HRR:");
  });
}

test("R1-C2 Snapshot withholds an invalid energy combination independently of heart rate", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator('input[name="age"]').fill("120");
  await page.locator('input[name="height"]').fill("50");
  await page.locator('input[name="weight"]').fill("20");
  await page.locator('select[name="palCategory"]').selectOption("inactive");
  await setLifeStage(page, "neither");
  await submitSnapshot(page);
  const nutrition = page.getByRole("region", { name: "Energy & Nutrition" });
  await expect(nutrition).not.toContainText("kcal/day");
  await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toHaveCount(0);
  expect(await bodyText(page)).toContain("124 bpm");
  const share = await openExport(page, "Share My Snapshot");
  await expect(share.getByRole("checkbox", { name: "Maintenance energy", exact: true })).toHaveCount(0);
  await expect(share.getByRole("checkbox", { name: "Macro distribution", exact: true })).toHaveCount(0);
});

test("resting heart rate produces HRR in snapshot", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("26");
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  await setRestingHRInput(page, 80);
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("190 bpm");
  expect(body).toContain("123 – 142 bpm");
  expect(body).toContain("144 – 182 bpm");
  expect(body).toContain("HRR: 124–145 bpm");
  expect(body).toContain("HRR: 146–178 bpm");
});

test("missing resting heart rate does not block results or produce HRR", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("180 bpm");
  expect(body).toContain("117 – 135 bpm");
  expect(body).toContain("137 – 173 bpm");
  expect(body).not.toContain("HRR: 124–145 bpm");
  expect(body).not.toContain("HRR: 146–178 bpm");
});

test("invalid resting heart rate does not produce HRR", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await setRestingHRInput(page, 200);
  await page.getByRole("button", { name: /View My Fitness & Health Snapshot/ }).click();
  await expect(page.locator("#transformation-resting-hr")).toHaveAccessibleDescription(/30 to 120/);
  await page.locator("#transformation-resting-hr").clear();
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("180 bpm");
  expect(body).toContain("117 – 135 bpm");
  expect(body).toContain("137 – 173 bpm");
  expect(body).not.toContain("HRR:");
});

test("clearing resting heart rate via Adjust Inputs removes HRR", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("26");
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  await setRestingHRInput(page, 80);
  await submitSnapshot(page);
  let body = await bodyText(page);
  expect(body).toContain("HRR: 124\u2013145 bpm");
  await page.getByRole("button", { name: /Adjust Inputs/ }).click();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await ensureRestingHROpen(page);
  await expect(page.locator("#transformation-resting-hr")).toHaveValue("80");
  await page.locator("#transformation-resting-hr").clear();
  await submitSnapshot(page);
  body = await bodyText(page);
  expect(body).not.toContain("HRR:");
});

test("three independently expandable optional groups can all be open", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await ensureWaistOpen(page);
  await ensureRestingHROpen(page);
  await ensureHydrationOpen(page);
  await expect(page.locator("#transformation-waist")).toBeVisible();
  await expect(page.locator("#transformation-resting-hr")).toBeVisible();
  await expect(page.locator("#transformation-medical-restriction")).toBeVisible();
});

test("waist measurement metric and imperial", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (cm)").fill("85");
  await submitSnapshot(page);
  const result = page.getByRole("heading", { name: "Waist-to-Height Ratio" }).locator("..");
  await expect(result).toContainText("0.49");

  await page.getByRole("button", { name: /Adjust Inputs/ }).click();
  await measurementButtons(page).imperial.click();
  await page.locator('input[name="heightFt"]').fill("5");
  await page.locator('input[name="heightIn"]').fill("9");
  await page.locator('input[name="weight"]').fill("154.3");
  await page.getByLabel("Waist Circumference (in)").fill("34.5");
  await expect(cardHeader(page, "Waist Measurement")).toContainText("Added");
  await submitSnapshot(page);
  await expect(result).toContainText("0.50");
});

test("pregnancy suppresses standard EER and macros with neutral guidance", async ({ page }) => {
  const body = await hydrateAndSubmit(page, { gender: "female", lifeStage: "pregnant", medical: "no" });
  for (const heading of ["Estimated Maintenance Energy", "Example Macronutrient Distribution"]) {
    const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: heading }) });
    await expect(card).toBeVisible();
    await expect(card.locator('a[href^="/calories"], a[href^="/macros"]')).toHaveCount(0);
  }
  await expect(page.getByRole("heading", { name: "Estimated Maintenance Energy" }).locator("..")).not.toContainText("kcal/day");
  await expect(page.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toHaveCount(0);
  expect(body).toContain("Energy and nutrient requirements differ during pregnancy and breastfeeding. This general adult estimate is not applicable.");
  expect(body).toContain("Population Adequate Intake reference3.0 L/day");
  expect(body).toContain("Not an appropriate weight target during pregnancy or breastfeeding.");
  await expect(page.getByRole("heading", { name: "Body Mass Index" }).locator(".."))
    .toContainText("Not an appropriate weight target during pregnancy or breastfeeding.");
  await expect(page.getByRole("heading", { name: "Weight-for-Height Reference" }).locator(".."))
    .toContainText("Not an applicable weight target during pregnancy or breastfeeding.");
  await page.getByRole("button", { name: "Add waist measurement" }).click();
  await expect(page.locator("#transformation-waist")).toBeFocused();
  await page.getByLabel("Waist Circumference (cm)").fill("85");
  await submitSnapshot(page);
  await expect(page.getByRole("heading", { name: "Waist-to-Height Ratio" }).locator(".."))
    .toContainText("Ask a clinician how to interpret this ratio during pregnancy or breastfeeding.");
  await measurementButtons(page).imperial.click();
  await expect(page.getByText(/This general adult estimate is not applicable\./)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Daily Total Water Reference" }).locator(".."))
    .toContainText("101.4 US fl oz/day");
  await expect(page.getByRole("heading", { name: "Weight-for-Height Reference" }).locator(".."))
    .toContainText("Not an applicable weight target during pregnancy or breastfeeding.");
});

test("the non-applicable pathway shows EER without a life-stage question", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await expect(page.locator("#transformation-life-stage")).toHaveCount(0);
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("2,647");
  expect(body).toContain("General adult estimate — requirements may differ during pregnancy or breastfeeding.");
  await expect(page.getByRole("button", { name: "Confirm Nutrition Eligibility" })).toHaveCount(0);
});

test("initial nutrition confirmation is optional and preserves the rest of the assessment", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('input[name="gender"][value="female"]').check();
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (cm)").fill("87");
  await setRestingHRInput(page, 61);
  await setMedical(page, "no");
  await submitSnapshot(page);
  const nutrition = page.getByRole("region", { name: "Energy & Nutrition" });
  const confirm = page.getByRole("button", { name: "Confirm Nutrition Eligibility", exact: true });
  await expect(confirm).toHaveCount(1);
  await expect(nutrition).toContainText(NUTRITION_GUIDANCE);
  await expect(nutrition).not.toContainText("kcal/day");
  await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toHaveCount(0);
  const measurements = page.getByRole("region", { name: "Body Measurements" });
  await expect(measurements).toContainText("0.497");
  await expect(measurements).toContainText("Healthy central adiposity");
  await expect(page.getByRole("region", { name: "Exercise Intensity" })).toContainText("HRR:");
  await expect(page.getByRole("region", { name: "Turn Your Insights Into Action" }).getByRole("link", { name: "Connect to an Expert" })).toBeVisible();
  await confirm.click();
  await expect(page.locator("#transformation-life-stage")).toBeFocused();
  await expect(page.locator("#transformation-life-stage")).toHaveValue("");
  await expect(page.locator("#transformation-medical-restriction")).toHaveValue("no");
  await expect(page.locator('input[name="weight"]')).toHaveValue("70");
  await expect(page.getByLabel("Waist Circumference (cm)")).toHaveValue("87");
  await expect(page.locator("#transformation-resting-hr")).toHaveValue("61");
  await setLifeStage(page, "neither");
  await submitSnapshot(page);
  await expect(nutrition).toContainText("kcal/day");
  await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toBeVisible();
  await expect(confirm).toHaveCount(0);
});

test("switching sex to male clears incompatible life-stage selection", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("30");
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  await setLifeStage(page, "pregnant");
  // Switch sex to male -> life-stage cleared implicitly. Set medical to "no" to
  // show male population reference.
  await page.locator('input[name="gender"][value="male"]').check();
  await setMedical(page, "no");
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("Population Adequate Intake reference3.7 L/day");
  expect(body).toContain("Weight-based survey comparisonApproximately 2.5 L/day");
});

test("collapsing hydration section preserves medical restriction safety result", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await setMedical(page, "yes");
  await cardHeader(page, "Hydration & Health Considerations").click();
  await expect(page.locator("#transformation-medical-restriction")).toBeHidden();
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("Medical fluid restriction");
  expect(body).not.toContain("Weight-based survey comparison");
  expect(body).not.toContain("Population Adequate Intake reference");
});

test("skipping all optional details still generates snapshot", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page, { includeHealth: false });
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("2,647");
  expect(body).toContain("Body Measurements");
});

test("session storage excludes new optional sensitive inputs", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("30");
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator('input[name="height"]').fill("160");
  await page.locator('input[name="weight"]').fill("60");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  await setLifeStage(page, "pregnant");
  await setMedical(page, "yes");
  await setRestingHRInput(page, 80);
  await setActivityMode(page, "detailed");
  await page.locator("#transformation-detailed-moderate").fill("90");
  await page.locator("#transformation-detailed-vigorous").fill("30");
  await submitSnapshot(page);
  const raw = await page.evaluate((key) => window.sessionStorage.getItem(key), SESSION_KEY);
  expect(raw).toBeTruthy();
  const payload = JSON.parse(raw);
  expect(payload.inputs).not.toHaveProperty("hydrationLifeStage");
  expect(payload.inputs).not.toHaveProperty("medicalRestriction");
  expect(payload.inputs).not.toHaveProperty("restingHR");
  expect(payload.inputs).not.toHaveProperty("detailedModerate");
  expect(payload.inputs).not.toHaveProperty("detailedVigorous");
  expect(payload.inputs).not.toHaveProperty("activityReportingMode");
});

test("calculator links, macro segmented bar and heart-rate CTA are present", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  await expect(page.getByRole("link", { name: "Explore BMI Calculator" })).toHaveAttribute("href", "/bmi");
  await expect(page.getByRole("link", { name: "Explore Reference Weight Calculator" })).toHaveAttribute("href", "/ideal-weight");
  await expect(page.getByRole("link", { name: "Explore Daily Calorie Calculator" })).toHaveAttribute("href", "/calories");
  await expect(page.getByRole("link", { name: "Explore Macro Calculator" })).toHaveAttribute("href", "/macros");
  await expect(page.getByRole("link", { name: "Explore Hydration Calculator" })).toHaveAttribute("href", "/water-intake");
  await expect(page.getByRole("link", { name: "Explore Heart Rate Calculator" })).toHaveAttribute("href", "/heart-rate");
  const chart = page.getByRole("img", { name: /Illustrative macronutrient proportions/ });
  await expect(chart).toBeVisible();
  await expect(chart.locator("span")).toHaveText(["25%", "45%", "30%"]);
});

test("suggested services and expert connect are present after snapshot", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("Turn Your Insights Into Action");
  expect(body).toContain("Connect to an Expert");
});

test("identical canonical measurements across unit switching", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await setMedical(page, "no");
  const { imperial, metric } = measurementButtons(page);
  await imperial.click();
  await metric.click();
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("22.9");
  expect(body).toContain("56.7 – 76.6 kg");
  expect(body).toContain("2,647");
  expect(body).toContain("165g");
  expect(body).toContain("Weight-based survey comparisonApproximately 2.5 L/day");
});

test("personalized observations show activity and strength guidance", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("Understanding Your Snapshot");
  expect(body).toContain("If all reported minutes were moderate or vigorous, the total reaches at least 150");
  expect(body).toContain("consistent with the general recommendation of at least two days per week");
});

test("explore suggested service navigates to service category page", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  await page.getByRole("link", { name: "Explore This Service" }).click();
  await expect(page).toHaveURL(/\/services\/category\/strength-fitness-performance\?/);
  await expect(page.getByRole("heading", { name: "Personal Training & Strength Development", level: 1 })).toBeVisible();
});

test("connect to an expert navigates to expert connect", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  await page.locator('main').getByRole("link", { name: "Connect to an Expert" }).click();
  await expect(page).toHaveURL(/\/expert-connect\?/);
  await expect(page.getByLabel("Interested Service Category")).toHaveValue("strength-fitness-performance");
});

test("start over cancellation preserves assessment and results", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  await page.getByRole("button", { name: "Start Over" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Start Over" })).toBeFocused();
  const body = await bodyText(page);
  expect(body).toContain("2,647");
  expect(body).toContain("Body Measurements");
  expect(body).toContain("Your Fitness & Health Snapshot");
});

test("start over confirmed reset clears assessment", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await submitSnapshot(page);
  await page.getByRole("button", { name: "Start Over" }).click();
  await page.locator('[role="dialog"]').getByRole("button", { name: "Start Over" }).click();
  await page.getByRole("heading", { name: "Start Your Transformation" }).waitFor({ state: "visible", timeout: 10000 });
  const body = await bodyText(page);
  expect(body).not.toContain("Body Measurements");
  expect(body).not.toContain("2,647");
  expect(body).toContain("Start Your Transformation");
});

test("start over clears temporary sensitive inputs from session storage", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await page.locator('input[name="age"]').fill("30");
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator('input[name="height"]').fill("160");
  await page.locator('input[name="weight"]').fill("60");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.locator('select[name="aerobicActivity"]').selectOption("150_299");
  await page.locator('select[name="aerobicIntensity"]').selectOption("moderate");
  await page.locator('select[name="strengthFrequency"]').selectOption("2");
  await ensureHydrationOpen(page);
  await page.locator('input[name="healthConsiderations"][value="no"]').check();
  await setLifeStage(page, "pregnant");
  await setMedical(page, "yes");
  await setRestingHRInput(page, 80);
  await setActivityMode(page, "detailed");
  await page.locator("#transformation-detailed-moderate").fill("90");
  await page.locator("#transformation-detailed-vigorous").fill("30");
  await submitSnapshot(page);

  const before = await page.evaluate((key) => window.sessionStorage.getItem(key), SESSION_KEY);
  expect(before).toBeTruthy();

  await page.getByRole("button", { name: "Start Over" }).click();
  await page.locator('[role="dialog"]').getByRole("button", { name: "Start Over" }).click();
  await page.getByRole("heading", { name: "Start Your Transformation" }).waitFor({ state: "visible", timeout: 10000 });

  const after = await page.evaluate((key) => window.sessionStorage.getItem(key), SESSION_KEY);
  expect(after).toBeNull();
});

test("start over preserves measurement system preference", async ({ page }) => {
  await page.goto("/transformation", { waitUntil: "load" });
  await fillBase(page);
  await page.locator('button[title="Imperial (lb, ft/in)"]').click();
  await page.waitForSelector('input[name="heightFt"]', { state: "visible" });
  await page.locator('input[name="heightFt"]').fill("5");
  await page.locator('input[name="heightIn"]').fill("9");
  await page.locator('input[name="weight"]').fill("154.324");
  await submitSnapshot(page);

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await measurementButtons(page).metric.click();
  await measurementButtons(page).imperial.click();

  await page.getByRole("button", { name: "Start Over" }).click();
  await page.locator('[role="dialog"]').getByRole("button", { name: "Start Over" }).click();
  await page.getByRole("heading", { name: "Start Your Transformation" }).waitFor({ state: "visible", timeout: 10000 });

  await expect(measurementButtons(page).imperial).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  await expect(page.locator('input[name="heightFt"]')).toHaveValue("");
});

test("optional cards stay expanded while entering, changing and clearing information", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));

  await page.goto("/transformation");
  await fillBase(page, { includeHealth: false });

  const waistHeader = cardHeader(page, "Waist Measurement");
  const heartRateHeader = cardHeader(page, "Resting Heart Rate");
  const hydrationHeader = cardHeader(page, "Hydration & Health Considerations");
  const waist = page.getByLabel("Waist Circumference (cm)");
  const heartRate = page.getByLabel("Resting heart rate (bpm)");
  const restriction = page.getByLabel(/Do you have a medical condition or prescribed fluid restriction/);
  const exercise = page.locator('input[name="healthConsiderations"][value="no"]');

  for (const [header, field, id] of [
    [waistHeader, waist, "waist-card-content"],
    [heartRateHeader, heartRate, "resting-hr-card-content"],
    [hydrationHeader, restriction, "hydration-card-content"],
  ] as const) {
    await expect(header).toHaveJSProperty("tagName", "BUTTON");
    await expect(header).toHaveAttribute("type", "button");
    await expect(header).toHaveAttribute("aria-expanded", "false");
    await expect(header).toHaveAttribute("aria-controls", id);
    await expect(page.locator("#" + id)).toHaveCount(1);
    await expect(page.locator("#" + id)).toBeHidden();
    await expect(field).toBeHidden();
  }
  await expect(waistHeader.getByText("Added", { exact: true })).toHaveCount(0);
  await expect(heartRateHeader.getByText("Added", { exact: true })).toHaveCount(0);
  await expect(hydrationHeader.getByText("Answered", { exact: true })).toHaveCount(0);

  await waistHeader.click();
  await waist.click();
  await expect(waist).toBeFocused();
  await expect(waistHeader).toHaveAttribute("aria-expanded", "true");
  await waist.pressSequentially("85");
  await expect(waist).toHaveValue("85");
  await expect(waistHeader.getByText("Added", { exact: true })).toBeVisible();

  await heartRateHeader.click();
  await heartRate.click();
  await expect(heartRate).toBeFocused();
  await expect(heartRateHeader).toHaveAttribute("aria-expanded", "true");
  await heartRate.pressSequentially("60");
  await expect(heartRate).toHaveValue("60");
  await expect(heartRateHeader.getByText("Added", { exact: true })).toBeVisible();

  await hydrationHeader.click();
  await restriction.click();
  await expect(restriction).toBeFocused();
  await expect(hydrationHeader).toHaveAttribute("aria-expanded", "true");
  await restriction.selectOption("no");
  await exercise.click();
  await expect(exercise).toBeChecked();
  await expect(hydrationHeader.getByText("Answered", { exact: true })).toBeVisible();

  const cards = [
    { header: waistHeader, field: waist, id: "waist-card-content", value: "85" },
    { header: heartRateHeader, field: heartRate, id: "resting-hr-card-content", value: "60" },
    { header: hydrationHeader, field: restriction, id: "hydration-card-content", value: "no" },
  ];
  for (const { header, field, id } of cards) {
    await expect(header).toHaveAttribute("aria-expanded", "true");
    await expect(field).toBeVisible();
    await expect(page.locator("#" + id)).toBeVisible();
    expect(await header.evaluate((button, panelId) => button.contains(document.getElementById(panelId)), id)).toBe(false);
    await expect(header.locator("input, select, textarea, button")).toHaveCount(0);
  }

  for (const { header, field, value } of cards) {
    await header.click();
    await expect(header).toHaveAttribute("aria-expanded", "false");
    await expect(field).toBeHidden();
    for (const other of cards.filter((card) => card.header !== header)) {
      await expect(other.header).toHaveAttribute("aria-expanded", "true");
    }
    await header.click();
    await expect(header).toHaveAttribute("aria-expanded", "true");
    await expect(field).toHaveValue(value);
  }
  await expect(exercise).toBeChecked();

  await waist.fill("30");
  await expect(waistHeader.getByText("Added", { exact: true })).toHaveCount(0);
  await waist.fill("90");
  await expect(waistHeader.getByText("Added", { exact: true })).toBeVisible();
  await waist.clear();
  await expect(waistHeader.getByText("Added", { exact: true })).toHaveCount(0);
  await waist.fill("85");

  await heartRate.fill("200");
  await expect(heartRateHeader.getByText("Added", { exact: true })).toHaveCount(0);
  await heartRate.fill("64");
  await expect(heartRateHeader.getByText("Added", { exact: true })).toBeVisible();
  await heartRate.clear();
  await expect(heartRateHeader.getByText("Added", { exact: true })).toHaveCount(0);
  await heartRate.fill("60");

  await restriction.selectOption("");
  await expect(hydrationHeader.getByText("Answered", { exact: true })).toHaveCount(0);
  await restriction.selectOption("no");
  await expect(hydrationHeader.getByText("Answered", { exact: true })).toBeVisible();

  await submitSnapshot(page);
  await expect(page.getByRole("heading", { name: "Waist-to-Height Ratio" }).locator("..")).toContainText("0.49");
  await expect(page.getByText("HRR: 108–131 bpm", { exact: true })).toBeVisible();
  await expect(page.getByText("HRR: 132–167 bpm", { exact: true })).toBeVisible();
  await expect(page.getByText(/Weight-based survey comparison\s*Approximately 2\.5 L\/day/)).toBeVisible();
  await expect(page.getByText(/Population Adequate Intake reference\s*3\.7 L/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("medical restriction safeguards remain effective after collapsing the hydration card", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  const header = cardHeader(page, "Hydration & Health Considerations");
  const restriction = page.locator("#transformation-medical-restriction");

  await restriction.click();
  await restriction.selectOption("yes");
  await expect(header).toHaveAttribute("aria-expanded", "true");
  await expect(header.getByText("Answered", { exact: true })).toBeVisible();
  await header.click();
  await expect(restriction).toBeHidden();
  await expect(header.getByText("Answered", { exact: true })).toBeVisible();
  await header.click();
  await expect(restriction).toHaveValue("yes");
  await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "false");

  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("Medical fluid restriction: follow clinician advice.");
  expect(body).not.toContain("Weight-based survey comparison");
  expect(body).not.toContain("Population Adequate Intake reference");
});

test("optional card keyboard interaction", async ({ page }) => {
  await page.goto("/transformation");
  const waistHeader = cardHeader(page, "Waist Measurement");
  const waist = page.getByLabel("Waist Circumference (cm)");

  await page.getByLabel(/How many days per week do you perform strength-training/).focus();
  await page.keyboard.press("Tab");
  await expect(waistHeader).toBeFocused();
  await expect(waistHeader).toHaveCSS("outline-style", "solid");
  await expect(waistHeader).toHaveCSS("outline-width", "2px");
  await expect(waistHeader).toHaveAttribute("aria-expanded", "false");

  await page.keyboard.press("Enter");
  await expect(waistHeader).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(waist).toBeFocused();
  await page.keyboard.type("85");
  await expect(waist).toHaveValue("85");
  await expect(waistHeader).toHaveAttribute("aria-expanded", "true");

  await page.keyboard.press("Shift+Tab");
  await expect(waistHeader).toBeFocused();
  await page.keyboard.press("Space");
  await expect(waistHeader).toHaveAttribute("aria-expanded", "false");
  await expect(waist).toBeHidden();
  await page.keyboard.press("Space");
  await expect(waistHeader).toHaveAttribute("aria-expanded", "true");
  await expect(waist).toHaveValue("85");
});

test("optional card mobile touch interaction", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.goto("/transformation");
    const waistHeader = cardHeader(page, "Waist Measurement");
    const heartRateHeader = cardHeader(page, "Resting Heart Rate");
    const hydrationHeader = cardHeader(page, "Hydration & Health Considerations");
    const waist = page.getByLabel("Waist Circumference (cm)");
    const heartRate = page.getByLabel("Resting heart rate (bpm)");
    const restriction = page.locator("#transformation-medical-restriction");

    await waistHeader.tap();
    await waist.tap();
    await expect(waist).toBeFocused();
    await waist.pressSequentially("85");
    await heartRateHeader.tap();
    await heartRate.tap();
    await expect(heartRate).toBeFocused();
    await heartRate.pressSequentially("60");
    await hydrationHeader.tap();
    await restriction.tap();
    await expect(restriction).toBeFocused();
    await restriction.selectOption("yes");

    for (const header of [waistHeader, heartRateHeader, hydrationHeader]) {
      await expect(header).toHaveAttribute("aria-expanded", "true");
    }
    await expect(waist).toHaveValue("85");
    await expect(heartRate).toHaveValue("60");
    await expect(restriction).toHaveValue("yes");

    await hydrationHeader.tap();
    await expect(restriction).toBeHidden();
    await hydrationHeader.tap();
    await expect(restriction).toHaveValue("yes");

    const detailed = page.getByRole("radio", { name: "Detailed breakdown" });
    await detailed.tap();
    await expect(detailed).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#transformation-detailed-moderate")).toBeVisible();
    const quick = page.getByRole("radio", { name: "Quick estimate" });
    await quick.tap();
    await expect(quick).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#transformation-aerobic")).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("aerobic reporting mode segmented control selected and unselected appearance", async ({ page }) => {
  await page.goto("/transformation");
  const group = page.getByRole("radiogroup", { name: "Weekly aerobic activity reporting" });
  const quick = group.getByRole("radio", { name: "Quick estimate" });
  const detailed = group.getByRole("radio", { name: "Detailed breakdown" });

  async function expectSelected(selected: Locator, inactive: Locator) {
    await expect(selected).toHaveAttribute("aria-checked", "true");
    await expect(selected).toHaveCSS("background-color", "rgb(37, 99, 235)");
    await expect(selected).toHaveCSS("color", "rgb(255, 255, 255)");
    expect([500, 600]).toContain(Number(await selected.evaluate((button) => getComputedStyle(button).fontWeight)));
    await expect(selected.locator("svg")).toHaveCount(1);
    await expect(inactive).toHaveAttribute("aria-checked", "false");
    await expect(inactive).not.toHaveCSS("background-color", "rgb(37, 99, 235)");
    await expect(inactive.locator("svg")).toHaveCount(0);
  }

  await expectSelected(quick, detailed);
  const quickBox = await boxOf(quick);
  const detailedBox = await boxOf(detailed);
  expect(Math.abs(quickBox.width - detailedBox.width)).toBeLessThanOrEqual(1);
  expect(Math.min(quickBox.height, detailedBox.height)).toBeGreaterThanOrEqual(44);
  expect(parseFloat(await group.evaluate((element) => getComputedStyle(element).borderTopLeftRadius))).toBeGreaterThan(0);

  await detailed.click();
  await expectSelected(detailed, quick);
  const beforeFocus = await detailed.evaluate((button) => getComputedStyle(button).boxShadow);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(detailed).toBeFocused();
  await expect(detailed).not.toHaveCSS("box-shadow", beforeFocus);
  await page.keyboard.press("ArrowLeft");
  await expect(quick).toBeFocused();
  await expectSelected(quick, detailed);
  await page.keyboard.press("ArrowRight");
  await expect(detailed).toBeFocused();
  await expectSelected(detailed, quick);
});

test("aerobic duration and intensity inputs are aligned with shared guidance below", async ({ page }) => {
  await page.goto("/transformation");
  const duration = page.locator("#transformation-aerobic");
  const intensity = page.locator("#transformation-intensity");
  const moderate = page.getByText("Moderate: Talking is possible, but singing may be difficult.", { exact: true });
  const vigorous = page.getByText("Vigorous: Speaking more than a few words requires pausing for breath.", { exact: true });

  for (const width of [1366, 1920, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const durationBox = await boxOf(duration);
    const intensityBox = await boxOf(intensity);
    expect(Math.abs(durationBox.y - intensityBox.y), "Input top edges at " + width + "px").toBeLessThanOrEqual(1);
    expect(Math.abs(durationBox.height - intensityBox.height)).toBeLessThanOrEqual(1);
    expect(durationBox.x + durationBox.width).toBeLessThan(intensityBox.x);
    const guide = await boxOf(moderate);
    expect(guide.y).toBeGreaterThan(Math.max(durationBox.y + durationBox.height, intensityBox.y + intensityBox.height));
    await expect(moderate.locator("..")).toContainText(await vigorous.innerText());
  }

  await page.setViewportSize({ width: 375, height: 812 });
  const durationBox = await boxOf(duration);
  const intensityBox = await boxOf(intensity);
  expect(durationBox.y + durationBox.height).toBeLessThan(intensityBox.y);
  expect((await boxOf(moderate)).y).toBeGreaterThan(intensityBox.y + intensityBox.height);
});

test("detailed aerobic reporting mode accepts minutes and shows moderate-equivalent", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page, { includeHealth: false });
  await setActivityMode(page, "detailed");
  const moderate = page.locator("#transformation-detailed-moderate");
  const vigorous = page.locator("#transformation-detailed-vigorous");
  const moderateBox = await boxOf(moderate);
  const vigorousBox = await boxOf(vigorous);
  const moderateGuide = page.getByText("Moderate: Talking is possible, but singing may be difficult.", { exact: true });
  const vigorousGuide = page.getByText("Vigorous: Speaking more than a few words requires pausing for breath.", { exact: true });
  expect((await boxOf(moderateGuide)).y).toBeGreaterThan(Math.max(moderateBox.y + moderateBox.height, vigorousBox.y + vigorousBox.height));
  await expect(vigorousGuide).toBeVisible();
  await moderate.fill("150");
  await vigorous.fill("0");
  await expect(page.getByText("Moderate-equivalent: 150 min/week", { exact: true })).toBeVisible();

  await submitSnapshot(page);
  await expect(page.getByText(/150 moderate min\/week \+ 0 vigorous min\/week = 150 moderate-equivalent min\/week/)).toBeVisible();
});

test("metric/imperial toggle is centered beneath the heading and subtitle", async ({ page }) => {
  await page.goto("/transformation");
  const { group, metric, imperial } = measurementButtons(page);
  const heading = page.getByRole("heading", { name: "Start Your Transformation" });
  const subtitle = page.getByText("Discover your fitness-related measurements and explore your next steps.", { exact: true });
  for (const width of [1366, 1920, 768, 375, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const headingBox = await boxOf(heading);
    const subtitleBox = await boxOf(subtitle);
    const control = await boxOf(group);
    expect(headingBox.y + headingBox.height).toBeLessThanOrEqual(subtitleBox.y);
    expect(subtitleBox.y + subtitleBox.height).toBeLessThanOrEqual(control.y);
    expect(Math.abs(control.x + control.width / 2 - width / 2), "Measurement switch center at " + width + "px").toBeLessThanOrEqual(2);
  }

  await expect(metric).toHaveAttribute("aria-pressed", "true");
  await imperial.click();
  await expect(imperial).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('input[name="heightFt"]')).toBeVisible();
  await metric.click();
  await expect(metric).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('input[name="height"]')).toBeVisible();
});

test("repeated unit switching preserves canonical measurements without numerical drift", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (cm)").fill("85");
  await setMedical(page, "no");
  const { metric, imperial } = measurementButtons(page);

  for (let i = 0; i < 3; i++) {
    await imperial.click();
    await expect(page.locator('input[name="weight"]')).toHaveValue("154.3");
    await expect(page.locator('input[name="heightFt"]')).toHaveValue("5");
    await expect(page.getByLabel("Waist Circumference (in)")).toHaveValue("33.5");
    await metric.click();
    await expect(page.locator('input[name="weight"]')).toHaveValue("70");
    await expect(page.locator('input[name="height"]')).toHaveValue("175");
    await expect(page.getByLabel("Waist Circumference (cm)")).toHaveValue("85");
  }
  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("22.9");
  expect(body).toContain("2,647");
  expect(body).toContain("0.49");
  expect(body).toContain("Weight-based survey comparisonApproximately 2.5 L/day");
});

test("missing-information actions reopen the correct optional card", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));

  await page.goto("/transformation");
  await fillBase(page, { includeHealth: false });
  for (const target of [
    { action: /Add waist measurement/, title: "Waist Measurement", field: "#transformation-waist" },
    { action: /Add resting heart rate/, title: "Resting Heart Rate", field: "#transformation-resting-hr" },
    { action: /Complete hydration details/, title: "Hydration & Health Considerations", field: "#transformation-medical-restriction" },
  ]) {
    await submitSnapshot(page);
    if (target.title === "Waist Measurement") {
      const waist = page.getByRole("heading", { name: "Waist-to-Height Ratio" }).locator("..");
      await expect(waist.getByText("Not provided.", { exact: true })).toBeVisible();
      await expect(waist).toContainText(/optional/i);
      await expect(waist.getByRole("link")).toHaveCount(0);
    }
    await page.getByRole("button", { name: target.action }).click();
    await expect(page.getByRole("heading", { name: "Start Your Transformation" })).toBeVisible();
    const header = cardHeader(page, target.title);
    await expect(header).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(target.field)).toBeVisible();
    await expect(page.locator(target.field)).toBeFocused();
    await expect(page.locator('button[aria-expanded="true"][aria-controls$="-card-content"]')).toHaveCount(1);
    await expect(page.locator('input[name="age"]')).toHaveValue("40");
    await expect(page.locator('input[name="height"]')).toHaveValue("175");
    await expect(page.locator('input[name="weight"]')).toHaveValue("70");
    await expect(page.locator('select[name="primaryGoal"]')).toHaveValue("strength");
    await header.click();
  }
  expect(errors).toEqual([]);
});

test("light and dark themes render without exceptions", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));

  await page.goto("/transformation");
  await ensureWaistOpen(page);
  const waist = page.getByLabel("Waist Circumference (cm)");
  const quick = page.getByRole("radio", { name: "Quick estimate" });
  const detailed = page.getByRole("radio", { name: "Detailed breakdown" });

  await expect(waist).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const lightInactive = await detailed.evaluate((button) => getComputedStyle(button).backgroundColor);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  await expect(waist).toHaveCSS("background-color", "rgb(17, 24, 39)");
  await expect(detailed).not.toHaveCSS("background-color", lightInactive);
  await expect(quick).toHaveCSS("background-color", "rgb(37, 99, 235)");
  await expect(quick).toHaveCSS("color", "rgb(255, 255, 255)");

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(waist).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(detailed).toHaveCSS("background-color", lightInactive);
  await expect(cardHeader(page, "Waist Measurement")).toHaveAttribute("aria-expanded", "true");
  expect(errors).toEqual([]);
});

test("no horizontal overflow on desktop and mobile layouts", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/transformation");
  await page.locator('input[name="gender"][value="female"]').check();
  await ensureWaistOpen(page);
  await ensureRestingHROpen(page);
  await ensureHydrationOpen(page);
  await page.locator("#transformation-life-stage").selectOption("neither");
  await page.locator("#transformation-medical-restriction").selectOption("yes");
  const hasNoOverflow = () => page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth);

  for (const width of [1366, 1920, 768, 375, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await setActivityMode(page, "estimate");
    expect(await hasNoOverflow(), "Quick estimate at " + width + "px").toBe(true);
    await setActivityMode(page, "detailed");
    expect(await hasNoOverflow(), "Detailed breakdown at " + width + "px").toBe(true);
    const form = await boxOf(page.locator("form"));
    const restriction = await boxOf(page.locator("#transformation-medical-restriction"));
    expect(restriction.x).toBeGreaterThanOrEqual(form.x);
    expect(restriction.x + restriction.width).toBeLessThanOrEqual(form.x + form.width);
  }
  expect(errors).toEqual([]);
});

test("fresh and restarted assessments leave unreported information blank", async ({ page }) => {
  await page.goto("/transformation");
  const quick = page.getByRole("radio", { name: "Quick estimate" });
  const duration = page.locator('select[name="aerobicActivity"]');
  const intensity = page.locator('select[name="aerobicIntensity"]');
  const restriction = page.locator("#transformation-medical-restriction");

  async function expectUnanswered() {
    await expect(page.locator('input[name="gender"]:checked')).toHaveCount(0);
    await expect(page.locator('select[name="palCategory"]')).toHaveValue("");
    await expect(page.locator('select[name="primaryGoal"]')).toHaveValue("");
    await expect(quick).toHaveAttribute("aria-checked", "true");
    await expect(duration).toHaveValue("");
    await expect(intensity).toHaveValue("");
    await expect(page.locator('select[name="strengthFrequency"]')).toHaveValue("");
    await ensureHydrationOpen(page);
    await expect(restriction).toHaveValue("");
    await expect(page.locator('input[name="healthConsiderations"]:checked')).toHaveCount(0);
  }

  await expectUnanswered();
  await setActivityMode(page, "detailed");
  await expect(page.locator("#transformation-detailed-moderate")).toHaveValue("");
  await expect(page.locator("#transformation-detailed-vigorous")).toHaveValue("");
  await setActivityMode(page, "estimate");
  await expect(duration).toHaveValue("");
  await expect(intensity).toHaveValue("");

  await fillBase(page);
  await page.locator('input[name="gender"][value="female"]').check();
  await expect(page.locator("#transformation-life-stage")).toHaveValue("");
  await setLifeStage(page, "neither");
  await setMedical(page, "yes");
  await submitSnapshot(page);
  await page.getByRole("button", { name: "Start Over" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start Over" }).click();
  await expectUnanswered();
  await fillBase(page);
  await page.locator('input[name="gender"][value="female"]').check();
  await expect(page.locator("#transformation-life-stage")).toHaveValue("");
  await submitSnapshot(page);
  await expect(page.getByRole("region", { name: "Energy & Nutrition" })).toContainText(NUTRITION_GUIDANCE);
});

test("declined and uncertain hydration answers keep estimates unavailable", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page, { includeHealth: false });
  await page.locator('input[name="gender"][value="female"]').check();
  await ensureHydrationOpen(page);
  const header = cardHeader(page, "Hydration & Health Considerations");
  const badge = header.getByText("Answered", { exact: true });
  const lifeStage = page.locator("#transformation-life-stage");
  const restriction = page.locator("#transformation-medical-restriction");

  await lifeStage.click();
  await expect(lifeStage).toBeFocused();
  await lifeStage.selectOption("prefer_not");
  await expect(badge).toHaveCount(0);
  await restriction.selectOption("not_sure");
  await expect(badge).toBeVisible();
  await lifeStage.selectOption("");
  await expect(badge).toHaveCount(0);
  await lifeStage.selectOption("prefer_not");
  await expect(badge).toBeVisible();
  await expect(header).toHaveAttribute("aria-expanded", "true");

  await submitSnapshot(page);
  const body = await bodyText(page);
  expect(body).toContain("Additional details needed");
  expect(body).not.toContain("Weight-based survey comparison");
  expect(body).not.toContain("Population Adequate Intake reference");
});

async function expectWheelScrollToPreserveInput(page: Page, field: Locator, value: string, focused: boolean) {
  for (const direction of [-1, 1]) {
    // Center the target before measuring so both directions have room to scroll.
    await field.evaluate((input) => input.scrollIntoView({ block: "center" }));
    await field.hover();
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, direction * 96);
    await expect
      .poll(async () => direction * ((await page.evaluate(() => window.scrollY)) - before), {
        message: `Expected the page to scroll ${direction < 0 ? "up" : "down"} over ${field}`,
      })
      .toBeGreaterThan(0);
    await expect(field).toHaveValue(value);
    if (focused) {
      await expect(field).toBeFocused();
    } else {
      await expect(field).not.toBeFocused();
    }
  }
}

for (const unit of ["metric", "imperial"] as const) {
  const isImperial = unit === "imperial";
  const theme = isImperial ? "dark" : "light";

  test(`mouse-wheel scrolling preserves every ${unit} numeric field in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 650 });
    await page.goto("/transformation");
    await fillBase(page);
    await setActivityMode(page, "detailed");
    await ensureWaistOpen(page);
    await ensureRestingHROpen(page);
    await setMedical(page, "no");
    const units = measurementButtons(page);
    if (isImperial) {
      await units.imperial.click();
      await page.getByRole("button", { name: "Switch to dark mode" }).click();
    }
    await expect(page.getByRole("button", { name: `Switch to ${isImperial ? "light" : "dark"} mode` })).toBeVisible();

    const fields = [
      { id: "age", initial: "39", edited: "40", inputMode: "numeric" },
      ...(isImperial
        ? [
            { id: "height-ft", initial: "5", edited: "6", inputMode: "numeric" },
            { id: "height-in", initial: "0", edited: "1.5", inputMode: "decimal" },
          ]
        : [{ id: "height", initial: "174", edited: "175", inputMode: "numeric" }]),
      { id: "weight", initial: isImperial ? "153" : "69.5", edited: isImperial ? "154.3" : "70", inputMode: "decimal" },
      { id: "waist", initial: isImperial ? "33.5" : "84", edited: isImperial ? "34" : "85", inputMode: "decimal" },
      { id: "resting-hr", initial: "59", edited: "60", inputMode: "numeric" },
      { id: "detailed-moderate", initial: "0", edited: "90", inputMode: "numeric" },
      { id: "detailed-vigorous", initial: "29", edited: "30", inputMode: "numeric" },
    ];

    for (const { id, initial, edited, inputMode } of fields) {
      await test.step(id, async () => {
        const field = page.locator(`#transformation-${id}`);
        await expect(field).toHaveAttribute("type", "number");
        await expect(field).toHaveAttribute("inputmode", inputMode);
        await expect(field).toHaveCSS("appearance", "textfield");

        await field.click();
        await field.clear();
        await expect(field).toBeFocused();
        await expect(field).toHaveValue("");
        await expectWheelScrollToPreserveInput(page, field, "", true);

        await field.pressSequentially(initial);
        await expect(field).toHaveValue(initial);
        await expectWheelScrollToPreserveInput(page, field, initial, true);

        await page.keyboard.press("Tab");
        await expect(field).not.toBeFocused();
        await expectWheelScrollToPreserveInput(page, field, initial, false);

        await field.click();
        await field.press("ControlOrMeta+A");
        await field.pressSequentially(edited);
        await expect(field).toBeFocused();
        await expect(field).toHaveValue(edited);
      });
    }

    const age = page.locator("#transformation-age");
    await age.click();
    await age.press("ArrowUp");
    await expect(age).toHaveValue("41");
    await age.press("ArrowDown");
    await expect(age).toHaveValue("40");

    if (isImperial) {
      // Submit an explicit 0 in after proving the same field remains editable as a decimal.
      const inches = page.locator("#transformation-height-in");
      await inches.click();
      await inches.press("ControlOrMeta+A");
      await inches.pressSequentially("0");
      await expect(inches).toHaveValue("0");
      await expectWheelScrollToPreserveInput(page, inches, "0", true);
    }

    await (isImperial ? units.metric : units.imperial).click();
    await (isImperial ? units.imperial : units.metric).click();
    await expect(page.locator("#transformation-weight")).toHaveValue(isImperial ? "154.3" : "70");
    await expect(page.locator("#transformation-waist")).toHaveValue(isImperial ? "34" : "85");
    if (isImperial) {
      await expect(page.locator("#transformation-height-ft")).toHaveValue("6");
      await expect(page.locator("#transformation-height-in")).toHaveValue("0");
    } else {
      await expect(page.locator("#transformation-height")).toHaveValue("175");
    }
    for (const title of ["Waist Measurement", "Resting Heart Rate", "Hydration & Health Considerations"]) {
      await expect(cardHeader(page, title)).toHaveAttribute("aria-expanded", "true");
    }

    await submitSnapshot(page);
    await expect(page.getByText(/90 moderate min\/week \+ 30 vigorous min\/week = 150 moderate-equivalent min\/week/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Waist-to-Height Ratio" }).locator(".."))
      .toContainText(isImperial ? "0.47" : "0.49");
    const raw = await page.evaluate((key) => window.sessionStorage.getItem(key), SESSION_KEY);
    expect(raw).not.toBeNull();
    const { inputs } = JSON.parse(raw!);
    expect(inputs.age).toBe("40");
    expect(inputs.heightCm).toBeCloseTo(isImperial ? 182.88 : 175, 6);
    expect(inputs.weightKg).toBeCloseTo(isImperial ? 154.3 * 0.45359237 : 70, 6);
    expect(inputs.waistCm).toBeCloseTo(isImperial ? 86.36 : 85, 6);
  });
}

test("Snapshot header and Body Measurements align at desktop, tablet and mobile widths", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/transformation");
  const form = page.locator("form");
  expect((await boxOf(form.locator(".."))).width).toBeCloseTo(896, 0);
  expect((await boxOf(form)).width).toBeCloseTo(864, 0);
  await fillBase(page);
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (cm)").fill("85");
  await submitSnapshot(page);

  const heading = page.getByRole("heading", { level: 1, name: "Your Fitness & Health Snapshot" });
  const header = page.locator('header[aria-labelledby="transformation-snapshot-title"]');
  const measurements = page.getByRole("region", { name: "Body Measurements" });
  const cards = measurements.getByRole("article");
  const goal = header.getByText("Your selected fitness goal", { exact: true });
  const actions = [
    measurementButtons(page).group,
    header.getByRole("button", { name: "Adjust Inputs" }),
    header.getByRole("button", { name: "Start Over" }),
  ];
  await expect(heading).toBeFocused();
  await expect(header.getByText("A science-informed overview based on your reported information.")).toBeVisible();
  await expect(goal).toBeVisible();
  await expect(header.getByText("Build strength and general fitness", { exact: true })).toBeVisible();
  await expect(measurements.getByRole("heading", { name: "Body Measurements", level: 2 })).toBeVisible();
  await expect(cards).toHaveCount(3);
  await expect(page.getByText("These measurements are screening references and do not independently establish body composition, overall health or fitness.")).toBeVisible();
  await expect(actions[1]).toHaveCSS("background-color", "rgb(37, 99, 235)");
  await expect(actions[1]).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(actions[2]).toHaveCSS("border-top-width", "1px");

  for (const theme of ["light", "dark"] as const) {
    if (theme === "dark") {
      await page.getByRole("button", { name: "Switch to dark mode" }).click();
    }
    await expect(header).toHaveCSS("background-color", theme === "light" ? "rgb(255, 255, 255)" : "rgb(31, 41, 55)");
    await expect(actions[2]).toHaveCSS("background-color", theme === "light" ? "rgb(255, 255, 255)" : "rgb(31, 41, 55)");
    for (const width of [1920, 1366, 768, 390, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const [outer, headerBox, sectionBox, physicalActivityBox, goalBox, ...actionBoxes] = await Promise.all([
        boxOf(header.locator("..")),
        boxOf(header),
        boxOf(measurements),
        boxOf(page.getByRole("heading", { name: "Physical Activity", exact: true })),
        boxOf(goal),
        ...actions.map(boxOf),
      ]);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(outer.width).toBeCloseTo(Math.min(clientWidth, 1152), 0);
      expect(outer.x + outer.width / 2).toBeCloseTo(clientWidth / 2, 0);
      expect(headerBox.x).toBeCloseTo(sectionBox.x, 0);
      expect(headerBox.x).toBeCloseTo(physicalActivityBox.x, 0);
      expect(headerBox.width).toBeCloseTo(sectionBox.width, 0);
      expect(headerBox.width).toBeCloseTo(physicalActivityBox.width, 0);
      expect(actionBoxes.every((box) => box.y >= goalBox.y + goalBox.height && box.x >= headerBox.x &&
        box.x + box.width <= headerBox.x + headerBox.width)).toBe(true);

      const [bmi, weight, waist] = await Promise.all((await cards.all()).map(boxOf));
      expect(bmi.width).toBeCloseTo(weight.width, 0);
      if (width >= 1024) {
        expect(bmi.width).toBeCloseTo(waist.width, 0);
        expect(bmi.y).toBeCloseTo(waist.y, 0);
        expect(bmi.height).toBeCloseTo(waist.height, 0);
        expect(waist.x).toBeGreaterThan(weight.x);
      }
      if (width >= 768) {
        expect(bmi.y).toBeCloseTo(weight.y, 0);
        expect(weight.x).toBeGreaterThan(bmi.x);
        const [bmiLink, weightLink] = await Promise.all((await cards.getByRole("link").all()).map(boxOf));
        expect(bmiLink.y + bmiLink.height).toBeCloseTo(weightLink.y + weightLink.height, 0);
      } else {
        expect(bmi.x).toBeCloseTo(weight.x, 0);
        expect(weight.x).toBeCloseTo(waist.x, 0);
        expect(weight.y).toBeGreaterThan(bmi.y);
      }
      if (width < 1024) expect(waist.y).toBeGreaterThan(weight.y);
      expect(await cards.evaluateAll((items) => items.every((card) => card.scrollWidth <= card.clientWidth))).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test("Snapshot actions are keyboard accessible with reduced motion and dismissible confirmation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/transformation");
  await fillBase(page);
  await submitSnapshot(page);
  const heading = page.getByRole("heading", { level: 1, name: "Your Fitness & Health Snapshot" });
  const { metric, imperial } = measurementButtons(page);
  const adjust = page.getByRole("button", { name: "Adjust Inputs" });
  const startOver = page.getByRole("button", { name: "Start Over" });
  const unfocused = await startOver.evaluate((button) => getComputedStyle(button).boxShadow);

  await expect(heading).toBeFocused();
  for (const action of [metric, imperial, adjust, startOver]) {
    await page.keyboard.press("Tab");
    await expect(action).toBeFocused();
  }
  await expect(startOver).not.toHaveCSS("box-shadow", unfocused);
  const transitionSeconds = await startOver.evaluate((button) =>
    getComputedStyle(button).transitionDuration.split(",").map((duration) => Number.parseFloat(duration)),
  );
  expect(Math.max(...transitionSeconds)).toBeLessThanOrEqual(0.001);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Start a new assessment?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(startOver).toBeFocused();
  await expect(heading).toBeVisible();
});

test("Snapshot unit switching converts reference weight and hydration without changing canonical values", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (cm)").fill("85");
  await setMedical(page, "no");
  await setRestingHRInput(page, 60);
  await submitSnapshot(page);

  const { metric, imperial } = measurementButtons(page);
  const resultCard = (name: string) => page.getByRole("heading", { name, exact: true }).locator("..");
  const reference = resultCard("Weight-for-Height Reference");
  const hydration = resultCard("Daily Total Water Reference");
  const invariant = [
    [resultCard("Body Mass Index"), "22.9"],
    [resultCard("Waist-to-Height Ratio"), "0.49"],
    [resultCard("Estimated Maintenance Energy"), "2,647"],
    [resultCard("Estimated Maximum Heart Rate"), "180 bpm"],
    [resultCard("Moderate Intensity"), "HRR: 108–131 bpm"],
  ] as const;
  const readAssessment = () => page.evaluate((key) => {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, SESSION_KEY);
  const original = await readAssessment();
  expect(original.inputs).toMatchObject({ weightKg: 70, heightCm: 175, waistCm: 85 });
  await page.getByRole("button", { name: "What do these results mean?" }).click();
  const explanation = page.locator("#result-explanation-content");

  for (const [unit, button] of [["metric", metric], ["imperial", imperial], ["metric", metric], ["imperial", imperial], ["metric", metric], ["imperial", imperial]] as const) {
    const isImperial = unit === "imperial";
    const range = isImperial ? "124.9 – 168.8 lb" : "56.7 – 76.6 kg";
    const populationWater = isImperial ? "125.1 US fl oz" : "3.7 L";
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(reference).toContainText(range);
    await expect(hydration).toContainText(isImperial ? "Approximately 84.0 US fl oz/day" : "Approximately 2.5 L/day");
    await expect(hydration).toContainText(isImperial ? "125.1 US fl oz/day" : "3.7 L/day");
    await expect(explanation).toContainText(range);
    await expect(explanation).toContainText(populationWater);
    for (const [card, value] of invariant) await expect(card).toContainText(value);
    for (const grams of ["165g", "298g", "88g"]) {
      await expect(page.getByText(grams, { exact: true })).toBeVisible();
    }
    const persisted = await readAssessment();
    expect(persisted.unitSystem).toBe(unit);
    expect(persisted.inputs).toEqual(original.inputs);
  }

  await page.getByRole("button", { name: "Adjust Inputs" }).click();
  await expect(page.getByRole("heading", { name: "Start Your Transformation", level: 1 })).toBeFocused();
  await expect(imperial).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('input[name="heightFt"]')).toHaveValue("5");
  await expect(page.locator('input[name="weight"]')).toHaveValue("154.3");
  await expect(page.getByLabel("Waist Circumference (in)")).toHaveValue("33.5");
  await expect(page.getByLabel("Resting heart rate (bpm)")).toHaveValue("60");
  await expect(page.locator("#transformation-medical-restriction")).toHaveValue("no");
  await submitSnapshot(page);
  expect((await readAssessment()).inputs).toEqual(original.inputs);
});

test("Adjust Inputs returns an Imperial-origin Snapshot in Metric with unrounded canonical values", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  const { metric, imperial } = measurementButtons(page);
  await imperial.click();
  await page.locator('input[name="heightFt"]').fill("5");
  await page.locator('input[name="heightIn"]').fill("9.1");
  await page.locator('input[name="weight"]').fill("154.4");
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (in)").fill("33.5");
  await submitSnapshot(page);

  const savedInputs = () => page.evaluate((key) => JSON.parse(window.sessionStorage.getItem(key)!).inputs, SESSION_KEY);
  const original = await savedInputs();
  expect(original.heightCm).toBeCloseTo(175.514, 6);
  expect(original.weightKg).toBeCloseTo(70.0346619, 6);
  expect(original.waistCm).toBeCloseTo(85.09, 6);
  await metric.click();
  await page.getByRole("button", { name: "Adjust Inputs" }).click();
  await expect(metric).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('input[name="height"]')).toHaveValue("175.5");
  await expect(page.locator('input[name="weight"]')).toHaveValue("70");
  await expect(page.getByLabel("Waist Circumference (cm)")).toHaveValue("85.1");
  await submitSnapshot(page);
  await expect(metric).toHaveAttribute("aria-pressed", "true");
  expect(await savedInputs()).toEqual(original);
});

test("Body Measurements retain unrounded BMI classification, limitations and private calculator links", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('input[name="weight"]').fill("76.5");
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (cm)").fill("85");
  await submitSnapshot(page);

  const bmi = page.getByRole("heading", { name: "Body Mass Index" }).locator("..");
  await expect(bmi).toContainText("24.98");
  await expect(bmi).toContainText("kg/m²");
  await expect(bmi).toContainText("Healthy Weight");
  await expect(bmi).toContainText(/body fat.*fitness/i);
  const reference = page.getByRole("heading", { name: "Weight-for-Height Reference" }).locator("..");
  await expect(reference).toContainText("Adult BMI 18.5 to under 25");
  await expect(reference).toContainText(/not an individualized/i);
  const waist = page.getByRole("heading", { name: "Waist-to-Height Ratio" }).locator("..");
  await expect(waist).toContainText("0.49");
  await expect(waist).toContainText(/below 35/);
  await expect(waist).toContainText(/waist circumference.*height/i);
  await expect(waist.getByRole("link")).toHaveCount(0);

  for (const [name, path] of [["Explore BMI Calculator", "/bmi"], ["Explore Reference Weight Calculator", "/ideal-weight"]]) {
    const link = page.getByRole("link", { name });
    await expect(link).toHaveAttribute("href", path);
    await link.click();
    await expect(page).toHaveURL(path);
    expect(new URL(page.url()).search).toBe("");
    await page.goto("/transformation");
    await expect(page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })).toBeVisible();
  }
});

for (const [duration, intensity, comparison] of [
  ["150_299", "moderate", /If all reported minutes were moderate or vigorous.*at least 150/],
  ["75_149", "vigorous", /could fall below or reach 150/],
  ["75_149", "moderate", /could fall below or reach 150/],
  ["", "", /don't provide enough detail/],
  ["unsure", "unsure", /don't provide enough detail/],
] as const) {
  test("quick activity preserves qualified comparison for " + duration + " " + (intensity || "unreported activity"), async ({ page }) => {
    await page.goto("/transformation");
    await fillBase(page);
    await page.locator('[name="aerobicActivity"]').selectOption(duration);
    await page.locator('[name="aerobicIntensity"]').selectOption(intensity);
    await submitSnapshot(page);
    const activity = page.getByRole("region", { name: "Physical Activity" });
    await expect(activity).toContainText(comparison);
  if (duration === "75_149") {
    const observations = page.getByRole("region", { name: "Understanding Your Snapshot" });
    await expect(observations).toContainText(/could fall below or reach 150/);
    await expect(observations).not.toContainText(/meets the minimum|consistent with the general adult guideline range/);
    await expect(activity.getByRole("button", { name: "Add detailed activity breakdown" })).toBeVisible();
  }
    await expect(activity.getByRole("figure")).toHaveCount(0);
    await expect(activity).toContainText("Consistent with frequency guidance");
    await expect(activity).toContainText("Frequency alone cannot establish");
  });
}

test("mixed activity action opens a blank detailed breakdown and preserves the assessment", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('[name="aerobicIntensity"]').selectOption("mixed");
  await page.locator('[name="strengthFrequency"]').selectOption("1");
  await submitSnapshot(page);
  const activity = page.getByRole("region", { name: "Physical Activity" });
  await expect(activity).toContainText("Precise comparison unavailable");
  await expect(activity).toContainText("The intensity breakdown is needed for a more precise guideline comparison.");
  await expect(activity).toContainText("on at least two days per week");
  await expect(activity).toContainText("1 day/week");
  await expect(activity).not.toContainText("1 days/week");
  await expect(activity.getByRole("figure")).toHaveCount(0);
  await activity.getByRole("button", { name: "Add detailed activity breakdown" }).click();
  const moderate = page.locator("#transformation-detailed-moderate");
  await expect(moderate).toBeFocused();
  await expect(moderate).toHaveValue("");
  await expect(page.locator("#transformation-detailed-vigorous")).toHaveValue("");
  await expect(page.locator('[name="weight"]')).toHaveValue("70");
  await expect(page.locator('[name="primaryGoal"]')).toHaveValue("strength");
  await moderate.fill("250");
  await page.locator("#transformation-detailed-vigorous").fill("75");
  await submitSnapshot(page);
  const scale = activity.getByRole("figure", { name: /guideline scale/ });
  for (const marker of ["0", "150", "300"]) await expect(scale.getByText(marker, { exact: true })).toBeVisible();
  await expect(scale).toContainText("Above the general adult aerobic activity reference");
  await expect(scale).toContainText("300-minute marker is a guideline reference");
  await expect(activity).toContainText("400 moderate-equivalent min/week");
});

test("activity and nutrition cards fit both themes and keep the actual macro chart proportions", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", error => errors.push(error));
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('[name="weight"]').fill("92");
  await setMedical(page, "no");
  await submitSnapshot(page);
  const nutrition = page.getByRole("region", { name: "Energy & Nutrition" });
  await expect(nutrition).toContainText("Approximately 3.3 L/day");
  await expect(nutrition).toContainText("3.7 L/day");
  const chart = nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ });
  const cards = nutrition.getByRole("article");
  await expect(cards).toHaveCount(3);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await page.getByRole("button", { name: "Switch to dark mode" }).click();
    for (const width of [1920, 1366, 768, 390, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const [energy, water, macros] = await Promise.all((await cards.all()).map(boxOf));
      expect(macros.y - Math.max(energy.y + energy.height, water.y + water.height)).toBeGreaterThanOrEqual(16);
      if (width >= 1024) {
        expect(energy.y).toBe(water.y);
        expect(energy.width).toBe(water.width);
        const links = await Promise.all([cards.nth(0).getByRole("link"), cards.nth(1).getByRole("link")].map(boxOf));
        expect(links[0].y + links[0].height).toBeCloseTo(links[1].y + links[1].height, 1);
      }
      const dimensions = await chart.evaluate(el => ({
        width: el.getBoundingClientRect().width,
        height: el.getBoundingClientRect().height,
        segments: [...el.children].map(segment => segment.getBoundingClientRect().width),
      }));
      expect(dimensions.height).toBe(28);
      dimensions.segments.forEach((segment, index) => expect(segment / dimensions.width).toBeCloseTo([0.25, 0.45, 0.30][index], 3));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect(await cards.evaluateAll(items => items.every(card => card.scrollWidth <= card.clientWidth))).toBe(true);
    }
  }
  for (const [label, path] of [["Explore Daily Calorie Calculator", "/calories"], ["Explore Hydration Calculator", "/water-intake"], ["Explore Macro Calculator", "/macros"]]) {
    await nutrition.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(path);
    expect(new URL(page.url()).search).toBe("");
    await page.goto("/transformation");
    await expect(page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("restricted hydration and life-stage nutrition keep their dedicated safeguards", async ({ page }) => {
  await hydrateAndSubmit(page, { gender: "female", lifeStage: "pregnant", medical: "yes" });
  const nutrition = page.getByRole("region", { name: "Energy & Nutrition" });
  await expect(nutrition).toContainText("Medical fluid restriction");
  await expect(nutrition.getByRole("button", { name: "Complete hydration details" })).toHaveCount(0);
  await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toHaveCount(0);
  await expect(nutrition).not.toContainText("kcal/day");
});

test("exercise intensity separates the approved methods and shows one missing-resting-HR action", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await submitSnapshot(page);
  const region = page.getByRole("region", { name: "Exercise Intensity" });
  await expect(region).toContainText("Tanaka age-prediction equation");
  await expect(region).toContainText("180 bpm");
  await expect(region.getByText("Heart Rate Reserve method", { exact: true })).toHaveCount(0);
  const add = region.getByRole("button", { name: "Add resting heart rate" });
  await expect(add).toHaveCount(1);
  await add.click();
  const resting = page.locator("#transformation-resting-hr");
  await expect(resting).toBeFocused();
  await resting.fill("60");
  await submitSnapshot(page);
  await expect(region.getByText("Heart Rate Reserve method", { exact: true })).toHaveCount(2);
  await expect(region).toContainText("65–75% Max HR");
  await expect(region).toContainText("76–96% Max HR");
  await expect(region).toContainText("40–59% HRR");
  await expect(region).toContainText("60–89% HRR");
  await expect(region).toContainText("HRR: 108–131 bpm");
  await expect(region).toContainText("HRR: 132–167 bpm");
  const cards = region.getByRole("article").filter({
    has: page.getByRole("heading", { name: /^(Estimated Maximum Heart Rate|Moderate Intensity|Vigorous Intensity)$/ }),
  });
  await expect(cards.getByRole("heading", { level: 3 })).toHaveText([
    "Estimated Maximum Heart Rate", "Moderate Intensity", "Vigorous Intensity",
  ]);
  const [maximum, moderate, vigorous] = await Promise.all((await cards.all()).map(boxOf));
  expect(moderate.y).toBeGreaterThan(maximum.y + maximum.height);
  expect(moderate.x).toBe(maximum.x);
  expect(moderate.width).toBe(vigorous.width);
  if (await page.evaluate(() => matchMedia("(min-width: 1024px)").matches)) {
    expect(maximum.width).toBeGreaterThan(moderate.width);
    expect(moderate.y).toBe(vigorous.y);
    expect(vigorous.x).toBeGreaterThan(moderate.x + moderate.width);
    expect(vigorous.x + vigorous.width).toBeCloseTo(maximum.x + maximum.width, 0);
  } else {
    expect(maximum.width).toBe(moderate.width);
    expect(vigorous.x).toBe(moderate.x);
    expect(vigorous.y).toBeGreaterThan(moderate.y + moderate.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  expect(await cards.evaluateAll(nodes => nodes.every(card =>
    card.scrollWidth <= card.clientWidth && card.scrollHeight <= card.clientHeight
  ))).toBe(true);
});

test("summary uses applicable observations and disclosure headers work independently", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('[name="aerobicIntensity"]').selectOption("mixed");
  await ensureWaistOpen(page);
  await page.getByLabel("Waist Circumference (cm)").fill("85");
  await setMedical(page,"yes");
  await submitSnapshot(page);
  const region = page.getByRole("region", { name: "Understanding Your Snapshot" });
  await expect(region.getByRole("listitem")).toHaveCount(2);
  await expect(region).toContainText("The intensity breakdown is needed for a more precise guideline comparison.");
  const methodology = page.getByRole("button", { name: "What do these results mean?" });
  const disclaimer = page.getByRole("button", { name: "Important Information & Health Disclaimer" });
  await methodology.press("Enter");
  await disclaimer.press("Space");
  await expect(methodology).toHaveAttribute("aria-expanded","true");
  await expect(disclaimer).toHaveAttribute("aria-expanded","true");
  await page.locator("#result-explanation-content").getByText("What this means", {exact:true}).click();
  await expect(methodology).toHaveAttribute("aria-expanded","true");
  await methodology.click();
  await expect(page.locator("#result-explanation-content")).toBeHidden();
  await expect(page.locator("#health-disclaimer-content")).toBeVisible();
  await region.getByRole("button", { name: "Refine activity information" }).click();
  await expect(page.locator("#transformation-detailed-moderate")).toBeFocused();
  await expect(page.locator("#transformation-detailed-moderate")).toHaveValue("");
  await expect(page.locator('input[name="weight"]')).toHaveValue("70");
});

async function openExport(page: Page, name: "Download My Snapshot" | "Share My Snapshot") {
  await page.getByRole("button", { name, exact: true }).click();
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function artifactPath(name: string) {
  await mkdir(EXPORT_ARTIFACTS, { recursive: true });
  return join(EXPORT_ARTIFACTS, name);
}

async function downloadedFile(page: Page, button: Locator, name: string) {
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const path = await artifactPath(name);
  await download.saveAs(path);
  expect(await download.failure()).toBeNull();
  return { bytes: await readFile(path), filename: download.suggestedFilename() };
}

function inspectPdf(bytes: Buffer) {
  expect(bytes.subarray(0, 8).toString()).toBe("%PDF-1.4");
  const source = bytes.toString("latin1");
  const start = Number(source.match(/startxref\n(\d+)\n%%EOF/)?.[1]);
  expect(source.slice(start, start + 4)).toBe("xref");
  for (const [index, entry] of [...source.slice(start).matchAll(/^(\d{10}) 00000 n /gm)].entries()) {
    expect(source.slice(Number(entry[1]))).toMatch(new RegExp(`^${index + 1} 0 obj`));
  }
  const text = [...source.matchAll(/<([0-9a-f]+)> Tj/g)].map(([, hex]) =>
    Buffer.from(hex, "hex").toString("latin1").replaceAll("\u0096", "–").replaceAll("\u0097", "—").replaceAll("\u0092", "’")
  ).join(" ");
  const metadata = source.match(/<< \/Title <.*?>>/)?.[0];
  expect(metadata).toMatch(/^<< \/Title <[a-f0-9]+> \/Author <[a-f0-9]+> >>$/);
  return { pages: Number(source.match(/\/Type \/Pages \/Count (\d+)/)?.[1]), text };
}

function inspectPng(bytes: Buffer) {
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080, 1080]);
  const chunks: string[] = [];
  for (let index = 8; index < bytes.length;) {
    const size = bytes.readUInt32BE(index);
    chunks.push(bytes.subarray(index + 4, index + 8).toString());
    index += size + 12;
  }
  expect(chunks.at(-1)).toBe("IEND");
  expect(chunks).not.toContain("tEXt");
  expect(chunks).not.toContain("zTXt");
  expect(chunks).not.toContain("iTXt");
  expect(chunks).not.toContain("eXIf");
}

async function distinctiveSnapshot(page: Page) {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('input[name="age"]').fill("47");
  await page.locator('input[name="height"]').fill("178.3");
  await page.locator('input[name="weight"]').fill("83.7");
  await ensureWaistOpen(page);
  await page.locator("#transformation-waist").fill("91.6");
  await setRestingHRInput(page, 63);
  await setActivityMode(page, "detailed");
  await page.locator("#transformation-detailed-moderate").fill("173");
  await page.locator("#transformation-detailed-vigorous").fill("31");
  await setMedical(page, "no");
  await submitSnapshot(page);
}

// Only the configured local origin, a static asset path, no query and no payload.
function localExportAsset(url: string, baseURL: string | undefined) {
  const origin = new URL(baseURL!).origin;
  return /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(origin) &&
    url.startsWith(origin + "/") && /^\/(?:logo\.jpeg|_next\/static\/[\w./-]+)$/.test(url.slice(origin.length));
}

test("export PDFs are real searchable files with independent raw opt-ins and no storage or network disclosure", async ({ page, baseURL }) => {
  await distinctiveSnapshot(page);
  const requests: { url: string; method: string; data: string | null }[] = [];
  const logs: string[] = [];
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method(), data: request.postData() }));
  page.on("console", (message) => logs.push(message.text()));
  const storage = () => page.evaluate(() => [JSON.stringify(sessionStorage), JSON.stringify(localStorage)]);
  const before = await storage();
  const dialog = await openExport(page, "Download My Snapshot");
  const preview = dialog.getByLabel("PDF content preview");
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(preview).toContainText("No personal results or inputs selected.");
  await dialog.screenshot({ path: await artifactPath("PDF-customization.png") });
  const button = dialog.getByRole("button", { name: "Download PDF" });
  const minimal = await downloadedFile(page, button, "Snapshot-minimal.pdf");
  expect(minimal.filename).toMatch(/^NutriSculpt-Fitness-Health-Snapshot-\d{4}-\d{2}-\d{2}\.pdf$/);
  const empty = inspectPdf(minimal.bytes);
  expect(empty.pages).toBe(1);
  expect(empty.text).not.toMatch(/83\.7|178\.3|91\.6|47 years|kcal\/day|kg\/m²/);
  await dialog.getByRole("button", { name: "Select all result sections" }).click();
  await expect(dialog.getByRole("group", { name: "Personal inputs (optional)" }).getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(preview).toContainText("26.3 kg/m²");
  await expect(preview).toContainText("235 moderate-equivalent min/week");
  await expect(preview.getByText("Selected fitness goal", { exact: true })).toHaveCount(1);
  await preview.screenshot({ path: await artifactPath("PDF-preview.png") });
  const full = inspectPdf((await downloadedFile(page, button, "Snapshot-selected-sections.pdf")).bytes);
  expect(full.pages).toBeGreaterThanOrEqual(2);
  expect(full.text).toContain("26.3 kg/m²");
  expect(full.text).toContain("235 moderate-equivalent min/week");
  expect(full.text).toContain("40–59% HRR");
  expect(full.text).toContain("89% HRR");
  expect(full.text).toContain("Protein 25%");
  expect(full.text).toContain("Population Adequate Intake reference");
  expect(full.text).toContain("Approximately 3.0 L/day");
  expect(full.text).toContain("Weight-based survey comparison");
  expect(full.text).toContain("35.5 mL/kg/day");
  expect(full.text).toContain("Do not add the figures together.");
  expect(full.text).toContain("3.7 L/day");
  expect(full.text).toContain("do not diagnose");
  expect(full.text.match(/Selected fitness goal/g)).toHaveLength(1);
  expect(full.text).toContain("https://pubmed.ncbi.nlm.nih.gov/11153730/");
  expect(full.text).not.toMatch(/83\.7 kg|178\.3 cm|91\.6 cm|47 years|\b63 bpm|Moderate: 173/);
  await dialog.getByRole("checkbox", { name: "Weight", exact: true }).check();
  await dialog.getByRole("checkbox", { name: "Detailed activity inputs" }).check();
  const raw = inspectPdf((await downloadedFile(page, button, "Snapshot-selected-inputs.pdf")).bytes).text;
  expect(raw).toContain("83.7 kg");
  expect(raw).toContain("Moderate: 173 min/week; vigorous: 31 min/week");
  expect(raw).not.toMatch(/178\.3 cm|91\.6 cm|47 years|\b63 bpm/);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Download My Snapshot" })).toBeFocused();
  expect(await storage()).toEqual(before);
  expect(page.url()).toMatch(/\/transformation$/);
  expect(requests.filter(({ url, method, data }) => !url.startsWith("blob:") &&
    (method !== "GET" || data || !localExportAsset(url, baseURL)))).toEqual([]);
  expect(logs.join(" ")).not.toMatch(/83\.7|178\.3|91\.6|moderate-equivalent/);
});

test("export PNG default is generic and the exact preview bytes download after opt-in", async ({ page, baseURL }) => {
  await distinctiveSnapshot(page);
  const requests: string[] = [];
  const storage = () => page.evaluate(() => [JSON.stringify(sessionStorage), JSON.stringify(localStorage)]);
  const before = await storage();
  page.on("request", (request) => { if (!request.url().startsWith("blob:")) requests.push(`${request.method()} ${request.url()} ${request.postData() || ""}`); });
  const dialog = await openExport(page, "Share My Snapshot");
  const image = dialog.getByRole("img", { name: /NutriSculpt Fitness/ });
  await expect(image).toHaveAttribute("alt", /Explore how body measurements/);
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(dialog.getByRole("checkbox", { name: /Resting heart rate|Age|Weight$|Detailed activity|Sex/ })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Native Share" })).toHaveCount(0);
  await expect(dialog).toContainText("A verified public assessment link is unavailable.");
  await expect(dialog.getByRole("button", { name: "Copy Link" })).toHaveCount(0);
  await expect(dialog.getByRole("link")).toHaveCount(0);
  await dialog.screenshot({ path: await artifactPath("PNG-customization.png") });
  const button = dialog.getByRole("button", { name: "Download Image" });
  const generic = await downloadedFile(page, button, "Snapshot-default.png");
  expect(generic.filename).toBe("NutriSculpt-Snapshot.png");
  inspectPng(generic.bytes);
  await dialog.getByRole("checkbox", { name: "Body Mass Index" }).check();
  await expect(image).toHaveAttribute("alt", /26.3 kg\/m².*screening/);
  await expect(image).not.toHaveAttribute("alt", /Max HR/);
  const single = await downloadedFile(page, button, "Snapshot-single.png");
  inspectPng(single.bytes);
  expect(single.bytes.equals(generic.bytes)).toBe(false);
  const previewBytes = () => image.evaluate(async (img: HTMLImageElement) =>
    Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer()))
  );
  expect(Buffer.from(await previewBytes()).equals(single.bytes)).toBe(true);
  await dialog.getByRole("checkbox", { name: "Estimated exercise intensity" }).check();
  await expect(dialog.getByRole("checkbox", { name: "Maintenance energy" })).toBeDisabled();
  await expect(image).toHaveAttribute("alt", /26\.3 kg\/m².*screening.*Max HR[\s\S]*Tanaka.*urgent care/);
  await expect(image).not.toHaveAttribute("alt", /83\.7|91\.6|HRR/);
  const selected = await downloadedFile(page, button, "Snapshot-selected.png");
  inspectPng(selected.bytes);
  expect(selected.bytes.equals(generic.bytes)).toBe(false);
  expect(Buffer.from(await previewBytes()).equals(selected.bytes)).toBe(true);
  await dialog.getByRole("checkbox", { name: "Estimated exercise intensity" }).uncheck();
  await dialog.getByRole("checkbox", { name: "Body Mass Index" }).uncheck();
  await expect(image).toHaveAttribute("alt", /Explore how body measurements/);
  expect(Buffer.from(await previewBytes()).equals(generic.bytes)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Share My Snapshot" })).toBeFocused();
  expect(await storage()).toEqual(before);
  expect(requests.filter((request) => !/^GET \S+ $/.test(request) || !localExportAsset(request.slice(4, -1), baseURL))).toEqual([]);
});

test("export discards a delayed opt-in after withdrawal and keeps encoding errors private", async ({ page }) => {
  await distinctiveSnapshot(page);
  const dialog = await openExport(page, "Share My Snapshot");
  const preview = dialog.getByRole("img");
  const download = dialog.getByRole("button", { name: "Download Image" });
  const bmi = dialog.getByRole("checkbox", { name: "Body Mass Index" });
  await expect(preview).toHaveAttribute("alt", /Explore how body measurements/);

  // Hold just the next detached logo's load event, independent of browser caching.
  await page.evaluate(() => {
    const OriginalImage = window.Image;
    window.Image = class extends OriginalImage {
      constructor() {
        super();
        window.Image = OriginalImage;
        this.addEventListener("load", event => {
          event.stopImmediatePropagation();
          Reflect.set(window, "releaseLogo", () => this.dispatchEvent(new Event("load")));
        }, { once: true });
      }
    };
  });
  await bmi.check();
  await page.waitForFunction(() => typeof Reflect.get(window, "releaseLogo") === "function");
  await expect(preview).toHaveCount(0);
  await expect(download).toBeDisabled();
  await bmi.uncheck();
  await expect(preview).toHaveAttribute("alt", /Explore how body measurements/);
  const neutralUrl = await preview.getAttribute("src");
  await page.evaluate(() => Reflect.get(window, "releaseLogo")());
  await expect(preview).toHaveAttribute("src", neutralUrl!);
  await expect(bmi).not.toBeChecked();

  // A canvas can return the empty data URL if it cannot serialize the image.
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function () {
      HTMLCanvasElement.prototype.toDataURL = encode;
      return "data:,";
    };
  });
  await bmi.check();
  await expect(dialog.getByRole("alert")).toContainText("could not be generated");
  await expect(preview).toHaveCount(0);
  await expect(download).toBeDisabled();
  await dialog.getByRole("button", { name: "Retry preview" }).click();
  await expect(preview).toHaveAttribute("alt", /26\.3 kg\/m².*screening/);
  await expect(download).toBeEnabled();
});

test("export handles native file capability, cancellation and failed image preview", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: ({ files }: ShareData) => files?.[0]?.type === "image/png" });
    Object.defineProperty(navigator, "share", { value: async (payload: ShareData) => {
      Object.assign(window, { snapshotShare: { keys: Object.keys(payload).sort(), name: payload.files?.[0].name, size: payload.files?.[0].size } });
      throw new DOMException("cancelled", "AbortError");
    } });
  });
  await distinctiveSnapshot(page);
  await page.route("**/logo.jpeg", (route) => route.abort());
  const dialog = await openExport(page, "Share My Snapshot");
  await expect(dialog.getByRole("alert")).toContainText("could not be generated");
  await expect(dialog.getByRole("button", { name: "Download Image" })).toBeDisabled();
  await page.unroute("**/logo.jpeg");
  await dialog.getByRole("button", { name: "Retry preview" }).click();
  const native = dialog.getByRole("button", { name: "Native Share" });
  await expect(native).toBeEnabled();
  await native.click();
  const payload = await page.evaluate(() => (window as Window & { snapshotShare?: { keys: string[]; name: string; size: number } }).snapshotShare);
  expect(payload).toMatchObject({ keys: ["files", "title"], name: "NutriSculpt-Snapshot.png" });
  expect(payload?.size).toBeGreaterThan(1000);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download Image" })).toBeEnabled();
});

test("export PDF recovers from a failed asset without downloading twice", async ({ page }) => {
  await distinctiveSnapshot(page);
  await page.route("**/logo.jpeg", (route) => route.abort());
  const dialog = await openExport(page, "Download My Snapshot");
  const button = dialog.getByRole("button", { name: "Download PDF" });
  let downloads = 0;
  page.on("download", () => { downloads += 1; });
  await button.click();
  await expect(dialog.getByRole("alert")).toContainText("PDF could not be generated");
  expect(downloads).toBe(0);
  await page.unroute("**/logo.jpeg");
  const file = await downloadedFile(page, button, "Snapshot-PDF-retry.pdf");
  await expect(dialog.getByRole("status")).toContainText("PDF download started.");
  expect(inspectPdf(file.bytes).pages).toBe(1);
  expect(downloads).toBe(1);
});

test("above-range detailed activity preserves the actual result and unsure goals lead to the service directory", async ({ page }) => {
  await page.goto("/transformation");
  await fillBase(page);
  await page.locator('select[name="primaryGoal"]').selectOption("unsure");
  await setActivityMode(page, "detailed");
  await page.locator("#transformation-detailed-moderate").fill("303");
  await page.locator("#transformation-detailed-vigorous").fill("11");
  await submitSnapshot(page);
  const activity = page.getByRole("region", { name: "Physical Activity" });
  await expect(activity).toContainText("325");
  await expect(activity).toContainText("Above the general adult aerobic activity reference");
  await expect(activity).toContainText("Reported activity extends beyond this scale.");
  const browseServices = page.getByRole("link", { name: "Explore Coaching Options" });
  await expect(browseServices).toHaveAttribute("href", "/?source=entry%3Asnapshot#services");
  await browseServices.click();
  await expect(page).toHaveURL("/?source=entry%3Asnapshot#services");
  await expect(page.getByRole("heading", { name: "Our Services", exact: true })).toBeVisible();
});

test("7D-4D disclosures and next-step cards use the available width in both themes", async ({ page }) => {
  await distinctiveSnapshot(page);
  const evidence = "test-results/7D-5A/layout";
  await mkdir(evidence, { recursive: true });
  const education = page.getByRole("button", { name: "What do these results mean?" });
  const disclaimer = page.getByRole("button", { name: "Important Information & Health Disclaimer" });
  await education.press("Enter");
  await expect(education).toBeFocused();
  await disclaimer.press("Space");
  await expect(disclaimer).toBeFocused();
  const educationPanel = page.getByRole("region", { name: "What do these results mean?" });
  const disclaimerPanel = page.getByRole("region", { name: "Important Information & Health Disclaimer" });
  const next = page.getByRole("region", { name: "Turn Your Insights Into Action" });
  await expect(educationPanel.getByRole("heading", { level: 3 })).toHaveText([
    "What this means", "Body Measurements", "Physical Activity", "Energy & Nutrition", "Exercise Intensity", "Using your Snapshot",
  ]);
  await expect(disclaimerPanel.getByRole("heading", { level: 3 })).toHaveText([
    "General applicability", "Medical considerations", "Exercise safety", "Individual requirements",
  ]);
  await expect(educationPanel.getByRole("link", { name: "NICE waist-to-height guidance" })).toHaveAttribute("href", /nice\.org\.uk/);
  const introHeading = educationPanel.getByRole("heading", { name: "What this means" });
  const textPosition = { x: 20, y: 9 };
  await introHeading.dblclick({ position: textPosition });
  expect(await page.evaluate(() => window.getSelection()?.toString())).toMatch(/\w+/);
  await introHeading.click({ position: textPosition });
  await expect(education).toHaveAttribute("aria-expanded", "true");
  await expect(disclaimer).toHaveAttribute("aria-expanded", "true");

  async function captureSection(section: Locator, filename: string) {
    await page.evaluate(() => window.scrollTo(0, 0));
    const clip = await section.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return { x: Math.floor(box.left), y: Math.floor(box.top + scrollY), width: Math.floor(box.width), height: Math.ceil(box.height) };
    });
    // Keep the fixed site header at the top of the document during the capture.
    await page.screenshot({ fullPage: true, clip, path: join(evidence, filename) });
  }

  const rows = [];
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") {
      await page.getByRole("button", { name: "Switch to dark mode" }).click();
      await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
    }
    for (const width of [1920, 1366, 768, 390, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const geometry = await page.evaluate(() => {
        const panelGeometry = (selector: string) => {
          const grid = document.querySelector(selector)!;
          const gridBox = grid.getBoundingClientRect();
          return {
            gridWidth: gridBox.width,
            columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
            cards: Array.from(grid.children).map((card) => {
              const box = card.getBoundingClientRect();
              return { left: box.left - gridBox.left, top: box.top - gridBox.top, width: box.width, height: box.height };
            }),
          };
        };
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          zoom: visualViewport?.scale,
          dark: Boolean(document.querySelector("#result-explanation-content")?.closest(".dark")),
          education: panelGeometry("#result-explanation-content [data-disclosure-grid]"),
          disclaimer: panelGeometry("#health-disclaimer-content [data-disclosure-grid]"),
          next: panelGeometry('section[aria-labelledby="snapshot-next"] [data-next-step-cards]'),
          actions: Array.from(document.querySelectorAll('section[aria-labelledby="snapshot-next"] article a')).map((link) => {
            const box = link.getBoundingClientRect();
            return { width: box.width, height: box.height, parentWidth: link.parentElement!.getBoundingClientRect().width, bottom: box.bottom };
          }),
        };
      });
      expect(geometry.dark).toBe(theme === "dark");
      expect(geometry.zoom).toBe(1);
      expect(geometry.overflow).toBe(0);
      const desktop = width >= 1024;
      for (const group of [geometry.education, geometry.disclaimer, geometry.next]) {
        expect(group.columns).toBe(desktop ? 2 : 1);
        expect(group.cards[0].width).toBeCloseTo(group.cards[1].width, 0);
        if (desktop) {
          expect(group.cards[1].top).toBe(group.cards[0].top);
          expect(group.cards[1].left + group.cards[1].width).toBeCloseTo(group.gridWidth, 0);
        } else {
          expect(group.cards[1].top).toBeGreaterThan(group.cards[0].top);
          expect(group.cards[0].width).toBeCloseTo(group.gridWidth, 0);
        }
      }
      for (const action of geometry.actions) {
        expect(action.width).toBeCloseTo(action.parentWidth, 0);
        expect(action.height).toBeGreaterThanOrEqual(44);
      }
      if (desktop) expect(geometry.actions[0].bottom).toBeCloseTo(geometry.actions[1].bottom, 0);
      rows.push({ theme, width, ...geometry });
      if (width === 1366 || width === 390) {
        await captureSection(educationPanel.locator(".."), `Education-${theme}-${width}.png`);
        await captureSection(disclaimerPanel.locator(".."), `Disclaimer-${theme}-${width}.png`);
        await captureSection(next, `Next-steps-${theme}-${width}.png`);
      }
    }
  }
  await writeFile(join(evidence, "After-geometry.json"), JSON.stringify(rows, null, 2));
  await disclaimer.press("Enter");
  await expect(disclaimerPanel).toBeHidden();
  await expect(educationPanel).toBeVisible();
  await expect(page.getByRole("region", { name: "Exercise Intensity", exact: true })).toContainText("Stop and seek urgent care");
});

test("7D-4D goal mapping and calculator referral carry only approved navigation context", async ({ page }) => {
  await page.goto("/transformation?source=calculator-bmi");
  await fillBase(page);
  await page.locator('input[name="weight"]').fill("83.7");
  await setMedical(page, "yes");
  const cases = [
    ["strength", "strength-fitness-performance", "Strength & Resistance Training"],
    ["health", "metabolic-bone-health", "Metabolic Health Exercise Support"],
    ["function", "pain-posture-movement", "Mobility & Postural Awareness"],
    ["athletic", "functional-fitness-life-stages", "Athletic Strength & Power"],
    ["independent", "fitness-education-independence", "Independent Workout Planning"],
  ];
  const region = page.getByRole("region", { name: "Turn Your Insights Into Action" });
  for (const [index, [goal, category, benefit]] of cases.entries()) {
    if (index) await page.getByRole("button", { name: "Adjust Inputs" }).click();
    await page.locator('select[name="primaryGoal"]').selectOption(goal);
    await submitSnapshot(page);
    const service = region.getByRole("article").first();
    await expect(service.getByRole("listitem")).toHaveCount(3);
    await expect(service.getByText(benefit, { exact: true })).toBeVisible();
    const serviceUrl = `/services/category/${category}?source=calculator-bmi&back=%2Ftransformation`;
    const expertUrl = `/expert-connect?category=${category}&goal=${goal}&source=calculator-bmi&back=%2Ftransformation`;
    await expect(service.getByRole("link", { name: "Explore This Service" })).toHaveAttribute("href", serviceUrl);
    await expect(region.getByRole("link", { name: "Connect to an Expert" })).toHaveAttribute("href", expertUrl);
    await expect(region.getByRole("link", { name: "Explore all NutriSculpt services" })).toHaveAttribute("href", "/?source=calculator-bmi#services");
  }
  await region.getByRole("link", { name: "Connect to an Expert" }).click();
  await expect(page).toHaveURL(/\/expert-connect\?/);
  const current = new URL(page.url());
  expect(Object.fromEntries(current.searchParams)).toEqual({
    category: "fitness-education-independence", goal: "independent", source: "calculator-bmi", back: "/transformation",
  });
  await expect(page.getByLabel("Interested Service Category")).toHaveValue("fitness-education-independence");
  await expect(page.getByText("Learn to train independently", { exact: true })).toBeVisible();
});

const exportEligibility = [
  { name: "pregnancy", stage: "pregnant", medical: "no", water: true, energy: false },
  { name: "breastfeeding", stage: "breastfeeding", medical: "no", water: true, energy: false },
  { name: "combined", stage: "both", medical: "no", water: false, energy: false },
  { name: "restricted", stage: "neither", medical: "yes", water: false, energy: true },
  { name: "unknown", stage: "", medical: "not_sure", water: false, energy: false, needsConfirmation: true },
  { name: "missing", stage: "", medical: "", water: false, energy: false, needsConfirmation: true },
  { name: "declined", stage: "prefer_not", medical: "no", water: false, energy: false, needsConfirmation: true },
  { name: "not-sure", stage: "not_sure", medical: "no", water: false, energy: false, needsConfirmation: true },
];

for (const scenario of exportEligibility) {
  test(`export eligibility excludes suppressed values and private answers: ${scenario.name}`, async ({ page }) => {
    await page.goto("/transformation");
    await fillBase(page, { includeHealth: false });
    await page.locator('input[name="gender"][value="female"]').check();
    if (scenario.stage) await setLifeStage(page, scenario.stage);
    if (scenario.medical) await setMedical(page, scenario.medical);
    if (scenario.name === "restricted") {
      await setRestingHRInput(page, 227);
      await cardHeader(page, "Resting Heart Rate").click();
      await page.getByRole("button", { name: /View My Fitness & Health Snapshot/ }).click();
      const resting = page.locator("#transformation-resting-hr");
      await expect(resting).toBeFocused();
      await expect(resting).toHaveAccessibleDescription(/30 to 120/);
      await resting.clear();
    }
    await submitSnapshot(page);
    const nutrition = page.getByRole("region", { name: "Energy & Nutrition" });
    if (scenario.energy) {
      await expect(nutrition).toContainText("kcal/day");
      await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toBeVisible();
    } else {
      await expect(nutrition).not.toContainText("kcal/day");
      await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toHaveCount(0);
    }
    if (scenario.needsConfirmation) await expect(nutrition).toContainText(NUTRITION_GUIDANCE);
    const dialog = await openExport(page, "Download My Snapshot");
    await expect(dialog.getByRole("checkbox", { name: "Resting heart rate" })).toHaveCount(0);
    await expect(dialog.getByRole("checkbox", { name: "Waist circumference" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Select all result sections" }).click();
    const file = await downloadedFile(page, dialog.getByRole("button", { name: "Download PDF" }), `Snapshot-${scenario.name}.pdf`);
    const { text } = inspectPdf(file.bytes);
    expect(text.includes("Population Adequate Intake reference")).toBe(scenario.water);
    expect(text.includes("Estimated Maintenance Energy")).toBe(scenario.energy);
    expect(text.includes("Example Macronutrient Distribution")).toBe(scenario.energy);
    expect(text.includes(NUTRITION_GUIDANCE)).toBe(Boolean(scenario.needsConfirmation));
    expect(text).not.toMatch(/pregnant|pregnancy|breastfeeding|medical fluid restriction|227 bpm|% HRR|Waist-to-Height Ratio \d/i);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    const share = await openExport(page, "Share My Snapshot");
    await expect(share.getByRole("checkbox", { name: "Hydration reference" })).toHaveCount(0);
    await expect(share.getByRole("checkbox", { name: "Maintenance energy", exact: true })).toHaveCount(scenario.energy ? 1 : 0);
    await expect(share.getByRole("checkbox", { name: "Macro distribution", exact: true })).toHaveCount(scenario.energy ? 1 : 0);
  });
}

for (const { stage, restriction } of [
  { stage: "pregnant", restriction: "no" },
  { stage: "breastfeeding", restriction: "no" },
  { stage: "neither", restriction: "yes" },
]) {
  test(`restoration requires fresh nutrition and hydration confirmation after ${stage} and restriction ${restriction}`, async ({ page }) => {
    await page.goto("/transformation");
    await fillBase(page);
    await page.locator('input[name="gender"][value="female"]').check();
    await setLifeStage(page, stage);
    await setMedical(page, restriction);
    await submitSnapshot(page);

    const nutrition = page.getByRole("region", { name: "Energy & Nutrition" });
    const selectedReport = async (name: string) => {
      const dialog = await openExport(page, "Download My Snapshot");
      await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
      await dialog.getByRole("checkbox", { name: "Energy & Nutrition" }).check();
      const file = await downloadedFile(page, dialog.getByRole("button", { name: "Download PDF" }), name);
      await dialog.getByRole("button", { name: "Cancel" }).click();
      return inspectPdf(file.bytes).text;
    };
    const stageRestricted = stage !== "neither";
    if (stageRestricted) await expect(nutrition.getByText(/kcal\/day/)).toHaveCount(0);
    await measurementButtons(page).imperial.click();
    await page.getByRole("button", { name: "Adjust Inputs" }).click();
    await ensureHydrationOpen(page);
    await expect(page.locator("#transformation-life-stage")).toHaveValue(stage);
    await expect(page.locator("#transformation-medical-restriction")).toHaveValue(restriction);
    await submitSnapshot(page);
    const before = await selectedReport(`Snapshot-${stage}-before-reload.pdf`);
    expect(before.includes("Estimated Maintenance Energy")).toBe(!stageRestricted);
    expect(before.includes("Population Adequate Intake reference")).toBe(restriction === "no");
    const stored = await page.evaluate((key) => sessionStorage.getItem(key), SESSION_KEY);
    expect(stored).not.toMatch(/hydrationLifeStage|medicalRestriction|pregnant|breastfeeding/);

    await page.reload();
    await expect(nutrition).toContainText("Additional details needed");
    await expect(nutrition).toContainText(NUTRITION_GUIDANCE);
    await expect(nutrition.getByText(/kcal\/day/)).toHaveCount(0);
    await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toHaveCount(0);
    await expect(nutrition.getByText("Population Adequate Intake reference")).toHaveCount(0);
    const after = await selectedReport(`Snapshot-${stage}-after-reload.pdf`);
    expect(after).toContain(NUTRITION_GUIDANCE);
    expect(after).not.toMatch(/Estimated Maintenance Energy|Example Macronutrient Distribution|kcal\/day|Population Adequate Intake reference|Weight-based survey comparison|pregnancy|breastfeeding|fluid restriction/i);
    const share = await openExport(page, "Share My Snapshot");
    await expect(share.getByRole("checkbox", { name: "Maintenance energy" })).toHaveCount(0);
    await expect(share.getByRole("checkbox", { name: "Macro distribution" })).toHaveCount(0);
    await share.getByRole("checkbox", { name: "Body Mass Index" }).check();
    const image = share.getByRole("img");
    await expect(image).toHaveAttribute("alt", /Body Mass Index/);
    await expect(image).not.toHaveAttribute("alt", /kcal\/day|Macronutrient/);
    const png = await downloadedFile(page, share.getByRole("button", { name: "Download Image" }), `Snapshot-${stage}-after-reload.png`);
    inspectPng(png.bytes);
    const preview = await image.evaluate(async (img: HTMLImageElement) =>
      Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer()))
    );
    expect(Buffer.from(preview).equals(png.bytes)).toBe(true);
    await share.getByRole("button", { name: "Cancel" }).click();
    await writeFile(await artifactPath(`restoration-${stage}.json`), JSON.stringify({
      maintenanceBeforeReload: before.includes("Estimated Maintenance Energy"),
      maintenanceAfterReloadOnScreen: (await nutrition.getByText(/kcal\/day/).count()) > 0,
      maintenanceAfterReloadInSelectedPdf: after.includes("Estimated Maintenance Energy"),
      macrosAfterReloadInSelectedPdf: after.includes("Example Macronutrient Distribution"),
      hydrationAfterReloadInSelectedPdf: after.includes("Population Adequate Intake reference"),
      downloadedPngMatchesPreview: Buffer.from(preview).equals(png.bytes),
    }, null, 2));

    await nutrition.getByRole("button", { name: "Confirm Nutrition Eligibility" }).click();
    const lifeStageInput = page.locator("#transformation-life-stage");
    await expect(lifeStageInput).toBeFocused();
    await expect(lifeStageInput).toHaveValue("");
    await expect(page.locator("#transformation-medical-restriction")).toHaveValue("");
    await setLifeStage(page, stage);
    await setMedical(page, restriction);
    await submitSnapshot(page);
    if (stageRestricted) {
      await expect(nutrition.getByText(/kcal\/day/)).toHaveCount(0);
      await page.getByRole("button", { name: "Adjust Inputs" }).click();
      await setLifeStage(page, "neither");
      await submitSnapshot(page);
    }
    await expect(nutrition).toContainText("kcal/day");
    await expect(nutrition.getByRole("img", { name: /Illustrative macronutrient proportions/ })).toBeVisible();
    if (restriction === "yes") await expect(nutrition).toContainText("Medical fluid restriction");
    const reconfirmed = await selectedReport(`Snapshot-${stage}-reconfirmed.pdf`);
    expect(reconfirmed).toContain("Estimated Maintenance Energy");
    expect(reconfirmed).toContain("Example Macronutrient Distribution");
  });
}

test("Adjust Inputs revokes a previously eligible nutrition preview and removes its export options", async ({ page }) => {
  await hydrateAndSubmit(page, { gender: "female", lifeStage: "neither", medical: "no" });
  let share = await openExport(page, "Share My Snapshot");
  await share.getByRole("checkbox", { name: "Maintenance energy" }).check();
  await share.getByRole("checkbox", { name: "Macro distribution" }).check();
  const image = share.getByRole("img");
  await expect(image).toHaveAttribute("alt", /kcal\/day.*Macronutrient/);
  const oldUrl = (await image.getAttribute("src"))!;
  expect(oldUrl).toMatch(/^blob:/);
  const before = await downloadedFile(page, share.getByRole("button", { name: "Download Image" }), "Snapshot-nutrition-before-edit.png");
  inspectPng(before.bytes);
  await share.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Adjust Inputs" }).click();
  await setLifeStage(page, "prefer_not");
  await submitSnapshot(page);
  const isPreviewAvailable = (url: string) => page.evaluate(async (uri) => {
    try { return (await fetch(uri)).ok; } catch { return false; }
  }, url);
  await expect.poll(() => isPreviewAvailable(oldUrl)).toBe(false);
  await expect(page.getByRole("region", { name: "Energy & Nutrition" })).toContainText(NUTRITION_GUIDANCE);
  share = await openExport(page, "Share My Snapshot");
  await expect(share.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(share.getByRole("checkbox", { name: /Maintenance energy|Macro distribution/ })).toHaveCount(0);
  await expect(share.getByRole("img")).toHaveAttribute("alt", /Explore how body measurements/);
  const after = await downloadedFile(page, share.getByRole("button", { name: "Download Image" }), "Snapshot-nutrition-after-edit.png");
  inspectPng(after.bytes);
  expect(after.bytes.equals(before.bytes)).toBe(false);
});

test("export cancel, adjust, unit changes, restoration and reset discard previous selections", async ({ page }) => {
  await distinctiveSnapshot(page);
  let downloads = 0;
  page.on("download", () => { downloads += 1; });
  const pdf = () => openExport(page, "Download My Snapshot");
  let dialog = await pdf();
  await expect(dialog.getByRole("heading", { level: 2 })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Select all result sections" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(7);
  await page.keyboard.press("Escape");
  expect(downloads).toBe(0);
  await measurementButtons(page).imperial.click();
  dialog = await pdf();
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: "Body Measurements" }).check();
  await dialog.getByRole("checkbox", { name: "Height", exact: true }).check();
  const imperial = inspectPdf((await downloadedFile(page, dialog.getByRole("button", { name: "Download PDF" }), "Snapshot-imperial.pdf")).bytes);
  expect(imperial.text).toMatch(/Imperial measurements.*\d\.\d lb.*5 ft \d.* in/);
  expect(imperial.text.split(/Page \d+ of \d+/).some((pageText) =>
    pageText.includes("CDC adult BMI categories") && pageText.includes("NICE NG246")
  )).toBe(true);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Adjust Inputs" }).click();
  await ensureRestingHROpen(page);
  await page.locator("#transformation-resting-hr").clear();
  await submitSnapshot(page);
  dialog = await pdf();
  await expect(dialog.getByRole("checkbox", { name: "Resting heart rate" })).toHaveCount(0);
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.reload();
  dialog = await pdf();
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.goto("/bmi");
  await page.goto("/transformation");
  dialog = await pdf();
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Start Over", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start Over", exact: true }).click();
  await expect(page.getByRole("button", { name: "Download My Snapshot" })).toHaveCount(0);
});

test("export responsive dialogs fit and stay scrollable in both themes at five widths", async ({ page }) => {
  await distinctiveSnapshot(page);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((mode) => document.documentElement.classList.toggle("dark", mode === "dark"), theme);
    for (const width of [1920, 1366, 768, 390, 375]) {
      await page.setViewportSize({ width, height: 800 });
      for (const name of ["Download My Snapshot", "Share My Snapshot"] as const) {
        const dialog = await openExport(page, name);
        const translation = await dialog.evaluate((node) => {
          const box = node.getBoundingClientRect();
          return { left: box.left, right: box.right, horizontal: node.scrollWidth - node.clientWidth, scrollable: node.scrollHeight > node.clientHeight };
        });
        expect(translation.left).toBeGreaterThanOrEqual(0);
        expect(translation.right).toBeLessThanOrEqual(width);
        expect(translation.horizontal).toBe(0);
        if (width <= 390) expect(translation.scrollable).toBe(true);
        if (name === "Share My Snapshot") {
          const image = dialog.getByRole("img");
          await expect(image).toBeVisible();
          await expect(image).toHaveAttribute("alt", /Explore how body measurements/);
          expect(await image.evaluate(async (node: HTMLImageElement) => {
            await node.decode();
            return [node.naturalWidth, node.naturalHeight];
          })).toEqual([1080, 1080]);
          await expect(dialog.getByRole("button", { name: "Download Image" })).toBeEnabled();
        }
        if (width === 375) await dialog.screenshot({ path: await artifactPath(`${name.startsWith("Download") ? "PDF" : "PNG"}-mobile-${theme}.png`) });
        await page.keyboard.press("Escape");
        await expect(page.getByRole("button", { name, exact: true })).toBeFocused();
      }
    }
  }
});
