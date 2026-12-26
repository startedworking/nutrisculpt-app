import { expect, test, type Locator, type Page } from "@playwright/test";

async function narrow(page: Page, route: string, dark: boolean) {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(value => localStorage.setItem("darkMode", String(value)), dark);
  await page.goto(route);
  await expect(page.getByLabel(dark ? "Switch to light mode" : "Switch to dark mode")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

// Enlarge the rendered text without doubling padding or changing breakpoints.
async function enlarge(page: Page) {
  await page.evaluate(() => {
    const nodes = [...document.querySelectorAll<HTMLElement>("body *:not(svg):not(svg *)")]
      .filter(el => el.offsetWidth && (el.matches("button,select,input,label,legend,textarea") ||
        [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())))
      .map(el => ({ el, size: parseFloat(getComputedStyle(el).fontSize), line: parseFloat(getComputedStyle(el).lineHeight) }));
    for (const { el, size, line } of nodes) {
      el.style.fontSize = size * 2 + "px";
      if (line) el.style.lineHeight = line * 2 + "px";
    }
  });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
}

async function expectOutline(page: Page) {
  const main = page.getByRole("main");
  await expect(main).toHaveCount(1);
  await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
  const levels = await main.getByRole("heading").evaluateAll(nodes => nodes.map(n => Number(n.tagName[1])));
  expect(levels[0]).toBe(1);
  expect(levels.filter((level, i) => i && level > levels[i - 1] + 1)).toEqual([]);
}

async function expectSelection(control: Locator) {
  const complete = (await control.locator("option:checked").innerText()).trim();
  const summary = control.locator("xpath=following-sibling::*[1][@data-selected-value]");
  await expect(summary).toBeVisible();
  await expect(summary).toHaveText(complete);
  await expect(summary).toHaveAttribute("aria-hidden", "true");
  expect(await summary.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = el.getBoundingClientRect();
    return [...range.getClientRects()].every(r => r.left >= box.left - 1 && r.right <= box.right + 1);
  })).toBe(true);
}

for (const route of ["bmi", "calories", "macros", "one-rm", "ideal-weight", "water-intake", "heart-rate", "transformation", "privacy-policy"]) {
  test(route + " keeps skip navigation, heading order and narrow text reflow", async ({ page, isMobile }) => {
    await narrow(page, "/" + route, isMobile);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await expectOutline(page);
    await enlarge(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-size", "60px");
    if (route === "water-intake") {
      const imperial = page.getByRole("button", { name: /^Imperial/ });
      await imperial.focus();
      await page.keyboard.press("Space");
      await expect(imperial).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByLabel("Body weight (lbs)")).toBeVisible();
      await expectOutline(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }
  });
}

for (const route of ["calories", "macros"]) {
  test(route + " identifies the native choices independently of their values", async ({ page, isMobile }) => {
    await narrow(page, "/" + route, isMobile);
    const names = ["Physical Activity Level", route === "calories" ? "Goal" : "Choose Preset"];
    const session = await page.context().newCDPSession(page);
    const { nodes } = await session.send("Accessibility.getFullAXTree");
    expect(nodes.filter(n => n.role?.value === "combobox").map(n => n.name?.value)).toEqual(names);
    await session.detach();
    for (const name of names) {
      const field = page.getByRole("combobox", { name, exact: true });
      await expect(field).toHaveJSProperty("tagName", "SELECT");
      await field.focus();
      await page.keyboard.press("ArrowDown");
      await expect(field).toBeFocused();
      await expect(field).toHaveAccessibleName(name);
      if (name === names[0]) await expectSelection(field);
    }
    if (route === "macros") {
      await page.getByRole("radio", { name: "Enter manually" }).check();
      await page.getByLabel("Age", { exact: true }).fill("25");
      await page.locator("#nutrition-stage").selectOption("neither");
      await expect(page.getByRole("combobox", { name: "Physical Activity Level" })).toHaveCount(0);
      await page.getByRole("radio", { name: "Calculate from body stats" }).check();
      await page.getByRole("radio", { name: "Enter manually" }).check();
      await expect(page.locator("#nutrition-stage")).toHaveValue("");
      await page.getByRole("radio", { name: "Calculate from body stats" }).check();
      await expectSelection(page.getByRole("combobox", { name: "Physical Activity Level" }));
    }
  });
}

test("heart-rate reference follows keyboard changes and available space", async ({ page, isMobile }) => {
  await narrow(page, "/heart-rate", isMobile);
  await page.getByLabel("Age", { exact: true }).fill("40");
  await page.getByLabel(/Resting Heart Rate \(bpm\)/).fill("60");
  const method = page.getByRole("combobox", { name: "Heart rate reference method" });
  await expect(method).toHaveValue("percent");
  await expectSelection(method);
  await enlarge(page);
  await method.focus();
  await page.keyboard.press("ArrowDown");
  await expect(method).toHaveValue("hrr");
  await expectSelection(method);
  await page.keyboard.press("ArrowUp");
  await expect(method).toHaveValue("percent");
  await expectSelection(method);
  await expectOutline(page);
  await expect(page.locator('[data-chart="heart-rate"]').first()).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 900 });
  await expect(page.locator("#planner-method + [data-selected-value]")).toBeHidden();
});

