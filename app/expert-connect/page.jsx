"use client";

import FormErrors, { focusFormTarget } from "@/components/atoms/FormErrors";
import ReadableSelect from "@/components/atoms/ReadableSelect";
import React, { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FIRST_CALL_MESSAGE } from "@/constants/coaching";
import { isSafeBackHref } from "@/lib/back-link-security";
import { ENQUIRY_ENTRY_POINTS, enquiryJourneyHref, enquirySourceFromLink } from "@/lib/enquiry-attribution.mjs";
import { DISCOVERY_SOURCE_OPTIONS, normalizeDiscoverySource } from "@/lib/enquiry-discovery.mjs";
import { clientTimeZoneChoices, normalizeClientTimeZone } from "@/lib/enquiry-time-zone.mjs";
import SnapshotAttachmentSummary from "@/components/SnapshotAttachmentSummary";
import { describeSnapshotAttachment, SNAPSHOT_ATTACHMENT_WARNING } from "@/lib/snapshot-attachment.mjs";
import { clearSnapshotHandoff, fetchSnapshotAttachmentAvailability, takeSnapshotHandoff, useSnapshotAttachmentAvailability } from "@/lib/snapshot-attachment-handoff";
import {
  ENQUIRY_CATEGORY_ALLOWLIST,
  ENQUIRY_SERVICE_OPTIONS,
  GOAL_ALLOWLIST,
  GOAL_LABELS,
} from "@/constants/services";

const AGE_GROUPS = [
  "Under 18",
  "18–29",
  "30–44",
  "45–59",
  "60+",
  "Prefer not to say",
];

const COACHING_OPTIONS = [
  "In-person 1:1 coaching",
  "Online coaching",
  "Individualized workout plan",
  "Fitness assessment / consultation",
  "Not sure — I'd like guidance",
];

const COUNTRY_CODES = [
  { value: "+1", label: "+1 (US/Canada)" },
  { value: "+44", label: "+44 (UK)" },
  { value: "+91", label: "+91 (India)" },
  { value: "+61", label: "+61 (Australia)" },
  { value: "+971", label: "+971 (UAE)" },
  { value: "+65", label: "+65 (Singapore)" },
  { value: "+27", label: "+27 (South Africa)" },
  { value: "+234", label: "+234 (Nigeria)" },
  { value: "+254", label: "+254 (Kenya)" },
  { value: "+86", label: "+86 (China)" },
  { value: "+81", label: "+81 (Japan)" },
  { value: "+49", label: "+49 (Germany)" },
  { value: "+33", label: "+33 (France)" },
  { value: "+55", label: "+55 (Brazil)" },
  { value: "+52", label: "+52 (Mexico)" },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9][0-9\s()-]{5,20}$/;

const ENQUIRY_FIELDS = [
  ["fullName", "fullName", "Full name"],
  ["contact", "email", "Email address or phone number"],
  ["email", "email", "Email address"],
  ["countryCode", "countryCode", "Country calling code"],
  ["phoneNumber", "phoneNumber", "Phone number"],
  ["selectedServiceCategory", "selectedServiceCategory", "Service category"],
  ["primaryGoal", "primaryGoal", "Your goal"],
  ["clientTimeZone", "clientTimeZone", "Time zone"],
  ["ageGroup", "ageGroup", "Age group"],
  ["under18Guardian", "under18Guardian", "Parent or guardian confirmation"],
  ["privacyConsent", "privacyConsent", "Permission to respond"],
  ["snapshotAttachment", "snapshotAttachment", "Permission to share Snapshot results"],
];

