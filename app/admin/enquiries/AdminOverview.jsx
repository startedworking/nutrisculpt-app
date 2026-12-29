"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight, faCalendarCheck, faCheck, faCircleExclamation,
  faClock, faInbox, faPhone, faFolderOpen,
} from "@fortawesome/free-solid-svg-icons";
import {
  adminViewHref, APPOINTMENT_AVAILABILITY_MESSAGES, APPOINTMENT_WINDOWS, ENQUIRY_ORIGIN_STATUS_LABELS, ENQUIRY_STATUS_LABELS, formatAdminTimestamp, formatEnquiryCount,
  isCalendarDate, isEnquirySummary,
} from "@/lib/admin-enquiry-workspace.mjs";
import { enquiryOrigin } from "@/lib/enquiry-attribution.mjs";
import { useAdminSummary } from "./AdminShell";
import BulkSelection from "./BulkSelection";
import EnquiryDialogs from "./EnquiryDialogs";
import { dateField, EnquiryStatus, muted, panel, secondary, serviceLabel, WorkspaceHeading, WorkspaceRefresh } from "./AdminPrimitives";

const metrics = [
  ["total", "Total Enquiries", faInbox, "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300", adminViewHref("enquiries", { status: "all" })],
  ["open", "Open Enquiries", faFolderOpen, "bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200", adminViewHref("enquiries")],
  ["new", "New", faInbox, "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", adminViewHref("enquiries", { status: "new" })],
  ["contacted", "Contacted", faPhone, "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300", adminViewHref("enquiries", { status: "contacted" })],
  ["consultations", "Consultations scheduled", faCalendarCheck, "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", adminViewHref("enquiries", { status: "consultation_scheduled" })],
  ["closed", "Closed", faCheck, "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", adminViewHref("closed")],
];

const actions = [
  ["new", "New enquiries awaiting contact", faInbox, adminViewHref("enquiries", { status: "new" })],
  ["overdue", "Overdue follow-ups", faCircleExclamation, adminViewHref("follow-ups", { followUp: "overdue" })],
  ["dueToday", "Follow-ups due today", faClock, adminViewHref("follow-ups", { followUp: "today" })],
  ["upcoming", "Upcoming follow-ups", faCalendarCheck, adminViewHref("follow-ups", { followUp: "upcoming" })],
];
const emptyDates = { dateFrom: "", dateTo: "" };

function distribution(values, label) {
  const counts = new Map();
  for (const [key, count] of Object.entries(values)) {
    const name = label(key);
    counts.set(name, (counts.get(name) ?? 0) + count);
  }
  return [...counts.entries()].sort(([leftLabel, left], [rightLabel, right]) =>
    right - left || leftLabel.localeCompare(rightLabel));
}

function originDistribution({ bySource, bySourceStatus }) {
  const counts = new Map();
  for (const [source, count] of Object.entries(bySource)) {
    const { origin, label, detailLabel } = enquiryOrigin(source);
    const name = origin === "calculator" ? detailLabel : label;
    const [previous, statuses] = counts.get(name) ?? [0, {}];
    for (const key of Object.keys(ENQUIRY_ORIGIN_STATUS_LABELS)) {
      statuses[key] = (statuses[key] ?? 0) + bySourceStatus[source][key];
    }
    counts.set(name, [previous + count, statuses]);
  }
  return [...counts.entries()].map(([name, [count, statuses]]) => [name, count, statuses])
    .sort(([left, leftCount], [right, rightCount]) => rightCount - leftCount || left.localeCompare(right));
}

