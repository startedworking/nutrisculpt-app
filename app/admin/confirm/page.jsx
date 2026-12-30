"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { submitRecovery } from "../EmailAccess";
import PasswordField from "../PasswordField";

export default function ConfirmAccount() {
  const token = useRef("");
  const [action, setAction] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Opening a second message in this tab can be a fragment-only navigation.
    // Start with a fresh form and discard all state from the previous proof.
    function onFragment() {
      if (window.location.hash) window.location.reload();
    }
    window.addEventListener("hashchange", onFragment);
    if (!token.current) {
      const match = /^#(reset|verify|current|next)\.([A-Za-z0-9_-]{43})$/.exec(window.location.hash);
      window.history.replaceState(window.history.state, "", window.location.pathname);
      if (!match) {
        setMessage("This link is incomplete. Open the original email or request another link.");
      } else {
        token.current = match[2];
        setAction(match[1]);
      }
    }
    return () => window.removeEventListener("hashchange", onFragment);
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (pending || !token.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (action === "reset" && fields.get("newPassword") !== fields.get("confirmation")) {
      setMessage("The new passwords do not match.");
      form.elements.confirmation.focus();
      return;
    }
    setPending(true);
    try {
      const result = await submitRecovery({ ...Object.fromEntries(fields), action, token: token.current });
      setMessage(result.message);
      if (result.ok) {
        form.reset();
        token.current = "";
        setDone(true);
      }
    } catch {
      setMessage("Couldn’t confirm the change. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100">
      <div className="mx-auto max-w-md space-y-5 rounded-2xl border border-slate-700 bg-slate-900 p-6">
        <h1 className="text-2xl font-semibold">{action === "reset" ? "Choose a new password" : "NutriSculpt Admin"}</h1>
        {action && !done && (
          <form method="post" onSubmit={submit} className="space-y-4">
            {action === "reset" ? <>
              <p className="text-sm text-slate-300">Use at least 15 characters. Resetting signs you out on all devices.</p>
              <PasswordField id="newPassword" label="New password" autoComplete="new-password" />
              <PasswordField id="confirmation" label="Confirm new password" autoComplete="new-password" />
              <label className="block text-sm text-slate-200">Authenticator code if enabled
                <input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-slate-950 px-3 text-base focus:ring-2 focus:ring-sky-400" />
              </label>
            </> : <p className="text-sm leading-6 text-slate-200">
              {action === "verify" ? "Verify this email for account recovery. This will sign you out on every device."
                : "Only approve if you requested the email change. Once both addresses approve, your sign-in email changes and all sessions end."}
            </p>}
            <button type="submit" disabled={pending} className="min-h-11 w-full rounded-lg bg-blue-700 px-4 font-semibold hover:bg-blue-600">
              {pending ? "Please wait…" : action === "reset" ? "Reset password" : action === "verify" ? "Verify email" : "Approve email change"}
            </button>
          </form>
        )}
        {message && <p role={done ? "status" : "alert"}>{message}</p>}
        <Link href="/admin/login" prefetch={false} className="inline-flex min-h-11 items-center text-sky-300 underline">Back to sign in</Link>
      </div>
    </main>
  );
}
