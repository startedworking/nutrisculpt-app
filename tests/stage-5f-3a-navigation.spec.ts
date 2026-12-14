import { expect, test, type Locator, type Page } from "@playwright/test";

// A focusable link can still sit underneath the sticky navigation or outside a scroll panel.
async function expectExposed(control: Locator) {
  await expect(control).toBeFocused();
  await expect.poll(() => control.evaluate(el => {
    const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
    return left >= 0 && right <= innerWidth + 1 && top >= 0 && bottom <= innerHeight + 1 &&
      width > 1 && height > 1 && [top + 2, bottom - 2].every(y =>
        el.contains(document.elementFromPoint(left + width / 2, y)));
  })).toBe(true);
}

async function home(page: Page, width: number, height: number, dark = false) {
  await page.setViewportSize({ width, height });
  await page.addInitScript(value => localStorage.setItem("darkMode", String(value)), dark);
  await page.goto("/?source=entry%3Ahome-services");
  await expect(page.getByLabel(dark ? "Switch to light mode" : "Switch to dark mode")).toBeVisible();
  await page.waitForFunction(() => !!document.documentElement.style.getPropertyValue("--site-header-height"));
}

for (const dark of [false, true]) {
  test(`skip link bypasses navigation and preserves attribution in ${dark ? "dark" : "light"} mode`, async ({ page }) => {
    await home(page, dark ? 320 : 1366, 860, dark);
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await page.keyboard.press("Tab");
    await expectExposed(skip);
    await expect(skip).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\?source=entry%3Ahome-services#main-content$/);
    await expect(page.getByRole("main")).toBeFocused();
    await expect(page.locator("#main-content")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expectExposed(page.locator("#hero a").first());
    expect((await skip.boundingBox())!.width).toBeLessThan(2);
  });
}

for (const [width, height] of [[412, 915], [844, 390]]) {
  test(`mobile disclosure releases focus to the page and theme control at ${width}px`, async ({ page }) => {
    await home(page, width, height, width === 412);
    const toggle = page.getByRole("button", { name: "Toggle menu" });
    const panel = page.getByRole("navigation", { name: "Mobile navigation" });
    await expect(toggle).toHaveAttribute("aria-controls", "mobile-navigation");
    await expect(page.locator("#mobile-navigation")).toBeHidden();
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toHaveId("mobile-navigation");
    const links = panel.getByRole("link");
    await expect(links).toHaveCount(10);
    for (const link of await links.all()) {
      await page.keyboard.press("Tab");
      await expectExposed(link);
    }
    await page.keyboard.press("Tab");
    await expectExposed(page.locator("#hero a").first());
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Shift+Tab");
    await expectExposed(toggle);
    for (const key of ["Space", "Enter"]) {
      await page.keyboard.press(key);
      await page.keyboard.press("Tab");
      await expectExposed(links.first());
      await page.keyboard.press("Escape");
      await expectExposed(toggle);
      await expect(panel).toHaveCount(0);
    }
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expectExposed(toggle);
    await expect(panel).toBeVisible();
    await page.keyboard.press("Shift+Tab");
    await expectExposed(page.getByRole("button", { name: /Switch to/ }));
    await expect(panel).toHaveCount(0);
    await toggle.click();
    await page.mouse.click(4, 15);
    await expect(panel).toHaveCount(0);
    await toggle.click();
    await panel.getByRole("link", { name: "Our Approach" }).click();
    await expect(page).toHaveURL(/\/#approach$/);
    await expect(panel).toHaveCount(0);
    await expectBelowHeader(page.locator("#approach h2"));
  });
}

async function expectBelowHeader(heading: Locator) {
  await expect.poll(() => heading.evaluate(el => {
    const top = el.getBoundingClientRect().top;
    return top >= document.querySelector("header")!.getBoundingClientRect().bottom - 1 && top < innerHeight;
  })).toBe(true);
}

test("calculator menu keeps arrow shortcuts and a single Tab stop", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.name));
  await home(page, 1366, 768);
  const button = page.getByRole("button", { name: "Calculator menu" });
  const menu = page.getByRole("menu", { name: "Calculator menu" });
  const items = menu.getByRole("menuitem");
  await button.focus();
  await page.keyboard.press("Space");
  await expect(menu).toHaveId("calculator-links");
  await expect(button).toHaveAttribute("aria-controls", "calculator-links");
  await expect(items).toHaveCount(7);
  await expectExposed(items.first());
  for (const [key, index] of [["ArrowUp", 6], ["ArrowDown", 0], ["End", 6], ["Home", 0]] as const) {
    await page.keyboard.press(key);
    await expectExposed(items.nth(index));
  }
  await page.keyboard.press("Tab");
  await expectExposed(page.locator("header").getByRole("link", { name: "Connect to an Expert" }));
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("ArrowUp");
  await expectExposed(items.last());
  await page.keyboard.press("Shift+Tab");
  await expectExposed(page.locator("header").getByRole("link", { name: "Our Approach" }));
  await expect(menu).toHaveCount(0);
  await button.focus();
  await page.keyboard.press("ArrowDown");
  await expectExposed(items.first());
  await page.keyboard.press("Escape");
  await expectExposed(button);
  await page.keyboard.press("Enter");
  await page.mouse.click(5, 150);
  await expect(menu).toHaveCount(0);
  await button.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/\/bmi$/);
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // A resize notification from the departing header can arrive at the next paint.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(errors).toEqual([]);
});

