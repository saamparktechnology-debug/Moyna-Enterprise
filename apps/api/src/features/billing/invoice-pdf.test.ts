import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { DocumentCompany, Invoice } from '@erp/contracts';
import { amountInWords, buildInvoicePdf } from './invoice-pdf.js';
import { parseImage } from './pdf-image.js';
import { Page } from './pdf-kit.js';
import { drawBodyProducts, loadProductPhotos } from './product-pdf.js';

const base: Invoice = {
  id: 'i-1',
  invoiceNo: 'HQ/GI/26-27/00001',
  type: 'GST',
  status: 'ISSUED',
  branchId: 'b-1',
  branchCode: 'HQ',
  customerId: 'c-1',
  customerName: 'Ravi Kumar',
  customerGstin: '27AAPFU0939F1ZV',
  branchGstin: '29ABCDE1234F1Z5',
  brokerId: null,
  brokerName: null,
  quotationId: null,
  quotationNo: null,
  placeOfSupply: '27',
  interState: true,
  issuedOn: '2026-10-08',
  dueDate: '2026-10-22',
  subtotal: '2000.00',
  discountTotal: '100.00',
  taxableValue: '1900.00',
  cgstAmount: '0.00',
  sgstAmount: '0.00',
  igstAmount: '342.00',
  roundOff: '-0.00',
  total: '2242.00',
  lines: [
    {
      id: 'l-1',
      itemId: 'it-1',
      itemCode: 'TOTO-X1',
      itemName: 'E-rickshaw (cap) & more',
      unitCode: 'PCS',
      hsnCode: '8703',
      taxRate: '18.00',
      qty: 2,
      unitPrice: '1000.00',
      discountAmount: '100.00',
      taxableAmount: '1900.00',
      cgstAmount: '0.00',
      sgstAmount: '0.00',
      igstAmount: '342.00',
      amount: '2242.00',
      serialUnitId: null,
      serialNo: null,
    },
  ],
  replacesInvoiceId: null,
  replacesInvoiceNo: null,
  cancelledAt: null,
  cancelledByName: null,
  cancelReason: null,
  rowVersion: 2,
  createdAt: '2026-10-08T00:00:00.000Z',
};

describe('amount in words', () => {
  it('writes rupees in the Indian way', () => {
    expect(amountInWords('0.00')).toBe('Rupees Zero Only');
    expect(amountInWords('1.00')).toBe('Rupees One Only');
    expect(amountInWords('19.00')).toBe('Rupees Nineteen Only');
    expect(amountInWords('2360.00')).toBe('Rupees Two Thousand Three Hundred Sixty Only');
    expect(amountInWords('100000.00')).toBe('Rupees One Lakh Only');
    expect(amountInWords('102000.00')).toBe('Rupees One Lakh Two Thousand Only');
    expect(amountInWords('12345678.00')).toBe(
      'Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Only',
    );
  });

  it('adds paise when there are any', () => {
    expect(amountInWords('10.50')).toBe('Rupees Ten and Fifty Paise Only');
    expect(amountInWords('0.05')).toBe('Rupees Zero and Five Paise Only');
  });
});

const company: DocumentCompany = {
  name: 'Moyna Enterprise',
  proprietor: 'Balaram Das Gajendra Mahapatra',
  address: 'Garsafat (Brishpatibarer Bazar), Moyna, Purba Medinipur, Pin-721629, WB-19',
  phone: '9564245909',
  gstin: '19ANLPD2676F2ZU',
  tagline: 'Powering Every Journey',
  terms: 'Goods once sold will not take back.',
};

/** How a string appears inside a PDF: brackets and backslashes are escaped. */
const inPdf = (value: string): string => value.replace(/[()\\]/g, '\\$&');

