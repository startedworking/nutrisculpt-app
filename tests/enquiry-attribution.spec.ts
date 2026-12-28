import { fork, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createSessionToken } from "../lib/admin-auth.js";

const categories = [
  "strength-fitness-performance", "metabolic-bone-health", "pain-posture-movement",
  "functional-fitness-life-stages", "fitness-education-independence",
];
const calculators = ["bmi", "calories", "macros", "one-rm", "ideal-weight", "water-intake", "heart-rate"];
const selectedCategory = "fitness-education-independence";
const api = "/api/expert-connect";
const syntheticAdmin = "attribution-admin@example.invalid";
const sessionSecret = randomBytes(32).toString("hex");
let worker: ChildProcess;
let origin: string;
const saved = new Map<string, { source: string; category: string }>();
let forwarded: { source: string; selectedServiceCategory: string } | undefined;
let forwardingCount = 0;

test.beforeAll(async () => {
  const systemEnv = Object.fromEntries(
    ["PATH", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "TEMP", "TMP", "TMPDIR"]
      .filter((key) => process.env[key])
      .map((key) => [key, process.env[key]]),
  );
  worker = fork(path.resolve("tests/fixtures/snapshot-test-server.cjs"), [], {
    env: {
      ...systemEnv, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: "postgresql://fixture:fixture@offline.invalid/enquiries",
      DATABASE_URL_POOLED: "", ENQUIRY_TRUSTED_IP_HEADER: "x-fixture-client-ip",
      GOOGLE_APPS_SCRIPT_URL: "https://forwarding.invalid/synthetic",
      GOOGLE_APPS_SCRIPT_FORWARDING_ENABLED: "true",
      ENQUIRY_FINGERPRINT_SECRET: randomBytes(32).toString("hex"),
      SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED: "false",
      ADMIN_EMAIL: syntheticAdmin, ADMIN_SESSION_SECRET: sessionSecret,
      ADMIN_PASSWORD_HASH: "unused-by-signed-fixture-session",
    },
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  origin = await new Promise((resolve, reject) => {
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("Offline attribution server exited.")));
    worker.once("message", (message: { origin?: string; error?: string }) => {
      if (message.origin) resolve(message.origin);
      else reject(new Error(message.error ?? "The attribution server did not report an origin."));
    });
  });
  worker.on("message", (message: { persisted?: { id: string; source: string; category: string }; forwarded?: typeof forwarded }) => {
    if (message.persisted) {
      const { id, source, category } = message.persisted;
      saved.set(id, { source, category });
    }
    if (message.forwarded) {
      forwarded = message.forwarded;
      forwardingCount += 1;
    }
  });
});

test.afterAll(async () => {
  if (!worker?.connected) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => worker.kill(), 5000);
    worker.once("exit", () => { clearTimeout(timer); resolve(); });
    worker.disconnect();
  });
});

function expertOnService(page: Page) {
  return page.getByRole("region", { name: "Ready to Work Toward Your Goals?", exact: true })
    .getByRole("link", { name: "Connect to an Expert", exact: true });
}

function snapshotSteps(page: Page) {
  return page.locator('section[aria-labelledby="snapshot-next"]');
}

async function completeSnapshot(page: Page) {
  await page.locator('input[name="age"]').fill("40");
  await page.locator('input[name="gender"][value="male"]').check();
  await page.locator('input[name="height"]').fill("175");
  await page.locator('input[name="weight"]').fill("70");
  await page.locator('select[name="palCategory"]').selectOption("low_active");
  await page.locator('select[name="primaryGoal"]').selectOption("strength");
  await page.getByRole("button", { name: "View My Fitness & Health Snapshot" }).click();
  await expect(page.getByRole("heading", { name: "Your Fitness & Health Snapshot" })).toBeVisible();
}

