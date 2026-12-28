import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { closeCalculatorShare, openCalculatorShare, selectCalculatorResults } from "./fixtures/calculator-sharing";

const form = "/expert-connect?source=entry%3Acalculator-bmi&category=strength-fitness-performance";
const goal = "Learn a movement";
const unconfirmed = "We couldn't confirm whether your enquiry was received. Your details are still here, so you can try again.";

async function enquiries(page: Page, respond?: (route: Route, index: number) => Promise<void>) {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/expert-connect", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { snapshotAttachments: false } });
    sent.push(route.request().postDataJSON());
    if (respond) return respond(route, sent.length);
    return route.fulfill({ json: { success: true } });
  });
  await page.goto(form);
  await expect(page.locator("select#clientTimeZone")).toBeAttached();
  return sent;
}

async function complete(page: Page, contact = true) {
  await page.locator("#fullName").fill("Fixture");
  if (contact) await page.locator("#email").fill("fixture@example.invalid");
  await page.locator("#primaryGoal").fill(goal);
  await page.locator("#privacyConsent").check();
}

async function destination(loc: Locator) {
  await expect(loc).toBeFocused();
  await expect.poll(() => loc.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.top > document.querySelector("header")!.getBoundingClientRect().bottom &&
      rect.bottom < innerHeight && getComputedStyle(el).outlineStyle !== "none";
  })).toBe(true);
}

async function tabTo(page: Page, control: Locator) {
  for (let i = 0; i < 36 && !await control.evaluate(el => el === document.activeElement); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(control).toBeFocused();
}

test("empty enquiry links repeated attempts to the fields and retains keyboard corrections", async ({ page }) => {
  const sent = await enquiries(page);
  const send = page.locator("#enquiry-send");
  const heading = page.locator("#enquiry-errors");
  await tabTo(page, send);
  await page.keyboard.press("Enter");
  await destination(heading);
  await expect(heading).toHaveText("Please check 4 details");
  await expect(page.locator("form [role=alert]")).toHaveCount(0);
  await expect(page.locator("#primaryGoal")).toHaveAttribute("aria-describedby", "primary-goal-help primaryGoal-error");
  await page.keyboard.press("Tab");
  await expect(page.locator('a[href="#fullName"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await destination(page.locator("#fullName"));
  await page.keyboard.type("Fixture");
  await expect(page.locator("#fullName")).toBeFocused();
  await expect(page.locator("#fullName-error")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await destination(heading);
  await expect(heading).toHaveText("Please check 3 details");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await destination(page.locator("#email"));
  await page.keyboard.type("fixture@example.invalid");
  await expect(page.locator("#phoneNumber")).not.toHaveAttribute("aria-invalid", "true");
  await tabTo(page, page.locator("#primaryGoal"));
  await page.keyboard.type(goal);
  await expect(page.locator("#primaryGoal")).toHaveAttribute("aria-describedby", "primary-goal-help");
  await tabTo(page, page.locator("#privacyConsent"));
  await page.keyboard.press("Space");
  await expect(heading).toHaveCount(0);
  expect(sent).toHaveLength(0);
  await tabTo(page, send);
  await page.keyboard.press("Enter");
  await destination(page.locator("#enquiry-success"));
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ primaryGoal: goal, source: "entry:calculator-bmi", selectedServiceCategory: "strength-fitness-performance" });
  for (const key of ["under18Guardian", "discoverySource", "clientTimeZone", "snapshotAttachment"]) expect(sent[0]).not.toHaveProperty(key);
});

test("one missing alternative and invalid formats give linked guidance without losing optional choices", async ({ page }) => {
  const sent = await enquiries(page);
  const send = page.locator("#enquiry-send");
  await complete(page, false);
  await page.locator("#clientTimeZone").selectOption("Australia/Adelaide");
  await page.locator("#discoverySource").selectOption("instagram");
  await send.click();
  await destination(page.locator("#email"));
  for (const field of ["#email", "#phoneNumber"]) {
    await expect(page.locator(field)).toHaveAttribute("aria-describedby", "contact-help contact-error");
  }
  await page.locator("#email").fill("invalid");
  await page.locator("#phoneNumber").fill("abc");
  await page.locator("#ageGroup").selectOption("Under 18");
  await send.click();
  await destination(page.locator("#enquiry-errors"));
  await expect(page.locator("#email")).toHaveAccessibleDescription(/name@example.com/);
  await expect(page.locator("#phoneNumber")).toHaveAccessibleDescription(/Start with a digit/);
  await page.locator('a[href="#under18Guardian"]').click();
  await destination(page.locator("#under18Guardian"));
  await page.locator("#ageGroup").selectOption("");
  await expect(page.locator("#under18Guardian-error")).toHaveCount(0);
  await page.locator("#email").fill("");
  await page.locator("#phoneNumber").fill("0000000");
  await expect(page.locator("#enquiry-errors")).toHaveCount(0);
  expect(sent).toHaveLength(0);
  await send.click();
  await destination(page.locator("#enquiry-success"));
  expect(sent[0]).toMatchObject({ primaryGoal: goal, source: "entry:calculator-bmi", discoverySource: "instagram",
    selectedServiceCategory: "strength-fitness-performance", clientTimeZone: "Australia/Adelaide" });
  expect(sent[0]).not.toHaveProperty("under18Guardian");
});

test("Launch 2 opens the privacy notice by keyboard and requires fresh guardian confirmation", async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 320 : 412, height: 850 });
  const sent = await enquiries(page);
  await complete(page);
  const consent = page.locator("#privacyConsent");
  const link = page.getByRole("link", { name: "Read the privacy notice (opens in a new tab)" });
  await expect(consent).toHaveAccessibleDescription(/Read the privacy notice/);
  await expect(link).toHaveAttribute("href", "/privacy-policy");
  await consent.press("Tab");
  await expect(link).toBeFocused();
  const [notice] = await Promise.all([page.waitForEvent("popup"), link.press("Enter")]);
  await expect(notice.getByRole("heading", { level: 1, name: "Privacy Notice" })).toBeVisible();
  expect(await notice.evaluate(() => window.opener === null)).toBe(true);
  await notice.close();
  await expect(consent).toBeChecked();
  await expect(page.locator("#primaryGoal")).toHaveValue(goal);

  const age = page.locator("#ageGroup");
  await age.selectOption("Under 18");
  const guardian = page.locator("#under18Guardian");
  await expect(page.getByText(/provide their own contact information/)).toBeVisible();
  await guardian.check();
  await age.selectOption("Prefer not to say");
  await expect(guardian).toHaveCount(0);
  await age.selectOption("Under 18");
  await expect(guardian).not.toBeChecked();
  await page.locator("#enquiry-send").click();
  await destination(guardian);
  expect(sent).toHaveLength(0);
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator("#enquiry-send").click();
  await destination(page.locator("#enquiry-success"));
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ ageGroup: "Under 18", privacyConsent: true, under18Guardian: true });
  expect(sent[0]).not.toHaveProperty("snapshotAttachment");
});

