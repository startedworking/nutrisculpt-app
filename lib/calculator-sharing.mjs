import { CALCULATOR_IMAGES } from "./calculator-image-model.mjs";

// A release owner must explicitly supply the approved public HTTPS origin.
// Reject IPs, private suffixes, and hosting preview domains.
export function calculatorShareLink(base, kind) {
  if (!Object.hasOwn(CALCULATOR_IMAGES, kind) || typeof base !== "string") return null;
  if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(base.trim())) return null;
  try {
    const { hostname, origin } = new URL(base.trim());
    const publicHost = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
    const blockedHost = /(?:^|\.)(?:localhost|local|internal|localdomain|test|invalid|onion|lan|home|corp|vercel\.app|netlify\.app|pages\.dev|web\.app)$/i;
    if (!publicHost.test(hostname) || blockedHost.test(hostname)) return null;
    return `${origin}${CALCULATOR_IMAGES[kind].route}`;
  } catch {
    return null;
  }
}

export async function copyCalculatorLink(link, clipboard) {
  if (!link || typeof clipboard?.writeText !== "function") return false;
  try {
    await clipboard.writeText(link);
    return true;
  } catch {
    return false;
  }
}

export function canShareCalculatorImage(file, browser) {
  try {
    return typeof browser.share === "function" && browser.canShare?.({ files: [file] }) === true;
  } catch {
    return false;
  }
}

export function downloadCalculatorImage(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    // The browser can consume the file after the click handler returns.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
