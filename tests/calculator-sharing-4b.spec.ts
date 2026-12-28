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
  await expect(page.locator("html.dark")).toHaveCount(1);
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
  await page.getByLabel("Age", { exact: true }).fill("40");
  await page.getByLabel("Use known max heart rate").check();
  await page.getByLabel("Known Max Heart Rate (bpm)").fill("195");
  await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("63");
  await expect(page.getByRole("heading", { name: "Entered Maximum Heart Rate" })).toBeVisible();
  const heart = await openCalculatorShare(page);
  await expect(heart.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  expect(await renderedCalculatorText(heart)).not.toMatch(/195|63|reserve/i);
});

test("daily water sharing ignores a legacy workout link and invalidates pending neutral images", async ({ page }) => {
  await recordNativeShare(page);
  await page.goto("/water-intake?mode=exercise#recovery");
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.getByRole("radio", { name: "Neither" }).check();
  const weight = page.getByLabel("Body weight (kg)");
  await weight.fill("75");
  // With explicit eligibility and no sex selected, only the survey is available.
  await expect(page.getByText("Approximately 2.7 L/day", { exact: true })).toBeVisible();
  const checkNeutral = async (dialog: Locator, eligible = false) => {
    const choice = dialog.getByRole("radio", { name: "Include my results" });
    await expect(choice).toBeEnabled({ enabled: eligible });
    await expect(choice).not.toBeChecked();
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await expect(calculatorImage(dialog)).toHaveAttribute("alt", /Daily Water Reference/);
    expect(await renderedCalculatorText(dialog)).not.toMatch(/workout|2\.7|2\.6|1\.25|67\.5|84\.38|101\.25|\b75\b|\b74\b|500|\b60\b|sweat|deficit|short recovery|moderate|1\.33%|fl oz/i);
  };
  let dialog = await openCalculatorShare(page);
  await checkNeutral(dialog, true);
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Weight-based comparison: 2\.7 L\/day/);
  await closeCalculatorShare(dialog);
  await weight.fill("0");
  dialog = await openCalculatorShare(page);
  await checkNeutral(dialog);
  const previous = await calculatorImage(dialog).getAttribute("src");
  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await updateBackgroundInput(weight, "74");
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(1);
  await expect(calculatorImage(dialog)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Share image" })).toHaveCount(0);

  // The decimal error must invalidate even a pending neutral export.
  await updateBackgroundInput(weight, "7.5");
  await checkNeutral(dialog);
  const current = await calculatorImage(dialog).getAttribute("src");
  expect(current).not.toBe(previous);
  await page.evaluate(() => { window.calculatorCanvasEvidence.delayed.shift()!(); });
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.completedDelays)).toBe(1);
  await expect(calculatorImage(dialog)).toHaveAttribute("src", current!);
  expect(await page.evaluate(old => window.calculatorCanvasEvidence.revoked.includes(old!), previous)).toBe(true);
  const digest = await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
  await dialog.getByRole("button", { name: "Share image" }).click();
  await expect.poll(() => page.evaluate(() => window.calculatorNativeEvidence)).toEqual([
    { digest, name: "nutrisculpt-water-intake.png", type: "image/png", active: true, keys: ["files"] },
  ]);
  await closeCalculatorShare(dialog);
  await expect(page.locator("[data-result-value], [data-chart=water]")).toHaveCount(0);
  await checkNeutral(await openCalculatorShare(page));
});

test("R1-C2 heart-rate images identify each prediction without disclosing private inputs", async ({ page }) => {
  await page.goto("/heart-rate");
  await page.getByLabel("Age", { exact: true }).fill("32");
  await page.locator('input[name="sex"][value="female"]').check();
  await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("60");
  for (const [method, name, bpm] of [["tanaka", "Tanaka", "186"], ["standard", "Traditional", "188"], ["gulati", "Gulati", "178"]]) {
    await page.locator("#prediction-method").selectOption(method);
    const dialog = await openCalculatorShare(page);
    await expect(dialog.getByRole("radio", { name: "Include my results" })).not.toBeChecked();
    const preview = await selectCalculatorResults(dialog);
    await expect(preview).toHaveAttribute("alt", new RegExp("Predicted maximum heart rate: " + bpm + " bpm.*" + name));
    await dialog.getByRole("checkbox", { name: "Include percentage-of-maximum zones" }).check();
    await expect(preview).toHaveAttribute("alt", /Moderate/);
    const drawn = await renderedCalculatorText(dialog);
    expect(drawn).toContain(name);
    expect(drawn).not.toMatch(/resting|HRR|reserve|female|32 years|60 bpm/i);
    if (method === "tanaka") {
      await expect(preview).toHaveAttribute("alt", /121–139 bpm.*141–178 bpm/);
      await downloadCalculatorPreview(page, dialog, "nutrisculpt-heart-rate.png");
    }
    await closeCalculatorShare(dialog);
  }
});

