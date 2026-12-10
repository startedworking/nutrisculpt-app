import { test as base, expect } from "@playwright/test";
import type { CDPSession, Locator, Page } from "@playwright/test";

type ShadowNode = {
  backendNodeId: number;
  attributes?: string[];
  children?: ShadowNode[];
  shadowRoots?: ShadowNode[];
};

type NumericCheck = (field: Locator, value: string, min: string, step?: "0.1" | "1") => Promise<void>;

function findSpinButton(node: ShadowNode): ShadowNode | undefined {
  if (node.attributes?.includes("-webkit-inner-spin-button")) return node;
  for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) {
    const spin = findSpinButton(child);
    if (spin) return spin;
  }
}

async function expectSpinnerHidden(cdp: CDPSession | null, field: Locator) {
  if (!cdp) return;

  // Inspect the actual user-agent shadow control, whose style is hidden from DOM queries.
  const selector = await field.evaluate((element) => {
    if (element.id) return `#${CSS.escape(element.id)}`;
    return `input[type="number"][aria-label=${JSON.stringify(element.getAttribute("aria-label"))}]`;
  });
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
  const { node } = await cdp.send("DOM.describeNode", { nodeId, depth: -1, pierce: true });
  const spin = findSpinButton(node);
  expect(spin, `Native spin button for ${field}`).toBeDefined();
  const { nodeIds: [spinId] } = await cdp.send("DOM.pushNodesByBackendIdsToFrontend", {
    backendNodeIds: [spin!.backendNodeId],
  });
  const { computedStyle } = await cdp.send("CSS.getComputedStyleForNode", { nodeId: spinId });
  expect(computedStyle.find(({ name }) => name === "display")?.value).toBe("none");
}

async function expectWheelScroll(page: Page, field: Locator, value: string) {
  let scrolled = false;
  for (const direction of [-1, 1]) {
    await field.evaluate((input) => input.scrollIntoView({ block: "center" }));
    await field.hover();
    const { top, bottom } = await page.evaluate(() => ({
      top: window.scrollY,
      bottom: document.documentElement.scrollHeight - window.innerHeight,
    }));
    await page.mouse.wheel(0, direction * 96);
    if (direction < 0 ? top > 1 : top < bottom - 1) {
      await expect.poll(
        async () => direction * ((await page.evaluate(() => window.scrollY)) - top),
        { message: `${field} allows the page to scroll ${direction < 0 ? "up" : "down"}` },
      ).toBeGreaterThan(0);
      scrolled = true;
    }
    await expect(field).toHaveValue(value);
    await expect(field).toBeFocused();
  }
  expect(scrolled, `Page scroll was exercised over ${field}`).toBe(true);
}

const test = base.extend<{ checkNumber: NumericCheck }>({
  checkNumber: async ({ page, browserName }, provide) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    const cdp = browserName === "chromium" ? await page.context().newCDPSession(page) : null;
    if (cdp) {
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");
    }

    await provide(async (field, value, min, step = "0.1") => {
      await test.step(`Numeric behavior for ${field}`, async () => {
        await expect(field).toHaveAttribute("type", "number");
        await expect(field).toHaveAttribute("min", min);
        await expect(field).toHaveAttribute("step", step);
        await expect(field).toHaveAttribute("inputmode", step === "1" ? "numeric" : "decimal");
        await expect(field).toHaveCSS("appearance", "textfield");

        await page.mouse.move(2, 2);
        await expect(field).not.toBeFocused();
        await expectSpinnerHidden(cdp, field);
        await field.hover();
        await expect(field).not.toBeFocused();
        await expectSpinnerHidden(cdp, field);
        const unfocusedShadow = await field.evaluate((input) => getComputedStyle(input).boxShadow);

        await field.click();
        await expect(field).toBeFocused();
        await expect(field).not.toHaveCSS("box-shadow", unfocusedShadow);
        await expectSpinnerHidden(cdp, field);
        await field.clear();
        await expectWheelScroll(page, field, "");

        await field.pressSequentially(value);
        await expect(field).toHaveValue(value);
        await expectWheelScroll(page, field, value);
        await field.press("ArrowUp");
        await expect(field).toHaveValue(String(Number((Number(value) + Number(step)).toFixed(2))));
        await field.press("ArrowDown");
        await expect(field).toHaveValue(value);

        const edited = String(Number((Number(value) + 2 * Number(step)).toFixed(2)));
        await field.press("ControlOrMeta+A");
        await field.pressSequentially(edited);
        await expect(field).toHaveValue(edited);
        await expect(field).toBeFocused();
        await expect.poll(() => field.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(true);
        await field.fill(value);
      });
    });

    await cdp?.detach();
    expect(errors).toEqual([]);
  },
});