async function fillForm(page: Page, category: string) {
  await expect(page.getByRole("heading", { name: "Let's Talk About Your Goals" })).toBeVisible();
  await page.locator("#fullName").fill("Synthetic Attribution Tester");
  await page.locator("#email").fill("attribution@example.invalid");
  await page.locator("#primaryGoal").fill("Exercise the local attribution fixture");
  await page.locator("#selectedServiceCategory").selectOption(category);
  await page.locator('input[name="privacyConsent"]').check();
}

async function submit(page: Page, source: string, category = selectedCategory) {
  const [response] = await Promise.all([
    page.waitForResponse((reply) => new URL(reply.url()).pathname === api && reply.request().method() === "POST"),
    page.locator('button[type="submit"]').click(),
  ]);
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result).toEqual({ success: true, id: expect.any(String) });
  const { id } = result;
  expect(id).toEqual(expect.any(String));
  await expect.poll(() => saved.get(id)).toEqual({ source, category });
  await expect(page.getByText(/Your enquiry has been received/)).toBeVisible();
  expect(response.request().postDataJSON()).not.toHaveProperty("snapshotAttachment");
  return id as string;
}

async function loseFirstSubmissionResponse(page: Page) {
  const savedSubmission = { attempts: [] as Record<string, unknown>[], id: "" };
  await page.route(`**${api}`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    savedSubmission.attempts.push(route.request().postDataJSON());
    if (savedSubmission.attempts.length !== 1) return route.continue();
    const original = await route.fetch();
    expect(original.status()).toBe(200);
    const body = await original.json();
    expect(body).toEqual({ success: true, id: expect.any(String) });
    savedSubmission.id = body.id;
    await route.fulfill({ status: 503, json: { error: "Synthetic retry required." } });
  });
  return savedSubmission;
}

for (const id of calculators) {
  test(`${id} calculator CTA saves its own origin after selecting another service`, async ({ page }) => {
    await page.goto(`${origin}/${id}`);
    await page.locator('[data-next-step-card="expert"] a').click();
    await fillForm(page, selectedCategory);
    await submit(page, `entry:calculator-${id}`);
  });
}

for (const [index, slug] of categories.entries()) {
  test(`${slug} service detail saves its origin independently of the chosen service`, async ({ page }) => {
    await page.goto(`${origin}/services/category/${slug}`);
    await expertOnService(page).click();
    await expect(page.locator("#selectedServiceCategory")).toHaveValue(slug);
    const category = categories[(index + 1) % categories.length];
    await fillForm(page, category);
    await submit(page, `entry:service:${slug}`, category);
  });

  test(`${slug} homepage card saves Homepage and the specific card`, async ({ page }) => {
    await page.goto(`${origin}/#services`);
    await page.locator("#services article").nth(index).getByRole("link", { name: /Explore Service/ }).click();
    await expertOnService(page).click();
    await fillForm(page, "not-sure");
    await submit(page, `entry:home-service:${slug}`, "not-sure");
  });
}

test("homepage hero Snapshot origin survives a service and return round-trip", async ({ page }) => {
  await page.goto(origin);
  await page.locator("#hero").getByRole("link", { name: "Start Your Transformation" }).click();
  await completeSnapshot(page);
  await snapshotSteps(page).getByRole("link", { name: "Explore This Service" }).click();
  await expertOnService(page).click();
  await page.getByRole("link", { name: "← Back", exact: true }).click();
  await page.getByRole("link", { name: "Back to Fitness Snapshot" }).click();
  await expect(page).toHaveURL(`${origin}/transformation?source=entry%3Ahome-hero`);
  await snapshotSteps(page).getByRole("link", { name: "Connect to an Expert" }).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:home-hero");
});

test("homepage hero services link retains its origin across the directory and detail", async ({ page }) => {
  await page.goto(origin);
  await page.locator("#hero").getByRole("link", { name: "Explore Our Services" }).click();
  const service = page.locator("#services article").nth(1).getByRole("link", { name: /Explore Service/ });
  await expect(service).toHaveAttribute("href", /[?&]source=entry%3Ahome-services(?:&|$)/);
  await service.click();
  await expertOnService(page).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:home-services");
});

