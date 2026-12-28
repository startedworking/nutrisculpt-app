import { BRAND, GENERAL_LIMITATION, GENERIC_IMAGE_MESSAGE, TAGLINE, TITLE } from "./snapshot-export-model.mjs";

const INK = "#132842";
const MUTED = "#41566d";
const BLUE = "#1752a1";
const LINE = "#dce6f2";
const LIGHT = "#f1f6fc";
const MACRO_COLORS = ["#235da8", "#157861", "#9b651c"];
const encoder = new TextEncoder();

export function localReportDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function loadSnapshotLogo() {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Brand image unavailable"));
    image.src = "/logo.jpeg";
  });
}

function canvasAt(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  return { canvas, context };
}

function wrap(text, measure, width) {
  return String(text).split("\n").flatMap((paragraph) => {
    const lines = [];
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    return [...lines, line];
  });
}

const WIN_ANSI_EXTRA = new Map([["–", 150], ["—", 151], ["‘", 145], ["’", 146], ["“", 147], ["”", 148], ["…", 133]]);

function pdfText(text) {
  return Array.from(String(text), (character) => {
    const code = character.charCodeAt(0);
    return (WIN_ANSI_EXTRA.get(character) ?? (code >= 32 && code <= 255 ? code : 63)).toString(16).padStart(2, "0");
  }).join("");
}

function pdfColor(hex) {
  return hex.slice(1).match(/../g).map((component) => (parseInt(component, 16) / 255).toFixed(4)).join(" ");
}

