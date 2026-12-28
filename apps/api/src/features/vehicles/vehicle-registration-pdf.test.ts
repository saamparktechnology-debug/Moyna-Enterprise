import { describe, expect, it } from 'vitest';
import type { DocumentCompany, VehicleSale } from '@erp/contracts';
import { buildVehicleRegistrationPdf } from './vehicle-registration-pdf.js';

const company: DocumentCompany = {
  name: 'Moyna Enterprise',
  proprietor: 'Balaram Das',
  address: 'Moyna, Purba Medinipur, WB 721629',
  phone: '9564245909',
  gstin: '19ANLPD2676F2ZU',
  tagline: 'Powering Every Journey',
  terms: 'Goods once sold will not be taken back.',
};

const sampleVehicle: VehicleSale = {
  id: 'v-1',
  branchId: 'b-1',
  branchCode: 'HQ',
  invoiceId: 'inv-1',
  invoiceNo: 'HQ/GI/26-27/00042',
  issuedOn: '2026-12-20',
  customerId: 'c-1',
  customerName: 'Subhajit Maity',
  customerPhone: '9832000011',
  customerAddress: 'Garsafat, Moyna, WB',
  itemId: 'it-1',
  itemCode: 'TOTO-X1',
  modelName: 'Moyna TOTO X1 Deluxe',
  serialUnitId: 'su-1',
  serialNo: 'SN-1001',
  chassisNo: 'CH-WB-998811',
  motorNo: 'MT-445566',
  invoiceTotal: '158000.00',
  paidAmount: '158000.00',
  dueAmount: '0.00',
  insuranceRequired: true,
  insuranceStatus: 'DONE',
  insuranceProvider: 'National Insurance',
  insurancePolicyNo: 'POL-2026-7788',
  insuranceAmount: '4500.00',
  insuranceDoneOn: '2026-12-21',
  registrationRequired: true,
  registrationStatus: 'APPLIED',
  registrationNo: 'WB-30-E-4421',
  registrationAmount: '6000.00',
  registrationAppliedOn: '2026-12-22',
  registrationDoneOn: null,
  rtoOffice: 'Tamluk RTO',
  financeType: 'FINANCE',
  financierName: 'Bajaj Finance',
  loanAccountNo: 'LN-889900',
  financeAmount: '100000.00',
  downPaymentAmount: '58000.00',
  emiAmount: '5200.00',
  emiTenureMonths: 24,
  financeDisbursed: true,
  financeDisbursedOn: '2026-12-20',
  deliveryStatus: 'PENDING',
  deliveredOn: null,
  deliveredByName: null,
  deliveryDuesOverride: false,
  deliveryOverrideReason: null,
  deliveryOverrideByName: null,
  notes: 'Customer requested HSRP plate fitting',
  rowVersion: 2,
  createdAt: '2026-12-20T10:00:00.000Z',
};

describe('buildVehicleRegistrationPdf', () => {
  it('builds a valid PDF containing owner, chassis, insurance, RTO, and hypothecation details', () => {
    const pdf = buildVehicleRegistrationPdf(sampleVehicle, company);
    const body = pdf.toString('latin1');
    expect(body.startsWith('%PDF-1.4')).toBe(true);
    expect(body.trimEnd().endsWith('%%EOF')).toBe(true);
    for (const expected of [
      'VEHICLE REGISTRATION',
      'MOYNA ENTERPRISE',
      'Subhajit Maity',
      'CH-WB-998811',
      'MT-445566',
      'National Insurance',
      'POL-2026-7788',
      'Tamluk RTO',
      'WB-30-E-4421',
      'Bajaj Finance',
      'LN-889900',
    ]) {
      expect(body).toContain(expected);
    }
  });
});
