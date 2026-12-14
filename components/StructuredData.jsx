import { BRAND } from "@/constants";
import { FOUNDER, HOME_DESCRIPTION, SITE_URL } from "@/lib/public-metadata";

export default function StructuredData({ calculator }) {
  const entity = calculator
    ? {
        "@type": "WebApplication",
        name: calculator.title,
        description: calculator.description,
        url: calculator.openGraph.url,
        applicationCategory: "HealthApplication",
        applicationSubCategory: "Calculator",
        operatingSystem: "Any",
        isAccessibleForFree: true,
      }
    : {
        "@type": "WebSite",
        name: BRAND,
        description: HOME_DESCRIPTION,
        url: SITE_URL,
        author: { "@type": "Person", name: FOUNDER },
      };

  const data = {
    "@context": "https://schema.org",
    ...entity,
    publisher: { "@type": "Organization", name: BRAND, url: SITE_URL },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}