function DistributionCard({ title, description, entries, total, color }) {
  return (
    <section className={`${panel} min-w-0 p-4 sm:p-5`} aria-label={title}>
      <h3 className="font-semibold text-slate-900 dark:text-white">{title}</h3>
      {description && <p className={`mt-1 ${muted}`}>{description}</p>}
      {total === 0 || entries.length === 0 ? <p className={`mt-3 ${muted}`}>No enquiries in this distribution.</p> : (
        <dl className="mt-4 grid gap-3">
          {entries.map(([label, count, statuses]) => (
            <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm">
              <dt className="break-words text-slate-700 dark:text-slate-200">{label}</dt>
              <dd className="font-semibold tabular-nums text-slate-950 dark:text-white">{formatEnquiryCount(count)}</dd>
              <dd className="col-span-2">
                <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, count / total * 100)}%` }} />
                </div>
                {statuses && (
                  <details className="mt-1">
                    <summary aria-label={`Statuses for ${label}`} className="w-fit cursor-pointer rounded py-1 text-sm text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-300">Statuses</summary>
                    <dl className="grid gap-1 border-l border-slate-200 pl-2 dark:border-slate-700">
                      {Object.entries(ENQUIRY_ORIGIN_STATUS_LABELS).filter(([key]) => key !== "other" || statuses[key] > 0).map(([key, statusLabel]) => (
                        <div key={key} className="flex justify-between gap-3">
                          <dt>{statusLabel}</dt><dd className="tabular-nums">{formatEnquiryCount(statuses[key])}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function AnalyticsBreakdowns({ data, revision, expireSession }) {
  const [dates, setDates] = useState(emptyDates);
  const [range, setRange] = useState(null);
  const [result, setResult] = useState(null);
  const invalidDates = Boolean((dates.dateFrom && !isCalendarDate(dates.dateFrom)) ||
    (dates.dateTo && !isCalendarDate(dates.dateTo)) ||
    (dates.dateFrom && dates.dateTo && dates.dateFrom > dates.dateTo));

  useEffect(() => {
    if (!range) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ ...range, recent: "0" });
    setResult({ state: "loading" });
    fetch(`/api/admin/enquiries/summary?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (controller.signal.aborted) return;
        if (response.status === 401) { expireSession(); return; }
        if (!response.ok) throw new Error();
        const scoped = await response.json();
        if (!isEnquirySummary(scoped)) throw new Error();
        if (!controller.signal.aborted) setResult({ state: "ready", data: scoped });
      }).catch(() => { if (!controller.signal.aborted) setResult({ state: "unavailable" }); });
    return () => controller.abort();
  }, [expireSession, range, revision]);

  function applyDates(event) {
    event.preventDefault();
    if (!invalidDates) {
      setResult(null);
      setRange(dates.dateFrom || dates.dateTo ? { ...dates } : null);
    }
  }

  const breakdown = range ? result?.data : data;
  return (
    <section className="mt-5" aria-labelledby="breakdowns-heading">
      <div className={`${panel} p-4 sm:p-5`}>
        <h2 id="breakdowns-heading" className="text-lg font-semibold">Enquiry breakdowns</h2>
        <p className={`mt-1 ${muted}`}>Filter these breakdowns by the date enquiries were received in Asia/Kolkata. Overview totals and navigation counts cover all dates.</p>
        <form onSubmit={applyDates} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grid w-full gap-1 text-sm font-medium sm:w-40">Received from
            <input type="date" min="0001-01-01" max="9999-12-31" className={dateField} value={dates.dateFrom}
              aria-invalid={invalidDates || undefined} onChange={(event) => setDates({ ...dates, dateFrom: event.target.value })} />
          </label>
          <label className="grid w-full gap-1 text-sm font-medium sm:w-40">Received through
            <input type="date" min="0001-01-01" max="9999-12-31" className={dateField} value={dates.dateTo}
              aria-invalid={invalidDates || undefined} onChange={(event) => setDates({ ...dates, dateTo: event.target.value })} />
          </label>
          <button type="submit" className={secondary} disabled={invalidDates}>Apply dates</button>
          {(range || dates.dateFrom || dates.dateTo) && <button type="button" className={secondary}
            onClick={() => { setDates(emptyDates); setRange(null); setResult(null); }}>Clear dates</button>}
        </form>
        {invalidDates && <p role="alert" className="mt-2 text-sm text-red-800 dark:text-red-300">Enter valid dates with the start on or before the end.</p>}
      </div>
      {range && (!result || result.state === "loading") && <p role="status" className={`mt-3 ${muted}`}>Loading filtered breakdowns…</p>}
      {range && result?.state === "unavailable" && <p role="alert" className="mt-3 text-sm font-medium text-red-800 dark:text-red-300">Filtered breakdowns are temporarily unavailable.</p>}
      {breakdown && <>
        {range && <p className={`mt-3 ${muted}`}>Received {range.dateFrom ? `from ${range.dateFrom}` : ""}
          {range.dateFrom && range.dateTo ? " " : ""}{range.dateTo ? `through ${range.dateTo}` : ""} · IST</p>}
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <DistributionCard title="Enquiry status" total={breakdown.total} color="bg-blue-600 dark:bg-blue-400" entries={Object.entries(ENQUIRY_STATUS_LABELS).map(([key, label]) => [label, breakdown[key === "consultation_scheduled" ? "consultations" : key]])} />
          <DistributionCard title="Service interest" total={breakdown.total} color="bg-teal-600 dark:bg-teal-400" entries={distribution(breakdown.byCategory, serviceLabel)} />
          <DistributionCard title="Enquiry origins" description="Website entry points for enquiries outside Trash. Older tags appear under Legacy attribution." total={breakdown.total} color="bg-indigo-600 dark:bg-indigo-400" entries={originDistribution(breakdown)} />
        </div>
      </>}
    </section>
  );
}

