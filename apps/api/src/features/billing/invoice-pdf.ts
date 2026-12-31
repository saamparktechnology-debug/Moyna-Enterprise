import { detailRows } from '@erp/contracts';
import type { DocumentCompany, Invoice } from '@erp/contracts';
import {
  INNER,
  FRAME,
  PALETTE,
  boxLineSize,
  drawFrame,
  drawLetterhead,
  drawRoundRect,
  drawWatermark,
  ruledLine,
} from './letterhead.js';
import {
  PAGE_WIDTH,
  Page,
  amountInWords,
  assemblePdf,
  fit,
  inr,
  textWidth,
  wordsUpper,
  wrap,
} from './pdf-kit.js';
import type { PdfParty } from './pdf-kit.js';
import { drawBodyProducts } from './product-pdf.js';

export { amountInWords };
export type { PdfParty };

/** The table's columns: Sl, Description, HSN/SAC, Quantity, Rate, Discount, Amount. Each entry is where the column starts. */
const COL = {
  sl: INNER.left,
  desc: 54,
  hsn: 262,
  qty: 312,
  rate: 356,
  disc: 426,
  amount: 490,
  end: INNER.right,
};
const ROW = 12;
const TABLE_HEAD_TOP = 602;
const BODY_TOP_FIRST = TABLE_HEAD_TOP - 23;
const BODY_TOP_OTHER = 758;
const TOTALS_TOP = 216;
const BODY_BOTTOM_OTHER = 68;

const RED = [0.8, 0.12, 0.12] as const;

/** The mobile number and address of the business, plus a company with no details at all. */
const EMPTY_COMPANY: DocumentCompany = {
  name: 'Invoice',
  proprietor: null,
  address: null,
  phone: null,
  gstin: null,
  tagline: null,
  terms: null,
};

/** One tax amount in paise, so rows can be added without any rounding. */
const paise = (amount: string): number => Math.round(Number(amount) * 100);
const money = (paiseAmount: number): string => (paiseAmount / 100).toFixed(2);
const half = (rate: string | null): string => {
  const value = Number(rate ?? 0) / 2;
  return Number.isInteger(value * 10) ? String(value) : value.toFixed(2);
};

interface TaxRow {
  label: string;
  value: string;
}

/** The GST rows under the table: one pair (CGST and SGST, or IGST) for each rate the invoice has. */
function taxRows(invoice: Invoice): TaxRow[] {
  const rates = [...new Set(invoice.lines.map((line) => line.taxRate ?? '0.00'))].sort(
    (a, b) => Number(a) - Number(b),
  );
  if (rates.length <= 1) {
    const rate = rates[0] ?? null;
    return invoice.interState
      ? [{ label: `I.G.S.T (${Number(rate ?? 0)}%) Rs.`, value: invoice.igstAmount }]
      : [
          { label: `C.G.S.T (${half(rate)}%) Rs.`, value: invoice.cgstAmount },
          { label: `S.G.S.T (${half(rate)}%) Rs.`, value: invoice.sgstAmount },
        ];
  }
  const rows: TaxRow[] = [];
  for (const rate of rates) {
    const lines = invoice.lines.filter((line) => (line.taxRate ?? '0.00') === rate);
    const sum = (pick: (line: Invoice['lines'][number]) => string): string =>
      money(lines.reduce((total, line) => total + paise(pick(line)), 0));
    if (invoice.interState)
      rows.push({
        label: `I.G.S.T (${Number(rate)}%) Rs.`,
        value: sum((line) => line.igstAmount),
      });
    else
      rows.push(
        { label: `C.G.S.T (${half(rate)}%) Rs.`, value: sum((line) => line.cgstAmount) },
        { label: `S.G.S.T (${half(rate)}%) Rs.`, value: sum((line) => line.sgstAmount) },
      );
  }
  return rows;
}

/** A vehicle (HSN 8701 to 8716) carries a chassis number; anything else a serial number. */
const isVehicle = (line: Invoice['lines'][number]): boolean =>
  /^87(0[1-9]|1[0-6])/.test(line.hsnCode ?? '');

/** One printed row in the description column of an invoice line. */
interface BodyRow {
  text: string;
  size: number;
  arrow?: boolean;
  qty?: string;
  /** Where the line's own price, amount and quantity go. */
  main?: 'name';
  indent?: number;
}

