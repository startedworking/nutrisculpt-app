import { CHART_COLORS, scaleLabel } from "@/lib/calculator-visuals.mjs";
import { round } from "@/lib/calculators.mjs";

const surface = "min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40 sm:p-4";
const track = "relative h-2.5 rounded-full bg-slate-200 dark:bg-slate-700";
const tickText = "text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300";
const position = (value, end) => `${(value / end) * 100}%`;

function Bars({ entries, marker }) {
  return (
    <ul className="space-y-2.5">
      {entries.map(({ id, label, value, width, color }) => (
        <li key={id} className="min-w-0">
          <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-sm leading-snug">
            <span>{label}</span>
            <strong className="tabular-nums [overflow-wrap:anywhere]">{value}</strong>
          </div>
          <div className={track} aria-hidden="true">
            <span data-series={id} className="absolute inset-y-0 left-0 rounded-full"
              style={{ width, backgroundColor: color }} />
            {marker != null && (
              <span data-selection className="absolute -inset-y-0.5 border-l-2 border-dashed border-slate-950 dark:border-white"
                style={{ left: marker }} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Ticks({ axis }) {
  // Five equally spaced ticks. Stagger the quarter labels when a step
  // (25% of this chart) cannot fit a centred label beside an end label.
  return (
    <div aria-hidden="true" className={`mt-1 flex min-h-6 justify-between [container-type:inline-size] ${tickText}`}>
      {axis.ticks.map((tick, index) => (
        <span key={tick} className="flex w-0 flex-col items-center first:items-start last:items-end">
          <span className="h-1 border-l border-slate-400" />
          <span className="whitespace-nowrap"
            style={index % 2 ? { marginTop: "clamp(0px, (8ch - 25cqw) * 100, 1lh)" } : undefined}>
            {scaleLabel(tick)}
          </span>
        </span>
      ))}
    </div>
  );
}

export function EnergyComparison({ visual }) {
  if (!visual) return null;
  const { entries, axis } = visual;
  return (
    <figure data-chart="energy" aria-hidden="true" className={`mt-3 ${surface}`}>
      <figcaption className="mb-2 text-sm font-semibold">Compare daily energy estimates</figcaption>
      <Bars entries={entries.map(({ id, label, value }) => ({
        id, label, value: `${Math.round(value)} kcal/day`, width: position(value, axis.end), color: CHART_COLORS[id],
      }))} />
      <Ticks axis={axis} />
    </figure>
  );
}

export function StrengthLadder({ visual, selectedPercentage, selectedLoad }) {
  if (!visual) return null;
  const { entries, unit } = visual;
  return (
    <figure data-chart="strength" className={`mt-3 ${surface}`}>
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">Illustrative load equivalents</span>
        {selectedLoad != null && (
          <span className="font-medium text-slate-700 dark:text-slate-200 [overflow-wrap:anywhere]">
            Selected {selectedPercentage}% · {selectedLoad} {unit}
          </span>
        )}
      </figcaption>
      <Bars marker={selectedLoad != null ? `${selectedPercentage}%` : null} entries={entries.map(({ percent, load }) => ({
        id: percent, label: `${percent}%`, value: `${load} ${unit}`, width: `${percent}%`, color: CHART_COLORS.strength,
      }))} />
    </figure>
  );
}

export function ReferenceWeightRuler({ visual }) {
  if (!visual) return null;
  const { lower, upper, bmi22, unit, axis } = visual;
  return (
    <figure data-chart="weight" aria-hidden="true" className={`mt-3 ${surface}`}>
      <figcaption className="mb-3 text-sm font-semibold">Weight scale ({unit})</figcaption>
      <div className={track} aria-hidden="true">
        <span data-series="interval" className="absolute inset-y-0 rounded-full" style={{
          left: position(lower, axis.end), width: position(upper - lower, axis.end), backgroundColor: CHART_COLORS.reference,
        }} />
        <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: position(lower, axis.end), backgroundColor: CHART_COLORS.reference }} />
        <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white dark:bg-slate-900"
          style={{ left: position(upper, axis.end), borderColor: CHART_COLORS.reference }} />
        {bmi22 != null && (
          <span data-bmi22 className="absolute -inset-y-1 border-l-2 border-dashed border-slate-950 dark:border-white"
            style={{ left: position(bmi22, axis.end) }} />
        )}
      </div>
      <Ticks axis={axis} />
      <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs leading-relaxed">
        <span>Lower endpoint <strong>{round(lower, 1).toFixed(1)} {unit}</strong></span>
        {bmi22 != null && <span>Dashed marker <strong>BMI 22</strong></span>}
        <span>Upper bound <strong>{round(upper, 1).toFixed(1)} {unit}</strong> (exclusive)</span>
      </div>
    </figure>
  );
}

export function WaterVessel({ visual }) {
  if (!visual) return null;
  const { volume, unit, axis } = visual;
  return (
    <div data-chart="water" aria-hidden="true" className="my-2 flex w-fit max-w-full shrink-0 flex-col gap-2">
      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Volume scale ({unit})</span>
      <div className="flex">
        <div className="relative my-2 min-h-28 w-20 overflow-hidden rounded-b-2xl rounded-t-sm border-2 border-sky-800 bg-sky-50 dark:border-sky-300 dark:bg-sky-950">
          <span data-series="volume" className="absolute inset-x-0 bottom-0" style={{
            height: position(volume, axis.end), backgroundColor: CHART_COLORS.water,
          }} />
          {axis.ticks.slice(1, -1).map((tick) => (
            <span key={tick} className="absolute right-0 w-3 border-t border-sky-800 dark:border-sky-300"
              style={{ bottom: position(tick, axis.end) }} />
          ))}
        </div>
        <div className={`ml-2 flex min-h-32 flex-col-reverse justify-between whitespace-nowrap ${tickText}`}>
          {axis.ticks.map((tick) => <span key={tick}>{scaleLabel(tick)}</span>)}
        </div>
      </div>
    </div>
  );
}

export function HeartRateSpectrum({ visual }) {
  if (!visual) return null;
  const { maximum, bands, axis } = visual;
  return (
    <div data-chart="heart-rate" aria-hidden="true" className={`mb-3 ${surface}`}>
      <div className="mb-3 flex flex-wrap justify-between gap-x-3 text-xs leading-relaxed">
        <span>Heart-rate scale (bpm)</span>
        <strong>Maximum {maximum} bpm</strong>
      </div>
      <div className={track} aria-hidden="true">
        {bands.map(({ id, min, max }) => (
          <span key={id} data-series={id} className="absolute inset-y-0"
            style={{ left: position(min, axis.end), width: position(max - min, axis.end), backgroundColor: CHART_COLORS[id] }}>
            <span className="absolute -inset-y-0.5 left-0 border-l border-current" style={{ color: CHART_COLORS[id] }} />
            <span className="absolute -inset-y-0.5 right-0 border-l border-current" style={{ color: CHART_COLORS[id] }} />
          </span>
        ))}
        <span data-maximum className="absolute -inset-y-1 border-l-2 border-slate-950 dark:border-white"
          style={{ left: position(maximum, axis.end) }} />
      </div>
      <Ticks axis={axis} />
    </div>
  );
}
