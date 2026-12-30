"use client";

import { useEffect, useRef, useState } from "react";
import AdminDialog from "./AdminDialog";
import { danger, field, muted, primary, secondary } from "./AdminPrimitives";
import { formatAdminTimestamp } from "@/lib/admin-enquiry-workspace.mjs";

const actions = {
  close: ["Close selected", "These enquiries will leave the open and follow-up lists. You can reopen them individually. Any calendar bookings must be handled separately.", "Closed"],
  trash: ["Move to Trash", "You can restore these enquiries from Trash.", "Moved to Trash"],
  restore: ["Restore selected", "These enquiries will return to Closed Enquiries.", "Restored"],
  delete: ["Delete permanently", "This removes the selected enquiries and any attached Snapshots. This cannot be undone.", "Permanently deleted"],
};
const check = "h-5 w-5 shrink-0 cursor-pointer accent-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400";

export default function BulkSelection({ items, trashed = false, recent = false, disabled = false, onDone, onUnauthorized, children }) {
  const [selection, setSelection] = useState([]);
  const [action, setAction] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const request = useRef(null);
  const all = useRef(null);
  // Record identities scope selection to this response, even if a refreshed
  // page contains the same IDs. Never act on a hidden item.
  const chosen = items.filter(item => selection.includes(item));
  const count = chosen.length;
  const closed = chosen.filter(item => item.status === "closed").length;
  const mixed = closed > 0 && closed < count;
  const options = trashed ? ["restore", "delete"] : mixed ? [] : [closed ? "trash" : "close"];
  const phrase = "DELETE " + count;
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { all.current.indeterminate = count > 0 && count < items.length; }, [count, items.length]);

  function dismiss() {
    setAction("");
    setConfirm("");
  }

  function checkbox(item) {
    return <label className="inline-flex min-h-11 min-w-9 shrink-0 cursor-pointer items-center justify-center">
      <input type="checkbox" className={check} checked={selection.includes(item)}
        aria-label={`Select ${item.fullName || "unnamed enquiry"}, row ${items.indexOf(item) + 1}`}
        onChange={event => setSelection(event.target.checked ? [...chosen, item] : chosen.filter(row => row !== item))} />
    </label>;
  }

  async function submit(event) {
    event.preventDefault();
    if (!count || !options.includes(action) || request.current || (action === "delete" && confirm !== phrase)) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    const send = async (body) => {
      const response = await fetch("/api/admin/enquiries/bulk", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(body), signal: controller.signal,
      });
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    };
    try {
      let rows = chosen.map(({ id, status, updatedAt }) => ({ id, status, revision: updatedAt }));
      if (recent) {
        const { revisions } = await send({ action: "review", items: rows.map(({ id, status }) => ({ id, status })) });
        rows = rows.map(row => ({ ...row, revision: revisions.find(entry => entry.id === row.id).revision }));
      }
      const result = await send({ action, items: rows, ...(action === "delete" ? { confirm } : {}) });
      if (controller.signal.aborted) return;
      if (result.action !== action || result.count !== count) throw new Error();
      setSelection([]);
      dismiss();
      onDone(`${actions[action][2]} · ${count} ${count === 1 ? "enquiry" : "enquiries"}`);
    } catch (error) {
      if (controller.signal.aborted) return;
      setSelection([]);
      dismiss();
      if (error.message === "401") onUnauthorized();
      else onDone(error.message === "409" ? "Selection changed. Nothing was updated. Review the refreshed list." :
        "Action unconfirmed. Check the refreshed list before trying again.", true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return <>
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-800 py-1.5 text-sm ${recent ? "" : "px-4"} ${count ? "bg-blue-500/10" : ""}`}>
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-medium">
        <input ref={all} type="checkbox" className={check} checked={count === items.length}
          onChange={event => setSelection(event.target.checked ? items : [])} />
        {recent ? "Select recent enquiries" : "Select page"}
      </label>
      <span role="status" className="text-sky-200">{count ? `${count} selected` : ""}</span>
      {count > 0 && <>
        {mixed && <p className={muted}>Select open or closed enquiries separately.</p>}
        {options.map(key => <button type="button" disabled={disabled} key={key} className={key === "delete" ? danger : secondary}
          onClick={() => setAction(key)}>{actions[key][0]}</button>)}
        <button type="button" className="min-h-11 px-1 text-blue-200 underline underline-offset-4"
          onClick={() => { setSelection([]); all.current.focus(); }}>Clear selection</button>
      </>}
    </div>
    {children(checkbox, chosen)}
    {action && count > 0 && <AdminDialog title={actions[action][0]} busy={saving} onDismiss={dismiss}>
      <form className="space-y-4 p-4 sm:p-6" onSubmit={submit}>
        <p className="font-semibold">{count} {count === 1 ? "enquiry" : "enquiries"} selected</p>
        <p className={muted}>{actions[action][1]}</p>
        <ul className="divide-y divide-slate-700 rounded-lg bg-slate-950/50 px-3 text-sm">
          {chosen.map(row => <li className="break-words py-2" key={row.id}>{row.fullName || "Unnamed enquiry"}
            {row.submittedAt && <span className="block text-xs text-slate-300">{formatAdminTimestamp(row.submittedAt)} IST</span>}
          </li>)}
        </ul>
        {action === "delete" && <label className="grid gap-2 text-sm">Type {phrase} to confirm
          <input className={field} value={confirm} onChange={event => setConfirm(event.target.value)} autoComplete="off" spellCheck={false} disabled={saving} />
        </label>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={secondary} disabled={saving} onClick={dismiss}>Cancel</button>
          <button type="submit" className={action === "restore" ? primary : danger}
            disabled={saving || (action === "delete" && confirm !== phrase)}>{saving ? "Working…" : actions[action][0]}</button>
        </div>
      </form>
    </AdminDialog>}
  </>;
}
