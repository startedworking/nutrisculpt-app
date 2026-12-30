import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { applyBulk, validBulkRequest } from "../lib/admin-bulk.mjs";

const revision = "2026-01-01T12:00:00.000Z";
const first = { id: "a", status: "closed", revision };
const second = { ...first, id: "b" };

test("bulk actions require unique, versioned IDs on one page and the exact deletion count", () => {
  const body = { action: "delete", items: [first, second], confirm: "DELETE 2" };
  assert.ok(validBulkRequest(body));
  for (const change of [{ confirm: undefined }, { confirm: "DELETE" }, { confirm: "DELETE 1" },
    { action: "constructor" }, { items: [first, first] }, { items: [first, { ...second, revision: "" }] },
    { items: [first, { ...second, status: "new" }] }, { items: [] }, { all: true }]) {
    assert.equal(validBulkRequest({ ...body, ...change }), false);
  }
  assert.equal(validBulkRequest({ action: "trash", items: Array.from({ length: 21 }, (_, id) => ({ ...first, id: String(id) })) }), false);
  assert.equal(validBulkRequest({ action: "close", items: [first] }), false);
});

test("isolated SQL rejects stale or ineligible batches and only cascades selected permanent deletions",
  { skip: !process.env.AS1_TEST_MODULES }, async () => {
    const { PGlite } = createRequire(resolve(process.env.AS1_TEST_MODULES, "package.json"))("@electric-sql/pglite");
    const db = new PGlite();
    const sql = { query: async (...args) => (await db.query(...args)).rows };
    try {
      for (const name of ["001_create_enquiries", "002_add_deleted_at", "004_add_enquiry_snapshot_attachments"]) {
        await db.exec(await readFile(new URL("../migrations/" + name + ".sql", import.meta.url), "utf8"));
      }
      await db.exec(`INSERT INTO enquiries(id, status, updated_at, admin_notes)
        VALUES ('a','new','2026-01-01 12:00:00+00','retained'),('b','new','2026-01-01 12:00:00+00',''),('c','closed',now(),'');
        INSERT INTO enquiry_snapshot_attachments SELECT id, '{"version":1,"acknowledged":true}'::jsonb FROM enquiries`);
      const current = async () => (await sql.query("SELECT id, status, updated_at FROM enquiries WHERE id IN ('a','b') ORDER BY id"))
        .map(({ id, status, updated_at }) => ({ id, status, revision: updated_at.toISOString() }));
      const initial = await current();
      const review = await applyBulk(sql, { action: "review", items: initial.map(({ id, status }) => ({ id, status })) });
      assert.deepEqual(review.revisions.sort((a,b) => a.id.localeCompare(b.id)), [{ id: "a", revision }, { id: "b", revision }]);
      assert.equal(await applyBulk(sql, { action: "trash", items: [first, second] }), null);
      assert.equal((await applyBulk(sql, { action: "close", items: initial })).count, 2);
      const closed = await current();
      assert.equal(await applyBulk(sql, { action: "delete", items: closed, confirm: "DELETE 2" }), null);
      assert.equal(await applyBulk(sql, { action: "trash", items: [closed[0], second] }), null);
      assert.deepEqual(await current(), closed);
      assert.equal((await applyBulk(sql, { action: "trash", items: closed })).count, 2);
      const oldTrash = await current();
      assert.equal((await applyBulk(sql, { action: "restore", items: oldTrash })).count, 2);
      assert.deepEqual(await sql.query("SELECT admin_notes FROM enquiries WHERE id='a' AND deleted_at IS NULL"), [{ admin_notes: "retained" }]);
      await applyBulk(sql, { action: "trash", items: await current() });
      assert.equal(await applyBulk(sql, { action: "delete", items: oldTrash, confirm: "DELETE 2" }), null);
      assert.equal((await applyBulk(sql, { action: "delete", items: await current(), confirm: "DELETE 2" })).count, 2);
      assert.deepEqual(await sql.query("SELECT id FROM enquiries"), [{ id: "c" }]);
      assert.deepEqual(await sql.query("SELECT enquiry_id FROM enquiry_snapshot_attachments"), [{ enquiry_id: "c" }]);
    } finally { await db.close(); }
  });
