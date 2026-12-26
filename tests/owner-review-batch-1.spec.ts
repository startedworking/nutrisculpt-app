import { test, expect } from "@playwright/test";

test.describe("Owner review feedback batch 1", () => {
  test("FEEDBACK 1: Who We Help includes Senior Citizens and their coaching description", async ({
    page,
  }) => {
    await page.goto("/");
    const audience = page.getByRole("region", { name: "Who We Help", exact: true });
    await expect(audience.getByRole("heading", { name: "Who We Help", level: 2 })).toBeVisible();
    const entry = audience.locator("dl > div").filter({
      has: page.getByRole("term").filter({ hasText: /^Senior Citizens$/ }),
    });
    await expect(entry.getByRole("term")).toBeVisible();
    const detail = entry.getByRole("definition");
    await expect(detail).toBeVisible();
    await expect(detail).toHaveText("Work on strength and balance for everyday activities.");
  });

  test("FEEDBACK 2: Full Footer appears on homepage only", async ({ page }) => {
    // Homepage shows full Footer
    await page.goto("/");
    const homeFooter = page.locator("footer");
    await expect(
      homeFooter.getByRole("link", { name: /Privacy Notice/ }),
    ).toBeVisible();
    await expect(
      homeFooter.getByRole("link", { name: /Terms of Use/ }),
    ).toBeVisible();
    await expect(
      homeFooter.getByRole("link", { name: /Health & Fitness Disclaimer/ }),
    ).toBeVisible();
    await expect(
      homeFooter.getByRole("link", { name: /Connect to an Expert/i }),
    ).toBeVisible();
    await expect(homeFooter.getByText(/Explore/)).toBeVisible();

    // Internal pages do NOT show the full Footer Explore section
    await page.goto("/bmi");
    await expect(
      page.getByText(/Nourishing Bodies & Sculpting Greatness/),
    ).not.toBeVisible();

    await page.goto("/transformation");
    await expect(
      page.getByText(/Nourishing Bodies & Sculpting Greatness/),
    ).not.toBeVisible();

    await page.goto("/expert-connect");
    await expect(
      page.getByText(/Nourishing Bodies & Sculpting Greatness/),
    ).not.toBeVisible();

    await page.goto("/privacy-policy");
    await expect(
      page.getByText(/Nourishing Bodies & Sculpting Greatness/),
    ).not.toBeVisible();

    await page.goto("/transformation");
    await expect(
      page.getByRole("heading", { name: /Explore/i }),
    ).not.toBeVisible();

    await page.goto("/expert-connect");
    await expect(
      page.getByRole("heading", { name: /Explore/i }),
    ).not.toBeVisible();

    await page.goto("/privacy-policy");
    await expect(
      page.getByRole("heading", { name: /Explore/i }),
    ).not.toBeVisible();
  });

  test("FEEDBACK 2: Minimal legal links present on internal pages", async ({
    page,
  }) => {
    await page.goto("/bmi");
    // Internal pages retain privacy/terms/disclaimer links via minimal row
    await expect(
      page.getByRole("link", { name: /Privacy Notice/i }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Terms of Use/i })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Health & Fitness Disclaimer/i }),
    ).toBeVisible();
  });

  test("FEEDBACK 4: Expert Connect retains access to privacy notice", async ({
    page,
  }) => {
    await page.goto("/expert-connect");
    await expect(
      page.getByRole("link", { name: /Read the privacy notice/i }),
    ).toBeVisible();
  });

  test("FEEDBACK 4: No WhatsApp links on homepage", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: /WhatsApp/i }),
    ).not.toBeVisible();
    await expect(page.getByText(/WhatsApp/i)).not.toBeVisible();
  });

  test("FEEDBACK 5: Scrolling over focused BMI measurements preserves values and eligibility", async ({
    page,
  }) => {
    await page.goto("/bmi");
    const adult = page.getByRole("checkbox", { name: "I am 20 years of age or older.", exact: true });
    await expect(adult).not.toBeChecked();
    for (const [name, value] of [["Weight (kg)", "70"], ["Height (cm)", "175"]]) {
      const field = page.getByRole("spinbutton", { name, exact: true });
      await field.click();
      await field.fill(value);
      await expect(field).toBeFocused();
      await expect(field).toHaveValue(value);
      await field.hover();
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 100);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
      await expect(field).toBeFocused();
      await expect(field).toHaveValue(value);
      await expect(adult).not.toBeChecked();
    }
    const result = page.getByRole("heading", { name: "Your BMI Result" }).locator("..");
    await expect(result).not.toContainText("22.9");
    await adult.check();
    await expect(result).toContainText("22.9");
  });

  test("FEEDBACK 5: Calories age input mouse-wheel protection", async ({
    page,
  }) => {
    await page.goto("/calories");
    const ageInput = page.getByPlaceholder("25").first();
    await ageInput.click();
    await ageInput.fill("30");
    await expect(ageInput).toHaveValue("30");
    await ageInput.evaluate((el) => {
      el.dispatchEvent(
        new WheelEvent("wheel", { deltaY: 100, bubbles: true, cancelable: true }),
      );
    });
    await expect(ageInput).toHaveValue("30");
  });

  test("FEEDBACK 6: Initial untouched calculator fields show no premature red errors", async ({
    page,
  }) => {
    await page.goto("/calories");
    // No red validation warnings on mount
    await expect(
      page.locator('text="Please select your gender."'),
    ).not.toBeVisible();
    await expect(
      page.locator(
        'text="Please select your physical activity category."',
      ),
    ).not.toBeVisible();
    await expect(page.locator('text="Please select a goal."')).not.toBeVisible();
  });

  test("FEEDBACK 6: BMI initial state shows no premature red errors", async ({
    page,
  }) => {
    await page.goto("/bmi");
    // BMI shows neutral messages, not red errors, on mount
    await expect(page.locator("text-red-600")).not.toBeVisible();
  });

  test("FEEDBACK 10: Scientific safety warnings still appear when applicable", async ({
    page,
  }) => {
    await page.goto("/bmi");
    // BMI adult-only applicability warning should still appear
    await expect(
      page.getByText(/BMI is a screening measure for adults/),
    ).toBeVisible();
  });

  test("FEEDBACK 2: Homepage anchor links (#services) show full Footer", async ({
    page,
  }) => {
    // /#services is still homepage - full Footer should show
    await page.goto("/#services");
    const homeFooter = page.locator("footer");
    await expect(
      homeFooter.getByRole("link", { name: /Privacy Notice/ }),
    ).toBeVisible();
  });
});
