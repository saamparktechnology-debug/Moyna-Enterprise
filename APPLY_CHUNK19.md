# Chunk 19 Overlay — Direct New-Customer Billing, Serial Dropdown Fix, Custom Passwords

This overlay contains **16 modified source files** (zero database migrations, zero changes to any messaging module).

## What Changed

1. **Direct Billing for New Customers (Inline Customer Creation)**
   - `packages/contracts/src/billing.ts`: `CreateInvoiceRequestSchema` and `PreviewInvoiceRequestSchema` accept either `customerId` or `newCustomer` (`CreateCustomerRequestSchema`).
   - `apps/api/src/features/billing/billing.service.ts`: `preview()` computes live CGST/SGST/IGST using `newCustomer.stateCode`; `createDraft()` checks `customers.manage`, validates state and duplicate phone/GSTIN, creates the `Customer` row + `CUSTOMER_CREATED` audit log inside the same DB transaction, and binds the new `customerId` to the invoice draft.
   - `apps/web/src/features/billing/invoice-form-dialog.tsx` & `use-billing.ts`: Adds an `Existing customer` / `New customer` toggle (plus a `+ Add as new customer` shortcut when search finds no match) with inline Name, Phone, Address, State, GSTIN, and Email fields; invalidates `['customers']` alongside `['invoices']` on save.

2. **Serial Number Dropdown Fix in Invoices**
   - `apps/web/src/lib/api-client.ts` & `apps/web/src/features/inventory/inventory-api.ts`: Allows per-request `x-branch-id` override on `api.get` so `listSerialUnits` queries the invoice form's selected branch instead of the topbar's active branch.
   - `packages/contracts/src/billing.ts` & `apps/api/src/features/billing/billing.mapper.ts`: Exposes `isSerialized` on invoice line DTOs so editing a draft preserves serialized item state even when a serial isn't selected yet.
   - `apps/web/src/features/billing/use-billing.ts` & `invoice-form-dialog.tsx`: Raises `pageSize` to `100`, clears stale serial selections on branch change, renders fallback `<option>` for saved draft serials, displays `serialNo · chassisNo`, and shows clear loading/empty/branch-required/error states.

3. **Custom Passwords for Admin & Super Admin (No Random Passwords)**
   - `packages/contracts/src/users.ts` & `packages/contracts/src/auth.ts`: `password` is now required (`NewPasswordSchema`) on both user creation and password reset; `mustChangePassword` defaults to `false`.
   - `apps/api/src/features/users/users.service.ts` & `apps/api/src/features/auth/auth.service.ts`: Removes random temporary password generation and `isSuperAdmin`-only password gates so both Admin and Super Admin set custom passwords; allows Super Admin to change their own password from the Users page (preserving their current session and auditing `PASSWORD_CHANGED`).
   - `apps/web/src/features/users/users-api.ts`, `use-users.ts`, `user-form-dialog.tsx`, `user-status-dialog.tsx`, `users-page.tsx`: Shows required password input to both Admin and Super Admin on create and password change, adds "Change password" on the Super Admin's own row, and removes the temporary-password popup.

## How to Apply

1. Extract this archive into the **project root** (overwriting the 16 existing files).
2. No Prisma migration is required.
3. Rebuild shared packages and verify:
   ```bash
   pnpm build:packages
   pnpm typecheck
   pnpm lint
   pnpm test
   ```
   > **Note:** Existing integration/UI tests in `users.int.test.ts`, `auth.int.test.ts`, and `users-page.test.tsx` that assert the old auto-generated temporary password behavior will need updating if you run the full test suite.
