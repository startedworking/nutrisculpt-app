"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRightFromBracket, faArrowUpRightFromSquare, faCalendarCheck,
  faCircleCheck, faClock, faShieldHalved, faHouse, faInbox, faTrashCan,
} from "@fortawesome/free-solid-svg-icons";
import { ADMIN_VIEWS, adminViewHref, EXPIRED_ADMIN_LOGIN, formatEnquiryCount, isEnquirySummary } from "@/lib/admin-enquiry-workspace.mjs";

const icons = { overview: faHouse, enquiries: faInbox, "follow-ups": faClock, consultations: faCalendarCheck, closed: faCircleCheck, trash: faTrashCan };
const control = "inline-flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-60";
const SummaryContext = createContext(null);

export function useAdminSummary() {
  return useContext(SummaryContext);
}

export default function AdminShell({ view, email, securityEnabled, children }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState({ state: "loading" });
  const [updatedAt, setUpdatedAt] = useState(null);
  const [revision, setRevision] = useState(0);
  const signingOut = useRef(false);
  const includeRecent = view === "overview";
  const securityView = view === "security";
  const sessionExpired = summary.state === "expired";

  useEffect(() => {
    if (!securityEnabled) return;
    function onRestore(event) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", onRestore);
    return () => window.removeEventListener("pageshow", onRestore);
  }, [securityEnabled]);

  const expireSession = useCallback(() => {
    setSummary({ state: "expired" });
    setUpdatedAt(null);
    router.replace(EXPIRED_ADMIN_LOGIN);
  }, [router]);

  useEffect(() => {
    if (sessionExpired || securityView) return;
    const abort = new AbortController();
    setSummary({ state: "loading" });
    fetch(includeRecent ? "/api/admin/enquiries/summary" : "/api/admin/enquiries/summary?recent=0",
      { cache: "no-store", signal: abort.signal })
      .then(async (response) => {
        if (abort.signal.aborted) return;
        if (response.status === 401) { expireSession(); return; }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!isEnquirySummary(data)) throw new Error();
        if (!abort.signal.aborted) {
          setSummary({ state: "ready", data });
          setUpdatedAt(new Date().toISOString());
        }
      }).catch(() => { if (!abort.signal.aborted) setSummary({ state: "unavailable" }); });
    return () => abort.abort();
  }, [expireSession, includeRecent, revision, sessionExpired, securityView]);

  function refreshSummary() {
    if (!sessionExpired) {
      setSummary({ state: "loading" });
      setRevision((current) => current + 1);
    }
  }

  const data = summary.data;
  const counts = data && {
    enquiries: data.open,
    "follow-ups": data.overdue + data.dueToday + data.upcoming,
    consultations: data.appointments ? data.appointments.today + data.appointments.upcoming + data.appointments.awaiting : data.consultations,
    closed: data.closed,
    trash: data.trash,
  };

  async function signOut() {
    if (signingOut.current) return;
    signingOut.current = true;
    setPending(true);
    setError("");
    try {
      const result = await fetch("/api/admin/logout", { method: "POST", cache: "no-store" });
      if (!result.ok) throw new Error();
      window.location.replace("/admin/login");
    } catch {
      setError("Sign out failed. Please retry.");
      signingOut.current = false;
      setPending(false);
    }
  }

  return (
    <div>
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <a href="#admin-content" className="sr-only z-50 focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:rounded focus:bg-white focus:p-3 focus:text-slate-950">Skip to admin content</a>
        <aside className="border-b border-slate-800 bg-slate-900 px-4 py-4 text-white dark:bg-slate-950 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-4 lg:py-6">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white">NS</span>
            <div className="min-w-0">
              <p className="font-semibold tracking-tight">NutriSculpt</p>
              <p className="text-xs text-slate-300">Admin workspace</p>
            </div>
          </div>
          <nav aria-label="Admin navigation" className="mt-4 flex flex-wrap gap-1 lg:mt-8 lg:flex-col">
            {Object.entries(ADMIN_VIEWS).map(([id, label]) => {
              const count = counts?.[id];
              const countId = count === undefined ? undefined : `admin-count-${id}`;
              return (
                <Link key={id} href={adminViewHref(id)} aria-describedby={countId}
                  aria-current={view === id ? "page" : undefined}
                  className={`${control} ${view === id ? "bg-blue-700 !text-white hover:bg-blue-600" : ""}`}>
                  <FontAwesomeIcon icon={icons[id]} aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                  {countId && <span id={countId} aria-hidden="true" className="ml-auto rounded-full bg-slate-700 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
                    {formatEnquiryCount(count)}
                  </span>}
                </Link>
              );
            })}
            {securityEnabled && (
              <Link href="/admin/enquiries?view=security" prefetch={false}
                aria-current={view === "security" ? "page" : undefined}
                className={`${control} ${view === "security" ? "bg-blue-700 !text-white hover:bg-blue-600" : ""}`}>
                <FontAwesomeIcon icon={faShieldHalved} aria-hidden="true" className="h-4 w-4 shrink-0" />
                Security &amp; Account
              </Link>
            )}
          </nav>
          <div className="mt-3 border-t border-slate-700 pt-3 lg:mt-auto lg:pt-4">
            <div className="flex flex-wrap gap-1 lg:flex-col">
              <Link href="/" className={control} prefetch={false}>
                <FontAwesomeIcon icon={faArrowUpRightFromSquare} aria-hidden="true" className="h-4 w-4" />View Website
              </Link>
              <button type="button" disabled={pending} onClick={signOut} className={control}>
                <FontAwesomeIcon icon={faArrowRightFromBracket} aria-hidden="true" className="h-4 w-4" />
                {pending ? "Signing out…" : "Sign Out"}
              </button>
            </div>
            <p className="mt-2 break-all px-3 text-xs text-slate-300">{email}</p>
          </div>
          {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
        </aside>
        <main id="admin-content" tabIndex={-1} className="min-w-0 outline-none">
          <SummaryContext.Provider value={{ summary, updatedAt, revision, refreshSummary, expireSession }}>{children}</SummaryContext.Provider>
        </main>
      </div>
    </div>
  );
}
