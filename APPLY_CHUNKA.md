# Moyna Enterprise — Chunk A Overlay (Billing, Invoice PDF, Receipt Note, Free Gift, Branch GST, Secondary Phone, Search)

## What is included (21 files)
1. **Invoice PDF + Detail View (#1 & #6):**
   - Always prints the **Rate** column (even when quantity is 1).
   - Moves discount out of the Description column into its own dedicated **Discount** column.
   - Adds **Payment Details** (Paid, Credited if any, Balance Due, and recorded payment receipts with date/mode/reference/amount) on both the Invoice PDF and the Invoice Detail dialog.
2. **Advance / Payment Receipt Note (#2):**
   - Prints `payment.note` on the Receipt PDF (and secondary phone when set).
3. **Free Gift Flag on Invoice Lines (#3):**
   - Adds `invoice_lines.is_free_gift` (`boolean`, default `false`).
   - Checkbox per line in Invoice Form locks price/discount/tax/amount to `0.00`, bypasses minimum selling price and discount approval checks, still deducts inventory stock on issue, and renders `FREE GIFT` on UI and PDF.
4. **Branch GST Fallback (#4):**
   - Branches without their own GSTIN automatically fall back to the single company GSTIN configured in **Settings → Company → GSTIN**.
5. **Secondary Mobile Number (#5):**
   - Adds optional `customers.secondary_phone` (10-digit Indian mobile format, indexed for search).
   - Editable in Customer form and inline New Customer form during billing; displayed as `primary / secondary` in Customers list, Invoice Detail, Invoice PDF (`Mob:- pnumber / snumber`), and Receipt PDF.
6. **Expanded Invoice Search (#7):**
   - Search invoices by invoice number, customer name, primary/secondary phone, customer address, item name, or item code.

> **Guaranteed untouched:** `.env.example` and all messaging files are completely untouched.

## How to apply (Windows PowerShell)
Run from your project root (e.g. `D:\Saampark\Moyna-Enterprise`):

```powershell
Expand-Archive -Path "$HOME\Downloads\Moyna-Enterprise-ChunkA-Overlay.zip" -DestinationPath . -Force
pnpm db:migrate
pnpm db:generate
pnpm build:packages
pnpm typecheck
pnpm --filter @erp/api test -- invoice-pdf receipt-pdf
pnpm --filter @erp/web test -- customers invoice-form invoice-print
```
