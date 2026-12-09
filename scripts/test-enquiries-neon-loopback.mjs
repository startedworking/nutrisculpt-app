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
});
