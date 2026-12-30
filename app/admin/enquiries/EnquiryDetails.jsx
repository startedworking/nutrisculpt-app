"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarDays, faCopy } from "@fortawesome/free-solid-svg-icons";
import { GOAL_LABELS } from "@/constants/services";
import {
  ADMIN_TIME_ZONE, APPOINTMENT_AVAILABILITY_MESSAGES, changedEnquiryFields, conflictingEnquiryFields, EDITABLE_ENQUIRY_FIELDS, ENQUIRY_STATUS_LABELS,
  enquiryContactActions, enquiryDraft, formatAdminDate, formatAdminTimestamp, formatAppointment, formatAppointmentLocalTimes,
  formatEnquiryLocalTimes, isAppointmentTime, isCalendarDate, rebaseEnquiryDraft,
} from "@/lib/admin-enquiry-workspace.mjs";
import { enquiryOrigin } from "@/lib/enquiry-attribution.mjs";
import { discoverySourceLabel } from "@/lib/enquiry-discovery.mjs";
import AdminDialog from "./AdminDialog";
import EnquirySnapshot from "./EnquirySnapshot";
import { danger, dateField, EnquiryContactLinks, EnquiryStatus, field, muted, panel, primary, secondary, serviceLabel } from "./AdminPrimitives";

function ContactActions({ record }) {
  const contact = enquiryContactActions(record);
  const [copyStatus, setCopyStatus] = useState("");
  const copyText = [contact.email, contact.phone].filter(Boolean).join("\n");

  async function copyContact() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopyStatus("Contact details copied.");
    } catch {
      setCopyStatus("Could not copy automatically. Select the displayed contact details to copy them.");
    }
  }

  return (
    <section aria-labelledby="contact-heading">
      <h3 id="contact-heading" className="font-semibold">Contact details</h3>
      {copyText ? (
        <>
          <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            {contact.email && <div className="min-w-0"><dt className="text-slate-600 dark:text-slate-300">Email</dt><dd className="mt-0.5 break-all font-medium">{contact.email}</dd></div>}
            {contact.phone && <div><dt className="text-slate-600 dark:text-slate-300">Phone</dt><dd className="mt-0.5 font-medium">{contact.phone}</dd></div>}
          </dl>
          <div className="mt-3">
            <EnquiryContactLinks contact={contact}>
              <button type="button" onClick={copyContact} className={secondary}><FontAwesomeIcon icon={faCopy} aria-hidden="true" className="h-3.5 w-3.5" />Copy contact details</button>
            </EnquiryContactLinks>
          </div>
          {copyStatus && <p role="status" className={`mt-2 ${muted}`}>{copyStatus}</p>}
        </>
      ) : <p className={`mt-2 ${muted}`}>No valid phone number or email is available.</p>}
    </section>
  );
}

function EnquiryLocalTimes({ label, times, title }) {
  return (
    <section aria-label={label} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
      {title && <p className="mb-2 text-sm font-semibold">{title}</p>}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className={`break-words ${muted}`}>Admin time ({ADMIN_TIME_ZONE})</dt>
          <dd className="mt-0.5 font-medium tabular-nums"><time dateTime={times.dateTime}>{times.admin}</time></dd>
        </div>
        <div className="min-w-0">
          <dt className={`break-words ${muted}`}>Client time ({times.clientTimeZone})</dt>
          <dd className="mt-0.5 font-medium tabular-nums"><time dateTime={times.dateTime}>{times.client}</time></dd>
        </div>
      </dl>
    </section>
  );
}

function draftValue(key, value) {
  if (key === "status") return ENQUIRY_STATUS_LABELS[value] || "Unspecified";
  if (key === "nextFollowUpAt") return value ? formatAdminDate(value) : "No follow-up date";
  if (key === "appointment") return formatAppointment(value);
  return value || "Empty";
}

