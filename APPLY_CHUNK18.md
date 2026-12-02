# Chunk 18 — Super Admin SMS sign-in, "add lead" fix, per-role e2e, line labels, company name and logo, outside trade-ins

Copy these files over the project (same paths), then:

```bash
pnpm install
pnpm db:generate     # REQUIRED: regenerates the Prisma client (new models)
pnpm db:migrate        # applies 20261130000100_super_admin_login_otp, 20261130000200_company_logo_setting, 20261201000100_outside_trade_ins
pnpm --filter @erp/api exec prisma generate   # new models: OutsideTradeIn, OutsideTradeInPart
pnpm build:packages    # contracts changed
```

## New environment variables (see .env.example)
| Variable | Needed | Meaning |
| --- | --- | --- |
| `STARTMESSAGING_API_KEY` | production | Key for https://startmessaging.com non-DLT OTP |
| `SUPER_ADMIN_OTP_PHONE` | production | Phone (10 digits) that receives every Super Admin code |
| `STARTMESSAGING_TEMPLATE_ID` | if your account needs one | Template for the OTP message |
| `STARTMESSAGING_API_URL`, `STARTMESSAGING_APP_NAME`, `OTP_COUNTRY_CODE` | no | Defaults: api.startmessaging.com, "Moyna Enterprise", 91 |
| `OTP_FIXED_CODE` | tests only | Fixed code, refused in production. e2e uses 246810 |

Sign-in: Super Admin = username + password, then the 6-digit SMS code. Everyone else = username + password.

## Run
```bash
pnpm e2e e2e/roles.spec.ts     # every role, every endpoint, business flow
```

## Company name and logo
Settings -> Company details: set **Company name** and **Company logo** (upload; it is shrunk to fit automatically).
The sidebar shows them in place of the default mark and the word "ERP" (the default stays until they are set).
Any signed-in user can read them (`GET /branding`); only people with `settings.manage` can change them.

## Form line labels
Line fields on the purchase order, transfer, invoice and quotation forms are now "Item for line 1", "Quantity for line 1",
"Price for line 1" and so on, so a screen reader says which line a field belongs to. Unit tests were aligned.

## Vehicles bought from another company (outside trade-ins)
Exchanges only take back a vehicle **we sold** (it needs our original invoice). A vehicle bought elsewhere is now a **trade-in**:
menu **Trade-ins** (Sales and customers), permission `invoices.view` to see, `exchanges.request` to ask, `exchanges.approve` to decide.

1. Ask: pick the issued invoice it is part payment for, then the vehicle, who it was bought from (and their invoice no.), serial/chassis, its value (not above the invoice), and what becomes of it:
   - **Keep for resale**: a serial-tracked model is chosen; on approval the unit enters stock as *Returned* (ledger `EXCHANGE_IN`). A stock adjustment "Returned -> Available" makes it sellable, then it is sold on any invoice as usual.
   - **Dismantle into parts**: list the parts and quantities (loose, non-serial items); on approval each is added to *Available* stock.
   - **Scrap**: nothing enters stock.
2. Approve (another person, or a Super Admin): in one step the value is paid in as a trade-in receipt (mode `EXCHANGE`) and applied to the invoice (up to what it still owes; any excess stays as customer credit). Reject needs a note; the person who asked can withdraw.
3. **Super Admin above the limit**: an Admin may approve up to the limit; above it only a Super Admin can. Set it in **Settings -> Approval limits -> Outside trade-in approval limit (rupees)**. If it is not set, the existing exchange limit applies.

Numbers use a new series `TIN` (e.g. `HQTIN/2627/00001`). Every request, decision and stock effect is audited (`TRADE_IN_*`).

## Tests
```bash
pnpm --filter @erp/api exec vitest run --project integration test/integration/trade-ins.int.test.ts
pnpm exec vitest run src/features/trade-ins        # in apps/web
pnpm e2e e2e/trade-ins.spec.ts                     # resale -> sold, parts -> stock, scrap, reject, Admin limit
```
