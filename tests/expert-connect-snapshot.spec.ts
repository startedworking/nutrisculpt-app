import { test, expect, type Page } from "@playwright/test";

const api = "/api/expert-connect";
const consent = /I agree that these selected results will be sent/;
const optIn = "Include selected Snapshot results";
const validAttachment = {
  version: 1, acknowledged: true, unitSystem: "metric", sections: { body: { bmi: 22.9 } },
};

async function interceptEnquiries(page: Page, options: { enabled?: boolean; failFirst?: boolean } = {}) {
  const posts: Record<string, unknown>[] = [];
  await page.route(`**${api}`, async (route) => {
    if (route.request().method() === "GET") {
      if (options.enabled === undefined) return route.continue();
      return route.fulfill({ json: { snapshotAttachments: options.enabled } });
    }
    posts.push(route.request().postDataJSON());
    if (options.failFirst && posts.length === 1) {
      return route.fulfill({ status: 500, json: { error: "Synthetic interrupted submission" } });
    }
    return route.fulfill({ json: { success: true, id: "synthetic-enquiry" } });
  });
  return posts;
}

async function makeSnapshot(page: Page, { suppressed = false, imperial = false } = {}) {
  await page.goto("/transformation?source=calculator-bmi");
  await page.locator('input[name="age"]').fill("40");
  await page.locator(`input[name="gender"][value="${suppressed ? "female" : "male"}"]`).check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.getByRole("radio", { name: "Detailed breakdown" }).click();
  await page.locator("#transformation-detailed-moderate").fill("173");
  await page.locator("#transformation-detailed-vigorous").fill("31");
  if (suppressed) {
    await page.getByRole("button", { name: /^Hydration & Health Considerations/ }).click();
    await page.locator("#transformation-medical-restriction").selectOption("yes");
    await page.locator("#transformation-life-stage").selectOption("pregnant");
  }
  await page.getByRole("button", { name: "View My Fitness & Health Snapshot" }).click();
  await expect(page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })).toBeVisible();
  if (imperial) {
    await page.getByRole("group", { name: "Measurement system" }).getByRole("button", { name: /^Imperial\b/ }).click();
  }
  return snapshotLink(page);
}

function snapshotLink(page: Page) {
  return page.locator('section[aria-labelledby="snapshot-next"]').getByRole("link", { name: "Connect to an Expert" });
}

async function followSnapshot(page: Page, link: Awaited<ReturnType<typeof makeSnapshot>>, enabled: boolean) {
  if (enabled) {
    await expect(link).toHaveAttribute("href", "/expert-connect?source=calculator-bmi&back=%2Ftransformation");
  } else {
    await expect(link).toHaveAttribute("href", /category=strength-fitness-performance&goal=strength/);
  }
  await link.click();
  await expect(page.getByRole("heading", { name: "Let's Talk About Your Goals" })).toBeVisible();
}

async function fillEnquiry(page: Page) {
  await page.locator("#fullName").fill("Synthetic Snapshot Tester");
  await page.locator("#email").fill("snapshot@example.invalid");
  await page.locator("#primaryGoal").fill("Exercise the local test form");
  await page.locator('input[name="privacyConsent"]').check();
}

async function submitEnquiry(page: Page) {
  await page.locator('button[type="submit"]').click();
}

for (const online of [false, true]) {
  test(`South Mumbai training area stays optional and is sent only for in-person coaching (online: ${online})`, async ({ page }) => {
    const posts = await interceptEnquiries(page, { enabled: false });
    await page.goto("/expert-connect");
    await fillEnquiry(page);
    const preference = page.locator("#coachingPreference");
    const area = page.getByLabel("Where in South Mumbai would you like to train? (optional)");
    await expect(area).toHaveCount(0);
    await preference.selectOption({ label: "In-person 1:1 coaching (South Mumbai)" });
    await expect(area).toHaveAccessibleDescription(/only in South Mumbai/);
    await expect(area).toHaveJSProperty("required", false);
    await area.fill("  Colaba  ");
    if (online) {
      await preference.selectOption("Online coaching");
      await expect(area).toHaveCount(0);
    }
    await submitEnquiry(page);
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]).toMatchObject({
      coachingPreference: online ? "Online coaching" : "In-person 1:1 coaching",
      city: online ? "" : "Colaba",
    });
  });
}

