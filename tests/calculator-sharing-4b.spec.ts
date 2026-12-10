import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  calculatorImage, calculatorShareButton, closeCalculatorShare, downloadCalculatorPreview,
  openCalculatorShare, recordCalculatorCanvas, renderedCalculatorText, selectCalculatorResults,
} from "./fixtures/calculator-sharing";

async function bmiInputs(page: Page) {
  await page.getByLabel("Weight (kg)").fill("70");
  await page.getByLabel("Height (cm)").fill("175");
  await page.getByLabel("I am 20 years of age or older.").check();
}

async function updateBackgroundInput(field: Locator, value: string) {
  await field.evaluate((element: HTMLInputElement, next) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, next);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

test.beforeEach(async ({ page }) => {
  await recordCalculatorCanvas(page);
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
});

async function recordNativeShare(page: Page) {
  await page.addInitScript(() => {
    window.calculatorNativeEvidence = [];
    Object.defineProperty(navigator, "canShare", {
      value: ({ files }: ShareData) => files?.length === 1 && files[0].type === "image/png" && files[0].size > 1000,
      configurable: true,
    });
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        const active = navigator.userActivation.isActive;
        const file = data.files![0];
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
        window.calculatorNativeEvidence.push({
          digest: Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join(""),
          name: file.name, type: file.type, active, keys: Object.keys(data),
        });
      },
      configurable: true,
    });
  });
}

test("native share uses the exact preview file in a user gesture and carries no text or URL", async ({ page }) => {
  await recordNativeShare(page);
  await page.goto("/bmi");
  await bmiInputs(page);
  const dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  const digest = await downloadCalculatorPreview(page, dialog, "nutrisculpt-bmi.png");
  await dialog.getByRole("button", { name: "Share image" }).click();
  await expect.poll(() => page.evaluate(() => window.calculatorNativeEvidence)).toEqual([
    { digest, name: "nutrisculpt-bmi.png", type: "image/png", active: true, keys: ["files"] },
  ]);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Copy calculator link" })).toHaveCount(0);
});

