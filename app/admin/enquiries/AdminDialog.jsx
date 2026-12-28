"use client";

import { useEffect, useId, useRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";

export default function AdminDialog({ title, label, placement = "center", busy = false, onDismiss, children }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog.showModal();
    closeRef.current.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
      else if (!document.querySelector("dialog[open]")) document.getElementById("workspace-heading")?.focus();
    };
  }, []);

  const position = placement === "drawer"
    ? "my-0 ml-auto mr-0 h-dvh max-h-dvh w-full max-w-2xl rounded-none sm:border-l"
    : "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md rounded-xl";

  return (
    <dialog ref={dialogRef} data-admin-dialog aria-label={label} aria-labelledby={label ? undefined : headingId}
      onCancel={(event) => { event.preventDefault(); if (!busy) onDismiss(); }}
      className={`${position} flex-col overflow-hidden border-slate-200 bg-white p-0 text-slate-900 shadow-2xl [color-scheme:light] open:flex backdrop:bg-slate-950/55 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:[color-scheme:dark]`}>
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <h2 id={headingId} className="min-w-0 break-words text-lg font-bold tracking-tight sm:text-xl">{title}</h2>
        <button ref={closeRef} type="button" aria-label="Close" disabled={busy} onClick={onDismiss}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:outline-sky-400">
          <FontAwesomeIcon icon={faXmark} aria-hidden="true" className="h-5 w-5" />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain">{children}</div>
    </dialog>
  );
}
