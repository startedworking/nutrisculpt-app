"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { BRAND, GENERAL_LIMITATION, GENERIC_IMAGE_MESSAGE, PNG_LIMIT, TITLE, prepareSnapshotExport } from "./snapshot-export-model.mjs";
import { downloadSnapshotFile, loadSnapshotLogo, localReportDate, makeSnapshotPdf, makeSnapshotPng } from "./snapshot-export-files.mjs";

const PNG_NAME = "NutriSculpt-Snapshot.png";
const quietButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-gray-600 dark:hover:bg-gray-700";
const primaryButton = "inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50";

function ExportIcon({ pdf }) {
  return (
    <svg aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      {pdf ? <path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" /> : <>
        <circle cx="6" cy="12" r="3" /><circle cx="18" cy="5" r="3" /><circle cx="18" cy="19" r="3" /><path d="m9 10.5 6-4m-6 7 6 4" />
      </>}
    </svg>
  );
}

function ExportOptions({ title, options, selected, onChange, limit }) {
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">{title}</legend>
      <div className="grid gap-1">
        {options.map(({ id, title }) => (
          <label key={id} className="flex min-h-11 items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm has-[:checked]:border-blue-500 has-[:disabled]:opacity-50 dark:border-gray-700">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              checked={selected.includes(id)} disabled={limit != null && selected.length >= limit && !selected.includes(id)} onChange={() => onChange(id)} />
            {title}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PdfPreview({ model, date }) {
  return (
    <div aria-label="PDF content preview" className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-5">
      <div className="border-b border-slate-200 pb-3">
        <p className="font-semibold text-blue-800">{BRAND}</p>
        <h4 className="text-lg font-bold">{TITLE}</h4>
        <p className="text-xs text-slate-600">Generated {date} · {model.unitSystem === "imperial" ? "Imperial" : "Metric"} measurements</p>
      </div>
      {model.sections.map(({ id, title, rows }) => (
        <div key={id}>
          <h5 className="font-semibold text-blue-800">{title}</h5>
          {rows.map(({ label, value, note }) => (
            <div key={label} className="mt-2 rounded-lg bg-slate-50 p-3 text-sm">
              {label !== title && <p className="font-semibold">{label}</p>}
              <p className="whitespace-pre-line">{value}</p>
              {note && <p className="mt-1 text-xs text-slate-700">{note}</p>}
            </div>
          ))}
        </div>
      ))}
      {model.rawRows.length > 0 && <div>
        <h5 className="font-semibold text-blue-800">Personal inputs selected for this report</h5>
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
          {model.rawRows.map(({ label, value }) => (
            <div key={label} className="contents"><dt>{label}</dt><dd className="text-right">{value}</dd></div>
          ))}
        </dl>
      </div>}
      {!model.sections.length && !model.rawRows.length && <p className="text-sm">No personal results or inputs selected.</p>}
      <div><h5 className="font-semibold text-blue-800">Important limitations</h5><p className="text-sm">{GENERAL_LIMITATION}</p></div>
      {model.references.length > 0 && <div>
        <h5 className="font-semibold text-blue-800">Scientific references</h5>
        <ul className="mt-1 list-inside list-disc text-xs">{model.references.map(([label]) => <li key={label}>{label}</li>)}</ul>
      </div>}
    </div>
  );
}

function ExportCustomization({ mode, entries, raw, unitSystem, close, isOpen }) {
  const [selected, setSelected] = useState([]);
  const [preview, setPreview] = useState(null);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [date] = useState(() => localReportDate());
  const operation = useRef(null);
  const isPdf = mode === "pdf";
  const { available, availableRaw, document: model } = useMemo(
    () => prepareSnapshotExport(mode, entries, raw, selected, unitSystem),
    [mode, entries, raw, selected, unitSystem],
  );

  useEffect(() => () => { operation.current = null; }, []);

  useEffect(() => {
    if (isPdf) return;
    let active = true;
    let url;
    loadSnapshotLogo().then((logo) => {
      if (!active) return;
      const blob = makeSnapshotPng(model, logo);
      url = URL.createObjectURL(blob);
      const file = new File([blob], PNG_NAME, { type: "image/png" });
      let canShare = false;
      try {
        canShare = typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true;
      } catch {
        // The downloadable preview also works when the device rejects file sharing.
      }
      setPreview({ model, url, file, canShare });
    }).catch(() => {
      if (active) setError("The image preview could not be generated. Try again.");
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [isPdf, model, retry]);

  const currentImage = preview?.model === model ? preview : null;
  const toggle = (id) => {
    setError("");
    setStatus("");
    setSelected((values) => values.includes(id) ? values.filter((value) => value !== id) : [...values, id]);
  };

  async function downloadPdf() {
    if (operation.current) return;
    const current = {};
    operation.current = current;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const logo = await loadSnapshotLogo();
      if (operation.current !== current || !isOpen()) return;
      downloadSnapshotFile(makeSnapshotPdf(model, logo, date), `NutriSculpt-Fitness-Health-Snapshot-${date}.pdf`);
      setStatus("PDF download started.");
    } catch {
      if (operation.current === current) setError("The PDF could not be generated. Try downloading again.");
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  function downloadImage() {
    if (!currentImage || operation.current) return;
    try {
      downloadSnapshotFile(currentImage.file, PNG_NAME);
      setStatus("Image download started. To post to Instagram or Snapchat, open the app and select the saved image.");
      setError("");
    } catch {
      setError("The image could not be downloaded. Try again.");
    }
  }

  async function shareImage() {
    if (!currentImage?.canShare || operation.current) return;
    const current = {};
    operation.current = current;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await navigator.share({ files: [currentImage.file], title: TITLE });
    } catch (failure) {
      if (operation.current === current && failure?.name !== "AbortError") setError("Native sharing is unavailable. Download the image to share it manually.");
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <>
      <div className="p-4 sm:p-6">
        <h2 id="snapshot-export-title" tabIndex={-1} className="text-xl font-bold">{isPdf ? "Download My Snapshot" : "Share My Snapshot"}</h2>
        <p id="snapshot-export-description" className="mt-1 text-sm text-gray-700 dark:text-gray-300">{isPdf
          ? "Choose which information to include in your personal fitness and health report."
          : "Create a shareable NutriSculpt summary using only the information you choose."}</p>
        <p className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-950 dark:bg-blue-950 dark:text-blue-100">{isPdf
          ? "Your report may contain personal fitness or health-related information. Review your selection before downloading or sharing it."
          : "Selected results may reveal personal health or fitness information. Review your image before sharing it publicly."}</p>
        <div className="mt-5 grid items-start gap-5 md:grid-cols-2">
          <div className="grid gap-4">
            {isPdf ? <button type="button" className={quietButton} onClick={() => setSelected((values) => [...available.map(({ id }) => id), ...values.filter((id) => id.startsWith("raw-"))])}>Select all result sections</button>
              : <p className="text-sm text-gray-700 dark:text-gray-300">Choose up to {PNG_LIMIT} result groups. Use the PDF for a more comprehensive report.</p>}
            <ExportOptions title="Result sections" options={available} selected={selected} onChange={toggle} limit={isPdf ? undefined : PNG_LIMIT} />
            {availableRaw.length > 0 && <ExportOptions title="Personal inputs (optional)" options={availableRaw.map(([id, title]) => ({ id: `raw-${id}`, title }))} selected={selected} onChange={toggle} />}
          </div>
          <section aria-labelledby="snapshot-export-preview">
            <h3 id="snapshot-export-preview" className="mb-2 font-semibold">Preview</h3>
            {isPdf ? <PdfPreview model={model} date={date} /> : currentImage ? (
              <Image unoptimized src={currentImage.url} width={1080} height={1080} className="h-auto w-full rounded-xl border border-gray-200 dark:border-gray-700"
                alt={`${BRAND} ${TITLE}. ${model.sections.length ? model.sections.flatMap(({ rows }) => rows.map(({ label, value, note }) => [label, value, note].filter(Boolean).join(". "))).join(". ") : GENERIC_IMAGE_MESSAGE} ${GENERAL_LIMITATION}`} />
            ) : error ? <button type="button" className={quietButton} onClick={() => { setError(""); setRetry((value) => value + 1); }}>Retry preview</button>
              : <p role="status" className="text-sm">Generating image preview…</p>}
          </section>
        </div>
        {!isPdf && <p className="mt-4 text-sm text-gray-700 dark:text-gray-300">A verified public assessment link is unavailable. Download the image to share it manually.</p>}
      </div>
      <div className="sticky bottom-0 border-t border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900 sm:px-6">
        {error && <p role="alert" className="mb-2 text-sm text-red-800 dark:text-red-300">{error}</p>}
        <p role="status" className={status || busy ? "mb-2 text-sm" : "sr-only"}>{busy ? (isPdf ? "Generating PDF…" : "Opening native sharing…") : status}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={quietButton} onClick={() => { operation.current = null; close(); }}>Cancel</button>
          {!isPdf && currentImage?.canShare && <button type="button" className={quietButton} disabled={busy} onClick={shareImage}>Native Share</button>}
          <button type="button" className={primaryButton} disabled={busy || (!isPdf && !currentImage)} onClick={isPdf ? downloadPdf : downloadImage}>
            {isPdf ? "Download PDF" : "Download Image"}
          </button>
        </div>
      </div>
    </>
  );
}

export default function SnapshotExport({ entries, raw, unitSystem }) {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const [mode, setMode] = useState(null);

  useEffect(() => {
    if (mode && !dialog.current.open) {
      dialog.current.showModal();
      dialog.current.querySelector("h2").focus();
      dialog.current.scrollTop = 0;
    }
  }, [mode]);

  return (
    <div className="grid gap-2 border-t border-gray-200 px-4 py-3 dark:border-gray-700 sm:flex sm:px-6 sm:py-4">
      {[["pdf", "Download My Snapshot"], ["png", "Share My Snapshot"]].map(([format, label]) => (
        <button key={format} type="button" aria-haspopup="dialog" className={quietButton} onClick={(event) => {
          trigger.current = event.currentTarget;
          setMode(format);
        }}>
          <ExportIcon pdf={format === "pdf"} />{label}
        </button>
      ))}
      <dialog ref={dialog} aria-labelledby="snapshot-export-title" aria-describedby="snapshot-export-description"
        onClose={() => { setMode(null); trigger.current?.focus(); }}
        className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_1.5rem)] max-w-4xl overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-gray-950/60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
        {mode && <ExportCustomization mode={mode} entries={entries} raw={raw} unitSystem={unitSystem} close={() => dialog.current.close()} isOpen={() => dialog.current?.open} />}
      </dialog>
    </div>
  );
}
