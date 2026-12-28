import { SERVICE_CATEGORIES } from "@/constants/services";
import { SITE_URL } from "@/lib/public-metadata";
import { sitemapEntries } from "@/lib/public-origin.mjs";

export default function sitemap() {
  return sitemapEntries(SITE_URL, SERVICE_CATEGORIES.map(category => category.slug));
}
