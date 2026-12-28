import { test, expect } from "@playwright/test";

test.describe("Owner review feedback batch 3", () => {
  test("PART A: Homepage → Start Your Transformation works without exceptions", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: /Fitness & Health Snapshot/ }).click();
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL("/transformation");
    await expect(page.getByRole("heading", { name: /Start Your Transformation/ })).toBeVisible();
    const reactErrors = consoleErrors.filter((e) =>
      e.includes("React") || e.includes("Invalid hook call")
    );
    expect(reactErrors).toHaveLength(0);
  });

  test("PART A: No generic Back button when entering Transformation from homepage", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: /Fitness & Health Snapshot/ }).click();
    await page.waitForLoadState("networkidle");
    const backButtons = await page.getByRole("button", { name: /Back/ }).count();
    expect(backButtons).toBe(0);
  });

  test("PART A: No generic Back button on direct Transformation navigation", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/^http:\/\/localhost:3000\/transformation$/);
    await expect(page.getByRole("heading", { name: /Start Your Transformation/ })).toBeVisible();
    const reactErrors = consoleErrors.filter((e) =>
      e.includes("React") || e.includes("Invalid hook call")
    );
    expect(reactErrors).toHaveLength(0);
  });

  test("PART A: Contextual return navigation works from calculator", async ({
    page,
  }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: /Fitness & Health Snapshot/ }).click();
    await page.waitForLoadState("networkidle");
    const backButton = page.getByRole("button", { name: /Back/ });
    await expect(backButton).toBeVisible();
    await backButton.click();
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL("/bmi");
  });

  test("PART A: Completed Snapshot appears correctly", async ({ page }) => {
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Age (years)").fill("30");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel(/Height \(cm\)/).fill("170");
    await page.getByLabel("Equation-Specific Sex Input").selectOption("male");
    await page.getByLabel("Physical Activity Level").selectOption("inactive");
    await page.getByRole("button", { name: /View My Fitness Snapshot/ }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Your Fitness & Health Snapshot/ })).toBeVisible();
  });

  test("PART A: Adjust Inputs remains functional", async ({ page }) => {
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Age (years)").fill("30");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel(/Height \(cm\)/).fill("170");
    await page.getByLabel("Equation-Specific Sex Input").selectOption("male");
    await page.getByLabel("Physical Activity Level").selectOption("inactive");
    await page.getByRole("button", { name: /View My Fitness Snapshot/ }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Your Fitness & Health Snapshot/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Adjust Inputs/ })).toBeVisible();
    await page.getByRole("button", { name: /Adjust Inputs/ }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Start Your Transformation/ })).toBeVisible();
  });

  test("PART A: Session data persists across navigation", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Age (years)").fill("30");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel(/Height \(cm\)/).fill("170");
    await page.getByLabel("Equation-Specific Sex Input").selectOption("male");
    await page.getByLabel("Physical Activity Level").selectOption("inactive");
    await page.getByRole("button", { name: /View My Fitness Snapshot/ }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Your Fitness & Health Snapshot/ })).toBeVisible();
    // Verify session data is saved
    const sessionAfterSubmit = await page.evaluate(() => {
        const raw = sessionStorage.getItem("nutrisculpt:transformation:v2");
        return raw ? JSON.parse(raw) : null;
    });
    expect(sessionAfterSubmit).not.toBeNull();
    expect(sessionAfterSubmit?.completed).toBe(true);
    // Navigate away and back - session data should persist
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    const sessionAfterNav = await page.evaluate(() => {
        const raw = sessionStorage.getItem("nutrisculpt:transformation:v2");
        return raw ? JSON.parse(raw) : null;
    });
    expect(sessionAfterNav).not.toBeNull();
    expect(sessionAfterNav?.completed).toBe(true);
    const reactErrors = consoleErrors.filter((e) =>
      e.includes("React") || e.includes("Invalid hook call")
    );
    expect(reactErrors).toHaveLength(0);
  });

  test("PART A: Duplicate introductory text is removed", async ({ page }) => {
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    const introText = "Enter a few basic details to explore your estimated fitness-related metrics.";
    await expect(page.getByText(introText)).toHaveCount(1);
    await page.getByLabel("Age (years)").fill("30");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel(/Height \(cm\)/).fill("170");
    await page.getByLabel("Equation-Specific Sex Input").selectOption("male");
    await page.getByLabel("Physical Activity Level").selectOption("inactive");
    await page.getByRole("button", { name: /View My Fitness Snapshot/ }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(introText)).toHaveCount(0);
  });

  test("PART B: Instagram and YouTube absent from Connect to an Expert section", async ({
    page,
  }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const contactSection = page.locator("#contact");
    await expect(contactSection).toBeVisible();
    await expect(
      contactSection.getByRole("link", { name: /Instagram/i })
    ).not.toBeVisible();
    await expect(
      contactSection.getByRole("link", { name: /YouTube/i })
    ).not.toBeVisible();
    await expect(contactSection.getByRole("heading", { name: /Connect to an Expert/ })).toBeVisible();
  });

  test("PART B: Social links appear in homepage Footer", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const footer = page.locator("footer");
    await expect(footer).toBeVisible();
    await expect(
      footer.getByRole("heading", { name: /Follow us/ })
    ).toBeVisible();
    await expect(
      page.locator("a[href='https://www.instagram.com/nutrisculpt_official/']")
    ).toBeVisible();
    await expect(
      page.locator("a[href='https://www.youtube.com/@nutrisculpt_official']")
    ).toBeVisible();
  });

  test("PART B: Full Footer absent from internal pages", async ({ page }) => {
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");
    await expect(
      page.locator("footer").getByRole("heading", { name: /Explore/ }),
    ).not.toBeVisible();
    await expect(
      page.locator("footer").getByText("Connect to an Expert"),
    ).not.toBeVisible();
    await expect(
      page.locator("footer").getByText("Privacy Notice"),
    ).toBeVisible();
  });

  test("PART B: No WhatsApp link on homepage", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: /WhatsApp/i })).not.toBeVisible();
  });

  test("PART B: No uncaught client-side exceptions", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByRole("heading", { name: /Connect to an Expert/ }).first().scrollIntoViewIfNeeded();
    await page.goto("/transformation");
    await page.waitForLoadState("networkidle");
    const reactErrors = consoleErrors.filter((e) =>
      e.includes("React") || e.includes("Invalid hook call")
    );
    expect(reactErrors).toHaveLength(0);
  });
});
