import { fork, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { createSessionToken } from "../lib/admin-auth.js";

const admin = "snapshot-admin@nutrisculpt.invalid";
const adminSecret = randomBytes(32).toString("hex");
const snapshotApi = "/api/admin/enquiries/snapshot";
const attachment = {
  version: 1, unitSystem: "metric", acknowledged: true,
  sections: { body: { bmi: 22.9 }, exercise: { maxBand: 180 } },
};

let worker: ChildProcess;
let origin: string;
const forwarded: Record<string, unknown>[] = [];
let serverOutput = "";

test.beforeAll(async () => {
  const systemEnv = Object.fromEntries(
    ["PATH", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "TEMP", "TMP", "TMPDIR"]
      .filter((key) => process.env[key])
      .map((key) => [key, process.env[key]]),
  );
  worker = fork(path.resolve("tests/fixtures/snapshot-test-server.cjs"), [], {
    env: {
      ...systemEnv,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: "postgresql://fixture:fixture@offline.invalid/enquiries",
      DATABASE_URL_POOLED: "",
      GOOGLE_APPS_SCRIPT_URL: "https://forwarding.invalid/synthetic",
      ENQUIRY_FINGERPRINT_SECRET: randomBytes(32).toString("hex"),
      SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED: "true",
      ADMIN_EMAIL: admin,
      ADMIN_SESSION_SECRET: adminSecret,
      ADMIN_PASSWORD_HASH: "unused-by-signed-fixture-session",
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  worker.stdout?.on("data", (chunk) => { serverOutput += chunk.toString(); });
  worker.stderr?.on("data", (chunk) => { serverOutput += chunk.toString(); });
  origin = await new Promise((resolve, reject) => {
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("Isolated production server exited.")));
    worker.once("message", (message: { port?: number; error?: string }) => {
      if (message.port) resolve(`http://127.0.0.1:${message.port}`);
      else reject(new Error(message.error));
    });
  });
  worker.on("message", (message: { forwarded?: Record<string, unknown> }) => {
    if (message.forwarded) forwarded.push(message.forwarded);
  });
});

test.afterAll(async () => {
  if (!worker?.connected) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => worker.kill(), 5000);
    worker.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    worker.disconnect();
  });
});

test("production routes enforce the enabled schema, forwarding boundary and admin authentication offline", async ({ request }) => {
  const publicApi = `${origin}/api/expert-connect`;
  const adminApi = origin + snapshotApi;
  expect(await (await request.get(publicApi)).json()).toEqual({ snapshotAttachments: true });
  const invalid = await request.post(publicApi, {
    data: { snapshotAttachment: { ...attachment, sections: { body: { bmi: 22.9, restingHR: 68 } } } },
  });
  expect(invalid.status()).toBe(400);
  expect(await invalid.json()).not.toHaveProperty("snapshotAttachment");
  expect((await request.post(publicApi, { data: { snapshotAttachment: { ...attachment, extra: "x".repeat(2000) } } })).status()).toBe(400);
  expect((await request.post(publicApi, { data: { snapshotAttachment: { ...attachment, extra: "x".repeat(20000) } } })).status()).toBe(413);
  expect((await request.post(publicApi, { data: { snapshotAttachment: attachment, ageGroup: "Under 18" } })).status()).toBe(400);
  const valid = await request.post(publicApi, { data: {
    snapshotAttachment: attachment,
    fullName: "Synthetic Snapshot API Tester",
    email: "api-tester@example.invalid",
    primaryGoal: "Check the forwarding boundary",
    idempotencyKey: "synthetic-key",
  } });
  expect(valid.status()).toBe(200);
  expect(await valid.json()).toEqual({ success: true, id: expect.any(String), data: "synthetic-forwarded" });
  await expect.poll(() => forwarded.length).toBe(1);
  expect(forwarded[0]).toMatchObject({ fullName: "Synthetic Snapshot API Tester", enquiryStatus: "new" });
  expect(JSON.stringify(forwarded[0])).not.toMatch(/snapshotAttachment|22\.9|maxBand|acknowledged/);

  for (const method of ["POST", "DELETE"]) {
    const response = await request.fetch(adminApi, { method, data: { id: "synthetic", confirm: true } });
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toBe("no-store, private");
    expect(await response.json()).toEqual({ error: "Unauthorized." });
  }
  const headers = { Cookie: `ns_admin_session=${createSessionToken(admin, adminSecret)}` };
  expect((await request.delete(adminApi, { headers: { ...headers, Origin: "https://other.invalid" }, data: { id: "synthetic", confirm: true } })).status()).toBe(403);
  expect((await request.delete(adminApi, { headers, data: { id: "synthetic" } })).status()).toBe(400);
  const absent = await request.post(adminApi, { headers, data: { id: "synthetic" } });
  expect(absent.status()).toBe(200);
  expect(absent.headers()["cache-control"]).toBe("no-store, private");
  expect(await absent.json()).toEqual({ attachment: null });
  expect(serverOutput).not.toMatch(/22\.9|maxBand|"acknowledged"|api-tester@example\.invalid/);
});

