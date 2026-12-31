import { DEFAULT_COMPANY_LOGO, formatCompanyPhones, type DocumentCompany } from '@erp/contracts';
import { PAGE_HEIGHT, PAGE_WIDTH, Page, fit, serifWidth, textWidth } from './pdf-kit.js';
import type { Rgb } from './pdf-kit.js';
import { parseImage } from './pdf-image.js';

/** The edges of the printed frame: every invoice, credit note and receipt is drawn inside a ruled border. */
export const FRAME = { left: 24, right: PAGE_WIDTH - 24, bottom: 24, top: PAGE_HEIGHT - 24 };
/** The inner edge of the content, one step inside the frame. */
export const INNER = { left: 32, right: PAGE_WIDTH - 32 };

export const PALETTE = {
  obsidian: [0.035, 0.115, 0.185] as Rgb,
  deepNavy: [0.055, 0.175, 0.275] as Rgb,
  royalBlue: [0.08, 0.30, 0.48] as Rgb,
  teal: [0.03, 0.49, 0.53] as Rgb,
  brightTeal: [0.12, 0.66, 0.68] as Rgb,
  gold: [0.85, 0.68, 0.24] as Rgb,
  paleGold: [0.98, 0.92, 0.72] as Rgb,
  crimson: [0.78, 0.13, 0.17] as Rgb,
  emerald: [0.06, 0.47, 0.34] as Rgb,
  softIce: [0.935, 0.962, 0.982] as Rgb,
  mist: [0.965, 0.980, 0.990] as Rgb,
  slateBorder: [0.76, 0.83, 0.89] as Rgb,
  slateText: [0.28, 0.36, 0.44] as Rgb,
  white: [1, 1, 1] as Rgb,
};

const WATERMARK_BLUE: Rgb = [0.915, 0.945, 0.972];
const WATERMARK_GREEN: Rgb = [0.895, 0.950, 0.935];
const WATERMARK_GREY: Rgb = [0.915, 0.935, 0.955];

/** Returns a PDF path string for a rounded rectangle with radius `r`. */
export function roundRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const rad = Math.min(r, w / 2, h / 2);
  const k = rad * 0.5523;
  const x1 = x + w;
  const y1 = y + h;
  const f = (n: number) => n.toFixed(2);
  return (
    `${f(x + rad)} ${f(y)} m ` +
    `${f(x1 - rad)} ${f(y)} l ` +
    `${f(x1 - rad + k)} ${f(y)} ${f(x1)} ${f(y + rad - k)} ${f(x1)} ${f(y + rad)} c ` +
    `${f(x1)} ${f(y1 - rad)} l ` +
    `${f(x1)} ${f(y1 - rad + k)} ${f(x1 - rad + k)} ${f(y1)} ${f(x1 - rad)} ${f(y1)} c ` +
    `${f(x + rad)} ${f(y1)} l ` +
    `${f(x + rad - k)} ${f(y1)} ${f(x)} ${f(y1 - rad + k)} ${f(x)} ${f(y1 - rad)} c ` +
    `${f(x)} ${f(y + rad)} l ` +
    `${f(x)} ${f(y + rad - k)} ${f(x + rad - k)} ${f(y)} ${f(x + rad)} ${f(y)} c h`
  );
}

/** Draws a filled (and optionally stroked) rounded rectangle. */
export function drawRoundRect(
  page: Page,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  opts: { fill?: Rgb; stroke?: Rgb; strokeWidth?: number; fillOpacity?: number } = {},
): void {
  const path = roundRectPath(x, y, w, h, r);
  if (opts.fill) {
    const [cr, cg, cb] = opts.fill;
    const drawFill = () => page.raw(`${cr} ${cg} ${cb} rg ${path} f 0 g`);
    if (opts.fillOpacity !== undefined && opts.fillOpacity < 1) {
      page.withOpacity(opts.fillOpacity, drawFill);
    } else {
      drawFill();
    }
  }
  if (opts.stroke) {
    const [sr, sg, sb] = opts.stroke;
    const sw = opts.strokeWidth ?? 0.8;
    page.raw(`${sr} ${sg} ${sb} RG ${sw} w ${path} S 0 G`);
  }
}

