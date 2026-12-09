"use client";

import { useEffect, useRef, useState } from "react";
import SnapshotAttachmentSummary from "@/components/SnapshotAttachmentSummary";
import { SNAPSHOT_ATTACHMENT_WARNING } from "@/lib/snapshot-attachment.mjs";

export default function EnquirySnapshot({ id, formatDate, onUnauthorized }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  const load = async (remove = false) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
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
        if (!controller.signal.aborted) setPending(false);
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
    <section className="mt-4 space-y-3 rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-600">
      <button type="button" aria-expanded={open} onClick={toggle} className="font-semibold text-blue-700 dark:text-blue-300">
        {open ? "Hide Snapshot details" : "View Snapshot details"}
      </button>
      {open && (
        <>
          {pending && <p role="status">Working…</p>}
          {error && <p role="alert">{error}</p>}
          {result?.attachment ? (
            <>
              <p>Selected Snapshot results were voluntarily included. Submitted {formatDate(result.submittedAt)}.</p>
              <p>{SNAPSHOT_ATTACHMENT_WARNING}</p>
              <SnapshotAttachmentSummary attachment={result.attachment} />
              <button type="button" disabled={pending} onClick={() => {
                if (window.confirm("Remove these Snapshot results while keeping the enquiry?")) load(true);
              }} className="font-semibold text-red-700 underline dark:text-red-300">Remove Snapshot attachment</button>
            </>
          ) : result && <p>No Snapshot attachment is on file.</p>}
          {error && !result && <button type="button" onClick={() => load()} className="underline">Retry</button>}
        </>
      )}
    </section>
  );
}