test("homepage Snapshot feature remains distinct from the homepage hero", async ({ page }) => {
  await page.goto(origin);
  await page.getByRole("link", { name: "Get My Fitness & Health Snapshot" }).click();
  await completeSnapshot(page);
  await snapshotSteps(page).getByRole("link", { name: "Connect to an Expert" }).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:home-snapshot");
});

test("standalone Snapshot remains the origin when browsing all services", async ({ page }) => {
  await page.goto(`${origin}/transformation`);
  await completeSnapshot(page);
  await snapshotSteps(page).getByRole("link", { name: "Explore all NutriSculpt services" }).click();
  await page.locator("#services article").first().getByRole("link", { name: /Explore Service/ }).click();
  await expertOnService(page).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:snapshot");
});

test("calculator origin survives Snapshot and service navigation through submission", async ({ page }) => {
  await page.goto(`${origin}/bmi`);
  await page.locator('[data-next-step-card="snapshot"] a').click();
  await completeSnapshot(page);
  await snapshotSteps(page).getByRole("link", { name: "Explore This Service" }).click();
  await expertOnService(page).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:calculator-bmi");
});

test("global header starts a new journey from a service reached by a calculator", async ({ page, isMobile }) => {
  await page.goto(`${origin}/heart-rate`);
  await page.locator('[data-next-step-card="service"] a').click();
  if (isMobile) await page.getByRole("button", { name: "Toggle menu" }).click();
  const nav = isMobile ? page.getByRole("navigation", { name: "Mobile navigation" }) : page.locator("header");
  await nav.getByRole("link", { name: "Connect to an Expert" }).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:header");
});

test("footer enquiry saves the footer instead of the homepage CTA", async ({ page }) => {
  await page.goto(origin);
  await page.locator("footer").getByRole("link", { name: "Connect to an Expert" }).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:footer");
});

test("homepage contact keeps its attribution through invalid input and a retried submission", async ({ page }) => {
  const attempts: { source: string; idempotencyKey: string }[] = [];
  await page.route(`**${api}`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempts.push(route.request().postDataJSON());
    if (attempts.length === 1) return route.fulfill({ status: 503, json: { error: "Synthetic retry required." } });
    return route.continue();
  });
  await page.goto(`${origin}/#contact`);
  await page.locator("#contact").getByRole("link", { name: "Connect to an Expert" }).click();
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText("Full name is required.")).toBeVisible();
  expect(attempts).toHaveLength(0);
  await fillForm(page, selectedCategory);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText("Synthetic retry required.")).toBeVisible();
  await submit(page, "entry:home-contact");
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[1]).toMatchObject({ source: "entry:home-contact", idempotencyKey: expect.any(String) });
});

test("direct form loading and a category prefill never manufacture a service origin", async ({ page }) => {
  await page.goto(`${origin}/expert-connect?category=metabolic-bone-health&utm_source=external`);
  await expect(page.locator("#selectedServiceCategory")).toHaveValue("metabolic-bone-health");
  await fillForm(page, selectedCategory);
  await submit(page, "entry:direct");
});

test("a legacy service redirect reaches the canonical service entry point", async ({ page }) => {
  await page.goto(`${origin}/services/senior-fitness`);
  await expect(page).toHaveURL(`${origin}/services/category/metabolic-bone-health`);
  await expertOnService(page).click();
  await fillForm(page, selectedCategory);
  await submit(page, "entry:service:metabolic-bone-health");
});