/** Draws a regular hexagon centered at (cx, cy) with outer radius r. */
function drawHexagon(
  page: Page,
  cx: number,
  cy: number,
  r: number,
  rgb: Rgb,
  mode: 'fill' | 'stroke',
  strokeWidth = 0.7,
): void {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + r * Math.cos(angle);
    const py = cy + r * Math.sin(angle);
    pts.push(`${px.toFixed(2)} ${py.toFixed(2)} ${i === 0 ? 'm' : 'l'}`);
  }
  if (mode === 'fill') {
    page.raw(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${pts.join(' ')} h f 0 g`);
  } else {
    page.raw(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${strokeWidth} w ${pts.join(' ')} h S 0 G`);
  }
}

/** Draws a smooth circle centered at (cx, cy) with radius r. */
function drawCircleStroke(page: Page, cx: number, cy: number, r: number, rgb: Rgb, sw = 0.7): void {
  const k = r * 0.5523;
  const f = (n: number) => n.toFixed(2);
  page.raw(
    `${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${sw} w ` +
      `${f(cx - r)} ${f(cy)} m ` +
      `${f(cx - r)} ${f(cy + k)} ${f(cx - k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c ` +
      `${f(cx + k)} ${f(cy + r)} ${f(cx + r)} ${f(cy + k)} ${f(cx + r)} ${f(cy)} c ` +
      `${f(cx + r)} ${f(cy - k)} ${f(cx + k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c ` +
      `${f(cx - k)} ${f(cy - r)} ${f(cx - r)} ${f(cy - k)} ${f(cx - r)} ${f(cy)} c S 0 G`,
  );
}

/**
 * Advanced vector background artwork:
 * - Precision guilloche-style parallel Bezier wave mesh across the mid-lower canvas
 * - Layered translucent EV hexagon honeycomb motif along the right edge
 * - Concentric orbital rings + fine architectural side rail
 * - 4-layer sweeping obsidian/royal/teal/gold Bezier wave footer with emblem & tagline
 */