test("production defaults off, retains the original referral and rejects injected attachments", async ({ page, request }) => {
  const status = await request.get(api);
  expect(await status.json()).toEqual({ snapshotAttachments: false });
  expect(status.headers()["cache-control"]).toBe("no-store");
  const rejected = await request.post(api, { data: { privacyConsent: true, snapshotAttachment: validAttachment } });
  expect(rejected.status()).toBe(400);
  expect(await rejected.json()).toEqual({ error: "Snapshot attachments are unavailable." });

  const posts = await interceptEnquiries(page);
  await followSnapshot(page, await makeSnapshot(page), false);
  await expect(page.getByRole("checkbox", { name: optIn })).toHaveCount(0);
  await fillEnquiry(page);
  await submitEnquiry(page);
  await expect(page.getByText(/Your enquiry has been received/)).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({ primaryGoalCategory: "strength", source: "calculator-bmi" });
  expect(posts[0]).not.toHaveProperty("snapshotAttachment");
});

test("direct enquiries do not request attachment availability or include a Snapshot", async ({ page }) => {
  const availability: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === api && request.method() === "GET") availability.push(request.url());
  });
  const posts = await interceptEnquiries(page, { enabled: true });
  await page.goto("/expert-connect");
  await expect(page.getByRole("checkbox", { name: optIn })).toHaveCount(0);
  await fillEnquiry(page);
  await submitEnquiry(page);
  await expect(page.getByText(/Your enquiry has been received/)).toBeVisible();
  expect(availability).toEqual([]);
  expect(posts[0]).not.toHaveProperty("snapshotAttachment");
});

for (const action of ["decline", "select none", "remove", "reload"]) {
  test(`enabled Snapshot enquiry without attachment after ${action}`, async ({ page }) => {
    const posts = await interceptEnquiries(page, { enabled: true });
    await followSnapshot(page, await makeSnapshot(page), true);
    const include = page.getByRole("checkbox", { name: optIn });
    await expect(include).not.toBeChecked();
    if (action === "select none" || action === "remove") await include.check();
    if (action === "select none") {
      await expect(page.getByRole("checkbox", { name: "Body Measurements" })).not.toBeChecked();
      await expect(page.getByRole("checkbox", { name: consent })).toHaveCount(0);
    }
    if (action === "remove") {
      await page.getByRole("checkbox", { name: "Body Measurements" }).check();
      await page.getByRole("checkbox", { name: consent }).check();
      await page.getByRole("button", { name: "Remove Snapshot from this form" }).click();
    }
    if (action === "reload") await page.reload();
    if (action === "remove" || action === "reload") {
      await expect(include).toHaveCount(0);
      await expect(page.getByRole("link", { name: "return to the assessment" })).toHaveAttribute("href", /\/transformation/);
    }
    await fillEnquiry(page);
    await submitEnquiry(page);
    await expect(page.getByText(/Your enquiry has been received/)).toBeVisible();
    expect(posts).toHaveLength(1);
    expect(posts[0]).not.toHaveProperty("snapshotAttachment");
    expect(posts[0].primaryGoalCategory).toBe("");
  });
}

