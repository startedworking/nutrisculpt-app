"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faCircleExclamation, faFilter, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { ENQUIRY_SERVICE_OPTIONS } from "@/constants/services";
import {
  adminViewHref, ADMIN_VIEWS, APPOINTMENT_AVAILABILITY_MESSAGES, APPOINTMENT_WINDOWS, ENQUIRY_FILTER_LABELS, ENQUIRY_SORT_LABELS, ENQUIRY_STATUS_LABELS, FOLLOW_UP_LABELS,
  enquiryContactActions, followUpBucket, formatAdminDate, formatAdminTimestamp, formatAppointment, formatEnquiryCount, isCalendarDate,
} from "@/lib/admin-enquiry-workspace.mjs";
import { enquiryOrigin } from "@/lib/enquiry-attribution.mjs";
import BulkSelection from "./BulkSelection";
import EnquiryDialogs from "./EnquiryDialogs";
import { useAdminSummary } from "./AdminShell";
import { dateField, EnquiryContactLinks, EnquiryStatus, field, muted, panel, primary, secondary, serviceLabel, WorkspaceHeading, WorkspaceRefresh } from "./AdminPrimitives";

const PAGE_SIZE = 20;
const viewInfo = {
  enquiries: ["Open enquiries are shown by default. Choose All non-Trash enquiries to include Closed.", "No enquiries yet."],
  "follow-ups": ["Follow-up reminders grouped by due date in Asia/Kolkata.", "No follow-ups match these filters."],
  consultations: ["Appointments use the Asia/Kolkata calendar. Follow-up reminders track outreach.", "No enquiries in this appointment group."],
  closed: ["Review closed enquiries, reopen them, or move them to Trash.", "No closed enquiries yet."],
  trash: ["Restore closed enquiries or permanently delete them and their attachments.", "Trash is empty."],
};
const followUpColors = {
  overdue: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
  today: "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  upcoming: "bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200",
};
const cell = "min-w-0 xl:px-4 xl:py-3";
const tableHeading = "px-4 py-3 text-left text-xs font-semibold text-slate-700 dark:text-slate-200";