describe('the invoice PDF', () => {
  const text = (invoice: Invoice) => buildInvoicePdf(invoice, company).toString('latin1');

  it('is a well-formed PDF whose cross-reference table points at every object', () => {
    const pdf = buildInvoicePdf(base, company);
    const body = pdf.toString('latin1');
    expect(body.startsWith('%PDF-1.4')).toBe(true);
    expect(body.trimEnd().endsWith('%%EOF')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(body)?.[1]);
    expect(body.slice(start, start + 4)).toBe('xref');
    const offsets = [...body.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) =>
      Number(m[1]),
    );
    expect(offsets.length).toBeGreaterThan(5);
    offsets.forEach((offset, index) =>
      expect(body.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`),
    );
  });

  it('shows the invoice number, the parties, the tax and the total in words', () => {
    const body = text(base);
    for (const expected of [
      'GST INVOICE',
      'Mob-9564245909',
      'MOYNA ENTERPRISE',
      'Prop-Balaram Das Gajendra Mahapatra',
      'GST IN: 29ABCDE1234F1Z5',
      'Garsafat',
      'Invoice No:- HQ/GI/26-27/00001',
      'Date:- 2026-10-08',
      'Vehicle No:-',
      "Buyer's name - Ravi Kumar",
      'HSN/SAC',
      'I.G.S.T (18%) Rs.',
      '342.00',
      '2,242.00',
      'Total Value (in Word)- TWO THOUSAND',
      'ONLY',
      'Total Invoice RS.',
      'E & O.E',
      '1. Goods once sold will not take back.',
      'Customer Signature',
      'For MOYNA ENTERPRISE',
    ])
      expect(body).toContain(inPdf(expected));
    expect(body).not.toContain('C.G.S.T');
  });

  it('prints the buyer phone and address, and amounts with Indian digit grouping', () => {
    const body = text({
      ...base,
      customerPhone: '9937117681',
      customerAddress: 'MURAIL, MURAIL PURBA MEDINIPUR,721634',
      taxableValue: '150476.19',
      total: '158000.00',
      lines: [
        {
          ...base.lines[0]!,
          unitPrice: '150476.19',
          taxableAmount: '150476.19',
          discountAmount: '0.00',
        },
      ],
    });
    expect(body).toContain('Mob:- 9937117681');
    expect(body).toContain('Address- MURAIL, MURAIL PURBA MEDINIPUR,721634');
    expect(body).toContain('1,50,476.19');
    expect(body).toContain('1,58,000.00');
    expect(body).toContain('ONE LAKH FIFTY EIGHT THOUSAND ONLY');
  });

  it('shows the round off with its sign', () => {
    expect(text({ ...base, roundOff: '0.01' })).toContain('+0.01');
    expect(text({ ...base, roundOff: '-0.40' })).toContain('-0.40');
  });

  it('shows one pair of GST rows for each rate when an invoice has more than one rate', () => {
    const first = {
      ...base.lines[0]!,
      taxRate: '18.00',
      cgstAmount: '171.00',
      sgstAmount: '171.00',
      igstAmount: '0.00',
    };
    const second = {
      ...first,
      id: 'l-2',
      taxRate: '5.00',
      cgstAmount: '47.50',
      sgstAmount: '47.50',
    };
    const body = text({ ...base, interState: false, lines: [first, second] });
    expect(body).toContain(inPdf('C.G.S.T (2.5%) Rs.'));
    expect(body).toContain(inPdf('S.G.S.T (2.5%) Rs.'));
    expect(body).toContain(inPdf('C.G.S.T (9%) Rs.'));
    expect(body).toContain('47.50');
    expect(body).toContain('171.00');
  });

  it('shows CGST and SGST inside the state, and calls an invoice without GST just an invoice', () => {
    const inside = text({
      ...base,
      interState: false,
      cgstAmount: '171.00',
      sgstAmount: '171.00',
      igstAmount: '0.00',
    });
    expect(inside).toContain(inPdf('C.G.S.T (9%) Rs.'));
    expect(inside).toContain(inPdf('S.G.S.T (9%) Rs.'));
    expect(inside).not.toContain('I.G.S.T');
    const plain = text({ ...base, type: 'NON_GST' });
    expect(plain).not.toContain('GST INVOICE');
    expect(plain).not.toContain('GST IN:');
    expect(plain).not.toContain('C.G.S.T');
    expect(plain).toContain('(INVOICE)');
  });

  it('marks a draft and a cancelled invoice so neither can pass for a valid one', () => {
    expect(text({ ...base, status: 'DRAFT', invoiceNo: null })).toContain(
      'DRAFT - this is not a valid invoice',
    );
    expect(text({ ...base, status: 'CANCELLED', cancelReason: 'Wrong customer' })).toContain(
      'CANCELLED - Wrong customer',
    );
  });

  it('prints serial numbers and survives characters a PDF string cannot hold', () => {
    const body = text({
      ...base,
      customerName: 'Anil (Kumar) \\ Sons \u20b9 \u0939',
      lines: [{ ...base.lines[0]!, serialNo: 'SN-0001' }],
    });
    expect(body).toContain('CH No- SN-0001');
    const battery = text({
      ...base,
      lines: [{ ...base.lines[0]!, hsnCode: '8507', serialNo: 'BAT-77' }],
    });
    expect(battery).toContain('S/N- BAT-77');
    expect(body).toContain('Anil \\(Kumar\\) \\\\ Sons ? ?');
  });

  it('continues on further pages with the totals at the end', () => {
    const many = Array.from({ length: 100 }, (_, i) => ({
      ...base.lines[0]!,
      id: `l-${i}`,
      itemName: `Item ${i}`,
    }));
    const pdf = text({ ...base, lines: many });
    const pages = Number(/Page 1 of (\d+)/.exec(pdf)?.[1]);
    expect(pages).toBeGreaterThanOrEqual(3);
    expect(pdf).toContain(`Page ${pages} of ${pages}`);
    expect(pdf).toContain('continued');
    expect(pdf.indexOf('Total Invoice RS.')).toBeGreaterThan(pdf.indexOf('Item 99'));
    expect(pdf.match(/Total Invoice RS\./g)).toHaveLength(1);
    expect(pdf.match(/Customer Signature/g)).toHaveLength(1);
  });

  it('prints the details under the item as on the printed form, with quantities, arrows and the serial number in place', () => {
    const line = {
      ...base.lines[0]!,
      qty: 1,
      unitPrice: '150476.19',
      taxableAmount: '150476.19',
      serialNo: 'M4UBKBEL26D009324',
      hsnCode: '8703',
      details:
        'Color- ASE BLUE\nMotor - 1800W | 1\nTayar-500-12 ARL | 4\n@serial\nBattery- EASTMEN 140AH\n> 266GG6ECEMKS86678',
    };
    const body = text({ ...base, lines: [line] });
    for (const expected of [
      'Color- ASE BLUE',
      'Motor - 1800W',
      'Tayar-500-12 ARL',
      'CH No- M4UBKBEL26D009324',
      'Battery- EASTMEN 140AH',
      '266GG6ECEMKS86678',
    ])
      expect(body).toContain(inPdf(expected));
    // The chassis number comes where @serial was put, before the battery rows.
    expect(body.indexOf('CH No- M4UBKBEL26D009324')).toBeLessThan(body.indexOf('Battery- EASTMEN'));
    // The arrow is drawn as a filled shape and "@serial" itself is never printed.
    expect(body).toContain(' f\n');
    expect(body).not.toContain('@serial');
    // Both Rate and Amount columns are populated even for a single unit.
    expect(body.split('1,50,476.19').length - 1).toBe(2);
  });

  it('prints dedicated Discount column, free gift label, secondary phone, and payment details', () => {
    const body = text({
      ...base,
      customerPhone: '9937117681',
      customerSecondaryPhone: '9876543210',
      lines: [
        base.lines[0]!,
        {
          ...base.lines[0]!,
          id: 'l-2',
          itemName: 'Floor Mat',
          qty: 1,
          unitPrice: '0.00',
          discountAmount: '0.00',
          taxableAmount: '0.00',
          igstAmount: '0.00',
          amount: '0.00',
          isFreeGift: true,
        },
      ],
      paymentSummary: {
        paid: '1500.00',
        credited: '0.00',
        due: '742.00',
        payments: [
          {
            paymentId: 'p-1',
            receiptNo: 'HQ/RCT/26-27/00001',
            paidOn: '2026-10-08',
            modeName: 'UPI',
            reference: 'UTR123',
            amount: '1500.00',
          },
        ],
      },
    });
    expect(body).toContain('Discount');
    expect(body).not.toContain('Less discount');
    expect(body).toContain('Mob:- 9937117681 / 9876543210');
    expect(body).toContain(inPdf('Floor Mat (FREE GIFT)'));
    expect(body).toContain('(FREE)');
    expect(body).toContain('Payment Details:');
    expect(body).toContain('Paid: Rs. 1,500.00');
    expect(body).toContain('Due: Rs. 742.00');
    expect(body).toContain('UPI');
  });

  it('keeps one-unit lines without details exactly as before, serial number under the name', () => {
    const line = { ...base.lines[0]!, qty: 1, serialNo: 'SN-1', hsnCode: '8501' };
    const body = text({ ...base, lines: [line] });
    expect(body).toContain('S/N- SN-1');
  });

  it('writes a bullet in the address as the PDF bullet character', () => {
    const pdf = buildInvoicePdf(base, { ...company, address: 'Moyna\u2022Purba Medinipur' });
    expect(pdf.toString('latin1')).toContain('Moyna\\225Purba Medinipur');
  });

  // A 2x2 PNG with one transparent pixel, as a data URL.
  const pngLogo = (): string => {
    const crcTable = Array.from({ length: 256 }, (_, n) => {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      return c >>> 0;
    });
    const crc = (buf: Buffer): number => {
      let c = 0xffffffff;
      for (const b of buf) c = (crcTable[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (name: string, body: Buffer): Buffer => {
      const head = Buffer.alloc(4);
      head.writeUInt32BE(body.length);
      const tail = Buffer.alloc(4);
      tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(name), body])));
      return Buffer.concat([head, Buffer.from(name), body, tail]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(2, 0);
    ihdr.writeUInt32BE(2, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const scanlines = Buffer.from([
      0, 200, 30, 30, 255, 30, 30, 200, 255, 0, 30, 200, 30, 255, 0, 0, 0, 0,
    ]);
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(scanlines)),
      chunk('IEND', Buffer.alloc(0)),
    ]);
    return `data:image/png;base64,${png.toString('base64')}`;
  };

  it('prints the Moyna logo when the company has none of its own, and the product photos at 70% opacity', () => {
    const body = buildInvoicePdf(base, company).toString('latin1');
    expect(body).toContain('/Subtype /Image');
    expect(loadProductPhotos('/nonexistent-folder/')).toEqual([]);
    expect(loadProductPhotos().length).toBeGreaterThan(0);
    expect(body).toContain('/GS70 gs');
  });

  it('draws product photos at 70% opacity in the empty part of the table', () => {
    const photo = parseImage(pngLogo());
    expect(photo).not.toBeNull();
    const page = new Page();
    drawBodyProducts(page, { left: 100, right: 400, top: 500, bottom: 230 }, [photo!, photo!]);
    expect(page.content().match(/\/GS70 gs/g)).toHaveLength(2);
    expect(page.opacities.has(70)).toBe(true);
    const small = new Page();
    drawBodyProducts(small, { left: 100, right: 400, top: 260, bottom: 230 }, [photo!]);
    expect(small.content()).toBe('');
  });

  it('puts the company logo in the PDF as an image, with the heading moved right of it', () => {
    const withLogo = buildInvoicePdf(base, { ...company, logoDataUrl: pngLogo() }).toString(
      'latin1',
    );
    expect(withLogo).toContain('/Width 2 /Height 2');
    expect(withLogo).toContain('/Im0 Do');
    // The company name starts to the right of the logo, not at the left edge.
    const nameX = Number(/BT \/F3 \d+ Tf ([\d.]+) /.exec(withLogo)?.[1]);
    expect(nameX).toBeGreaterThan(100);
  });

  it('ignores a logo it cannot read, and the invoice is still made', () => {
    const pdf = buildInvoicePdf(base, { ...company, logoDataUrl: 'data:image/png;base64,AAAA' });
    expect(pdf.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
    // The unreadable logo is replaced by the default one, so the picture is still there.
    expect(pdf.toString('latin1')).toContain('/Subtype /Image');
  });

  it('prints the free servicing plan details in the footer when attached', () => {
    const body = text({
      ...base,
      servicePlanId: 'sp-1',
      servicePlanName: 'TOTO 3 Free Services',
      freeServiceCount: 3,
      freeServiceNotes: 'Every 90 days',
    });
    expect(body).toContain(inPdf('Free Servicing: TOTO 3 Free Services'));
    expect(body).toContain(inPdf('3 free services'));
    expect(body).toContain(inPdf('Every 90 days'));
  });
});