test("a legacy bookmark retains its tag and an authenticated detail keeps origin and service separate", async ({ page, request }) => {
  await page.goto(`${origin}/expert-connect?source=calculator-bmi`);
  await fillForm(page, selectedCategory);
  const id = await submit(page, "calculator-bmi");
  const detail = await request.post(`${origin}/api/admin/enquiries`, {
    headers: { Cookie: `ns_admin_session=${createSessionToken(syntheticAdmin, sessionSecret)}` }, data: { id },
  });
  expect(detail.status()).toBe(200);
  expect(detail.headers()["cache-control"]).toBe("no-store, private");
  expect((await detail.json()).enquiry).toMatchObject({ id, source: "calculator-bmi", selectedServiceCategory: selectedCategory });
});

test("duplicated or unknown URL attribution stays unknown through submission", async ({ page }) => {
  for (const search of ["source=entry%3Aheader&source=entry%3Afooter", "source=https%3A%2F%2Foutside.invalid%2Freferral", "source="]) {
    await page.goto(`${origin}/expert-connect?${search}`);
    await fillForm(page, selectedCategory);
    await submit(page, "entry:unknown");
  }
});

test("Launch 2 rejects invalid permission, guardian and age data before storage or forwarding", async ({ request }) => {
  const savedBefore = saved.size;
  const sentBefore = forwardingCount;
  const payload = {
    fullName: "Synthetic Guardian", email: "guardian@example.invalid", primaryGoal: "Ask about coaching",
    idempotencyKey: randomUUID(), privacyConsent: true,
  };
  const minor = { ...payload, ageGroup: "Under 18" };
  const url = origin + api;
  const reject = async (data: Record<string, unknown>, message: RegExp) => {
    const response = await request.post(url, { data });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: expect.stringMatching(message) });
  };
  for (const value of [undefined, null, false, 0, 1, "true", "false", [true], {}]) {
    await reject({ ...payload, privacyConsent: value }, /confirm we may use your details/);
    await reject({ ...minor, under18Guardian: value }, /parent or guardian/);
  }
  for (const ageGroup of [["Under 18"], {}, 18, "unknown"]) {
    await reject({ ...payload, ageGroup }, /age group/);
  }
  const guardian = { ...minor, under18Guardian: true };
  await reject({ ...guardian, privacyConsent: false }, /confirm we may use your details/);
  await reject({ ...guardian, ageGroup: " Under 18 ", snapshotAttachment: {} }, /without Snapshot results/);
  expect(saved.size).toBe(savedBefore);
  expect(forwardingCount).toBe(sentBefore);

  // The rejected attempts must leave the same key available for a corrected submission.
  const accepted = await request.post(url, { data: guardian });
  expect(accepted.status()).toBe(200);
  const result = await accepted.json();
  expect(result).toEqual({ success: true, id: expect.any(String) });
  await expect.poll(() => saved.has(result.id)).toBe(true);
  await expect.poll(() => forwardingCount).toBe(sentBefore + 1);
  expect(forwarded).toMatchObject({ ageGroup: "Under 18" });
  for (const key of ["privacyConsent", "under18Guardian", "snapshotAttachment"]) {
    expect(forwarded).not.toHaveProperty(key);
  }
  await reject({ ...guardian, under18Guardian: false }, /parent or guardian/);
  await reject({ ...guardian, privacyConsent: "true" }, /confirm we may use your details/);
  const replay = await request.post(url, { data: guardian });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(result);
  expect(saved.size).toBe(savedBefore + 1);
  expect(forwardingCount).toBe(sentBefore + 1);
});

test("Launch 2 keeps webhook responses and failures private and allows optional ages", async ({ request }) => {
  const savedBefore = saved.size;
  const sentBefore = forwardingCount;
  for (const [ageGroup, email] of [
    [undefined, "omitted@example.invalid"], ["", "blank@example.invalid"],
    ["Prefer not to say", "rejected@example.invalid"], ["30–44", "unavailable@example.invalid"],
  ] as const) {
    const data = {
      fullName: "Synthetic Contact", email, ageGroup, primaryGoal: "Ask about coaching",
      idempotencyKey: randomUUID(), privacyConsent: true,
    };
    const response = await request.post(origin + api, { data });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ success: true, id: expect.any(String) });
    const replay = await request.post(origin + api, { data });
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toEqual(body);
  }
  await expect.poll(() => forwardingCount).toBe(sentBefore + 4);
  expect(saved.size).toBe(savedBefore + 4);
});

