const NAMED_TIME_ZONE = /^(?:UTC|[a-z][a-z0-9_+-]*(?:\/[a-z][a-z0-9_+-]*){1,2})$/i;

function primaryKolkataName(zone) {
  // Older ICU releases use this alias for India's single zone.
  return zone === "Asia/Calcutta" ? "Asia/Kolkata" : zone;
}

export function normalizeClientTimeZone(value) {
  if (typeof value !== "string" || value.length > 64) return null;
  const zone = value.trim();
  if (!NAMED_TIME_ZONE.test(zone)) return null;

  try {
    return primaryKolkataName(new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone);
  } catch {
    return null;
  }
}

export function clientTimeZoneChoices() {
  if (typeof Intl.supportedValuesOf !== "function") return null;
  return [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone").map(primaryKolkataName)])];
}
