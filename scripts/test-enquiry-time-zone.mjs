import assert from "node:assert/strict";
import test from "node:test";
import {
  formatAdminDate, formatAppointment, formatAppointmentLocalTimes, formatEnquiryLocalTimes,
} from "../lib/admin-enquiry-workspace.mjs";
import { normalizeClientTimeZone } from "../lib/enquiry-time-zone.mjs";

test("normalization accepts named zones and rejects offsets and malformed values", () => {
  assert.equal(normalizeClientTimeZone("Australia/Adelaide"), "Australia/Adelaide");
  assert.equal(normalizeClientTimeZone("UTC"), "UTC");
  assert.equal(normalizeClientTimeZone("Asia/Calcutta"), "Asia/Kolkata");
  for (const zone of [null, 530, {}, "", "+05:30", "Asia//Kolkata", "Unknown/City", `Pacific/${"a".repeat(65)}`]) {
    assert.equal(normalizeClientTimeZone(zone), null);
  }
});

test("the same received instant displays the dates and half-hour offsets in both zones", () => {
  assert.deepEqual(formatEnquiryLocalTimes("2026-12-11T00:15:00.000Z", "America/St_Johns"), {
    dateTime: "2026-12-11T00:15:00.000Z",
    admin: "11 Dec 2026, 05:45 GMT+05:30",
    client: "10 Dec 2026, 20:45 GMT-03:30",
    clientTimeZone: "America/St_Johns",
  });
});

test("an appointment uses Kolkata wall time and can roll into the next client calendar day", () => {
  assert.deepEqual(formatAppointmentLocalTimes({ date: "2026-12-11", time: "18:00" }, "Pacific/Auckland"), {
    dateTime: "2026-12-11T12:30:00.000Z",
    admin: "11 Dec 2026, 18:00 GMT+05:30",
    client: "12 Dec 2026, 01:30 GMT+13:00",
    clientTimeZone: "Pacific/Auckland",
  });
});

test("the client offset distinguishes repeated wall times when daylight saving ends", () => {
  const first = formatAppointmentLocalTimes({ date: "2026-11-01", time: "11:00" }, "America/New_York");
  const second = formatAppointmentLocalTimes({ date: "2026-11-01", time: "12:00" }, "America/New_York");
  assert.equal(first.dateTime, "2026-11-01T05:30:00.000Z");
  assert.equal(second.dateTime, "2026-11-01T06:30:00.000Z");
  assert.equal(first.client, "1 Nov 2026, 01:30 GMT-04:00");
  assert.equal(second.client, "1 Nov 2026, 01:30 GMT-05:00");
});

test("the appointment conversion uses Kolkata time zone rules at the recorded date", () => {
  const paired = formatAppointmentLocalTimes({ date: "1900-01-01", time: "05:21" }, "UTC");
  assert.equal(paired.dateTime, "1899-12-31T23:59:50.000Z");
  assert.equal(paired.admin, "1 Jan 1900, 05:21 GMT+05:21:10");
});

test("date-only reminders and appointments retain their existing calendar displays", () => {
  const date = "2026-12-11";
  assert.match(formatAdminDate(date), /^11[ -]Dec[ -]2026$/);
  assert.equal(formatAppointment({ date }), `${formatAdminDate(date)} · Time not assigned`);
  for (const appointment of [null, { date }, { date, time: "" }, { date, time: "24:00" }, { time: "13:00" }]) {
    assert.equal(formatAppointmentLocalTimes(appointment, "Pacific/Auckland"), null);
  }
  assert.equal(formatEnquiryLocalTimes(date, "Pacific/Auckland"), null);
});

test("legacy records and invalid timestamps or zones have no paired display", () => {
  for (const zone of [undefined, "", null, "Not/A_Zone", "+05:30"]) {
    assert.equal(formatEnquiryLocalTimes("2026-12-11T15:00:00.000Z", zone), null);
    assert.equal(formatAppointmentLocalTimes({ date: "2026-12-11", time: "18:00" }, zone), null);
  }
  for (const input of [null, "unknown", "2026-12-11T15:00:00", new Date(NaN)]) {
    assert.equal(formatEnquiryLocalTimes(input, "Asia/Kathmandu"), null);
  }
});
