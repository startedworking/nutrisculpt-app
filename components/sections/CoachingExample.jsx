"use client";

import { useEffect, useRef, useState } from "react";

const choices = [
  {
    label: "Wait for it to become available.",
    response: "I’d ask how much time you have and how important that exercise is to you today. If it’s your main focus and you’ve got time, waiting makes sense.",
  },
  {
    label: "Choose another exercise.",
    response: "I’d ask, “What did we want that exercise to help you do?” Once we know that, we can look around the gym and find another way to do it.",
  },
  {
    label: "Continue with my workout and come back later.",
    response: "I’d ask what you’ve planned next. If you do that first, will you still feel fresh enough for the exercise you wanted to prioritise?",
  },
];

export default function CoachingExample() {
  const group = useRef(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    // A visitor can select a native radio before the page hydrates.
    const checked = group.current.querySelector("input:checked");
    if (checked) setSelected(choices[checked.value]);
  }, []);

  return (
    <section
      aria-labelledby="coaching-example-title"
      className="mt-9 rounded-2xl border border-blue-100 bg-white p-5 [overflow-wrap:anywhere] dark:border-slate-700 dark:bg-slate-950 sm:p-7"
    >
      <h3 id="coaching-example-title" className="text-xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-2xl">
        Experience How I Coach
      </h3>
      <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">
        Sometimes the most useful part of a session is the conversation we have when things don’t go to plan.
      </p>
      <fieldset ref={group} className="mt-5 min-w-0">
        <legend className="font-semibold leading-relaxed text-slate-950 dark:text-white">
          The machine you planned to use is taken. What would you do?
        </legend>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {choices.map((choice, index) => (
            <label
              key={choice.label}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium leading-relaxed focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-600 dark:focus-within:outline-blue-300 ${
                selected === choice
                  ? "border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-300 dark:bg-blue-950 dark:text-blue-100"
                  : "border-slate-300 text-slate-800 hover:border-blue-500 dark:border-slate-600 dark:text-slate-200 dark:hover:border-blue-400"
              }`}
            >
              <input
                type="radio"
                name="coaching-example"
                value={index}
                autoComplete="off"
                checked={selected === choice}
                onChange={() => setSelected(choice)}
                className="h-4 w-4 shrink-0 accent-blue-700 dark:accent-blue-300 dark:[color-scheme:dark]"
              />
              <span>{choice.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div role="status" aria-live="polite" aria-atomic="true">
        {selected && (
          <p className="mt-5 max-w-prose border-l-2 border-blue-500 pl-4 leading-relaxed text-slate-900 dark:border-blue-300 dark:text-slate-100">
            {selected.response}
          </p>
        )}
      </div>
      {selected && (
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          There isn’t always one right answer. I want you to understand why you made your choice so you can make it confidently on your own.
        </p>
      )}
    </section>
  );
}
