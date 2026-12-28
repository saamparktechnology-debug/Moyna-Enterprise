# Applying Chunk C + Chunk D Overlays

> **Important:** Apply **Chunk C first**, then **Chunk D** (both touch `prisma/schema.prisma`, `packages/contracts/src/billing.ts`, `billing.mapper.ts`, `billing.service.ts`, and `invoice-form-dialog.tsx`, and Chunk D already includes Chunk C's changes in those shared files).

## What's Included in Chunk D (Item #11)
- **Item Master (`items.is_vehicle`):** Mark items as vehicles in `ItemFormDialog` and API.
- **Invoice Vehicle Billing Details:** Optional/auto-enabled Insurance, RTO Registration, and External Finance/EMI fields on `InvoiceFormDialog` (external finance EMI is tracked separately and never added to dealership dues).
- **Auto-Tracked Vehicle Sales (`vehicle_sales` table with branch RLS + `erp_app` grants):** Automatically created when issuing a vehicle invoice.
- **`/vehicles` Tracking Module (API + Web):**
  - Insurance & Vehicle IDs (Chassis No, Motor No, Insurer, Policy No, Amount, Date)
  - **Insurance → Registration Sequence Guard:** Blocks marking RTO Registration as `Applied` or `Done` until Insurance is marked `Done`.
  - **Printable Registration PDF (`GET /vehicles/:id/registration-pdf`):** Dealer letterhead, owner KYC, chassis/motor IDs, insurance policy, RTO details, and hypothecation details.
  - **External Finance / EMI Tracking:** Financier, loan account, finance amount, down payment, monthly EMI, tenure, disbursement status — completely separate from dealership dues.
  - **Vehicle Delivery + Super Admin Dues Override:** Shows live dealership dues warning; blocks delivery while dues remain unless a **Super Admin** checks the override and records an audit-logged reason.

## Apply & Verify Both Chunk C + Chunk D (Windows PowerShell)

```powershell
Expand-Archive -Path "$HOME\Downloads\Moyna-Enterprise-ChunkC-Overlay.zip" -DestinationPath "." -Force
Expand-Archive -Path "$HOME\Downloads\Moyna-Enterprise-ChunkD-Overlay.zip" -DestinationPath "." -Force
pnpm db:migrate
pnpm db:generate
pnpm build:packages
pnpm typecheck
pnpm --filter @erp/api test -- invoice-pdf vehicle-registration-pdf
pnpm --filter @erp/web test -- invoice-form vehicles-page navigation
```
