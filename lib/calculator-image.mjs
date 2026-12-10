import {
  faChartPie, faDroplet, faDumbbell, faFire, faHeartPulse, faPersonRunning, faRuler, faWeightScale,
} from "@fortawesome/free-solid-svg-icons";
import { BMI_CATEGORIES } from "./calculators.mjs";
import { BMI_GAUGE_COLORS, BMI_GAUGE_MAX, bmiGaugeAngle } from "./bmi-display.mjs";
import { CHART_COLORS, scaleLabel } from "./calculator-visuals.mjs";

const SIZE = 1080;
const LEFT = 64;
const WIDTH = SIZE - LEFT * 2;
const INNER = 110;
const INNER_WIDTH = SIZE - INNER * 2;
const NAVY = "#10243a";
const SLATE = "#40566b";
const WHITE = "#ffffff";
const FONT = "Arial, sans-serif";
const TRACK = "#e3eaf1";
const NUTRIENT_COLORS = ["#b33f58", "#2b62b1", "#a86217"];
const BMI_CATEGORY_INK = {
  underweight: "#2452a0", normal: "#176e68", overweight: "#93531a", obesity: "#a32c47",
};

const icons = {
  bmi: faWeightScale,
  calories: faFire,
  macros: faChartPie,
  "one-rm": faDumbbell,
  "ideal-weight": faRuler,
  "water-intake": faDroplet,
  "exercise-hydration": faPersonRunning,
  "heart-rate": faHeartPulse,
};

let logoReady;

function loadLogo() {
  if (!logoReady) {
    logoReady = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Calculator logo unavailable"));
      image.src = "/logo.jpeg";
    }).catch((error) => {
      logoReady = undefined;
      throw error;
    });
  }
  return logoReady;
}

function rectangle(ctx, color, x, y, width, height, radius = 0) {
  ctx.fillStyle = color;
  if (!radius) {
    ctx.fillRect(x, y, width, height);
    return;
  }
  roundedPath(ctx, x, y, width, height, radius);
  ctx.fill();
}

function roundedPath(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function text(ctx, content, x, baseline, size, color, maxWidth = INNER_WIDTH, weight = 400) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  const measured = ctx.measureText(content).width;
  if (measured > maxWidth) ctx.font = `${weight} ${Math.floor(size * maxWidth / measured)}px ${FONT}`;
  ctx.fillText(content, x, baseline);
}

function paragraph(ctx, content, x, y, size, lineHeight, color, width = INNER_WIDTH) {
  ctx.font = `400 ${size}px ${FONT}`;
  let line = "";
  for (const word of content.split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > width) {
      text(ctx, line, x, y, size, color, width);
      y += lineHeight;
      line = word;
    } else line = candidate;
  }
  text(ctx, line, x, y, size, color, width);
}