const DESC_WIDTH = COL.hsn - COL.desc - 8;

/** The rows an invoice line takes in the description column: its name, its details, and the serial number. */
function rowsFor(line: Invoice['lines'][number]): BodyRow[] {
  const title = line.isFreeGift ? `${line.itemName} (FREE GIFT)` : line.itemName;
  const titlePieces = wrap(title, Math.floor(DESC_WIDTH / 1.12), 10, true);
  const rows: BodyRow[] = (titlePieces.length > 0 ? titlePieces : [title]).map((piece, idx) => ({
    text: piece,
    size: 10,
    ...(idx === 0 ? { main: 'name' as const } : {}),
  }));
  const serial: BodyRow | null = line.serialNo
    ? { text: `${isVehicle(line) ? 'CH No' : 'S/N'}- ${line.serialNo}`, size: 10 }
    : null;
  const details = detailRows(line.details);
  let placed = false;
  for (const detail of details) {
    if (detail.text.toLowerCase() === '@serial') {
      if (serial) rows.push(serial);
      placed = true;
      continue;
    }
    const indent = detail.arrow ? 12 : 0;
    const pieces = wrap(detail.text, Math.floor((DESC_WIDTH - indent) / 1.1), 10, true);
    (pieces.length > 0 ? pieces : ['']).forEach((piece, index) =>
      rows.push({
        text: piece,
        size: 10,
        indent,
        ...(index === 0 && detail.arrow ? { arrow: true } : {}),
        ...(index === 0 && detail.qty !== null ? { qty: detail.qty } : {}),
      }),
    );
  }
  if (serial && !placed) rows.push(serial);
  return rows;
}
const heightOf = (line: Invoice['lines'][number]): number => rowsFor(line).length * ROW + 6;

function tableHead(page: Page, top: number): void {
  const height = 23;
  const { obsidian, brightTeal, gold, white } = PALETTE;
  const tw = INNER.right - INNER.left;
  // Deep obsidian-navy header bar with subtle top teal sheen and champagne-gold bottom rule
  page.raw(`${obsidian[0]} ${obsidian[1]} ${obsidian[2]} rg ${INNER.left} ${top - height} ${tw} ${height} re f 0 g`);
  page.withOpacity(0.18, () => {
    page.raw(`${brightTeal[0]} ${brightTeal[1]} ${brightTeal[2]} rg ${INNER.left} ${top - 5} ${tw} 5 re f 0 g`);
  });
  page.raw(`${gold[0]} ${gold[1]} ${gold[2]} rg ${INNER.left} ${top - height} ${tw} 1.8 re f 0 g`);

  const heads: [number, number, string][] = [
    [COL.sl, COL.desc, 'Sl'],
    [COL.desc, COL.hsn, 'Description'],
    [COL.hsn, COL.qty, 'HSN/SAC'],
    [COL.qty, COL.rate, 'Quantity'],
    [COL.rate, COL.disc, 'Rate'],
    [COL.disc, COL.amount, 'Discount'],
    [COL.amount, COL.end, 'Amount'],
  ];
  for (const [from, to, text] of heads) {
    const width = textWidth(text, 9) * 1.08;
    page.styled(from + (to - from - width) / 2, top - 14.5, text, 9, 'F2', white);
  }
}

/** The ruled columns of the table, from the header down to `bottom`. */
function tableColumns(page: Page, top: number, bottom: number): void {
  const { obsidian, slateBorder } = PALETTE;
  // Crisp cool slate-blue inner vertical dividers
  page.raw(`${slateBorder[0]} ${slateBorder[1]} ${slateBorder[2]} RG 0.65 w`);
  for (const x of [COL.desc, COL.hsn, COL.qty, COL.rate, COL.disc, COL.amount]) {
    page.raw(`${x} ${top - 23} m ${x} ${bottom} l S`);
  }
  // Deep navy outer left/right/bottom table frame
  page.raw(`${obsidian[0]} ${obsidian[1]} ${obsidian[2]} RG 0.9 w`);
  page.raw(`${INNER.left} ${top - 23} m ${INNER.left} ${bottom} l S`);
  page.raw(`${INNER.right} ${top - 23} m ${INNER.right} ${bottom} l S`);
  page.raw(`${INNER.left} ${bottom} m ${INNER.right} ${bottom} l S 0 G`);
}

