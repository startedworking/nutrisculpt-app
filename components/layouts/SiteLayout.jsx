"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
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
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (pathname !== "/expert-connect") clearSnapshotHandoff();
    window.addEventListener("pagehide", clearSnapshotHandoff);
    return () => window.removeEventListener("pagehide", clearSnapshotHandoff);
  }, [pathname]);

  useEffect(() => {
    const saved = localStorage.getItem("darkMode");
    if (saved !== null) {
      setDarkMode(saved === "true");
    }
    setMounted(true);
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((v) => {
      const newValue = !v;
      localStorage.setItem("darkMode", String(newValue));
      return newValue;
    });
  };

  const isHomepage = pathname === "/";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return children;

  return (
    <div className={mounted && darkMode ? "dark" : ""}>
      <div className="min-h-screen bg-gray-100 text-gray-800 transition-colors dark:bg-gray-900 dark:text-gray-200">
        <Header darkMode={mounted && darkMode} toggleDarkMode={toggleDarkMode} />
        <main>{children}{publicContent}</main>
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
