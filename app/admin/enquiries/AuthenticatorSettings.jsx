"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import PasswordField from "../PasswordField";
import FactorCode from "../FactorCode";

const button = "min-h-11 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300 disabled:opacity-60";
const primary = button + " bg-blue-700 text-white hover:bg-blue-600";
const labels = { enable: "Set up authenticator", replace: "Replace authenticator", disable: "Disable two-factor authentication" };

export default function AuthenticatorSettings({ enabled, remaining, recovered }) {
  const [action, setAction] = useState("");
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const heading = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    if (action) heading.current?.focus();
    else opener.current?.focus();
  }, [action, setup]);

  useEffect(() => {
    if (!setup) return;
    const timer = setTimeout(() => {
      setSetup(null);
      setError("Setup expired. Discard those codes and start again.");
    }, 600000);
    return () => clearTimeout(timer);
  }, [setup]);

  function start(event, next) {
    opener.current = event.currentTarget;
    setAction(next);
    setError("");
  }

  function close() {
    setSetup(null);
    setAction("");
    setError("");
  }

  async function send(body) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/security", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        window.location.replace("/admin/login?session=expired");
        return;
      }
      const result = await response.json();
      if (body.action === "cancel") close();
      if (!response.ok) {
        if (response.status === 409) close();
        setError(result.error || "Please try again.");
      } else if (result.setup) {
        setSetup(result);
      } else if (result.success === true) {
        close();
        window.location.replace("/admin/login?session=" + (body.action === "disable" ? "disabled" : "secured"));
      }
    } catch {
      if (body.action === "cancel") close();
      setError("Couldn’t confirm the change. Reload the page to check your settings.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (setup) {
      send({ action: "confirm", setup: setup.setup, code: fields.get("code"), saved: fields.has("saved") });
    } else {
      send({ action, currentPassword: fields.get("factor-password"), code: fields.get("code") });
    }
    form.reset();
  }

  return (
    <section aria-labelledby="factor-title" className="space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="factor-title" className="text-xl font-semibold">Two-factor authentication</h2>
        <span className={`rounded-full px-3 py-1 text-sm ${enabled ? "bg-emerald-950 text-emerald-200" : "bg-slate-800 text-slate-200"}`}>
          {enabled ? "On" : "Off"}
        </span>
      </div>
      <p className="text-sm leading-6 text-slate-300">
        {enabled ? `Recovery codes left: ${remaining} of 10. Replacing your authenticator gives you a new set.`
          : "Add a second sign-in step with an app such as Google Authenticator or Microsoft Authenticator."}
      </p>
      {recovered && <p role="status" className="text-sm text-amber-200">
        You signed in with a recovery code. You can replace a lost authenticator with your password for ten minutes after sign-in.
      </p>}
      {!action ? (
        <div className="flex flex-wrap gap-2">
          {enabled ? <>
            <button type="button" className={primary} onClick={e => start(e, "replace")}>{labels.replace}</button>
            <button type="button" className={button + " text-rose-200 hover:bg-slate-800"} onClick={e => start(e, "disable")}>{labels.disable}</button>
          </> : <button type="button" className={primary} onClick={e => start(e, "enable")}>{labels.enable}</button>}
        </div>
      ) : (
        <form key={setup ? "scan" : action} method="post" onSubmit={submit}>
          <fieldset disabled={busy} className="min-w-0 space-y-4 border-t border-slate-700 pt-4">
            <h3 tabIndex={-1} ref={heading} className="font-semibold">{setup ? "Connect your authenticator" : labels[action]}</h3>
            {setup ? <>
              <p className="text-sm leading-6 text-slate-300">Scan this QR code in your app within ten minutes. Keep this screen private.</p>
              <QRCodeSVG value={setup.uri} size={224} marginSize={4} level="M" role="img" aria-label="Authenticator setup QR code"
                className="h-auto max-w-full rounded-lg" />
              <details className="text-sm">
                <summary className="cursor-pointer text-sky-300">Enter a setup key manually</summary>
                <code className="mt-2 block select-all break-all">{setup.secret}</code>
              </details>
              <div className="rounded-lg bg-slate-950 p-3">
                <h4 className="font-semibold">Save your recovery codes</h4>
                <p className="my-2 text-sm leading-6 text-slate-300">Store these ten single-use codes somewhere safe, separate from your phone. You’ll only see them here. They become valid when you confirm setup.</p>
                <ul aria-label="Recovery codes" className="space-y-1 font-mono text-sm text-sky-100">
                  {setup.codes.map((code, index) => <li key={index} className="break-all">{code}</li>)}
                </ul>
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" required name="saved" className="mt-0.5 h-4 w-4 shrink-0" />
                I saved these recovery codes.
              </label>
              <FactorCode id="new-factor" label="Six-digit code from your new app" />
              <p className="text-sm text-slate-300">Confirming signs you out everywhere. Wait for the next code before signing in.</p>
            </> : <>
              <p className="text-sm leading-6 text-slate-300">
                {action === "disable" ? "This removes the second sign-in step, cancels all recovery codes and signs you out everywhere."
                  : enabled ? "Your current app and recovery codes work until you confirm the new app." : "Confirm your password to continue."}
              </p>
              <PasswordField id="factor-password" label="Account password" autoComplete="current-password" />
              {enabled && !(recovered && action === "replace") && <FactorCode id="current-factor" label="Fresh code from your current app" />}
            </>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={action === "disable" ? button + " bg-rose-800" : primary}>
                {busy ? "Please wait…" : setup ? "Confirm and sign out" : action === "disable" ? "Disable and sign out" : "Continue"}
              </button>
              <button type="button" className={button} onClick={() => setup ? send({ action: "cancel", setup: setup.setup }) : close()}>Cancel</button>
            </div>
          </fieldset>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </section>
  );
}
