import { expect, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const calculatorShareButton = (page: Page) => page.getByRole("button", { name: "Share calculator", exact: true });
export const calculatorImage = (dialog: Locator) => dialog.getByRole("img", { name: /^NutriSculpt ·/ });

export async function openCalculatorShare(page: Page) {
  await calculatorShareButton(page).click();
  const dialog = page.getByRole("dialog", { name: /^Share / });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function waitForCalculatorPreview(dialog: Locator) {
  // Browser PNG encoding can outlast an assertion. A preparation error must fail the check.
  const preview = calculatorImage(dialog);
  const error = dialog.getByRole("alert");
  await preview.or(error).waitFor();
  await expect(error).toHaveCount(0);
  await expect(preview).toBeVisible();
  return preview;
}

export async function selectCalculatorResults(dialog: Locator) {
  await dialog.getByRole("radio", { name: "Include my results" }).check();
  return waitForCalculatorPreview(dialog);
}

export async function closeCalculatorShare(dialog: Locator) {
  await dialog.getByRole("button", { name: "Close share dialog" }).click();
  await expect(dialog).not.toBeVisible();
}

export async function downloadCalculatorPreview(page: Page, dialog: Locator, filename?: string, path?: string) {
  const preview = calculatorImage(dialog);
  const { digest, dimensions, opaque, colors } = await preview.evaluate(async (node: HTMLImageElement) => {
    const blob = await (await fetch(node.currentSrc)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0, 128, 128);
    const colors = new Set<string>();
    const pixels = context.getImageData(0, 0, 128, 128).data;
    let opaque = true;
    for (let index = 0; index < pixels.length; index += 4) {
      colors.add(`${pixels[index]},${pixels[index + 1]},${pixels[index + 2]}`);
      if (pixels[index + 3] !== 255) opaque = false;
    }
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
    const dimensions = [bitmap.width, bitmap.height];
    bitmap.close();
    return { dimensions, opaque, colors: colors.size, digest: Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("") };
  });
  expect(dimensions).toEqual([1080, 1080]);
  expect(opaque).toBe(true);
  expect(colors, "rendered text and artwork contribute distinct pixels").toBeGreaterThan(50);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download image" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^nutrisculpt-[a-z-]+\.png$/);
  if (filename) expect(file.suggestedFilename()).toBe(filename);
  const png = await readFile((await file.path())!);
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
  expect(createHash("sha256").update(png).digest("hex")).toBe(digest);
  if (path) await file.saveAs(path);
  return digest;
}

type CanvasEvidence = {
  images: Record<string, string[]>;
  revoked: string[];
  pauseNext: boolean;
  failNext: boolean;
  delayed: (() => void)[];
  completedDelays: number;
};

declare global {
  interface Window {
    calculatorCanvasEvidence: CanvasEvidence;
    calculatorNativeEvidence: { digest: string; name: string; type: string; active: boolean; keys: string[] }[];
  }
}

export async function recordCalculatorCanvas(page: Page) {
  await page.addInitScript(() => {
    const evidence = { images: {}, revoked: [], pauseNext: false, failNext: false, delayed: [], completedDelays: 0 } as CanvasEvidence;
    window.calculatorCanvasEvidence = evidence;
    const textByCanvas = new WeakMap<HTMLCanvasElement, string[]>();
    const textByBlob = new WeakMap<Blob, string[]>();

    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (value, x, y, maxWidth) {
      if (this.canvas.width === 1080 && this.canvas.height === 1080) {
        if (!textByCanvas.has(this.canvas)) textByCanvas.set(this.canvas, []);
        textByCanvas.get(this.canvas)!.push(String(value));
      }
      if (maxWidth === undefined) fillText.call(this, value, x, y);
      else fillText.call(this, value, x, y, maxWidth);
    };

    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (!textByCanvas.has(this)) return toBlob.call(this, callback, type, quality);
      if (evidence.failNext) {
        evidence.failNext = false;
        queueMicrotask(() => callback(null));
        return;
      }
      const encode = (afterDelay: boolean) => toBlob.call(this, (blob) => {
        if (blob) textByBlob.set(blob, textByCanvas.get(this)!);
        callback(blob);
        if (afterDelay) evidence.completedDelays += 1;
      }, type, quality);
      if (evidence.pauseNext) {
        evidence.pauseNext = false;
        evidence.delayed.push(() => encode(true));
      } else encode(false);
    };

    const createObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (value) => {
      const url = createObjectURL(value);
      if (value instanceof Blob && textByBlob.has(value)) evidence.images[url] = textByBlob.get(value)!;
      return url;
    };
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url) => {
      if (evidence.images[url]) evidence.revoked.push(url);
      revoke(url);
    };
  });
}

export async function renderedCalculatorText(dialog: Locator) {
  const preview = calculatorImage(dialog);
  await expect(preview).toBeVisible();
  return preview.evaluate((image: HTMLImageElement) => (window.calculatorCanvasEvidence.images[image.currentSrc] ?? []).join("\n"));
}
