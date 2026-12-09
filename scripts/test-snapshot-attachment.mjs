import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { snapshotExportEntries } from "../app/transformation/snapshot-export-model.mjs";
import {
  describeSnapshotAttachment, normalizeSnapshotAttachment, readSnapshotAttachment, snapshotAttachmentCandidate,
} from "../lib/snapshot-attachment.mjs";
import { readBoundedEnquiryBody, snapshotAttachmentsEnabled } from "../lib/snapshot-attachment-server.mjs";

const attachment = {
  version: 1, acknowledged: true, unitSystem: "metric",
  sections: { body: { bmi: 22.9, waistRatio: 0.48 }, nutrition: { energy: 2647 } },
};

test("availability defaults off, and only literal true enables the server", () => {
  for (const value of [undefined, "TRUE", "1", "false", " true", true]) {
    assert.equal(snapshotAttachmentsEnabled({ SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED: value }), false);
  }
  assert.ok(snapshotAttachmentsEnabled({ SNAPSHOT_ENQUIRY_ATTACHMENTS_ENABLED: "true" }));
  assert.deepEqual(readSnapshotAttachment({}, false), { attachment: null });
  assert.deepEqual(readSnapshotAttachment({}, true), { attachment: null });
  for (const value of [attachment, null, {}]) {
    assert.match(readSnapshotAttachment({ snapshotAttachment: value }, false).error, /unavailable/);
  }
});

test("valid attachments normalize order and use trusted section labels and fixed units", () => {
  const normalized = normalizeSnapshotAttachment({
    sections: { nutrition: attachment.sections.nutrition, body: { waistRatio: 0.48, bmi: 22.9 } },
    unitSystem: "metric", acknowledged: true, version: 1,
  });
  assert.equal(JSON.stringify(normalized), JSON.stringify(attachment));
  assert.deepEqual(describeSnapshotAttachment(normalized).flatMap(({ rows }) => rows.map(({ value }) => value)), [
    "22.9 kg/m²", "0.48", "2,647 kcal/day",
  ]);
  assert.equal(normalizeSnapshotAttachment({ ...attachment, sections: { activity: { equivalent: 0 } } }).sections.activity.equivalent, 0);
});

test("requires explicit acknowledgement and rejects unavailable, unknown and raw fields", () => {
  for (const bad of [
    { ...attachment, acknowledged: false }, { ...attachment, acknowledged: "true" }, { ...attachment, version: "1" },
    { ...attachment, unitSystem: "cm" }, { ...attachment, sections: {} }, { ...attachment, sections: [] },
    { ...attachment, sections: { body: {} } }, { ...attachment, sections: { exercise: { maxBand: 177 } } },
    { ...attachment, sections: { body: { bmi: "22.9 kg/m²" } } },
    { ...attachment, sections: { activity: { equivalent: -1 } } },
    { ...attachment, sections: { nutrition: { energy: Infinity } } },
    { ...attachment, sections: { nutrition: { energy: 12000 } } },
    { ...attachment, sections: { goal: { choice: "<script>alert(1)</script>" } } },
    { ...attachment, sections: { goal: { choice: "constructor" } } },
    JSON.parse('{"version":1,"acknowledged":true,"unitSystem":"metric","sections":{"__proto__":{"bmi":22}}}'),
    ...["age", "sex", "height", "weight", "waist", "restingHR", "pregnancy", "breastfeeding", "medicalRestriction",
      "lifeStage", "declined", "moderateMinutes", "waterReference", "png", "pdf", "previewUrl", "note"].map((key) =>
      ({ ...attachment, sections: { body: { bmi: 22.9, [key]: "synthetic" } } })),
    { ...attachment, raw: {} }, { ...attachment, notes: "hello" },
  ]) assert.equal(normalizeSnapshotAttachment(bad), null);
  assert.match(readSnapshotAttachment({ snapshotAttachment: { ...attachment, extra: "é".repeat(1024) } }, true).error, /too large/);
});

test("only eligible projected entries are carried, with no underlying notes or raw inputs", () => {
  const entries = snapshotExportEntries({
    goal: "Improve health-focused fitness", bmi: "22.9 kg/m²", waistRatio: "0.48", waistNote: "Excluded eligibility response",
    maximum: "181 bpm", moderate: "117–135 bpm (65–75% Max HR)\n111–135 bpm (40–59% HRR)",
    waterReference: "3.8 L/day", shareWater: "3.8 L/day", waterEstimate: "2.43 L/day",
    aerobic: "0 moderate-equivalent min/week", needsNutritionConfirmation: true, nutritionUnavailable: true,
  });
  const draft = snapshotAttachmentCandidate(entries, "imperial");
  assert.deepEqual(draft, {
    unitSystem: "imperial",
    sections: { goal: { choice: "health" }, body: { bmi: 22.9, waistRatio: 0.48 }, activity: { equivalent: 0 }, exercise: { maxBand: 180 } },
  });
  assert.equal(snapshotAttachmentCandidate(null, "metric"), null);
  assert.equal(snapshotAttachmentCandidate({ applicability: { value: "Unconfirmed" } }, "metric"), null);
});

test("request body caps both declared and streamed sizes before JSON parsing", async () => {
  const url = "http://localhost/api/expert-connect";
  const make = (payload, headers) => new Request(url, { method: "POST", body: payload, headers });
  assert.deepEqual(await readBoundedEnquiryBody(make(JSON.stringify({ snapshotAttachment: attachment }))), { body: { snapshotAttachment: attachment } });
  assert.deepEqual(await readBoundedEnquiryBody(make("{}", { "content-length": "16385" })), { oversized: true });
  assert.deepEqual(await readBoundedEnquiryBody(make(JSON.stringify({ body: "é".repeat(10000) }))), { oversized: true });
  for (const payload of ["[]", "null", "]", "1"]) assert.deepEqual(await readBoundedEnquiryBody(make(payload)), {});
});

test("migration stores one minimized attachment per enquiry and defines cascading deletion", async () => {
  const sql = await readFile(new URL("../migrations/004_add_enquiry_snapshot_attachments.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS enquiry_snapshot_attachments/);
  assert.match(sql, /PRIMARY KEY REFERENCES enquiries\(id\) ON DELETE CASCADE/);
  assert.match(sql, /octet_length\(attachment::text\) <= 1024/);
  assert.doesNotMatch(sql, /DROP|ALTER|UPDATE|TRUNCATE|INSERT/i);
});
