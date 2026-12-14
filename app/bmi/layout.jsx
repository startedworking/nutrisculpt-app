import StructuredData from "@/components/StructuredData";
import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/bmi",
  "BMI Calculator",
  "Check your body mass index (BMI) and adult screening category. See how height and weight affect the result and what BMI cannot tell you.",
);

export default function CalculatorLayout({ children }) {
  return (
    <>
      {children}
      <StructuredData calculator={metadata} />
    </>
  );
}
