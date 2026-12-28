"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Keep the native control as the sole accessible source of the selected option.
export default function ReadableSelect({ children, value, summaryId, ...props }) {
  const field = useRef(null);
  const measureSelection = useRef(null);
  const [summary, setSummary] = useState({ text: "", show: false });

  useLayoutEffect(() => {
    const select = field.current;
    const context = document.createElement("canvas").getContext("2d");
    function measure() {
      const text = select.selectedOptions[0]?.text ?? "";
      const style = getComputedStyle(select);
      // Native pickers reserve space for an arrow inside the content box.
      const room = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 24;
      if (context) context.font = style.font;
      const show = !context || context.measureText(text).width > room;
      setSummary(current => current.text === text && current.show === show ? current : { text, show });
    }

    measureSelection.current = measure;
    const observer = new ResizeObserver(measure);
    observer.observe(select);
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, []);

  useLayoutEffect(() => {
    measureSelection.current();
  }, [value, children]);

  return (
    <>
      <select ref={field} value={value} {...props}>{children}</select>
      {(summaryId || summary.show) && (
        <p id={summaryId} data-selected-value hidden={!summary.show} aria-hidden="true"
          className="mt-1.5 text-sm text-gray-700 [overflow-wrap:anywhere] dark:text-gray-300">
          {summary.text}
        </p>
      )}
    </>
  );
}
