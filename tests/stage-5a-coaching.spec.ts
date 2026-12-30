import { writeFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

const categories = [
  ["strength-fitness-performance", "Personal Training & Strength Development"],
  ["metabolic-bone-health", "Exercise for Special Populations & Health-Focused Fitness"],
  ["pain-posture-movement", "Movement, Posture & Functional Fitness"],
  ["functional-fitness-life-stages", "Athletic Performance & Conditioning"],
  ["fitness-education-independence", "Fitness Education & Independent Training"],
] as const;

const serviceIntroductions: Record<(typeof categories)[number][0], RegExp> = {
  "strength-fitness-performance": /why you picked it/i,
  "metabolic-bone-health": /what changes on a difficult one/i,
  "pain-posture-movement": /which part gives you trouble/i,
  "functional-fitness-life-stages": /how your legs feel on Monday/i,
  "fitness-education-independence": /what if the machine you wanted is taken/i,
};

const firstCall = "Your first call is free for every service. We’ll talk about what you’d like help with and which coaching option might suit you. We’ll agree on any next steps and fees before you decide to go ahead.";
const enquiryLink = { name: "Connect to an Expert", exact: true };

test.use({ screenshot: "off" });

async function setSystemTheme(page: Page, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme });
  await expectDark(page);
}

async function expectDark(page: Page) {
  await expect(page.locator("html.dark header")).toBeVisible();
  await expect(page.getByRole("button", { name: /Switch to (light|dark) mode/ })).toHaveCount(0);
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBe(0);
}

async function photoFrame(image: Locator) {
  return image.evaluate((element) => {
    const { width, height } = element.parentElement!.getBoundingClientRect();
    return { width, height };
  });
}

async function inspectPhoto(page: Page, image: Locator) {
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  const measurement = await image.evaluate((element: HTMLImageElement) => {
    const frame = element.parentElement!;
    const bounds = frame.getBoundingClientRect();
    const rendered = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      alt: element.alt,
      url: element.currentSrc,
      frameWidth: bounds.width,
      frameHeight: bounds.height,
      frameLeft: bounds.left,
      frameRight: bounds.right,
      viewportWidth: innerWidth,
      imageWidth: rendered.width,
      imageHeight: rendered.height,
      objectFit: style.objectFit,
      objectPosition: style.objectPosition,
      frameOverflow: getComputedStyle(frame).overflow,
    };
  });
  const url = new URL(measurement.url);
  expect(url.origin).toBe(new URL(page.url()).origin);
  expect(measurement.alt.trim().length).toBeGreaterThan(15);
  const source = url.searchParams.get("url") ?? url.pathname;
  const portrait = source === "/coaching/ankit-gym.webp";
  if (portrait) {
    expect(measurement.alt).toBe("Ankit Yadav sitting on a training bench in the gym");
  } else {
    expect(measurement.alt).not.toMatch(/Ankit Yadav|testimonial/i);
  }
  expect(measurement.frameWidth).toBeGreaterThan(0);
  expect(measurement.frameHeight).toBeGreaterThan(0);
  expect(measurement.frameLeft).toBeGreaterThanOrEqual(0);
  expect(measurement.frameRight).toBeLessThanOrEqual(measurement.viewportWidth);
  const zoom = portrait ? 1.15 : 1;
  expect(measurement.imageWidth).toBeCloseTo(measurement.frameWidth * zoom, 1);
  expect(measurement.imageHeight).toBeCloseTo(measurement.frameHeight * zoom, 1);
  expect(measurement.objectFit).toBe("cover");
  if (portrait) {
    expect(url.pathname).toBe(source);
    expect(measurement.frameWidth).toBeLessThanOrEqual(420);
    expect(measurement.frameHeight).toBeCloseTo(measurement.frameWidth * 0.9, 1);
    expect(measurement.objectPosition).toBe("50% 38%");
    const original = await image.evaluate((element: HTMLImageElement) => {
      const frame = element.parentElement!;
      const style = getComputedStyle(element);
      const photo = element.getBoundingClientRect();
      const bounds = frame.getBoundingClientRect();
      // The centre of the seated pose is near x=702 in the 1536px source.
      const coachX = photo.left + photo.width * 702 / 1536;
      return {
        centred: Math.abs(coachX - (bounds.left + bounds.width / 2)) < 2,
        size: [element.naturalWidth, element.naturalHeight],
        filter: style.filter,
        mask: style.maskImage,
        corners: getComputedStyle(frame).borderRadius,
        overlay: getComputedStyle(frame, "::after").content,
      };
    });
    expect(original).toEqual({
      centred: true, size: [1536, 2048], filter: "none", mask: "none",
      corners: "16px", overlay: "none",
    });
  }
  expect(measurement.frameOverflow).toBe("hidden");

  const response = await page.request.get(url.href, {
    headers: { Accept: "image/avif,image/webp,image/*,*/*;q=0.8" },
  });
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toMatch(/^image\//);
  const bytes = (await response.body()).byteLength;
  expect(bytes).toBeLessThan(325 * 1024);
  return { ...measurement, bytes, source };
}