test("only acknowledged numerical selections are sent, and retry keeps an identical payload", async ({ page, context }) => {
  const posts = await interceptEnquiries(page, { enabled: true, failFirst: true });
  const traffic: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname !== api) traffic.push(request.url() + (request.postData() ?? ""));
  });
  page.on("console", (message) => errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await followSnapshot(page, await makeSnapshot(page, { imperial: true }), true);
  await page.getByRole("checkbox", { name: optIn }).check();
  await page.getByRole("checkbox", { name: "Body Measurements" }).check();
  await page.getByRole("checkbox", { name: "Physical Activity" }).check();
  await expect(page.getByText("22.9 kg/m²", { exact: true })).toBeVisible();
  await expect(page.getByText("235 moderate-equivalent min/week", { exact: true })).toBeVisible();
  await expect(page.getByText("Measurement system: Imperial")).toBeVisible();
  await expect(page.getByText(/BMI does not directly measure body fat/)).toBeVisible();
  expect(posts).toEqual([]);
  const storage = await page.evaluate(() => JSON.stringify({
    local: { ...localStorage }, session: { ...sessionStorage }, url: location.href, cookie: document.cookie,
  }));
  const forbidden = /snapshotAttachment|moderate-equivalent|waistRatio|"bmi"|22\.9|(?:^|[?&])goal=/i;
  expect(storage).not.toMatch(forbidden);
  await fillEnquiry(page);
  await submitEnquiry(page);
  await expect(page.getByText(/Confirm permission to share these results/)).toBeVisible();
  expect(posts).toHaveLength(0);
  await page.getByRole("checkbox", { name: consent }).check();
  await submitEnquiry(page);
  await expect(page.locator("form").getByRole("alert")).toHaveText(
    "We couldn't confirm whether your enquiry was received. Your details are still here, so you can try again."
  );
  await expect(page.getByRole("checkbox", { name: consent })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: consent })).toBeChecked();
  await submitEnquiry(page);
  await expect(page.getByText(/Your enquiry has been received/)).toBeVisible();
  expect(posts).toHaveLength(2);
  expect(posts[1]).toEqual(posts[0]);
  expect(posts[0].snapshotAttachment).toEqual({
    version: 1, acknowledged: true, unitSystem: "imperial",
    sections: { body: { bmi: 22.9 }, activity: { equivalent: 235 } },
  });
  expect([...traffic, ...errors, JSON.stringify(await context.cookies())].join("\n")).not.toMatch(forbidden);
});

test("suppressed results are never offered, and edit and navigation invalidate the handoff", async ({ page }) => {
  await interceptEnquiries(page, { enabled: true });
  await followSnapshot(page, await makeSnapshot(page, { suppressed: true }), true);
  await page.getByRole("checkbox", { name: optIn }).check();
  await expect(page.getByRole("checkbox", { name: "Energy & Nutrition" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Body Measurements" }).check();
  await page.getByRole("link", { name: "Back", exact: false }).first().click();
  await expect(page).toHaveURL(/\/transformation/);
  await expect(page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })).toBeVisible();
  await page.getByRole("button", { name: /Adjust Inputs/ }).click();
  await page.locator('input[name="weight"]').fill("72");
  await page.getByRole("button", { name: "View My Fitness & Health Snapshot" }).click();
  await followSnapshot(page, snapshotLink(page), true);
  await page.getByRole("checkbox", { name: optIn }).check();
  await page.getByRole("checkbox", { name: "Body Measurements" }).check();
  await expect(page.getByText("23.5 kg/m²", { exact: true })).toBeVisible();
  await expect(page.getByText("22.9 kg/m²", { exact: true })).toHaveCount(0);
});

test("an attachment is withheld when availability changes before submission", async ({ page }) => {
  const posts = await interceptEnquiries(page, { enabled: true });
  await followSnapshot(page, await makeSnapshot(page), true);
  await page.getByRole("checkbox", { name: optIn }).check();
  await page.getByRole("checkbox", { name: "Body Measurements" }).check();
  await page.getByRole("checkbox", { name: consent }).check();
  await page.route(`**${api}`, (route) => route.request().method() === "GET"
    ? route.fulfill({ json: { snapshotAttachments: false } })
    : route.fallback());
  await fillEnquiry(page);
  await submitEnquiry(page);
  await expect(page.getByText(/Snapshot sharing is currently unavailable/)).toBeVisible();
  expect(posts).toEqual([]);
  await submitEnquiry(page);
  await expect(page.getByText(/Your enquiry has been received/)).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(posts[0]).not.toHaveProperty("snapshotAttachment");
});
