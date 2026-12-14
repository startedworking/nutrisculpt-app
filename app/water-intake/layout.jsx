import StructuredData from "@/components/StructuredData";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/water-intake",
  "Hydration Calculator",
  "Explore daily water references and estimate fluid losses during exercise. Learn how activity and individual circumstances affect hydration needs.",
);

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
