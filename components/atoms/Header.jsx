"use client";

import { BRAND } from "@/constants";
import {
  faBars,
  faXmark,
  faCalculator,
  faChevronDown,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ENQUIRY_ENTRY_POINTS, enquiryJourneyHref } from "@/lib/enquiry-attribution.mjs";

const calculatorMenuItems = [
  { label: "BMI Calculator", href: "/bmi" },
  { label: "Calorie Calculator", href: "/calories" },
  { label: "Macro Calculator", href: "/macros" },
  { label: "1RM Calculator", href: "/one-rm" },
  { label: "Reference Weight Calculator", href: "/ideal-weight" },
  { label: "Hydration Calculator", href: "/water-intake" },
  { label: "Heart Rate Calculator", href: "/heart-rate" },
];

const mainLinks = [
  { label: "Services", href: "/#services" },
  { label: "Our Approach", href: "/#approach" },
];

const expertHref = enquiryJourneyHref("/expert-connect", { source: ENQUIRY_ENTRY_POINTS.header, back: "/" });
const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300";
const navigationLink = `flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-blue-50 hover:text-blue-800 dark:hover:bg-slate-700 dark:hover:text-blue-200 ${focusClass}`;
const expertClass = `flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 text-center text-sm font-semibold text-white hover:bg-blue-800 ${focusClass}`;

