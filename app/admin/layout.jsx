import { EmailAccess } from "./EmailAccess";
import { mailAvailable } from "@/lib/admin-mail.mjs";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }) {
  return <EmailAccess enabled={mailAvailable()}>{children}</EmailAccess>;
}