test("Launch 2 limits a trusted enquiry IP independently of other visitors", async ({ request }) => {
  const savedBefore = saved.size;
  const sentBefore = forwardingCount;
  const post = (ip: string) => request.post(origin + api, {
    headers: { "x-fixture-client-ip": ip },
    data: {
      fullName: "Synthetic Contact", email: randomUUID() + "@example.invalid", primaryGoal: "Ask about coaching",
      idempotencyKey: randomUUID(), privacyConsent: true,
    },
  });
  for (let i = 0; i < 5; i++) expect((await post("192.0.2.10")).status()).toBe(200);
  const limited = await post("192.0.2.10");
  expect(limited.status()).toBe(429);
  expect(Number(limited.headers()["retry-after"])).toBeGreaterThan(0);
  expect(Number(limited.headers()["retry-after"])).toBeLessThanOrEqual(300);
  expect((await post("192.0.2.11")).status()).toBe(200);
  await expect.poll(() => forwardingCount).toBe(sentBefore + 6);
  expect(saved.size).toBe(savedBefore + 6);
});

test("API stores only allowlisted origin codes and keeps detailed attribution out of forwarding", async ({ request }) => {
  const payload = {
    fullName: "Synthetic API Attribution Tester", email: "api-attribution@example.invalid",
    selectedServiceCategory: selectedCategory, primaryGoal: "Check the API attribution allowlist", privacyConsent: true,
  };
  for (const [fields, source, forwardedSource] of [
    [{}, "entry:unknown", "other"],
    [{ source: "entry:header-extra", discoverySource: "synthetic-referral" }, "entry:unknown", "other"],
    [{ source: ["entry:header"] }, "entry:unknown", "other"],
    [{ entrySource: "homepage" }, "homepage", "homepage"],
    [{ source: "entry:home-service:functional-fitness-life-stages" }, "entry:home-service:functional-fitness-life-stages", "homepage"],
  ] as const) {
    const response = await request.post(`${origin}${api}`, { data: { ...payload, idempotencyKey: randomUUID(), ...fields } });
    expect(response.status()).toBe(200);
    const { id } = await response.json();
    await expect.poll(() => saved.get(id)).toEqual({ source, category: selectedCategory });
    await expect.poll(() => forwarded).toMatchObject({ source: forwardedSource, selectedServiceCategory: selectedCategory });
    expect(forwarded).not.toHaveProperty("discoverySource");
  }
});

