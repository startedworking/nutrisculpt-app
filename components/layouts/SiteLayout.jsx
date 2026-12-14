"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect, useLayoutEffect } from "react";
import Header from "@/components/atoms/Header";
import Footer from "@/components/atoms/Footer";
import { clearSnapshotHandoff } from "@/lib/snapshot-attachment-handoff";

const LEGAL_LINKS = [
  { label: "Privacy Notice", href: "/privacy-policy" },
  { label: "Terms of Use", href: "/terms" },
  { label: "Health & Fitness Disclaimer", href: "/disclaimer" },
];

const SiteLayout = ({ children, publicContent }) => {
  const [darkMode, setDarkMode] = useState(false);
  const pathname = usePathname();
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    if (pathname !== "/expert-connect") clearSnapshotHandoff();
    window.addEventListener("pagehide", clearSnapshotHandoff);
    return () => window.removeEventListener("pagehide", clearSnapshotHandoff);
  }, [pathname]);

  useLayoutEffect(() => {
    // Admin manages its own theme. Keep the public toggle in sync on client navigation.
    const root = document.documentElement;
    let dark = root.classList.contains("dark");
    try {
      if (!isAdmin) dark = localStorage.getItem("darkMode") === "true";
    } catch {
      // A blocked storage API should leave the current palette usable.
    }
    root.classList.toggle("dark", !isAdmin && dark);
    setDarkMode(!isAdmin && dark);
  }, [isAdmin]);

  const toggleDarkMode = () => {
    const dark = document.documentElement.classList.toggle("dark");
    setDarkMode(dark);
    try {
      localStorage.setItem("darkMode", String(dark));
    } catch {
      // The choice still applies for this visit.
    }
  };

  const isHomepage = pathname === "/";
  if (isAdmin) return children;

  return (
    <div>
      <div className="min-h-screen bg-gray-100 text-gray-800 transition-colors dark:bg-gray-900 dark:text-gray-200">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:inset-x-3 focus:top-3 focus:z-[60] focus:w-fit focus:max-w-[calc(100%-1.5rem)] focus:rounded-lg focus:bg-blue-800 focus:px-4 focus:py-3 focus:font-semibold focus:text-white focus:underline focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-blue-800 dark:focus:bg-blue-200 dark:focus:text-slate-950 dark:focus:outline-blue-200"
        >
          Skip to main content
        </a>
        <Header key={pathname} darkMode={darkMode} toggleDarkMode={toggleDarkMode} />
        <main id="main-content" tabIndex={-1} className={isHomepage ? "[overflow-wrap:anywhere]" : undefined}>
          {children}
          {publicContent}
        </main>
        {isHomepage ? (
          <Footer />
        ) : (
          <footer className="w-full bg-gray-800 text-gray-200 dark:bg-gray-900">
            <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
              <nav aria-label="Footer legal" className="flex flex-wrap justify-center gap-6 text-sm">
                {LEGAL_LINKS.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    className="rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};

export default SiteLayout;