function icon(ctx, kind, centerX, centerY, size, color) {
  const [width, height, , , paths] = icons[kind].icon;
  const scale = size / Math.max(width, height);
  ctx.save();
  ctx.translate(centerX - width * scale / 2, centerY - height * scale / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  for (const path of Array.isArray(paths) ? paths : [paths]) ctx.fill(new Path2D(path));
  ctx.restore();
}

function drawFrame(ctx, model, logo) {
  rectangle(ctx, "#edf3f8", 0, 0, SIZE, SIZE);
  rectangle(ctx, NAVY, 0, 0, SIZE, 270);
  rectangle(ctx, model.accent, 0, 0, SIZE, 10);
  rectangle(ctx, WHITE, LEFT, 50, 72, 72, 12);
  const scale = 55 / Math.max(logo.naturalWidth, logo.naturalHeight);
  const width = logo.naturalWidth * scale;
  const height = logo.naturalHeight * scale;
  ctx.drawImage(logo, LEFT + (72 - width) / 2, 50 + (72 - height) / 2, width, height);
  text(ctx, "NutriSculpt", 155, 82, 39, WHITE, 620, 700);
  text(ctx, "Nourishing Bodies & Sculpting Greatness.", 156, 114, 25, "#d7e5f0", 655);
  text(ctx, model.title, LEFT, 211, 60, WHITE, WIDTH, 700);
  rectangle(ctx, WHITE, LEFT, 305, WIDTH, 629, 30);
  rectangle(ctx, model.accent, INNER, 991, 54, 5, 2);
  text(ctx, "Fitness and health education", INNER + 77, 1004, 30, SLATE, 810, 700);
}

function drawNeutral(ctx, model) {
  rectangle(ctx, model.tint, INNER, 362, 190, 190, 38);
  icon(ctx, model.kind, INNER + 95, 457, 102, model.accent);
  text(ctx, model.introduction, INNER, 639, 53, NAVY, INNER_WIDTH, 700);
  paragraph(ctx, model.description, INNER, 705, 34, 47, SLATE);
  text(ctx, model.topics.join("  /  "), INNER, 857, 32, model.accent, INNER_WIDTH, 700);
}

function drawBmiGauge(ctx, visual) {
  const x = 754;
  const y = 626;
  const radius = 156;
  text(ctx, "Adult BMI scale", x - radius, 393, 30, SLATE, 340, 700);
  for (const { min, max, category } of BMI_CATEGORIES) {
    ctx.beginPath();
    ctx.strokeStyle = BMI_GAUGE_COLORS[category];
    ctx.lineWidth = 22;
    ctx.arc(x, y, radius, -bmiGaugeAngle(min), -bmiGaugeAngle(max));
    ctx.stroke();
  }
  ctx.textAlign = "center";
  for (const tick of [0, ...BMI_CATEGORIES.slice(1).map(({ min }) => min), BMI_GAUGE_MAX]) {
    const angle = bmiGaugeAngle(tick);
    const tickX = x + (radius + 32) * Math.cos(angle);
    const tickY = tick === 0 || tick === BMI_GAUGE_MAX ? y + 36 : y - (radius + 34) * Math.sin(angle) + 8;
    text(ctx, String(tick), tickX, tickY, 25, SLATE, 62, 700);
  }
  ctx.textAlign = "start";
  const angle = bmiGaugeAngle(visual.marker);
  ctx.beginPath();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.moveTo(x, y);
  ctx.lineTo(x + (radius - 25) * Math.cos(angle), y - (radius - 25) * Math.sin(angle));
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = NAVY;
  ctx.arc(x, y, 10, 0, 2 * Math.PI);
  ctx.fill();
  if (visual.aboveScale) text(ctx, "Result exceeds gauge scale", 619, 715, 25, SLATE, 334);
}

function drawBmi(ctx, model) {
  const [primary] = model.primary;
  text(ctx, primary.label, INNER, 449, 36, BMI_CATEGORY_INK[model.visual.category], 425, 700);
  text(ctx, primary.value, INNER, 595, 126, NAVY, 425, 700);
  text(ctx, primary.unit, INNER + 3, 650, 37, SLATE, 425, 700);
  drawBmiGauge(ctx, model.visual);
}

function drawMacros(ctx, model) {
  const gap = 18;
  const column = (INNER_WIDTH - 2 * gap) / 3;
  model.primary.forEach(({ label, value, unit }, index) => {
    const x = INNER + index * (column + gap);
    const color = NUTRIENT_COLORS[index];
    rectangle(ctx, "#f1f5f9", x, 361, column, 222, 18);
    text(ctx, label, x + 19, 410, 31, color, column - 38, 700);
    text(ctx, value, x + 19, 506, 75, NAVY, column - 38, 700);
    text(ctx, unit, x + 20, 550, 31, SLATE, column - 38, 700);
    const share = model.supporting[index];
    if (share) text(ctx, `${share.value}% of energy`, x + 2, 633, 29, color, column - 6, 700);
  });
  text(ctx, "Share of daily energy", INNER, 704, 30, SLATE, INNER_WIDTH, 700);
  const total = model.visual.shares.reduce((sum, value) => sum + value, 0);
  let x = INNER;
  model.visual.shares.forEach((share, index) => {
    const width = INNER_WIDTH * share / total;
    rectangle(ctx, NUTRIENT_COLORS[index], x, 730, width, 34);
    x += width;
  });
}

function drawMetric(ctx, model) {
  const [primary] = model.primary;
  const supporting = model.supporting;
  const heroY = supporting.length ? 397 : 451;
  const iconBox = supporting.length ? 100 : 130;
  rectangle(ctx, model.tint, 969 - iconBox, heroY - 52, iconBox, iconBox, 21);
  icon(ctx, model.kind, 969 - iconBox / 2, heroY - 52 + iconBox / 2, iconBox * 0.55, model.accent);
  text(ctx, primary.label, INNER, heroY, 34, model.accent, INNER_WIDTH - iconBox - 10, 700);
  text(ctx, primary.value, INNER, heroY + 126, 118, NAVY, INNER_WIDTH - iconBox - 10, 700);
  text(ctx, primary.unit, INNER + 2, heroY + 179, 38, SLATE, INNER_WIDTH, 700);

  if (!supporting.length) return;
  const width = (INNER_WIDTH - (supporting.length - 1) * 20) / supporting.length;
  supporting.forEach(({ label, value, unit }, index) => {
    const x = INNER + index * (width + 20);
    rectangle(ctx, model.tint, x, 633, width, 139, 17);
    text(ctx, label, x + 21, 679, 29, model.accent, width - 42, 700);
    text(ctx, `${value} ${unit}`.trim(), x + 21, 731, 43, NAVY, width - 42, 700);
  });
}

function drawChartValue(ctx, { value, unit }, y) {
  text(ctx, value, INNER, y, 110, NAVY, INNER_WIDTH - 165, 700);
  const unitX = INNER + ctx.measureText(value).width + 19;
  text(ctx, unit, unitX, y, 37, SLATE, INNER + INNER_WIDTH - unitX, 700);
}

function drawChartLead(ctx, { primary: [primary], accent }) {
  text(ctx, primary.label, INNER, 383, 34, accent, INNER_WIDTH, 700);
  drawChartValue(ctx, primary, 504);
}

function drawAxis(ctx, axis, x, y, width) {
  for (const tick of axis.ticks) {
    const at = x + width * (tick / axis.end);
    rectangle(ctx, "#73879a", at, y, 2, 7);
    ctx.textAlign = tick === 0 ? "left" : tick === axis.end ? "right" : "center";
    text(ctx, scaleLabel(tick), at, y + 32, 25, SLATE, width / 5);
  }
  ctx.textAlign = "start";
}

function drawEnergy(ctx, model) {
  drawChartLead(ctx, model);
  const { entries, axis } = model.visual;
  const start = entries.length === 2 ? 588 : 559;
  entries.forEach(({ id, label, value }, index) => {
    const y = start + index * 68;
    text(ctx, label, INNER, y, 30, NAVY, 565, 700);
    ctx.textAlign = "right";
    text(ctx, `${value} kcal/day`, INNER + INNER_WIDTH, y, 30, SLATE, 260, 700);
    ctx.textAlign = "start";
    rectangle(ctx, TRACK, INNER, y + 13, INNER_WIDTH, 12);
    rectangle(ctx, CHART_COLORS[id], INNER, y + 13, INNER_WIDTH * (value / axis.end), 12);
  });
  drawAxis(ctx, axis, INNER, 745, INNER_WIDTH);
}

function drawStrength(ctx, model) {
  const [exercise] = model.supporting;
  if (exercise) {
    text(ctx, exercise.value, INNER, 405, 56, model.accent, INNER_WIDTH - 8, 700);
  }
  drawChartValue(ctx, model.primary[0], exercise ? 520 : 463);
  if (!model.visual) return;

  const chartY = exercise ? 568 : 540;
  const { entries, unit } = model.visual;
  text(ctx, "Illustrative load equivalents", INNER, chartY, 30, SLATE, 520, 700);
  entries.forEach(({ percent, load }, index) => {
    const y = chartY + 43 + index * 43;
    text(ctx, `${percent}%`, INNER, y, 30, NAVY, 110, 700);
    rectangle(ctx, TRACK, 244, y - 18, 485, 16);
    rectangle(ctx, CHART_COLORS.strength, 244, y - 18, 485 * (percent / 100), 16);
    ctx.textAlign = "right";
    text(ctx, `${load} ${unit}`, INNER + INNER_WIDTH, y, 33, NAVY, 225, 700);
    ctx.textAlign = "start";
  });
}

function drawWeight(ctx, model) {
  drawChartLead(ctx, model);
  const { lower, upper, unit, axis } = model.visual;
  const at = (value) => INNER + INNER_WIDTH * (value / axis.end);
  text(ctx, `Weight scale (${unit})`, INNER, 578, 31, SLATE, INNER_WIDTH, 700);
  rectangle(ctx, TRACK, INNER, 620, INNER_WIDTH, 15);
  rectangle(ctx, CHART_COLORS.reference, at(lower), 620, at(upper) - at(lower), 15);
  ctx.beginPath();
  ctx.arc(at(lower), 627.5, 9, 0, 2 * Math.PI);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(at(upper), 627.5, 10, 0, 2 * Math.PI);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = CHART_COLORS.reference;
  ctx.stroke();
  drawAxis(ctx, axis, INNER, 644, INNER_WIDTH);
  text(ctx, "Lower endpoint · rounded", INNER, 727, 28, SLATE, 420);
  text(ctx, `${lower.toFixed(1)} ${unit}`, INNER, 772, 38, NAVY, 420, 700);
  ctx.textAlign = "right";
  text(ctx, "Upper bound · rounded", INNER + INNER_WIDTH, 727, 28, SLATE, 420);
  text(ctx, `${upper.toFixed(1)} ${unit}`, INNER + INNER_WIDTH, 772, 38, NAVY, 420, 700);
  ctx.textAlign = "start";
}

function drawWater(ctx, model) {
  const { accent, primary: [primary], visual, supporting } = model;
  paragraph(ctx, primary.label, INNER, 405, 36, 43, accent, 520);
  text(ctx, primary.value, INNER, 570, 111, NAVY, 530, 700);
  text(ctx, primary.unit, INNER + 2, 618, 36, SLATE, 525, 700);

  const { volume, unit, axis } = visual;
  const x = 680;
  const y = 426;
  const width = 182;
  const height = 320;
  text(ctx, `Volume scale (${unit})`, x, 384, 28, SLATE, 295, 700);
  roundedPath(ctx, x, y, width, height, 12);
  ctx.save();
  ctx.clip();
  rectangle(ctx, "#edf8ff", x, y, width, height);
  const fill = height * (volume / axis.end);
  if (fill > 0) rectangle(ctx, CHART_COLORS.water, x, y + height - fill, width, fill);
  ctx.restore();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accent;
  ctx.stroke();
  axis.ticks.forEach((tick) => {
    const at = y + height * (1 - tick / axis.end);
    rectangle(ctx, accent, x + width - 20, at - 1, 32, 2);
    text(ctx, scaleLabel(tick), x + width + 23, at + 10, 27, SLATE, 85, 700);
  });

  const extra = supporting[0];
  if (extra) {
    rectangle(ctx, model.tint, INNER, 661, 520, 111, 15);
    text(ctx, extra.label, INNER + 18, 702, 27, SLATE, 484, 700);
    text(ctx, `${extra.value} ${extra.unit}`, INNER + 18, 750, 36, NAVY, 484, 700);
  }
}

function drawHeartRate(ctx, model) {
  drawChartLead(ctx, model);
  const { axis, bands, maximum } = model.visual;
  const at = (value) => INNER + INNER_WIDTH * (value / axis.end);
  text(ctx, "Percent of maximum · bpm", INNER, 562, 31, SLATE, 650, 700);
  rectangle(ctx, TRACK, INNER, 601, INNER_WIDTH, 17);
  for (const { id, min, max } of bands) {
    const color = CHART_COLORS[id];
    rectangle(ctx, color, at(min), 601, at(max) - at(min), 17);
    rectangle(ctx, color, at(min), 596, 1, 27);
    rectangle(ctx, color, at(max), 596, 1, 27);
  }
  rectangle(ctx, NAVY, at(maximum) - 2, 587, 4, 37);
  ctx.textAlign = "center";
  text(ctx, "Max", Math.min(at(maximum), INNER + INNER_WIDTH - 24), 581, 25, NAVY, 72, 700);
  ctx.textAlign = "start";
  drawAxis(ctx, axis, INNER, 630, INNER_WIDTH);
  for (const [index, band] of bands.entries()) {
    const x = INNER + index * 440;
    const color = CHART_COLORS[band.id];
    rectangle(ctx, index === 0 ? "#edf4ff" : "#fcebf2", x, 681, 420, 107, 14);
    text(ctx, index === 0 ? "Moderate" : "Vigorous", x + 19, 719, 27, color, 382, 700);
    const zone = model.supporting[index];
    text(ctx, `${zone.value} ${zone.unit}`, x + 19, 767, 41, NAVY, 382, 700);
  }
}

const drawResult = {
  bmi: drawBmi,
  macros: drawMacros,
  energy: drawEnergy,
  weight: drawWeight,
  water: drawWater,
  "heart-rate": drawHeartRate,
};

export async function generateCalculatorImage(model) {
  const logo = await loadLogo();
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Calculator image canvas unavailable");

  // System Arial resolves locally. The icon paths are part of the JS bundle.
  drawFrame(ctx, model, logo);
  if (!model.primary) drawNeutral(ctx, model);
  else {
    const draw = model.kind === "one-rm" ? drawStrength : drawResult[model.visual?.kind] ?? drawMetric;
    draw(ctx, model);
    paragraph(ctx, model.note, INNER, 826, 31, 40, SLATE);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Calculator PNG encoding failed")), "image/png");
  });
}