test("progress blocks a second send, and an interrupted response retries the same details and key", async ({ page }) => {
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  const sent = await enquiries(page, async (route, index) => {
    if (index === 1) {
      await hold;
      return route.abort("failed");
    }
    return route.fulfill({ json: { success: true } });
  });
  await complete(page);
  await page.locator("#discoverySource").selectOption("instagram");
  await page.locator("#clientTimeZone").selectOption("Australia/Adelaide");
  const send = page.locator("#enquiry-send");
  await send.click();
  try {
    await expect(page.locator("main [role=status]")).toHaveText("Sending your enquiry…");
    await expect(send).toBeDisabled();
    await expect(page.locator("#primaryGoal")).toBeDisabled();
    await page.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
    await expect.poll(() => sent.length).toBe(1);
  } finally {
    release();
  }
  await expect(page.locator("form").getByRole("alert")).toHaveText(unconfirmed);
  await expect(send).toBeFocused();
  await expect(page.locator("#primaryGoal")).toHaveValue(goal);
  await expect(page.locator("#discoverySource")).toHaveValue("instagram");
  await expect(page.locator("#clientTimeZone")).toHaveValue("Australia/Adelaide");
  await send.press("Enter");
  await destination(page.locator("#enquiry-success"));
  expect(sent).toHaveLength(2);
  expect(sent[0].idempotencyKey).toBeTruthy();
  expect(sent[1]).toEqual(sent[0]);
});