test.describe("Stage 5B client time zone", () => {
  test.use({ timezoneId: "America/New_York" });

  test("is optional and can be explicitly chosen and cleared by keyboard", async ({ page, request }, testInfo) => {
    await page.goto(`${origin}/expert-connect?category=metabolic-bone-health&source=entry%3Acalculator-bmi`);
    const picker = page.getByRole("combobox", { name: "Time zone (optional)" });
    const deviceZone = page.getByRole("button", { name: "Use device time zone", exact: true });
    await expect(picker).toHaveValue("");
    await expect(picker).toHaveAccessibleDescription(/schedul|consultation/i);
    await expect(page.locator("#selectedServiceCategory")).toHaveValue("metabolic-bone-health");
    await expect(page.locator("#primaryGoal")).toHaveAccessibleDescription(/Write one or two sentences/);
    await deviceZone.focus();
    await page.keyboard.press("Enter");
    await expect(picker).toHaveValue("America/New_York");
    await picker.locator("..").screenshot({ path: testInfo.outputPath("public-time-zone.png"), scale: "css", animations: "disabled" });
    await picker.focus();
    await page.keyboard.press("Home");
    await expect(picker).toHaveValue("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const payloads: Record<string, unknown>[] = [];
    page.on("request", (outgoing) => {
      if (outgoing.method() === "POST" && new URL(outgoing.url()).pathname === api) payloads.push(outgoing.postDataJSON());
    });
    await fillForm(page, selectedCategory);
    const id = await submit(page, "entry:calculator-bmi");
    expect(payloads).toHaveLength(1);
    expect(payloads[0]).not.toHaveProperty("clientTimeZone");

    for (const enquiryId of [id, "synthetic-recent-detail"]) {
      const detail = await request.post(`${origin}/api/admin/enquiries`, {
        headers: { Cookie: `ns_admin_session=${createSessionToken(syntheticAdmin, sessionSecret)}` }, data: { id: enquiryId },
      });
      expect(detail.status()).toBe(200);
      const { enquiry } = await detail.json();
      expect(enquiry.id).toBe(enquiryId);
      expect(enquiry.clientTimeZone ?? null).toBeNull();
    }
  });

  test("persists a changed selection and replays a saved submission after a lost response", async ({ page, request }) => {
    const sentBefore = forwardingCount;
    const savedSubmission = await loseFirstSubmissionResponse(page);
    await page.goto(`${origin}/expert-connect?source=entry%3Acalculator-bmi`);
    await fillForm(page, selectedCategory);
    const picker = page.getByRole("combobox", { name: "Time zone (optional)" });
    await expect(picker).toHaveValue("");
    await picker.selectOption("America/New_York");
    await picker.selectOption("Australia/Adelaide");
    await expect(picker).toHaveValue("Australia/Adelaide");
    expect(new URL(page.url()).search).toBe("?source=entry%3Acalculator-bmi");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("Synthetic retry required.")).toBeVisible();
    await expect(picker).toHaveValue("Australia/Adelaide");
    const id = await submit(page, "entry:calculator-bmi");
    const { attempts } = savedSubmission;
    expect(id).toBe(savedSubmission.id);
    expect(attempts).toHaveLength(2);
    expect(attempts[1]).toEqual(attempts[0]);
    expect(attempts[0]).toMatchObject({ clientTimeZone: "Australia/Adelaide", idempotencyKey: expect.any(String) });
    await expect.poll(() => forwardingCount).toBe(sentBefore + 1);
    expect(forwarded).not.toHaveProperty("clientTimeZone");

    const detail = await request.post(`${origin}/api/admin/enquiries`, {
      headers: { Cookie: `ns_admin_session=${createSessionToken(syntheticAdmin, sessionSecret)}` }, data: { id },
    });
    expect(detail.status()).toBe(200);
    expect(detail.headers()["cache-control"]).toBe("no-store, private");
    expect((await detail.json()).enquiry).toMatchObject({
      id, source: "entry:calculator-bmi", selectedServiceCategory: selectedCategory, clientTimeZone: "Australia/Adelaide",
    });
  });

  test("rejects invalid zones and accepts an older submission without the field", async ({ request }) => {
    const payload = {
      fullName: "Synthetic Time Zone Tester", email: "time-zone@example.invalid",
      selectedServiceCategory: selectedCategory, primaryGoal: "Check the time zone allowlist", privacyConsent: true,
    };
    const storedBefore = saved.size;
    for (const value of ["Mars/Olympus", "+05:30", ["America/New_York"], 0]) {
      const invalid = await request.post(`${origin}${api}`, {
        data: { ...payload, clientTimeZone: value, idempotencyKey: randomUUID() },
      });
      expect(invalid.status()).toBe(400);
      expect(await invalid.json()).toMatchObject({ error: expect.stringMatching(/time zone/i) });
    }
    expect(saved.size).toBe(storedBefore);
    const omitted = await request.post(`${origin}${api}`, { data: { ...payload, idempotencyKey: randomUUID() } });
    expect(omitted.status()).toBe(200);
    expect(await omitted.json()).toEqual({ success: true, id: expect.any(String) });
  });
});

