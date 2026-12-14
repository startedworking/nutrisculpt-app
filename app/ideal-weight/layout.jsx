import StructuredData from "@/components/StructuredData";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/ideal-weight",
  "Reference Weight Calculator",
  "Explore adult weight-for-height reference ranges and compare estimates from different methods. Learn what these ranges can and cannot tell you.",
);

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
