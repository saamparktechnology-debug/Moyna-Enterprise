import { z } from 'zod';
import { DateOnlySchema } from './battery-dates.js';
import { paginatedSchema, PaginationQuerySchema } from './pagination.js';

export const VEHICLE_INSURANCE_STATUSES = ['PENDING', 'DONE', 'NOT_APPLICABLE'] as const;
export const VehicleInsuranceStatusSchema = z.enum(VEHICLE_INSURANCE_STATUSES);
export type VehicleInsuranceStatus = z.infer<typeof VehicleInsuranceStatusSchema>;

export const VEHICLE_REGISTRATION_STATUSES = ['PENDING', 'APPLIED', 'DONE', 'NOT_APPLICABLE'] as const;
export const VehicleRegistrationStatusSchema = z.enum(VEHICLE_REGISTRATION_STATUSES);
export type VehicleRegistrationStatus = z.infer<typeof VehicleRegistrationStatusSchema>;

export const VEHICLE_FINANCE_TYPES = ['CASH', 'FINANCE'] as const;
export const VehicleFinanceTypeSchema = z.enum(VEHICLE_FINANCE_TYPES);
export type VehicleFinanceType = z.infer<typeof VehicleFinanceTypeSchema>;

export const VEHICLE_DELIVERY_STATUSES = ['PENDING', 'DELIVERED'] as const;
export const VehicleDeliveryStatusSchema = z.enum(VEHICLE_DELIVERY_STATUSES);
export type VehicleDeliveryStatus = z.infer<typeof VehicleDeliveryStatusSchema>;

const VehicleAmountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Enter an amount such as 0 or 5000.00');

/**
 * Vehicle billing details attached to an invoice (Insurance, Registration, and External Finance/EMI).
 * External finance EMI is tracked separately and never added to dealership dues.
 */
export const VehicleBillingInfoSchema = z.object({
  insuranceRequired: z.boolean().default(true),
  insuranceAmount: VehicleAmountSchema.default('0.00'),
  registrationRequired: z.boolean().default(true),
  registrationAmount: VehicleAmountSchema.default('0.00'),
  financeType: VehicleFinanceTypeSchema.default('CASH'),
  financierName: z.string().trim().max(120, 'Use at most 120 characters').nullable().optional(),
  financeAmount: VehicleAmountSchema.default('0.00'),
  downPaymentAmount: VehicleAmountSchema.default('0.00'),
  emiAmount: VehicleAmountSchema.default('0.00'),
  emiTenureMonths: z.number().int().min(1).max(120).nullable().optional(),
});
export type VehicleBillingInfo = z.infer<typeof VehicleBillingInfoSchema>;
export type VehicleBillingInfoInput = z.input<typeof VehicleBillingInfoSchema>;

export const VehicleSaleSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  branchCode: z.string(),
  invoiceId: z.string(),
  invoiceNo: z.string().nullable(),
  issuedOn: z.string().nullable(),
  customerId: z.string(),
  customerName: z.string(),
  customerPhone: z.string().nullable(),
  customerAddress: z.string().nullable(),
  itemId: z.string().nullable(),
  itemCode: z.string().nullable(),
  modelName: z.string().nullable(),
  serialUnitId: z.string().nullable(),
  serialNo: z.string().nullable(),
  chassisNo: z.string().nullable(),
  motorNo: z.string().nullable(),

  // Dealership financial summary (external finance EMI is strictly separate)
  invoiceTotal: z.string(),
  paidAmount: z.string(),
  dueAmount: z.string(),

  // Insurance
  insuranceRequired: z.boolean(),
  insuranceStatus: VehicleInsuranceStatusSchema,
  insuranceProvider: z.string().nullable(),
  insurancePolicyNo: z.string().nullable(),
  insuranceAmount: z.string(),
  insuranceDoneOn: z.string().nullable(),

  // Registration (RTO)
  registrationRequired: z.boolean(),
  registrationStatus: VehicleRegistrationStatusSchema,
  registrationNo: z.string().nullable(),
  registrationAmount: z.string(),
  registrationAppliedOn: z.string().nullable(),
  registrationDoneOn: z.string().nullable(),
  rtoOffice: z.string().nullable(),

  // External Finance / EMI (tracked separately from dealership dues)
  financeType: VehicleFinanceTypeSchema,
  financierName: z.string().nullable(),
  loanAccountNo: z.string().nullable(),
  financeAmount: z.string(),
  downPaymentAmount: z.string(),
  emiAmount: z.string(),
  emiTenureMonths: z.number().int().nullable(),
  financeDisbursed: z.boolean(),
  financeDisbursedOn: z.string().nullable(),

  // Delivery & Super Admin dues override
  deliveryStatus: VehicleDeliveryStatusSchema,
  deliveredOn: z.string().nullable(),
  deliveredByName: z.string().nullable(),
  deliveryDuesOverride: z.boolean(),
  deliveryOverrideReason: z.string().nullable(),
  deliveryOverrideByName: z.string().nullable(),

  notes: z.string().nullable(),
  rowVersion: z.number().int(),
  createdAt: z.string(),
});
export type VehicleSale = z.infer<typeof VehicleSaleSchema>;