function unitButton(page: Page, unit: "Metric" | "Imperial") {
  return page.getByRole("button", { name: new RegExp(`^${unit}`) });
}

async function roundTripUnits(page: Page) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await unitButton(page, "Imperial").click();
    await unitButton(page, "Metric").click();
  }
}

async function checkImperialHeight(feet: Locator, inches: Locator, checkNumber: NumericCheck) {
  await checkNumber(feet, "5", "1");
  await checkNumber(inches, "0", "0");
  await feet.fill("5");
  await inches.fill("0.5");
  await expect(feet).toHaveValue("5");
  await inches.fill("0");
  await expect(feet).toHaveValue("5");
  await expect(inches).toHaveValue("0");
}

async function setAdultEnergyInputs(page: Page) {
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('label:has-text("Physical Activity Level") + select').selectOption("active");
}

test("BMI preserves numeric fields in both unit systems and the adult BMI result", async ({ page, checkNumber }) => {
  await page.goto("/bmi");
  await page.getByLabel("I am 20 years of age or older.").check();
  const result = page.getByRole("heading", { name: "Your BMI Result" }).locator("..");
  await checkNumber(page.getByLabel("Weight (kg)"), "70", "1");
  await checkNumber(page.getByLabel("Height (cm)"), "175", "1");
  await expect(result).toContainText("22.9");
  await roundTripUnits(page);
  await expect(page.getByLabel("Weight (kg)")).toHaveValue("70");
  await expect(page.getByLabel("Height (cm)")).toHaveValue("175");
  await expect(result).toContainText("22.9");

  await unitButton(page, "Imperial").click();
  await checkNumber(page.getByLabel("Weight (lb)"), "110", "1");
  await checkImperialHeight(page.getByPlaceholder("Feet"), page.getByPlaceholder("Inches"), checkNumber);
  await expect(result).toContainText("21.5");
});