test("R1-C2 revokes a pending personal energy preview when the measurements become invalid", async ({ page }) => {
  await page.goto("/calories");
  await page.getByLabel("Age", { exact: true }).fill("65");
  await page.getByLabel("Weight (kg)").fill("45");
  const height = page.getByLabel("Height(cm)");
  await height.fill("150");
  await page.locator('input[name="gender"][value="female"]').check();
  await page.locator("#nutrition-stage").selectOption("neither");
  await page.locator("#calories-activity").selectOption("inactive");
  const dialog = await openCalculatorShare(page);
  const consent = dialog.getByRole("radio", { name: "Include my results" });
  await expect(calculatorImage(dialog)).toBeVisible();
  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await consent.check();
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(1);
  await updateBackgroundInput(height, "1.6");
  await expect(consent).not.toBeChecked();
  await expect(consent).toBeDisabled();
  await expect(calculatorImage(dialog)).toBeVisible();
  const neutral = await calculatorImage(dialog).getAttribute("src");
  await page.evaluate(() => { window.calculatorCanvasEvidence.delayed.shift()!(); });
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.completedDelays)).toBe(1);
  await expect(calculatorImage(dialog)).toHaveAttribute("src", neutral!);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/1514|902|1014/);
  await updateBackgroundInput(height, "150");
  await expect(consent).toBeEnabled();
  await expect(consent).not.toBeChecked();
  await expect(await selectCalculatorResults(dialog)).toHaveAttribute("alt", /Maintenance EER: 1514 kcal\/day/);
});

test("92 kg exports 3.3 L with an optional independent population reference", async ({ page }) => {
  await page.goto("/water-intake");
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.getByRole("radio", { name: /^male$/i }).check();
  await page.getByLabel("Body weight (kg)").fill("92");
  await expect(page.getByText("Approximately 3.3 L/day", { exact: true })).toBeVisible();
  const dialog = await openCalculatorShare(page);
  const image = await selectCalculatorResults(dialog);
  await expect(image).toHaveAttribute("alt", /Weight-based comparison: 3\.3 L\/day/);
  expect(await renderedCalculatorText(dialog)).toContain("3.3");
  expect(await renderedCalculatorText(dialog)).not.toMatch(/3\.7|3\.266|\b92\b|male/i);
  await dialog.getByRole("checkbox", { name: "Include the population reference" }).check();
  await expect(image).toHaveAttribute("alt", /3\.3 L\/day.*Population reference: 3\.7 L\/day/);
  expect(await renderedCalculatorText(dialog)).toMatch(/3\.3[\s\S]*Population reference[\s\S]*3\.7/);
  await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
});

test("daily water invalidation revokes consent and ignores a pending personal PNG", async ({ page }) => {
  await recordNativeShare(page);
  await page.goto("/water-intake");
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.getByRole("radio", { name: /^male$/i }).check();
  const weight = page.getByLabel("Body weight (kg)");
  await weight.fill("70");
  await expect(page.getByText(/observed total water intake in an Australian adult survey/)).toBeVisible();
  const dialog = await openCalculatorShare(page);
  const personal = await selectCalculatorResults(dialog);
  await expect(personal).toHaveAttribute("alt", /Weight-based comparison: 2\.5 L\/day/);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/3\.7|35\.5|\b70\b|male|2\.485/i);
  const oldUrl = await personal.getAttribute("src");
  const consent = dialog.getByRole("radio", { name: "Include my results" });
  await updateBackgroundInput(weight, "-1");
  await expect(consent).not.toBeChecked();
  await expect(consent).toBeDisabled();
  await expect(calculatorImage(dialog)).toBeVisible();
  expect(await page.evaluate(old => window.calculatorCanvasEvidence.revoked.includes(old!), oldUrl)).toBe(true);
  await updateBackgroundInput(weight, "70");
  await expect(consent).toBeEnabled();
  await expect(consent).not.toBeChecked();
  await expect(calculatorImage(dialog)).toBeVisible();

  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await consent.check();
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(1);
  await expect(calculatorImage(dialog)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Share image" })).toHaveCount(0);
  await updateBackgroundInput(weight, "7.5");
  await expect(consent).toBeDisabled();
  await expect(consent).not.toBeChecked();
  const neutral = await calculatorImage(dialog).getAttribute("src");
  const count = await page.evaluate(() => Object.keys(window.calculatorCanvasEvidence.images).length);
  await page.evaluate(() => { window.calculatorCanvasEvidence.delayed.shift()!(); });
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.completedDelays)).toBe(1);
  await expect(calculatorImage(dialog)).toHaveAttribute("src", neutral!);
  expect(await page.evaluate(() => Object.keys(window.calculatorCanvasEvidence.images).length)).toBe(count);
  expect(await renderedCalculatorText(dialog)).not.toMatch(/2\.485|2\.5|7\.5|70|3\.7|L\/day/);
  const digest = await downloadCalculatorPreview(page, dialog, "nutrisculpt-water-intake.png");
  await dialog.getByRole("button", { name: "Share image" }).click();
  await expect.poll(() => page.evaluate(() => window.calculatorNativeEvidence.map(item => item.digest))).toEqual([digest]);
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