export const VehicleSaleListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  deliveryStatus: VehicleDeliveryStatusSchema.optional(),
  insuranceStatus: VehicleInsuranceStatusSchema.optional(),
  registrationStatus: VehicleRegistrationStatusSchema.optional(),
  financeType: VehicleFinanceTypeSchema.optional(),
});
export type VehicleSaleListQuery = z.input<typeof VehicleSaleListQuerySchema>;

export const VehicleSaleListResponseSchema = paginatedSchema(VehicleSaleSchema);
export type VehicleSaleListResponse = z.infer<typeof VehicleSaleListResponseSchema>;

export const UpdateVehicleInsuranceRequestSchema = z.object({
  insuranceRequired: z.boolean().optional(),
  insuranceStatus: VehicleInsuranceStatusSchema,
  insuranceProvider: z.string().trim().max(120).nullable().optional(),
  insurancePolicyNo: z.string().trim().max(80).nullable().optional(),
  insuranceAmount: VehicleAmountSchema.optional(),
  insuranceDoneOn: DateOnlySchema.nullable().optional(),
  chassisNo: z.string().trim().max(80).nullable().optional(),
  motorNo: z.string().trim().max(80).nullable().optional(),
  rowVersion: z.number().int().min(1),
});
export type UpdateVehicleInsuranceRequest = z.input<typeof UpdateVehicleInsuranceRequestSchema>;

export const UpdateVehicleRegistrationRequestSchema = z.object({
  registrationRequired: z.boolean().optional(),
  registrationStatus: VehicleRegistrationStatusSchema,
  registrationNo: z.string().trim().max(40).nullable().optional(),
  registrationAmount: VehicleAmountSchema.optional(),
  registrationAppliedOn: DateOnlySchema.nullable().optional(),
  registrationDoneOn: DateOnlySchema.nullable().optional(),
  rtoOffice: z.string().trim().max(120).nullable().optional(),
  rowVersion: z.number().int().min(1),
});
export type UpdateVehicleRegistrationRequest = z.input<typeof UpdateVehicleRegistrationRequestSchema>;

export const UpdateVehicleFinanceRequestSchema = z.object({
  financeType: VehicleFinanceTypeSchema,
  financierName: z.string().trim().max(120).nullable().optional(),
  loanAccountNo: z.string().trim().max(80).nullable().optional(),
  financeAmount: VehicleAmountSchema.optional(),
  downPaymentAmount: VehicleAmountSchema.optional(),
  emiAmount: VehicleAmountSchema.optional(),
  emiTenureMonths: z.number().int().min(1).max(120).nullable().optional(),
  financeDisbursed: z.boolean().optional(),
  financeDisbursedOn: DateOnlySchema.nullable().optional(),
  rowVersion: z.number().int().min(1),
});
export type UpdateVehicleFinanceRequest = z.input<typeof UpdateVehicleFinanceRequestSchema>;

export const DeliverVehicleRequestSchema = z.object({
  deliveredOn: DateOnlySchema.optional(),
  overrideDues: z.boolean().default(false),
  overrideReason: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  rowVersion: z.number().int().min(1),
});
export type DeliverVehicleRequest = z.input<typeof DeliverVehicleRequestSchema>;