export function drawBackgroundGraphics(page: Page): void {
  const { left, right, bottom, top } = FRAME;
  const w = right - left;
  const { obsidian, deepNavy, royalBlue, teal, brightTeal, gold, softIce, white } = PALETTE;

  // 1. Soft diagonal light-wash bands across the page body
  page.withOpacity(0.055, () => {
    page.raw(
      `${teal[0]} ${teal[1]} ${teal[2]} rg ` +
        `${left} 298 m ` +
        `${left + w * 0.30} 366 ${left + w * 0.64} 244 ${right} 336 c ` +
        `${right} 286 l ` +
        `${left + w * 0.64} 200 ${left + w * 0.30} 322 ${left} 254 c h f`,
    );
  });
  page.withOpacity(0.04, () => {
    page.raw(
      `${royalBlue[0]} ${royalBlue[1]} ${royalBlue[2]} rg ` +
        `${left} 250 m ` +
        `${left + w * 0.36} 312 ${left + w * 0.68} 206 ${right} 284 c ` +
        `${right} 250 l ` +
        `${left + w * 0.68} 178 ${left + w * 0.36} 284 ${left} 222 c h f`,
    );
  });

  // 2. Guilloche-inspired parallel flowing silk curves (6 fine harmonic strands)
  for (let i = 0; i < 6; i++) {
    const dy = i * 5.5;
    const color = i % 2 === 0 ? teal : gold;
    const alpha = i % 2 === 0 ? 0.11 - i * 0.01 : 0.15 - i * 0.015;
    page.withOpacity(Math.max(0.04, alpha), () => {
      page.raw(
        `${color[0]} ${color[1]} ${color[2]} RG 0.55 w ` +
          `${left} ${(296 - dy).toFixed(1)} m ` +
          `${(left + w * 0.30).toFixed(1)} ${(364 - dy * 1.15).toFixed(1)} ` +
          `${(left + w * 0.64).toFixed(1)} ${(242 - dy * 0.85).toFixed(1)} ` +
          `${right} ${(334 - dy).toFixed(1)} c S`,
      );
    });
  }

  // 3. Subtle EV-tech honeycomb hexagonal cluster near right mid-lower canvas
  const hexCenters: [number, number, number, boolean][] = [
    [right - 34, 498, 16, false],
    [right - 62, 482, 16, true],
    [right - 34, 466, 16, false],
    [right - 62, 450, 16, false],
    [right - 90, 466, 16, false],
    [right - 34, 434, 16, true],
    [left + 36, 336, 14, false],
    [left + 60, 322, 14, true],
    [left + 36, 308, 14, false],
  ];
  for (const [hx, hy, hr, filled] of hexCenters) {
    if (filled) {
      page.withOpacity(0.045, () => drawHexagon(page, hx, hy, hr, teal, 'fill'));
    }
    page.withOpacity(0.09, () => drawHexagon(page, hx, hy, hr, deepNavy, 'stroke', 0.6));
  }

  // 4. Concentric orbital geometric rings on lower-right
  const cx = right - 74;
  const cy = bottom + 195;
  for (const [r, alpha] of [
    [24, 0.09],
    [42, 0.075],
    [62, 0.06],
    [82, 0.045],
  ] as const) {
    page.withOpacity(alpha, () => drawCircleStroke(page, cx, cy, r, teal, 0.75));
  }

  // 5. Architectural left accent rail (subtle dual tone)
  page.withOpacity(0.22, () => {
    page.raw(`${brightTeal[0]} ${brightTeal[1]} ${brightTeal[2]} rg ${left} ${bottom + 52} 2.8 ${top - bottom - 196} re f`);
  });
  page.withOpacity(0.35, () => {
    page.raw(`${gold[0]} ${gold[1]} ${gold[2]} rg ${left + 2.8} ${bottom + 52} 0.9 ${top - bottom - 196} re f`);
  });

  // 6. 4-layer sweeping luxury Bezier wave footer banner
  // Layer A: Soft ice mist crest
  page.raw(
    `${softIce[0]} ${softIce[1]} ${softIce[2]} rg ` +
      `${left} ${bottom} m ${right} ${bottom} l ${right} ${bottom + 28} l ` +
      `${left + w * 0.72} ${bottom + 60} ${left + w * 0.30} ${bottom + 30} ${left} ${bottom + 52} c h f`,
  );
  // Layer B: Vibrant teal sweeping right wave
  page.raw(
    `${teal[0]} ${teal[1]} ${teal[2]} rg ` +
      `${left} ${bottom} m ${right} ${bottom} l ${right} ${bottom + 18} l ` +
      `${left + w * 0.76} ${bottom + 52} ${left + w * 0.44} ${bottom + 36} ${left + w * 0.16} ${bottom} c h f`,
  );
  // Layer C: Royal sapphire mid wave
  page.raw(
    `${royalBlue[0]} ${royalBlue[1]} ${royalBlue[2]} rg ` +
      `${left} ${bottom} m ${left + w * 0.72} ${bottom} l ` +
      `${left + w * 0.54} ${bottom + 34} ${left + w * 0.28} ${bottom + 28} ${left} ${bottom + 48} c h f`,
  );
  // Layer D: Deep obsidian-navy primary foreground wave
  page.raw(
    `${obsidian[0]} ${obsidian[1]} ${obsidian[2]} rg ` +
      `${left} ${bottom} m ${left + w * 0.60} ${bottom} l ` +
      `${left + w * 0.42} ${bottom + 34} ${left + w * 0.20} ${bottom + 22} ${left} ${bottom + 42} c h f`,
  );
  // Dual champagne-gold hairline ribbons tracing the footer wave crest
  page.raw(
    `${gold[0]} ${gold[1]} ${gold[2]} RG 1.2 w ` +
      `${left} ${bottom + 43.5} m ${left + w * 0.21} ${bottom + 23.5} ${left + w * 0.44} ${bottom + 36} ${left + w * 0.62} ${bottom} c S`,
  );
  page.withOpacity(0.55, () => {
    page.raw(
      `${gold[0]} ${gold[1]} ${gold[2]} RG 0.55 w ` +
        `${left} ${bottom + 47} m ${left + w * 0.23} ${bottom + 27} ${left + w * 0.47} ${bottom + 39.5} ${left + w * 0.66} ${bottom} c S`,
    );
  });

  // Mini hex emblem + crisp white footer tagline on left wave
  drawHexagon(page, left + 16, bottom + 13.5, 5.5, gold, 'fill');
  drawHexagon(page, left + 16, bottom + 13.5, 3.0, obsidian, 'fill');
  page.styled(left + 26, bottom + 10.5, 'Thank you for your business!', 8.5, 'F2', white);

  // Subtle right-side caption inside teal wave
  const rightCap = 'Authorized EV Showroom & Service Center';
  page.styled(right - 12 - textWidth(rightCap, 7.5) * 1.02, bottom + 7.5, rightCap, 7.5, 'F1', white);

  // Reset colours to black
  page.raw('0 g 0 G');
}