// These PDF objects use built-in fonts and vector drawing. The logo is the only raster asset.
export function makeSnapshotPdf(model, logo, date) {
  const width = 595.28;
  const height = 841.89;
  const left = 48;
  const content = width - left * 2;
  const limit = 770;
  const { canvas, context } = canvasAt(224, 224);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 224, 224);
  const scale = Math.min(224 / logo.naturalWidth, 224 / logo.naturalHeight);
  const logoWidth = logo.naturalWidth * scale;
  const logoHeight = logo.naturalHeight * scale;
  context.drawImage(logo, (224 - logoWidth) / 2, (224 - logoHeight) / 2, logoWidth, logoHeight);
  const jpeg = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", 0.9).split(",")[1]), (character) => character.charCodeAt(0));
  const pages = [];
  let commands;
  let y;

  const text = (line, x, top, size, bold = false, color = INK) => {
    commands.push(`BT /${bold ? "B" : "R"} ${size} Tf ${pdfColor(color)} rg 1 0 0 1 ${x} ${height - top} Tm <${pdfText(line)}> Tj ET`);
  };
  const rect = (x, top, w, h, fill) => {
    commands.push(`${pdfColor(fill)} rg ${x} ${height - top - h} ${w} ${h} re f`);
  };
  const linesFor = (value, size, bold = false) => {
    context.font = `${bold ? "bold " : ""}${size}px Arial`;
    return wrap(value, (line) => context.measureText(line).width, content - 32);
  };

  function newPage() {
    commands = [];
    pages.push(commands);
    rect(0, 0, width, 8, BLUE);
    if (pages.length === 1) {
      commands.push(`q 52 0 0 52 ${left} ${height - 95} cm /Logo Do Q`);
      text(BRAND, 112, 63, 22, true);
      text(TAGLINE, 112, 83, 10, false, MUTED);
      text(TITLE, left, 139, 31, true);
      text("A science-informed overview of the results you chose to include.", left, 161, 11, false, MUTED);
      text(`Generated ${date}   ·   ${model.unitSystem === "imperial" ? "Imperial" : "Metric"} measurements`, left, 181, 10, true, BLUE);
      y = 208;
    } else {
      text(BRAND, left, 49, 15, true, BLUE);
      text(TITLE, 380, 49, 10, false, MUTED);
      y = 77;
    }
  }

  function addSection(title, rows, references = false) {
    rows.forEach((row, index) => {
      const labels = row.label === title ? [] : linesFor(row.label, 10, true);
      const valueSize = references ? 10 : 13;
      const valueStep = references ? 13 : 17;
      const values = linesFor(row.value, valueSize, !references);
      const notes = row.note ? linesFor(row.note, 10) : [];
      const rowHeight = (references ? 7 : 22) + labels.length * 13 + values.length * valueStep + notes.length * 14 + (row.chart ? 34 : 0);
      const breaks = y + rowHeight + (index === 0 ? 24 : 0) > limit;
      if (breaks) newPage();
      if (index === 0 || breaks) {
        text(index === 0 ? title : `${title} (continued)`, left, y + 13, 15, true, BLUE);
        y += 24;
      }
      rect(left, y, content, rowHeight, LIGHT);
      let baseline = y + (references ? 12 : 16);
      for (const line of labels) { text(line, left + 14, baseline, 10, true, MUTED); baseline += 13; }
      for (const line of values) { text(line, left + 14, baseline, valueSize, !references); baseline += valueStep; }
      for (const line of notes) { text(line, left + 14, baseline, 10, false, MUTED); baseline += 14; }
      const barX = left + 14;
      const barWidth = content - 28;
      if (row.chart?.kind === "macro") {
        let offset = 0;
        [0.25, 0.45, 0.30].forEach((part, index) => {
          const segment = part * barWidth;
          rect(barX + offset, baseline - 1, segment, 17, MACRO_COLORS[index]);
          text(`${["Protein", "Carbs", "Fat"][index]} ${Math.round(part * 100)}%`, barX + offset + 7, baseline + 11, 9, true, "#ffffff");
          offset += segment;
        });
      }
      if (row.chart?.kind === "activity") {
        rect(barX, baseline, barWidth, 6, LINE);
        rect(barX + barWidth / 2, baseline, barWidth / 2, 6, "#94d5bc");
        rect(barX + Math.min(barWidth - 3, row.chart.fraction * barWidth), baseline - 2, 3, 10, BLUE);
        text("0", barX, baseline + 19, 9, false, MUTED);
        text("150", barX + barWidth / 2 - 7, baseline + 19, 9, false, MUTED);
        text("300", barX + barWidth - 15, baseline + 19, 9, false, MUTED);
      }
      y += rowHeight + (references ? 4 : 7);
    });
    y += 8;
  }

  newPage();
  for (const section of model.sections) addSection(section.title, section.rows);
  if (model.rawRows.length) addSection("Personal inputs selected for this report", model.rawRows);
  if (!model.sections.length && !model.rawRows.length) {
    addSection("Report overview", [{ label: "Selection", value: "No personal results or inputs selected." }]);
  }
  addSection("Important limitations", [{ label: "Educational information", value: GENERAL_LIMITATION }]);
  if (model.references.length) addSection("Scientific references", model.references.map(([label, value]) => ({ label, value })), true);

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${7 + index * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    [`<< /Type /XObject /Subtype /Image /Width 224 /Height 224 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream"],
    `<< /Title <${pdfText(TITLE)}> /Author <${pdfText(BRAND)}> >>`,
  ];
  pages.forEach((page, index) => {
    commands = page;
    rect(left, 789, content, 1, LINE);
    text(BRAND, left, 811, 10, true, BLUE);
    text(`Page ${index + 1} of ${pages.length}`, width - 110, 811, 10, false, MUTED);
    const stream = page.join("\n") + "\n";
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /R 3 0 R /B 4 0 R >> /XObject << /Logo 5 0 R >> >> /Contents ${8 + index * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    );
  });
  const chunks = [];
  const offsets = [];
  let offset = 0;
  function write(part) {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    chunks.push(bytes);
    offset += bytes.byteLength;
  }
  write("%PDF-1.4\n");
  write(Uint8Array.of(37, 226, 227, 207, 211, 10));
  objects.forEach((object, index) => {
    offsets.push(offset);
    write(`${index + 1} 0 obj\n`);
    for (const part of [object].flat()) write(part);
    write("\nendobj\n");
  });
  const xref = offset;
  write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((position) => write(`${String(position).padStart(10, "0")} 00000 n \n`));
  write(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}

export function makeSnapshotPng(model, logo) {
  const { canvas, context } = canvasAt(1080, 1080);
  const left = 66;
  const width = 948;
  const fill = (color, x, y, w, h) => {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  };
  function paragraph(value, x, y, size, lineHeight, color, bold = false, max = width) {
    context.fillStyle = color;
    context.font = `${bold ? "bold " : ""}${size}px Arial`;
    const lines = wrap(value, (line) => context.measureText(line).width, max);
    for (const line of lines) {
      if (context.measureText(line).width > max) throw new Error("Share card text does not fit");
      context.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }
  fill("#edf4fc", 0, 0, 1080, 1080);
  fill(INK, 0, 0, 1080, 308);
  fill("#37969a", 0, 0, 1080, 9);
  fill("#ffffff", left, 57, 102, 102);
  const logoScale = Math.min(102 / logo.naturalWidth, 102 / logo.naturalHeight);
  const logoWidth = logo.naturalWidth * logoScale;
  const logoHeight = logo.naturalHeight * logoScale;
  context.drawImage(logo, left + (102 - logoWidth) / 2, 57 + (102 - logoHeight) / 2, logoWidth, logoHeight);
  paragraph(BRAND, 191, 103, 42, 48, "#ffffff", true, 810);
  paragraph(TAGLINE, 191, 142, 25, 31, "#d4e9ff", false, 810);
  paragraph(TITLE, left, 251, 54, 66, "#ffffff", true);
  const rows = model.sections.flatMap(({ rows }) => rows);
  const bodyCenter = (308 + 962) / 2;
  if (!rows.length) {
    const cardHeight = 380;
    const top = bodyCenter - cardHeight / 2;
    context.font = "bold 46px Arial";
    const lines = wrap(GENERIC_IMAGE_MESSAGE, (line) => context.measureText(line).width, width - 90);
    fill("#ffffff", left, top, width, cardHeight);
    fill("#37969a", left, top, 8, cardHeight);
    paragraph(GENERIC_IMAGE_MESSAGE, left + 45, bodyCenter - lines.length * 30 + 46, 46, 60, INK, true, width - 90);
  } else {
    const gap = 20;
    const availableHeight = 600;
    const cards = rows.map((row) => {
      context.font = "bold 38px Arial";
      const values = wrap(row.value, (line) => context.measureText(line).width, width - 58).length;
      context.font = "27px Arial";
      const notes = row.note ? wrap(row.note, (line) => context.measureText(line).width, width - 58).length : 0;
      return { row, height: 70 + values * 45 + notes * 33 };
    });
    const stackHeight = cards.reduce((total, card) => total + card.height, 0) + gap * (cards.length - 1);
    if (stackHeight > availableHeight) throw new Error("Selected results do not fit the share card");
    const extra = Math.min(cards.length === 1 ? 140 : 88, (availableHeight - stackHeight) / cards.length);
    let top = bodyCenter - (stackHeight + extra * cards.length) / 2;
    for (const { row, height } of cards) {
      const cardHeight = height + extra;
      fill("#ffffff", left, top, width, cardHeight);
      fill("#37969a", left, top, 7, cardHeight);
      let baseline = paragraph(row.label, left + 29, top + 38 + extra / 2, 25, 42, BLUE, true, width - 58);
      baseline = paragraph(row.value, left + 29, baseline, 38, 45, INK, true, width - 58);
      if (row.note) paragraph(row.note, left + 29, baseline - 3, 27, 33, MUTED, false, width - 58);
      top += cardHeight + gap;
    }
  }
  fill(INK, 0, 962, 1080, 118);
  paragraph(GENERAL_LIMITATION, left, 1004, 25, 32, "#ffffff");
  // For this fixed 1080px card, encode directly. The asynchronous canvas
  // callback can stall for seconds when the dialog is reopened after resize.
  const prefix = "data:image/png;base64,";
  const encoded = canvas.toDataURL("image/png");
  if (!encoded.startsWith(prefix) || encoded.length === prefix.length) throw new Error("PNG encoding failed");
  const binary = atob(encoded.slice(prefix.length));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
}

export function downloadSnapshotFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Browsers can start consuming the URL after the click handler returns.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
