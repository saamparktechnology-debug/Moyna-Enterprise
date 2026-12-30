import { formatCompanyPhones, type DocumentCompany, type VehicleSale } from '@erp/contracts';
import {
  MARGIN,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  Page,
  assemblePdf,
  fit,
  inr,
  wrap,
} from '../billing/pdf-kit.js';

const RIGHT = PAGE_WIDTH - MARGIN;
const INNER = RIGHT - MARGIN;

function drawSectionHeader(page: Page, y: number, title: string): number {
  page.line(MARGIN, y + 10, RIGHT, y + 10, 0.8);
  page.text(MARGIN + 4, y - 2, title.toUpperCase(), 9.5, true);
  page.line(MARGIN, y - 6, RIGHT, y - 6, 0.5);
  return y - 20;
}

function drawRow(
  page: Page,
  y: number,
  leftLabel: string,
  leftValue: string,
  rightLabel?: string,
  rightValue?: string,
): number {
  const mid = MARGIN + INNER / 2;
  page.text(MARGIN + 4, y, leftLabel, 8.5, true);
  page.text(MARGIN + 115, y, fit(leftValue || '-', mid - MARGIN - 125, 8.5), 8.5);
  if (rightLabel !== undefined) {
    page.text(mid + 8, y, rightLabel, 8.5, true);
    page.text(mid + 115, y, fit(rightValue || '-', RIGHT - mid - 120, 8.5), 8.5);
  }
  return y - 15;
}

/**
 * Generates a printable Vehicle Registration & RTO Application Summary PDF
 * with dealer letterhead, buyer KYC details, vehicle identifiers, insurance policy,
 * RTO registration details, and external finance hypothecation details.
 */
