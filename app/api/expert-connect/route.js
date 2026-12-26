import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { ENQUIRY_CATEGORY_ALLOWLIST, ENQUIRY_SERVICE_OPTIONS, GOAL_ALLOWLIST } from "@/constants/services";
import { createEnquiry, resolveFingerprintSecret } from "@/lib/enquiries";
import { submissionAttribution } from "@/lib/enquiry-attribution.mjs";
import { normalizeDiscoverySource } from "@/lib/enquiry-discovery.mjs";
import { normalizeClientTimeZone } from "@/lib/enquiry-time-zone.mjs";
import { readSnapshotAttachment } from "@/lib/snapshot-attachment.mjs";
import { readBoundedEnquiryBody, snapshotAttachmentsEnabled } from "@/lib/snapshot-attachment-server.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9][0-9\s()-]{5,20}$/;
const COUNTRY_CODE_RE = /^\+[0-9]{1,4}$/;
const IDEMPOTENCY_KEY_RE = /^[\x21-\x7e]{1,128}$/;
const AGE_GROUPS = new Set([
  "Under 18",
  "18–29",
  "30–44",
  "45–59",
  "60+",
  "Prefer not to say",
]);
const COACHING_OPTIONS = new Set([
  "In-person 1:1 coaching",
  "Online coaching",
  "Individualized workout plan",
  "Fitness assessment / consultation",
  "Not sure — I'd like guidance",
]);
const IP_WINDOW_MS = 5 * 60 * 1000;
const IP_MAX_SUBMISSIONS = 5;
const IP_MAX_TRACKED_CLIENTS = 10_000;
const ipHashKey = randomBytes(32);
const ipSubmissions = new Map();

function clean(value, max = 200) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function getClientIpKey(request) {
  // Set this to a header the ingress always overwrites with one client IP.
  const trustedHeader = process.env.ENQUIRY_TRUSTED_IP_HEADER?.trim();
  const ip = trustedHeader ? request.headers.get(trustedHeader)?.trim() : null;
  if (!ip || !isIP(ip)) return null;
  return createHmac("sha256", ipHashKey).update(ip).digest("hex");
}

function getIpRetryAfterSeconds(ipKey, now) {
  const windowStart = now - IP_WINDOW_MS;
  // Map order follows each client's last counted request.
  for (const [key, entries] of ipSubmissions) {
    if (entries.at(-1) > windowStart) break;
    ipSubmissions.delete(key);
  }

  const entries = ipSubmissions.get(ipKey)?.filter((time) => time > windowStart) ?? [];
  if (entries.length >= IP_MAX_SUBMISSIONS) {
    return Math.ceil((entries[0] + IP_WINDOW_MS - now) / 1000);
  }

  ipSubmissions.delete(ipKey);
  if (ipSubmissions.size === IP_MAX_TRACKED_CLIENTS) {
    ipSubmissions.delete(ipSubmissions.keys().next().value);
  }
  ipSubmissions.set(ipKey, [...entries, now]);
  return 0;
}

function unavailableResponse() {
  return NextResponse.json(
    { error: "Enquiry submissions are temporarily unavailable. Please try again later." },
    { status: 503 },
  );
}

