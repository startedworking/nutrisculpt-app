"use client";

import React, { forwardRef, useState, useEffect } from "react";
import { useReducedMotion } from "framer-motion";
import Image from "next/image";
import CircularProgress from "./CircularProgress";
import { BMI_CATEGORIES, classifyBMI } from "@/lib/calculators";

const CALCULATOR_CONFIGS = {
  bmi: {
    icon: "⚖️",
    label: "BMI",
    color: "#00F5A0",
    unit: null,
    ringLabel: "BMI",
  },
  calorie: {
    icon: "🔥",
    label: "CALORIE ESTIMATE",
    color: "#FF6B35",
    unit: "kcal/day",
    ringLabel: "Estimate",
  },
  eer: {
    icon: "🔥",
    label: "EER",
    color: "#FF6B35",
    unit: "kcal/day",
    ringLabel: "Estimate",
  },
  rmr: {
    icon: "🔥",
    label: "RMR",
    color: "#FF6B35",
    unit: "kcal/day",
    ringLabel: "Estimate",
  },
  macro: {
    icon: "🥗",
    label: "MACROS",
    color: "#00D9FF",
    unit: "g",
    ringLabel: "Split",
  },
  water: {
    icon: "💧",
    label: "TOTAL WATER REFERENCE",
    color: "#00D9FF",
    unit: "L/day",
    ringLabel: "Reference",
  },
  heart: {
    icon: "❤️",
    label: "HRMAX ESTIMATE",
    color: "#EF4444",
    unit: "bpm",
    ringLabel: "Estimate",
  },
  idealWeight: {
    icon: "🎯",
    label: "REFERENCE WEIGHT",
    color: "#8B5CF6",
    unit: "kg",
    ringLabel: "Reference",
  },
  oneRm: {
    icon: "💪",
    label: "1RM",
    color: "#F59E0B",
    unit: null,
    ringLabel: "1RM Est.",
  },
};

const bmiColors = {
  underweight: "#3B82F6",
  normal: "#00F5A0",
  overweight: "#F59E0B",
  obesity: "#EF4444",
};

const getColorByType = (type, value, label) => {
  // BMI is the only type with established categorical thresholds; it keeps
  // value-dependent coloring. All other types use their configured base color
  // so no fabricated "good/bad/safe/unsafe" health status is implied by the
  // numerical value alone.
  if (type === "bmi") {
    const displayedCategory = BMI_CATEGORIES.find((category) => category.label === label);
    return bmiColors[(displayedCategory ?? classifyBMI(parseFloat(value), true)).category] || CALCULATOR_CONFIGS.bmi.color;
  }
  return CALCULATOR_CONFIGS[type]?.color || "#00F5A0";
};

/**
 * Returns a genuine percentage only when one is explicitly supplied.
 *
 * The previous implementation derived a percentage by dividing the result by
 * an arbitrary per-type maximum (e.g. BMI / 40). That value had no scientific
 * meaning and implied a health or progress score. Cards now render a
 * decorative ring with a descriptive centre label instead, so no percentage is
 * fabricated. Pass `progress` (0-100) to opt back into a real percentage.
 */
const getRingProgress = (explicitProgress) => {
  if (typeof explicitProgress !== "number" || !isFinite(explicitProgress)) {
    return null;
  }
  return Math.max(0, Math.min(100, explicitProgress));
};

const ResultCard = forwardRef(
  (
    {
      type = "bmi",
      value,
      category,
      subtitle,
      details = null,
      label = null,
      aspectRatio = "square",
      className = "",
      unit = null,
      progress: progressValue = null,
      ...props
    },
    ref
  ) => {
    const config = CALCULATOR_CONFIGS[type] || CALCULATOR_CONFIGS.bmi;
    const headerLabel = label || config.label;
    const ringProgress = getRingProgress(progressValue);
    const currentColor = getColorByType(type, value, category);
    const [animatedProgress, setAnimatedProgress] = useState(0);
    const reduceMotion = useReducedMotion();
    const targetProgress = ringProgress ?? 100;
    const displayUnit = unit || config.unit;

    useEffect(() => {
      if (reduceMotion) return;
      const timer = setTimeout(() => setAnimatedProgress(targetProgress), 300);
      return () => clearTimeout(timer);
    }, [reduceMotion, targetProgress]);

    return (
      <div
        ref={ref}
        data-shareable-card
        className={`relative w-full sm:w-80 h-80 ${className}`}
        style={{
          backgroundColor: "#0f172a",
          border: "1px solid #374151",
          borderRadius: "20px",
        }}
        {...props}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 h-16">
          <div className="flex items-center space-x-2">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: currentColor }}
            >
              <Image
                src="/logo.jpeg"
                alt="NutriSculpt Logo"
                width={14}
                height={14}
                className="rounded object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">NutriSculpt</p>
              <p className="text-xs text-gray-400 truncate">{headerLabel}</p>
            </div>
          </div>

          <div
            className="px-2 py-1 rounded-lg text-sm flex-shrink-0"
            style={{
              background: `${currentColor}20`,
              border: `1px solid ${currentColor}`,
            }}
          >
            {config.icon}
          </div>
        </div>

        {/* Main content */}
        <div className="flex flex-col items-center justify-center px-4 h-48">
          {/* Value */}
          <div className="text-center mb-3">
            <div
              className={`${
                type === "macro" ? "text-xl" : "text-3xl"
              } font-black leading-none`}
              style={{ color: currentColor }}
            >
              {value}
            </div>
            {displayUnit && (
              <div
                className="text-xs font-medium mt-1"
                style={{ color: currentColor }}
              >
                {displayUnit}
              </div>
            )}
          </div>

          {/* Circular indicator (decorative unless a real percentage is given) */}
          <div className="mb-3">
            <CircularProgress
              percentage={reduceMotion ? targetProgress : animatedProgress}
              label={ringProgress === null ? config.ringLabel || null : null}
              size={50}
              strokeWidth={5}
              color={currentColor}
              decorative={ringProgress === null}
            />
          </div>

          {/* Category */}
          {category && (
            <div
              className="px-3 py-1 rounded-lg text-xs font-bold text-white text-center mb-2 max-w-full"
              style={{ background: currentColor }}
            >
              <div className="truncate">{category}</div>
            </div>
          )}

          {/* Subtitle */}
          {subtitle && (
            <div
              className="px-2 py-1 rounded text-xs text-center text-slate-300 max-w-full"
              style={{
                background: `${currentColor}10`,
                border: `1px solid ${currentColor}30`,
              }}
            >
              <div className="truncate">{subtitle}</div>
            </div>
          )}

          {/* Supporting details (compact, non-truncating) */}
          {Array.isArray(details) && details.length > 0 && (
            <div className="mt-1 w-full px-2 text-center">
              {details.map((detail) => (
                <div
                  key={detail.label}
                  className="text-[11px] leading-tight text-slate-300"
                >
                  <span className="text-slate-400">{detail.label}:</span>{" "}
                  {detail.value}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="absolute bottom-0 left-0 right-0 h-16 flex items-center justify-center px-4">
          <div className="text-xs font-bold text-center" style={{ color: currentColor }}>
            NOURISHING BODIES &amp; SCULPTING GREATNESS
          </div>
        </div>
      </div>
    );
  }
);

ResultCard.displayName = "ResultCard";

export default ResultCard;
