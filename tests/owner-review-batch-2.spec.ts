import { test, expect } from "@playwright/test";

test.describe("Owner review feedback batch 2A - Numeric Scrolling Correction", () => {

  // PART A: Value preservation - wheel over focused input does not change value.
  // Uses real page.mouse.wheel() interaction (not synthetic event dispatch).
  async function testValuePreservation(page: any, fillValue: string, inputGetter: () => any) {
    const input = inputGetter();
    await input.waitFor({ state: "visible" });
    await input.click({ force: true });
    await input.fill(fillValue);
    await expect(input).toHaveValue(fillValue);

    // Wheel downward over the focused input
    await input.hover();
    await page.mouse.wheel(0, 400);

    // Value must not change
    await expect(input).toHaveValue(fillValue);
  }

  test("PART A: BMI weight input - value unchanged on wheel", async ({ page }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await testValuePreservation(
      page,
      "70",
      () => page.locator('input[type="number"]').nth(0),
    );
  });

  test("PART A: BMI height input - value unchanged on wheel", async ({ page }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await testValuePreservation(
      page,
      "170",
      () => page.locator('input[type="number"]').nth(1),
    );
  });

  test("PART A: Calories weight input - value unchanged on wheel", async ({ page }) => {
    await page.goto("/calories");
    await page.waitForLoadState("networkidle");
    await testValuePreservation(
      page,
      "70",
      () => page.locator('input[type="number"]').nth(1),
    );
  });

  test("PART A: Macros weight input - value unchanged on wheel", async ({ page }) => {
    await page.goto("/macros");
    await page.waitForLoadState("networkidle");
    await testValuePreservation(
      page,
      "70",
      () => page.locator('input[type="number"]').nth(1),
    );
  });

  test("PART A: 1RM weight input - value unchanged on wheel", async ({ page }) => {
    await page.goto("/one-rm");
    await page.waitForLoadState("networkidle");
    await testValuePreservation(
      page,
      "70",
      () => page.locator('input[type="number"]').nth(0),
    );
  });

  test("PART A: Transformation weight input - value unchanged on wheel", async ({ page }) => {
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    // Transformation inputs are client-rendered via Suspense; wait for them
    const weightInput = page.locator("#transformation-weight");
    await weightInput.waitFor({ state: "visible", timeout: 10000 });
    await testValuePreservation(page, "70", () => weightInput);
  });

  test("PART A: BMI weight input - wheel UP also preserves value", async ({ page }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    const input = page.locator('input[type="number"]').nth(0);
    await input.waitFor({ state: "visible" });
    await input.click({ force: true });
    await input.fill("70");
    await expect(input).toHaveValue("70");

    await input.hover();
    await page.mouse.wheel(0, -400);

    await expect(input).toHaveValue("70");
  });

  test("PART A: Calculated result unchanged after wheel over focused input", async ({
    page,
  }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await page.locator('input[type="number"]').nth(0).fill("70");
    await page.locator('input[type="number"]').nth(1).fill("170");
    await page.locator("#bmi-eligibility").check();

    const resultBefore = await page
      .locator(".text-5xl.font-extrabold.tracking-tight")
      .textContent();

    const weightInput = page.locator('input[type="number"]').nth(0);
    await weightInput.click({ force: true });
    await weightInput.hover();
    await page.mouse.wheel(0, 300);

    await expect(weightInput).toHaveValue("70");

    const resultAfter = await page
      .locator(".text-5xl.font-extrabold.tracking-tight")
      .textContent();
    expect(resultAfter).toBe(resultBefore);
  });

  // PART 4: Mobile verification
  test("PART 4: Mobile - Reference Weight Basic Information card", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/ideal-weight");
    await page.waitForLoadState("networkidle");

    const basicInfoCard = page.getByText("Basic Information");
    await expect(basicInfoCard).toBeVisible();

    // Card should not have h-full or min-h stretching on mobile
    const card = basicInfoCard.locator("..");
    const classAttr = await card.getAttribute("class");
    expect(classAttr).not.toContain("h-full");
    expect(classAttr).not.toContain("min-h-");
  });

  test("PART 4: Mobile - BMI eligibility checkbox and result layout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("#bmi-eligibility")).toBeVisible();
    await expect(page.locator("#bmi-eligibility")).not.toBeChecked();
    await expect(
      page.getByText("I am 20 years of age or older."),
    ).toBeVisible();

    // Enter values and confirm eligibility
    await page.locator('input[type="number"]').nth(0).fill("70");
    await page.locator('input[type="number"]').nth(1).fill("170");
    await page.locator("#bmi-eligibility").check();
    await expect(page.locator("#bmi-eligibility")).toBeChecked();

    // Result should appear after eligibility confirmation
    const resultCount = await page
      .locator("text=/24\\.2/")
      .count();
    expect(resultCount).toBeGreaterThan(0);
  });

  test("PART 4: Mobile - Instagram and YouTube links on homepage", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const instaCount = await page
      .locator("a[href='https://www.instagram.com/nutrisculpt_official/']")
      .count();
    expect(instaCount).toBeGreaterThan(0);

    const ytCount = await page
      .locator("a[href='https://www.youtube.com/@nutrisculpt_official']")
      .count();
    expect(ytCount).toBeGreaterThan(0);
  });
});
