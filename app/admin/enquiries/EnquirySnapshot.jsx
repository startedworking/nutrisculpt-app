"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChartSimple, faChevronDown } from "@fortawesome/free-solid-svg-icons";
import SnapshotAttachmentSummary from "@/components/SnapshotAttachmentSummary";
import { SNAPSHOT_ATTACHMENT_WARNING } from "@/lib/snapshot-attachment.mjs";
import { danger, muted, panel, secondary } from "./AdminPrimitives";

export default function EnquirySnapshot({ id, formatDate, onUnauthorized }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);
  const panelId = useId();

  useEffect(() => () => request.current?.abort(), []);

  const load = async (remove = false) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setRemoving(remove);
    setError("");
    try {
      const response = await fetch("/api/admin/enquiries/snapshot", {
        method: remove ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(remove ? { id, confirm: true } : { id }),
        cache: "no-store",
        signal: controller.signal,
      });
      if (response.status === 401) {
        onUnauthorized();
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) setResult(remove ? { attachment: null } : data);
    } catch {
      if (!controller.signal.aborted) setError("The Snapshot request could not be completed. Please try again.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) {
          setPending(false);
          setRemoving(false);
        }
      }
    }
  };

  const toggle = () => {
    if (open) {
      request.current?.abort();
      request.current = null;
      setPending(false);
      setResult(null);
      setError("");
    } else {
      load();
    }
    setOpen(!open);
  };

  return (
    <section className={`${panel} text-sm`}>
      <button type="button" aria-controls={panelId} aria-expanded={open} disabled={removing} onClick={toggle}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-2 text-left font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 dark:text-blue-200 dark:hover:bg-slate-800 dark:focus-visible:outline-sky-400">
        <FontAwesomeIcon icon={faChartSimple} aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span className="flex-1">{open ? "Hide Snapshot details" : "View Snapshot details"}</span>
        <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" className={`h-3.5 w-3.5 ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={panelId} hidden={!open}>
        {open && <div className="space-y-3 border-t border-slate-200 p-4 dark:border-slate-800">
          {pending && <p role="status" className={muted}>{removing ? "Removing Snapshot…" : "Loading consented Snapshot…"}</p>}
          {error && <p role="alert" className="text-red-800 dark:text-red-300">{error}</p>}
          {result?.attachment ? (
            <>
              <p className={muted}>Selected Snapshot results were voluntarily included. Submitted {formatDate(result.submittedAt)} IST.</p>
              <p className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{SNAPSHOT_ATTACHMENT_WARNING}</p>
              <div className="rounded-lg bg-slate-50 p-3 break-words dark:bg-slate-950/50">
                <SnapshotAttachmentSummary attachment={result.attachment} />
              </div>
              <button type="button" disabled={pending} onClick={() => {
                if (window.confirm("Remove these Snapshot results while keeping the enquiry?")) load(true);
              }} className={danger}>Remove Snapshot attachment</button>
            </>
          ) : result && <p className={muted}>No Snapshot attachment is on file.</p>}
          {error && !result && <button type="button" onClick={() => load()} className={secondary}>Retry</button>}
        </div>}
      </div>
    </section>
  );
}
