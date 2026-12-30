"use client";

import { useState } from "react";
import PasswordField from "../PasswordField";
import FactorCode from "../FactorCode";
import { useMail } from "../EmailAccess";

const panel = "space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:p-7";
const button = "min-h-11 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300";

export default function EmailSettings({ email, verified, enabled, activity, mailError }) {
  const available = useMail();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const label = verified ? "Change admin email" : "Verify recovery email";

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/security", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ action: verified ? "change-email" : "verify-email",
          currentPassword: fields["email-password"], email: fields.email, code: fields.code }),
      });
      if (response.status === 401) return window.location.replace("/admin/login?session=expired");
      const data = await response.json();
      if (!response.ok || !data.success) {
        setMessage(data.error || "Please try again.");
        return;
      }
      setOpen(false);
      setMessage(verified ? "Check both inboxes. Approve both links within 15 minutes to change your sign-in email."
        : "Check your inbox. Confirm the link within 15 minutes to enable recovery.");
    } catch {
      setMessage("Couldn’t confirm delivery. Check your inbox before trying again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <section className={panel}>
        <h2 className="text-xl font-semibold">Email and recovery</h2>
        <p className="break-all text-sm text-slate-200">{email}</p>
        <p className="text-sm text-slate-300">
          {!available ? "Email delivery is not configured." : verified
            ? "Verified for sign-in, password recovery and security alerts."
            : "Verify this inbox before using password recovery or receiving security alerts."}
        </p>
        {available && mailError && <p className="text-sm text-amber-200">Last email delivery error on {new Date(mailError).toUTCString()}. Check your mailbox and sender settings.</p>}
        {available && !open && <button type="button" className={button + " bg-blue-700 hover:bg-blue-600"}
          onClick={() => { setMessage(""); setOpen(true); }}>{label}</button>}
        {open && <form method="post" onSubmit={submit}>
          <fieldset disabled={pending} className="min-w-0 space-y-4">
            {verified && <>
              <p className="text-sm text-slate-300">Both inboxes must approve. Completing the change signs you out everywhere.</p>
              <label className="block text-sm">New admin email
                <input type="email" required name="email" maxLength={254} autoComplete="email"
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-slate-950 px-3 text-base focus:ring-2 focus:ring-sky-400" />
              </label>
            </>}
            <PasswordField id="email-password" label="Confirm your password" autoComplete="current-password" />
            {enabled && <FactorCode id="email-factor" label="Fresh authenticator code" />}
            <div className="flex flex-wrap gap-2">
              <button className={button + " bg-blue-700 hover:bg-blue-600"} disabled={pending} type="submit">
                {pending ? "Sending…" : verified ? "Send confirmation links" : "Send verification link"}
              </button>
              <button className={button} type="button" onClick={() => { setOpen(false); setMessage(""); }}>Cancel</button>
            </div>
          </fieldset>
        </form>}
        {message && <p role="status" className="text-sm text-slate-200">{message}</p>}
      </section>
      <section className={panel}>
        <h2 className="text-xl font-semibold">Recent security activity</h2>
        {!activity.length && <p className="text-sm text-slate-300">No activity recorded yet.</p>}
        <ul className="divide-y divide-slate-700">
          {activity.map(({ event, at }, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
              <span>{event}</span>
              <time className="text-slate-300" dateTime={at}>{new Date(at).toLocaleString("en-GB", {
                timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
              })} IST</time>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
