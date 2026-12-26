import { SITE_URL } from "@/lib/public-metadata";
import { robotsPolicy } from "@/lib/public-origin.mjs";

export default function robots() {
  return robotsPolicy(SITE_URL);
}
