export const DISCOVERY_SOURCE_OPTIONS = [
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "web-search", label: "Web search" },
  { value: "recommendation", label: "Recommendation" },
  { value: "other-social", label: "Other social media" },
  { value: "other", label: "Other" },
];

export function normalizeDiscoverySource(value) {
  return DISCOVERY_SOURCE_OPTIONS.some((option) => option.value === value) ? value : null;
}

export function discoverySourceLabel(value) {
  return DISCOVERY_SOURCE_OPTIONS.find((option) => option.value === value)?.label ?? "Unknown";
}