test("server corrections, throttling, temporary unavailability and a conflict have distinct retry rules", async ({ page }) => {
  const unavailable = "Time zone saving is temporarily unavailable. Clear your time zone to send the enquiry, or try again later.";
  const wait = "Please wait a little before trying again. Your details are still here.";
  const responses: [number, string, string][] = [
    [400, "Please enter a valid email address.", "Please enter a valid email address."],
    [429, "A similar enquiry was recently submitted. Please wait before sending again.", wait],
    [429, "Please wait a moment before submitting again.", wait],
    [503, unavailable, unavailable],
    [413, "The enquiry is too large.", "Please check the details in your enquiry and try again."],
    [500, "Unable to save", unconfirmed],
    [200, "", unconfirmed],
    [409, "A different payload", "The details changed between attempts. Send again only if you want to make a separate enquiry."],
  ];
  const sent = await enquiries(page, (route, index) => {
    const result = responses[index - 1];
    return result ? route.fulfill({ status: result[0], json: { error: result[1] } }) : route.fulfill({ json: { success: true } });
  });
  await complete(page);
  await page.locator("#clientTimeZone").selectOption("Australia/Adelaide");
  const send = page.locator("#enquiry-send");
  for (const [index, [code, , text]] of responses.entries()) {
    await send.click();
    if (code === 400) {
      await destination(page.locator("#email"));
      await expect(page.locator("#email-error")).toHaveText(text);
      await page.locator("#email").fill("revised@example.invalid");
      await expect(page.locator("#email-error")).toHaveCount(0);
    } else {
      await expect.poll(() => sent.length).toBe(index + 1);
      await expect(page.locator("form").getByRole("alert")).toHaveText(text);
      await expect(send).toBeFocused();
    }
    await expect(page.locator("#primaryGoal")).toHaveValue(goal);
    await expect(page.locator("#enquiry-success")).toHaveCount(0);
  }
  await send.click();
  await destination(page.locator("#enquiry-success"));
  expect(sent).toHaveLength(responses.length + 1);
  expect(new Set(sent.slice(0, -1).map(item => item.idempotencyKey)).size).toBe(1);
  expect(sent.at(-1)!.idempotencyKey).not.toBe(sent[0].idempotencyKey);
});

async function assessment(page: Page) {
  await page.goto("/transformation");
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--site-header-height"));
  await page.locator("#transformation-gender-male").check();
  await page.locator("#transformation-age").fill("40");
  await page.locator("#transformation-height").fill("175");
  await page.locator("#transformation-weight").fill("70");
  await page.locator("#transformation-pal").selectOption("low_active");
  return page.getByRole("button", { name: /View My Fitness & Health Snapshot/ });
}