test("1RM custom exercise name opt-in uses the same preview, download and native PNG", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await recordNativeShare(page);
  const capture = process.env.NUTRISCULPT_STAGE4C1_EVIDENCE === "1" && !isMobile;
  const captureExports = process.env.NUTRISCULPT_STAGE4C2_EVIDENCE === "1" && !isMobile;
  if (capture) await page.setViewportSize({ width: 1280, height: 840 });
  await page.goto("/one-rm");
  await page.getByLabel(/Exercise \(optional\)/).selectOption("Other");
  await page.getByLabel("Exercise Name").fill(" Chest Press ");
  await page.getByLabel("Weight (kg)").fill("100");
  await page.getByLabel("Reps Performed").fill("5");
  const storageBefore = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));

  const dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/Chest Press|112\.5/);

  const preview = await selectCalculatorResults(dialog);
  const option = dialog.getByRole("checkbox", { name: "Include the exercise name — Chest Press", exact: true });
  await expect(option).not.toBeChecked();
  await expect(option).toHaveAccessibleDescription("Your entered exercise name will appear in the shared image.");
  await expect(preview).toHaveAttribute("alt", /Estimated one-rep maximum: 112\.5 kg.*100% 112\.5 kg/);
  await expect(preview).not.toHaveAttribute("alt", /Chest Press|5 reps|\b100 kg\b|Other/);
  const withheld = await renderedCalculatorText(dialog);
  expect(withheld).not.toMatch(/Chest Press|5 reps|\b100 kg\b|Other|Brzycki estimate|Estimated one-rep maximum/i);
  expect(withheld).toMatch(/112\.5\nkg\nIllustrative load equivalents[\s\S]*67\.5 kg\nEstimated using the Brzycki equation\./);
  const unnamed = await downloadCalculatorPreview(page, dialog, "nutrisculpt-one-rm.png",
    captureExports ? "test-results/stage-4c-2/chest-press-name-withheld.png" : undefined);
  const nativeShare = dialog.getByRole("button", { name: "Share image" });
  const nativeFile = { name: "nutrisculpt-one-rm.png", type: "image/png", active: true, keys: ["files"] };
  await nativeShare.click();
  await expect.poll(() => page.evaluate(() => window.calculatorNativeEvidence)).toEqual([
    { ...nativeFile, digest: unnamed },
  ]);

  await option.check();
  await expect(preview).toHaveAttribute("alt", /Exercise: Chest Press\. Estimated one-rep maximum: 112\.5 kg.*100% 112\.5 kg.*Estimated using the Brzycki equation\./);
  const shown = await renderedCalculatorText(dialog);
  expect(shown).toMatch(/Chest Press\n112\.5\nkg\nIllustrative load equivalents\n100%\n112\.5 kg\n90%\n101\.3 kg\n80%\n90 kg\n70%\n78\.8 kg\n60%\n67\.5 kg\nEstimated using the Brzycki equation\./);
  expect(shown).not.toMatch(/Exercise ·|Brzycki estimate|5 reps|\b100 kg\b|Other/);
  const digest = await downloadCalculatorPreview(page, dialog, "nutrisculpt-one-rm.png",
    captureExports ? "test-results/stage-4c-2/chest-press-name-included.png" : undefined);
  expect(digest).not.toBe(unnamed);
  const chunkTypes = await preview.evaluate(async (image: HTMLImageElement) => {
    const view = new DataView(await (await fetch(image.currentSrc)).arrayBuffer());
    const types = [];
    for (let offset = 8; offset + 12 <= view.byteLength; offset += view.getUint32(offset) + 12) {
      types.push(String.fromCharCode(...new Uint8Array(view.buffer, offset + 4, 4)));
    }
    return types;
  });
  expect(chunkTypes.at(-1)).toBe("IEND");
  expect(chunkTypes).not.toContain("eXIf");
  expect(chunkTypes.filter((type) => ["tEXt", "zTXt", "iTXt"].includes(type))).toEqual([]);
  await nativeShare.click();
  await expect.poll(() => page.evaluate(() => window.calculatorNativeEvidence)).toEqual([
    { ...nativeFile, digest: unnamed },
    { ...nativeFile, digest },
  ]);
  if (capture) await dialog.screenshot({ path: "test-results/stage-4c-1/chest-press-sharing-dialog.png", scale: "css" });
  expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(storageBefore);
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/one-rm");

  await closeCalculatorShare(dialog);
  await page.getByLabel(/Exercise \(optional\)/).selectOption("");
  const noExercise = await openCalculatorShare(page);
  await selectCalculatorResults(noExercise);
  await expect(noExercise.getByRole("checkbox")).toHaveCount(0);
  expect(await downloadCalculatorPreview(page, noExercise, "nutrisculpt-one-rm.png")).toBe(unnamed);
});

