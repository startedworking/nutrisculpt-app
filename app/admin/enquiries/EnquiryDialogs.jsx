"use client";

import { useEffect, useRef, useState } from "react";
import AdminDialog from "./AdminDialog";
import EnquiryDetails from "./EnquiryDetails";
import { danger, field, muted, primary, secondary } from "./AdminPrimitives";

const actionDetails = {
  trash: ["Move to Trash", "Move this closed enquiry to Trash? You can restore it later.", "Move to Trash", "trashed", "Moved to Trash."],
  restore: ["Restore from Trash", "Restore this enquiry to Closed Enquiries?", "Restore", "restored", "Enquiry restored."],
  delete: ["Delete permanently", "This permanently deletes the enquiry and its Snapshot attachment, if present. This action cannot be undone.", "Delete permanently", "deleted", "Enquiry permanently deleted."],
};

function TrashConfirmation({ action, record, onDismiss, onSuccess, onUnauthorized }) {
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);
  const [title, description, buttonText, outcome, feedback] = actionDetails[action];
  const permanent = action === "delete";

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event) {
    event.preventDefault();
    if (request.current || (permanent && confirm !== "DELETE")) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/enquiries", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: record.id, action, ...(permanent ? { confirm } : {}) }),
        cache: "no-store",
        signal: controller.signal,
      });
      const body = await response.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (response.status === 401) { onUnauthorized(); return; }
      if (!response.ok || body?.action !== outcome) {
        setError(body?.error || "The Trash operation is temporarily unavailable.");
        return;
      }
      onSuccess(feedback);
    } catch {
      if (!controller.signal.aborted) setError("The Trash operation is temporarily unavailable.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <AdminDialog title={title} busy={saving} onDismiss={onDismiss}>
      <form className="space-y-4 p-4 sm:p-6" onSubmit={submit}>
        <p className={muted}>{description}</p>
        {permanent && <label className="grid gap-1 text-sm font-medium">Type DELETE to confirm
          <input className={field} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off"
            spellCheck={false} disabled={saving} />
        </label>}
        {error && <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={secondary} disabled={saving} onClick={onDismiss}>Cancel</button>
          <button type="submit" className={action === "restore" ? primary : danger} disabled={saving || (permanent && confirm !== "DELETE")}>
            {saving ? "Working…" : buttonText}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}

export default function EnquiryDialogs({ enquiry, onDismiss, onUnauthorized, onSaved, onTrashed }) {
  const [pending, setPending] = useState(null);

  return (
    <>
      <EnquiryDetails enquiry={enquiry} onDismiss={onDismiss} onUnauthorized={onUnauthorized} onSaved={onSaved}
        onTrashAction={(action, record) => setPending({ action, record })} />
      {pending && <TrashConfirmation {...pending} onDismiss={() => setPending(null)}
        onUnauthorized={onUnauthorized} onSuccess={(message) => { onDismiss(); onTrashed(message); }} />}
    </>
  );
}
