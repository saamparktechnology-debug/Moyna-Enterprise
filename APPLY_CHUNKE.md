# Chunk E Overlay — Apply & Verify

## What's Included (24 files)
1. **Vehicles Filter Bar Alignment** (`apps/web/src/features/vehicles/vehicles-page.tsx`)
   - Labeled single-line toolbar filters (`Delivery`, `Insurance`, `Registration`, `Mode`) matching `InvoicesPage`.
2. **Assembled Items `isVehicle` Flag**
   - `packages/contracts/src/assembly.ts`
   - `apps/api/src/features/assembly/assembly.service.ts`
   - `apps/web/src/features/assembly/assembly-dialog.tsx`
3. **Expense Tracker & Recurring Payment Alerts (`/expenses`)**
   - Migration `20261228000400_expense_tracker` (`expense_categories` seeded with 10 defaults, `recurring_expenses`, `expenses`, RLS policies, `worker_alert_expenses(date)` SQL function).
   - Worker integration in `apps/worker/src/jobs/reminders.ts` (`EXPENSE_DUE_SOON` / `EXPENSE_OVERDUE` deduplicated in-app alerts).
   - Contracts, API module (`apps/api/src/features/expenses/*`), Web UI (`apps/web/src/features/expenses/*`), navigation & routes.
   - **Categories** modal button placed inside the **Recurring schedules** tab (matching `Items -> Categories`).

## Notes
- Does **not** touch `.env.example` or messaging files.
- If you haven't applied `Moyna-Enterprise-ChunkD-Fix2.zip` yet, apply it first (it fixes `invoice-form-dialog.tsx` and `vehicles-page.test.tsx`, which Chunk E does not overwrite).

## Apply & Verify (Windows PowerShell)
```powershell
Expand-Archive -Path "Moyna-Enterprise-ChunkE-Overlay.zip" -DestinationPath "." -Force
pnpm db:migrate
pnpm db:generate
pnpm build:packages
pnpm typecheck
pnpm --filter @erp/api test -- expense-schedule
pnpm --filter @erp/web test -- expenses-page vehicles-page navigation
```