export function buildVehicleRegistrationPdf(
  vehicle: VehicleSale,
  company: DocumentCompany,
): Buffer {
  const page = new Page();
  page.frame(MARGIN, MARGIN, INNER, PAGE_HEIGHT - MARGIN * 2, 0.8);

  let y = PAGE_HEIGHT - MARGIN - 22;
  page.centre(y, 'VEHICLE REGISTRATION & RTO DETAILS', 13, true);
  y -= 18;
  page.centre(y, company.name.toUpperCase(), 11, true);
  y -= 13;
  if (company.address) {
    for (const line of wrap(company.address, INNER - 40, 8.5)) {
      page.centre(y, line, 8.5);
      y -= 11;
    }
  }
  const contactParts = [
    formatCompanyPhones(company) ? `Mob-${formatCompanyPhones(company)}` : null,
    company.gstin ? `GSTIN: ${company.gstin}` : null,
  ].filter((part): part is string => Boolean(part));
  if (contactParts.length > 0) {
    page.centre(y, contactParts.join('  |  '), 8.5);
    y -= 14;
  }

  // Invoice & Buyer section
  y = drawSectionHeader(page, y, '1. Invoice & Owner (Buyer) Details');
  y = drawRow(
    page,
    y,
    'Invoice No:',
    vehicle.invoiceNo ?? 'Draft',
    'Invoice Date:',
    vehicle.issuedOn ?? '-',
  );
  y = drawRow(
    page,
    y,
    'Branch:',
    vehicle.branchCode,
    'Invoice Total:',
    `Rs. ${inr(vehicle.invoiceTotal)}`,
  );
  y = drawRow(
    page,
    y,
    'Owner Name:',
    vehicle.customerName,
    'Mobile:',
    vehicle.customerPhone ?? '-',
  );
  const addressLines = wrap(vehicle.customerAddress ?? '-', INNER - 125, 8.5);
  page.text(MARGIN + 4, y, 'Address:', 8.5, true);
  for (const line of addressLines.slice(0, 3)) {
    page.text(MARGIN + 115, y, line, 8.5);
    y -= 12;
  }
  y -= 6;

  // Vehicle details
  y = drawSectionHeader(page, y, '2. Vehicle Identification');
  y = drawRow(
    page,
    y,
    'Model / Item:',
    vehicle.modelName ?? '-',
    'Item Code:',
    vehicle.itemCode ?? '-',
  );
  y = drawRow(
    page,
    y,
    'Chassis No:',
    vehicle.chassisNo ?? vehicle.serialNo ?? '-',
    'Motor No:',
    vehicle.motorNo ?? '-',
  );
  y -= 6;

  // Insurance details
  y = drawSectionHeader(page, y, '3. Insurance Details (Prerequisite for RTO Registration)');
  y = drawRow(
    page,
    y,
    'Required:',
    vehicle.insuranceRequired ? 'Yes' : 'No',
    'Status:',
    vehicle.insuranceStatus,
  );
  y = drawRow(
    page,
    y,
    'Insurer / Provider:',
    vehicle.insuranceProvider ?? '-',
    'Policy No:',
    vehicle.insurancePolicyNo ?? '-',
  );
  y = drawRow(
    page,
    y,
    'Insurance Amount:',
    `Rs. ${inr(vehicle.insuranceAmount)}`,
    'Completed On:',
    vehicle.insuranceDoneOn ?? '-',
  );
  y -= 6;

  // Registration details
  y = drawSectionHeader(page, y, '4. RTO Registration Details');
  y = drawRow(
    page,
    y,
    'Required:',
    vehicle.registrationRequired ? 'Yes' : 'No',
    'Status:',
    vehicle.registrationStatus,
  );
  y = drawRow(
    page,
    y,
    'Registration No:',
    vehicle.registrationNo ?? 'Pending allotment',
    'RTO Office:',
    vehicle.rtoOffice ?? '-',
  );
  y = drawRow(
    page,
    y,
    'Registration Fee:',
    `Rs. ${inr(vehicle.registrationAmount)}`,
    'Applied On:',
    vehicle.registrationAppliedOn ?? '-',
  );
  y = drawRow(
    page,
    y,
    'Completed On:',
    vehicle.registrationDoneOn ?? '-',
    'Delivery Status:',
    vehicle.deliveryStatus === 'DELIVERED'
      ? `Delivered (${vehicle.deliveredOn ?? '-'})`
      : 'Pending delivery',
  );
  y -= 6;

  // Hypothecation / External Finance
  y = drawSectionHeader(page, y, '5. Hypothecation / External Finance Details');
  y = drawRow(
    page,
    y,
    'Purchase Mode:',
    vehicle.financeType === 'FINANCE' ? 'External Finance / Hypothecated' : 'Cash / Self-Funded',
    'Financier:',
    vehicle.financeType === 'FINANCE' ? (vehicle.financierName ?? '-') : 'Not Applicable',
  );
  if (vehicle.financeType === 'FINANCE') {
    y = drawRow(
      page,
      y,
      'Loan Account No:',
      vehicle.loanAccountNo ?? '-',
      'Finance Amount:',
      `Rs. ${inr(vehicle.financeAmount)}`,
    );
    y = drawRow(
      page,
      y,
      'Down Payment:',
      `Rs. ${inr(vehicle.downPaymentAmount)}`,
      'EMI / Tenure:',
      `Rs. ${inr(vehicle.emiAmount)}${vehicle.emiTenureMonths ? ` x ${vehicle.emiTenureMonths} months` : ''}`,
    );
  }
  y -= 10;

  if (vehicle.notes) {
    page.text(MARGIN + 4, y, 'Remarks:', 8.5, true);
    y -= 12;
    for (const line of wrap(vehicle.notes, INNER - 16, 8.5).slice(0, 3)) {
      page.text(MARGIN + 8, y, line, 8.5);
      y -= 11;
    }
  }

  // Signature block near bottom
  const sigY = MARGIN + 55;
  page.line(MARGIN + 15, sigY, MARGIN + 195, sigY, 0.5);
  page.text(MARGIN + 45, sigY - 12, 'Customer / Owner Signature', 8.5);

  page.line(RIGHT - 195, sigY, RIGHT - 15, sigY, 0.5);
  page.text(RIGHT - 180, sigY - 12, `For ${fit(company.name, 140, 8.5)} (Authorised Signatory)`, 8.5);

  return assemblePdf([page]);
}
