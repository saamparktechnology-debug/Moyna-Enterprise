import { z } from 'zod';
import { DateOnlySchema } from './battery-dates.js';
import { MoneyAmountSchema } from './billing.js';
import { GstRateValueSchema, HsnCodeValueSchema, ItemCodeSchema, ItemNameSchema } from './items.js';
import { PaginationQuerySchema, paginatedSchema } from './pagination.js';

const SerialTextSchema = z
  .string()
  .trim()
  .min(1, 'Enter the number')
  .max(60, 'Use at most 60 characters');

/** One part taken from stock. A part tracked by serial number is chosen unit by unit; any other by its quantity. */

export const ASSEMBLY_APPROVAL_STATUSES = ['PENDING_APPROVAL', 'APPROVED', 'REJECTED'] as const;
export const AssemblyApprovalStatusSchema = z.enum(ASSEMBLY_APPROVAL_STATUSES);
export type AssemblyApprovalStatus = z.infer<typeof AssemblyApprovalStatusSchema>;

export const ASSEMBLY_MISSING_STATUSES = ['MISSING', 'ORDERED', 'RECEIVED'] as const;
export const AssemblyMissingStatusSchema = z.enum(ASSEMBLY_MISSING_STATUSES);
export type AssemblyMissingStatus = z.infer<typeof AssemblyMissingStatusSchema>;

export const AssemblyLabourInputSchema = z.object({
  staffId: z.uuid().nullable().optional(),
  workerName: z.string().trim().min(1, 'Enter worker name').max(120),
  role: z.string().trim().max(80).nullable().optional(),
  minutesWorked: z.number().int().min(1).max(100_000).nullable().optional(),
  wageAmount: MoneyAmountSchema.nullable().optional(),
});
export type AssemblyLabourInput = z.input<typeof AssemblyLabourInputSchema>;

export const AssemblyOutsidePartInputSchema = z.object({
  name: z.string().trim().min(1, 'Enter part name').max(160),
  qty: z.number().positive('Must be > 0').max(100_000),
  unit: z.string().trim().max(20).nullable().optional(),
  unitCost: MoneyAmountSchema.nullable().optional(),
  vendor: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});
export type AssemblyOutsidePartInput = z.input<typeof AssemblyOutsidePartInputSchema>;

export const AssemblyMissingItemInputSchema = z.object({
  itemId: z.uuid().nullable().optional(),
  name: z.string().trim().min(1, 'Enter missing item name').max(160),
  qty: z.number().int().min(1, 'At least 1').max(100_000),
  status: AssemblyMissingStatusSchema.default('MISSING'),
  note: z.string().trim().max(300).nullable().optional(),
});
export type AssemblyMissingItemInput = z.input<typeof AssemblyMissingItemInputSchema>;

export const ApproveAssemblyRequestSchema = z.object({
  rowVersion: z.number().int().min(1),
});
export const RejectAssemblyRequestSchema = z.object({
  reason: z.string().trim().min(3, 'Enter a reason').max(300),
  rowVersion: z.number().int().min(1),
});
export const UpdateAssemblyMissingStatusSchema = z.object({
  status: AssemblyMissingStatusSchema,
  note: z.string().trim().max(300).nullable().optional(),
});

export const AssemblyPartInputSchema = z
  .object({
    itemId: z.uuid('Choose the part'),
    qty: z
      .number('Enter a whole number')
      .int('Enter a whole number')
      .min(1, 'At least 1')
      .max(100_000, 'Too many'),
    /** For a part tracked by serial number: the units used, as many as `qty`. */
    serialUnitIds: z.array(z.uuid()).max(1000).optional(),
  })
  .superRefine((part, context) => {
    if (part.serialUnitIds && part.serialUnitIds.length !== part.qty)
      context.addIssue({
        code: 'custom',
        path: ['serialUnitIds'],
        message: 'Choose one serial number for each unit',
      });
    if (part.serialUnitIds && new Set(part.serialUnitIds).size !== part.serialUnitIds.length)
      context.addIssue({
        code: 'custom',
        path: ['serialUnitIds'],
        message: 'A serial number can be used only once',
      });
  });
export type AssemblyPartInput = z.input<typeof AssemblyPartInputSchema>;

/** The numbers of a finished unit that is tracked by serial number, such as a vehicle's chassis and motor. */
export const FinishedUnitInputSchema = z.object({
  serialNo: SerialTextSchema,
  chassisNo: SerialTextSchema.optional(),
  motorNo: SerialTextSchema.optional(),
});
export type FinishedUnitInput = z.input<typeof FinishedUnitInputSchema>;

/** A product that does not exist yet, made on the spot while assembling it. */
export const NewFinishedItemSchema = z.object({
  itemCode: ItemCodeSchema,
  name: ItemNameSchema,
  categoryId: z.uuid('Choose a category'),
  unitCode: z.string().trim().min(1, 'Choose the unit').max(10, 'Use at most 10 characters'),
  /** A numbered product, such as a vehicle, is made one at a time with its serial number. */
  isSerialized: z.boolean().default(false),
  /** When true, invoices containing this assembled product automatically track vehicle insurance, RTO, finance & delivery. */
  isVehicle: z.boolean().default(false),
  hsnCode: HsnCodeValueSchema.nullable().default(null),
  taxRate: GstRateValueSchema.nullable().default(null),
});
export type NewFinishedItem = z.input<typeof NewFinishedItemSchema>;

/**
 * Assembles a product from parts in stock. Nothing is costed: the parts go out of stock, the finished product comes in,
 * and the selling price is set. A finished product tracked by serial number is made one at a time, with its numbers.
 */