test("authorized admin opens details on demand, confirms removal and keeps the enquiry", async ({ page, context }) => {
  await context.addCookies([{
    url: origin,
    name: "ns_admin_session",
    value: createSessionToken(admin, adminSecret),
    httpOnly: true,
    sameSite: "Lax",
  }]);
  const item = {
    id: "synthetic-enquiry",
    fullName: "Synthetic Enquiry",
    status: "new",
    submittedAt: "2026-01-01T10:00:00.000Z",
    primaryGoal: "Test the private detail panel",
    selectedServiceCategory: "not-sure",
  };
  const calls: { method: string; body: unknown }[] = [];
  let exists = true;
  await page.route("**/api/admin/enquiries?*", async (route) => route.fulfill({
    json: { items: [item], total: 1, page: 1, totalPages: 1, counts: { total: 1, new: 1 }, byCategory: {} },
  }));
  await page.route(`**${snapshotApi}`, async (route) => {
    const request = route.request();
    calls.push({ method: request.method(), body: request.postDataJSON() });
    expect(new URL(request.url()).search).toBe("");
    if (request.method() === "DELETE") {
      exists = false;
      return route.fulfill({ json: { removed: true } });
    }
    return route.fulfill({ json: exists ? { attachment, submittedAt: item.submittedAt } : { attachment: null } });
  });
  await page.goto(`${origin}/admin/enquiries`);
  await expect(page.getByText(item.fullName, { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("22.9 kg/m²")).toHaveCount(0);
  expect(calls).toEqual([]);
  await page.getByRole("button", { name: "View Details" }).click();
  const drawer = page.getByRole("dialog", { name: "Enquiry details" });
  await expect(drawer).toBeVisible();
  expect(calls).toEqual([]);
  await drawer.getByRole("button", { name: "View Snapshot details" }).click();
  await expect(drawer.getByText("22.9 kg/m²")).toBeVisible();
  await expect(drawer.getByText("180–189 bpm")).toBeVisible();
  await expect(drawer.getByText(/Self-reported information and estimated references/)).toBeVisible();
  await expect(drawer.getByText(/voluntarily included. Submitted/)).toBeVisible();
  await drawer.getByRole("button", { name: "Hide Snapshot details" }).click();
  await expect(drawer.getByText("22.9 kg/m²")).toHaveCount(0);
  await drawer.getByRole("button", { name: "View Snapshot details" }).click();
  await expect(drawer.getByText("22.9 kg/m²")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await drawer.getByRole("button", { name: "Remove Snapshot attachment" }).click();
  expect(calls.map(({ method }) => method)).toEqual(["POST", "POST"]);
  page.once("dialog", (dialog) => dialog.accept());
  await drawer.getByRole("button", { name: "Remove Snapshot attachment" }).click();
  await expect(drawer.getByText("No Snapshot attachment is on file.")).toBeVisible();
  await expect(drawer.getByText("22.9 kg/m²")).toHaveCount(0);
  expect(calls.at(-1)).toEqual({ method: "DELETE", body: { id: item.id, confirm: true } });
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByText(item.fullName, { exact: true }).filter({ visible: true })).toBeVisible();
});

test("admin list contains transport failures and rejects a malformed session cookie", async ({ request }) => {
  const url = `${origin}/api/admin/enquiries`;
  const badSession = await request.get(url, { headers: { Cookie: "ns_admin_session=%ZZ" } });
  expect(badSession.status()).toBe(401);
  expect(badSession.headers()["cache-control"]).toBe("no-store, private");
  const session = createSessionToken(admin, adminSecret);
  const unavailable = await request.get(url, {
    headers: { Cookie: `unrelated=%ZZ; ns_admin_session=${session}` },
  });
  expect(unavailable.status()).toBe(503);
  expect(unavailable.headers()["cache-control"]).toBe("no-store, private");
  expect(await unavailable.json()).toEqual({ error: "Enquiries are temporarily unavailable." });
  await expect.poll(() => serverOutput).toContain("Admin enquiry list failed ENOTFOUND");
  expect(serverOutput).not.toContain("synthetic private connection detail");
});

test("admin list distinguishes loading, failure, empty results and expired sessions", async ({ page, context }) => {
  await context.addCookies([{
    url: origin, name: "ns_admin_session", value: createSessionToken(admin, adminSecret), httpOnly: true, sameSite: "Lax",
  }]);
  let releaseFirstRequest!: () => void;
  const loading = new Promise<void>((resolve) => { releaseFirstRequest = resolve; });
  let attempts = 0;
  await page.route("**/api/admin/enquiries?*", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await loading;
      return route.fulfill({ status: 503, json: { error: "Enquiries are temporarily unavailable." } });
    }
    if (attempts === 2) return route.fulfill({ json: {} });
    if (attempts === 3) {
      return route.fulfill({ json: {
        items: [], total: 0, page: 1, totalPages: 1,
        counts: { total: 0, new: 0, contacted: 0, consultation_scheduled: 0, closed: 0 },
        byCategory: {},
      } });
    }
    return route.fulfill({ status: 401, json: { error: "Unauthorized." } });
  });
  await page.goto(`${origin}/admin/enquiries`);
  const totalCard = page.getByText("Total Enquiries", { exact: true });
  const services = page.getByRole("heading", { name: "Service interest overview" });
  try {
    await expect(page.getByRole("status")).toHaveText("Loading enquiries...");
    await expect(totalCard).toHaveCount(0);
    await expect(services).toHaveCount(0);
  } finally {
    releaseFirstRequest();
  }
  const retry = page.getByRole("button", { name: "Retry" });
  const unavailable = page.getByRole("alert").filter({ hasText: "Enquiries are temporarily unavailable." });
  await expect(unavailable).toBeVisible();
  await expect(totalCard).toHaveCount(0);
  await expect(services).toHaveCount(0);
  await expect(page.getByText("No enquiries found")).toHaveCount(0);
  await retry.click();
  await expect.poll(() => attempts).toBe(2);
  await expect(unavailable).toBeVisible();
  await expect(totalCard).toHaveCount(0);
  await retry.click();
  await expect(page.getByText("No enquiries found")).toBeVisible();
  await expect(totalCard.locator("..").getByText("0", { exact: true })).toBeVisible();
  await expect(services).toBeVisible();
  await page.getByLabel("Status", { exact: true }).selectOption("new");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(totalCard).toHaveCount(0);
  await expect(services).toHaveCount(0);
});
