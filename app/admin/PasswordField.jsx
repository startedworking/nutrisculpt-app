"use client";

import { useState } from "react";

export default function PasswordField({ id, label, ...props }) {
  const [visible, setVisible] = useState(false);
  const action = visible ? "Hide" : "Show";
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-200">{label}</label>
      <div className="flex flex-wrap items-center rounded-lg border border-slate-500 bg-slate-900 focus-within:ring-2 focus-within:ring-sky-400">
        <input {...props} id={id} name={id} type={visible ? "text" : "password"} required maxLength={1024}
          autoCapitalize="none" spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-3 py-2 text-white focus:outline-none" />
        <button type="button" aria-controls={id} aria-label={`${action} ${label.toLowerCase()}`}
          className="min-h-11 rounded-lg px-3 text-sm font-medium text-sky-300 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          onClick={() => setVisible(!visible)}>{action}</button>
      </div>
    </div>
  );
}