test("1RM name consent resets and a delayed named image cannot replace the current preview", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/one-rm");
  const exercise = page.getByLabel(/Exercise \(optional\)/);
  await exercise.selectOption("Other");
  const custom = page.getByLabel("Exercise Name", { exact: true });
  await custom.fill("Chest Press");
  const weight = page.getByLabel("Weight (kg)");
  await weight.fill("100");
  await page.getByLabel("Reps Performed").fill("5");
  let dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  const chest = dialog.getByRole("checkbox", { name: "Include the exercise name — Chest Press", exact: true });
  await chest.check();
  await expect(calculatorImage(dialog)).toHaveAttribute("alt", /Chest Press/);
  const previous = await calculatorImage(dialog).getAttribute("src");

  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await chest.uncheck();
  await expect(calculatorImage(dialog)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(1);
  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await chest.check();
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(2);

  await updateBackgroundInput(custom, "T-Bar Row");
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  const neutral = await calculatorImage(dialog).getAttribute("src");
  const published = await page.evaluate(() => Object.keys(window.calculatorCanvasEvidence.images).length);
  await page.evaluate(() => { window.calculatorCanvasEvidence.delayed.splice(0).forEach((complete) => complete()); });
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.completedDelays)).toBe(2);
  await expect(calculatorImage(dialog)).toHaveAttribute("src", neutral!);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/Chest Press|T-Bar Row/);
  expect(await page.evaluate(() => Object.keys(window.calculatorCanvasEvidence.images).length)).toBe(published);
  expect(await page.evaluate((old) => window.calculatorCanvasEvidence.revoked.includes(old!), previous)).toBe(true);

  await selectCalculatorResults(dialog);
  const row = dialog.getByRole("checkbox", { name: "Include the exercise name — T-Bar Row", exact: true });
  await expect(row).not.toBeChecked();
  await row.check();
  expect(await renderedCalculatorText(dialog)).toMatch(/T-Bar Row\n112\.5\nkg/);

  await exercise.evaluate((element: HTMLSelectElement) => {
    element.value = "Squat";
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await selectCalculatorResults(dialog);
  const squat = dialog.getByRole("checkbox", { name: "Include the exercise name", exact: true });
  await expect(squat).not.toBeChecked();
  await squat.check();
  expect(await renderedCalculatorText(dialog)).toMatch(/Squat\n112\.5\nkg/);
  await updateBackgroundInput(weight, "120");
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Estimated one-rep maximum: 135 kg/);
  await expect(squat).not.toBeChecked();
  await squat.check();
  await expect(calculatorImage(dialog)).toHaveAttribute("alt", /Exercise: Squat\./);

  await closeCalculatorShare(dialog);
  dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await selectCalculatorResults(dialog);
  await expect(squat).not.toBeChecked();
  await closeCalculatorShare(dialog);
  await exercise.selectOption("Other");
  await expect(custom).toHaveValue("");
});

test("native cancellation is silent and rejection leaves the same image available for download", async ({ page }) => {
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", {
      value: async () => { throw new DOMException("Synthetic native response", attempts++ === 0 ? "AbortError" : "NotAllowedError"); },
      configurable: true,
    });
  });
  await page.goto("/bmi");
  const dialog = await openCalculatorShare(page);
  const native = dialog.getByRole("button", { name: "Share image" });
  const observedDownloads: string[] = [];
  page.on("download", (file) => observedDownloads.push(file.suggestedFilename()));
  const before = await calculatorImage(dialog).getAttribute("src");
  await native.click();
  await expect(native).toBeEnabled();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  expect(observedDownloads).toEqual([]);
  await native.click();
  await expect(dialog.getByRole("alert")).toContainText("Download the image");
  await expect(calculatorImage(dialog)).toHaveAttribute("src", before!);
  expect(observedDownloads).toEqual([]);
  await downloadCalculatorPreview(page, dialog);
});

