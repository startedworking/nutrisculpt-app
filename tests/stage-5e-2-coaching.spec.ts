import { expect, test } from "@playwright/test";

test("the four coaching steps lead straight into How We Work With You", async ({ page }) => {
  await page.goto("/");
  const journey = page.getByRole("region", { name: "Your Journey with NutriSculpt" });
  await expect(journey.getByRole("listitem")).toHaveCount(4);
  await expect(journey.getByRole("radio")).toHaveCount(0);
  await expect(page.getByText("Experience How I Coach", { exact: true })).toHaveCount(0);
  await expect(page.locator("#fitness-journey + section")).toHaveAccessibleName("How We Work With You");
});
