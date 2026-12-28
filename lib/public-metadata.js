import { BRAND } from "@/constants";
import { pageIndexing } from "./public-origin.mjs";

export const SITE_URL = process.env.NUTRISCULPT_PUBLIC_ORIGIN || undefined;
export const FOUNDER = "Ankit Yadav";
export const HOME_DESCRIPTION =
  `Personalised fitness coaching with ${FOUNDER}. Build strength, move with confidence and learn to train independently. Explore online coaching, in-person training in South Mumbai and free fitness calculators.`;

export function publicMetadata(path, name, description) {
  const title = path === "/" ? `${BRAND} | ${name}` : `${name} | ${BRAND}`;
  const { url, alternates, robots } = pageIndexing(SITE_URL, path);
  return {
    title,
    description,
    alternates,
    robots,
    openGraph: {
      title,
      description,
      url,
      siteName: BRAND,
      type: "website",
      locale: "en_US",
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