export default function AdminOverview() {
  const { summary, updatedAt, revision, refreshSummary, expireSession } = useAdminSummary();
  const [enquiry, setEnquiry] = useState(null);
  const [openingId, setOpeningId] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [bulkError, setBulkError] = useState("");
  const request = useRef(null);
  const data = summary.data;
  useEffect(() => () => request.current?.abort(), []);

  async function openRecent(id) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setOpeningId(id);
    setDetailError("");
    setFeedback("");
    setBulkError("");
    try {
      const response = await fetch("/api/admin/enquiries", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }), cache: "no-store", signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 401) { expireSession(); return; }
      if (response.status === 404) {
        setDetailError("This enquiry is no longer available. Refresh to update recent enquiries.");
        return;
      }
      if (!response.ok) throw new Error();
      const detail = (await response.json()).enquiry;
      if (detail?.id !== id) throw new Error();
      if (!controller.signal.aborted) setEnquiry(detail);
    } catch {
      if (!controller.signal.aborted) setDetailError("Enquiry details are temporarily unavailable.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setOpeningId(null);
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 xl:px-8">
      <WorkspaceHeading title="Overview" description="Total Enquiries includes Open and Closed records outside Trash.">
        {summary.state !== "expired" && <WorkspaceRefresh onRefresh={refreshSummary} loading={summary.state === "loading"} updatedAt={updatedAt} />}
      </WorkspaceHeading>
      {summary.state === "loading" && <p role="status" className={`${panel} p-5 ${muted}`}>Loading enquiry totals…</p>}
      {summary.state === "expired" && <p role="status" className={`${panel} p-5 ${muted}`}>Sign in again to view enquiry totals.</p>}
      {summary.state === "unavailable" && <div className={`${panel} p-5`}>
        <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-300">Enquiry totals are temporarily unavailable.</p>
        <button type="button" onClick={refreshSummary} className={`mt-3 ${secondary}`}>Retry</button>
      </div>}
      {bulkError && summary.state !== "expired" && <p role="alert" className="mb-3 text-sm text-red-300">{bulkError}</p>}
      {feedback && <p role="status" className="mb-3 text-sm font-semibold text-teal-800 dark:text-teal-300">{feedback}</p>}
      {data && <>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-label="Primary enquiry statistics">
          {metrics.map(([key, label, icon, color, href]) => (
            <div key={key} className={`${panel} relative min-w-0 p-3.5 hover:border-blue-300 focus-within:ring-2 focus-within:ring-blue-600 dark:hover:border-blue-700 dark:focus-within:ring-sky-400 sm:p-4`}>
              <dt className="grid min-h-10 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 sm:text-sm">
                <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md sm:h-7 sm:w-7 ${color}`}>
                  <FontAwesomeIcon icon={icon} aria-hidden="true" className="h-3.5 w-3.5" />
                </span>
                <Link href={href} aria-describedby={`overview-count-${key}`}
                  className="break-words outline-none after:absolute after:inset-0 after:rounded-xl">{label}</Link>
              </dt>
              <dd id={`overview-count-${key}`} className="mt-2 text-2xl font-bold tabular-nums text-slate-950 dark:text-white sm:text-3xl">{formatEnquiryCount(data[key])}</dd>
            </div>
          ))}
        </dl>
        {data.appointmentAvailability && <section className={`${panel} mt-5 p-4 sm:p-5`} aria-labelledby="overview-appointments">
          <h2 id="overview-appointments" className="text-lg font-semibold">Consultation appointments</h2>
          {data.appointments ? <ul className="mt-3 flex flex-wrap gap-2">
            {["today", "upcoming", "awaiting"].map((window) => (
              <li key={window}><Link className={secondary} href={adminViewHref("consultations", { appointmentWindow: window })}
                aria-describedby={`overview-appointment-${window}`}>
                {APPOINTMENT_WINDOWS[window]} <span id={`overview-appointment-${window}`} aria-hidden="true" className="tabular-nums">{formatEnquiryCount(data.appointments[window])}</span>
              </Link></li>
            ))}
          </ul> : <p className={`mt-1 ${muted}`}>{APPOINTMENT_AVAILABILITY_MESSAGES[data.appointmentAvailability]}</p>}
        </section>}
        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section className={`${panel} p-4 sm:p-5`} aria-labelledby="action-heading">
            <h2 id="action-heading" className="text-lg font-semibold">Action required</h2>
            <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {actions.map(([key, label, icon, href]) => (
                <li key={key}>
                  <Link href={href} className={`grid min-h-12 grid-cols-[1rem_minmax(0,1fr)_auto_0.875rem] items-center gap-3 rounded-md px-1.5 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:focus-visible:outline-sky-400
                    ${key === "overdue" && data.overdue > 0 ? "bg-red-50 text-red-800 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-950" : "hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                    <FontAwesomeIcon icon={icon} aria-hidden="true" className={key === "overdue" && data.overdue > 0 ? "text-red-700 dark:text-red-300" : "text-blue-700 dark:text-blue-300"} />
                    <span className="font-medium">{label}</span>
                    <span className="font-bold tabular-nums">{formatEnquiryCount(data[key])}</span>
                    <FontAwesomeIcon icon={faArrowRight} aria-hidden="true" className="h-3 w-3 text-slate-500 dark:text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className={`${panel} min-w-0 p-4 sm:p-5`} aria-labelledby="recent-heading">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <h2 id="recent-heading" className="text-lg font-semibold">Recent enquiries</h2>
              <Link href={adminViewHref("enquiries", { status: "all" })} className="inline-flex min-h-11 items-center rounded px-1 text-sm font-semibold text-blue-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-300">View enquiries</Link>
            </div>
            {openingId && <p role="status" className={muted}>Loading enquiry details…</p>}
            {detailError && <p role="alert" className="mb-2 text-sm font-medium text-red-800 dark:text-red-300">{detailError}</p>}
            {data.recent.length > 0 ? (
              <BulkSelection recent items={data.recent} onUnauthorized={expireSession} disabled={Boolean(openingId)}
                onDone={(message, failed) => {
                  setFeedback(failed ? "" : message);
                  setBulkError(failed ? message : "");
                  setDetailError("");
                  refreshSummary();
                }}>
                {(checkbox, chosen) => <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {data.recent.map((item) => {
                  const { id, fullName, submittedAt, category, status } = item;
                  return <li key={id} className={`flex items-center ${chosen.includes(item) ? "bg-blue-500/10" : ""}`}>
                    {checkbox(item)}
                    <button type="button" onClick={() => openRecent(id)} aria-busy={openingId === id}
                      className="grid min-h-12 min-w-0 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 py-2 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:bg-slate-800 dark:focus-visible:outline-sky-400">
                      <span className="min-w-0">
                        <span className="block break-words font-semibold text-blue-800 dark:text-blue-200">{fullName || "Unnamed enquiry"}</span>
                        <span className="block break-words">{serviceLabel(category)}</span>
                        <time dateTime={submittedAt} className="text-xs text-slate-600 dark:text-slate-400">{formatAdminTimestamp(submittedAt)} IST</time>
                      </span>
                      <EnquiryStatus status={status} />
                    </button>
                  </li>;
                })}
                </ul>}
              </BulkSelection>
            ) : <p className={`mt-3 ${muted}`}>No recent enquiries with a recorded submission date.</p>}
          </section>
        </div>
      </>}
      {summary.state !== "expired" && (data || updatedAt) && <AnalyticsBreakdowns data={data} revision={revision} expireSession={expireSession} />}
      {enquiry && summary.state !== "expired" && <EnquiryDialogs key={enquiry.id} enquiry={enquiry} onDismiss={() => setEnquiry(null)}
        onSaved={refreshSummary} onUnauthorized={expireSession} onTrashed={(message) => { setFeedback(message); refreshSummary(); }} />}
    </section>
  );
}
