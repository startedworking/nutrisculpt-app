import { expect, test, type Page } from "@playwright/test";
import {
  calculatorImage, closeCalculatorShare, openCalculatorShare,
  recordCalculatorCanvas, waitForCalculatorPreview,
} from "./fixtures/calculator-sharing";

// Inspect the real server response before any Next.js bundle can initialize.
async function holdStartup(page: Page, path: string, inspect: () => Promise<void>) {
  let resume!: () => void;
  const held = new Promise<void>(resolve => { resume = resolve; });
  await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async route => {
    await held;
    await route.continue();
  });
  try {
    await page.goto(path, { waitUntil: "commit" });
    await page.locator("footer").first().waitFor({ state: "attached" });
    await inspect();
  } finally {
    resume();
  }
  await page.waitForLoadState("load");
  await page.waitForFunction(() => !!document.documentElement.style.getPropertyValue("--site-header-height"));
}

for (const path of ["/expert-connect", "/transformation"]) {
  test(`${path} starts in the saved theme and keeps the footer below the loading view`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.name));
    page.on("console", message => {
      if (/hydration|hydrating|#418|#423/i.test(message.text())) errors.push("hydration");
    });
    await page.route("**/api/expert-connect*", route => route.fulfill({ json: { snapshotAttachments: false } }));
    await page.addInitScript(() => localStorage.setItem("darkMode", "true"));
    const footer = page.locator("footer").first();
    await holdStartup(page, path, async () => {
      await expect(page.locator(".dark main")).toBeVisible();
      await expect(page.locator('header [data-icon="sun"]')).toBeVisible();
      await expect(page.locator('header [data-icon="moon"]')).toBeHidden();
      await expect(page.getByRole("main").getByRole("status")).toContainText("Loading");
      await expect(footer).not.toBeInViewport();
    });
    await expect(page.locator("main form")).toBeVisible();
    await expect(page.getByLabel("Switch to light mode")).toBeVisible();
    await expect(footer).not.toBeInViewport();
    expect(errors).toEqual([]);
  });
}

for (const path of ["/calories", "/macros", "/ideal-weight"]) {
  test(`${path} keeps its heading and inputs opaque throughout startup`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await holdStartup(page, path, async () => {
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page.locator("main input").first()).toBeAttached();
      await page.evaluate(() => {
        const faded = new Set<string>();
        let frame = 0;
        const sample = () => {
          for (const panel of document.querySelectorAll("main div, main section")) {
            // Collapsed disclosures have zero height and no text on screen.
            if (!panel.getBoundingClientRect().height || Number(getComputedStyle(panel).opacity) === 1) continue;
            const text = panel.querySelector("h1, h2, h3, label, input, p");
            if (text) faded.add(panel.id || text.textContent?.slice(0, 50) || text.tagName);
          }
          frame = requestAnimationFrame(sample);
        };
        Reflect.set(window, "finishOpacityCheck", () => {
          cancelAnimationFrame(frame);
          return [...faded];
        });
        sample();
      });
    });
    // The last staggered panel ends after its 800 ms delay and 600 ms slide.
    await page.waitForFunction(() => !document.querySelector('main [style*="translateY"]'));
    expect(await page.evaluate(() => Reflect.get(window, "finishOpacityCheck")())).toEqual([]);
  });
}

test("storage denied still permits theme changes during the visit", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.name));
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new DOMException("Storage blocked", "SecurityError"); },
  }));
  await page.goto("/");
  await page.getByLabel("Switch to dark mode").click();
  await expect(page.locator(".dark main")).toBeVisible();
  await page.getByLabel("Switch to light mode").click();
  await expect(page.locator(".dark main")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("an explicit theme choice survives refresh and a direct visit", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await page.getByLabel("Switch to dark mode").click();
  await expect(page.getByLabel("Switch to light mode")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Switch to light mode")).toBeVisible();
  await page.goto("/bmi");
  await page.getByLabel("Switch to light mode").click();
  await expect(page.getByLabel("Switch to dark mode")).toBeVisible();
  await page.reload();
  await expect(page.locator(".dark main")).toHaveCount(0);
});

test("a neutral-only wait offers a close action without suggesting unavailable choices", async ({ page }) => {
  await recordCalculatorCanvas(page);
  await page.goto("/bmi");
  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  const dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: "Include my results" })).toBeDisabled();
  await expect(dialog.getByRole("status")).toContainText("You can close this dialog");
  await expect(dialog.getByRole("status")).not.toContainText("change your selection");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
});

test("a slow private preview offers help, remains cancellable and cannot replace a newer image", async ({ page }) => {
  await recordCalculatorCanvas(page);
  await page.goto("/bmi");
  await page.getByLabel("Weight (kg)").fill("70");
  await page.getByLabel("Height (cm)").fill("175");
  await page.getByLabel("I am 20 years of age or older.").check();
  const dialog = await openCalculatorShare(page);
  await waitForCalculatorPreview(dialog);
  await page.evaluate(() => { window.calculatorCanvasEvidence.pauseNext = true; });
  await dialog.getByRole("radio", { name: "Include my results" }).check();
  await expect(dialog.getByRole("status")).toContainText("Preparing image preview");
  await expect(dialog.getByRole("status")).toContainText("change your selection or close");
  await expect(dialog.getByText(/close this dialog while you wait/).last()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeDisabled();
  await expect(calculatorImage(dialog)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.delayed.length)).toBe(1);
  await dialog.getByRole("radio", { name: /Share calculator/ }).check();
  const neutral = await waitForCalculatorPreview(dialog);
  const url = await neutral.getAttribute("src");
  await page.evaluate(() => window.calculatorCanvasEvidence.delayed.shift()!());
  await expect.poll(() => page.evaluate(() => window.calculatorCanvasEvidence.completedDelays)).toBe(1);
  await expect(neutral).toHaveAttribute("src", url!);
  await expect(dialog.getByRole("status")).toHaveText("Image preview ready.");
  await closeCalculatorShare(dialog);
});
