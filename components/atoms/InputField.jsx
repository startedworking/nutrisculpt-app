"use client";
import React, { useId, useState } from "react";
import numericInputs from "./numericInputs.module.css";

const InputField = ({
  label,
  value,
  onChange,
  type = "number",
  min = 0,
  step = 0.1,
  placeholder,
  id: inputIdProp,
  required,
  onBlur,
  error,
  validationMessage,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
  "aria-label": ariaLabel,
}) => {
  const [blurred, setBlurred] = useState(false);
  const generatedId = useId();
  const inputId = inputIdProp || `input-${generatedId}`;
  const labelId = `${inputId}-label`;
  const hasVisibleLabel = label && label.trim().length > 0;
  const isNumeric = type === "number";
  const numericInputMode = Number.isInteger(Number(step)) ? "numeric" : "decimal";

  const hasNumber = isNumeric && value != null && value !== "";
  const rangeMessage = hasNumber && Number(value) < 0 && Number(min) === 0
    ? "Enter 0 or a positive number."
    : hasNumber && Number(value) <= 0 && Number(min) > 0
      ? "Enter a number greater than 0."
      : "";
  const message = error || (blurred && (validationMessage || rangeMessage));
  const descriptions = [describedBy, message && `${inputId}-error`].filter(Boolean).join(" ");

  return (
    <div className={isNumeric ? numericInputs.scope : undefined}>
      {hasVisibleLabel && (
        <label
          htmlFor={inputId}
          id={labelId}
          className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        type={type}
        inputMode={isNumeric ? numericInputMode : undefined}
        min={min}
        step={step}
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? null : parseFloat(e.target.value))
        }
        onBlur={(event) => {
          setBlurred(true);
          onBlur?.(event);
        }}
        aria-invalid={message ? true : invalid}
        aria-describedby={descriptions || undefined}
        placeholder={placeholder}
        required={required}
        aria-label={hasVisibleLabel ? undefined : ariaLabel}
        aria-labelledby={hasVisibleLabel ? labelId : undefined}
        className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
      />
      {message && (
        <p id={`${inputId}-error`} className="mt-1 text-sm text-red-700 dark:text-red-300">{message}</p>
      )}
    </div>
  );
};

export default InputField;
