"use client";

import { useEffect, useId, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { motion, useReducedMotion } from "framer-motion";

export function CalculatorResult({ title, icon, children, className = "", delay = 0.4 }) {
  const headingId = useId();
  const reduceMotion = useReducedMotion();

  return (
    <motion.section
      aria-labelledby={headingId}
      className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6 ${className}`}
      initial={reduceMotion || delay === null ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.6, delay: reduceMotion ? 0 : delay ?? 0 }}
    >
      <h2 id={headingId} className="mb-4 flex items-center gap-3 text-lg font-semibold leading-snug text-slate-900 dark:text-white sm:mb-5 sm:text-xl">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
          <FontAwesomeIcon icon={icon} className="h-4 w-4" />
        </span>
        {title}
      </h2>
      {children}
    </motion.section>
  );
}

export function ResultMetric({ title, children, as: Heading = "h3", className = "" }) {
  return (
    <div className={`min-w-0 rounded-xl p-4 ${className || "bg-slate-50 dark:bg-slate-900/50"}`}>
      <Heading className="break-words text-sm font-semibold text-slate-900 dark:text-slate-100 sm:text-base">{title}</Heading>
      {children}
    </div>
  );
}

export function ResultValue({ value, unit, accessibleValue, compact = false, className = "" }) {
  return (
    <p data-result-value className={`mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className || "text-slate-950 dark:text-white"}`}>
      <span className={`min-w-0 font-extrabold leading-[1.1] tracking-tight tabular-nums [overflow-wrap:anywhere] ${compact ? "text-2xl sm:text-3xl" : "text-4xl sm:text-5xl"}`} aria-hidden={accessibleValue && accessibleValue !== value ? true : undefined}>{value}</span>
      {accessibleValue && accessibleValue !== value && <span className="sr-only">{accessibleValue}</span>}
      {unit && (
        <>
          {unit === "g" ? "" : " "}
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 sm:text-base">{unit}</span>
        </>
      )}
    </p>
  );
}

export function ResultAnnouncement({ message = "" }) {
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setAnnouncement(message), 250);
    return () => clearTimeout(timer);
  }, [message]);

  return <p role="status" aria-atomic="true" className="sr-only">{announcement}</p>;
}
