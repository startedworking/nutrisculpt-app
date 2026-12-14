"use client";

import Link from "next/link";
import { BRAND, LINKS } from "@/constants";
import { useState, useEffect } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faInstagram, faYoutube } from "@fortawesome/free-brands-svg-icons";
import { ENQUIRY_ENTRY_POINTS, enquiryJourneyHref } from "@/lib/enquiry-attribution.mjs";

const EXPLORE_LINKS = [
  { label: "Home", href: "/" },
  { label: "Services", href: "/#services" },
  { label: "Fitness & Health Snapshot", href: "/transformation" },
  { label: "Calculators", href: "/bmi" },
];

const SOCIAL_LINKS = [
  { label: "Instagram", href: LINKS?.instagram },
  { label: "YouTube", href: LINKS?.youtube },
].filter((link) => Boolean(link.href));

const Footer = () => {
  const [year, setYear] = useState(2024);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <footer className="w-full bg-gray-800 text-gray-200 [overflow-wrap:anywhere] dark:bg-gray-900">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-lg font-bold text-white">{BRAND}</p>
            <p className="mt-1 text-sm font-medium text-blue-300">
              Nourishing Bodies &amp; Sculpting Greatness.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-gray-400">
              Evidence-informed exercise coaching for strength, health-focused
              fitness, movement and independent training.
            </p>
          </div>

          <nav aria-label="Footer explore">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
              Explore
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {EXPLORE_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Footer connect">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
              Connect
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href={enquiryJourneyHref("/expert-connect", { source: ENQUIRY_ENTRY_POINTS.footer, back: "/" })}
                  className="rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Connect to an Expert
                </Link>
              </li>
              <li>
                <a
                  href={`mailto:${LINKS.email}`}
                  className="rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  {LINKS.email}
                </a>
              </li>
            </ul>
            <h3 className="mt-4 text-sm font-semibold uppercase tracking-wider text-gray-400">
              Follow us
            </h3>
            <ul className="mt-2 flex flex-wrap gap-4 text-sm">
              {SOCIAL_LINKS.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.label}
                    className="inline-flex h-11 w-11 items-center justify-center rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    <FontAwesomeIcon
                      icon={link.label === "Instagram" ? faInstagram : faYoutube}
                      className="h-5 w-5"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Footer legal">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white">
              Legal
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href="/privacy-policy"
                  className="rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Privacy Notice
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link
                  href="/disclaimer"
                  className="rounded text-gray-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Health & Fitness Disclaimer
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-10 border-t border-gray-700 pt-6 text-center text-sm text-gray-400">
          <p>
            &copy; {year} {BRAND}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