/**
 * Builds an A4 invoice as a PDF in the layout of the business's own printed invoice: a ruled frame, the company name in
 * large letters with the proprietor, GSTIN and address, the buyer on the left and the date and invoice number in a box on
 * the right, a table of Sl, Description, HSN/SAC, Quantity, Rate and Amount, the value in words, the GST rows, the round
 * off and the total, and the customer's signature and the company's at the foot. It uses only the standard PDF fonts.
 */
export function buildInvoicePdf(
  invoice: Invoice,
  company: DocumentCompany = EMPTY_COMPANY,
): Buffer {
  const gst = invoice.type === 'GST';
  const heading = { ...company, name: company.name || 'Invoice' };
  const { obsidian, deepNavy, teal, gold, crimson, emerald, mist, softIce, slateBorder, white } =
    PALETTE;

  // Which lines go on which page. The totals need the room under the table on the last page.
  const chunks: Invoice['lines'][] = [[]];
  let used = 0;
  for (const line of invoice.lines) {
    const room = (chunks.length === 1 ? BODY_TOP_FIRST : BODY_TOP_OTHER) - BODY_BOTTOM_OTHER;
    if (used + heightOf(line) > room) {
      chunks.push([]);
      used = 0;
    }
    chunks[chunks.length - 1]?.push(line);
    used += heightOf(line);
  }
  const lastTop = chunks.length === 1 ? BODY_TOP_FIRST : BODY_TOP_OTHER;
  if (used > lastTop - TOTALS_TOP - 8) chunks.push([]);

  const pages: Page[] = [];
  chunks.forEach((rows, pageIndex) => {
    const page = new Page();
    pages.push(page);
    const isLast = pageIndex === chunks.length - 1;
    drawWatermark(page, heading);
    drawFrame(page);
    let tableTop: number;
    let bodyTop: number;
    if (pageIndex === 0) {
      drawLetterhead(page, heading, gst ? 'GST INVOICE' : 'INVOICE', gst, invoice.branchGstin);


      // Left: Rounded Buyer Card with soft drop shadow, dual teal/gold accent bar & BILL TO badge
      const buyerCardW = 372;
      const buyerCardY = 610;
      const buyerCardH = 72;
      drawRoundRect(page, INNER.left + 2, buyerCardY - 2, buyerCardW, buyerCardH, 6, {
        fill: obsidian,
        fillOpacity: 0.08,
      });
      drawRoundRect(page, INNER.left, buyerCardY, buyerCardW, buyerCardH, 6, {
        fill: mist,
        stroke: slateBorder,
        strokeWidth: 0.7,
      });
      // Dual teal + gold vertical accent strip on left inside card
      page.raw(`${teal[0]} ${teal[1]} ${teal[2]} rg ${INNER.left} ${buyerCardY + 4} 3.6 ${buyerCardH - 8} re f`);
      page.raw(`${gold[0]} ${gold[1]} ${gold[2]} rg ${INNER.left + 3.6} ${buyerCardY + 4} 1.0 ${buyerCardH - 8} re f 0 g`);
      // Compact BILL TO pill label at top-left
      drawRoundRect(page, INNER.left + 10, buyerCardY + buyerCardH - 14.5, 46, 11.5, 5.75, {
        fill: teal,
      });
      page.styled(INNER.left + 16, buyerCardY + buyerCardH - 11.4, 'BILL TO', 6.8, 'F2', white);
      if (invoice.status !== 'ISSUED') {
        const statusText = fit(
          invoice.status === 'DRAFT'
            ? 'DRAFT - this is not a valid invoice'
            : `CANCELLED - ${invoice.cancelReason ?? 'no reason given'}`,
          280,
          7.6,
        );
        const statusW = Math.min(buyerCardW - 68, textWidth(statusText, 7.6) * 1.12 + 14);
        drawRoundRect(page, INNER.left + 62, buyerCardY + buyerCardH - 14.5, statusW, 11.5, 5.75, {
          fill: [0.99, 0.92, 0.92],
          stroke: crimson,
          strokeWidth: 0.65,
        });
        page.styled(INNER.left + 69, buyerCardY + buyerCardH - 11.4, statusText, 7.6, 'F2', RED);
      }

      const buyerWidth = buyerCardW - 18;
      const buyerPhones = [invoice.customerPhone, invoice.customerSecondaryPhone]
        .filter(Boolean)
        .join(' / ');
      ruledLine(
        page,
        INNER.left + 10,
        buyerCardY + 44,
        192,
        `Buyer's name - ${invoice.customerName}`,
      );
      ruledLine(
        page,
        INNER.left + 206,
        buyerCardY + 44,
        158,
        `Mob:- ${buyerPhones}`,
      );
      ruledLine(
        page,
        INNER.left + 10,
        buyerCardY + 26,
        buyerWidth,
        `Address- ${invoice.customerAddress ?? ''}`,
      );
      const extra = [
        gst && invoice.customerGstin ? `GSTIN- ${invoice.customerGstin}` : null,
        gst && invoice.interState && invoice.placeOfSupply
          ? `Place of supply: ${invoice.placeOfSupply}`
          : null,
      ]
        .filter(Boolean)
        .join('    ');
      if (extra) page.text(INNER.left + 10, buyerCardY + 10, fit(extra, buyerWidth, 8.8), 8.8, true);

      // Right: Rounded Metadata Card with soft shadow & obsidian header cap
      const boxX = INNER.left + buyerCardW + 8;
      const boxW = INNER.right - boxX;
      const boxY = 610;
      const boxH = 72;
      drawRoundRect(page, boxX + 2, boxY - 2, boxW, boxH, 6, {
        fill: obsidian,
        fillOpacity: 0.09,
      });
      drawRoundRect(page, boxX, boxY, boxW, boxH, 6, {
        fill: white,
        stroke: deepNavy,
        strokeWidth: 0.8,
      });
      // Deep obsidian top cap inside card
      page.raw(`${obsidian[0]} ${obsidian[1]} ${obsidian[2]} rg ${boxX} ${boxY + boxH - 13} ${boxW} 13 re f`);
      page.raw(`${gold[0]} ${gold[1]} ${gold[2]} rg ${boxX} ${boxY + boxH - 14.2} ${boxW} 1.2 re f 0 g`);
      page.styled(boxX + 7, boxY + boxH - 9.8, 'INVOICE DETAILS', 7.2, 'F2', white);
      // Subtle alternating bands inside metadata card
      page.raw(`${mist[0]} ${mist[1]} ${mist[2]} rg ${boxX + 0.8} ${boxY + 28} ${boxW - 1.6} 14 re f 0 g`);
      page.raw(`${mist[0]} ${mist[1]} ${mist[2]} rg ${boxX + 0.8} ${boxY + 1} ${boxW - 1.6} 13 re f 0 g`);

      page.text(boxX + 7, boxY + 46, `Date:- ${invoice.issuedOn ?? '-'}`, 9.2, true);
      const numberLine = `Invoice No:- ${invoice.invoiceNo ?? 'not yet numbered'}`;
      const numSize = numberLine.length > 24 ? 7.8 : boxLineSize(numberLine);
      page.text(boxX + 7, boxY + 32, fit(numberLine, Math.floor((boxW - 12) / 1.08), numSize), numSize, true);
      page.text(boxX + 7, boxY + 18, 'Vehicle No:-', 9.2, true);
      if (invoice.dueDate) page.text(boxX + 7, boxY + 5, `Due:- ${invoice.dueDate}`, 8.8, true);

      tableTop = TABLE_HEAD_TOP;
      bodyTop = BODY_TOP_FIRST;
    } else {
      page.text(
        INNER.left + 4,
        FRAME.top - 22,
        `${company.name} - ${invoice.invoiceNo ?? 'Draft invoice'} (continued)`,
        10,
        true,
      );
      tableTop = FRAME.top - 34;
      bodyTop = BODY_TOP_OTHER;
    }
    tableHead(page, tableTop);
    const bodyBottom = isLast ? TOTALS_TOP : BODY_BOTTOM_OTHER;

    let y = bodyTop - 14;
    const firstNumber = chunks.slice(0, pageIndex).reduce((sum, chunk) => sum + chunk.length, 0);
    rows.forEach((line, index) => {
      const body = rowsFor(line);
      if (index % 2 === 1) {
        const stripeH = body.length * ROW + 2;
        page.raw(
          `${mist[0]} ${mist[1]} ${mist[2]} rg ${(INNER.left + 0.6).toFixed(2)} ${(y - stripeH + 10).toFixed(2)} ${(INNER.right - INNER.left - 1.2).toFixed(2)} ${stripeH.toFixed(2)} re f 0 g`,
        );
      }
      // A line with details shows its own quantity beside the serial number, as on the printed form.
      const qtyAt =
        detailRows(line.details).length > 0 && line.serialNo
          ? body.findIndex((row) => row.text.startsWith('CH No') || row.text.startsWith('S/N'))
          : 0;
      body.forEach((row, rowIndex) => {
        if (rowIndex === 0) {
          page.text(COL.sl + 5, y, String(firstNumber + index + 1), 9, true);
          if (gst && line.hsnCode) page.text(COL.hsn + 4, y, line.hsnCode, 9, true);
          page.right(
            COL.disc - 4,
            y,
            line.isFreeGift ? 'FREE' : inr(line.unitPrice),
            9,
            true,
          );
          page.right(
            COL.amount - 4,
            y,
            !line.isFreeGift && Number(line.discountAmount) > 0 ? inr(line.discountAmount) : '-',
            9,
            true,
          );
          page.right(COL.end - 4, y, inr(line.taxableAmount), 9, true);
        }
        if (row.arrow) page.arrow(COL.desc + 6, y, 7);
        page.text(
          COL.desc + 4 + (row.indent ?? 0),
          y,
          fit(row.text, Math.floor((DESC_WIDTH - (row.indent ?? 0)) / (row.size >= 10 ? 1.1 : 1)), row.size),
          row.size,
          row.size >= 10,
        );
        const qty = row.qty ?? (rowIndex === Math.max(qtyAt, 0) ? String(line.qty) : undefined);
        if (qty !== undefined) page.text(COL.qty + 16, y, qty, 9, true);
        y -= ROW;
      });
      y -= 6;
    });
    tableColumns(page, tableTop, bodyBottom);

    // Subtle showroom stage accent line beneath product showcase area
    if (y - bodyBottom > 46) {
      page.withOpacity(0.18, () => {
        page.raw(`${softIce[0]} ${softIce[1]} ${softIce[2]} rg ${COL.desc + 10} ${bodyBottom + 2} ${COL.amount - COL.desc - 20} 14 re f 0 g`);
      });
    }

    // Product pictures in the empty part of the table, under the last item.
    drawBodyProducts(page, {
      left: COL.desc + 8,
      right: COL.amount - 8,
      top: y - 4,
      bottom: bodyBottom + 4,
    });

    if (isLast) {
      // Left: Total Value in Words callout strip + Payment Details rounded card + Free Servicing + Terms
      const ps = invoice.paymentSummary;
      const leftPanelW = 318;
      const words = wrap(`Total Value (in Word)- ${wordsUpper(invoice.total)}`, leftPanelW - 14, 8.6, true);
      const wordLines = words.slice(0, ps ? 2 : 3);
      const wordBoxH = wordLines.length * 11 + 8;
      const wordBoxY = TOTALS_TOP - 4 - wordBoxH;

      drawRoundRect(page, INNER.left, wordBoxY, leftPanelW, wordBoxH, 4, {
        fill: mist,
        stroke: slateBorder,
        strokeWidth: 0.6,
      });
      page.raw(`${gold[0]} ${gold[1]} ${gold[2]} rg ${INNER.left} ${wordBoxY + 2} 3 ${wordBoxH - 4} re f 0 g`);
      wordLines.forEach((text, index) =>
        page.styled(INNER.left + 8, wordBoxY + wordBoxH - 11.5 - index * 11, text, 8.6, 'F2', obsidian),
      );

      if (ps) {
        const payCardTop = wordBoxY - 5;
        const payCardH = Math.min(62, payCardTop - 126);
        const payCardY = payCardTop - payCardH;
        drawRoundRect(page, INNER.left, payCardY, leftPanelW, payCardH, 4, {
          fill: white,
          stroke: slateBorder,
          strokeWidth: 0.6,
        });
        page.raw(`${teal[0]} ${teal[1]} ${teal[2]} rg ${INNER.left} ${payCardY + 2} 3 ${payCardH - 4} re f 0 g`);

        let py = payCardTop - 11;
        page.styled(INNER.left + 8, py, 'Payment Details:', 8.5, 'F2', deepNavy);
        // Color-coded Paid / Due inline summary on the same header row or right below
        py -= 11;
        const paidLabel = `Paid: Rs. ${inr(ps.paid)}`;
        const credLabel = Number(ps.credited) > 0 ? `  |  Credited: Rs. ${inr(ps.credited)}` : '';
        const dueLabel = `Due: Rs. ${inr(ps.due)}`;
        page.styled(INNER.left + 8, py, fit(`${paidLabel}${credLabel}`, 200, 8.5), 8.5, 'F2', emerald);
        const dueColor = Number(ps.due) > 0 ? crimson : emerald;
        page.styled(
          INNER.left + leftPanelW - 8 - textWidth(dueLabel, 8.5) * 1.1,
          py,
          dueLabel,
          8.5,
          'F2',
          dueColor,
        );
        py -= 10.5;
        if (ps.payments.length === 0) {
          page.text(INNER.left + 8, py, 'Mode: Unpaid (no payments recorded yet)', 7.8);
        } else {
          const shown = ps.payments.slice(0, 3);
          for (const entry of shown) {
            const ref = entry.reference ? ` [${entry.reference}]` : '';
            const line = `${entry.paidOn} - ${entry.modeName} (${entry.receiptNo})${ref}: Rs. ${inr(entry.amount)}`;
            page.text(INNER.left + 8, py, fit(line, leftPanelW - 16, 7.8), 7.8);
            py -= 10;
          }
          if (ps.payments.length > 3) {
            page.text(INNER.left + 8, py, `+${ps.payments.length - 3} more payment(s)`, 7.8);
          }
        }
        const serviceCount = invoice.freeServiceCount ?? invoice.freeServices?.length ?? 0;
        if (serviceCount > 0) {
          const planLabel = invoice.servicePlanName ? `${invoice.servicePlanName} - ` : '';
          const serviceText = `Free Servicing: ${planLabel}${serviceCount} free ${serviceCount === 1 ? 'service' : 'services'}${invoice.freeServiceNotes ? ` (${invoice.freeServiceNotes})` : ''}`;
          page.styled(INNER.left + 4, 117, fit(serviceText, leftPanelW, 8), 8, 'F2', teal);
        }
        if (company.terms)
          wrap(`1. ${company.terms}`, leftPanelW, 8.3, true)
            .slice(0, 2)
            .forEach((text, index) =>
              page.text(INNER.left + 4, 105 - index * 9.8, text, 8.3, true),
            );
      } else {
        const serviceCount = invoice.freeServiceCount ?? invoice.freeServices?.length ?? 0;
        if (serviceCount > 0) {
          const planLabel = invoice.servicePlanName ? `${invoice.servicePlanName} - ` : '';
          const serviceText = `Free Servicing: ${planLabel}${serviceCount} free ${serviceCount === 1 ? 'service' : 'services'}${invoice.freeServiceNotes ? ` (${invoice.freeServiceNotes})` : ''}`;
          page.styled(INNER.left + 4, wordBoxY - 18, fit(serviceText, leftPanelW, 8.8), 8.8, 'F2', teal);
        }
        if (company.terms) {
          wrap(`1. ${company.terms}`, leftPanelW, 9.2, true)
            .slice(0, 3)
            .forEach((text, index) =>
              page.text(INNER.left + 4, wordBoxY - 36 - index * 12, text, 9.2, true),
            );
        }
      }

      // Right: GST rows + Round Off inside a crisp rounded summary card + floating Obsidian/Gold Total bar
      const gstRows = gst ? taxRows(invoice) : [];
      const rows2: TaxRow[] = [
        ...gstRows,
        {
          label: 'Round Off',
          value:
            invoice.roundOff.startsWith('-') || invoice.roundOff.startsWith('+')
              ? invoice.roundOff
              : `+${invoice.roundOff}`,
        },
      ];
      const rowHeight = rows2.length > 4 ? 17 : 21;
      const left = 358;
      const rightW = INNER.right - left;
      const cardTop = TOTALS_TOP - 4;
      const rowsTotalH = rows2.length * rowHeight;

      // Soft shadow behind tax breakdown box
      drawRoundRect(page, left + 2, cardTop - rowsTotalH - 2, rightW, rowsTotalH, 4, {
        fill: obsidian,
        fillOpacity: 0.06,
      });
      drawRoundRect(page, left, cardTop - rowsTotalH, rightW, rowsTotalH, 4, {
        fill: white,
        stroke: slateBorder,
        strokeWidth: 0.75,
      });

      let top = cardTop;
      rows2.forEach((row, idx) => {
        if (idx % 2 === 1) {
          page.raw(`${mist[0]} ${mist[1]} ${mist[2]} rg ${left + 0.8} ${top - rowHeight + 0.5} ${rightW - 1.6} ${rowHeight - 1} re f 0 g`);
        }
        if (idx > 0) {
          page.raw(`${slateBorder[0]} ${slateBorder[1]} ${slateBorder[2]} RG 0.5 w ${left + 2} ${top} m ${INNER.right - 2} ${top} l S 0 G`);
        }
        page.text(left + 7, top - rowHeight + 7, row.label, 9.5, true);
        page.right(INNER.right - 7, top - rowHeight + 7, inr(row.value), 9.5, true);
        top -= rowHeight;
      });

      // Premium rounded Obsidian + Gold Total Invoice RS. highlight bar with drop shadow
      const totalBarH = 26;
      const totalBarY = top - totalBarH - 4;
      drawRoundRect(page, left + 2, totalBarY - 2, rightW, totalBarH, 5, {
        fill: obsidian,
        fillOpacity: 0.25,
      });
      drawRoundRect(page, left, totalBarY, rightW, totalBarH, 5, {
        fill: obsidian,
        stroke: gold,
        strokeWidth: 1.1,
      });
      // Subtle teal sheen strip on top edge of total bar
      page.withOpacity(0.22, () => {
        page.raw(`${teal[0]} ${teal[1]} ${teal[2]} rg ${left + 2} ${totalBarY + totalBarH - 5} ${rightW - 4} 3.5 re f 0 g`);
      });
      page.styled(left + 8, totalBarY + 9, 'Total Invoice RS.', 10, 'F2', white);
      const totStr = inr(invoice.total);
      page.styled(
        INNER.right - 8 - textWidth(totStr, 11) * 1.1,
        totalBarY + 8.5,
        totStr,
        11,
        'F2',
        PALETTE.paleGold,
      );

      page.styled(left + (rightW - 36) / 2, totalBarY - 14, 'E & O.E', 9, 'F2', deepNavy);

      // Architectural signature rules with gold end-accents above footer wave crest
      const foot = 74;
      page.raw(`${deepNavy[0]} ${deepNavy[1]} ${deepNavy[2]} RG 0.75 w ${INNER.left + 4} ${foot + 12} m ${INNER.left + 136} ${foot + 12} l S 0 G`);
      page.raw(`${gold[0]} ${gold[1]} ${gold[2]} rg ${INNER.left + 4} ${foot + 10.8} 3 2.4 re f 0 g`);
      page.styled(INNER.left + 4, foot, 'Customer Signature', 9, 'F2', deepNavy);

      const forCompany = `For ${company.name.toUpperCase()}`;
      const forSize = forCompany.length > 26 ? 8.5 : 9.5;
      const forText = fit(forCompany, 175, forSize);
      // Helvetica-Bold uppercase glyphs average ~0.72em (W/M up to 0.94em), wider than textWidth()'s 0.55em fallback.
      const estBoldWidth = [...forText].reduce(
        (sum, ch) =>
          sum +
          (/[MW]/.test(ch)
            ? 0.9
            : /[A-Z]/.test(ch)
              ? 0.72
              : ch === ' '
                ? 0.28
                : 0.56) *
            forSize,
        0,
      );
      const sigRuleW = Math.min(220, Math.max(140, estBoldWidth + 8));
      page.raw(`${deepNavy[0]} ${deepNavy[1]} ${deepNavy[2]} RG 0.75 w ${(INNER.right - 6 - sigRuleW).toFixed(2)} ${foot + 12} m ${INNER.right - 6} ${foot + 12} l S 0 G`);
      page.raw(`${gold[0]} ${gold[1]} ${gold[2]} rg ${INNER.right - 9} ${foot + 10.8} 3 2.4 re f 0 g`);
      page.styled(
        INNER.right - 6 - estBoldWidth,
        foot,
        forText,
        forSize,
        'F2',
        deepNavy,
      );
    } else {
      page.text(INNER.right - 130, BODY_BOTTOM_OTHER - 14, 'Continued on next page', 8);
    }
    if (chunks.length > 1)
      page.styled(
        (PAGE_WIDTH - 54) / 2,
        FRAME.bottom + 8,
        `Page ${pageIndex + 1} of ${chunks.length}`,
        7.5,
        'F2',
        white,
      );
  });

  return assemblePdf(pages);
}