function EnquiryDateField({ id, label, hint, pickerLabel, calendarLabel, clearLabel, value, invalid, onChange }) {
  const textInput = useRef(null);
  const calendar = useRef(null);
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [showError, setShowError] = useState(false);
  const displayError = invalid && showError;

  useEffect(() => {
    if (calendarVisible) calendar.current?.focus();
  }, [calendarVisible]);

  function openCalendar() {
    const picker = calendar.current;
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker();
        return;
      } catch {
        // Fall back to the browser's visible date input.
      }
    }
    setCalendarVisible(true);
  }

  return (
    <div className="grid min-w-0 gap-1 text-sm">
      <label htmlFor={id} className="font-medium">{label}</label>
      <div className="relative flex items-center gap-2">
        <input id={id} ref={textInput} type="text" autoComplete="off" spellCheck={false} maxLength={10}
          placeholder="YYYY-MM-DD" value={value} className={`min-w-0 ${field}`}
          aria-invalid={displayError || undefined} aria-describedby={displayError ? `${id}-hint ${id}-error` : `${id}-hint`}
          onChange={(event) => { setShowError(false); onChange(event.currentTarget.value); }} onBlur={() => setShowError(true)} />
        {!calendarVisible && <button type="button" onClick={openCalendar} className={`h-11 w-11 shrink-0 !px-0 ${secondary}`}
          aria-label={pickerLabel} title={pickerLabel}>
          <FontAwesomeIcon icon={faCalendarDays} aria-hidden="true" className="h-5 w-5" />
        </button>}
        {!calendarVisible && <input ref={calendar} type="date" tabIndex={-1} aria-hidden="true" min="0001-01-01" max="9999-12-31"
          className="pointer-events-none absolute right-0 top-0 h-11 w-11 opacity-0" value={invalid ? "" : value}
          onChange={(event) => onChange(event.currentTarget.value)} />}
      </div>
      {calendarVisible && <input ref={calendar} type="date" aria-label={calendarLabel} min="0001-01-01" max="9999-12-31"
        className={dateField} value={invalid ? "" : value} onChange={(event) => {
          if (!event.currentTarget.validity.badInput) onChange(event.currentTarget.value);
        }} />}
      <div className="flex items-start justify-between gap-2">
        <p id={`${id}-hint`} className="text-xs text-slate-600 dark:text-slate-300">{hint}</p>
        {value && <button type="button" className="min-h-11 shrink-0 text-xs font-semibold text-blue-700 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-300"
          onClick={() => { onChange(""); textInput.current?.focus(); }}>{clearLabel}</button>}
      </div>
      {displayError && <p id={`${id}-error`} className="text-xs font-medium text-red-800 dark:text-red-300">Enter a valid date in YYYY-MM-DD format.</p>}
    </div>
  );
}

