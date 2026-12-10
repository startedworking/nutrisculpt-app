import { BMI_CATEGORIES } from "@/lib/calculators";

export const bmiCategoryStyles = {
  underweight: { band: "stroke-blue-500", text: "text-blue-800 dark:text-blue-200", surface: "bg-blue-50 dark:bg-blue-950/40" },
  normal: { band: "stroke-emerald-500", text: "text-emerald-800 dark:text-emerald-300", surface: "bg-emerald-50 dark:bg-emerald-950/40" },
  overweight: { band: "stroke-amber-500", text: "text-amber-800 dark:text-amber-300", surface: "bg-amber-50 dark:bg-amber-950/40" },
  obesity: { band: "stroke-rose-600", text: "text-rose-800 dark:text-rose-300", surface: "bg-rose-50 dark:bg-rose-950/40" },
};

export default function BMICategories() {
  return (
    <dl className="space-y-2">
      {BMI_CATEGORIES.map(({ label, min, max, category }) => {
        const { surface, text } = bmiCategoryStyles[category];
        let range = `${min} to under ${max}`;
        if (min === 0) range = `Under ${max}`;
        if (!Number.isFinite(max)) range = `${min} and above`;

        return (
          <div key={category} className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg p-3 text-sm ${surface}`}>
            <dt className="font-medium">{label}</dt>
            <dd className={`font-semibold tabular-nums ${text}`}>{range}</dd>
          </div>
        );
      })}
    </dl>
  );
}
