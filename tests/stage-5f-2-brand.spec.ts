import { expect, test } from "@playwright/test";

test("the hero links directly to Ankit without losing the visitor's entry point", async ({ page, isMobile }) => {
  await page.goto("/?source=entry%3Ahome-services");
  const hero = page.locator("#hero");
  const founder = hero.getByRole("link", { name: "Meet Ankit, your coach", exact: true });
  const coach = page.getByRole("region", { name: "Meet Your Coach" });
  await expect(founder).toHaveAttribute("href", "#qualifications");
  await expect(founder).toHaveCSS("text-decoration-line", "underline");
  await hero.getByRole("link", { name: "Explore Our Services" }).focus();
  await page.keyboard.press("Tab");
  await expect(founder).toBeFocused();
  await expect(founder).toHaveCSS("outline-style", "solid");
  if (isMobile) await founder.tap();
  else await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/\?source=entry%3Ahome-services#qualifications$/);
  await expect(coach).toBeFocused();
  await expect(coach.getByRole("heading", { name: "Meet Your Coach" })).toBeInViewport();
  const header = await page.locator("header").boundingBox();
  expect((await coach.boundingBox())!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
  await page.keyboard.press("Tab");
  await expect(coach.getByRole("link", { name: "Read about my approach" })).toBeFocused();
  await expect(page.locator("#services article").first().getByRole("link")).toHaveAttribute("href", /source=entry%3Ahome-services/);
});

for (const [route, title, calculator] of [
  ["/", "NutriSculpt | Fitness Coaching by Ankit Yadav", false],
  ["/calories", "Daily Calorie Calculator | NutriSculpt", true],
  ["/bmi", "BMI Calculator | NutriSculpt", true],
  ["/services/category/fitness-education-independence", "Fitness Education & Independent Training | NutriSculpt", false],
  ["/expert-connect", "Connect to an Expert | NutriSculpt", false],
] as const) {
  test(`${route} has consistent public identity and structured data`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveTitle(title);
    await expect(page.locator('meta[name="author"]')).toHaveAttribute("content", "Ankit Yadav");
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    expect(description).toBeTruthy();
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute("content", title);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", description!);
    await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute("content", description!);
    await expect(page.getByRole("heading", { name: /Proven Results & Support|Expert Fitness Coaching by AK/ })).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/rehabilitation programs|posture correction, or rehabilitation/i);

    const data = await page.locator('script[type="application/ld+json"]').evaluateAll(
      scripts => scripts.map(script => JSON.parse(script.textContent!)),
    );
    const sites = data.filter(item => item["@type"] === "WebSite");
    expect(sites).toHaveLength(1);
    expect(sites[0]).toMatchObject({ name: "NutriSculpt", author: { name: "Ankit Yadav" } });
    for (const key of ["potentialAction", "offers", "applicationCategory", "operatingSystem", "isAccessibleForFree"]) {
      expect(sites[0]).not.toHaveProperty(key);
    }
    const tools = data.filter(item => item["@type"] === "WebApplication");
    expect(tools).toHaveLength(calculator ? 1 : 0);
    if (calculator) {
      expect(tools[0]).toMatchObject({ description, applicationSubCategory: "Calculator", isAccessibleForFree: true });
      if (sites[0].url) {
        expect(tools[0].url).toBe(new URL(route, sites[0].url).href);
      } else {
        expect(tools[0]).not.toHaveProperty("url");
        await expect(page.locator('link[rel="canonical"], meta[property="og:url"]')).toHaveCount(0);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      }
      await expect(page.locator('main [role="status"][aria-atomic="true"]')).toHaveCount(1);
    }
  });
}
