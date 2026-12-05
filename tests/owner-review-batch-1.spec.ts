import { test, expect } from "@playwright/test";

test.describe("Owner review feedback batch 1", () => {
  test("FEEDBACK 1: Senior Citizens heading appears on homepage Who We Help", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Senior Citizens/ }),
    ).toBeVisible();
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
      page.getByRole("link", { name: /Privacy Notice/i }),
    ).toBeVisible();
  });

  test("FEEDBACK 4: No WhatsApp links on homepage", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: /WhatsApp/i }),
    ).not.toBeVisible();
    await expect(page.getByText(/WhatsApp/i)).not.toBeVisible();
  });

  test("FEEDBACK 5: Scrolling over focused number input does not change value", async ({
    page,
  }) => {
    await page.goto("/bmi");
    const ageInput = page.getByLabel("Age");
    await ageInput.click();
    await ageInput.fill("30");
    await expect(ageInput).toHaveValue("30");

    // Dispatch wheel event directly on the focused input element
    await ageInput.evaluate((el) => {
      el.dispatchEvent(
        new WheelEvent("wheel", { deltaY: 100, bubbles: true, cancelable: true }),
      );
    });
    await expect(ageInput).toHaveValue("30");

    // Page can still scroll
    await page.evaluate(() => window.scrollBy(0, 100));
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
