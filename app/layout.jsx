import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { BRAND } from "@/constants";
import SiteLayout from "@/components/layouts/SiteLayout";
import StructuredData from "@/components/StructuredData";
import { FOUNDER, SITE_URL } from "@/lib/public-metadata";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  authors: [{ name: FOUNDER }],
  keywords: [BRAND, FOUNDER, "fitness coaching", "fitness education", "fitness calculators"],
  // Only explicitly identified public pages may opt into indexing.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Set the public palette before the first paint, even while the client bundle loads. */}
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            if (location.pathname.split("/")[1] !== "admin" && localStorage.getItem("darkMode") === "true") {
              document.documentElement.classList.add("dark");
            }
          } catch {}
        ` }} />
        <meta name="theme-color" content="#2563eb" />
        {SITE_URL && process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION && (
          <meta name="google-site-verification" content={process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION} />
        )}
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        suppressHydrationWarning
      >
        <SiteLayout publicContent={<StructuredData />}>
          {children}
        </SiteLayout>
      </body>
    </html>
  );
}
