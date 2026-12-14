import StructuredData from "@/components/StructuredData";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/macros",
  "Macro Calculator",
  "Explore daily protein, carbohydrate and fat estimates in grams. Use a calorie target or estimate your needs, then compare different distributions.",
);

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
