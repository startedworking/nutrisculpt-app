import StructuredData from "@/components/StructuredData";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/water-intake",
  "Hydration Calculator",
  "Explore your daily total water intake based on your body weight, including water from food and beverages.",
);

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
