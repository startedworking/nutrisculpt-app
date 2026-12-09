import test from "node:test";
import assert from "node:assert/strict";
import { NUTRITION_CONFIRMATION_GUIDANCE, prepareSnapshotExport, snapshotExportEntries } from "../app/transformation/snapshot-export-model.mjs";
import { localReportDate } from "../app/transformation/snapshot-export-files.mjs";

const entries = snapshotExportEntries({
  goal: "Strength", bmi: "25.2 kg/m²", bmiCategory: "Overweight",
  referenceWeight: "127.0 – 171.5 lb", waistRatio: "0.50", waistNote: "Screening only.",
  aerobic: "235 moderate-equivalent min/week", aerobicNote: "Within the reference.", equivalent: 235,
  maximum: "172 bpm", moderate: "112–129 bpm (65–75% Max HR)\n108–130 bpm (40–59% HRR)",
  observations: [{ title: "Aerobic activity", text: "Within the guideline range.", action() {} }],
});
const raw = {
  age: "51 years", sex: "Female", weight: "186.3 lb", minutes: "Moderate: 0 min/week; vigorous: 115 min/week",
  lifeStage: "private life-stage answer", restriction: "private medical answer",
};
const select = (mode, ...keys) => prepareSnapshotExport(mode, entries, raw, keys, "imperial");

test("both exports start without result sections or personal inputs", () => {
  for (const mode of ["pdf", "png"]) {
    const { document } = select(mode);
    assert.deepEqual(document.sections, []);
    assert.deepEqual(document.rawRows, []);
    assert.deepEqual(document.references, []);
  }
  assert.equal(select("pdf").document.unitSystem, "imperial");
  assert.equal(select("png").document.unitSystem, undefined);
});

test("PDF results preserve displayed values, chart markers, references and non-optional limitations", () => {
  const { document } = select("pdf", "body", "activity", "exercise");
  assert.deepEqual(document.sections.map(({ id }) => id), ["body", "activity", "exercise"]);
  const [body, activity, exercise] = document.sections;
  assert.equal(body.rows[1].value, "127.0 – 171.5 lb");
  assert.match(body.rows[0].note, /Overweight.*screening/);
  assert.equal(activity.rows[0].chart.fraction, 235 / 300);
  assert.match(activity.rows[0].note, /readiness/);
  assert.match(exercise.rows[1].value, /HRR/);
  assert.match(exercise.rows[0].note, /urgent care/);
  assert.deepEqual(document.rawRows, []);
  assert.equal(document.references.length, 6);
});

test("raw PDF selections are independent, explicit, and restricted to the allowlist", () => {
  const { document, availableRaw } = select("pdf", "raw-age", "raw-minutes", "raw-lifeStage", "raw-restriction", "raw-resting");
  assert.deepEqual(document.rawRows.map(({ value }) => value), [raw.age, raw.minutes]);
  assert.deepEqual(availableRaw.map(([id]) => id), ["age", "sex", "weight", "minutes"]);
  assert.deepEqual(document.sections, []);
});

test("PNG ignores PDF-only keys and exposes the approved image values and caveats", () => {
  const { document } = select("png", "exercise", "bmi", "raw-age", "observations", "services");
  const [body, exercise] = document.sections;
  assert.equal(body.rows[0].value, "25.2 kg/m²");
  assert.match(exercise.rows[0].value, /112–129 bpm/);
  assert.doesNotMatch(exercise.rows[0].value, /HRR/);
  assert.match(exercise.rows[0].note, /exercise readiness/);
  assert.deepEqual(document.rawRows, []);
});

test("unavailable results stay excluded and oversize PNG selections are rejected", () => {
  assert.deepEqual(select("pdf", "nutrition").document.sections, []);
  assert.deepEqual(select("png", "water", "energy").document.sections, []);
  assert.equal(select("png", "goal", "activity", "bmi").tooMany, true);
});

test("unconfirmed nutrition offers PDF guidance and ignores stale PNG nutrition selections", () => {
  const unconfirmed = snapshotExportEntries({ bmi: "25.2 kg/m²", nutritionUnavailable: true, needsNutritionConfirmation: true });
  const pdf = prepareSnapshotExport("pdf", unconfirmed, raw, ["nutrition"], "metric");
  assert.deepEqual(pdf.document.sections[0].rows.map(({ value }) => value), [NUTRITION_CONFIRMATION_GUIDANCE]);
  assert.deepEqual(pdf.document.references, []);
  const png = prepareSnapshotExport("png", unconfirmed, raw, ["energy", "macro", "bmi"], "metric");
  assert.deepEqual(png.document.sections.map(({ id }) => id), ["bmi"]);
  assert.deepEqual(png.document.rawRows, []);
});

test("observations export approved display text without UI actions", () => {
  const { document } = select("pdf", "observations");
  const [row] = document.sections[0].rows;
  assert.equal(row.value, "Within the guideline range.");
  assert.equal(row.action, undefined);
});

test("report filenames can use the local calendar date", () => {
  assert.equal(localReportDate(new Date(2026, 0, 3, 0, 15)), "2026-01-03");
});
