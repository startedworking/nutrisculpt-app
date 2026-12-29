"use client";

import { createContext, useContext, useState } from "react";

const Available = createContext(false);

export function EmailAccess({ enabled, children }) {
  return <Available.Provider value={enabled}>{children}</Available.Provider>;
}

export function useMail() {
  return useContext(Available);
}

export async function submitRecovery(body) {
  const response = await fetch("/api/admin/recovery", {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const { message } = await response.json();
  if (!message) throw new Error();
  return { ok: response.ok, message };
}

export function ForgotPassword({ email, back }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const result = await submitRecovery({ action: "request", email: event.currentTarget.elements.email.value });
      setMessage(result.message);
    } catch {
      setMessage("Couldn’t confirm the request. Please try again later.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      <h1 tabIndex={-1} ref={element => { if (element && !pending && !message) element.focus(); }}
        className="text-2xl font-bold text-white">Reset your password</h1>
      <p className="text-sm leading-6 text-slate-300">Enter your verified admin email. The link expires in 15 minutes.</p>
      <label className="block text-sm text-slate-200">Admin email
        <input name="email" type="email" autoComplete="email" defaultValue={email} required maxLength={254}
          className="mt-1 min-h-11 w-full rounded-lg border border-slate-500 bg-slate-900 px-3 text-base text-white focus:ring-2 focus:ring-sky-400" />
      </label>
      {message && <p role="status" className="text-sm text-slate-200">{message}</p>}
      <button disabled={pending} type="submit" className="min-h-11 w-full rounded-lg bg-blue-700 px-4 font-semibold text-white hover:bg-blue-600">
        {pending ? "Requesting…" : "Send reset link"}
      </button>
      <button type="button" onClick={back} className="min-h-11 text-sm text-sky-300 underline">Back to sign in</button>
    </form>
  );
}