test.describe("Stage 5C discovery source", () => {
  test("can be left blank or chosen, changed and cleared with the native keyboard control", async ({ page }) => {
    const payloads: Record<string, unknown>[] = [];
    page.on("request", (outgoing) => {
      if (outgoing.method() === "POST" && new URL(outgoing.url()).pathname === api) payloads.push(outgoing.postDataJSON());
    });
    await page.goto(`${origin}/expert-connect`);
    const picker = page.getByRole("combobox", { name: "How did you hear about NutriSculpt? (optional)", exact: true });
    await expect(picker).toHaveValue("");
    await expect(picker.locator("option")).toHaveText([
      "Select a source", "Instagram", "YouTube", "Web search", "Recommendation", "Other social media", "Other",
    ]);
    await picker.focus();
    await page.keyboard.press("ArrowDown");
    await expect(picker).toHaveValue("instagram");
    await page.keyboard.press("ArrowDown");
    await expect(picker).toHaveValue("youtube");
    await page.keyboard.press("Home");
    await expect(picker).toHaveValue("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await fillForm(page, selectedCategory);
    await submit(page, "entry:direct");
    expect(payloads).toHaveLength(1);
    expect(payloads[0]).not.toHaveProperty("discoverySource");
  });

  test("keeps Instagram, BMI entry and Personal Training distinct through retry and the authenticated drawer", async ({ page, context }, testInfo) => {
    const category = "strength-fitness-performance";
    const source = "entry:calculator-bmi";
    const sentBefore = forwardingCount;
    const savedSubmission = await loseFirstSubmissionResponse(page);
    await page.goto(`${origin}/bmi`);
    await page.locator('[data-next-step-card="expert"] a').click();
    await fillForm(page, category);
    const picker = page.getByRole("combobox", { name: "How did you hear about NutriSculpt? (optional)", exact: true });
    await picker.selectOption("instagram");
    await page.getByRole("combobox", { name: "Time zone (optional)" }).selectOption("Australia/Adelaide");
    expect(page.url()).not.toMatch(/instagram|Australia/);
    await picker.locator("..").screenshot({ path: testInfo.outputPath("public-discovery-source.png"), scale: "css", animations: "disabled" });
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("Synthetic retry required.")).toBeVisible();
    await expect(picker).toHaveValue("instagram");
    const id = await submit(page, source, category);
    const { attempts } = savedSubmission;
    expect(id).toBe(savedSubmission.id);
    expect(attempts).toHaveLength(2);
    expect(attempts[1]).toEqual(attempts[0]);
    expect(attempts[0]).toMatchObject({
      discoverySource: "instagram", source, selectedServiceCategory: category, clientTimeZone: "Australia/Adelaide",
      idempotencyKey: expect.any(String),
    });
    await expect.poll(() => forwardingCount).toBe(sentBefore + 1);
    expect(forwarded).toMatchObject({ source: "calculator-bmi", selectedServiceCategory: category });
    expect(forwarded).not.toHaveProperty("discoverySource");
    expect(forwarded).not.toHaveProperty("clientTimeZone");

    const recentDate = "2026-01-01T18:30:00.000Z";
    await context.addCookies([{
      url: origin, name: "ns_admin_session", value: createSessionToken(syntheticAdmin, sessionSecret), httpOnly: true, sameSite: "Lax",
    }]);
    const statusCounts = { new: 1, contacted: 0, consultation_scheduled: 0, closed: 0, other: 0 };
    await page.route("**/api/admin/enquiries/summary*", (route) => route.fulfill({ json: {
      total: 2, open: 2, new: 2, contacted: 0, consultations: 0, closed: 0, overdue: 0, dueToday: 0, upcoming: 0, trash: 0,
      asOfDate: "2026-01-02", byCategory: { [category]: 1, "not-sure": 1 }, bySource: { [source]: 1, "entry:unknown": 1 },
      bySourceStatus: { [source]: statusCounts, "entry:unknown": statusCounts },
      recent: [
        { id, fullName: "Synthetic Attribution Tester", submittedAt: recentDate, category, status: "new" },
        { id: "synthetic-recent-detail", fullName: "Synthetic Recent Detail", submittedAt: recentDate, category: "not-sure", status: "new" },
      ],
    } }));
    await page.goto(`${origin}/admin`);
    const recent = page.getByRole("region", { name: "Recent enquiries" });
    const openNew = recent.getByRole("button", { name: /Synthetic Attribution Tester/ });
    await openNew.focus();
    const [detail] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/enquiries" && response.request().method() === "POST"),
      page.keyboard.press("Enter"),
    ]);
    expect(detail.status()).toBe(200);
    expect(detail.headers()["cache-control"]).toBe("no-store, private");
    expect((await detail.json()).enquiry).toMatchObject({ id, source, selectedServiceCategory: category, discoverySource: "instagram", clientTimeZone: "Australia/Adelaide" });
    const drawer = page.getByRole("dialog", { name: "Enquiry details" });
    await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    const enquiryContext = drawer.getByRole("region", { name: "Enquiry context" });
    await expect(enquiryContext.locator("dt")).toContainText(["Service interest", "Enquiry origin", "Origin detail", "Discovery source"]);
    await expect(enquiryContext.locator("dd")).toContainText(["Personal Training & Strength Development", "Calculator", "BMI calculator", "Instagram"]);
    expect(await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await enquiryContext.screenshot({ path: testInfo.outputPath("admin-discovery-attribution.png"), scale: "css", animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(openNew).toBeFocused();
    await recent.getByRole("button", { name: /Synthetic Recent Detail/ }).click();
    const olderDiscovery = enquiryContext.getByText("Discovery source", { exact: true }).locator("..").locator("dd");
    await expect(olderDiscovery).toHaveText("Unknown");
  });

  test("treats malformed discovery answers as omitted without changing the submission identity", async ({ request }) => {
    const payload = {
      fullName: "Synthetic Discovery Tester", email: "discovery@example.invalid",
      selectedServiceCategory: selectedCategory, primaryGoal: "Check discovery validation", privacyConsent: true,
      idempotencyKey: randomUUID(), source: "entry:direct",
    };
    const response = await request.post(`${origin}${api}`, { data: { ...payload, discoverySource: "not-an-option" } });
    expect(response.status()).toBe(200);
    const { id } = await response.json();
    for (const extras of [{}, { discoverySource: ["instagram"] }, { discoverySource: { label: "Instagram" } }]) {
      const replay = await request.post(`${origin}${api}`, { data: { ...payload, ...extras } });
      expect(replay.status()).toBe(200);
      expect(await replay.json()).toEqual({ success: true, id });
    }
    const detail = await request.post(`${origin}/api/admin/enquiries`, {
      headers: { Cookie: `ns_admin_session=${createSessionToken(syntheticAdmin, sessionSecret)}` }, data: { id },
    });
    expect(detail.status()).toBe(200);
    expect((await detail.json()).enquiry.discoverySource ?? null).toBeNull();
  });

  test("allows an ordinary submission to proceed after clearing the answer on a pre-007 schema", async ({ request }) => {
    const payload = {
      fullName: "Synthetic Pre-Migration Tester", email: "discovery-schema@example.invalid",
      selectedServiceCategory: selectedCategory, primaryGoal: "Check ordinary submissions before migration", privacyConsent: true,
      idempotencyKey: "synthetic-pre-007", source: "entry:direct",
    };
    const selected = await request.post(`${origin}${api}`, { data: { ...payload, discoverySource: "instagram" } });
    expect(selected.status()).toBe(503);
    expect(await selected.json()).toMatchObject({ error: expect.stringMatching(/clear that answer/i) });
    const cleared = await request.post(`${origin}${api}`, { data: payload });
    expect(cleared.status()).toBe(200);
    expect(await cleared.json()).toEqual({ success: true, id: expect.any(String) });
  });
});
