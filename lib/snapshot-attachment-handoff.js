"use client";

import { useEffect, useState } from "react";

let pending = null;

export function clearSnapshotHandoff() {
  pending = null;
}

export function offerSnapshotHandoff(candidate) {
  pending = candidate ? { candidate, expiresAt: performance.now() + 30000 } : null;
}

export function takeSnapshotHandoff() {
  const offer = pending;
  clearSnapshotHandoff();
  return offer && offer.expiresAt > performance.now() ? offer.candidate : null;
}

export async function fetchSnapshotAttachmentAvailability(signal) {
  try {
    const response = await fetch("/api/expert-connect", { cache: "no-store", signal });
    if (response.ok) return (await response.json()).snapshotAttachments === true;
  } catch {
    // The enquiry can still proceed without an attachment.
  }
  return null;
}

export function useSnapshotAttachmentAvailability(eligible) {
  const [enabled, setEnabled] = useState(null);
  useEffect(() => {
    if (!eligible) return;
    const controller = new AbortController();
    fetchSnapshotAttachmentAvailability(controller.signal).then((available) => {
      if (!controller.signal.aborted) setEnabled(available);
    });
    return () => controller.abort();
  }, [eligible]);
  return eligible ? enabled : false;
}
