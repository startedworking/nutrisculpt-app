import { BMI_CATEGORIES } from "@/lib/calculators";
import { bmiCategoryStyles } from "./BMICategories";
import { BMI_GAUGE_MAX, bmiGaugeAngle } from "@/lib/bmi-display.mjs";

const center = { x: 108, y: 94 };
const radius = 68;

function point(value, distance = radius) {
  const angle = bmiGaugeAngle(value);
  return [center.x + distance * Math.cos(angle), center.y - distance * Math.sin(angle)];
}

export default function Gauge({ value, accessibleBmi }) {
  if (!Number.isFinite(value) || value <= 0) return null;

  const marker = point(value, radius - 12);
  const ticks = [...BMI_CATEGORIES.map(({ min }) => min), BMI_GAUGE_MAX];

  return (
    <figure className="mx-auto w-full max-w-[22rem]">
      <svg viewBox="0 0 216 116" className="block w-full" role="img" aria-label={`Adult BMI scale, 0 to ${BMI_GAUGE_MAX}. Current BMI ${accessibleBmi} kilograms per square metre.`}>
        {BMI_CATEGORIES.map(({ min, max, category }) => (
          <path key={category} d={`M ${point(min).join(" ")} A ${radius} ${radius} 0 0 1 ${point(Math.min(max, BMI_GAUGE_MAX)).join(" ")}`}
            className={bmiCategoryStyles[category].band} strokeWidth="10" fill="none" />
        ))}
        {ticks.map((tick) => {
          const [x, y] = point(tick, radius + 14);
          return <text key={tick} x={x} y={tick === 0 || tick === BMI_GAUGE_MAX ? 109 : y + 3}
            textAnchor="middle" className="fill-slate-600 text-[9px] dark:fill-slate-300">{tick}</text>;
        })}
        <line data-bmi-marker x1={center.x} y1={center.y} x2={marker[0]} y2={marker[1]}
          strokeWidth="3" strokeLinecap="round" className="stroke-slate-800 dark:stroke-slate-100" />
        <circle cx={center.x} cy={center.y} r="4" className="fill-slate-800 dark:fill-slate-100" />
      </svg>
      {value > BMI_GAUGE_MAX && <figcaption className="text-center text-xs text-slate-600 dark:text-slate-300">Result exceeds the gauge scale.</figcaption>}
    </figure>
  );
}