function EnquiryTable({ items, today, trashed, consultations, appointmentReady, onSelect, checkbox, chosen }) {
  return (
    <table role="table" className="block w-full xl:table xl:table-fixed" aria-label={trashed ? "Trashed enquiries" : "Enquiry results"}>
      <thead role="rowgroup" className="sr-only bg-slate-50 dark:bg-slate-800/60 xl:not-sr-only xl:table-header-group">
        <tr role="row">
          <th scope="col" className={`${consultations ? "w-[21%]" : "w-[24%]"} ${tableHeading}`}>Enquiry</th>
          <th scope="col" className={`${appointmentReady ? "w-[13%]" : "w-[17%]"} ${tableHeading}`}>Status</th>
          <th scope="col" className={`${appointmentReady ? "w-[18%]" : "w-[21%]"} ${tableHeading}`}>Service and origin</th>
          {appointmentReady && <th scope="col" className={`w-[18%] ${tableHeading}`}>Appointment</th>}
          <th scope="col" className={`${appointmentReady ? "w-[14%]" : "w-[20%]"} ${tableHeading}`}>{trashed ? "Moved to Trash" : "Follow-up reminder"}</th>
          <th scope="col" className={tableHeading}>Actions</th>
        </tr>
      </thead>
      <tbody role="rowgroup" className="block divide-y divide-slate-200 dark:divide-slate-800 xl:table-row-group">
        {items.map((record) => {
          const followUp = followUpBucket(record, today);
          const origin = enquiryOrigin(record.source);
          return (
            <tr role="row" key={record.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-4 text-sm xl:table-row xl:p-0
              ${chosen.includes(record) ? "bg-blue-500/10" : followUp === "overdue" ? "bg-red-50/60 dark:bg-red-950/20" : ""}`}>
              <td role="cell" className={cell}>
                <div className="flex items-center gap-1">
                  {checkbox(record)}
                  <p className="min-w-0 break-words font-semibold">{record.fullName || "Unnamed enquiry"}</p>
                </div>
                {record.submittedAt && <time dateTime={record.submittedAt} className="mt-0.5 block text-xs text-slate-600 dark:text-slate-300">
                  Received {formatAdminTimestamp(record.submittedAt)} IST
                </time>}
                {consultations && <div className="mt-2"><EnquiryContactLinks contact={enquiryContactActions(record)} /></div>}
              </td>
              <td role="cell" className={`${cell} justify-self-end xl:justify-self-auto`}><EnquiryStatus status={record.status} /></td>
              <td role="cell" className={`col-span-2 ${cell}`}>
                <p className="break-words font-medium">{serviceLabel(record.selectedServiceCategory, record.selectedServiceCategoryLabel)}</p>
                <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-300">{origin.label}{origin.detailLabel && ` · ${origin.detailLabel}`}</p>
              </td>
              {appointmentReady && <td role="cell" className={`col-span-2 ${cell}`}>
                <span className="block font-semibold xl:sr-only">Appointment</span>
                <span>{record.appointment?.date ? formatAppointment(record.appointment) : APPOINTMENT_WINDOWS.awaiting}</span>
              </td>}
              <td role="cell" className={cell}>
                {trashed ? (
                  <time dateTime={record.deletedAt} className="text-xs text-slate-700 dark:text-slate-200">
                    <span className="font-medium xl:sr-only">Moved to Trash </span>{formatAdminTimestamp(record.deletedAt)} IST
                  </time>
                ) : record.nextFollowUpAt ? (
                  <>
                    {followUp && <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${followUpColors[followUp]}`}>
                      {followUp === "overdue" && <FontAwesomeIcon icon={faCircleExclamation} aria-hidden="true" className="h-3 w-3" />}
                      {FOLLOW_UP_LABELS[followUp]}
                    </span>}
                    <time dateTime={record.nextFollowUpAt} className="mt-0.5 block text-xs text-slate-700 dark:text-slate-200">
                      <span className="font-medium xl:sr-only">Follow-up </span>{formatAdminDate(record.nextFollowUpAt)}
                    </time>
                  </>
                ) : <span className="text-xs text-slate-600 dark:text-slate-300">No follow-up</span>}
              </td>
              <td role="cell" className={`${cell} justify-self-end xl:justify-self-auto`}>
                <button type="button" className={`${secondary} whitespace-nowrap`} onClick={() => onSelect(record)}>
                  View Details<FontAwesomeIcon icon={faArrowRight} aria-hidden="true" className="h-3 w-3" />
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function validResult(data) {
  return Array.isArray(data?.items) && data.items.every((item) => typeof item?.id === "string") &&
    Number.isSafeInteger(data.total) && data.total >= data.items.length && data.items.length <= PAGE_SIZE &&
    Number.isSafeInteger(data.page) && data.page >= 1 &&
    Number.isSafeInteger(data.totalPages) && data.totalPages >= 1 && isCalendarDate(data.asOfDate);
}

export default function DashboardClient({ view, initialStatus, initialFollowUp, initialAppointmentWindow }) {
  const { summary, refreshSummary, expireSession } = useAdminSummary();
  const trashed = view === "trash";
  const followUps = view === "follow-ups";
  const consultations = view === "consultations";
  const fixedStatus = consultations || view === "closed";
  const defaultStatus = view === "enquiries" ? "open" : fixedStatus ? initialStatus : "all";
  const statusOptions = view === "enquiries" ? ENQUIRY_FILTER_LABELS : { all: "All statuses", ...ENQUIRY_STATUS_LABELS };
  const [description, emptyMessage] = viewInfo[view];
  const defaultSort = trashed ? "trashed" : consultations ? "appointment" : followUps ? "follow-up" : "newest";
  const [filters, setFilters] = useState({
    search: "",
    status: initialStatus,
    category: "all",
    dateFrom: "",
    dateTo: "",
    followUp: followUps ? initialFollowUp : "",
    ...(consultations ? { appointmentWindow: initialAppointmentWindow } : {}),
    sort: defaultSort,
    page: 1,
  });
  const [searchInput, setSearchInput] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ state: "loading" });
  const [selected, setSelected] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [bulkError, setBulkError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const resultsHeading = useRef(null);
  const invalidDates = Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo);
  const sessionExpired = result.state === "expired" || summary.state === "expired";

  const expireListSession = useCallback(() => {
    setSelected(null);
    setFeedback("");
    setBulkError("");
    setResult({ state: "expired" });
    expireSession();
  }, [expireSession]);

  useEffect(() => {
    if (invalidDates || sessionExpired) return;
    const controller = new AbortController();
    fetch("/api/admin/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...filters, pageSize: PAGE_SIZE, trashed }),
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (controller.signal.aborted) return;
      if (response.status === 401) {
        expireListSession();
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!validResult(data)) throw new Error();
      if (controller.signal.aborted) return;
      if (filters.page > data.totalPages) {
        setFilters((current) => ({ ...current, page: data.totalPages }));
        return;
      }
      if (data.page !== filters.page) throw new Error();
      setResult({ state: "ready", data });
      setUpdatedAt(new Date().toISOString());
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ state: "unavailable" });
    });
    return () => controller.abort();
  }, [attempt, expireListSession, filters, invalidDates, sessionExpired, trashed]);

  function applyFilters(updates) {
    setFilters((current) => ({ ...current, page: 1, ...updates }));
    setResult({ state: "loading" });
    setFeedback("");
    setBulkError("");
  }

  function submitSearch(event) {
    event.preventDefault();
    const search = searchInput.trim();
    if (search !== filters.search || filters.page !== 1) applyFilters({ search });
  }

  function clearFilters() {
    setSearchInput("");
    applyFilters({ search: "", status: defaultStatus, category: "all",
      dateFrom: "", dateTo: "", followUp: followUps ? "scheduled" : "", sort: defaultSort });
  }

  function goToPage(page) {
    resultsHeading.current?.focus();
    applyFilters({ page });
  }

  function refresh() {
    setResult((current) => ({ state: "loading", data: current.data }));
    setAttempt((value) => value + 1);
    refreshSummary();
  }

  function actionSucceeded(message, failed = false) {
    setFeedback(failed ? "" : message);
    setBulkError(failed ? message : "");
    refresh();
  }

  const isFiltered = Boolean(filters.search || filters.category !== "all" || filters.dateFrom || filters.dateTo ||
    filters.status !== defaultStatus || (followUps && filters.followUp !== "scheduled"));
  const data = !invalidDates && result.data;
  const appointmentReady = consultations && data?.appointmentAvailability === "available";
  const appointmentGroup = appointmentReady ? initialAppointmentWindow : "awaiting";
  const appointmentNotice = consultations && data && APPOINTMENT_AVAILABILITY_MESSAGES[data.appointmentAvailability];
  const resultsTitle = consultations && data
    ? data.appointmentAvailability === "unavailable" ? "Consultations scheduled" : APPOINTMENT_WINDOWS[appointmentGroup]
    : "Results";
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 xl:px-8">
      <WorkspaceHeading title={ADMIN_VIEWS[view]} description={description}>
        {!sessionExpired && <WorkspaceRefresh onRefresh={refresh} loading={result.state === "loading"} updatedAt={updatedAt} />}
      </WorkspaceHeading>
      {sessionExpired ? (
        <p role="status" className={`${panel} p-5 ${muted}`}>Your session expired. Sign in again to manage enquiries.</p>
      ) : <>
        {appointmentReady && <nav aria-label="Consultation appointment groups" className="mb-4 flex flex-wrap gap-2">
          {Object.entries(APPOINTMENT_WINDOWS).map(([window, label]) => {
            const count = summary.data?.appointments?.[window];
            return <Link key={window} href={adminViewHref("consultations", { appointmentWindow: window })}
              aria-current={appointmentGroup === window ? "page" : undefined} aria-describedby={count == null ? undefined : `appointment-count-${window}`}
              className={appointmentGroup === window ? primary : secondary}>
              {label}{count != null && <span id={`appointment-count-${window}`} aria-hidden="true" className="tabular-nums">{formatEnquiryCount(count)}</span>}
            </Link>;
          })}
        </nav>}
        {appointmentNotice && <p role="status" className={`${panel} mb-4 p-4 ${muted}`}>{appointmentNotice} The list shows enquiries marked Consultation scheduled.</p>}
        <div className={`${panel} p-4 sm:p-5`}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
            <form onSubmit={submitSearch} className="min-w-0">
              <label htmlFor="enquiry-search" className="mb-1 block text-sm font-medium">Search</label>
              <div className="flex min-w-0 gap-2">
                <input id="enquiry-search" type="search" value={searchInput} maxLength={120} onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Name, email or phone" autoComplete="off" className={`min-w-0 ${field}`} />
                <button type="submit" className={secondary} aria-label="Search enquiries">
                  <FontAwesomeIcon icon={faMagnifyingGlass} aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </form>
            {!fixedStatus && <label className="grid content-start gap-1 text-sm font-medium">Status
              <select value={filters.status} onChange={(event) => applyFilters({ status: event.target.value })} className={field}>
                {Object.entries(statusOptions).filter(([key]) => !followUps || key !== "closed").map(([key, label]) =>
                  <option key={key} value={key}>{label}</option>)}
              </select>
            </label>}
            {followUps && <label className="grid content-start gap-1 text-sm font-medium">Follow-up window
              <select value={filters.followUp} onChange={(event) => applyFilters({ followUp: event.target.value })} className={field}>
                {Object.entries(FOLLOW_UP_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>}
            <label className="grid content-start gap-1 text-sm font-medium">Sort by
              <select value={filters.sort} onChange={(event) => applyFilters({ sort: event.target.value })} className={field}>
                {Object.entries(ENQUIRY_SORT_LABELS).filter(([key]) => (consultations || key !== "appointment") && (trashed ? key !== "follow-up" : key !== "trashed")).map(([key, label]) =>
                  <option key={key} value={key}>{key === "appointment" && !appointmentReady ? "Default order" : label}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3">
            <details>
              <summary className="min-h-11 w-fit cursor-pointer list-none rounded-md py-2.5 pr-2 text-sm font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-slate-200 dark:focus-visible:outline-sky-400 [&::-webkit-details-marker]:hidden">
                <FontAwesomeIcon icon={faFilter} aria-hidden="true" className="mr-2 h-3.5 w-3.5" />Service and date filters
              </summary>
              <div className="grid gap-3 border-t border-slate-200 pt-3 dark:border-slate-800 sm:grid-cols-2 lg:grid-cols-3">
                <label className="grid gap-1 text-sm font-medium">Service interest
                  <select value={filters.category} onChange={(event) => applyFilters({ category: event.target.value })} className={field}>
                    <option value="all">All services</option>
                    {ENQUIRY_SERVICE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-medium">Received from
                  <input type="date" value={filters.dateFrom} onChange={(event) => applyFilters({ dateFrom: event.target.value })}
                    aria-invalid={invalidDates || undefined} className={dateField} />
                </label>
                <label className="grid gap-1 text-sm font-medium">Received through
                  <input type="date" value={filters.dateTo} onChange={(event) => applyFilters({ dateTo: event.target.value })}
                    aria-invalid={invalidDates || undefined} className={dateField} />
                </label>
              </div>
            </details>
            {(isFiltered || filters.sort !== defaultSort) && <button type="button" className={`mt-2 ${secondary}`} onClick={clearFilters}>Clear filters</button>}
          </div>
        </div>

        {bulkError && <p role="alert" className="mt-4 text-sm text-red-300">{bulkError}</p>}
        {feedback && <p role="status" className="mt-4 text-sm font-semibold text-teal-800 dark:text-teal-300">{feedback}</p>}
        <section className={`${panel} mt-5 overflow-hidden`} aria-labelledby="results-heading">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 id="results-heading" ref={resultsHeading} tabIndex={-1} className="font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">{resultsTitle}</h2>
            {data && <p role="status" className={muted}>Showing {data.items.length} of {data.total} {trashed ? "trashed " : ""}{data.total === 1 ? "enquiry" : "enquiries"}</p>}
          </div>
          {invalidDates ? <p role="alert" className="p-4 text-sm font-medium text-red-800 dark:text-red-300">The start date must be on or before the end date.</p>
            : result.state === "loading" && !data ? <p role="status" className={`p-4 ${muted}`}>Loading enquiries...</p>
            : result.state === "unavailable" ? <div className="p-4">
              <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-300">Enquiries are temporarily unavailable.</p>
              <button type="button" className={`mt-3 ${secondary}`} onClick={refresh}>Retry</button>
            </div>
            : data?.items.length ? <BulkSelection key={attempt} items={data.items} trashed={trashed} onDone={actionSucceeded} onUnauthorized={expireListSession}>
              {(checkbox, chosen) => <EnquiryTable items={data.items} today={data.asOfDate} trashed={trashed} consultations={consultations} appointmentReady={appointmentReady} onSelect={setSelected} checkbox={checkbox} chosen={chosen} />}
            </BulkSelection>
            : data && <p className={`p-4 ${muted}`}>{isFiltered ? "No enquiries match these filters." : emptyMessage}</p>}
          {data && data.totalPages > 1 && <nav aria-label="Enquiry result pages" className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 p-3 dark:border-slate-800">
            <button type="button" disabled={data.page === 1} className={secondary} onClick={() => goToPage(data.page - 1)}>Previous</button>
            <span className={`px-1 ${muted}`}>Page {data.page} of {data.totalPages}</span>
            <button type="button" disabled={data.page >= data.totalPages} className={secondary} onClick={() => goToPage(data.page + 1)}>Next</button>
          </nav>}
        </section>
      </>}
      {selected && !sessionExpired && <EnquiryDialogs key={selected.id} enquiry={selected} onDismiss={() => setSelected(null)}
        onSaved={refresh} onUnauthorized={expireListSession} onTrashed={actionSucceeded} />}
    </section>
  );
}