export const CreateAssemblyRequestSchema = z
  .object({
    branchId: z.uuid().optional(),
    /** The product being made, when it is already an item. Otherwise describe a new one in `newItem`. */
    finishedItemId: z.uuid('Choose the product being made').optional(),
    newItem: NewFinishedItemSchema.optional(),
    qty: z
      .number('Enter a whole number')
      .int('Enter a whole number')
      .min(1, 'At least 1')
      .max(1000, 'Too many')
      .default(1),
    /** The price this product is sold at from now on. Billing starts from it. */
    sellingPrice: z
      .string()
      .trim()
      .min(1, 'Enter the selling price')
      .pipe(MoneyAmountSchema.refine((value) => Number(value) > 0, 'Enter the selling price')),
    units: z.array(FinishedUnitInputSchema).max(1).optional(),
    parts: z
      .array(AssemblyPartInputSchema)
      .min(1, 'Add at least one part')
      .max(100, 'Too many parts'),
    note: z.string().trim().min(1).max(300, 'Use at most 300 characters').optional(),
    color: z.string().trim().max(60).nullable().optional(),
    assembledOn: DateOnlySchema.nullable().optional(),
    timeTakenMinutes: z.number().int().min(1).max(100_000).nullable().optional(),
    requestApproval: z.boolean().optional(),
    labours: z.array(AssemblyLabourInputSchema).max(50).optional(),
    outsideParts: z.array(AssemblyOutsidePartInputSchema).max(100).optional(),
    missingItems: z.array(AssemblyMissingItemInputSchema).max(100).optional(),
  })
  .superRefine((value, context) => {
    if ((value.finishedItemId === undefined) === (value.newItem === undefined))
      context.addIssue({
        code: 'custom',
        path: ['finishedItemId'],
        message: 'Choose the product being made, or describe a new one',
      });
    const items = value.parts.map((part) => part.itemId);
    if (new Set(items).size !== items.length)
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'List each part once, with the whole quantity',
      });
    if (value.finishedItemId !== undefined && items.includes(value.finishedItemId))
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'A product cannot be made from itself',
      });
    const units = value.parts.flatMap((part) => part.serialUnitIds ?? []);
    if (new Set(units).size !== units.length)
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'A serial number can be used only once',
      });
  });
export type CreateAssemblyRequest = z.input<typeof CreateAssemblyRequestSchema>;

export const AssemblySchema = z.object({
  id: z.string(),
  assemblyNo: z.string(),
  branchId: z.string(),
  branchCode: z.string(),
  finishedItemId: z.string(),
  finishedItemCode: z.string(),
  finishedItemName: z.string(),
  qty: z.number().int(),
  sellingPrice: z.string(),
  note: z.string().nullable(),
  color: z.string().nullable().optional(),
  assembledOn: z.string().nullable().optional(),
  timeTakenMinutes: z.number().int().nullable().optional(),
  approvalStatus: AssemblyApprovalStatusSchema.default('APPROVED'),
  approvedByName: z.string().nullable().optional(),
  approvedAt: z.string().nullable().optional(),
  rejectionReason: z.string().nullable().optional(),
  labours: z
    .array(
      z.object({
        id: z.string(),
        staffId: z.string().nullable(),
        workerName: z.string(),
        role: z.string().nullable(),
        minutesWorked: z.number().int().nullable(),
        wageAmount: z.string().nullable(),
      }),
    )
    .optional(),
  outsideParts: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        qty: z.string(),
        unit: z.string().nullable(),
        unitCost: z.string().nullable(),
        vendor: z.string().nullable(),
        note: z.string().nullable(),
      }),
    )
    .optional(),
  missingItems: z
    .array(
      z.object({
        id: z.string(),
        itemId: z.string().nullable(),
        name: z.string(),
        qty: z.number().int(),
        status: AssemblyMissingStatusSchema,
        note: z.string().nullable(),
      }),
    )
    .optional(),
  createdByName: z.string().nullable(),
  createdAt: z.string(),
  /** What the parts cost, from the items' purchase prices as they were. The real prices for a Super Admin, the shown prices for everyone else. `null` when a part has no purchase price. */
  costTotal: z.string().nullable().optional(),
  /** What the product is sold at (price times how many) less the cost of the parts, for this viewer. */
  profit: z.string().nullable().optional(),
  /** Set when the assembly was taken apart again. */
  reversed: z
    .object({ on: z.string(), reason: z.string(), byName: z.string().nullable() })
    .nullable()
    .optional(),
  parts: z.array(
    z.object({
      itemId: z.string(),
      itemCode: z.string(),
      itemName: z.string(),
      unitCode: z.string(),
      qty: z.number().int(),
      /** The serial numbers used, for a part tracked by serial number. */
      serialNos: z.array(z.string()),
    }),
  ),
  /** The serial-numbered units the assembly made. */
  units: z.array(
    z.object({
      serialUnitId: z.string(),
      serialNo: z.string(),
      chassisNo: z.string().nullable(),
      motorNo: z.string().nullable(),
    }),
  ),
});
export type Assembly = z.infer<typeof AssemblySchema>;

export const AssemblyListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  branchId: z.uuid().optional(),
});
export type AssemblyListQuery = z.input<typeof AssemblyListQuerySchema>;
export const AssemblyListResponseSchema = paginatedSchema(AssemblySchema);
export type AssemblyListResponse = z.infer<typeof AssemblyListResponseSchema>;

/** Takes an assembly apart again: the product leaves stock and the parts come back. A reason is needed. */
export const ReverseAssemblyRequestSchema = z.object({
  reason: z.string().trim().min(3, 'Enter the reason').max(300, 'Use at most 300 characters'),
});
export type ReverseAssemblyRequest = z.input<typeof ReverseAssemblyRequestSchema>;