test("maximum-length strength names, loads and the live result survive enlarged text", async ({ page, isMobile }) => {
  await narrow(page, "/one-rm", isMobile);
  await page.locator("#one-rm-exercise").selectOption("Other");
  const name = page.locator("#custom-exercise-name");
  const exercise = "W".repeat(Number(await name.getAttribute("maxlength")));
  await name.fill(exercise);
  await page.getByLabel("Weight (kg)").fill("100");
  await page.getByLabel("Reps Performed").fill("5");
  await expect(page.getByRole("heading", { name: exercise })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "112.5 kg" })).toHaveCount(1);
  await expect(page.locator('[data-chart="strength"] [data-series="60"]')).toBeVisible();
  await enlarge(page);
  await expectOutline(page);
  const values = page.locator("[data-result-value]");
  await expect(values.first()).toHaveText("112.5 kg");
  expect(await values.locator("span:first-child").evaluateAll(nodes => nodes.every(el => {
    const label = document.createRange();
    label.selectNodeContents(el);
    return label.getClientRects().length === 1;
  }))).toBe(true);
});

test("the enquiry service on tablet and long time zone on mobile remain readable", async ({ page, isMobile }) => {
  await narrow(page, "/expert-connect?category=metabolic-bone-health", isMobile);
  const zone = page.getByLabel("Time zone (optional)", { exact: true });
  const longest = await zone.locator("option").evaluateAll(options =>
    options.map(o => (o as HTMLOptionElement).value).sort((a,b) => b.length - a.length)[0]);
  await zone.selectOption(longest);
  await expectSelection(zone);
  await page.setViewportSize({ width: 768, height: 900 });
  await enlarge(page);
  await expectSelection(page.getByLabel("Interested Service Category"));
  await zone.selectOption("");
  await expect(page.locator("#clientTimeZone + [data-selected-value]")).toBeHidden();
});

for (const route of ["calories", "macros"]) {
  test(route + " keeps each number on one line in enlarged result cards", async ({ page, isMobile }) => {
    await narrow(page, "/" + route, isMobile);
    await page.setViewportSize({ width: route === "calories" ? 1024 : 768, height: 900 });
    if (route === "calories") {
      await page.getByLabel("Age", { exact: true }).fill("25");
      await page.getByLabel("Weight (kg)").fill("70");
      await page.getByLabel("Height(cm)").fill("170");
      await page.locator('[name="gender"][value="male"]').check();
      await page.getByLabel("Physical Activity Level").selectOption("active");
      await page.getByLabel("Goal", { exact: true }).selectOption("-250");
    } else {
      await page.getByRole("radio", { name: "Enter manually" }).check();
      await page.getByLabel("Age", { exact: true }).fill("25");
      await page.locator("#nutrition-stage").selectOption("neither");
      await page.getByLabel("Daily Calorie Target").fill("2000");
    }
    const numbers = page.locator("[data-result-value] span:first-child");
    await expect(numbers).toHaveText(route === "calories" ? ["2956", "1643"] : ["125", "225", "67"]);
    await enlarge(page);
    for (const number of await numbers.all()) {
      expect(await number.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length;
      })).toBe(1);
    }
  });
}

test("backwards focus in the enlarged share preview stays above the dialog content", async ({ page, isMobile }) => {
  await narrow(page, "/heart-rate", isMobile);
  await page.getByLabel("Age", { exact: true }).fill("40");
  const trigger = page.getByRole("button", { name: "Share calculator", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("img")).toBeVisible();
  await enlarge(page);
  await dialog.getByRole("radio", { name: "Include my results" }).check();
  await expect(dialog.getByRole("button", { name: "Download image" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Download image" }).focus();
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press("Shift+Tab");
    await expect.poll(() => dialog.evaluate(d => {
      const active = document.activeElement!;
      const b = active.getBoundingClientRect();
      return d.contains(active) && active.matches(":focus-visible") &&
        active.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    })).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
