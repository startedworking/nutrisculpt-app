import assert from "node:assert/strict";
import test from "node:test";
import { startTestApi } from "./enquiries-neon-http.mjs";

test("isolated Next worker preserves the real loopback origin for admin routes", { timeout: 60_000 }, async (t) => {
  const api = await startTestApi({
    connectionString: "postgresql://fixture:fixture@offline.invalid/enquiries",
    fingerprintSecret: "synthetic-offline-fixture",
    snapshotAttachments: true,
  });
  t.after(() => api.close());

  // These requests must stop at the session, origin or body checks.
  const invalid = { id: "" };
  const path = "/api/admin/enquiries/snapshot";
  assert.equal((await api.adminRequest(path, "POST", invalid, { authorized: false })).status, 401);
  assert.equal((await api.adminRequest(path, "POST", invalid, { origin: "https://example.invalid" })).status, 403);
  assert.equal((await api.adminRequest(path, "POST", invalid)).status, 400);
  assert.equal((await api.adminRequest(path, "DELETE", { id: "synthetic" })).status, 400);
  assert.equal((await api.adminRequest("/api/admin/enquiries", "DELETE", {
    id: "synthetic", action: "delete",
  })).status, 400);
  const listPath = "/api/admin/enquiries";
  assert.equal((await api.adminRequest(listPath, "POST", { search: "fixture" }, { authorized: false })).status, 401);
  assert.equal((await api.adminRequest(listPath, "POST", { dateFrom: "2026-02-30" })).status, 400);
  assert.equal((await api.adminRequest(listPath, "POST", { pageSize: 101 })).status, 400);
  assert.equal((await api.adminRequest(`${listPath}?search=fixture`, "GET")).status, 400);
  assert.equal((await api.adminRequest(listPath, "PATCH", {
    id: "synthetic", expectedUpdatedAt: "2026-01-01T00:00:00.000Z", nextFollowUpAt: "2026-02-30",
  })).status, 400);
  assert.equal((await api.adminRequest(listPath, "PATCH", { id: "synthetic", adminNotes: "synthetic" })).status, 400);
  const appointment = {
    id: "synthetic", expectedUpdatedAt: "2026-01-01T00:00:00.000Z", appointment: { date: "2026-01-02", time: "09:30" },
  };
  assert.equal((await api.adminRequest(listPath, "PATCH", appointment, { authorized: false })).status, 401);
  assert.equal((await api.adminRequest(listPath, "PATCH", appointment, { origin: "https://example.invalid" })).status, 403);
  for (const invalid of [{ date: null, time: "09:30" }, { date: "2026-01-02", time: "24:00" }, { date: "2026-02-30" }, { time: "09:30" }]) {
    assert.equal((await api.adminRequest(listPath, "PATCH", { ...appointment, appointment: invalid })).status, 400);
  }
  assert.equal((await api.adminRequest(`${listPath}/summary`, "GET", undefined, { authorized: false })).status, 401);
});