for (const support of ["unavailable", "file unsupported"]) {
  test(`${support} native sharing offers the real download and manual sharing`, async ({ page }) => {
    await page.addInitScript((mode) => {
      Object.defineProperty(navigator, "share", {
        value: mode === "unavailable" ? undefined : async () => { throw new Error("Unexpected share"); },
        configurable: true,
      });
      Object.defineProperty(navigator, "canShare", { value: () => false, configurable: true });
    }, support);
    await page.goto("/calories");
    const dialog = await openCalculatorShare(page);
    await expect(calculatorImage(dialog)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Share image" })).toHaveCount(0);
    await expect(dialog.getByText(/attach it in Instagram, Snapchat, WhatsApp/)).toBeVisible();
    await expect(dialog.getByText(/public calculator link is unavailable/)).toBeVisible();
    await downloadCalculatorPreview(page, dialog, "nutrisculpt-calories.png");
  });
}

test("withdrawing disclosure immediately removes the private image and ignores an older, delayed PNG", async ({ page }) => {
  await page.goto("/bmi");
  await bmiInputs(page);
  const dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  const personal = await calculatorImage(dialog).getAttribute("src");
  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await dialog.getByRole("radio", { name: /Share calculator/ }).check();
  await expect(calculatorImage(dialog)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeDisabled();
  await expect(dialog.getByRole("status")).toContainText(/Preparing image preview/);
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(1);

  // The next neutral artifact completes first, while an intervening personal encode is still pending.
  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await dialog.getByRole("radio", { name: "Include my results" }).check();
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(2);
  await dialog.getByRole("radio", { name: /Share calculator/ }).check();
  const neutral = await calculatorImage(dialog).getAttribute("src");
  const urlCount = await page.evaluate(() => Object.keys(window.calculatorCanvasEvidence.images).length);
  await page.evaluate(() => { window.calculatorCanvasEvidence.delayed.splice(0).forEach((complete) => complete()); });
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.completedDelays)).toBe(2);
  await expect(calculatorImage(dialog)).toHaveAttribute("src", neutral!);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/22\.9|Healthy Weight/);
  expect(await page.evaluate(() => Object.keys(window.calculatorCanvasEvidence.images).length)).toBe(urlCount);
  expect(await page.evaluate((old) => window.calculatorCanvasEvidence.revoked.includes(old!), personal)).toBe(true);
  await downloadCalculatorPreview(page, dialog);
});

test("a replacement result, unit switch, unavailable result and reopen each reset disclosure", async ({ page }) => {
  await page.goto("/bmi");
  await bmiInputs(page);
  let dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  await updateBackgroundInput(page.getByLabel("Weight (kg)"), "80");
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /26\.1 kg\/m²/);
  await page.locator("main button").filter({ hasText: /Imperial/ }).first().evaluate((button: HTMLElement) => button.click());
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await selectCalculatorResults(dialog);
  await updateBackgroundInput(page.getByLabel("Weight (lb)"), "");
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await closeCalculatorShare(dialog);
  await page.getByLabel("Weight (lb)").fill("155");
  dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeEnabled();
  await closeCalculatorShare(dialog);

  await page.goto("/heart-rate");
  await page.getByLabel("Age", { exact: true }).fill("40");
  const heart = await openCalculatorShare(page);
  await expect(heart.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  expect(await renderedCalculatorText(heart)).not.toMatch(/180|26\.1/);
});