test("resizing dismisses both navigation variants and recovers hidden focus", async ({ page }) => {
  await home(page, 1024, 800);
  const desktop = page.getByRole("button", { name: "Calculator menu" });
  const mobile = page.getByRole("button", { name: "Toggle menu" });
  await desktop.focus();
  await page.keyboard.press("Enter");
  await expectExposed(page.getByRole("menuitem").first());
  await page.setViewportSize({ width: 768, height: 800 });
  await expectExposed(mobile);
  await expect(mobile).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expectExposed(page.locator("#mobile-navigation a").first());
  await page.setViewportSize({ width: 1024, height: 800 });
  await expectExposed(desktop);
  await expect(desktop).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#mobile-navigation")).toBeHidden();
});

test("opening and dismissing sticky navigation preserves the current reading position", async ({ page }) => {
  for (const width of [320, 1366]) {
    await home(page, width, 844);
    const mobile = width === 320;
    const button = page.getByRole("button", { name: mobile ? "Toggle menu" : "Calculator menu" });
    await page.evaluate(() => window.scrollTo(0, 750));
    await button.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press(mobile ? "Tab" : "End");
    const last = mobile ? page.locator("#mobile-navigation a").first() : page.getByRole("menuitem").last();
    await expectExposed(last);
    expect(await page.evaluate(() => scrollY)).toBe(750);
    await page.keyboard.press("Escape");
    await expectExposed(button);
    expect(await page.evaluate(() => scrollY)).toBe(750);
  }
});

test("enlarged header and hero reflow without hiding text or the founder target", async ({ page, browserName }) => {
  for (const width of [320, 1024]) {
    await home(page, width, 800);
    await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll<HTMLElement>("header *, main *, footer *"))
        .filter(el => el.offsetWidth && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent?.trim()));
      const sizes = elements.map(el => {
        const s = getComputedStyle(el);
        return [parseFloat(s.fontSize), parseFloat(s.lineHeight)];
      });
      elements.forEach((el, i) => {
        el.style.fontSize = sizes[i][0] * 2 + "px";
        el.style.lineHeight = sizes[i][1] * 2 + "px";
      });
    });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (browserName === "chromium") {
      const session = await page.context().newCDPSession(page);
      const { nodes } = await session.send("Accessibility.getFullAXTree");
      await session.detach();
      const title = nodes.find(node => !node.ignored && node.role?.value === "heading");
      expect(title?.name?.value).toBe("Nourishing Bodies & Sculpting Greatness.");
    }
    expect(await page.locator("#hero h1, #hero p, #hero a").evaluateAll(elements =>
      elements.every(el => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return [...r.getClientRects()].every(box => box.left >= -1 && box.right <= innerWidth + 1);
      }))).toBe(true);
    const founder = page.getByRole("link", { name: "Meet Ankit, your coach" });
    await founder.focus();
    await page.keyboard.press("Enter");
    await expectBelowHeader(page.locator("#coach-title"));
    await expect(page.locator("#qualifications")).toBeFocused();
  }
});

test("draft articles share the public main landmark and skip destination", async ({ page }) => {
  for (const path of ["/privacy-policy", "/terms", "/disclaimer"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.locator("#main-content article h1")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expectExposed(page.getByRole("link", { name: "Skip to main content" }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
  }
});