/** Double-ruled showroom frame with precision gold corner brackets. */
export function drawFrame(page: Page): void {
  const { left, right, bottom, top } = FRAME;
  const { obsidian, teal, gold } = PALETTE;
  page.raw(
    `${obsidian[0]} ${obsidian[1]} ${obsidian[2]} RG 1.15 w ${left} ${bottom} ${right - left} ${top - bottom} re S`,
  );
  page.raw(
    `${teal[0]} ${teal[1]} ${teal[2]} RG 0.35 w ${left + 2.5} ${bottom + 2.5} ${right - left - 5} ${top - bottom - 5} re S`,
  );
  // Subtle gold L-brackets at all 4 corners for an executive certificate finish
  const arm = 12;
  const ins = 4.5;
  page.raw(
    `${gold[0]} ${gold[1]} ${gold[2]} RG 1.0 w ` +
      `${left + ins} ${top - ins - arm} m ${left + ins} ${top - ins} l ${left + ins + arm} ${top - ins} l S ` +
      `${right - ins - arm} ${top - ins} m ${right - ins} ${top - ins} l ${right - ins} ${top - ins - arm} l S ` +
      `${left + ins} ${bottom + ins + arm} m ${left + ins} ${bottom + ins} l ${left + ins + arm} ${bottom + ins} l S ` +
      `${right - ins - arm} ${bottom + ins} m ${right - ins} ${bottom + ins} l ${right - ins} ${bottom + ins + arm} l S 0 G`,
  );
}

/** The company name, faint and large, behind everything else on the page. Drawn first so the text stays readable. */
export function drawWatermark(page: Page, company: DocumentCompany): void {
  drawBackgroundGraphics(page);
  const words = company.name.toUpperCase().split(/\s+/).filter(Boolean);
  const first = words[0] ?? '';
  const rest = words.slice(1).join(' ');
  const size = Math.min(126, Math.floor(470 / Math.max(first.length, 1) / 0.74));
  page.styled(
    (PAGE_WIDTH - serifWidth(first, size) * 1.02) / 2,
    458,
    first,
    size,
    'F2',
    WATERMARK_BLUE,
  );
  if (rest) {
    const restSize = 44;
    page.styled(
      (PAGE_WIDTH - rest.length * restSize * 0.78) / 2,
      395,
      rest.split('').join(' '),
      restSize,
      'F2',
      WATERMARK_GREEN,
    );
  }
  if (company.tagline) {
    const tagSize = 27;
    page.styled(
      (PAGE_WIDTH - textWidth(company.tagline, tagSize)) / 2,
      344,
      company.tagline,
      tagSize,
      'F1',
      WATERMARK_GREY,
    );
  }
}

/**
 * Flagship multi-layered sweeping wave letterhead banner:
 * - 4 overlapping Bezier layers (soft ice mist, vibrant teal, royal sapphire, deep obsidian-navy)
 * - Subtle geometric dot-matrix pattern & orbital arcs glowing in the dark banner
 * - Double-trimmed gold curve + floating white rounded logo card with drop shadow
 * - Rounded crimson document-type pill, translucent phone glass pill, crisp white serif title,
 *   pale-gold proprietor subtitle, gold-bordered rounded GSTIN pill, and centered address.
 */