for (const theme of ["light", "dark"] as const) {
  test(`Stage 5A homepage coaching and photography with ${theme} system preference`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    let releaseImages!: () => void;
    const allowImages = new Promise<void>((resolve) => { releaseImages = resolve; });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "image") await allowImages;
      await route.continue();
    });

    const hero = page.locator("#hero");
    const approach = page.locator("#approach");
    const coach = page.getByRole("region", { name: "Meet Your Coach" });
    const cards = page.getByRole("region", { name: "Our Services" }).getByRole("article");
    const photos = [hero.getByRole("img"), approach.getByRole("img"), ...categories.map((_, index) => cards.nth(index).getByRole("img"))];
    const reservedFrames = [];
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await setSystemTheme(page, theme);
      await expect(cards).toHaveCount(categories.length);
      for (const photo of photos) {
        await expect(photo).toHaveCount(1);
        expect(await photo.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(0);
        const frame = await photoFrame(photo);
        expect(frame.width).toBeGreaterThan(0);
        expect(frame.height).toBeGreaterThan(0);
        reservedFrames.push(frame);
      }
    } finally {
      releaseImages();
    }

    await expect(hero.getByRole("heading", { level: 1 })).toHaveText("Nourishing Bodies & Sculpting Greatness.");
    await expect(hero.getByRole("link", { name: "Start Your Transformation" })).toHaveAttribute("href", /^\/transformation\?/);
    await expect(coach).toContainText("Ankit Yadav · Health & Wellness Coach | Exercise Professional.");
    await expect(coach.locator("img")).toHaveCount(0);
    await expect(coach.getByRole("listitem")).toHaveText([
      "ACSM-India Credentialed Personal Trainer",
      "Special Population Exercise Certification",
    ]);

    const header = page.locator("header");
    const menu = header.getByRole("button", { name: "Toggle menu" });
    if (await menu.isVisible()) {
      await menu.focus();
      await page.keyboard.press("Enter");
    }
    await header.getByRole("link", { name: "Services", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(header.getByRole("link", { name: "Our Approach", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/#approach");
    await expect(approach.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(coach).toContainText(/English and Hindi/i);
    await expect(coach).toContainText(/South Mumbai/i);
    await expect(coach.getByText("I’ve been training for nine years and coaching for five. I’ve worked one to one with 100+ clients and spent three of those five years coaching people with specific health or movement needs.", { exact: true })).toBeVisible();
    await expect(coach.getByText(/back to the research/i)).toBeVisible();
    await expect(approach).toContainText(/joy in being able to move/i);
    await expect(approach).toContainText(/people close to me struggle with everyday movement/i);
    await expect(approach).toContainText(/keep training on your own/i);

    const journey = page.getByRole("region", { name: "Your Journey with NutriSculpt" });
    await expect(journey.getByRole("listitem").first()).toContainText(/free call/i);
    await expect(journey).toContainText(/one[\s,-]+three[\s,-]+and six[- ]month/i);
    const contact = page.locator("#contact");
    await expect(contact.getByText(firstCall, { exact: true })).toBeVisible();
    const contactAction = contact.getByRole("link", enquiryLink);
    await expect(contactAction).toHaveAttribute("href", /^\/expert-connect\?/);
    await expect(contactAction).toHaveAccessibleDescription(firstCall);
    const footer = page.locator("footer");
    await expect(footer.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://www.instagram.com/nutrisculpt_official/");
    await expect(footer.getByRole("link", { name: "YouTube" })).toHaveAttribute("href", "https://www.youtube.com/@nutrisculpt_official");
    const email = footer.locator('a[href^="mailto:"]');
    await expect(email).toBeVisible();
    expect(await email.getAttribute("href") === "mailto:nutrisculpt.fit@gmail.com").toBe(true);

    const measurements = [];
    for (const [index, photo] of photos.entries()) {
      const measurement = await inspectPhoto(page, photo);
      expect(await photoFrame(photo)).toEqual(reservedFrames[index]);
      measurements.push(measurement);
    }
    expect(measurements[0].source).toBe("/coaching/ankit-gym.webp");
    for (const [index, [slug, title]] of categories.entries()) {
      const card = cards.nth(index);
      await expect(card.getByRole("heading", { level: 3 })).toHaveText(title);
      await expect(card.getByRole("link")).toHaveAttribute("href", new RegExp(`^/services/category/${slug}\\?`));
    }
    await expectNoOverflow(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`homepage-system-${theme}.png`), fullPage: true, scale: "css",
      mask: [email], maskColor: "#334155",
    });
    await writeFile(testInfo.outputPath("homepage-photos.json"), JSON.stringify(measurements, null, 2));
  });

  test(`Stage 5A five service pages and photo crops with ${theme} system preference`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.goto(`/services/category/${categories[0][0]}`);
    await setSystemTheme(page, theme);
    const records = [];
    for (const [slug, title] of categories) {
      await test.step(title, async () => {
        await page.goto(`/services/category/${slug}`);
        await expectDark(page);
        const detail = page.getByRole("main");
        await expect(detail).toHaveCount(1);
        await expect(detail.getByRole("heading", { level: 1 })).toHaveText(title);
        await expect(detail.getByText(serviceIntroductions[slug])).toBeVisible();
        const action = detail.getByRole("region", { name: "Ready to Work Toward Your Goals?" });
        const cta = action.getByRole("link", enquiryLink);
        await expect(action.getByText(firstCall, { exact: true })).toBeVisible();
        await expect(cta).toHaveAccessibleDescription(firstCall);
        await expect(cta).toHaveAttribute("href", new RegExp(`^/expert-connect\\?category=${slug}&`));

        if (slug === "metabolic-bone-health") {
          await expect(detail.getByRole("heading", { name: "Who I can help", exact: true })).toBeVisible();
          for (const term of ["metabolic", "cardiovascular", "respiratory", "bone", "joint", "neurological", "cancer treatment", "surgery"]) {
            await expect(detail).toContainText(new RegExp(`\\b${term}\\b`, "i"));
          }
          await expect(detail).not.toContainText(/coursework|my studies covered/i);
        }
        if (slug === "fitness-education-independence") {
          await expect(detail).toContainText(/(?:three|3)[– -](?:to[ -])?(?:six|6)[ -]months?/i);
          await expect(detail).toContainText(/one-to-one coaching/i);
        }

        const measurement = await inspectPhoto(page, detail.getByRole("img"));
        records.push({ slug, ...measurement });
        await expectNoOverflow(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: testInfo.outputPath(`${slug}-system-${theme}.png`), fullPage: true, scale: "css" });
      });
    }
    expect(new Set(records.map(({ source }) => source)).size).toBe(categories.length);
    await writeFile(testInfo.outputPath("service-photos.json"), JSON.stringify(records, null, 2));
  });

  test(`Stage 5A keyboard service enquiry journey with ${theme} system preference`, async ({ page }, testInfo) => {
    const slug = categories[0][0];
    await page.goto(`/services/category/${slug}?source=entry%3Acalculator-one-rm&back=%2Fone-rm`);
    await setSystemTheme(page, theme);
    const cta = page.locator("main").first().getByRole("link", enquiryLink);
    await cta.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(cta).not.toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cta).toBeFocused();
    expect(await cta.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`^.*?/expert-connect\\?category=${slug}&source=entry%3Acalculator-one-rm(?:&|$)`));
    await expectDark(page);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Let's Talk About Your Goals", level: 1 })).toBeVisible();
    await expect(page.getByLabel("Interested Service Category")).toHaveValue(slug);
    const form = page.locator("main form");
    const notice = form.getByText(firstCall, { exact: true });
    const submit = form.getByRole("button", { name: "Send My Enquiry" });
    await expect(notice).toBeVisible();
    await expect(submit).toBeVisible();
    await expect(submit).toHaveAccessibleDescription(firstCall);
    const noticeBounds = await notice.boundingBox();
    const submitBounds = await submit.boundingBox();
    expect(submitBounds!.y - (noticeBounds!.y + noticeBounds!.height)).toBeGreaterThanOrEqual(0);
    expect(submitBounds!.y - (noticeBounds!.y + noticeBounds!.height)).toBeLessThan(48);
    await expectNoOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`expert-connect-system-${theme}.png`), fullPage: true, scale: "css" });
  });

  for (const width of [320, 412]) {
    for (const textScale of [1, 2]) {
      test(`Expert Connect mobile readability at ${width}px with ${textScale * 100}% text with ${theme} system preference`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height: 915 });
        const [longestValue, longestName] = categories[1];
        const [nextValue, nextName] = categories[2];
        await page.goto(`/expert-connect?category=${longestValue}`);
        await setSystemTheme(page, theme);

        const form = page.locator("main form");
        const service = form.getByLabel("Interested Service Category");
        const selection = form.locator("#selected-service-summary");
        const goal = form.getByLabel("What would you like to achieve?");
        const guidance = form.locator("#primary-goal-help");
        const timeZone = form.getByLabel("Time zone (optional)", { exact: true });
        const discovery = form.getByLabel("How did you hear about NutriSculpt? (optional)", { exact: true });
        const normalGuidanceSize = await guidance.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
        if (textScale === 2) {
          await form.evaluate((element) => {
            const text = [...element.querySelectorAll<HTMLElement>("label, p, span, input, select, textarea, button")];
            // Apply text-only enlargement while retaining the 320px or 412px viewport and layout spacing.
            const sizes = text.map((node) => {
              const style = getComputedStyle(node);
              return { node, font: parseFloat(style.fontSize), line: parseFloat(style.lineHeight) };
            });
            for (const { node, font, line } of sizes) {
              node.style.fontSize = `${font * 2}px`;
              if (Number.isFinite(line)) node.style.lineHeight = `${line * 2}px`;
            }
          });
        }
        expect(await guidance.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBe(normalGuidanceSize * textScale);

        await expect(service).toHaveJSProperty("tagName", "SELECT");
        await expect(service).toHaveValue(longestValue);
        await expect(selection).toHaveText(longestName);
        const helpText = "Write one or two sentences about what you want to improve, achieve or learn. You might want to build strength, move more easily, work toward a pull-up or learn which exercises suit your goals.";
        await expect(goal).toHaveAccessibleDescription(helpText);
        await expect(guidance).toHaveText(helpText);

        for (const content of [selection, guidance]) {
          await expect(content).toBeVisible();
          const lines = await content.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const bounds = element.getBoundingClientRect();
            return [...range.getClientRects()].map((line) => line.left >= bounds.left - 1 && line.right <= bounds.right + 1);
          });
          expect(lines.length).toBeGreaterThan(1);
          expect(lines.every(Boolean)).toBe(true);
        }

        if (width === 412 && textScale === 1 && theme === "light") {
          await page.evaluate(async () => {
            await document.fonts.ready;
            const field = document.getElementById("selectedServiceCategory")!.parentElement!;
            window.scrollTo(0, window.scrollY + field.getBoundingClientRect().top - 120);
          });
          const clip = await page.evaluate(() => {
            const top = Math.floor(document.getElementById("selectedServiceCategory")!.parentElement!.getBoundingClientRect().top) - 12;
            const bottom = Math.ceil(document.getElementById("primaryGoal")!.parentElement!.getBoundingClientRect().bottom) + 10;
            return { x: 0, y: top, width: innerWidth, height: bottom - top };
          });
          await page.screenshot({ path: testInfo.outputPath("after-412-dark.png"), clip, scale: "css", animations: "disabled" });
        }

        await form.locator("#phoneNumber").focus();
        await page.keyboard.press("Tab");
        await expect(service).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(service).toHaveValue(nextValue);
        await expect(selection).toHaveText(nextName);
        await page.keyboard.press("ArrowUp");
        await expect(service).toHaveValue(longestValue);
        await expect(selection).toHaveText(longestName);

        await page.keyboard.press("Tab");
        await expect(goal).toBeFocused();
        const answer = "I want to practise lifting.";
        await page.keyboard.type(answer);
        await expect(goal).toHaveValue(answer);
        await expect(guidance).toBeVisible();
        await expect(goal).toHaveAccessibleDescription(helpText);
        await expect(form.getByText(`${answer.length}/500`, { exact: true })).toBeVisible();

        await expect(discovery).toBeVisible();
        await expect(discovery).toHaveJSProperty("tagName", "SELECT");
        await expect(discovery).toHaveJSProperty("required", false);
        await expect(discovery).toHaveValue("");
        await expect(discovery.locator('option:not([value=""])')).toHaveText([
          "Instagram", "YouTube", "Web search", "Recommendation", "Other social media", "Other",
        ]);
        await discovery.focus();
        await page.keyboard.press("Shift+Tab");
        await expect(discovery).not.toBeFocused();
        await page.keyboard.press("Tab");
        await expect(discovery).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(discovery.locator("option:checked")).toHaveText("Instagram");
        await page.keyboard.press("ArrowDown");
        await expect(discovery.locator("option:checked")).toHaveText("YouTube");
        await page.keyboard.press("Home");
        await expect(discovery).toHaveValue("");
        await expect(timeZone).toBeVisible();
        await expect(timeZone).toHaveValue("");
        expect(await page.evaluate(() => innerWidth)).toBe(width);
        await expectNoOverflow(page);
      });
    }
  }
}
