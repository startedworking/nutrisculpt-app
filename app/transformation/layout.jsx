import { publicMetadata } from "@/lib/public-metadata";

export const metadata = publicMetadata(
  "/transformation",
  "Fitness & Health Snapshot",
  "Bring together your measurements, activity and goals in a personal Snapshot. Explore estimates, their limitations and possible next steps.",
);

export default function Layout({ children }) {
  return children;
}