export function GET() {
  return NextResponse.json(
    { snapshotAttachments: snapshotAttachmentsEnabled() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request) {
  try {
    const { body, oversized } = await readBoundedEnquiryBody(request);
    if (oversized) return NextResponse.json({ error: "The enquiry is too large." }, { status: 413 });
    if (!body) {
      return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
    }

    // Honeypot: any value in the hidden website field indicates a bot.
    if (clean(body.website, 100)) {
      return NextResponse.json(
        { error: "We couldn't submit your enquiry. Please try again." },
        { status: 400 }
      );
    }

    const ipKey = getClientIpKey(request);
    const ipRetryAfter = ipKey ? getIpRetryAfterSeconds(ipKey, performance.now()) : 0;
    if (ipRetryAfter) {
      return NextResponse.json(
        { error: "Please wait a moment before submitting again." },
        {
          status: 429,
          headers: { "Retry-After": String(ipRetryAfter) },
        },
      );
    }

    if (body.privacyConsent !== true) {
      return NextResponse.json(
        { error: "Please confirm we may use your details to respond to your enquiry." },
        { status: 400 },
      );
    }

    // A malformed declaration must not fall through as an omitted age group.
    const ageGroup = typeof body.ageGroup === "string" ? body.ageGroup.trim() : "";
    if ((body.ageGroup != null && typeof body.ageGroup !== "string") || (ageGroup && !AGE_GROUPS.has(ageGroup))) {
      return NextResponse.json({ error: "Choose an age group or leave it blank." }, { status: 400 });
    }
    if (ageGroup === "Under 18") {
      if (body.under18Guardian !== true) {
        return NextResponse.json(
          { error: "Please confirm that a parent or guardian is submitting this enquiry and using their contact information." },
          { status: 400 },
        );
      }
      if (Object.hasOwn(body, "snapshotAttachment")) {
        return NextResponse.json({ error: "Submit this enquiry without Snapshot results." }, { status: 400 });
      }
    }

    const { attachment, error: attachmentError } = readSnapshotAttachment(body, snapshotAttachmentsEnabled());
    if (attachmentError) return NextResponse.json({ error: attachmentError }, { status: 400 });

    const fullName = clean(body.fullName || body.name, 120);
    const email = clean(body.email, 254).toLowerCase();
    const countryCode = clean(body.countryCode, 5);
    const phoneNumber = clean(body.phoneNumber || body.contact, 30);
    const selectedCategory = clean(body.selectedServiceCategory || body.serviceCategory, 80);
    const primaryGoal = clean(body.primaryGoal || body.goals || body.reason, 500);
    const coachingPreference = clean(body.coachingPreference, 80);
    const city = clean(body.city, 120);
    const rawGoalCategory = clean(body.primaryGoalCategory, 40);
    const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";

    if (!fullName) {
      return NextResponse.json({ error: "Full name is required." }, { status: 400 });
    }

    const hasEmail = !!email;
    const hasPhone = !!phoneNumber;
    if (!hasEmail && !hasPhone) {
      return NextResponse.json(
        { error: "Please provide at least one contact method: email or phone number." },
        { status: 400 }
      );
    }
    if (hasEmail && !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (hasPhone) {
      if (!COUNTRY_CODE_RE.test(countryCode)) {
        return NextResponse.json({ error: "Please select a valid country code." }, { status: 400 });
      }
      if (!PHONE_RE.test(phoneNumber)) {
        return NextResponse.json({ error: "Please enter a valid phone number." }, { status: 400 });
      }
    }

    const validCategory = ENQUIRY_CATEGORY_ALLOWLIST.has(selectedCategory)
      ? selectedCategory
      : "not-sure";
    const selectedServiceCategoryLabel =
      ENQUIRY_SERVICE_OPTIONS.find((o) => o.value === validCategory)?.label ||
      "Not Sure Yet — Help Me Choose";

    if (!primaryGoal) {
      return NextResponse.json({ error: "Please tell us what you would like to achieve." }, { status: 400 });
    }
    if (primaryGoal.length > 500) {
      return NextResponse.json({ error: "Primary goal must be 500 characters or fewer." }, { status: 400 });
    }
    if (!IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
      return NextResponse.json({ error: "A valid submission key is required." }, { status: 400 });
    }
    const clientTimeZone = normalizeClientTimeZone(body.clientTimeZone);
    if (body.clientTimeZone != null && body.clientTimeZone !== "" && !clientTimeZone) {
      return NextResponse.json({ error: "Choose a valid time zone or leave the field blank." }, { status: 400 });
    }
    const discoverySource = normalizeDiscoverySource(body.discoverySource);

    const safeCoachingPreference = COACHING_OPTIONS.has(coachingPreference)
      ? coachingPreference
      : "";
    const safeCity =
      safeCoachingPreference === "In-person 1:1 coaching" ? city : "";
    const { source, replaySource, forwardingSource } = submissionAttribution(body.source || body.entrySource);
    const validGoalCategory = GOAL_ALLOWLIST.has(rawGoalCategory) ? rawGoalCategory : "";

    const submittedAt = new Date().toISOString();
    const payload = {
      fullName,
      email: hasEmail ? email : "",
      countryCode: hasPhone ? countryCode : "",
      phoneNumber: hasPhone ? phoneNumber : "",
      selectedServiceCategory: validCategory,
      selectedServiceCategoryLabel,
      primaryGoal,
      primaryGoalCategory: validGoalCategory,
      coachingPreference: safeCoachingPreference,
      ageGroup,
      city: safeCity,
      source,
      submittedAt,
      status: "new",
      ...(clientTimeZone && { clientTimeZone }),
      ...(discoverySource && { discoverySource }),
    };

    const fingerprintSecret = resolveFingerprintSecret();
    if (!fingerprintSecret) return unavailableResponse();

    let created;
    try {
      created = await createEnquiry(payload, {
        idempotencyKey,
        fingerprintSecret,
        replaySource,
        snapshotAttachment: attachment,
      });
    } catch (err) {
      // Idempotency conflict: same key, different payload → 409.
      if (err.code === "IDEMPOTENCY_CONFLICT") {
        return NextResponse.json(
          { error: "An enquiry from this form was saved with different details. Submit again if you want to send a separate enquiry." },
          { status: 409 },
        );
      }
      // Rapid duplicate: identical enquiry within the window → 429.
      if (err.code === "DUPLICATE_ENQUIRY") {
        return NextResponse.json(
          { error: "A similar enquiry was recently submitted. Please wait before sending again." },
          {
            status: 429,
            headers: { "Retry-After": String(err.retryAfterSeconds) },
          },
        );
      }
      if (err.code === "ENQUIRY_PROTECTION_UNAVAILABLE" || err.code === "DB_CONFIG_MISSING") {
        return unavailableResponse();
      }
      if (err.code === "CLIENT_TIME_ZONE_MIGRATION_REQUIRED") {
        return NextResponse.json(
          { error: "Time zone saving is temporarily unavailable. Clear your time zone to send the enquiry, or try again later." },
          { status: 503 },
        );
      }
      if (err.code === "DISCOVERY_SOURCE_MIGRATION_REQUIRED") {
        return NextResponse.json(
          { error: "We couldn't save your answer about how you heard about NutriSculpt. Clear that answer to send the enquiry, or try again later." },
          { status: 503 },
        );
      }
      return NextResponse.json(
        { error: "We couldn't save your enquiry. Please try again." },
        { status: 500 },
      );
    }

    const GOOGLE_SCRIPT_URL = process.env.GOOGLE_APPS_SCRIPT_FORWARDING_ENABLED === "true"
      ? process.env.GOOGLE_APPS_SCRIPT_URL : "";
    if (GOOGLE_SCRIPT_URL && !created.replayed) {
      try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: payload.fullName,
            email: payload.email,
            countryCode: payload.countryCode,
            phoneNumber: payload.phoneNumber,
            selectedServiceCategory: payload.selectedServiceCategory,
            selectedServiceCategoryLabel: payload.selectedServiceCategoryLabel,
            primaryGoal: payload.primaryGoal,
            primaryGoalCategory: payload.primaryGoalCategory,
            coachingPreference: payload.coachingPreference,
            ageGroup: payload.ageGroup,
            city: payload.city,
            source: forwardingSource,
            submittedAt: payload.submittedAt,
            status: payload.status,
            enquiryStatus: "new",
          }),
        });
        // The visitor receives only the local acknowledgement, regardless of the webhook response.
        await response.body?.cancel();
      } catch {
        // Local enquiry is the source of truth for the admin dashboard.
      }
    }

    return NextResponse.json({ success: true, id: created.id });
  } catch {
    return NextResponse.json(
      { error: "We couldn't save your enquiry. Please try again." },
      { status: 500 }
    );
  }
}