test("Snapshot sends focus to its summary and reveals a linked hidden measurement", async ({ page }) => {
  await page.goto("/transformation");
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--site-header-height"));
  const send = page.getByRole("button", { name: /View My Fitness & Health Snapshot/ });
  await send.click();
  const heading = page.locator("#assessment-errors");
  await destination(heading);
  await expect(heading).toHaveText("Please check 5 details");
  await expect(page.locator("form [role=alert]")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const radio = page.locator("#transformation-gender-male");
  await destination(radio);
  await expect(radio).toHaveAccessibleDescription(/coefficients.*Please select/);
  await page.keyboard.press("Space");
  await expect(radio).toBeFocused();
  const waist = page.locator("#transformation-waist");
  const toggle = page.locator("button[aria-controls]").filter({ hasText: /waist/i }).first();
  await toggle.click();
  await waist.fill("12");
  await toggle.click();
  await expect(waist).toBeHidden();
  await send.click();
  await destination(heading);
  await expect(waist).toBeVisible();
  await toggle.click();
  await page.locator('a[href="#transformation-waist"]').click();
  await destination(waist);
  await expect(waist).toHaveAccessibleDescription(/tape.*40-200/);
  await waist.fill("85");
  await expect(waist).toBeFocused();
  await expect(waist).toHaveAttribute("aria-describedby", "waist-help");
  await expect(radio).toBeChecked();
});

test("Snapshot preserves answers through correction, results, editing and deliberate reset", async ({ page }) => {
  const send = await assessment(page);
  const age = page.locator("#transformation-age");
  await age.fill("19");
  await send.click();
  await destination(age);
  await expect(age).toHaveAccessibleDescription(/ages 20 and above/);
  await age.fill("40");
  await expect(age).toBeFocused();
  await expect(page.locator("#assessment-errors")).toHaveCount(0);
  await send.click();
  const result = page.locator("#transformation-snapshot-title");
  await destination(result);
  await page.getByRole("button", { name: "Adjust Inputs" }).click();
  await destination(page.locator("#transformation-form-title"));
  await expect(age).toHaveValue("40");
  await expect(page.locator("#transformation-weight")).toHaveValue("70");
  await expect(page.locator("#transformation-pal")).toHaveValue("low_active");
  await send.click();
  await destination(result);
  await page.getByRole("button", { name: "Start Over" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start Over" }).click();
  await destination(page.locator("#transformation-form-title"));
  await expect(age).toHaveValue("");
  await expect(page.locator("#transformation-weight")).toHaveValue("");
  await expect(page.locator("#assessment-errors")).toHaveCount(0);
});

test("Snapshot targets missing inches, optional detailed minutes and collapsed resting heart rate", async ({ page }) => {
  const send = await assessment(page);
  await page.getByRole("button", { name: /^Imperial\b/ }).click();
  const inches = page.locator("#transformation-height-in");
  await expect(inches).not.toHaveValue("");
  await inches.fill("");
  await send.click();
  await destination(inches);
  await inches.fill("9");
  await page.getByRole("radio", { name: "Detailed breakdown" }).check();
  const minutes = page.locator("#transformation-detailed-moderate");
  await minutes.fill("-1");
  await send.click();
  await destination(minutes);
  await expect(minutes).toHaveAccessibleDescription(/Enter whole minutes/);
  await minutes.fill("30");
  const toggle = page.locator("button[aria-controls]").filter({ hasText: /resting heart rate/i }).first();
  await toggle.click();
  const resting = page.locator("#transformation-resting-hr");
  await resting.fill("29");
  await toggle.click();
  await send.click();
  await destination(resting);
  await expect(resting).toHaveAccessibleDescription(/30 to 120/);
  await resting.fill("");
  await send.click();
  await destination(page.locator("#transformation-snapshot-title"));
});

test("exercise and load entered before hydration survive with private sharing defaults", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.name));
  page.on("console", message => {
    if (/hydrat|Minified React error/i.test(message.text())) errors.push(message.type());
  });
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/_next/static/**", async route => {
    if (route.request().resourceType() === "script") await hold;
    await route.continue();
  });
  const picker = page.locator("#one-rm-exercise");
  const custom = page.locator("#custom-exercise-name");
  try {
    await page.goto("/one-rm", { waitUntil: "commit" });
    await picker.selectOption("Other");
    await page.locator("#one-rm-weight").fill("100");
    await page.locator("#one-rm-reps").fill("5");
    await expect(picker).toHaveValue("Other");
    await expect(custom).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--site-header-height"))).toBe("");
  } finally {
    release();
  }
  await page.waitForLoadState("load");
  await expect(custom).toBeVisible();
  await expect(picker).toHaveValue("Other");
  await expect(page.locator("#one-rm-weight")).toHaveValue("100");
  await expect(page.locator("#one-rm-reps")).toHaveValue("5");
  await custom.fill("Test Lift");
  await expect(page.getByRole("heading", { name: "Estimated 1RM Results" })).toBeVisible();
  const dialog = await openCalculatorShare(page);
  await expect(dialog.getByRole("radio", { name: /Share calculator/ })).toBeChecked();
  const preview = await selectCalculatorResults(dialog);
  await expect(preview).toHaveAttribute("alt", /Estimated one-rep maximum: 112\.5 kg/);
  await expect(preview).not.toHaveAttribute("alt", /Test Lift/);
  const consent = dialog.getByRole("checkbox", { name: /Include the exercise name/ });
  await expect(consent).not.toBeChecked();
  await consent.check();
  await expect(preview).toHaveAttribute("alt", /Test Lift/);
  await closeCalculatorShare(dialog);
  await page.locator("#one-rm-reps").fill("6");
  await openCalculatorShare(page);
  await selectCalculatorResults(dialog);
  await expect(consent).not.toBeChecked();
  await expect(preview).not.toHaveAttribute("alt", /Test Lift/);
  await closeCalculatorShare(dialog);
  await picker.selectOption({ index: 1 });
  await expect(custom).toHaveCount(0);
  await picker.selectOption("Other");
  await expect(custom).toHaveValue("");
  await picker.selectOption("");
  await expect(custom).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [route, label, invalid, valid] of [
  ["bmi", "Weight (kg)", "-2", "70"],
  ["calories", "Age", "15", "25"],
  ["macros", "Daily Calorie Target", "-30", "2000"],
  ["one-rm", "Reps Performed", "0", "5"],
  ["ideal-weight", "Age", "19", "25"],
  ["water-intake", "Body weight (kg)", "-1", "70"],
  ["heart-rate", "Age", "17", "40"],
]) {
  test(route + " associates a specific input error and clears it on correction", async ({ page }) => {
    await page.goto("/" + route);
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--site-header-height"));
    if (route === "macros") await page.getByRole("radio", { name: "Enter manually" }).check();
    const field = page.getByLabel(label, { exact: true });
    await field.fill(invalid);
    await field.press("Tab");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription(/\d+/);
    await field.fill(valid);
    await expect(field).toBeFocused();
    await expect(field).not.toHaveAttribute("aria-invalid", "true");
  });
}
