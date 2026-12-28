"use client";

import { useEffect, useRef } from "react";

export function focusFormTarget(id) {
  const target = document.getElementById(id);
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center", behavior: "instant" });
}

export default function FormErrors({ id, attempt, errors, fields, onReveal }) {
  const handled = useRef(0);
  const items = fields.filter(([key]) => errors[key]);
  const destination = items.length === 1 ? items[0][1] : id;

  // Only a submit attempt moves focus. Editing can remove links without moving the cursor.
  useEffect(() => {
    if (attempt === handled.current) return;
    handled.current = attempt;
    if (items.length) focusFormTarget(destination);
  }, [attempt, destination, items.length]);

  if (!items.length) return null;
  return (
    <div className="rounded-lg border border-red-600 bg-red-50 p-4 text-red-900 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100">
      <h2 id={id} tabIndex={-1} className="text-lg font-semibold">
        {items.length === 1 ? "Please check one detail" : `Please check ${items.length} details`}
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {items.map(([key, target, label]) => (
          <li key={key}>
            <a
              href={`#${target}`}
              className="inline-block py-1 font-medium underline underline-offset-4 hover:decoration-2"
              onClick={(event) => {
                event.preventDefault();
                onReveal?.(key);
                requestAnimationFrame(() => focusFormTarget(target));
              }}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