const UNCONFIRMED = "We couldn't confirm whether your enquiry was received. Your details are still here, so you can try again.";
const SERVER_FIELDS = {
  "Full name is required.": "fullName",
  "Please provide at least one contact method: email or phone number.": "contact",
  "Please enter a valid email address.": "email",
  "Please select a valid country code.": "countryCode",
  "Please enter a valid phone number.": "phoneNumber",
  "Please tell us what you would like to achieve.": "primaryGoal",
  "Primary goal must be 500 characters or fewer.": "primaryGoal",
  "Choose a valid time zone or leave the field blank.": "clientTimeZone",
  "Choose an age group or leave it blank.": "ageGroup",
  "Please confirm that a parent or guardian is submitting this enquiry and using their contact information.": "under18Guardian",
  "Please confirm we may use your details to respond to your enquiry.": "privacyConsent",
};

function timeZoneLabel(zone) {
  return zone.replaceAll("_", " ").replaceAll("/", " / ");
}

function ExpertConnectForm() {
  const searchParams = useSearchParams();
  const rawBackHref = searchParams.get("back");
  const backHref = isSafeBackHref(rawBackHref) ? rawBackHref : "/#services";
  const rawCategory = searchParams.get("category") || "";
  const rawGoal = searchParams.get("goal") || "";
  const rawServiceReturnTo = searchParams.get("serviceReturnTo") || "";
  const serviceReturnTo = isSafeBackHref(rawServiceReturnTo)
    ? rawServiceReturnTo
    : "";

  const initialCategory = ENQUIRY_CATEGORY_ALLOWLIST.has(rawCategory)
    ? rawCategory
    : "not-sure";
  const initialGoal = GOAL_ALLOWLIST.has(rawGoal) ? rawGoal : "";
  const source = enquirySourceFromLink(searchParams.getAll("source"), ENQUIRY_ENTRY_POINTS.direct);
  const backToService = backHref.startsWith("/services/category/");
  const backTarget = enquiryJourneyHref(backHref, {
    source: backToService || backHref === "/transformation" ? source : undefined,
    serviceReturnTo: backToService ? serviceReturnTo : undefined,
  });

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    countryCode: "+91",
    phoneNumber: "",
    selectedServiceCategory: initialCategory,
    primaryGoal: "",
    primaryGoalCategory: initialGoal,
    coachingPreference: "",
    ageGroup: "",
    city: "",
    clientTimeZone: "",
    discoverySource: "",
    under18Guardian: false,
    privacyConsent: false,
    website: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (submitted) focusFormTarget("enquiry-success");
    if (error) {
      document.getElementById("enquiry-send")?.focus({ preventScroll: true });
      document.getElementById("enquiry-failure")?.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [submitted, error]);
  const [timeZoneOptions, setTimeZoneOptions] = useState(null);
  const [deviceTimeZone, setDeviceTimeZone] = useState(null);
  const fromSnapshot = rawBackHref === "/transformation";
  const attachmentsEnabled = useSnapshotAttachmentAvailability(fromSnapshot);
  const [candidate, setCandidate] = useState(null);
  const [includeSnapshot, setIncludeSnapshot] = useState(false);
  const [selectedSections, setSelectedSections] = useState([]);
  const [retentionAcknowledged, setRetentionAcknowledged] = useState(false);
  const canOfferAttachment = attachmentsEnabled === true && candidate && form.ageGroup !== "Under 18";
  const selectedAttachment = canOfferAttachment && includeSnapshot && selectedSections.length ? {
    ...candidate,
    version: 1,
    sections: Object.fromEntries(Object.entries(candidate.sections).filter(([id]) => selectedSections.includes(id))),
  } : null;

  useEffect(() => {
    const suggestion = normalizeClientTimeZone(new Intl.DateTimeFormat().resolvedOptions().timeZone);
    const zones = clientTimeZoneChoices();
    setDeviceTimeZone(suggestion);
    setTimeZoneOptions(zones && suggestion && !zones.includes(suggestion) ? [suggestion, ...zones] : zones);
  }, []);

  useEffect(() => {
    const offered = takeSnapshotHandoff();
    if (offered && fromSnapshot) setCandidate(offered);
    const clearOnPageHide = () => {
      setCandidate(null);
      setFieldErrors((prev) => prev.snapshotAttachment ? { ...prev, snapshotAttachment: "" } : prev);
      setIncludeSnapshot(false);
      setSelectedSections([]);
      setRetentionAcknowledged(false);
    };
    const clearOnRestore = (event) => {
      if (event.persisted) clearOnPageHide();
    };
    window.addEventListener("pagehide", clearOnPageHide);
    window.addEventListener("pageshow", clearOnRestore);
    return () => {
      window.removeEventListener("pagehide", clearOnPageHide);
      window.removeEventListener("pageshow", clearOnRestore);
    };
  }, [fromSnapshot]);

  const removeSnapshot = () => {
    clearSnapshotHandoff();
    setCandidate(null);
    setFieldErrors((prev) => prev.snapshotAttachment ? { ...prev, snapshotAttachment: "" } : prev);
    setIncludeSnapshot(false);
    setSelectedSections([]);
    setRetentionAcknowledged(false);
  };

  const idempotencyKeyRef = useRef(null);
  const submissionInFlight = useRef(false);

  const showCity = form.coachingPreference === "In-person 1:1 coaching";
  const showUnder18Notice = form.ageGroup === "Under 18";
  const discoverySource = normalizeDiscoverySource(form.discoverySource);

  const showErrors = (errors) => {
    setFieldErrors(errors);
    setAttempt((count) => count + 1);
  };

  const fieldProps = (name, help) => {
    const contact = (name === "email" || name === "phoneNumber") && fieldErrors.contact;
    const errorId = contact ? "contact-error" : fieldErrors[name] && name + "-error";
    return {
      "aria-invalid": errorId ? true : undefined,
      "aria-describedby": [help, errorId].filter(Boolean).join(" ") || undefined,
    };
  };

  const changeField = (name, value) => {
    const next = { ...form, [name]: value };
    if (name === "ageGroup" && value !== "Under 18") next.under18Guardian = false;
    setForm(next);
    if (Object.keys(fieldErrors).length) {
      const current = validate(next, normalizeClientTimeZone(next.clientTimeZone));
      setFieldErrors((previous) => {
        const updated = { ...previous };
        for (const key of Object.keys(previous)) {
          if (key === name || (key === "contact" && ["email", "phoneNumber"].includes(name)) ||
              (key === "under18Guardian" && name === "ageGroup")) {
            if (current[key]) updated[key] = current[key];
            else delete updated[key];
          }
        }
        return updated;
      });
    }
    setError("");
    if (name === "ageGroup" && value === "Under 18") removeSnapshot();
  };

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    changeField(name, type === "checkbox" ? checked : value);
  };

  const validate = (form, clientTimeZone) => {
    const errors = {};
    if (!form.fullName.trim()) errors.fullName = "Full name is required.";

    const hasEmail = !!form.email.trim();
    const hasPhone = !!form.phoneNumber.trim();
    if (!hasEmail && !hasPhone) {
      errors.contact =
        "Please provide at least one contact method: email or phone number.";
    }
    if (hasEmail && !EMAIL_RE.test(form.email.trim())) {
      errors.email = "Enter an email address with a name, @ and a domain, such as name@example.com.";
    }
    if (hasPhone && !PHONE_RE.test(form.phoneNumber.trim())) {
      errors.phoneNumber = "Start with a digit and use 6–21 characters. Use only digits, spaces, parentheses or hyphens.";
    }

    if (!form.selectedServiceCategory) {
      errors.selectedServiceCategory = "Please select a service category.";
    }

    const goal = form.primaryGoal.trim();
    if (!goal) errors.primaryGoal = "Please tell us what you would like to achieve.";
    if (goal.length > 500) errors.primaryGoal = "Primary goal must be 500 characters or fewer.";
    if (form.clientTimeZone.trim() && !clientTimeZone) {
      errors.clientTimeZone = "Choose a named time zone, such as Asia/Kolkata, or leave it blank.";
    }

    if (form.ageGroup === "Under 18" && !form.under18Guardian) {
      errors.under18Guardian =
        "Please confirm that a parent or guardian is submitting this enquiry and using their contact information.";
    }
    if (!form.privacyConsent) {
      errors.privacyConsent = "Please confirm we may use your details to respond to your enquiry.";
    }
    if (selectedAttachment && !retentionAcknowledged) {
      errors.snapshotAttachment = "Confirm permission to share these results, or clear your selection to submit without it.";
    }

    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submissionInFlight.current) return;
    setError("");
    const clientTimeZone = normalizeClientTimeZone(form.clientTimeZone);
    const errors = validate(form, clientTimeZone);
    if (Object.keys(errors).length) {
      showErrors(errors);
      return;
    }
    setFieldErrors({});

    submissionInFlight.current = true;
    setLoading(true);
    try {
      if (selectedAttachment && !(await fetchSnapshotAttachmentAvailability())) {
        removeSnapshot();
        setError("Snapshot sharing is currently unavailable. You can send the enquiry without the attachment.");
        return;
      }
      // Keep the key through errors that may occur after the server saves the enquiry.
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = window.crypto.randomUUID?.() ??
          Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
      }
      const payload = {
        idempotencyKey: idempotencyKeyRef.current,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        countryCode: form.phoneNumber.trim() ? form.countryCode : "",
        phoneNumber: form.phoneNumber.trim(),
        selectedServiceCategory: form.selectedServiceCategory,
        primaryGoal: form.primaryGoal.trim(),
        primaryGoalCategory: form.primaryGoalCategory,
        coachingPreference: form.coachingPreference,
        ageGroup: form.ageGroup,
      ...(form.ageGroup === "Under 18" && { under18Guardian: form.under18Guardian }),
        city: showCity ? form.city.trim() : "",
        ...(clientTimeZone && { clientTimeZone }),
        ...(discoverySource && { discoverySource }),
        source,
        privacyConsent: form.privacyConsent,
        website: form.website,
        ...(selectedAttachment && retentionAcknowledged && {
          snapshotAttachment: { ...selectedAttachment, acknowledged: true },
        }),
      };

      const response = await fetch("/api/expert-connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        // A conflict confirms the key is already bound to a different enquiry.
        if (response.status === 409) {
          idempotencyKeyRef.current = null;
          setError("The details changed between attempts. Send again only if you want to make a separate enquiry.");
        } else if (response.status === 429) {
          setError("Please wait a little before trying again. Your details are still here.");
        } else if (response.status === 400 && Object.hasOwn(SERVER_FIELDS, data?.error)) {
          showErrors({ [SERVER_FIELDS[data.error]]: data.error });
        } else if (response.status === 400 || response.status === 413) {
          setError(selectedAttachment
            ? "Review your Snapshot selection or remove it, then try again."
            : "Please check the details in your enquiry and try again.");
        } else if (response.status === 503) {
          setError(typeof data?.error === "string" && data.error.trim()
            ? data.error
            : "Enquiries are temporarily unavailable. Please try again later.");
        } else {
          setError(UNCONFIRMED);
        }
        return;
      }

      setSubmitted(true);
      removeSnapshot();
      idempotencyKeyRef.current = null;
      setForm((prev) => ({
        ...prev,
        fullName: "",
        email: "",
        phoneNumber: "",
        primaryGoal: "",
        coachingPreference: "",
        ageGroup: "",
        city: "",
        clientTimeZone: "",
        discoverySource: "",
        under18Guardian: false,
        privacyConsent: false,
        website: "",
      }));
    } catch {
      setError(UNCONFIRMED);
    } finally {
      submissionInFlight.current = false;
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-gray-600 dark:bg-gray-900 dark:text-white dark:focus:border-blue-400 dark:focus:ring-blue-900";
  const labelClass = "mb-1 block text-sm font-medium text-gray-800 dark:text-gray-200";
  const errorClass = "mt-1 text-sm text-red-700 dark:text-red-300";
  const timeZoneField = {
    id: "clientTimeZone",
    name: "clientTimeZone",
    value: form.clientTimeZone,
    onChange: handleChange,
    className: inputClass,
    ...fieldProps("clientTimeZone", "client-time-zone-help"),
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-10 dark:bg-gray-900">
        <div className="mx-auto max-w-2xl rounded-xl border border-gray-200 bg-white p-8 shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <h1 id="enquiry-success" tabIndex={-1} className="text-3xl font-bold text-gray-900 dark:text-white">
            Your enquiry has been received.
          </h1>
          <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-5 dark:border-green-800 dark:bg-green-900/20">
            <p className="font-medium text-green-800 dark:text-green-300">
              Thank you for reaching out. I’m looking forward to learning more about you and what you’d like to achieve.
            </p>
          </div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/#services"
              className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700"
            >
              Back to Services
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-lg border border-gray-300 px-6 py-3 font-semibold text-gray-800 transition hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Back to Homepage
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10 dark:bg-gray-900">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6">
          <Link
            href={backTarget}
            onNavigate={removeSnapshot}
            className="text-blue-600 hover:underline dark:text-blue-400"
          >
            ← Back
          </Link>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Let&apos;s Talk About Your Goals
          </h1>
          <p className="mt-3 text-gray-600 dark:text-gray-300">
            Tell us a little about yourself and what you&apos;re working toward. We&apos;ll use this information to understand how NutriSculpt may be able to help.
          </p>

          <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">An asterisk (*) marks a required field. You’ll also need to provide an email address or phone number.</p>
          <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">
            Enquiring for someone under 18? A parent or lawful guardian must submit the form
            with their own name and contact details. Please choose “Under 18” for the young person.
          </p>
          <p className="sr-only" role="status">{loading ? "Sending your enquiry…" : ""}</p>
          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <FormErrors id="enquiry-errors" attempt={attempt} errors={fieldErrors} fields={ENQUIRY_FIELDS} />
            <fieldset className="min-w-0 space-y-5" disabled={loading} aria-label="Enquiry details">
            <div className="hidden" aria-hidden="true">
              <label htmlFor="website">Website</label>
              <input id="website" name="website" value={form.website} onChange={handleChange} tabIndex={-1} autoComplete="new-password" />
            </div>

            <div>
              <label htmlFor="fullName" className={labelClass}>Full Name <span className="text-red-700 dark:text-red-300">*</span></label>
              <input id="fullName" name="fullName" {...fieldProps("fullName")} value={form.fullName} onChange={handleChange} className={inputClass} required autoComplete="name" />
              {fieldErrors.fullName && <p id="fullName-error" className={errorClass}>{fieldErrors.fullName}</p>}
            </div>

            <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12em),1fr))]">
              <div>
                <label htmlFor="email" className={labelClass}>Email address</label>
                <input id="email" type="email" name="email" {...fieldProps("email", "contact-help")} value={form.email} onChange={handleChange} className={inputClass} autoComplete="email" />
                {fieldErrors.email && <p id="email-error" className={errorClass}>{fieldErrors.email}</p>}
                {fieldErrors.contact && <p id="contact-error" className={errorClass}>{fieldErrors.contact}</p>}
              </div>
              <div>
                <label htmlFor="countryCode" className={labelClass}>Country code</label>
                <ReadableSelect id="countryCode" name="countryCode" autoComplete="tel-country-code" {...fieldProps("countryCode")} value={form.countryCode} onChange={handleChange} className={inputClass}>
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </ReadableSelect>
                {fieldErrors.countryCode && <p id="countryCode-error" className={errorClass}>{fieldErrors.countryCode}</p>}
              </div>
              <div>
                <label htmlFor="phoneNumber" className={labelClass}>Phone number</label>
                <input id="phoneNumber" type="tel" name="phoneNumber" {...fieldProps("phoneNumber", "contact-help")} value={form.phoneNumber} onChange={handleChange} className={inputClass} autoComplete="tel-national" />
                {fieldErrors.phoneNumber && <p id="phoneNumber-error" className={errorClass}>{fieldErrors.phoneNumber}</p>}
              </div>
            </div>
            <p id="contact-help" className="text-sm text-gray-600 dark:text-gray-300">Use an email address or a phone number. For phone, choose the country code and enter the number without it.</p>

            <div>
              <label htmlFor="selectedServiceCategory" className={labelClass}>Interested Service Category <span className="text-red-700 dark:text-red-300">*</span></label>
              <ReadableSelect summaryId="selected-service-summary" id="selectedServiceCategory" name="selectedServiceCategory" {...fieldProps("selectedServiceCategory")} value={form.selectedServiceCategory} onChange={handleChange} className={inputClass} required>
                {ENQUIRY_SERVICE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </ReadableSelect>
              {fieldErrors.selectedServiceCategory && <p id="selectedServiceCategory-error" className={errorClass}>{fieldErrors.selectedServiceCategory}</p>}
            </div>

            {/* Goal context from transformation page */}
            {form.primaryGoalCategory && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm dark:border-blue-800 dark:bg-blue-900/20">
                <p className="font-medium text-blue-900 dark:text-blue-200">Your selected goal:</p>
                <p className="text-blue-800 dark:text-blue-300">{GOAL_LABELS[form.primaryGoalCategory]}</p>
                <p className="mt-1 text-xs text-blue-700 dark:text-blue-400">This context helps us understand your needs. You can still describe your specific goal in detail below.</p>
              </div>
            )}

            <div>
              <label htmlFor="primaryGoal" className={labelClass}>What would you like to achieve? <span className="text-red-700 dark:text-red-300">*</span></label>
              <p id="primary-goal-help" className="mb-2 break-words text-sm text-gray-700 dark:text-gray-300">
                Write one or two sentences about what you want to improve, achieve or learn. You might want to build strength, move more easily, work toward a pull-up or learn which exercises suit your goals.
              </p>
              <textarea
                id="primaryGoal"
                name="primaryGoal"
                value={form.primaryGoal}
                onChange={handleChange}
                className={inputClass}
                rows={4}
                maxLength={500}
                required
                {...fieldProps("primaryGoal", "primary-goal-help")}
              />
              {fieldErrors.primaryGoal && <p id="primaryGoal-error" className={errorClass}>{fieldErrors.primaryGoal}</p>}
              <p className="mt-1 text-right text-sm text-gray-500 dark:text-gray-400">{form.primaryGoal.length}/500</p>
            </div>

            <div>
              <label htmlFor="coachingPreference" className={labelClass}>How would you prefer to work with us? (optional)</label>
              <ReadableSelect id="coachingPreference" name="coachingPreference" value={form.coachingPreference} onChange={handleChange} className={inputClass}>
                <option value="">Select an option (optional)</option>
                {COACHING_OPTIONS.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </ReadableSelect>
            </div>

            {showCity && (
              <div>
                <label htmlFor="city" className={labelClass}>Which city are you based in? (optional)</label>
                <input id="city" name="city" value={form.city} onChange={handleChange} className={inputClass} autoComplete="address-level2" />
              </div>
            )}

            <div>
              <label htmlFor="clientTimeZone" className={labelClass}>Time zone (optional)</label>
              <p id="client-time-zone-help" className="mb-2 text-sm text-gray-700 dark:text-gray-300">
                Share your time zone so we can discuss consultation times in your local time.
              </p>
              {timeZoneOptions ? (
                <ReadableSelect {...timeZoneField}>
                  <option value="">No time zone selected</option>
                  {timeZoneOptions.map((zone) => <option key={zone} value={zone}>{timeZoneLabel(zone)}</option>)}
                </ReadableSelect>
              ) : (
                <input {...timeZoneField} type="text" maxLength={64} autoComplete="off" spellCheck={false} placeholder="For example, Asia/Kolkata" />
              )}
              {deviceTimeZone && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
                  <button type="button" aria-describedby="device-time-zone" onClick={() => changeField("clientTimeZone", deviceTimeZone)}
                    className="min-h-11 rounded font-medium text-blue-700 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 dark:focus-visible:outline-blue-300">
                    Use device time zone
                  </button>
                  <span id="device-time-zone" className="break-words text-gray-700 dark:text-gray-300">{timeZoneLabel(deviceTimeZone)}</span>
                </div>
              )}
              {fieldErrors.clientTimeZone && <p id="clientTimeZone-error" className={errorClass}>{fieldErrors.clientTimeZone}</p>}
            </div>

            <div className="grid items-end gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="ageGroup" className={labelClass}>Age Group (optional)</label>
                {fieldErrors.ageGroup && <p id="ageGroup-error" className={errorClass}>{fieldErrors.ageGroup}</p>}
                <ReadableSelect id="ageGroup" name="ageGroup" {...fieldProps("ageGroup")} value={form.ageGroup} onChange={handleChange} className={inputClass}>
                  <option value="">Select an option (optional)</option>
                  {AGE_GROUPS.map((group) => (
                    <option key={group} value={group}>{group}</option>
                  ))}
                </ReadableSelect>
              </div>
              <div className="min-w-0">
                <label htmlFor="discoverySource" className={labelClass}>How did you hear about NutriSculpt? (optional)</label>
                <ReadableSelect id="discoverySource" name="discoverySource" value={form.discoverySource} onChange={handleChange} className={inputClass}>
                  <option value="">Select a source</option>
                  {DISCOVERY_SOURCE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </ReadableSelect>
              </div>
            </div>

            {showUnder18Notice && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                <p className="mb-3">
                  A parent or guardian must provide their own contact information. Please leave out
                  the young person’s name, direct contact details and medical information.
                </p>
                {fieldErrors.under18Guardian && <p id="under18Guardian-error" className={errorClass}>{fieldErrors.under18Guardian}</p>}
                <label className="flex items-start gap-2">
                  <input type="checkbox" name="under18Guardian" id="under18Guardian" required {...fieldProps("under18Guardian")} checked={form.under18Guardian} onChange={handleChange} className="mt-1" />
                  <span>I am a parent/guardian submitting this enquiry and using my contact information.</span>
                </label>
              </div>
            )}

            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-300">
              <p>
                This is an initial coaching enquiry. For health-focused coaching, additional screening or medical guidance may be needed before beginning exercise.
              </p>
              {fieldErrors.privacyConsent && <p id="privacyConsent-error" className={errorClass}>{fieldErrors.privacyConsent}</p>}
              <label className="mt-3 flex items-start gap-2">
                <input type="checkbox" name="privacyConsent" id="privacyConsent" {...fieldProps("privacyConsent", "enquiry-privacy-link")} checked={form.privacyConsent} onChange={handleChange} className="mt-1" required />
                <span>
                  I agree that NutriSculpt may use the details I provide to review and respond to this enquiry. Please avoid sharing medical diagnoses, medication lists, medical reports, or other unnecessary sensitive health information.
                </span>
              </label>
              <a
                id="enquiry-privacy-link"
                href="/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-blue-700 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 dark:text-blue-300"
              >
                Read the privacy notice (opens in a new tab)
              </a>
            </div>

            {canOfferAttachment && (
              <fieldset disabled={loading} className="space-y-3 rounded-lg border border-gray-200 p-4 text-sm dark:border-gray-600">
                <legend className="px-1 font-semibold">Include Your Fitness &amp; Health Snapshot</legend>
                <p>Share selected assessment results with NutriSculpt to provide additional context for your initial consultation.</p>
                <label className="flex items-start gap-2">
                  <input type="checkbox" checked={includeSnapshot} onChange={(event) => {
                    setIncludeSnapshot(event.target.checked);
                    setSelectedSections([]);
                    setRetentionAcknowledged(false);
                    setFieldErrors((prev) => ({ ...prev, snapshotAttachment: "" }));
                  }} />
                  Include selected Snapshot results
                </label>
                {includeSnapshot && (
                  <>
                    <fieldset className="space-y-2">
                      <legend className="mb-2 font-medium">Choose result categories</legend>
                      {describeSnapshotAttachment(candidate).map(({ id, title }) => (
                        <label key={id} className="flex items-start gap-2">
                          <input type="checkbox" checked={selectedSections.includes(id)} onChange={(event) => {
                            const checked = event.target.checked;
                            setSelectedSections((previous) => checked ? [...previous, id] : previous.filter((section) => section !== id));
                            setRetentionAcknowledged(false);
                            setFieldErrors((prev) => ({ ...prev, snapshotAttachment: "" }));
                          }} />
                          {title}
                        </label>
                      ))}
                    </fieldset>
                    {selectedAttachment && (
                      <div className="space-y-2 rounded border border-gray-200 p-3 dark:border-gray-600">
                        <p className="font-semibold">Selected results preview</p>
                        <p>{SNAPSHOT_ATTACHMENT_WARNING}</p>
                        <SnapshotAttachmentSummary attachment={selectedAttachment} />
                        <label className="flex items-start gap-2">
                          <input type="checkbox" id="snapshotAttachment" required aria-invalid={Boolean(fieldErrors.snapshotAttachment) || undefined} checked={retentionAcknowledged} aria-describedby={fieldErrors.snapshotAttachment ? "snapshot-attachment-error" : undefined} onChange={(event) => {
                            setRetentionAcknowledged(event.target.checked);
                            setFieldErrors((prev) => ({ ...prev, snapshotAttachment: "" }));
                          }} />
                          <span>I agree that these selected results will be sent to NutriSculpt and retained with my enquiry to prepare for the consultation.</span>
                        </label>
                        {fieldErrors.snapshotAttachment && <p id="snapshot-attachment-error" className={errorClass}>{fieldErrors.snapshotAttachment}</p>}
                      </div>
                    )}
                  </>
                )}
                <button type="button" onClick={() => {
                  removeSnapshot();
                  setFieldErrors((prev) => ({ ...prev, snapshotAttachment: "" }));
                }} className="font-medium text-blue-700 underline dark:text-blue-300">Remove Snapshot from this form</button>
              </fieldset>
            )}
            {attachmentsEnabled === true && !candidate && (
              <p className="text-sm">Continue without a Snapshot, or <Link href={backTarget} className="text-blue-700 underline dark:text-blue-300">return to the assessment</Link> to choose results.</p>
            )}

            <p id="enquiry-first-call" className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm leading-relaxed text-slate-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-slate-100">
              {FIRST_CALL_MESSAGE}
            </p>
            </fieldset>
            {error && (
              <div id="enquiry-failure" role="alert" className="rounded-lg border border-red-600 bg-red-50 p-4 text-sm text-red-900 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100">
                {error}
              </div>
            )}
            <button
              id="enquiry-send"
              type="submit"
              disabled={loading}
              aria-describedby="enquiry-first-call"
              className="w-full rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white shadow transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-offset-gray-800 sm:w-auto"
            >
              {loading ? "Sending your enquiry…" : "Send My Enquiry"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function ExpertConnect() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 px-4 py-10 dark:bg-gray-900">
        <p role="status" className="mx-auto max-w-2xl">Loading enquiry form…</p>
      </div>
    }>
      <ExpertConnectForm />
    </Suspense>
  );
}
