"use client";

import { useEffect, useRef, useState } from "react";
import { ForgotPassword, useMail } from "../EmailAccess";
import FactorCode from "../FactorCode";
import PasswordField from "../PasswordField";
import { useSearchParams } from "next/navigation";

export default function AdminLoginPage() {
  const available = useMail();
  const [forgot, setForgot] = useState(false);
  const session = useSearchParams().get("session");
  const message = session === "changed" ? "Password changed. Sign in again with your new password."
    : session === "secured" ? "Authenticator connected. Sign in with your password and the next fresh code."
    : session === "disabled" ? "Two-factor authentication is off. Sign in again."
    : session === "revoked" ? "Signed out on all devices."
    : session === "expired" ? "Your session expired. Sign in again to manage enquiries." : "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [challenge, setChallenge] = useState("");
  const [recovery, setRecovery] = useState(false);
  const form = useRef(null);

  useEffect(() => {
    if (challenge) form.current?.elements.code.focus();
  }, [challenge, recovery]);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError("");
    const code = challenge ? e.currentTarget.elements.code.value : "";
    if (challenge) e.currentTarget.elements.code.value = "";
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(challenge ? { challenge, code } : { email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 202 && data.challenge) {
        setPassword("");
        setRecovery(false);
        setChallenge(data.challenge);
        return;
      }
      if (!res.ok || data.success !== true) {
        if (challenge && res.status === 401) setChallenge("");
        setError(data.error || "Unable to sign in.");
        return;
      }
      window.location.replace(challenge && recovery ? "/admin/enquiries?view=security" : "/admin/enquiries");
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12 dark:bg-gray-900">
      <div className="mx-auto w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-8">
        {available && forgot ? <ForgotPassword email={email} back={() => setForgot(false)} /> : <>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">NutriSculpt Admin</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300" role={message ? "status" : undefined}>
          {challenge ? (recovery ? "Enter one of your unused recovery codes. Other devices will be signed out."
            : "Enter the six-digit code from your authenticator app within five minutes.") : message || "Sign in to manage enquiries."}
        </p>
        <form ref={form} method="post" onSubmit={onSubmit} className="mt-6 space-y-4">
          {challenge ? (
            <FactorCode key={String(recovery)} id="login-code" recovery={recovery} />
          ) : <>
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-800 dark:text-gray-200">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-gray-600 dark:bg-gray-900 dark:text-white dark:focus:border-blue-400 dark:focus:ring-blue-900"
            />
          </div>
          <PasswordField id="password" label="Password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          </>}
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300" role="alert">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Signing in..." : challenge ? "Verify and sign in" : "Sign in"}
          </button>
          {challenge && (
            <div className="flex flex-wrap justify-between gap-2 text-sm text-sky-300">
              <button type="button" className="min-h-11 underline" disabled={loading}
                onClick={() => { setError(""); setRecovery(!recovery); }}>
                {recovery ? "Use authenticator app" : "Use a recovery code"}
              </button>
              <button type="button" className="min-h-11 underline" disabled={loading}
                onClick={() => { setError(""); setChallenge(""); }}>Start again</button>
            </div>
          )}
        </form>
        {available && !challenge && <button type="button" disabled={loading}
          className="mt-2 min-h-11 text-sm text-sky-300 underline"
          onClick={() => { setPassword(""); setError(""); setForgot(true); }}>Forgot password?</button>}
        </>}
      </div>
    </div>
  );
}