test("Daily Calories preserves metric and imperial editing, rounding and validation", async ({ page, checkNumber }) => {
  await page.goto("/calories");
  await setAdultEnergyInputs(page);
  await page.locator('label:has-text("Goal") + select').selectOption("0");
  await checkNumber(page.getByLabel("Age"), "25", "19");
  await checkNumber(page.getByLabel("Weight (kg)"), "70", "1");
  await checkNumber(page.getByLabel("Height(cm)"), "170", "1");
  await expect(page.getByText("2956", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("1643", { exact: true }).first()).toBeVisible();
  await roundTripUnits(page);
  await expect(page.getByLabel("Height(cm)")).toHaveValue("170");
  await expect(page.getByText("2956", { exact: true }).first()).toBeVisible();

  await unitButton(page, "Imperial").click();
  await checkNumber(page.getByLabel("Weight (lbs)"), "154.3", "1");
  await checkImperialHeight(page.getByLabel("Height (ft)"), page.getByLabel("Height (in)"), checkNumber);
  await expect(page.getByText("Main planning result", { exact: true })).toBeVisible();
});

test("Macros calculates from numeric Metric and Imperial inputs without unit drift", async ({ page, checkNumber }) => {
  await page.goto("/macros");
  await setAdultEnergyInputs(page);
  await checkNumber(page.getByLabel("Age"), "25", "1");
  await checkNumber(page.getByLabel("Weight (kg)"), "70", "1");
  await checkNumber(page.getByLabel("Height (cm)"), "170", "1");
  const calculated = page.getByText(/Calculated Daily Calories:\s*2956/);
  await expect(calculated).toBeVisible();
  await roundTripUnits(page);
  await expect(calculated).toBeVisible();
  await expect(page.getByText("185g", { exact: true }).first()).toBeVisible();

  await unitButton(page, "Imperial").click();
  await checkNumber(page.getByLabel("Weight (lbs)"), "154.3", "1");
  await checkImperialHeight(page.getByLabel("Height (ft)"), page.getByLabel("Height (in)"), checkNumber);
  await expect(page.getByText(/Calculated Daily Calories:\s*\d+/)).toBeVisible();
});

test("Macros protects dynamically mounted manual calories and all custom percentages", async ({ page, checkNumber }) => {
  await page.setViewportSize({ width: 390, height: 680 });
  await page.goto("/macros");
  await page.getByRole("radio", { name: "Enter manually" }).check();
  await page.locator('label:has-text("Choose Preset") + select').selectOption("Custom");
  await checkNumber(page.getByLabel("Daily Calorie Target"), "2000", "1");
  await checkNumber(page.getByLabel("Protein %"), "25", "1");
  await checkNumber(page.getByLabel("Carbohydrates %"), "45", "1");
  const fat = page.getByLabel("Fat %");
  await checkNumber(fat, "30", "1");
  await expect(page.getByText("125g", { exact: true }).first()).toBeVisible();
  await fat.fill("40");
  await expect(page.getByText(/must add up to 100%/)).toBeVisible();
  await fat.fill("30");
  await expect(page.getByText("67g", { exact: true }).first()).toBeVisible();
});

test("One-Rep Max protects the mounted custom number field and keeps the slider and load calculation", async ({ page, checkNumber }) => {
  await page.goto("/one-rm");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await checkNumber(page.getByLabel("Weight (kg)"), "80", "1");
  const percentage = page.getByRole("spinbutton", { name: "Custom training percentage value" });
  await expect(percentage).toHaveCount(0);
  await checkNumber(page.getByLabel("Reps Performed"), "10", "1", "1");
  await expect(page.getByText("106.7", { exact: true }).first()).toBeVisible();
  await checkNumber(percentage, "75", "30", "1");
  await expect(percentage).toHaveAttribute("max", "100");
  const slider = page.getByRole("slider", { name: "Custom training percentage", exact: true });
  await expect(slider).toHaveValue("75");
  await expect(page.getByText("80kg", { exact: true }).first()).toBeVisible();
  await slider.press("ArrowUp");
  await expect(percentage).toHaveValue("76");
  await percentage.fill("29");
  await expect(page.getByText("Enter a percentage between 30 and 100.")).toBeVisible();
  await expect.poll(() => percentage.evaluate((input: HTMLInputElement) => input.validity.rangeUnderflow)).toBe(true);
  await percentage.fill("101");
  await expect.poll(() => percentage.evaluate((input: HTMLInputElement) => input.validity.rangeOverflow)).toBe(true);
  await percentage.fill("75");
  await roundTripUnits(page);
  await expect(page.getByLabel("Weight (kg)")).toHaveValue("80");
  await expect(percentage).toHaveValue("75");
  await expect(page.getByText("80kg", { exact: true }).first()).toBeVisible();

  await unitButton(page, "Imperial").click();
  await checkNumber(page.getByLabel("Weight (lbs)"), "176.4", "1");
  await expect(percentage).toHaveValue("75");
  await expect(page.getByText(/Calculated load based on an estimated maximum/)).toBeVisible();
});

test("Reference Weight preserves numeric inputs, zero inches and metric reference on unit switches", async ({ page, checkNumber }) => {
  await page.goto("/ideal-weight");
  await checkNumber(page.getByLabel("Age"), "25", "1");
  await checkNumber(page.getByLabel("Height (cm)"), "170", "1");
  await expect(page.getByText("63.6 kg", { exact: true }).first()).toBeVisible();
  await roundTripUnits(page);
  await expect(page.getByLabel("Height (cm)")).toHaveValue("170");
  await expect(page.getByText("63.6 kg", { exact: true }).first()).toBeVisible();

  await unitButton(page, "Imperial").click();
  await checkImperialHeight(page.getByLabel("Height (ft)"), page.getByLabel("Height (in)"), checkNumber);
  await expect(page.getByText("112.6 lbs", { exact: true }).first()).toBeVisible();
});

test("Daily Hydration protects both weight displays and preserves the reference through unit switching", async ({ page, checkNumber }) => {
  await page.goto("/water-intake");
  await page.getByLabel("I am 19 years of age or older.").check();
  await page.locator('input[name="gender"][value="male"]').check();
  await checkNumber(page.getByLabel("Body weight (kg)"), "70", "1");
  const reference = page.getByText("2.485 L/day", { exact: true });
  await expect(reference).toBeVisible();
  await roundTripUnits(page);
  await expect(reference).toBeVisible();

  await unitButton(page, "Imperial").click();
  await checkNumber(page.getByLabel("Body weight (lbs)"), "154.3", "1");
  await expect(page.getByRole("heading", { name: "Weight-Based Daily Water Reference" })).toBeVisible();
});

test("Exercise Hydration protects all mounted fields in both units and accepts a true zero volume", async ({ page, checkNumber }) => {
  await page.setViewportSize({ width: 390, height: 680 });
  await page.goto("/water-intake");
  await page.getByRole("button", { name: /Exercise Hydration & Recovery/ }).click();
  await checkNumber(page.getByLabel("Pre-exercise weight (kg)"), "75", "1");
  await checkNumber(page.getByLabel("Post-exercise weight (kg)"), "74", "1");
  await checkNumber(page.getByLabel("Exercise duration (minutes)"), "60", "1");
  await checkNumber(page.getByLabel("Fluid consumed during exercise (mL)"), "500", "0");
  await checkNumber(page.getByLabel("Urine passed during exercise (mL)"), "0", "0");
  const sweatLoss = page.getByRole("heading", { name: "Estimated Sweat Loss" }).locator("..");
  await expect(sweatLoss).toContainText("1.5 L");
  await roundTripUnits(page);
  await expect(sweatLoss).toContainText("1.5 L");

  await unitButton(page, "Imperial").click();
  await checkNumber(page.getByLabel("Pre-exercise weight (lbs)"), "165", "1");
  await checkNumber(page.getByLabel("Post-exercise weight (lbs)"), "163", "1");
  await checkNumber(page.getByLabel("Fluid consumed during exercise (US fl oz)"), "16.9", "0");
  await checkNumber(page.getByLabel("Urine passed during exercise (US fl oz)"), "0", "0");
  await expect(sweatLoss).toContainText(/\d.*US fl oz/);
});

test("Heart Rate preserves optional resting and mounted maximum inputs, estimate and HRR", async ({ page, checkNumber }) => {
  await page.goto("/heart-rate");
  await checkNumber(page.getByLabel("Age", { exact: true }), "40", "18");
  await checkNumber(page.getByLabel(/Resting Heart Rate \(bpm\)/), "60", "30");
  const zones = page.getByRole("region", { name: "Your Heart Rate Training Zones" });
  const estimated = zones.getByRole("heading", { name: "Estimated Maximum Heart Rate" }).locator("..");
  await expect(estimated.getByText("180 bpm", { exact: true })).toBeVisible();
  const known = page.getByLabel("Known Max Heart Rate (bpm)");
  await expect(known).toHaveCount(0);
  await page.getByLabel("Use known max heart rate").check();
  await checkNumber(known, "190", "120");
  const entered = zones.getByRole("heading", { name: "Entered Maximum Heart Rate" }).locator("..");
  await expect(entered.getByText("190 bpm", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Heart Rate Reserve (Karvonen)" })).toBeVisible();
});
