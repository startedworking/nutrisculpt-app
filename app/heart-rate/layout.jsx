import StructuredData from "@/components/StructuredData";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/heart-rate",
  "Heart Rate Zone Calculator",
  "Estimate your maximum heart rate, compare training zones and explore an example aerobic session using your chosen heart rate method.",
);

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