export default function Header({ isHomepage }) {
  const header = useRef(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [calculatorsOpen, setCalculatorsOpen] = useState(false);
  const mobilePanel = useRef(null);
  const mobileTrigger = useRef(null);
  const calculatorDisclosure = useRef(null);
  const calculatorTrigger = useRef(null);
  const calculatorMenu = useRef(null);
  const openAtEnd = useRef(false);
  const [currentSection, setCurrentSection] = useState(null);

  useEffect(() => {
    if (!isHomepage || !window.IntersectionObserver) return;
    const sections = mainLinks.map(({ href }) => document.getElementById(href.slice(2))).filter(Boolean);
    let observer;
    // Watch a single reading line so adjacent sections never both appear active.
    const observeSections = () => {
      observer?.disconnect();
      const top = Math.round(window.innerHeight / 3);
      const bottom = window.innerHeight - top - 1;
      observer = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          const href = `/#${target.id}`;
          setCurrentSection((last) => {
            if (isIntersecting) return href;
            return last === href ? null : last;
          });
        }
      }, { rootMargin: `-${top}px 0px -${bottom}px` });
      sections.forEach((section) => observer.observe(section));
    };
    observeSections();
    window.addEventListener("resize", observeSections);
    return () => {
      window.removeEventListener("resize", observeSections);
      observer.disconnect();
    };
  }, [isHomepage]);

  useLayoutEffect(() => {
    const bar = header.current;
    const root = document.documentElement;
    // Read the actual CSS breakpoint, including when a resize hides the focused link.
    const compact = () => mobileTrigger.current.offsetWidth > 0;
    let wasCompact = compact();
    let lastFocused = null;
    const rememberFocus = (event) => {
      lastFocused = bar.contains(event.target) ? event.target : null;
    };
    const measure = () => {
      if (!bar.isConnected) return;
      root.style.setProperty("--site-header-height", `${bar.offsetHeight}px`);
      if (wasCompact === compact()) return;
      wasCompact = compact();
      setMobileOpen(false);
      setCalculatorsOpen(false);
      if (lastFocused && !lastFocused.getClientRects().length) {
        const trigger = wasCompact ? mobileTrigger : calculatorTrigger;
        trigger.current.focus({ preventScroll: true });
      }
    };
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(bar);
    document.addEventListener("focusin", rememberFocus);
    return () => {
      observer.disconnect();
      document.removeEventListener("focusin", rememberFocus);
      root.style.removeProperty("--site-header-height");
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen && !calculatorsOpen) return;

    const closeNavigation = () => {
      setMobileOpen(false);
      setCalculatorsOpen(false);
    };
    const closeOutside = (event) => {
      if (!calculatorDisclosure.current?.contains(event.target)) setCalculatorsOpen(false);
      if (!mobilePanel.current?.contains(event.target) && !mobileTrigger.current?.contains(event.target)) setMobileOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (calculatorsOpen) {
        setCalculatorsOpen(false);
        calculatorTrigger.current?.focus({ preventScroll: true });
      }
      if (mobileOpen) {
        setMobileOpen(false);
        mobileTrigger.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("hashchange", closeNavigation);
    window.addEventListener("popstate", closeNavigation);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("hashchange", closeNavigation);
      window.removeEventListener("popstate", closeNavigation);
    };
  }, [mobileOpen, calculatorsOpen]);

  useEffect(() => {
    if (calculatorsOpen) {
      const items = calculatorMenu.current.querySelectorAll("a");
      items[openAtEnd.current ? items.length - 1 : 0]?.focus();
    }
  }, [calculatorsOpen]);

  function moveCalculatorFocus(event) {
    const { key } = event;
    if (key === "Tab") {
      // Let the browser continue in either direction from the menu button.
      calculatorTrigger.current.focus({ preventScroll: true });
      setCalculatorsOpen(false);
      return;
    }
    if (key === " ") {
      event.preventDefault();
      event.target.click();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return;
    event.preventDefault();
    const links = Array.from(calculatorMenu.current.querySelectorAll("a"));
    const current = links.indexOf(document.activeElement);
    if (key === "Home") links[0]?.focus();
    else if (key === "End") links.at(-1)?.focus();
    else links[(current + (key === "ArrowDown" ? 1 : links.length - 1)) % links.length]?.focus();
  }

  return (
    <header ref={header} className="sticky top-0 z-50 border-b border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
        <Link href="/" onClick={() => setMobileOpen(false)} className={`flex max-w-full items-center gap-2.5 rounded-md [overflow-wrap:anywhere] ${focusClass}`}>
          <Image src="/logo.jpeg" alt="" width={36} height={36} className="shrink-0 rounded-md" />
          <span className="text-lg font-bold tracking-tight text-slate-950 dark:text-white">{BRAND}</span>
        </Link>

        <div className="ml-auto flex min-w-0 items-center gap-2 lg:gap-3">
          <nav id="desktop-navigation" aria-label="Primary navigation" className="hidden min-w-0 lg:block">
            <ul className="flex flex-wrap items-center justify-end gap-1">
              {mainLinks.map(({ label, href }) => (
                <li key={href}><Link href={href} aria-current={currentSection === href ? "location" : undefined} className={navigationLink}>{label}</Link></li>
              ))}
              <li className="relative" ref={calculatorDisclosure}>
                <button
                  ref={calculatorTrigger}
                  id="calculator-menu"
                  type="button"
                  onClick={() => {
                    openAtEnd.current = false;
                    setCalculatorsOpen((open) => !open);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                      event.preventDefault();
                      openAtEnd.current = event.key === "ArrowUp";
                      setCalculatorsOpen(true);
                    }
                  }}
                  className={`${navigationLink} gap-2`}
                  aria-controls="calculator-links"
                  aria-expanded={calculatorsOpen}
                  aria-haspopup="menu"
                  aria-label="Calculator menu"
                >
                  <FontAwesomeIcon icon={faCalculator} className="h-4 w-4" aria-hidden="true" />
                  Calculators
                  <FontAwesomeIcon icon={faChevronDown} className={`h-3 w-3 ${calculatorsOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                <ul
                  ref={calculatorMenu}
                  id="calculator-links"
                  role="menu"
                  aria-labelledby="calculator-menu"
                  hidden={!calculatorsOpen}
                  onKeyDown={moveCalculatorFocus}
                  className="absolute right-0 top-full mt-2 max-h-[calc(100dvh-var(--site-header-height,4rem)-1rem)] w-60 overflow-y-auto overscroll-contain scroll-py-2 rounded-xl border border-slate-200 bg-white p-2 shadow-lg [overflow-wrap:anywhere] dark:border-slate-700 dark:bg-slate-800"
                >
                  {calculatorMenuItems.map(({ label, href }) => (
                    <li key={href} role="none">
                      <Link href={href} role="menuitem" tabIndex={-1} onClick={() => setCalculatorsOpen(false)} className={navigationLink}>{label}</Link>
                    </li>
                  ))}
                </ul>
              </li>
              <li className="ml-2"><Link href={expertHref} className={expertClass}>Connect to an Expert</Link></li>
            </ul>
          </nav>

          <button
            ref={mobileTrigger}
            type="button"
            className={`grid h-11 w-11 place-items-center rounded-lg border border-slate-200 hover:bg-blue-50 dark:border-slate-700 dark:hover:bg-slate-800 lg:hidden ${focusClass}`}
            onClick={() => setMobileOpen((open) => !open)}
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
          >
            <FontAwesomeIcon icon={mobileOpen ? faXmark : faBars} className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <nav
        ref={mobilePanel}
        id="mobile-navigation"
        aria-label="Mobile navigation"
        hidden={!mobileOpen}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-var(--site-header-height,4rem))] overflow-y-auto overscroll-contain scroll-py-2 border-y border-slate-200 bg-white p-4 shadow-lg [overflow-wrap:break-word] dark:border-slate-700 dark:bg-slate-900 lg:hidden"
      >
        <div className="mx-auto max-w-2xl">
          <ul className="flex flex-wrap gap-1 [&>li]:max-w-full [&>li]:grow [&>li]:basis-[49%]">
            {mainLinks.map(({ label, href }) => (
              <li key={href}><Link href={href} aria-current={currentSection === href ? "location" : undefined} onClick={() => setMobileOpen(false)} className={navigationLink}>{label}</Link></li>
            ))}
          </ul>
          <Link href={expertHref} onClick={() => setMobileOpen(false)} className={`mt-2 ${expertClass}`}>Connect to an Expert</Link>
          <p className="mt-5 px-3 text-sm font-semibold">Calculators</p>
          <ul className="mt-1 flex flex-wrap gap-x-1 [&>li]:max-w-full [&>li]:grow [&>li]:basis-[49%]">
            {calculatorMenuItems.map(({ label, href }) => (
              <li key={href}><Link href={href} onClick={() => setMobileOpen(false)} className={navigationLink}>{label}</Link></li>
            ))}
          </ul>
        </div>
      </nav>
    </header>
  );
}