export function drawLetterhead(
  page: Page,
  company: DocumentCompany,
  label: string,
  showGstin: boolean,
  gstin: string | null,
): number {
  const { left, right, top } = FRAME;
  const w = right - left;
  const bottom = 690;
  const { obsidian, royalBlue, teal, brightTeal, gold, paleGold, crimson, softIce, white, deepNavy } =
    PALETTE;

  // 1. Soft ice mist flowing under-wave
  page.raw(
    `${softIce[0]} ${softIce[1]} ${softIce[2]} rg ` +
      `${left} ${top} m ${right} ${top} l ${right} ${bottom - 2} l ` +
      `${left + w * 0.70} ${bottom - 18} ${left + w * 0.28} ${bottom + 18} ${left} ${bottom + 6} c h f`,
  );

  // 2. Vibrant teal sweeping left-to-right wave
  page.raw(
    `${teal[0]} ${teal[1]} ${teal[2]} rg ` +
      `${left} ${top} m ${right} ${top} l ${right} ${bottom + 10} l ` +
      `${left + w * 0.68} ${bottom + 24} ${left + w * 0.26} ${bottom - 10} ${left} ${bottom + 16} c h f`,
  );

  // 3. Royal sapphire mid-sweep layer
  page.raw(
    `${royalBlue[0]} ${royalBlue[1]} ${royalBlue[2]} rg ` +
      `${left + w * 0.14} ${top} m ${right} ${top} l ${right} ${bottom + 4} l ` +
      `${left + w * 0.70} ${bottom + 22} ${left + w * 0.30} ${bottom - 2} ${left + w * 0.14} ${top} c h f`,
  );

  // 4. Deep obsidian-navy primary sweeping right wave
  page.raw(
    `${obsidian[0]} ${obsidian[1]} ${obsidian[2]} rg ` +
      `${left + w * 0.21} ${top} m ${right} ${top} l ${right} ${bottom - 1} l ` +
      `${left + w * 0.72} ${bottom + 25} ${left + w * 0.36} ${bottom + 5} ${left + w * 0.21} ${top} c h f`,
  );

  // 5. Subtle glowing dot-matrix micro-grid & orbital arc accent inside the top-right dark wave
  page.withOpacity(0.14, () => {
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        const dx = right - 18 - col * 9;
        const dy = top - 34 - row * 9;
        page.raw(`${brightTeal[0]} ${brightTeal[1]} ${brightTeal[2]} rg ${dx} ${dy} 1.4 1.4 re f`);
      }
    }
  });
  page.withOpacity(0.12, () => {
    drawCircleStroke(page, right - 14, top - 12, 54, brightTeal, 0.9);
    drawCircleStroke(page, right - 14, top - 12, 74, gold, 0.6);
  });

  // 6. Dual champagne-gold curves tracing the wave crest
  page.raw(
    `${gold[0]} ${gold[1]} ${gold[2]} RG 1.45 w ` +
      `${left} ${bottom + 15.5} m ${left + w * 0.28} ${bottom - 10.5} ${left + w * 0.68} ${bottom + 23.5} ${right} ${bottom - 1.5} c S`,
  );
  page.withOpacity(0.5, () => {
    page.raw(
      `${paleGold[0]} ${paleGold[1]} ${paleGold[2]} RG 0.55 w ` +
        `${left} ${bottom + 12} m ${left + w * 0.28} ${bottom - 14} ${left + w * 0.68} ${bottom + 20} ${right} ${bottom - 5} c S 0 G`,
    );
  });

  // 7. Rounded crimson document-type pill badge (top-center-left)
  const pillW = Math.max(96, serifWidth(label, 9.5) + 22);
  const pillX = left + 128;
  drawRoundRect(page, pillX, top - 24, pillW, 17, 8.5, {
    fill: crimson,
    stroke: paleGold,
    strokeWidth: 0.6,
  });
  page.styled(pillX + 11, top - 19, label, 9.5, 'F2', white);

  // 8. Mobile number(s) top-right inside a sleek translucent glass pill
  const phones = formatCompanyPhones(company);
  if (phones) {
    const phoneText = `Mob-${phones}`;
    const phoneW = textWidth(phoneText, 9) * 1.1 + 18;
    const phoneX = Math.max(pillX + pillW + 10, right - 12 - phoneW);
    drawRoundRect(page, phoneX, top - 24, phoneW, 17, 8.5, {
      fill: white,
      fillOpacity: 0.12,
      stroke: brightTeal,
      strokeWidth: 0.55,
    });
    page.styled(phoneX + 9, top - 18.8, phoneText, 9, 'F2', white);
  }

  // 9. Floating white rounded logo card with soft drop shadow & double gold border
  const logo = parseImage(company.logoDataUrl) ?? parseImage(DEFAULT_COMPANY_LOGO);
  let headLeft = INNER.left + 8;
  if (logo) {
    const cardX = left + 13;
    const cardY = top - 90;
    const cardW = 104;
    const cardH = 76;
    // Soft drop shadow
    drawRoundRect(page, cardX + 2.5, cardY - 2.5, cardW, cardH, 8, {
      fill: obsidian,
      fillOpacity: 0.35,
    });
    // White card + outer gold rim
    drawRoundRect(page, cardX, cardY, cardW, cardH, 8, {
      fill: white,
      stroke: gold,
      strokeWidth: 1.2,
    });
    // Subtle inner teal hairline
    drawRoundRect(page, cardX + 2.5, cardY + 2.5, cardW - 5, cardH - 5, 6, {
      stroke: teal,
      strokeWidth: 0.35,
    });
    const boxW = cardW - 14;
    const boxH = cardH - 14;
    const scale = Math.min(boxW / logo.width, boxH / logo.height);
    const lw = logo.width * scale;
    const lh = logo.height * scale;
    page.image(logo, cardX + (cardW - lw) / 2, cardY + (cardH - lh) / 2, lw, lh);
    headLeft = cardX + cardW + 12;
  }

  // 10. Company Name, Proprietor, Rounded GSTIN pill, Address
  const headRight = right - 12;
  const middle = (headLeft + headRight) / 2;
  const available = headRight - headLeft - 6;
  const name = company.name.toUpperCase();
  const nameSize = Math.min(31, Math.floor(available / Math.max(name.length, 1) / 0.7));
  // Subtle dark drop shadow under company name for crisp depth
  page.withOpacity(0.45, () => {
    page.styled(middle - serifWidth(name, nameSize) / 2 + 1.2, top - 55.2, name, nameSize, 'F3', obsidian);
  });
  page.styled(middle - serifWidth(name, nameSize) / 2, top - 54, name, nameSize, 'F3', white);

  let y = top - 72;
  if (company.proprietor) {
    const line = fit(`Prop-${company.proprietor}`, available, 10.5);
    page.styled(middle - (textWidth(line, 10.5) * 1.08) / 2, y, line, 10.5, 'F2', paleGold);
    y -= 17;
  }
  const number = showGstin ? (gstin ?? company.gstin) : null;
  if (number) {
    const text = `GST IN: ${number}`;
    const width = textWidth(text, 9.5) * 1.12 + 26;
    drawRoundRect(page, middle - width / 2, y - 4.2, width, 16.5, 8.2, {
      fill: white,
      stroke: gold,
      strokeWidth: 0.9,
    });
    page.styled(middle - (textWidth(text, 9.5) * 1.1) / 2, y + 0.5, text, 9.5, 'F2', deepNavy);
    y -= 18.5;
  }
  if (company.address) {
    const line = fit(company.address, available + 16, 8.8);
    page.styled(middle - textWidth(line, 8.8) / 2, Math.max(bottom + 6, y), line, 8.8, 'F1', white);
  }
  return bottom;
}

/** The size for a line in the date and number box, so a long document number still fits inside it. */
export function boxLineSize(text: string): number {
  return text.length > 34 ? 8 : text.length > 26 ? 8.8 : 9.5;
}

/** A line of text with a subtle slate rule under it. */
export function ruledLine(page: Page, x: number, y: number, width: number, text: string): void {
  page.text(x, y, fit(text, width, 9.3), 9.3, true);
  page.raw(`0.80 0.86 0.91 RG 0.45 w ${x} ${y - 4} m ${x + width} ${y - 4} l S 0 G`);
}
