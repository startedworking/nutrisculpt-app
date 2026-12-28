import StructuredData from "@/components/StructuredData";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/one-rm",
  "One Rep Max Calculator",
  "Estimate your one-repetition maximum from a lift and rep count. Compare prediction methods and explore training loads at different percentages.",
);

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
