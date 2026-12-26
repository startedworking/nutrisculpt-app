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
  assert.match(exercise.rows[0].note, /Tanaka estimate/);
  assert.match(exercise.rows[0].note, /urgent care/);
  assert.deepEqual(document.rawRows, []);
});

test("R1-C2: exported macros require eligible, positive displayable energy and complete grams", () => {
  const macros = { protein: 95, carbs: 170, fat: 50 };
  for (const energy of [null, "", "0 kcal/day", "-236 kcal/day", "NaN kcal/day", "Infinity kcal/day"]) {
    const result = snapshotExportEntries({ energy, macros });
    assert.equal(result.energy, null);
    assert.equal(result.macro, null);
  }
  const valid = { energy: "1,514 kcal/day", macros };
  const entries = snapshotExportEntries(valid);
  assert.equal(entries.energy.value, valid.energy);
  assert.match(entries.macro.value, /95 g.*170 g.*50 g/);
  const blocked = snapshotExportEntries({ ...valid, needsNutritionConfirmation: true });
  assert.equal(blocked.energy, null);
  assert.equal(blocked.macro, null);
  for (const fat of [null, 0, Infinity, -1, NaN]) {
    const result = snapshotExportEntries({ ...valid, macros: { ...macros, fat } });
    assert.equal(result.energy.value, valid.energy);
    assert.equal(result.macro, null);
  }
});

test("R1-C3 PNG independently selects strength frequency and aerobic volume, PDF retains both", () => {
  const strength = "1 day/week";
  const aerobic = "135 moderate-equivalent min/week";
  const both = snapshotExportEntries({ aerobic, equivalent: 135, strength });
  const png = (data, ...ids) => prepareSnapshotExport("png", data, raw, ids, "metric");
  const onlyStrength = snapshotExportEntries({ strength });
  assert.deepEqual(png(onlyStrength).available.map(item => item.id), ["strength"]);
  assert.deepEqual(png(both).document.sections, []);
  assert.deepEqual(png(both).available.map(item => item.id), ["activity", "strength"]);
  const strengthOnly = png(both, "strength").document;
  assert.match(strengthOnly.sections[0].rows[0].label, /Strength training frequency/);
  assert.match(strengthOnly.sections[0].rows[0].note, /Frequency alone/);
  assert.doesNotMatch(JSON.stringify(strengthOnly), /135|private/);
  assert.doesNotMatch(JSON.stringify(png(both, "activity").document), /1 day|private/);
  for (const doc of [png(both, "strength", "activity").document,
    prepareSnapshotExport("pdf", both, raw, ["activity"], "metric").document]) {
    assert.deepEqual(doc.sections.flatMap(section => section.rows.map(row => row.value)), [aerobic, strength]);
    assert.deepEqual(doc.rawRows, []);
  }
});

test("R1-D1 water distinguishes observed intake in PDFs from the population-only PNG", () => {
  const estimate = "Approximately 2.5 L/day";
  const population = "3.7 L/day";
  const data = snapshotExportEntries({ waterEstimate: estimate, waterReference: population, shareWater: population });
  const pdf = prepareSnapshotExport("pdf", data, raw, ["nutrition"], "metric").document;
  const [comparison, observed] = pdf.sections[0].rows;
  assert.equal(observed.value, estimate);
  assert.match(observed.note, /35\.5 mL\/kg\/day.*food and beverages/);
  assert.equal(comparison.value, population);
  assert.match(comparison.note, /Do not add/);
  assert.equal(pdf.references.length, 2);
  assert.deepEqual(pdf.rawRows, []);
  const png = prepareSnapshotExport("png", data, raw, ["water"], "metric").document;
  assert.deepEqual(png.sections[0].rows.map(row => row.value), [population]);
  assert.match(png.sections[0].rows[0].note, /comparison only/);
  assert.doesNotMatch(JSON.stringify(png), /2\.5 L|35\.5|private|186\.3/);
  const lifeStage = snapshotExportEntries({ waterReference: "3.0 L/day" });
  assert.equal(lifeStage.waterEstimate, null);
  assert.doesNotMatch(lifeStage.waterReference.note, /Do not add/);
  assert.equal(lifeStage.shareWater, null);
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
