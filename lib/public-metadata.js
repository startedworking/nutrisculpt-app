import { BRAND } from "@/constants";

export const SITE_URL = "https://nutrisculpt.vercel.app";
export const FOUNDER = "Ankit Yadav";
export const HOME_DESCRIPTION =
  `Personalised fitness coaching with ${FOUNDER}. Build strength, move with confidence and learn to train independently. Explore online coaching, in-person training in South Mumbai and free fitness calculators.`;

export function publicMetadata(path, name, description) {
  const title = path === "/" ? `${BRAND} | ${name}` : `${name} | ${BRAND}`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: path ? new URL(path, SITE_URL).href : undefined,
      siteName: BRAND,
      type: "website",
      locale: "en_US",
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
