import { CALCULATOR_IMAGES } from "./calculator-image-model.mjs";
import { validatePublicOrigin } from "./public-origin.mjs";

export function calculatorShareLink(base, kind) {
  const origin = validatePublicOrigin(base);
  if (!origin || !Object.hasOwn(CALCULATOR_IMAGES, kind)) return null;
  return origin + CALCULATOR_IMAGES[kind].route;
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