export default function EnquiryDetails({ enquiry, onDismiss, onUnauthorized, onSaved, onTrashAction }) {
  const [record, setRecord] = useState(enquiry);
  const [draft, setDraft] = useState(() => enquiryDraft(enquiry));
  const [latest, setLatest] = useState(null);
  const [choices, setChoices] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const request = useRef(null);
  const conflictHeading = useRef(null);
  const managementHeading = useRef(null);
  const statusInput = useRef(null);
  const baseline = enquiryDraft(record);
  const changed = changedEnquiryFields(baseline, draft);
  const invalidFollowUp = draft.nextFollowUpAt !== "" && !isCalendarDate(draft.nextFollowUpAt);
  const appointment = draft.appointment;
  const appointmentDate = appointment?.date || "";
  const appointmentTime = appointment?.time || "";
  const invalidAppointmentDate = Boolean(appointmentDate && !isCalendarDate(appointmentDate));
  const invalidAppointmentTime = Boolean(appointmentTime && (!isCalendarDate(appointmentDate) || !isAppointmentTime(appointmentTime)));
  const stagedAppointmentStatusConflict = Boolean(appointmentDate && changed.includes("appointment") &&
    changed.includes("status") && draft.status !== "consultation_scheduled");
  const invalidDraft = invalidFollowUp || invalidAppointmentDate || invalidAppointmentTime || stagedAppointmentStatusConflict;
  const appointmentNotice = APPOINTMENT_AVAILABILITY_MESSAGES[record.appointmentAvailability];
  const latestDraft = latest && enquiryDraft(latest);
  const conflicts = latestDraft ? conflictingEnquiryFields(baseline, draft, latestDraft) : [];
  const rebased = latestDraft && rebaseEnquiryDraft(baseline, draft, latestDraft, choices);
  const inTrash = Boolean(record.deletedAt);
  const origin = enquiryOrigin(record.source);
  const basicDetails = [["Age group", record.ageGroup], ["Training area or city", record.city], ["Coaching preference", record.coachingPreference]]
    .filter(([, value]) => value);
  const receivedTimes = formatEnquiryLocalTimes(record.submittedAt, record.clientTimeZone);
  const contactedTimes = formatEnquiryLocalTimes(record.contactedAt, record.clientTimeZone);
  const appointmentTimes = formatAppointmentLocalTimes(appointment, record.clientTimeZone);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (latest) conflictHeading.current?.focus();
  }, [latest]);

  function edit(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage("");
    setError("");
  }

  async function save(event) {
    event.preventDefault();
    if (request.current || latest || changed.length === 0 || inTrash || invalidDraft) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError("");
    setMessage("");
    const updates = Object.fromEntries(changed.map((key) => [key, key === "nextFollowUpAt" ? draft[key] || null : draft[key]]));
    if (changed.includes("appointment")) updates.appointment = { date: appointmentDate || null, time: appointmentTime || null };
    try {
      const response = await fetch("/api/admin/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: record.id, expectedUpdatedAt: record.updatedAt, ...updates }),
        cache: "no-store",
        signal: controller.signal,
      });
      const body = await response.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (response.status === 401) { onUnauthorized(); return; }
      if (response.status === 409 && body.latest?.id === record.id && body.latest.updatedAt) {
        setLatest(body.latest);
        setChoices({});
      }
      if (!response.ok || body.enquiry?.id !== record.id || !body.enquiry.updatedAt) {
        setError(body.error || "Unable to save changes. Your draft is still here.");
        return;
      }
      setRecord(body.enquiry);
      setDraft(enquiryDraft(body.enquiry));
      setMessage("Changes saved.");
      onSaved();
    } catch {
      if (!controller.signal.aborted) setError("Unable to save changes. Your draft is still here.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  function applyLatest() {
    if (!rebased) return;
    setRecord((current) => ({ ...current, ...latest }));
    setDraft(rebased);
    setLatest(null);
    setChoices({});
    setError("");
    setMessage("Latest revision loaded. Review your draft and save when ready.");
    managementHeading.current?.focus();
  }

  return (
    <AdminDialog title={record.fullName || "Unnamed enquiry"} label="Enquiry details" placement="drawer" busy={saving} onDismiss={onDismiss}>
      <div className="space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <EnquiryStatus status={record.status} />
          {record.status === "consultation_scheduled" && ((record.appointment && !record.appointment.date) || record.appointmentAvailability === "migration-required") && <span className={muted}>Awaiting scheduling</span>}
          {record.submittedAt && !receivedTimes && <p className={muted}>Received {formatAdminTimestamp(record.submittedAt)} IST</p>}
          {inTrash && <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold dark:bg-slate-800">In Trash</span>}
        </div>
        {receivedTimes && <EnquiryLocalTimes label="Received time" title="Received" times={receivedTimes} />}

        <div className={`${panel} p-4`}>
          <ContactActions record={record} />
          {(basicDetails.length > 0 || record.contactedAt) && <dl className="mt-4 grid gap-x-4 gap-y-2 border-t border-slate-200 pt-3 text-sm dark:border-slate-800 sm:grid-cols-2">
            {basicDetails.map(([label, value]) => <div key={label}><dt className="text-slate-600 dark:text-slate-300">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}
            {record.contactedAt && <div className={contactedTimes ? "sm:col-span-2" : undefined}>
              <dt className="text-slate-600 dark:text-slate-300">First contacted</dt>
              <dd className={contactedTimes ? "mt-1" : "font-medium"}>
                {contactedTimes ? <EnquiryLocalTimes label="First contacted times" times={contactedTimes} /> : `${formatAdminTimestamp(record.contactedAt)} IST`}
              </dd>
            </div>}
          </dl>}
        </div>

        <section className={`${panel} p-4`} aria-labelledby="enquiry-intent">
          <h3 id="enquiry-intent" className="font-semibold">Enquiry context</h3>
          <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-600 dark:text-slate-300">Service interest</dt><dd className="break-words font-medium">{serviceLabel(record.selectedServiceCategory, record.selectedServiceCategoryLabel)}</dd></div>
            <div><dt className="text-slate-600 dark:text-slate-300">Enquiry origin</dt><dd className="font-medium">{origin.label}</dd></div>
            {origin.detailLabel && <div><dt className="text-slate-600 dark:text-slate-300">Origin detail</dt><dd className="break-words font-medium">{origin.detailLabel}</dd></div>}
            <div><dt className="text-slate-600 dark:text-slate-300">Discovery source</dt><dd className="break-words font-medium">{discoverySourceLabel(record.discoverySource)}</dd></div>
            {record.primaryGoalCategory && <div className="sm:col-span-2"><dt className="text-slate-600 dark:text-slate-300">Fitness goal category</dt><dd className="break-words font-medium">{Object.hasOwn(GOAL_LABELS, record.primaryGoalCategory) ? GOAL_LABELS[record.primaryGoalCategory] : "Other or unspecified"}</dd></div>}
            <div className="sm:col-span-2"><dt className="text-slate-600 dark:text-slate-300">Primary goal and reason for contacting</dt><dd className="mt-1 whitespace-pre-wrap break-words">{record.primaryGoal || "—"}</dd></div>
          </dl>
        </section>

        <section className={`${panel} p-4`} aria-labelledby="enquiry-management">
          <h3 id="enquiry-management" ref={managementHeading} tabIndex={-1} className="font-semibold">Management</h3>
          {inTrash ? (
            <dl className="mt-2 space-y-2 text-sm">
              <div><dt className="text-slate-600 dark:text-slate-300">Follow-up date</dt><dd>{formatAdminDate(record.nextFollowUpAt)}</dd></div>
              {record.appointment && <div>
                <dt className="text-slate-600 dark:text-slate-300">Consultation appointment</dt>
                <dd className={appointmentTimes ? "mt-1" : undefined}>
                  {appointmentTimes ? <EnquiryLocalTimes label="Consultation appointment times" times={appointmentTimes} /> : formatAppointment(record.appointment)}
                </dd>
              </div>}
              <div><dt className="text-slate-600 dark:text-slate-300">Private internal notes</dt><dd className="mt-1 whitespace-pre-wrap break-words">{record.adminNotes || "—"}</dd></div>
            </dl>
          ) : (
            <form onSubmit={save} className="mt-3 space-y-3">
              <fieldset disabled={saving || Boolean(latest)} className="grid gap-3 sm:grid-cols-2">
                <div className="grid content-start gap-1">
                  <label className="grid gap-1 text-sm font-medium">Status
                    <select ref={statusInput} className={field} value={draft.status} onChange={(event) => edit("status", event.target.value)}>
                      {Object.entries(ENQUIRY_STATUS_LABELS).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
                    </select>
                  </label>
                  {record.status === "closed" && draft.status === "closed" && <button type="button" className={`mt-1 justify-self-start ${secondary}`}
                    onClick={() => { edit("status", "new"); statusInput.current?.focus(); }}>Reopen as New</button>}
                </div>
                <EnquiryDateField id="edit-follow-up" label="Follow-up date" hint="YYYY-MM-DD · Asia/Kolkata reminder"
                  pickerLabel="Choose follow-up date" calendarLabel="Follow-up calendar" clearLabel="Clear date"
                  value={draft.nextFollowUpAt} invalid={invalidFollowUp} onChange={(value) => edit("nextFollowUpAt", value)} />
                {appointmentNotice && <p className={`sm:col-span-2 ${muted}`}>{appointmentNotice}</p>}
                {appointment && (
                  <div className="grid gap-3 border-t border-slate-200 pt-3 dark:border-slate-800 sm:col-span-2">
                    <h4 className="font-semibold">Consultation appointment</h4>
                    {record.status === "closed" ? <p className={muted}>{!appointmentTimes && `${formatAppointment(record.appointment)}. `}Reopen the enquiry to edit its appointment.</p> : (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <EnquiryDateField id="edit-appointment-date" label="Appointment date" hint="YYYY-MM-DD · Asia/Kolkata appointment"
                            pickerLabel="Choose appointment date" calendarLabel="Appointment calendar" clearLabel="Clear appointment date"
                            value={appointmentDate} invalid={invalidAppointmentDate}
                            onChange={(date) => edit("appointment", { date, time: date ? appointmentTime : "" })} />
                          <div className="grid content-start gap-1 text-sm">
                            <label htmlFor="edit-appointment-time" className="font-medium">Appointment time (optional)</label>
                            <input id="edit-appointment-time" type="text" autoComplete="off" spellCheck={false} maxLength={5} placeholder="HH:MM"
                              value={appointmentTime} disabled={!isCalendarDate(appointmentDate)} aria-invalid={invalidAppointmentTime || undefined}
                              aria-describedby="appointment-time-hint" className={field}
                              onChange={(event) => edit("appointment", { date: appointmentDate, time: event.currentTarget.value })} />
                            <p id="appointment-time-hint" className={`text-xs ${invalidAppointmentTime ? "text-red-800 dark:text-red-300" : "text-slate-600 dark:text-slate-300"}`}>Use 24-hour HH:MM in IST.</p>
                          </div>
                        </div>
                        <p className={muted}>Saving a new or changed dated appointment sets the status to Consultation scheduled. Clearing the date also clears the time.</p>
                      </>
                    )}
                    {appointmentTimes && <EnquiryLocalTimes label="Consultation appointment times"
                      title={changed.includes("appointment") ? "Draft appointment times" : undefined} times={appointmentTimes} />}
                  </div>
                )}
                <div className="grid gap-1 text-sm sm:col-span-2">
                  <label htmlFor="enquiry-notes" className="font-medium">Private internal notes</label>
                  <textarea id="enquiry-notes" rows="4" maxLength={2000} aria-describedby="enquiry-notes-hint" className={field} value={draft.adminNotes}
                    onChange={(event) => edit("adminNotes", event.target.value)} />
                  <p id="enquiry-notes-hint" className="text-xs text-slate-600 dark:text-slate-300">Record necessary follow-up details. Avoid sensitive medical information.</p>
                </div>
              </fieldset>
              {error && <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>}
              {stagedAppointmentStatusConflict && <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-300">Save the appointment with Consultation scheduled status first.</p>}
              {latest && (
                <section className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/30" aria-labelledby="revision-heading">
                  <h4 id="revision-heading" ref={conflictHeading} tabIndex={-1} className="font-semibold">Review the latest revision</h4>
                  <p>{conflicts.length ? "Choose a value for each field that changed in both versions." : "Changes to different fields can be combined."}</p>
                  {conflicts.map((key) => <fieldset key={key} className="min-w-0 space-y-1">
                    <legend className="font-semibold">{EDITABLE_ENQUIRY_FIELDS[key]}</legend>
                    {[["draft", "Keep my draft", draft[key]], ["latest", "Use saved version", latestDraft[key]]].map(([choice, label, value]) => (
                      <label key={choice} className="flex min-h-11 cursor-pointer items-start gap-2 rounded-md border border-amber-200 bg-white p-2 text-slate-900 dark:border-amber-900 dark:bg-slate-900 dark:text-slate-100">
                        <input type="radio" name={`revision-${key}`} checked={choices[key] === choice}
                          className="mt-1" onChange={() => setChoices((current) => ({ ...current, [key]: choice }))} />
                        <span className="min-w-0"><span className="block font-medium">{label}</span><span className="block whitespace-pre-wrap break-words">{draftValue(key, value)}</span></span>
                      </label>
                    ))}
                  </fieldset>)}
                  <button type="button" className={secondary} disabled={!rebased} onClick={applyLatest}>Apply to draft</button>
                </section>
              )}
              {message && <p role="status" className="text-sm font-medium text-teal-800 dark:text-teal-300">{message}</p>}
              <button type="submit" className={primary} disabled={saving || Boolean(latest) || changed.length === 0 || invalidDraft}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </form>
          )}
        </section>

        <EnquirySnapshot id={record.id} formatDate={formatAdminTimestamp} onUnauthorized={onUnauthorized} />
        {inTrash ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} onClick={() => onTrashAction("restore", record)}>Restore</button>
            <button type="button" className={danger} onClick={() => onTrashAction("delete", record)}>Delete permanently</button>
          </div>
        ) : record.status === "closed" && (
          <button type="button" className={danger} disabled={saving || changed.length > 0 || Boolean(latest)}
            onClick={() => onTrashAction("trash", record)}>Move to Trash</button>
        )}
      </div>
    </AdminDialog>
  );
}