test("generation failure hides the previous image and retries the current selection", async ({ page }) => {
  await page.goto("/bmi");
  await bmiInputs(page);
  const dialog = await openCalculatorShare(page);
  await expect(calculatorImage(dialog)).toBeVisible();
  await page.evaluate(() => { window.calculatorCanvasEvidence.failNext = true; });
  await dialog.getByRole("radio", { name: "Include my results" }).check();
  await expect(dialog.getByRole("alert")).toContainText("could not be prepared");
  await expect(calculatorImage(dialog)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Try again" }).click();
  // Chromium can defer canvas encoding until an idle interval after a failed encode.
  await expect(calculatorImage(dialog)).toHaveAttribute("alt", /22\.9 kg\/m²/, { timeout: 12000 });
  await downloadCalculatorPreview(page, dialog);
});

test("the dialog scrolls internally and restores focus at short height with larger text", async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 320 : 390, height: 480 });
  await page.goto("/bmi");
  if (isMobile) await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await bmiInputs(page);
  await page.addStyleTag({ content: "html { font-size: 150%; }" });
  const trigger = calculatorShareButton(page);
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: /Share Body Mass Index/ });
  const close = dialog.getByRole("button", { name: "Close share dialog" });
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeFocused();
  await page.getByLabel("Weight (kg)").evaluate((input: HTMLElement) => input.focus());
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeFocused();
  expect(await dialog.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await dialog.getByRole("button", { name: "Download image" }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeInViewport();
  expect(await dialog.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("one repetition and an entered max remain available on screen but neutral-only in images", async ({ page }) => {
  await page.goto("/one-rm");
  await page.getByLabel(/Exercise \(optional\)/).selectOption("Other");
  await page.getByLabel("Exercise Name").fill("Chest Press");
  await page.getByLabel("Weight (kg)").fill("87");
  await page.getByLabel("Reps Performed").fill("1");
  await expect(page.getByText("Recorded load for 1 repetition", { exact: false }).first()).toBeVisible();
  const strength = await openCalculatorShare(page);
  await expect(strength.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  await expect(strength.getByRole("checkbox")).toHaveCount(0);
  expect(await renderedCalculatorText(strength)).not.toMatch(/\b87\b|Chest Press/);
  await closeCalculatorShare(strength);

  await page.goto("/heart-rate");
  await page.getByLabel("Use known max heart rate").check();
  await page.getByLabel("Known Max Heart Rate (bpm)").fill("195");
  await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("63");
  await expect(page.getByRole("heading", { name: "Entered Maximum Heart Rate" })).toBeVisible();
  const heart = await openCalculatorShare(page);
  await expect(heart.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  expect(await renderedCalculatorText(heart)).not.toMatch(/195|63|reserve/i);
});

test("exercise hydration shares short recovery only after opt-in and preserves a true zero deficit", async ({ page, isMobile }) => {
  await page.goto("/water-intake");
  await page.getByRole("button", { name: /Exercise Hydration & Recovery/ }).click();
  await page.getByLabel("Pre-exercise weight (kg)").fill("75");
  await page.getByLabel("Post-exercise weight (kg)").fill("74");
  await page.getByLabel("Exercise duration (minutes)").fill("60");
  await page.getByLabel("Fluid consumed during exercise (mL)").fill("500");
  await page.getByLabel("Urine passed during exercise (mL)").fill("0");

  let dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Remaining estimated fluid deficit: 1 L/);
  await expect(dialog.getByRole("checkbox", { name: /short-window/ })).toHaveCount(0);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/1\.25|\b75\b|\b74\b|500|\b60\b|Sweat/i);
  await closeCalculatorShare(dialog);

  await page.locator('input[name="recoveryWindow"][value="short"]').check();
  await expect(page.getByRole("heading", { name: /Conditional Rapid-Rehydration Reference/ })).toBeVisible();
  dialog = await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  const recovery = dialog.getByRole("checkbox", { name: /short-window/ });
  await expect(recovery).not.toBeChecked();
  expect(await renderedCalculatorText(dialog)).not.toContain("1.25");
  await recovery.check();
  await expect.poll(() => renderedCalculatorText(dialog)).toMatch(/Short recovery only[\s\S]*1\.25–1\.5 L/);
  const path = !isMobile && process.env.NUTRISCULPT_STAGE4B_EVIDENCE === "1"
    ? "test-results/stage-4b/exercise-hydration-result.png" : undefined;
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png", path);
  await closeCalculatorShare(dialog);

  await page.getByLabel("Post-exercise weight (kg)").fill("75");
  dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Remaining estimated fluid deficit: 0 L/);
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/Short recovery only|Sweat/);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
});

test("life-stage water exports show only the total-water reference and respect medical restrictions", async ({ page }) => {
  await page.goto("/water-intake");
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.locator('input[name="gender"][value="female"]').check();
  await page.getByRole("radio", { name: "Pregnant", exact: true }).check();
  let dialog = await openCalculatorShare(page);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /3\.0 L\/day.*food and beverages/i);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/pregnan|female|breastfeed|life.stage/i);
  await closeCalculatorShare(dialog);
  await page.getByLabel("Heart Disease").check();
  dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  expect(await renderedCalculatorText(dialog)).not.toMatch(/\b3\.0\b|heart disease/i);
});
