import { test, expect } from "@playwright/test";

test.describe("Owner review feedback batch 2", () => {
  test("PART A: Real mouse-wheel over focused numeric input does not change value", async ({
    page,
  }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    const weightInput = page.getByLabel("Weight (kg)");
    await weightInput.click();
    await weightInput.fill("70");
    await expect(weightInput).toHaveValue("70");

    await weightInput.hover();
    await page.mouse.wheel(0, 300);
    await page.mouse.wheel(0, -300);
    await expect(weightInput).toHaveValue("70");

    await page.evaluate(() => window.scrollBy(0, 100));
  });

  test("PART A: BMI height input mouse-wheel protection", async ({ page }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    const heightInput = page.getByLabel("Height (cm)");
    await heightInput.click();
    await heightInput.fill("170");
    await expect(heightInput).toHaveValue("170");

    await heightInput.hover();
    await page.mouse.wheel(0, 200);
    await expect(heightInput).toHaveValue("170");
  });

  test("PART B: BMI has eligibility confirmation instead of age input", async ({
    page,
  }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#bmi-eligibility")).toBeVisible();
    await expect(page.locator("#bmi-eligibility")).not.toBeChecked();
    await expect(
      page.getByText("I am 20 years of age or older."),
    ).toBeVisible();
  });

  test("PART B: BMI results appear after eligibility confirmation", async ({
    page,
  }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel("Height (cm)").fill("170");

    // Before confirmation: shows eligibility prompt, result shows placeholder
    await expect(
      page.getByText(/confirm that you are 20 years of age/),
    ).toBeVisible();

    // After confirmation: adult BMI result replaces placeholder (70kg/1.7m^2 = 24.2)
    await page.locator("#bmi-eligibility").check();
    await expect(page.locator("#bmi-eligibility")).toBeChecked();
    await expect(
      page.locator(".text-5xl.font-extrabold.tracking-tight"),
    ).not.toHaveText("—");
  });

  test("PART B: Removing confirmation blocks results", async ({ page }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel("Height (cm)").fill("170");
    await page.locator("#bmi-eligibility").check();

    await expect(
      page.locator(".text-5xl.font-extrabold.tracking-tight"),
    ).not.toHaveText("—");

    await page.locator("#bmi-eligibility").uncheck();
    await expect(page.locator("#bmi-eligibility")).not.toBeChecked();

    await expect(page.getByText(/confirm that you are 20 years of age/)).toBeVisible();
  });

  test("PART B: BMI no premature red validation warning on mount", async ({
    page,
  }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("text-red-600")).not.toBeVisible();
  });

  test("PART C: Reference Weight Basic Information card uses content-driven height", async ({
    page,
  }) => {
    await page.goto("/ideal-weight");
    await page.waitForLoadState("networkidle");

    const basicInfoCard = page.getByText("Basic Information");
    await expect(basicInfoCard).toBeVisible();

    const card = basicInfoCard.locator("..");
    const classAttr = await card.getAttribute("class");
    expect(classAttr).not.toContain("h-full");
    expect(classAttr).not.toContain("min-h-");
  });

  test("PART E: No WhatsApp link on homepage", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(
      page.locator("a[href*='whatsapp']"),
    ).not.toBeVisible();
    await expect(page.getByText(/WhatsApp/i)).not.toBeVisible();
  });

  test("PART B: BMI safety disclaimers preserved", async ({ page }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await expect(
      page.getByText(/BMI is a screening measure/),
    ).toBeVisible();
  });

  test("PART E: Instagram social link present on homepage", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    // Verify Instagram URL exists in page HTML (server-rendered)
    const instagramCount = await page
      .locator("a[href*='instagram.com/nutrisculpt']")
      .count();
    expect(instagramCount).toBeGreaterThan(0);
  });

  test("PART E: YouTube social link present on homepage", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const youtubeCount = await page
      .locator("a[href*='youtube.com/@nutrisculpt']")
      .count();
    expect(youtubeCount).toBeGreaterThan(0);
  });
});
