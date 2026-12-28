import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/expert-connect",
  "Connect to an Expert",
  "Tell Ankit Yadav about your goals and coaching preferences. The introductory call is free for every service. Further coaching and fees are agreed individually.",
);

export default function Layout({ children }) {
  return children;
}
