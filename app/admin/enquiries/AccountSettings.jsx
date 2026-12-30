"use client";

import { useRef, useState } from "react";
import FactorCode from "../FactorCode";
import EmailSettings from "./EmailSettings";
import AuthenticatorSettings from "./AuthenticatorSettings";
import PasswordField from "../PasswordField";

const panel = "rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:p-7";
const button = "min-h-11 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300 disabled:opacity-60";

export default function AccountSettings({ enabled, remaining, recovered, email, verified, activity, mailError }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const locked = useRef(false);
  const signOut = useRef(null);

  async function submit(event) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const action = form.name;
    const values = Object.fromEntries(new FormData(form));
    setConfirming(action === "sign-out-all");
    setError("");
    if (action === "change-password") {
      if ([...values.newPassword].length < 15 || !values.newPassword.trim() || values.currentPassword === values.newPassword) {
        setError("Choose a different password containing at least 15 characters.");
        form.elements.newPassword.focus();
        return;
      }
      if (values.newPassword !== values.confirmation) {
        setError("The new passwords do not match.");
        form.elements.confirmation.focus();
        return;
      }
    }
    locked.current = true;
    setBusy(action);
    try {
      const response = await fetch("/api/admin/security", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, action }),
      });
      if (response.status === 401) {
        window.location.replace("/admin/login?session=expired");
        return;
      }
      const result = await response.json();
      if (response.ok && result?.success === true) {
        form.reset();
        window.location.replace("/admin/login?session=" + (action === "change-password" ? "changed" : "revoked"));
        return;
      }
      setError(result.error || "Unable to confirm the change. Please sign in again to check.");
    } catch {
      setError("Unable to confirm the change. Please sign in again to check.");
    }
    locked.current = false;
    setBusy("");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-7 sm:px-8 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Security &amp; Account</h1>
      <AuthenticatorSettings enabled={enabled} remaining={remaining} recovered={recovered} />
      <form method="post" name="change-password" onSubmit={submit} className={panel}>
        <h2 className="text-xl font-semibold">Change password</h2>
        <p id="password-guide" className="mb-5 mt-2 text-sm leading-6 text-slate-300">
          Use at least 15 characters. A few unrelated words work well. Changing your password signs you out on every device, including this one.
        </p>
        <fieldset disabled={!!busy} className="min-w-0 space-y-4">
          <PasswordField id="currentPassword" label="Current password" autoComplete="current-password" />
          <PasswordField id="newPassword" label="New password" aria-describedby="password-guide" autoComplete="new-password" />
          <PasswordField id="confirmation" label="Confirm new password" autoComplete="new-password" />
          {enabled && <FactorCode id="password-code" label="Fresh authenticator code" />}
          {!confirming && error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          <button type="submit" className={`${button} bg-blue-700 text-white hover:bg-blue-600`}>
            {busy === "change-password" ? "Changing password…" : "Change password"}
          </button>
        </fieldset>
      </form>
      <EmailSettings email={email} enabled={enabled} verified={verified} activity={activity} mailError={mailError} />
      <section className={panel}>
        <h2 className="text-xl font-semibold">Sessions</h2>
        <p className="mb-4 mt-2 text-sm leading-6 text-slate-300">
          Sessions expire after 30 minutes without a dashboard request or after eight hours, whichever comes first.
        </p>
        <button type="button" ref={signOut} aria-expanded={confirming} disabled={!!busy}
          onClick={() => { setError(""); setConfirming(!confirming); }}
          className={`${button} border border-slate-500 text-white hover:bg-slate-800`}>Sign out of all devices</button>
        {confirming && (
          <form method="post" name="sign-out-all" onSubmit={submit} className="mt-5 space-y-3 border-t border-slate-700 pt-4">
            <p className="text-sm">You’ll need to sign in again here and on your other devices. Continue?</p>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!!busy} className={`${button} bg-rose-800 text-white hover:bg-rose-700`}>
                {busy ? "Signing out…" : "Yes, sign out everywhere"}
              </button>
              <button type="button" disabled={!!busy} className={button}
                onClick={() => { setConfirming(false); setError(""); signOut.current?.focus(); }}>Cancel</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
