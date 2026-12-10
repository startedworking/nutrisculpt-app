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
      DATABASE_URL_POOLED: "", ENQUIRY_TRUSTED_IP_HEADER: "",
      GOOGLE_APPS_SCRIPT_URL: "https://forwarding.invalid/synthetic",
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
    worker.once("message", (message: { port?: number; error?: string }) => {
      if (message.port) resolve(`http://127.0.0.1:${message.port}`);
      else reject(new Error(message.error ?? "The attribution server did not report a port."));
    });
  });
  worker.on("message", (message: { persisted?: { id: string; source: string; category: string }; forwarded?: typeof forwarded }) => {
    if (message.persisted) {
      const { id, source, category } = message.persisted;
      saved.set(id, { source, category });
    }
    if (message.forwarded) forwarded = message.forwarded;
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
  return page.locator("main").getByRole("link", { name: "Connect to an Expert", exact: true });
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
  const { id } = await response.json();
  expect(id).toEqual(expect.any(String));
  await expect.poll(() => saved.get(id)).toEqual({ source, category });
  await expect(page.getByText(/Your enquiry has been received/)).toBeVisible();
  expect(response.request().postDataJSON()).not.toHaveProperty("snapshotAttachment");
  return id as string;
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
  await page.locator("#services article").nth(1).getByRole("link", { name: /Explore Service/ }).click();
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
