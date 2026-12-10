import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEnvelope, faPhone, faRotateRight } from "@fortawesome/free-solid-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { ENQUIRY_STATUS_LABELS, formatAdminTimestamp } from "@/lib/admin-enquiry-workspace.mjs";
import { ENQUIRY_SERVICE_OPTIONS } from "@/constants/services";

export function serviceLabel(category, fallback = "") {
  return ENQUIRY_SERVICE_OPTIONS.find(({ value }) => value === category)?.label || fallback || "Unspecified service";
}

export const panel = "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:outline-sky-400";
export const secondary = `${button} border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800`;
export const primary = `${button} bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500`;
export const danger = `${button} border border-red-300 bg-white text-red-800 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950`;
export const field = "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline focus:outline-2 focus:outline-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:outline-sky-400";
export const dateField = `${field} [color-scheme:light] dark:[color-scheme:dark]`;
export const muted = "text-sm leading-relaxed text-slate-600 dark:text-slate-300";

export function EnquiryContactLinks({ contact, children }) {
  return (
    <div className="flex flex-wrap gap-2">
      {contact.phoneHref && <a href={contact.phoneHref} className={secondary}><FontAwesomeIcon icon={faPhone} aria-hidden="true" className="h-3.5 w-3.5" />Call</a>}
      {contact.emailHref && <a href={contact.emailHref} className={secondary}><FontAwesomeIcon icon={faEnvelope} aria-hidden="true" className="h-3.5 w-3.5" />Email</a>}
      {contact.whatsappHref && <a href={contact.whatsappHref} target="_blank" rel="noopener noreferrer" className={secondary}><FontAwesomeIcon icon={faWhatsapp} aria-hidden="true" className="h-4 w-4" />WhatsApp</a>}
      {children}
    </div>
  );
}

export const statusColors = {
  new: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  contacted: "bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200",
  consultation_scheduled: "bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200",
  closed: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
};

export function EnquiryStatus({ status }) {
  const knownStatus = Object.hasOwn(ENQUIRY_STATUS_LABELS, status);
  return (
    <span className={`inline-flex max-w-full rounded-full px-2.5 py-1 text-xs font-semibold ${knownStatus ? statusColors[status] : statusColors.closed}`}>
      {knownStatus ? ENQUIRY_STATUS_LABELS[status] : "Unspecified"}
    </span>
  );
}

export function WorkspaceHeading({ title, description, id = "workspace-heading", children }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div>
        <h1 id={id} tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 outline-none dark:text-slate-50 sm:text-3xl">{title}</h1>
        {description && <p className={`mt-1 ${muted}`}>{description}</p>}
      </div>
      {children}
    </header>
  );
}

export function WorkspaceRefresh({ onRefresh, loading, updatedAt }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {updatedAt && <p className="text-xs text-slate-600 dark:text-slate-300">
        Last updated <time dateTime={updatedAt}>{formatAdminTimestamp(updatedAt)} IST</time>
      </p>}
      <button type="button" className={secondary} onClick={onRefresh} disabled={loading}>
        <FontAwesomeIcon icon={faRotateRight} aria-hidden="true" className="h-3.5 w-3.5" />Refresh
      </button>
    </div>
  );
}
