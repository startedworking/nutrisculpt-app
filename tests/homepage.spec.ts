import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

test.describe("NutriSculpt homepage", () => {
  test("loads and shows brand identity", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/NutriSculpt/);
    await expect(
      page.getByRole("heading", {
        name: "Nourishing Bodies & Sculpting Greatness.",
      }),
    ).toBeVisible();
    // On mobile the desktop nav is hidden; open the mobile menu instead.
    const isMobile = await page.getByLabel("Toggle menu").isVisible();
    if (isMobile) {
      await page.getByLabel("Toggle menu").click();
      await expect(
        page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Services", exact: true }),
      ).toBeVisible();
    } else {
      await expect(page.getByRole("navigation").first()).toBeVisible();
    }
    await expect(
      page.getByRole("link", { name: /Start Your Transformation/ }),
    ).toBeVisible();
    await expect(
      page.locator("#hero").getByRole("link", { name: /Explore Our Services/ }),
    ).toBeVisible();
  });

  test("navigates to transformation page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /Start Your Transformation/ }).click();
    await expect(page).toHaveURL("/transformation?source=entry%3Ahome-hero");
    await expect(
      page.getByRole("heading", { name: "Start Your Transformation" }),
    ).toBeVisible();
  });

  test("explore services link reaches services section", async ({ page }) => {
    await page.goto("/");
    await page.locator("#hero").getByRole("link", { name: /Explore Our Services/ }).click();
    await expect(page).toHaveURL("/?source=entry%3Ahome-services#services");
  });

  test("header calculator dropdown has all seven calculators", async ({
    page,
  }) => {
    await page.goto("/");
    const isMobile = await page.getByLabel("Toggle menu").isVisible();
    if (isMobile) {
      await page.getByLabel("Toggle menu").click();
      // On mobile, calculators are in the mobile menu
      const items = page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link");
      await expect(items.filter({ hasText: "BMI Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Calorie Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Macro Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "1RM Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Reference Weight Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Hydration Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Heart Rate Calculator" })).toHaveCount(1);
    } else {
      await page.getByLabel("Calculator menu").click();
      const items = page.getByRole("menuitem");
      await expect(items).toHaveCount(7);
      await expect(items.filter({ hasText: "BMI Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Calorie Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Macro Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "1RM Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Reference Weight Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Hydration Calculator" })).toHaveCount(1);
      await expect(items.filter({ hasText: "Heart Rate Calculator" })).toHaveCount(1);
    }
  });

  test("header connect to an expert routes correctly", async ({ page }) => {
    await page.goto("/");
    const isMobile = await page.getByLabel("Toggle menu").isVisible();
    if (isMobile) {
      await page.getByLabel("Toggle menu").click();
      const expertLink = page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: /Connect to an Expert/ });
      await expect(expertLink).toHaveAttribute(
        "href",
        /expert-connect\?source=entry%3Aheader/,
      );
    } else {
      const expertLink = page.locator("header").getByRole("link", { name: /Connect to an Expert/ });
      await expect(expertLink).toHaveAttribute(
        "href",
        /expert-connect\?source=entry%3Aheader/,
      );
    }
  });

  test("footer has valid navigation links", async ({ page }) => {
    await page.goto("/");
    const footer = page.locator("footer");
    await expect(
      footer.getByRole("link", { name: /Fitness & Health Snapshot/ }),
    ).toBeVisible();
    await expect(
      footer.getByRole("link", { name: /Connect to an Expert/ }),
    ).toBeVisible();
    await expect(
      footer.getByRole("link", { name: /Calculators/ }),
    ).toBeVisible();
  });

  test("no public WhatsApp elements on homepage", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /WhatsApp/i })).not.toBeVisible();
    await expect(page.getByText(/WhatsApp/i)).not.toBeVisible();
  });

  test("the homepage stays dark without a theme control", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.locator("html.dark")).toHaveCSS("color-scheme", "dark");
    await expect(page.getByLabel(/Switch to (light|dark) mode/)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /Nourishing Bodies/ })).toBeVisible();
  });

  test("anonymised coach accounts appear before the contact section", async ({ page }) => {
    await page.goto("/");
    const stories = page.getByRole("region", { name: "Client stories" });
    await expect(stories).toContainText("in my own words");
    await expect(stories.getByRole("heading", { level: 3 })).toHaveText([
      "A second walk", "Ten squats over video", "Back to running",
    ]);
    await expect(stories.locator("blockquote, img")).toHaveCount(0);
    await expect(page.locator("#client-stories + #contact")).toHaveCount(1);
  });

  test("homepage introduces the Snapshot before the coach and shows the approved qualifications", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.locator("main > section[aria-labelledby]").getByRole("heading", { level: 2 })).toHaveText([
      "Discover Your Fitness & Health Snapshot", "Meet Your Coach", "Who We Help", "Our Services",
      "The NutriSculpt Approach", "Your Journey with NutriSculpt", "How We Work With You", "Client stories", "Connect to an Expert",
    ]);
    const feature = page.getByRole("region", { name: "Discover Your Fitness & Health Snapshot" });
    await expect(feature.getByRole("heading", { level: 3 })).toHaveText([
      "Body Measurements", "Physical Activity", "Energy & Nutrition", "Exercise Intensity",
    ]);
    await expect(feature.getByRole("figure")).toContainText("Illustrative preview");
    await expect(feature).toContainText("No account required");
    await expect(feature).toContainText("Download a PDF");
    const coach = page.getByRole("region", { name: "Meet Your Coach" });
    await expect(coach).toContainText("Ankit Yadav");
    await expect(coach.getByRole("listitem")).toHaveText([
      "ACSM-India Credentialed Personal Trainer", "Special Population Exercise Certification",
    ]);
    await expect(page.getByText("Senior Citizens", { exact: true })).toBeVisible();
    const journey = page.getByRole("region", { name: "Your Journey with NutriSculpt" });
    await expect(journey.getByRole("listitem")).toHaveCount(4);
    await expect(journey).toContainText("The Snapshot is optional");
    await expect(page.locator('a[href*="#testimonials"]')).toHaveCount(0);
    await feature.getByRole("link", { name: "Get My Fitness & Health Snapshot" }).click();
    await expect(page).toHaveURL("/transformation?source=entry%3Ahome-snapshot");
    await expect(page.getByRole("heading", { name: "Start Your Transformation", exact: true })).toBeVisible();
  });

  test("Stage 2 service cards open all five category routes with a homepage return", async ({ page }) => {
    const slugs = ["strength-fitness-performance", "metabolic-bone-health", "pain-posture-movement",
      "functional-fitness-life-stages", "fitness-education-independence"];
    await page.goto("/");
    const services = page.getByRole("region", { name: "Our Services" });
    await expect(services.getByRole("article")).toHaveCount(5);
    for (const [index, slug] of slugs.entries()) {
      await page.goto("/#services");
      const card = services.getByRole("article").nth(index);
      const title = await card.getByRole("heading").innerText();
      const link = card.getByRole("link", { name: `Explore Service, ${title}`, exact: true });
      await expect(link).toHaveAttribute("href", `/services/category/${slug}?source=entry%3Ahome-service%3A${slug}&back=%2F%23services`);
      await link.click();
      await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
      await page.getByRole("link", { name: "Back to Our Services" }).click();
      await expect(page).toHaveURL(`/?source=entry%3Ahome-service%3A${slug}#services`);
    }
  });

  test("Stage 2 final Expert Connect action retains the homepage contact origin and return", async ({ page }) => {
    await page.goto("/");
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/expert-connect")) requests.push(request.url());
    });
    await page.getByRole("region", { name: "Connect to an Expert" }).getByRole("link", { name: "Connect to an Expert" }).click();
    await expect(page).toHaveURL("/expert-connect?source=entry%3Ahome-contact&back=%2F%23contact");
    await expect(page.getByRole("heading", { name: "Let's Talk About Your Goals" })).toBeVisible();
    await expect(page.getByLabel("Interested Service Category")).toBeVisible();
    await page.getByRole("link", { name: "← Back", exact: true }).click();
    await expect(page).toHaveURL("/#contact");
    await expect(page.getByRole("region", { name: "Connect to an Expert" })).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("Stage 2 navigation supports keyboard use, dismissal and the tablet breakpoint", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto("/");
    const calc = page.getByRole("button", { name: "Calculator menu" });
    const bmi = page.getByRole("menuitem", { name: "BMI Calculator" });
    await calc.focus();
    await page.keyboard.press("Enter");
    await expect(calc).toHaveAttribute("aria-expanded", "true");
    await expect(bmi).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Calorie Calculator" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("menuitem", { name: "Heart Rate Calculator" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(calc).toBeFocused();
    await expect(calc).toHaveAttribute("aria-expanded", "false");
    await calc.click();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(calc).toHaveAttribute("aria-expanded", "false");

    await page.setViewportSize({ width: 768, height: 900 });
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
    const toggle = page.getByRole("button", { name: "Toggle menu" });
    const compact = page.getByRole("navigation", { name: "Mobile navigation" });
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(compact.getByRole("link", { name: "Services", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    await expect(compact).toBeHidden();
    await toggle.click();
    const panel = await compact.boundingBox();
    expect(panel!.y + panel!.height).toBeLessThan(860);
    await page.mouse.click(4, 880);
    await expect(compact).toBeHidden();
    await toggle.click();
    await compact.getByRole("link", { name: "Hydration Calculator" }).click();
    await expect(page).toHaveURL("/water-intake");
    await expect(compact).toBeHidden();
  });

  test("Stage 2 layout and assets work with either system preference at all six requested widths", async ({ page }, testInfo) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    const broken: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (response.status() >= 400 && !url.pathname.startsWith("/_vercel/insights/")) broken.push(`${response.status()} ${url.pathname}`);
    });
    await page.goto("/");
    const folder = testInfo.outputPath("homepage-geometry");
    await mkdir(folder, { recursive: true });
    const rows = [];
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      for (const width of [1920, 1366, 1024, 768, 390, 375]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(page.locator("header img")).toBeVisible();
        await expect.poll(() => page.locator("#hero img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
        const measurements = await page.evaluate(() => {
          const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
          const hero = rect("#hero h1");
          const heroArtwork = rect("#hero > div > div:nth-child(2)");
          const header = rect("header");
          const desktopNav = document.querySelector("#desktop-navigation")!;
          const controls = [...document.querySelectorAll("header > div :is(a, button)")]
            .map((element) => element.getBoundingClientRect())
            .filter((box) => box.width > 0 && box.height > 0);
          const controlsFit = controls.every((box) =>
            box.left >= 0 && box.right <= innerWidth && box.top >= header.top && box.bottom <= header.bottom
          );
          const services = [...document.querySelectorAll("#services article a")].map((link) => {
            const card = link.closest("article")!.getBoundingClientRect();
            const action = link.getBoundingClientRect();
            return { row: Math.round(card.top), bottom: Math.round(action.bottom), height: action.height };
          });
          return {
            width: innerWidth, overflow: document.documentElement.scrollWidth - innerWidth,
            headerHeight: header.height, desktop: getComputedStyle(desktopNav).display !== "none",
            controlsFit,
            dark: Boolean(document.querySelector("header")!.closest(".dark")),
            heroTextRight: hero.right, heroMediaLeft: heroArtwork.left,
            heroHeadingWidth: hero.width, heroArtworkWidth: heroArtwork.width,
            services,
          };
        });
        expect(measurements.width).toBe(width);
        expect(measurements.dark).toBe(true);
        expect(measurements.overflow).toBe(0);
        expect(measurements.desktop).toBe(width >= 1024);
        expect(measurements.headerHeight).toBeLessThanOrEqual(66);
        expect(measurements.controlsFit).toBe(true);
        if (width >= 1024) expect(measurements.heroTextRight).toBeLessThan(measurements.heroMediaLeft);
        for (const action of measurements.services) {
          expect(action.height).toBeGreaterThanOrEqual(44);
          const peer = measurements.services.find(({ row }) => row === action.row)!;
          expect(action.bottom).toBe(peer.bottom);
        }
        rows.push({ theme, ...measurements });
        const name = `homepage-system-${theme}-${width}.png`;
        await page.screenshot({
          path: join(folder, name), fullPage: true, mask: [page.locator('footer a[href^="mailto:"]')],
        });
      }
    }
    expect(errors).toEqual([]);
    expect(broken).toEqual([]);
    await writeFile(join(folder, "geometry.json"), JSON.stringify(rows, null, 2));
  });
});
