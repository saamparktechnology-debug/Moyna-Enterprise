# Applying Chunk C Overlay — Free Servicing Master (Item #8)

## What's Included
- **Database Migration & Prisma Schema:**
  - `service_plans` master table (name, service_count, validity_months, interval_days, description, is_active, row_version)
  - `invoice_free_services` branch-scoped schedule table with RLS (`app_branch_allowed(branch_id)`) and `ON DELETE CASCADE` on `invoice_id`
  - `invoices.service_plan_id`, `free_service_count`, `free_service_notes`
  - Explicit `GRANT SELECT, INSERT, UPDATE, DELETE` to `erp_app`
- **Contracts & API:**
  - `GET /service-plans`, `POST /service-plans`, `PATCH /service-plans/:id`
  - `POST /invoices/:id/free-services/:serviceId/complete`
  - Auto-generates `invoice_free_services` rows when issuing an invoice with a plan; cancels pending free services when cancelling an invoice
  - Prints `Free Servicing: <Plan Name> — N free services (<notes>)` in the invoice PDF footer
- **Web UI & Tests:**
  - **Servicing master** tab in Sales (`InvoicesPage`) for managing free servicing plans
  - **Free servicing plan** selector in `InvoiceFormDialog`
  - **Free servicing** schedule + inline **Mark completed** action in `InvoiceDetailDialog`
  - Updated `invoice-pdf.test.ts`, `invoice-form.test.tsx`, and shared `billingHandlers()` in `test-data.ts`

## Apply & Verify (Windows PowerShell)

```powershell
Expand-Archive -Path "$HOME\Downloads\Moyna-Enterprise-ChunkC-Overlay.zip" -DestinationPath "." -Force
pnpm db:migrate
pnpm db:generate
pnpm build:packages
pnpm typecheck
pnpm --filter @erp/api test -- invoice-pdf
pnpm --filter @erp/web test -- invoice-form
```
