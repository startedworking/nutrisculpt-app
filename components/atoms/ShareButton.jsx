"use client";

import Image from "next/image";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpFromBracket, faDownload, faLink, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CALCULATOR_IMAGES, calculatorImageModel, describeCalculatorImage } from "@/lib/calculator-image-model.mjs";
import { calculatorShareLink, canShareCalculatorImage, copyCalculatorLink, downloadCalculatorImage } from "@/lib/calculator-sharing.mjs";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300";
const button = `inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
const primary = `${button} bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500`;
const secondary = `${button} border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700`;
const choiceStyle = "flex min-h-11 items-start gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 dark:border-slate-700 dark:has-[:checked]:border-blue-400 dark:has-[:checked]:bg-blue-950/50";

function useImageArtifact(request) {
  const [artifact, setArtifact] = useState(null);

  useEffect(() => {
    let active = true;
    let url;
    // Give a slow export one useful progress update without polling the canvas.
    const reminder = setTimeout(() => setArtifact({ request, waiting: true }), 450);
    async function prepare() {
      try {
        const { generateCalculatorImage } = await import("@/lib/calculator-image.mjs");
        if (!active) return;
        const blob = await generateCalculatorImage(request.model);
        if (!active) return;
        url = URL.createObjectURL(blob);
        const preview = new window.Image();
        preview.src = url;
        await preview.decode();
        if (!active) return;
        const file = new File([blob], request.model.filename, { type: "image/png" });
        setArtifact({ request, blob, url, file, canShare: canShareCalculatorImage(file, navigator) });
      } catch {
        if (active) {
          if (url) URL.revokeObjectURL(url);
          url = undefined;
          setArtifact({ request, error: "The image could not be prepared. Try again." });
        }
      } finally {
        clearTimeout(reminder);
      }
    }
    void prepare();
    return () => {
      active = false;
      clearTimeout(reminder);
      if (url) URL.revokeObjectURL(url);
    };
  }, [request]);

  // Match the request during render so an earlier image cannot remain actionable
  // while React schedules cleanup or the next canvas completes.
  return artifact?.request === request ? artifact : null;
}

function SharingSession({ kind, result, unavailableMessage }) {
  const controlsId = useId();
  const [selection, setSelection] = useState(() => ({ result, disclosure: "calculator", supporting: false }));
  const isCurrent = selection.result === result;
  if (!isCurrent) setSelection({ result, disclosure: "calculator", supporting: false });
  const disclosure = isCurrent ? selection.disclosure : "calculator";
  const supporting = isCurrent && selection.supporting;
  const [retry, setRetry] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [sharing, setSharing] = useState(false);
  const operation = useRef(null);
  const model = useMemo(
    () => calculatorImageModel(kind, result, disclosure, supporting),
    [kind, result, disclosure, supporting],
  );
  const request = useMemo(() => ({ model, retry }), [model, retry]);
  const artifact = useImageArtifact(request);
  const ready = artifact?.file ? artifact : null;
  const waitingHint = artifact?.waiting
    ? result
      ? " You can change your selection or close this dialog while you wait."
      : " You can close this dialog while you wait."
    : "";
  const message = feedback?.request === request ? feedback : null;
  const origin = process.env.NUTRISCULPT_PUBLIC_ORIGIN;
  const publicLink = typeof window !== "undefined" && window.location.origin === origin
    ? calculatorShareLink(origin, kind) : null;

  useEffect(() => () => { operation.current = null; }, []);

  function choose(value) {
    setSelection({ result, disclosure: value, supporting: value === "results" && supporting });
    setFeedback(null);
  }

  function download() {
    if (!ready) return;
    setFeedback(null);
    try {
      downloadCalculatorImage(ready.blob, model.filename);
    } catch {
      setFeedback({ request, error: "The download could not start. Try again." });
    }
  }

  async function share() {
    if (!ready?.canShare || operation.current) return;
    const current = {};
    operation.current = current;
    setSharing(true);
    setFeedback(null);
    try {
      await navigator.share({ files: [ready.file] });
    } catch (error) {
      if (operation.current === current && error?.name !== "AbortError") {
        setFeedback({ request, error: "Sharing could not open. Download the image and attach it in your app." });
      }
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setSharing(false);
      }
    }
  }

  async function copy() {
    if (!publicLink) return;
    const copied = await copyCalculatorLink(publicLink, navigator.clipboard);
    setFeedback(copied
      ? { request, status: "Calculator link copied." }
      : { request, error: "Copying failed. You can select and copy the public link below.", showLink: true });
  }

  return (
    <div className="grid gap-5 p-4 sm:p-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-6">
      <div className="min-w-0" aria-label="Image preview">
        <p role="status" className="sr-only">{ready ? "Image preview ready." : artifact?.error ? "" : `Preparing image preview.${waitingHint}`}</p>
        {ready ? (
          <Image
            src={ready.url}
            alt={describeCalculatorImage(model)}
            width={1080}
            height={1080}
            className="mx-auto aspect-square w-full max-w-[26rem] rounded-xl border border-slate-200 object-contain dark:border-slate-700"
            unoptimized
          />
        ) : (
          <div className="mx-auto grid aspect-square w-full max-w-[26rem] place-items-center rounded-xl bg-slate-100 p-5 text-center text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {artifact?.error ? (
              <div className="space-y-3">
                <p role="alert">{artifact.error}</p>
                <button type="button" className={secondary} onClick={() => setRetry((value) => value + 1)}>Try again</button>
              </div>
            ) : (
              <p aria-hidden="true">Preparing image preview…{waitingHint}</p>
            )}
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        <fieldset className="min-w-0 space-y-2" aria-describedby={`${controlsId}-privacy`}>
          <legend className="mb-2 font-semibold">What to share</legend>
          <label className={choiceStyle}>
            <input className={`mt-0.5 h-4 w-4 shrink-0 accent-blue-700 ${focus}`} type="radio" name={controlsId}
              checked={disclosure === "calculator"} onChange={() => choose("calculator")} />
            <span>Share calculator<span className="block text-slate-600 dark:text-slate-300">Calculator information only</span></span>
          </label>
          <label className={`${choiceStyle} has-[:disabled]:opacity-60`}>
            <input className={`mt-0.5 h-4 w-4 shrink-0 accent-blue-700 ${focus}`} type="radio" name={controlsId}
              checked={disclosure === "results"} disabled={!result} onChange={() => choose("results")} />
            <span>Include my results</span>
          </label>
          <p id={`${controlsId}-privacy`} className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {result
              ? `Selected results appear in the image and may reveal personal information.${result.privacy ? ` ${result.privacy}` : ""}`
              : unavailableMessage ?? "A valid eligible result is required to include personal results."}
          </p>
        </fieldset>

        {disclosure === "results" && result?.optional && (
          <div>
            <label className={choiceStyle}>
              <input className={`mt-0.5 h-4 w-4 shrink-0 accent-blue-700 ${focus}`} type="checkbox" checked={supporting}
                aria-describedby={result.optional.description ? `${controlsId}-supporting` : undefined}
                onChange={(event) => { setSelection({ result, disclosure, supporting: event.target.checked }); setFeedback(null); }} />
              <span className="min-w-0 [overflow-wrap:anywhere]">{result.optional.label}</span>
            </label>
            {result.optional.description && (
              <p id={`${controlsId}-supporting`} className="mt-1 px-3 text-sm text-slate-600 dark:text-slate-300">
                {result.optional.description}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={!ready} onClick={download}>
            <FontAwesomeIcon icon={faDownload} aria-hidden="true" className="h-4 w-4 shrink-0" /> Download image
          </button>
          {ready?.canShare && (
            <button type="button" className={secondary} disabled={sharing} onClick={share}>
              <FontAwesomeIcon icon={faArrowUpFromBracket} aria-hidden="true" className="h-4 w-4 shrink-0" /> Share image
            </button>
          )}
          {publicLink && (
            <button type="button" className={secondary} onClick={copy}>
              <FontAwesomeIcon icon={faLink} aria-hidden="true" className="h-4 w-4 shrink-0" /> Copy calculator link
            </button>
          )}
        </div>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Save the PNG and attach it in Instagram, Snapchat, WhatsApp or your preferred app.
          {!publicLink && " The public calculator link is unavailable."}
        </p>
        {message?.error && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{message.error}</p>}
        {message?.status && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{message.status}</p>}
        {message?.showLink && (
          <input readOnly aria-label="Public calculator link" value={publicLink} onFocus={(event) => event.currentTarget.select()}
            className={`w-full rounded-lg border border-slate-300 bg-transparent p-2 text-sm dark:border-slate-600 ${focus}`} />
        )}
      </div>
    </div>
  );
}

export default function ShareButton({ kind, result, scope, unavailableMessage, className = "" }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const dialog = useRef(null);
  const closeControl = useRef(null);
  const id = useId();
  const title = CALCULATOR_IMAGES[kind].title;

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (open && !modal.open) {
      modal.showModal();
      closeControl.current?.focus({ preventScroll: true });
    } else if (!open && modal.open) {
      modal.close();
      trigger.current?.focus({ preventScroll: true });
    }
  }, [open]);

  function dismissBackdrop(event) {
    if (event.target !== event.currentTarget) return;
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) setOpen(false);
  }

  return (
    <div className={className}>
      <button
        ref={trigger} type="button" aria-haspopup="dialog" aria-controls={id} className={primary}
        onMouseDown={(event) => {
          // Wait until activation to move focus. Blur validation can move the trigger.
          if (event.button === 0) event.preventDefault();
        }}
        onClick={() => setOpen(true)}
      >
        <FontAwesomeIcon icon={faArrowUpFromBracket} aria-hidden="true" className="h-4 w-4 shrink-0" /> Share calculator
      </button>
      <dialog
        ref={dialog} id={id} data-calculator-share aria-labelledby={`${id}-title`}
        onCancel={(event) => { event.preventDefault(); setOpen(false); }}
        onClick={dismissBackdrop}
        className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-4xl overflow-y-auto overscroll-contain [&:has(:focus-visible)>header]:static rounded-2xl border border-slate-200 bg-white p-0 text-left text-slate-900 shadow-2xl backdrop:bg-slate-950/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-700 dark:bg-slate-900 sm:px-6">
          <h2 id={`${id}-title`} className="min-w-0 text-lg font-bold leading-snug">Share {title}</h2>
          <button ref={closeControl} type="button" aria-label="Close share dialog" onClick={() => setOpen(false)}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800 ${focus}`}>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>
        {open && <SharingSession key={`${kind}:${scope ?? ""}`} kind={kind} result={result} unavailableMessage={unavailableMessage} />}
      </dialog>
    </div>
  );
}
