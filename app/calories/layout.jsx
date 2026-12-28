import StructuredData from "@/components/StructuredData";
import { metadata } from "./metadata";

export { metadata };

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
