import { fork, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { test, expect, type BrowserContext } from "@playwright/test";
import { createSessionToken, hashPassword } from "../lib/admin-auth.js";

const admin = "snapshot-admin@nutrisculpt.invalid";
const adminSecret = randomBytes(32).toString("hex");
const fixturePassword = "synthetic sign-in passphrase";
const snapshotApi = "/api/admin/enquiries/snapshot";
const attachment = {
  version: 1, unitSystem: "metric", acknowledged: true,
  sections: { body: { bmi: 22.9 }, exercise: { maxBand: 180 } },
};

let worker: ChildProcess;
let origin: string;
const forwarded: Record<string, unknown>[] = [];
let serverOutput = "";
const businessDay = "2026-01-02";

async function adminSession(context: BrowserContext) {
  await context.addCookies([{
    url: origin, name: "ns_admin_session", value: createSessionToken(admin, adminSecret), httpOnly: true, sameSite: "Lax",
  }]);
}

function result<T>(items: T[], total = items.length, page = 1) {
  return { items, total, page, pageSize: 20, totalPages: Math.max(1, Math.ceil(total / 20)), asOfDate: businessDay };
}

function originStatuses(counts: Partial<Record<"new" | "contacted" | "consultation_scheduled" | "closed" | "other", number>>) {
  return { new: 0, contacted: 0, consultation_scheduled: 0, closed: 0, other: 0, ...counts };
}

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
      GOOGLE_APPS_SCRIPT_FORWARDING_ENABLED: "true",
      ENQUIRY_FINGERPRINT_SECRET: randomBytes(32).toString("hex"),
      SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED: "true",
      ADMIN_EMAIL: admin,
      ADMIN_SESSION_SECRET: adminSecret,
      ADMIN_PASSWORD_HASH: hashPassword(fixturePassword),
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  worker.stdout?.on("data", (chunk) => { serverOutput += chunk.toString(); });
  worker.stderr?.on("data", (chunk) => { serverOutput += chunk.toString(); });
  origin = await new Promise((resolve, reject) => {
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("Isolated production server exited.")));
    worker.once("message", (message: { origin?: string; error?: string }) => {
      if (message.origin) resolve(message.origin);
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
  const enquiry = {
    fullName: "Synthetic Snapshot API Tester",
    email: "api-tester@example.invalid",
    primaryGoal: "Check the forwarding boundary",
    idempotencyKey: "synthetic-key",
    privacyConsent: true,
  };
  const invalid = await request.post(publicApi, {
    data: { ...enquiry, snapshotAttachment: { ...attachment, sections: { body: { bmi: 22.9, restingHR: 68 } } } },
  });
  expect(invalid.status()).toBe(400);
  expect(await invalid.json()).toEqual({ error: "Please review the selected Snapshot results and confirm your permission to share them." });
  expect((await request.post(publicApi, { data: { ...enquiry, snapshotAttachment: { ...attachment, extra: "x".repeat(2000) } } })).status()).toBe(400);
  expect((await request.post(publicApi, { data: { ...enquiry, snapshotAttachment: { ...attachment, extra: "x".repeat(20000) } } })).status()).toBe(413);
  const minor = await request.post(publicApi, {
    data: { ...enquiry, snapshotAttachment: attachment, ageGroup: "Under 18", under18Guardian: true },
  });
  expect(minor.status()).toBe(400);
  expect(await minor.json()).toEqual({ error: "Submit this enquiry without Snapshot results." });
  expect(forwarded).toHaveLength(0);
  const valid = await request.post(publicApi, { data: { ...enquiry, snapshotAttachment: attachment } });
  expect(valid.status()).toBe(200);
  expect(await valid.json()).toEqual({ success: true, id: expect.any(String) });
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
  await adminSession(context);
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
  await page.route("**/api/admin/enquiries", async (route) => route.fulfill({
    json: result([item]),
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

test("admin list and summary contain transport failures and reject a malformed session cookie", async ({ request }) => {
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
  const summaryUrl = `${url}/summary`;
  const deniedSummary = await request.get(summaryUrl, { headers: { Cookie: "ns_admin_session=%ZZ" } });
  expect(deniedSummary.status()).toBe(401);
  expect(deniedSummary.headers()["cache-control"]).toBe("no-store, private");
  const unavailableSummary = await request.get(summaryUrl, {
    headers: { Cookie: `unrelated=%ZZ; ns_admin_session=${session}` },
  });
  expect(unavailableSummary.status()).toBe(503);
  expect(unavailableSummary.headers()["cache-control"]).toBe("no-store, private");
  expect(await unavailableSummary.json()).toEqual({ error: "Enquiry totals are temporarily unavailable." });
  await expect.poll(() => serverOutput).toContain("Admin enquiry list failed ENOTFOUND");
  await expect.poll(() => serverOutput).toContain("Admin enquiry summary failed ENOTFOUND");
  expect(serverOutput).not.toContain("synthetic private connection detail");
});

test("admin list distinguishes loading, failure, empty results and expired sessions", async ({ page, context }) => {
  await adminSession(context);
  let releaseFirstRequest!: () => void;
  const loading = new Promise<void>((resolve) => { releaseFirstRequest = resolve; });
  let attempts = 0;
  await page.route("**/api/admin/enquiries", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await loading;
      return route.fulfill({ status: 503, json: { error: "Enquiries are temporarily unavailable." } });
    }
    if (attempts === 2) return route.fulfill({ json: {} });
    if (attempts === 3) {
      return route.fulfill({ json: result([]) });
    }
    return route.fulfill({ status: 401, json: { error: "Unauthorized." } });
  });
  await page.goto(`${origin}/admin/enquiries`);
  const total = page.getByText("Showing 0 of 0 enquiries", { exact: true });
  const empty = page.getByText("No enquiries yet.", { exact: true });
  try {
    await expect(page.getByRole("status")).toHaveText("Loading enquiries...");
    await expect(total).toHaveCount(0);
    await expect(empty).toHaveCount(0);
  } finally {
    releaseFirstRequest();
  }
  const retry = page.getByRole("button", { name: "Retry" });
  const unavailable = page.getByRole("alert").filter({ hasText: "Enquiries are temporarily unavailable." });
  await expect(unavailable).toBeVisible();
  await expect(total).toHaveCount(0);
  await expect(empty).toHaveCount(0);
  await retry.click();
  await expect.poll(() => attempts).toBe(2);
  await expect(unavailable).toBeVisible();
  await expect(total).toHaveCount(0);
  await retry.click();
  await expect(empty).toBeVisible();
  await expect(total).toBeVisible();
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("new");
  await expect(page).toHaveURL(/\/admin\/login\?session=expired$/);
  await expect(page.getByRole("status").filter({ hasText: "Your session expired." })).toBeVisible();
  await expect(total).toHaveCount(0);
  await expect(empty).toHaveCount(0);
});

test("admin workspace is protected and uses responsive navigation in dark mode", async ({ page, context }) => {
  await page.goto(`${origin}/admin/enquiries?view=overview`);
  await expect(page).toHaveURL(/\/admin\/login/);
  await adminSession(context);
  const totals = {
    total: 26, open: 20, new: 7, contacted: 10, consultations: 3, closed: 6,
    dueToday: 2, overdue: 3, upcoming: 4, trash: 2, asOfDate: "2026-01-01",
    byCategory: { "not-sure": 22, "metabolic-bone-health": 4 },
    bySource: { "entry:direct": 20, "entry:calculator-bmi": 6 },
    bySourceStatus: {
      "entry:direct": originStatuses({ new: 6, contacted: 10, consultation_scheduled: 3, closed: 1 }),
      "entry:calculator-bmi": originStatuses({ new: 1, closed: 5 }),
    },
    recent: [{ id: "synthetic-recent", fullName: "Synthetic Recent", category: "metabolic-bone-health", status: "new", submittedAt: "2026-01-01T18:30:00.000Z" }],
  };
  await page.route(/\/api\/admin\/enquiries\/summary(?:\?.*)?$/, (route) => route.fulfill({
    json: new URL(route.request().url()).searchParams.has("recent") ? { ...totals, recent: [] } : totals,
  }));
  const queries: Record<string, unknown>[] = [];
  await page.route("**/api/admin/enquiries", (route) => {
    const body = route.request().postDataJSON();
    if (body.id) {
      expect(body).toEqual({ id: "synthetic-recent" });
      expect(new URL(route.request().url()).search).toBe("");
      return route.fulfill({ json: { enquiry: { id: body.id, fullName: "Synthetic Recent", status: "new", adminNotes: "Synthetic private detail", updatedAt: "2026-01-01T18:31:00.000Z" } } });
    }
    queries.push(body);
    return route.fulfill({ json: result([]) });
  });
  await page.goto(`${origin}/admin`);
  const navigation = page.getByRole("navigation", { name: "Admin navigation" });
  await expect(navigation.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  for (const destination of ["Overview", "Enquiries", "Follow-ups", "Consultations", "Closed Enquiries", "Trash"]) {
    await expect(navigation.getByRole("link", { name: destination, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("Follow-ups due today");
  const metrics = page.getByLabel("Primary enquiry statistics");
  const totalCard = metrics.getByRole("link", { name: "Total Enquiries", exact: true });
  const openCard = metrics.getByRole("link", { name: "Open Enquiries", exact: true });
  await expect(totalCard).toHaveAccessibleDescription("26");
  await expect(openCard).toHaveAccessibleDescription("20");
  await expect(page.getByText(/includes Open and Closed records outside Trash/)).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Enquiries", exact: true })).toHaveAccessibleDescription("20");
  await expect(navigation.getByRole("link", { name: "Follow-ups", exact: true })).toHaveAccessibleDescription("9");
  await expect(navigation.getByRole("link", { name: "Consultations", exact: true })).toHaveAccessibleDescription("3");
  await expect(navigation.getByRole("link", { name: "Closed Enquiries", exact: true })).toHaveAccessibleDescription("6");
  await expect(navigation.getByRole("link", { name: "Trash", exact: true })).toHaveAccessibleDescription("2");
  await expect(page.getByRole("main").getByRole("link", { name: "Trash", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Enquiry status" })).toContainText("10");
  await expect(page.getByRole("region", { name: "Service interest" })).toContainText("22");
  await expect(page.getByRole("region", { name: "Enquiry origins" }).getByText("BMI calculator", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Recent enquiries" })).toContainText("2 Jan 2026");
  const recent = page.getByRole("region", { name: "Recent enquiries" }).getByRole("button", { name: /Synthetic Recent/ });
  await recent.click();
  const detail = page.getByRole("dialog", { name: "Enquiry details" });
  await expect(detail.getByLabel("Private internal notes", { exact: true })).toHaveValue("Synthetic private detail");
  expect(page.url()).not.toContain("synthetic-recent");
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await expect(recent).toBeFocused();
  await expect(page.getByRole("link", { name: "View Website" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("button", { name: "Sign Out" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Switch to (light|dark) mode/ })).toHaveCount(0);
  await expect(page.locator(".dark").getByRole("navigation", { name: "Admin navigation" })).toBeVisible();
  for (const [label, view, status] of [
    ["Total Enquiries", "Enquiries", "all"], ["Open Enquiries", "Enquiries", "open"], ["New", "Enquiries", "new"],
    ["Contacted", "Enquiries", "contacted"], ["Consultations scheduled", "Enquiries", "consultation_scheduled"],
    ["Closed", "Closed Enquiries", "closed"],
  ]) {
    await metrics.getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { name: view, exact: true })).toBeVisible();
    await expect.poll(() => queries.at(-1)?.status).toBe(status);
    await expect(navigation.getByRole("link", { name: view, exact: true })).toHaveAttribute("aria-current", "page");
    await navigation.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /Overdue follow-ups/ })).toHaveClass(/bg-red-50/);
  for (const [text, view, filter, value] of [
    ["New enquiries awaiting contact", "Enquiries", "status", "new"],
    ["Overdue follow-ups", "Follow-ups", "followUp", "overdue"],
    ["Follow-ups due today", "Follow-ups", "followUp", "today"],
    ["Upcoming follow-ups", "Follow-ups", "followUp", "upcoming"],
  ]) {
    await page.getByRole("link", { name: new RegExp(text) }).click();
    await expect(page.getByRole("heading", { name: view, exact: true })).toBeVisible();
    await expect(navigation.getByRole("link", { name: view, exact: true })).toHaveAttribute("aria-current", "page");
    await expect.poll(() => queries.at(-1)?.[filter]).toBe(value);
    await navigation.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  }
  await navigation.getByRole("link", { name: "Consultations" }).click();
  await expect(navigation.getByRole("link", { name: "Consultations" })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => queries.at(-1)).toMatchObject({ status: "all", appointmentWindow: "today" });
  await expect(page.getByText(/Follow-up reminders track outreach/)).toBeVisible();
  await navigation.getByRole("link", { name: "Trash" }).click();
  await expect(navigation.getByRole("link", { name: "Trash" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Trash", exact: true })).toBeVisible();
  await expect.poll(() => queries.at(-1)?.trashed).toBe(true);
  await expect(page.getByText("Trash is empty.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("email approvals in the same tab require separate confirmation and remove fragments", async ({ page }) => {
  const actions: string[] = [];
  await page.route("**/api/admin/recovery", async route => {
    const { action } = route.request().postDataJSON();
    actions.push(action);
    await route.fulfill({ status: action === "current" ? 202 : 200, json: { message: "Confirmed " + action } });
  });
  const destination = origin + "/admin/confirm";
  for (const [index, kind] of ["current", "next"].entries()) {
    await page.goto(destination + "#" + kind + "." + randomBytes(32).toString("base64url"));
    const button = page.getByRole("button", { name: "Approve email change" });
    await expect(button).toBeVisible();
    await expect(page).toHaveURL(destination);
    expect(actions).toHaveLength(index);
    await button.click();
    await expect(page.getByRole("status")).toHaveText("Confirmed " + kind);
  }
  expect(actions).toEqual(["current", "next"]);
});

test("admin login issues a private session and logout clears it", async ({ request }) => {
  const credentials = { email: admin, password: fixturePassword };
  const crossOrigin = { Origin: "https://outside.invalid" };
  const login = `${origin}/api/admin/login`;
  const logout = `${origin}/api/admin/logout`;
  expect((await request.post(login, { data: credentials, headers: crossOrigin })).status()).toBe(403);
  const signedIn = await request.post(login, { data: credentials });
  expect(signedIn.status()).toBe(200);
  expect(signedIn.headers()["cache-control"]).toBe("no-store, private");
  const cookie = signedIn.headers()["set-cookie"];
  for (const attribute of ["HttpOnly", "Secure", "SameSite=lax"]) expect(cookie).toContain(attribute);
  expect((await request.post(logout, { headers: crossOrigin })).status()).toBe(403);
  const signedOut = await request.post(logout);
  expect(signedOut.status()).toBe(200);
  expect(signedOut.headers()["set-cookie"]).toContain("Max-Age=0");
  const expired = createSessionToken(admin, adminSecret, -1);
  expect((await request.get(`${origin}/api/admin/enquiries/summary`, { headers: { Cookie: `ns_admin_session=${expired}` } })).status()).toBe(401);
  expect((await request.post(login, { data: { email: [admin], password: fixturePassword } })).status()).toBe(400);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    expect((await request.post(login, { data: { email: admin, password: "incorrect synthetic password" } })).status()).toBe(401);
  }
  const limited = await request.post(login, { data: credentials });
  expect(limited.status()).toBe(429);
  expect(Number(limited.headers()["retry-after"])).toBeGreaterThan(0);
});

test("admin search keeps personal terms out of URLs and recoverable edit errors preserve the draft", async ({ page, context }) => {
  await adminSession(context);
  const item = {
    id: "synthetic", fullName: "Synthetic Client", status: "new",
    updatedAt: "2026-01-01T10:00:00.000Z", submittedAt: "2026-01-01T10:00:00.000Z",
  };
  const queries: { url: string; search: string }[] = [];
  let saves = 0;
  await page.route("**/api/admin/enquiries", async (route) => {
    const body = route.request().postDataJSON();
    if (route.request().method() === "PATCH") {
      saves += 1;
      expect(body.expectedUpdatedAt).toBe(item.updatedAt);
      return route.fulfill({ status: 409, json: { error: "Someone changed this enquiry." } });
    }
    queries.push({ url: route.request().url(), search: body.search });
    return route.fulfill({ json: result([item]) });
  });
  await page.goto(`${origin}/admin/enquiries`);
  await page.getByLabel("Search", { exact: true }).fill("synthetic@example.invalid");
  await page.getByRole("button", { name: "Search enquiries", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.search).toBe("synthetic@example.invalid");
  expect(queries.every(({ url }) => !new URL(url).search)).toBe(true);
  await page.getByRole("button", { name: "View Details" }).click();
  const notes = page.getByLabel("Private internal notes");
  await notes.fill("Unsaved synthetic notes");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Someone changed this enquiry.", { exact: true })).toBeVisible();
  await expect(notes).toHaveValue("Unsaved synthetic notes");
  expect(saves).toBe(1);
});

test("overview distinguishes unavailable totals, a successful zero result and session expiry", async ({ page, context }) => {
  await adminSession(context);
  let release!: () => void;
  const delay = new Promise<void>((resolve) => { release = resolve; });
  let attempts = 0;
  await page.route("**/api/admin/enquiries/summary", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await delay;
      return route.fulfill({ status: 503, json: { error: "Enquiry totals are temporarily unavailable." } });
    }
    if (attempts === 2) return route.fulfill({ json: { total: 0 } });
    if (attempts === 3) return route.fulfill({ json: {
      total: 0, open: 0, new: 0, contacted: 0, consultations: 0, closed: 0, overdue: 0, dueToday: 0, upcoming: 0, trash: 0,
      asOfDate: businessDay, byCategory: {}, bySource: {}, bySourceStatus: {}, recent: [],
    } });
    return route.fulfill({ status: 401, json: { error: "Unauthorized." } });
  });
  await page.goto(`${origin}/admin/enquiries?view=overview`);
  const metrics = page.getByLabel("Primary enquiry statistics");
  const trash = page.getByRole("navigation", { name: "Admin navigation" }).getByRole("link", { name: "Trash", exact: true });
  try {
    await expect(page.getByRole("status")).toContainText("Loading enquiry totals");
    await expect(metrics).toHaveCount(0);
  } finally {
    release();
  }
  const unavailable = page.getByRole("alert").filter({ hasText: "Enquiry totals are temporarily unavailable." });
  await expect(unavailable).toBeVisible();
  await expect(metrics).toHaveCount(0);
  await expect(trash).not.toHaveAttribute("aria-describedby");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect.poll(() => attempts).toBe(2);
  await expect(unavailable).toBeVisible();
  await expect(metrics).toHaveCount(0);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(metrics.getByText("0", { exact: true })).toHaveCount(6);
  await expect(trash).toHaveAccessibleDescription("0");
  await expect(page.getByText("No recent enquiries with a recorded submission date.")).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/login\?session=expired$/);
  await expect(page.getByRole("status").filter({ hasText: "Your session expired." })).toBeVisible();
  await expect(metrics).toHaveCount(0);
});

test("list filters, sorting and pagination keep private search terms in the request body", async ({ page, context }) => {
  await adminSession(context);
  const queries: Record<string, unknown>[] = [];
  const firstPage = Array.from({ length: 20 }, (_, i) => ({
    id: `page-1-item-${i}`, fullName: `Synthetic enquirer ${i + 1}`, status: "contacted",
    selectedServiceCategory: "metabolic-bone-health", source: "calculator-bmi", submittedAt: "2026-01-01T18:30:00.000Z",
  }));
  const secondPage = [{ ...firstPage[0], id: "page-2-item", fullName: "Synthetic enquirer 21" }];
  await page.route("**/api/admin/enquiries", (route) => {
    expect(route.request().method()).toBe("POST");
    expect(new URL(route.request().url()).search).toBe("");
    const filters = route.request().postDataJSON();
    queries.push(filters);
    return route.fulfill({ json: result(filters.page === 2 ? secondPage : firstPage, 21, filters.page) });
  });
  await page.goto(`${origin}/admin/enquiries`);
  await expect(page.getByText("Showing 20 of 21 enquiries")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Results" })).toBeFocused();
  await expect(page.getByText("Synthetic enquirer 21", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await page.getByLabel("Search", { exact: true }).fill("synthetic@example.invalid");
  await page.getByLabel("Search", { exact: true }).press("Enter");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("contacted");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("oldest");
  await page.getByText("Service and date filters", { exact: true }).click();
  await page.getByRole("combobox", { name: "Service interest", exact: true }).selectOption("metabolic-bone-health");
  await page.getByLabel("Received from").fill("2026-01-02");
  await page.getByLabel("Received through").fill("2026-01-01");
  await expect(page.getByRole("alert").filter({ hasText: "The start date must be on or before the end date." })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  expect(queries.some(({ dateTo }) => dateTo === "2026-01-01")).toBe(false);
  await page.getByLabel("Received through").fill("2026-01-02");
  await expect.poll(() => queries.at(-1)).toMatchObject({
    search: "synthetic@example.invalid", status: "contacted", sort: "oldest", page: 1,
    category: "metabolic-bone-health", dateFrom: "2026-01-02", dateTo: "2026-01-02",
  });
  await expect(page.getByRole("table")).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect.poll(() => queries.at(-1)).toMatchObject({
    search: "", status: "open", category: "all", dateFrom: "", dateTo: "", sort: "newest", page: 1,
  });
});

test("contact actions expose only validated destinations and support keyboard focus", async ({ page, context }) => {
  await adminSession(context);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => { document.body.dataset.copiedContact = text; } },
    });
  });
  const items = [{
    id: "contact-valid", fullName: "Synthetic Contact", status: "new",
    email: "fixture+private@example.invalid", phoneNumber: "(202) 555-0100", countryCode: "+1",
    primaryGoal: "Synthetic private goal", adminNotes: "Synthetic private notes", source: "transformation",
  }, {
    id: "contact-invalid", fullName: "Synthetic Invalid", status: "contacted",
    email: "fixture@example.invalid?body=unsafe", phoneNumber: "2025550100 ext 8", countryCode: "+1",
  }];
  let snapshotRequests = 0;
  await page.route("**/api/admin/enquiries", (route) => route.fulfill({ json: result(items) }));
  await page.route(`**${snapshotApi}`, (route) => {
    snapshotRequests += 1;
    return route.fulfill({ json: { attachment: null } });
  });
  await page.goto(`${origin}/admin/enquiries`);
  const open = page.getByRole("row").filter({ hasText: "Synthetic Contact" }).getByRole("button", { name: "View Details" });
  const drawer = page.getByRole("dialog", { name: "Enquiry details" });
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(drawer.getByRole("link", { name: "Call", exact: true })).toBeFocused();
  await expect(drawer.getByRole("link", { name: "Call", exact: true })).toHaveAttribute("href", "tel:+12025550100");
  await expect(drawer.getByRole("link", { name: "Email", exact: true })).toHaveAttribute("href", "mailto:fixture%2Bprivate@example.invalid");
  const whatsapp = drawer.getByRole("link", { name: "WhatsApp", exact: true });
  await expect(whatsapp).toHaveAttribute("href", "https://wa.me/12025550100");
  await expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.locator("body")).not.toHaveAttribute("data-copied-contact", /.+/);
  await drawer.getByRole("button", { name: "Copy contact details" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-copied-contact", "fixture+private@example.invalid\n+12025550100");
  await expect(drawer.getByRole("status")).toContainText("Contact details copied.");
  expect(snapshotRequests).toBe(0);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.getByRole("row").filter({ hasText: "Synthetic Invalid" }).getByRole("button", { name: "View Details" }).click();
  await expect(drawer.getByText("No valid phone number or email is available.")).toBeVisible();
  await expect(drawer.getByRole("link")).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "Copy contact details" })).toHaveCount(0);
});

test("follow-up editor preserves the draft and saves selected changes against the latest revision", async ({ page, context }) => {
  await adminSession(context);
  let item = {
    id: "conflict-fixture", fullName: "Synthetic Follow-up", status: "new", email: "follow-up@example.invalid",
    submittedAt: "2026-01-01T18:30:00.000Z", updatedAt: "2026-01-01T18:31:00.000Z",
    nextFollowUpAt: businessDay as string | null, adminNotes: "Original synthetic notes",
  };
  const original = item.updatedAt;
  const concurrent = "2026-01-01T18:32:00.000Z";
  const concurrentDate = "2026-01-03";
  const updates: Record<string, unknown>[] = [];
  await page.route("**/api/admin/enquiries", async (route) => {
    const body = route.request().postDataJSON();
    if (route.request().method() === "POST") {
      expect(body.followUp).toBe("today");
      expect(body.sort).toBe("follow-up");
      return route.fulfill({ json: result(item.nextFollowUpAt ? [item] : []) });
    }
    expect(route.request().method()).toBe("PATCH");
    expect(new URL(route.request().url()).search).toBe("");
    updates.push(body);
    if (updates.length === 1) {
      expect(body).toEqual({ id: item.id, adminNotes: "Edited synthetic notes", nextFollowUpAt: null, expectedUpdatedAt: original });
      item = { ...item, status: "contacted", adminNotes: "Other saved synthetic notes", nextFollowUpAt: concurrentDate, updatedAt: concurrent };
      return route.fulfill({ status: 409, json: { error: "Someone changed this enquiry. Review the latest revision before saving.", latest: {
        id: item.id, status: item.status, updatedAt: item.updatedAt, adminNotes: item.adminNotes, nextFollowUpAt: item.nextFollowUpAt,
      } } });
    }
    expect(body).toEqual({ id: item.id, adminNotes: "Edited synthetic notes", nextFollowUpAt: null, expectedUpdatedAt: concurrent });
    item = { ...item, adminNotes: body.adminNotes, nextFollowUpAt: body.nextFollowUpAt, updatedAt: "2026-01-01T18:33:00.000Z" };
    return route.fulfill({ json: { success: true, enquiry: item } });
  });
  await page.goto(`${origin}/admin/enquiries?view=follow-ups&followUp=today`);
  const row = page.getByRole("row").filter({ hasText: item.fullName });
  await expect(row.getByText("Due today", { exact: true })).toBeVisible();
  await expect(row.locator(`time[datetime="${businessDay}"]`)).toContainText("2 Jan 2026");
  await row.getByRole("button", { name: "View Details" }).click();
  const drawer = page.getByRole("dialog", { name: "Enquiry details" });
  const notes = drawer.getByLabel("Private internal notes", { exact: true });
  const date = drawer.getByLabel("Follow-up date", { exact: true });
  await expect(date).toHaveValue(businessDay);
  await notes.fill("Edited synthetic notes");
  await drawer.getByRole("button", { name: "Clear date" }).click();
  await expect(date).toHaveValue("");
  await drawer.getByRole("button", { name: "Save changes" }).click();
  await expect(drawer.getByRole("heading", { name: "Review the latest revision" })).toBeFocused();
  await expect(notes).toHaveValue("Edited synthetic notes");
  await expect(drawer.getByText("Other saved synthetic notes")).toBeVisible();
  const dateConflict = drawer.getByRole("group", { name: "Follow-up date", exact: true });
  await expect(dateConflict.getByText("3 Jan 2026", { exact: true })).toBeVisible();
  const apply = drawer.getByRole("button", { name: "Apply to draft" });
  await expect(apply).toBeDisabled();
  await drawer.getByRole("group", { name: "Private internal notes", exact: true }).getByRole("radio", { name: /Keep my draft/ }).check();
  await expect(apply).toBeDisabled();
  await dateConflict.getByRole("radio", { name: /Keep my draft/ }).check();
  await apply.click();
  expect(updates).toHaveLength(1);
  await expect(drawer.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("contacted");
  await expect(date).toHaveValue("");
  await expect(notes).toHaveValue("Edited synthetic notes");
  await drawer.getByRole("button", { name: "Save changes" }).click();
  await expect(drawer.getByRole("status")).toContainText("Changes saved.");
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByText("Showing 0 of 0 enquiries")).toBeVisible();
  expect(updates).toHaveLength(2);
});

test("Trash, Restore and permanent deletion require explicit confirmation", async ({ page, context }) => {
  await adminSession(context);
  let item: { id: string; fullName: string; status: string; deletedAt: string | null } | null = {
    id: "trash-fixture", fullName: "Synthetic Closed", status: "closed", deletedAt: null,
  };
  const actions: Record<string, unknown>[] = [];
  await page.route("**/api/admin/enquiries", (route) => {
    const body = route.request().postDataJSON();
    if (route.request().method() === "POST") {
      const items = item && body.trashed === Boolean(item.deletedAt) ? [item] : [];
      return route.fulfill({ json: result(items) });
    }
    expect(route.request().method()).toBe("DELETE");
    expect(body.id).toBe("trash-fixture");
    actions.push(body);
    if (body.action === "trash" && item) {
      item = { ...item, deletedAt: "2026-01-02T12:00:00Z" };
      return route.fulfill({ json: { success: true, action: "trashed", enquiry: item } });
    }
    if (body.action === "restore" && item) {
      item = { ...item, deletedAt: null };
      return route.fulfill({ json: { success: true, action: "restored", enquiry: item } });
    }
    expect(body).toEqual({ id: "trash-fixture", action: "delete", confirm: "DELETE" });
    item = null;
    return route.fulfill({ json: { success: true, action: "deleted" } });
  });
  await page.goto(`${origin}/admin/enquiries`);
  const navigation = page.getByRole("navigation", { name: "Admin navigation" });
  const detail = page.getByRole("dialog", { name: "Enquiry details" });
  const open = page.getByRole("button", { name: "View Details" });
  const move = detail.getByRole("button", { name: "Move to Trash" });
  const moveConfirm = page.getByRole("dialog", { name: "Move to Trash" });
  await open.click();
  await move.click();
  await expect(moveConfirm).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(move).toBeFocused();
  expect(actions).toHaveLength(0);
  await move.click();
  await moveConfirm.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved to Trash.", { exact: true })).toBeVisible();
  await navigation.getByRole("link", { name: "Trash" }).click();
  await open.click();
  await detail.getByRole("button", { name: "Restore", exact: true }).click();
  await page.getByRole("dialog", { name: "Restore from Trash" }).getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByText("Trash is empty.")).toBeVisible();
  await navigation.getByRole("link", { name: "Enquiries", exact: true }).click();
  await open.click();
  await move.click();
  await moveConfirm.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved to Trash.", { exact: true })).toBeVisible();
  await navigation.getByRole("link", { name: "Trash" }).click();
  await open.click();
  await detail.getByRole("button", { name: "Delete permanently" }).click();
  const deleteConfirm = page.getByRole("dialog", { name: "Delete permanently" });
  const deleteButton = deleteConfirm.getByRole("button", { name: "Delete permanently" });
  const confirmation = deleteConfirm.getByLabel("Type DELETE to confirm");
  await expect(deleteButton).toBeDisabled();
  await confirmation.fill("delete");
  await expect(deleteButton).toBeDisabled();
  expect(actions.map(({ action }) => action)).toEqual(["trash", "restore", "trash"]);
  await confirmation.fill("DELETE");
  await deleteButton.click();
  await expect(page.getByText("Enquiry permanently deleted.")).toBeVisible();
  await expect(page.getByText("Trash is empty.")).toBeVisible();
  expect(actions.map(({ action }) => action)).toEqual(["trash", "restore", "trash", "delete"]);
});

test("consultation workflow saves status, notes and a date-only reminder across responsive sizes", async ({ page, context }) => {
  await adminSession(context);
  let item = {
    id: "consultation-fixture", fullName: "Synthetic Consultation", email: "consultation@example.invalid",
    status: "consultation_scheduled", nextFollowUpAt: "", adminNotes: "", updatedAt: "2026-01-01T12:00:00.000Z",
    appointmentAvailability: "migration-required",
  };
  let saved = false;
  await page.route("**/api/admin/enquiries", (route) => {
    const body = route.request().postDataJSON();
    if (route.request().method() === "POST") {
      expect(body.status).toBe("all");
      expect(body.appointmentWindow).toBe("today");
      expect(body.trashed).toBe(false);
      return route.fulfill({ json: { ...result(item.status === "consultation_scheduled" ? [item] : []), appointmentAvailability: "migration-required" } });
    }
    expect(route.request().method()).toBe("PATCH");
    expect(body).toEqual({
      id: item.id, expectedUpdatedAt: item.updatedAt, status: "closed", adminNotes: "Synthetic follow-up completed", nextFollowUpAt: "2026-01-04",
    });
    saved = true;
    item = { ...item, ...body, updatedAt: "2026-01-01T13:00:00.000Z" };
    return route.fulfill({ json: { success: true, enquiry: item } });
  });
  await page.goto(`${origin}/admin/enquiries?view=consultations`);
  const drawer = page.getByRole("dialog", { name: "Enquiry details" });
  const open = page.getByRole("button", { name: "View Details" });
  await expect(open).toBeVisible();
  await expect(page.getByText(/Consultation scheduling requires database migration 005/)).toBeVisible();
  for (const width of [1280, 1024, 768, 360]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const rect = await open.boundingBox();
    expect(rect && rect.x + rect.width).toBeLessThanOrEqual(width);
  }
  await expect(page.getByRole("button", { name: /Switch to (light|dark) mode/ })).toHaveCount(0);
  await open.click();
  await expect(page.locator(".dark").getByRole("dialog", { name: "Enquiry details" })).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Email", exact: true })).toBeVisible();
  await expect(drawer.getByRole("textbox", { name: "Appointment date", exact: true })).toHaveCount(0);
  expect(await drawer.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(360);
  await drawer.getByRole("combobox", { name: "Status", exact: true }).selectOption("closed");
  const date = drawer.getByLabel("Follow-up date", { exact: true });
  await date.fill("2026-01-04");
  await drawer.getByLabel("Private internal notes", { exact: true }).fill("Synthetic follow-up completed");
  await drawer.getByRole("button", { name: "Save changes" }).click();
  await expect(drawer.getByRole("status")).toContainText("Changes saved.");
  await expect(date).toHaveValue("2026-01-04");
  await expect(drawer.getByRole("button", { name: "Move to Trash" })).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByText("No enquiries in this appointment group.")).toBeVisible();
  expect(saved).toBe(true);
});

test("real offline admin routes reject unauthorized actions and invalid filters before storage", async ({ request }) => {
  const url = `${origin}/api/admin/enquiries`;
  const headers = { Cookie: `ns_admin_session=${createSessionToken(admin, adminSecret)}` };
  const revision = "2026-01-01T00:00:00.000Z";
  const foreign = { ...headers, Origin: "https://outside.invalid" };
  expect((await request.post(url, { data: { sort: "newest" } })).status()).toBe(401);
  expect((await request.post(url, { data: { id: "synthetic-recent-detail" } })).status()).toBe(401);
  expect((await request.post(url, { headers: foreign, data: { search: "synthetic" } })).status()).toBe(403);
  expect((await request.post(url, { headers: foreign, data: { id: "synthetic-recent-detail" } })).status()).toBe(403);
  expect((await request.post(url, { headers, data: { id: "synthetic-recent-detail", status: "all" } })).status()).toBe(400);
  const detail = await request.post(url, { headers, data: { id: "synthetic-recent-detail" } });
  expect(detail.status()).toBe(200);
  expect(detail.headers()["cache-control"]).toBe("no-store, private");
  expect(await detail.json()).toMatchObject({ enquiry: { id: "synthetic-recent-detail", fullName: "Synthetic Recent Detail" } });
  const appointmentEdit = { id: "synthetic-recent-detail", expectedUpdatedAt: revision, appointment: { date: "2026-01-02", time: "09:30" } };
  expect((await request.patch(url, { headers: foreign, data: appointmentEdit })).status()).toBe(403);
  const unsupported = await request.patch(url, { headers, data: appointmentEdit });
  expect(unsupported.status()).toBe(409);
  expect(unsupported.headers()["cache-control"]).toBe("no-store, private");
  expect(await unsupported.json()).toMatchObject({ code: "APPOINTMENT_MIGRATION_REQUIRED" });
  const invalidAnalytics = await request.get(`${url}/summary?dateFrom=2026-01-03&dateTo=2026-01-02`, { headers });
  expect(invalidAnalytics.status()).toBe(400);
  expect(invalidAnalytics.headers()["cache-control"]).toBe("no-store, private");
  expect((await request.patch(url, { headers: foreign, data: { id: "synthetic", expectedUpdatedAt: revision, adminNotes: "synthetic" } })).status()).toBe(403);
  expect((await request.delete(url, { headers: foreign, data: { id: "synthetic", action: "delete", confirm: "DELETE" } })).status()).toBe(403);
  expect((await request.delete(url, { headers, data: { id: "synthetic", action: "delete", confirm: "delete" } })).status()).toBe(400);
  for (const nextFollowUpAt of ["2026-02-29", "2026-01-02T00:00:00.000Z"]) {
    const reply = await request.patch(url, { headers, data: { id: "synthetic", expectedUpdatedAt: revision, nextFollowUpAt } });
    expect(reply.status()).toBe(400);
    expect(await reply.json()).toEqual({ error: "Invalid follow-up date." });
  }
  for (const data of [{ sort: "unknown" }, { followUp: "unknown" }, { trashed: true, followUp: "today" }, { trashed: true, status: "open" }, { dateTo: "2026-02-29" }, { dateFrom: "2026-01-02", dateTo: "2026-01-01" }]) {
    const reply = await request.post(url, { headers, data });
    expect(reply.status()).toBe(400);
    expect(reply.headers()["cache-control"]).toBe("no-store, private");
  }
});

test("overview refreshes database counts and scopes only the analytics breakdowns", async ({ page, context }) => {
  await adminSession(context);
  let requestCount = 0;
  let failRefresh = false;
  const ranges: URLSearchParams[] = [];
  const aggregates = {
    total: 10, open: 7, new: 4, contacted: 2, consultations: 1, closed: 3,
    overdue: 1, dueToday: 1, upcoming: 2, trash: 2, asOfDate: businessDay,
    byCategory: { "not-sure": 10 },
    bySource: { "entry:direct": 3, "entry:home-hero": 2, "entry:home-contact": 2, "entry:unknown": 1, direct: 2 },
    bySourceStatus: {
      "entry:direct": originStatuses({ new: 2, contacted: 1 }),
      "entry:home-hero": originStatuses({ new: 1, closed: 1 }),
      "entry:home-contact": originStatuses({ contacted: 1, closed: 1 }),
      "entry:unknown": originStatuses({ new: 1 }),
      direct: originStatuses({ consultation_scheduled: 1, closed: 1 }),
    }, recent: [],
  };
  await page.route(/\/api\/admin\/enquiries\/summary(?:\?.*)?$/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has("dateFrom")) {
      ranges.push(params);
      return route.fulfill({ json: {
        ...aggregates, total: 1, open: 1, new: 1, contacted: 0, consultations: 0, closed: 0,
        byCategory: { "metabolic-bone-health": 1 }, bySource: { "entry:calculator-bmi": 1 },
        bySourceStatus: { "entry:calculator-bmi": originStatuses({ new: 1 }) },
      } });
    }
    requestCount += 1;
    if (failRefresh) return route.fulfill({ status: 503, json: { error: "Enquiry totals are temporarily unavailable." } });
    return route.fulfill({ json: requestCount === 1 ? aggregates : {
      ...aggregates, total: 12, open: 9, new: 6, trash: 3,
      byCategory: { "not-sure": 12 }, bySource: { ...aggregates.bySource, "entry:header": 2 },
      bySourceStatus: { ...aggregates.bySourceStatus, "entry:header": originStatuses({ new: 2 }) },
    } });
  });
  await page.goto(`${origin}/admin`);
  const total = page.getByRole("link", { name: "Total Enquiries", exact: true });
  const trash = page.getByRole("navigation", { name: "Admin navigation" }).getByRole("link", { name: "Trash", exact: true });
  const timestamp = page.getByText("Last updated", { exact: false }).locator("time");
  const origins = page.getByRole("region", { name: "Enquiry origins" });
  await expect(total).toHaveAccessibleDescription("10");
  await expect(timestamp).toHaveAttribute("datetime", /T.+Z$/);
  const firstUpdate = await timestamp.getAttribute("datetime");
  await expect(trash).toHaveAccessibleDescription("2");
  await expect(origins.getByText("Direct form entry", { exact: true })).toBeVisible();
  await expect(origins.getByText("Unknown", { exact: true })).toBeVisible();
  await expect(origins.getByText("Legacy attribution", { exact: true })).toBeVisible();
  const homepage = origins.getByText("Homepage", { exact: true }).locator("..");
  await expect(homepage.locator(":scope > dd").first()).toHaveText("4");
  await homepage.locator('summary[aria-label="Statuses for Homepage"]').click();
  await expect(homepage.locator("details dl > div").filter({ hasText: /^Closed2$/ }).getByText("2", { exact: true })).toBeVisible();
  await page.getByLabel("Received from").fill("2026-01-02");
  await page.getByLabel("Received through").fill("2026-01-01");
  await expect(page.getByRole("button", { name: "Apply dates" })).toBeDisabled();
  await page.getByLabel("Received through").fill("2026-01-02");
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(origins.getByText("BMI calculator", { exact: true })).toBeVisible();
  await expect(origins.getByText("Homepage", { exact: true })).toHaveCount(0);
  const bmi = origins.getByText("BMI calculator", { exact: true }).locator("..");
  await bmi.locator('summary[aria-label="Statuses for BMI calculator"]').click();
  await expect(bmi.locator("details dl > div").filter({ hasText: /^New1$/ }).getByText("1", { exact: true })).toBeVisible();
  expect(ranges[0].get("dateFrom")).toBe("2026-01-02");
  expect(ranges[0].get("dateTo")).toBe("2026-01-02");
  expect(ranges[0].get("recent")).toBe("0");
  await expect(total).toHaveAccessibleDescription("10");
  await expect(trash).toHaveAccessibleDescription("2");
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(total).toHaveAccessibleDescription("12");
  await expect(timestamp).not.toHaveAttribute("datetime", firstUpdate!);
  await expect(trash).toHaveAccessibleDescription("3");
  await expect(origins.getByText("BMI calculator", { exact: true })).toBeVisible();
  expect(ranges).toHaveLength(2);
  await page.getByRole("button", { name: "Clear dates" }).click();
  await expect(origins.getByText("Direct form entry", { exact: true })).toBeVisible();
  const successfulUpdate = await timestamp.getAttribute("datetime");
  failRefresh = true;
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Enquiry totals are temporarily unavailable." })).toBeVisible();
  await expect(total).toHaveCount(0);
  await expect(trash).not.toHaveAttribute("aria-describedby");
  await expect(timestamp).toHaveAttribute("datetime", successfulUpdate!);
});

test("closed enquiries filter and paginate, then reopen or move to Trash with the existing safeguards", async ({ page, context }) => {
  await adminSession(context);
  let timestamp = "2026-01-01T18:30:00.000Z";
  const records = Array.from({ length: 21 }, (_, index) => ({
    id: `closed-${index + 1}`, fullName: `Synthetic Closed ${index + 1}`, status: "closed",
    selectedServiceCategory: "metabolic-bone-health", updatedAt: timestamp, deletedAt: null as string | null,
  }));
  const queries: Record<string, unknown>[] = [];
  let latestPatch: unknown;
  let latestTrash: unknown;
  await page.route(/\/api\/admin\/enquiries\/summary(?:\?.*)?$/, (route) => {
    const closed = records.filter((item) => !item.deletedAt && item.status === "closed").length;
    const open = records.filter((item) => !item.deletedAt && item.status !== "closed").length;
    return route.fulfill({ json: {
      total: closed + open, open, closed, new: open, contacted: 0, consultations: 0, dueToday: 0, overdue: 0, upcoming: 0,
      trash: records.filter(({ deletedAt }) => deletedAt).length, asOfDate: businessDay,
      bySource: { "entry:unknown": open + closed }, bySourceStatus: { "entry:unknown": originStatuses({ new: open, closed }) },
      byCategory: {}, recent: [],
    } });
  });
  await page.route("**/api/admin/enquiries", (route) => {
    const body = route.request().postDataJSON();
    if (route.request().method() === "POST") {
      queries.push(body);
      const matches = records.filter((enquiry) => Boolean(enquiry.deletedAt) === body.trashed &&
        (body.status === "all" || (body.status === "open" ? enquiry.status !== "closed" : enquiry.status === body.status)) &&
        (body.category === "all" || enquiry.selectedServiceCategory === body.category) &&
        (!body.search || enquiry.fullName.toLowerCase() === body.search.toLowerCase()));
      return route.fulfill({ json: result(matches.slice((body.page - 1) * 20, body.page * 20), matches.length, body.page) });
    }
    const item = records.find((enquiry) => enquiry.id === body.id)!;
    if (route.request().method() === "PATCH") {
      latestPatch = body;
      expect(body.expectedUpdatedAt).toBe(item.updatedAt);
      item.status = body.status;
      timestamp = "2026-01-01T18:31:00.000Z";
      item.updatedAt = timestamp;
      return route.fulfill({ json: { success: true, enquiry: item } });
    }
    expect(route.request().method()).toBe("DELETE");
    latestTrash = body;
    expect(item.status).toBe("closed");
    item.deletedAt = "2026-01-02T10:00:00.000Z";
    return route.fulfill({ json: { success: true, action: "trashed", enquiry: item } });
  });
  await page.goto(`${origin}/admin/enquiries?view=closed`);
  const navigation = page.getByRole("navigation", { name: "Admin navigation" });
  const closedLink = navigation.getByRole("link", { name: "Closed Enquiries", exact: true });
  await expect(closedLink).toHaveAttribute("aria-current", "page");
  await expect(closedLink).toHaveAccessibleDescription("21");
  await expect(page.getByText("Showing 20 of 21 enquiries")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.getByText("Synthetic Closed 21", { exact: true })).toBeVisible();
  await page.getByText("Service and date filters", { exact: true }).click();
  await page.getByRole("combobox", { name: "Service interest", exact: true }).selectOption("metabolic-bone-health");
  await page.getByLabel("Search", { exact: true }).fill("Synthetic Closed 21");
  await page.getByLabel("Search", { exact: true }).press("Enter");
  await expect.poll(() => queries.at(-1)).toMatchObject({
    status: "closed", page: 1, search: "Synthetic Closed 21", category: "metabolic-bone-health", trashed: false,
  });
  await page.getByRole("button", { name: "View Details" }).click();
  const drawer = page.getByRole("dialog", { name: "Enquiry details" });
  await drawer.getByRole("button", { name: "Reopen as New" }).click();
  await expect(drawer.getByRole("combobox", { name: "Status" })).toHaveValue("new");
  expect(latestPatch).toBeUndefined();
  await drawer.getByRole("button", { name: "Save changes" }).click();
  await expect(drawer.getByRole("status")).toContainText("Changes saved.");
  expect(latestPatch).toEqual({ id: "closed-21", expectedUpdatedAt: "2026-01-01T18:30:00.000Z", status: "new" });
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByText("No enquiries match these filters.")).toBeVisible();
  await expect(closedLink).toHaveAccessibleDescription("20");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("row").filter({ has: page.getByText("Synthetic Closed 1", { exact: true }) }).getByRole("button", { name: "View Details" }).click();
  await drawer.getByRole("button", { name: "Move to Trash" }).click();
  const confirm = page.getByRole("dialog", { name: "Move to Trash" });
  await expect(confirm).toBeVisible();
  expect(latestTrash).toBeUndefined();
  await confirm.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("Moved to Trash.", { exact: true })).toBeVisible();
  expect(latestTrash).toEqual({ id: "closed-1", action: "trash" });
  await expect(closedLink).toHaveAccessibleDescription("19");
  await expect(navigation.getByRole("link", { name: "Trash", exact: true })).toHaveAccessibleDescription("1");
  await navigation.getByRole("link", { name: "Enquiries", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("open");
  await expect(page.getByText("Synthetic Closed 21", { exact: true })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
});

for (const theme of ["light", "dark"] as const) {
  test(`enquiry drawer types, selects and clears dates with background scrolling locked with ${theme} system preference`, async ({ page, context }, testInfo) => {
    await adminSession(context);
    const mobile = testInfo.project.name === "mobile-chrome";
    await page.setViewportSize(mobile ? { width: 360, height: 640 } : { width: 1366, height: 680 });
    const item = {
      id: "synthetic-date-entry", fullName: "Synthetic Date Entry", status: "new",
      nextFollowUpAt: null as string | null, updatedAt: "2026-01-01T10:00:00.000Z",
    };
    const records = [item, ...Array.from({ length: 19 }, (_, i) => ({ ...item, id: `scroll-${i}`, fullName: `Synthetic Scrolling ${i + 1}` }))];
    const updates: (string | null)[] = [];
    await page.route("**/api/admin/enquiries", (route) => {
      const body = route.request().postDataJSON();
      if (route.request().method() === "POST") return route.fulfill({ json: result(records) });
      expect(route.request().method()).toBe("PATCH");
      expect(body).toEqual({ id: item.id, expectedUpdatedAt: item.updatedAt, nextFollowUpAt: body.nextFollowUpAt });
      updates.push(body.nextFollowUpAt);
      item.nextFollowUpAt = body.nextFollowUpAt;
      item.updatedAt = new Date(Date.parse(item.updatedAt) + 1).toISOString();
      return route.fulfill({ json: { success: true, enquiry: item } });
    });
    await page.goto(`${origin}/admin/enquiries`);
    await page.emulateMedia({ colorScheme: theme });
    const open = page.getByRole("row").filter({ hasText: item.fullName }).getByRole("button", { name: "View Details" });
    await open.click();
    const drawer = page.getByRole("dialog", { name: "Enquiry details" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    expect(await drawer.evaluate((node) => getComputedStyle(node).colorScheme)).toBe("dark");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe("hidden");
    const backgroundScroll = await page.evaluate(() => window.scrollY);
    if (!mobile) {
      await page.mouse.move(130, 380);
      await page.mouse.wheel(0, 600);
    }
    const bounds = (await drawer.boundingBox())!;
    await page.mouse.move(bounds.x + bounds.width / 2, 400);
    await page.mouse.wheel(0, 650);
    await expect.poll(() => drawer.locator(":scope > div").evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(backgroundScroll);
    await expect(drawer.getByRole("button", { name: "View Snapshot details" })).toBeInViewport();

    const date = drawer.getByRole("textbox", { name: "Follow-up date", exact: true });
    const save = drawer.getByRole("button", { name: "Save changes" });
    const picker = drawer.getByRole("button", { name: "Choose follow-up date" });
    await date.click();
    await date.pressSequentially("2027-02-29");
    await date.press("Tab");
    await expect(drawer.getByText("Enter a valid date in YYYY-MM-DD format.")).toBeVisible();
    await expect(save).toBeDisabled();
    expect(updates).toHaveLength(0);
    await date.press("ControlOrMeta+a");
    await date.pressSequentially("2028-02-28");
    await expect(date).toHaveValue("2028-02-28");
    await save.click();
    await expect(drawer.getByRole("status")).toContainText("Changes saved.");
    await expect(date).toHaveValue("2028-02-28");

    await expect(picker.locator("svg")).toBeVisible();
    await drawer.locator('input[type="date"]').evaluate((element) => {
      element.addEventListener("change", (event) => {
        element.setAttribute("data-native-change", String(event.isTrusted));
      });
    });
    if (mobile) await picker.tap();
    else await picker.click();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(drawer.locator('input[type="date"]')).toHaveAttribute("data-native-change", "true");
    await expect(date).toHaveValue("2028-02-29");
    await save.click();
    await expect(drawer.getByRole("status")).toContainText("Changes saved.");
    await expect(date).toHaveValue("2028-02-29");

    await drawer.getByRole("button", { name: "Clear date" }).click();
    await expect(date).toBeFocused();
    await expect(date).toHaveValue("");
    await save.click();
    await expect(drawer.getByRole("status")).toContainText("Changes saved.");
    expect(updates).toEqual(["2028-02-28", "2028-02-29", null]);
    expect(item.nextFollowUpAt).toBeNull();
    await drawer.getByRole("button", { name: "Close", exact: true }).click();
    await expect(drawer).toHaveCount(0);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe("hidden");
  });
}

type Appointment = { date: string | null; time: string | null };

for (const theme of ["light", "dark"] as const) {
  test(`Stage 5B drawer shows DST, half-hour offsets and date rollover with ${theme} system preference`, async ({ page, context, isMobile }, testInfo) => {
    await adminSession(context);
    await page.setViewportSize({ width: isMobile ? 360 : 1366, height: 715 });
    const baseline = {
      status: "consultation_scheduled", submittedAt: "2026-03-08T05:29:00.000Z",
      nextFollowUpAt: "2026-03-08", updatedAt: "2026-03-08T05:29:00.000Z",
      appointmentAvailability: "available", appointment: { date: "2026-03-08", time: "11:00" },
    };
    const client = { ...baseline, id: "time-zone-fixture", fullName: "Synthetic Time Zone Enquiry", clientTimeZone: "America/St_Johns" };
    const older = { ...baseline, id: "time-zone-older-fixture", fullName: "Synthetic Older Enquiry" };
    await page.route("**/api/admin/enquiries", (route) => {
      expect(route.request().method()).toBe("POST");
      return route.fulfill({ json: result([client, older]) });
    });
    await page.goto(`${origin}/admin/enquiries`);
    await page.emulateMedia({ colorScheme: theme });
    const open = page.getByRole("row").filter({ hasText: client.fullName }).getByRole("button", { name: "View Details" });
    await open.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog", { name: "Enquiry details" });
    await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    expect(await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);

    const received = drawer.getByRole("region", { name: "Received time", exact: true });
    await expect(received.getByText("Admin time (Asia/Kolkata)", { exact: true })).toBeVisible();
    await expect(received.getByText("Client time (America/St_Johns)", { exact: true })).toBeVisible();
    await expect(received.locator("time")).toHaveText(["8 Mar 2026, 10:59 GMT+05:30", "8 Mar 2026, 01:59 GMT-03:30"]);
    await expect(received.locator('time[datetime="2026-03-08T05:29:00.000Z"]')).toHaveCount(2);
    await received.screenshot({ path: testInfo.outputPath("admin-received-times.png"), scale: "css", animations: "disabled" });

    const appointment = drawer.getByRole("region", { name: "Consultation appointment times", exact: true });
    await expect(appointment.getByText("Admin time (Asia/Kolkata)", { exact: true })).toBeVisible();
    await expect(appointment.getByText("Client time (America/St_Johns)", { exact: true })).toBeVisible();
    await expect(appointment.locator("time")).toHaveText(["8 Mar 2026, 11:00 GMT+05:30", "8 Mar 2026, 03:00 GMT-02:30"]);
    await expect(appointment.locator('time[datetime="2026-03-08T05:30:00.000Z"]')).toHaveCount(2);

    const time = drawer.getByRole("textbox", { name: "Appointment time (optional)", exact: true });
    await time.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("00:15");
    await expect(appointment.locator("time")).toHaveText(["8 Mar 2026, 00:15 GMT+05:30", "7 Mar 2026, 15:15 GMT-03:30"]);
    await expect(appointment.locator('time[datetime="2026-03-07T18:45:00.000Z"]')).toHaveCount(2);
    await appointment.screenshot({ path: testInfo.outputPath("admin-appointment-rollover.png"), scale: "css", animations: "disabled" });

    await time.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await expect(appointment).toHaveCount(0);
    await expect(drawer.getByRole("textbox", { name: "Appointment date", exact: true })).toHaveValue("2026-03-08");
    await expect(drawer.getByRole("textbox", { name: "Follow-up date", exact: true })).toHaveValue("2026-03-08");
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(open).toBeFocused();

    await page.getByRole("row").filter({ hasText: older.fullName }).getByRole("button", { name: "View Details" }).click();
    await expect(drawer.getByText(/Received .* IST/)).toBeVisible();
    await expect(received).toHaveCount(0);
    await expect(appointment).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`appointment drawer uses keyboard, native calendar and independent clearing with ${theme} system preference`, async ({ page, context }, testInfo) => {
    await adminSession(context);
    const mobile = testInfo.project.name === "mobile-chrome";
    const width = mobile ? 360 : 1366;
    await page.setViewportSize({ width, height: 715 });
    const item = {
      id: "synthetic-appointment-entry", fullName: "Synthetic Appointment Entry", status: "new",
      nextFollowUpAt: "2028-03-03", updatedAt: "2026-01-01T10:00:00.000Z",
      appointmentAvailability: "available", appointment: { date: null, time: null } as Appointment,
    };
    const updates: Appointment[] = [];
    await page.route("**/api/admin/enquiries", (route) => {
      const body = route.request().postDataJSON();
      if (route.request().method() === "POST") return route.fulfill({ json: result([item]) });
      expect(route.request().method()).toBe("PATCH");
      expect(body).toEqual({ id: item.id, expectedUpdatedAt: item.updatedAt, appointment: body.appointment });
      updates.push(body.appointment);
      item.appointment = body.appointment;
      if (item.appointment.date) item.status = "consultation_scheduled";
      item.updatedAt = new Date(Date.parse(item.updatedAt) + 1).toISOString();
      return route.fulfill({ json: { success: true, enquiry: item } });
    });
    await page.goto(`${origin}/admin/enquiries`);
    await page.emulateMedia({ colorScheme: theme });
    await page.getByRole("button", { name: "View Details" }).click();
    const drawer = page.getByRole("dialog", { name: "Enquiry details" });
    await expect(drawer.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    expect(await drawer.evaluate((node) => getComputedStyle(node).colorScheme)).toBe("dark");
    expect(await drawer.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe("hidden");

    const date = drawer.getByRole("textbox", { name: "Appointment date", exact: true });
    const time = drawer.getByRole("textbox", { name: "Appointment time (optional)", exact: true });
    const reminder = drawer.getByRole("textbox", { name: "Follow-up date", exact: true });
    const save = drawer.getByRole("button", { name: "Save changes" });
    await expect(time).toBeDisabled();
    await date.click();
    await date.pressSequentially("2028-02-28");
    await expect(time).toBeEnabled();
    await date.press("Tab");
    await expect(drawer.getByRole("button", { name: "Choose appointment date" })).toBeFocused();
    await time.click();
    await time.pressSequentially("24:00");
    await expect(time).toHaveAttribute("aria-invalid", "true");
    await expect(save).toBeDisabled();
    await time.press("ControlOrMeta+a");
    await time.pressSequentially("09:05");
    await save.click();
    await expect(drawer.getByRole("status").filter({ hasText: "Changes saved." })).toBeVisible();
    await expect(date).toHaveValue("2028-02-28");
    await expect(time).toHaveValue("09:05");
    await expect(reminder).toHaveValue("2028-03-03");
    await expect(drawer.getByRole("combobox", { name: "Status" })).toHaveValue("consultation_scheduled");

    const picker = drawer.getByRole("button", { name: "Choose appointment date" });
    const nativeDate = drawer.locator('#edit-appointment-date + button + input[type="date"]');
    await expect(picker.locator("svg")).toBeVisible();
    await nativeDate.evaluate((node) => { node.addEventListener("change", (event) => node.setAttribute("data-trusted", String(event.isTrusted))); });
    if (mobile) await picker.tap();
    else await picker.click();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(nativeDate).toHaveAttribute("data-trusted", "true");
    await expect(date).toHaveValue("2028-02-29");
    await expect(time).toHaveValue("09:05");
    await save.click();
    await expect(drawer.getByRole("status").filter({ hasText: "Changes saved." })).toBeVisible();

    await drawer.getByRole("button", { name: "Clear appointment date", exact: true }).click();
    await expect(date).toBeFocused();
    await expect(time).toHaveValue("");
    await expect(time).toBeDisabled();
    await save.click();
    await expect(drawer.getByRole("status").filter({ hasText: "Changes saved." })).toBeVisible();
    await expect(drawer.getByText("Awaiting scheduling", { exact: true })).toBeVisible();
    await expect(reminder).toHaveValue("2028-03-03");
    expect(updates).toEqual([
      { date: "2028-02-28", time: "09:05" }, { date: "2028-02-29", time: "09:05" }, { date: null, time: null },
    ]);
  });
}

test("Overview appointment actions open the right groups and preserve workflow status navigation", async ({ page, context }) => {
  await adminSession(context);
  const fixture = { id: "synthetic-appointment", nextFollowUpAt: "2026-01-15", status: "contacted", email: "calendar@example.invalid",
    selectedServiceCategory: "strength-fitness-performance", updatedAt: "2026-01-01T10:00:00.000Z", appointmentAvailability: "available" };
  const items = {
    today: { ...fixture, fullName: "Synthetic Today", appointment: { date: businessDay, time: "09:30" } },
    upcoming: { ...fixture, fullName: "Synthetic Upcoming", appointment: { date: "2026-01-03", time: null } },
    past: { ...fixture, fullName: "Synthetic Past", appointment: { date: "2026-01-01", time: "13:00" } },
    awaiting: { ...fixture, fullName: "Synthetic Awaiting", status: "consultation_scheduled", appointment: { date: null, time: null } },
  };
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/admin/enquiries", (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const item = items[body.appointmentWindow as keyof typeof items];
    return route.fulfill({ json: { ...result(item ? [item] : []), appointmentAvailability: "available" } });
  });
  await page.route("**/api/admin/enquiries/summary*", (route) => route.fulfill({ json: {
    total: 5, open: 4, new: 0, contacted: 3, consultations: 1, closed: 1, dueToday: 0, overdue: 0, upcoming: 3, trash: 0,
    asOfDate: businessDay, byCategory: {}, bySource: {}, bySourceStatus: {}, recent: [],
    appointmentAvailability: "available", appointments: { today: 1, upcoming: 1, past: 1, awaiting: 1 },
  } }));
  await page.goto(`${origin}/admin`);
  const workflow = page.getByRole("link", { name: "Consultations scheduled", exact: true });
  await expect(workflow).toHaveAccessibleDescription("1");
  await expect(workflow).toHaveAttribute("href", "/admin/enquiries?status=consultation_scheduled");
  const today = page.getByRole("region", { name: "Consultation appointments" }).getByRole("link", { name: "Today's consultations" });
  await expect(today).toHaveAccessibleDescription("1");
  await today.click();
  await expect(page.getByText("Synthetic Today", { exact: true })).toBeVisible();
  await expect(page.getByText(/09:30 IST/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Email", exact: true })).toHaveAttribute("href", "mailto:calendar@example.invalid");
  const groups = page.getByRole("navigation", { name: "Consultation appointment groups" });
  for (const [window, title, display] of [
    ["upcoming", "Upcoming consultations", "Time not assigned"], ["past", "Past consultation appointments", "13:00 IST"],
    ["awaiting", "Awaiting scheduling", "Awaiting scheduling"],
  ] as const) {
    const link = groups.getByRole("link", { name: title, exact: true });
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("row").filter({ hasText: items[window].fullName })).toContainText(display);
    expect(requests.at(-1)).toMatchObject({ appointmentWindow: window, status: "all", trashed: false });
  }
  await page.getByRole("button", { name: "View Details" }).click();
  const drawer = page.getByRole("dialog", { name: "Enquiry details" });
  await expect(drawer.getByRole("textbox", { name: "Follow-up date", exact: true })).toHaveValue("2026-01-15");
  await expect(drawer.getByRole("textbox", { name: "Appointment date", exact: true })).toHaveValue("");
});

test("appointment conflict recovery applies the saved date and time together", async ({ page, context }) => {
  await adminSession(context);
  const original = "2026-01-01T12:00:00.000Z";
  const latest = "2026-01-01T12:30:00.000Z";
  const item = {
    id: "synthetic-appointment-conflict", fullName: "Synthetic Appointment Conflict", status: "consultation_scheduled",
    updatedAt: original, nextFollowUpAt: "2026-01-10", adminNotes: "", appointmentAvailability: "available",
    appointment: { date: "2026-01-03", time: "09:30" } as Appointment,
  };
  const edits: Record<string, unknown>[] = [];
  await page.route("**/api/admin/enquiries", (route) => {
    const body = route.request().postDataJSON();
    if (route.request().method() === "POST") return route.fulfill({ json: result([item]) });
    edits.push(body);
    if (edits.length === 1) {
      item.appointment = { date: "2026-01-04", time: "08:00" };
      item.updatedAt = latest;
      return route.fulfill({ status: 409, json: { error: "Someone changed this enquiry.", latest: {
        id: item.id, updatedAt: latest, status: item.status, nextFollowUpAt: item.nextFollowUpAt, adminNotes: "", appointment: item.appointment,
      } } });
    }
    return route.fulfill({ json: { success: true, enquiry: { ...item, adminNotes: body.adminNotes, updatedAt: "2026-01-01T13:00:00.000Z" } } });
  });
  await page.goto(`${origin}/admin/enquiries`);
  await page.getByRole("button", { name: "View Details" }).click();
  const drawer = page.getByRole("dialog", { name: "Enquiry details" });
  const date = drawer.getByRole("textbox", { name: "Appointment date", exact: true });
  const time = drawer.getByRole("textbox", { name: "Appointment time (optional)", exact: true });
  await time.fill("10:45");
  await drawer.getByRole("textbox", { name: "Private internal notes" }).fill("Synthetic draft notes");
  await drawer.getByRole("button", { name: "Save changes" }).click();
  const conflict = drawer.getByRole("group", { name: "Consultation appointment" });
  await expect(conflict.getByRole("radio", { name: /Use saved version/ })).toBeVisible();
  await expect(conflict.getByText("4 Jan 2026 · 08:00 IST")).toBeVisible();
  await conflict.getByRole("radio", { name: /Use saved version/ }).check();
  await drawer.getByRole("button", { name: "Apply to draft" }).click();
  await expect(date).toHaveValue("2026-01-04");
  await expect(time).toHaveValue("08:00");
  await drawer.getByRole("button", { name: "Save changes" }).click();
  await expect(drawer.getByRole("status").filter({ hasText: "Changes saved." })).toBeVisible();
  expect(edits[1]).toEqual({ id: item.id, expectedUpdatedAt: latest, adminNotes: "Synthetic draft notes" });
});

test("bulk route protects authentication, request origin and typed deletion count", async ({ request }) => {
  const url = origin + "/api/admin/enquiries/bulk";
  const headers = { Cookie: `ns_admin_session=${createSessionToken(admin, adminSecret)}` };
  const data = { action: "delete", items: [{ id: "a", status: "closed", revision: "2026-01-01T00:00:00.000Z" }], confirm: "DELETE 2" };
  expect((await request.post(url, { data })).status()).toBe(401);
  expect((await request.post(url, { headers: { ...headers, Origin: "https://outside.invalid" }, data })).status()).toBe(403);
  const invalid = await request.post(url, { headers, data });
  expect(invalid.status()).toBe(400);
  expect(invalid.headers()["cache-control"]).toBe("no-store, private");
});

test("bulk controls scope selection to visible records and confirm destructive changes", async ({ page, context }) => {
  test.setTimeout(90000);
  await adminSession(context);
  const updatedAt = "2026-01-01T10:00:00.000Z";
  const items = ["a", "b"].map(id => ({ id, fullName: "Synthetic " + id, status: "new", submittedAt: updatedAt, updatedAt }));
  const actions: string[] = [];
  let conflict = false;
  let expired = false;
  await page.route("**/api/admin/enquiries/summary*", route => route.fulfill({ json: {
    total: 2, open: 2, new: 2, contacted: 0, consultations: 0, closed: 0, dueToday: 0, overdue: 0, upcoming: 0,
    trash: 2, asOfDate: businessDay, byCategory: {}, bySource: {}, bySourceStatus: {},
    recent: items.map(({ id, fullName, status, submittedAt }) => ({ id, fullName, status, submittedAt, category: "not-sure" })),
  } }));
  await page.route("**/api/admin/enquiries", route => {
    const { trashed, status } = route.request().postDataJSON();
    return route.fulfill({ json: result(items.map((item, index) => ({
      ...item, status: trashed || status === "closed" || (status === "all" && index) ? "closed" : "new",
      deletedAt: trashed ? updatedAt : null,
    }))) });
  });
  await page.route("**/api/admin/enquiries/bulk", route => {
    const body = route.request().postDataJSON();
    expect(route.request().method()).toBe("POST");
    expect(JSON.stringify(body)).not.toContain("Synthetic");
    expect(body.items.map((row: { id: string }) => row.id)).toEqual(["a", "b"]);
    actions.push(body.action);
    if (expired || conflict) return route.fulfill({ status: expired ? 401 : 409, json: {} });
    if (body.action === "review") return route.fulfill({ json: { revisions: items.map(({ id }) => ({ id, revision: updatedAt })) } });
    for (const entry of body.items) expect(entry.revision).toBe(updatedAt);
    if (body.action === "delete") expect(body.confirm).toBe("DELETE 2");
    return route.fulfill({ json: { action: body.action, count: 2 } });
  });
  const visit = (view: string) => page.goto(origin + "/admin/enquiries?view=" + view);
  const select = page.getByRole("checkbox", { name: "Select page" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const complete = async (name: string) => {
    await button(name).click();
    await expect(dialog).toContainText("2 enquiries selected");
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };
  await visit("overview");
  await page.getByRole("checkbox", { name: "Select recent enquiries" }).check();
  await complete("Close selected");
  await expect(page.getByText("Closed · 2 enquiries")).toBeVisible();
  expect(actions).toEqual(["review", "close"]);
  await visit("enquiries&status=all");
  await page.getByRole("checkbox", { name: /Select Synthetic a/ }).check();
  await expect(select).toHaveJSProperty("indeterminate", true);
  await select.check();
  await expect(page.getByText("Select open or closed enquiries separately.")).toBeVisible();
  await expect(button("Move to Trash")).toHaveCount(0);
  await page.getByLabel("Sort by").selectOption("oldest");
  await expect(select).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Select Synthetic a/ })).not.toBeChecked();
  await visit("closed");
  await select.check();
  await complete("Move to Trash");
  await visit("trash");
  await select.check();
  await complete("Restore selected");
  await expect(page.getByText("Restored · 2 enquiries")).toBeVisible();
  await select.check();
  await button("Delete permanently").click();
  const input = dialog.getByLabel("Type DELETE 2 to confirm");
  await input.fill("DELETE 1");
  const remove = dialog.getByRole("button", { name: "Delete permanently" });
  await expect(remove).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(actions).toEqual(["review", "close", "trash", "restore"]);
  await button("Delete permanently").click();
  await expect(input).toHaveValue("");
  await input.fill("DELETE 2");
  await remove.click();
  await expect(page.getByText("Permanently deleted · 2 enquiries")).toBeVisible();
  expect(actions.at(-1)).toBe("delete");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  conflict = true;
  await select.check();
  await complete("Restore selected");
  await expect(page.getByText(/Selection changed/)).toBeVisible();
  expired = true;
  await select.check();
  await complete("Restore selected");
  await expect(page.getByText(/session expired/i).first()).toBeVisible();
  await expect(select).toHaveCount(0);
});
