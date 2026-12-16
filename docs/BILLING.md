# Billing and invoicing (Stage 4, module 4.7: invoices, the Sales screens and credit notes)

Part A is the invoicing backend, part B the Sales screens and part C credit notes.

## Life of an invoice

**Draft → Issued → Cancelled.** A draft can be edited (its lines are replaced) or discarded. Issuing gives it a number and moves the stock; from then on it is fixed. An issued invoice can only be cancelled, and a cancelled one never changes. A draft never touches stock or takes a number.

- `POST /invoices/preview` works out what an invoice would come to, exactly as saving would, without storing anything.
- Edits send the `rowVersion` they read; a stale edit answers 409.
- **Cancel and reissue** cancels the invoice (with a reason) and starts a new draft with the same lines that points back at it, in one step.

## Money

- Every figure is worked out on the server from the lines; the browser sends only the item, quantity, unit price and discount. Items carry no list price, so the unit price is typed in.
- **Tax is worked out line by line**, on the price after the discount, and rounded half up to the paisa. Inside the state the tax splits into CGST and SGST, with the odd paisa on the SGST side; across a state border the whole of it is IGST. An invoice without GST carries no tax and no GSTIN, and its lines carry no HSN or rate.
- **Place of supply** is the customer's state, or the branch's state when the customer has none. It is inter-state when that differs from the selling branch's state.
- The total is rounded to the nearest rupee and the difference (at most 50 paise either way) is kept as the **round-off**, so taxable value plus tax plus round-off is always exactly the total. The database checks this arithmetic itself.
- A GST invoice needs a GST rate on every item and a GSTIN on the branch. Both GSTINs are copied onto the invoice when it is issued.

## Discounts

Staff may give up to **5% of a line's price** (`DISCOUNT_STAFF_LIMIT_PERCENT`). A bigger discount can be drafted, but only someone who holds `discounts.approve` can issue the invoice; anyone else is told to ask a manager. The audit entry records that a discount was approved. A discount larger than the price is refused.

## Numbers

Numbers come from the shared branch series (one for GST invoices, one for invoices without GST, restarting each financial year) and are taken **when the invoice is issued, inside the same transaction as everything else**. If anything fails (not enough stock, an expired battery, a refused discount) the transaction rolls back and no number is used, so the series has no gaps even when many invoices are issued at once.

## Stock, serial units and batteries

- Issuing takes plain stock out of Available (`SALE`) and moves a serial unit to Sold. A serial item is sold one unit at a time; the unit must be in the branch and available when the invoice is issued (a draft may name a unit that is reserved, but it cannot be issued until it is available). Two invoices competing for the last unit: one issues, the other is refused.
- An **expired battery** cannot be sold without a reason from someone who holds `batteries.override_expiry`; the override is audited.
- The warranty of a battery starts on the day of the sale. A **vehicle sold with batteries fitted** takes them with it: they move from Reserved to Sold and their warranties start the same day.
- Cancelling puts everything back (`SALE_RETURN`), takes the warranties back and returns fitted batteries to Reserved. The invoice number stays used.

## Cancelling

Needs `invoices.cancel`, a reason and the current version, and works once even when two people try at the same moment. It is refused while payments are recorded against the invoice, while a credit note exists, or after an exchange; the message says which.

## PDF

`GET /invoices/:id/pdf` returns a PDF download. It is written by a small built-in writer (no library), uses the standard fonts, and prints the parties, the lines with serial numbers, the tax split, the round-off, the total and the total in words (thousand, lakh, crore). Drafts say "DRAFT - this is not a valid invoice" and cancelled invoices say "CANCELLED - <reason>". Long invoices continue on further pages with the totals on the last. The rupee sign and non-Latin letters are not in the standard fonts and print as `?`.

## Events

Issuing and cancelling add `invoice.issued` and `invoice.cancelled` to the outbox for later modules.

## Endpoints

| Method and path                                                                                                             | Permission        |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `GET /invoices`, `GET /invoices/:id`, `GET /invoices/:id/pdf`                                                               | `invoices.view`   |
| `POST /invoices/preview`, `POST /invoices`, `PATCH /invoices/:id`, `POST /invoices/:id/discard`, `POST /invoices/:id/issue` | `invoices.create` |
| `POST /invoices/:id/cancel`, `POST /invoices/:id/reissue`                                                                   | `invoices.cancel` |

## Migration 12 (`20261007001200_invoicing`)

Cancel details and the link to the invoice that was replaced; a line number on each invoice line; arithmetic checks on invoices and lines; guards that freeze an issued invoice and its lines (only a cancel, or a new due date, is allowed); and two small guarded functions, `discard_invoice_draft` and `clear_invoice_draft_lines`, because the application role has no right to delete rows and these are the only two places a draft's rows are removed.

## The Sales screen (part B)

One page, `/sales` (needs `invoices.view`): a list that is searched by invoice number or customer and filtered by status and by kind, paged on the server. **New invoice** (needs `invoices.create`) opens the draft form.

- **The draft form**: choose the customer (type a name or phone number), the kind of invoice and an optional due date, then add lines. A line is an item, a price and an optional discount, plus a quantity or, for an item tracked by serial number, the serial number being sold (units already chosen on another line are not offered again). The totals underneath come from the server's own preview, so the screen never does its own tax sums and shows exactly what saving will store: IGST across a state border, CGST and SGST inside the state, no tax on an invoice without GST. A discount above 5% is flagged as one a manager must issue. The server's reasons are shown next to the line they are about.
- **The invoice**: shows the customer, the branch, the place of supply and why the tax is split the way it is, each line with its serial number, and the totals. A draft can be edited, issued (with an optional reason for selling an expired battery, which only a manager may give) or discarded after a second confirmation. An issued invoice can be cancelled, or cancelled and reissued (which opens the new draft), with a reason of at least three characters. A cancelled invoice shows who cancelled it and why. **Download PDF** is available for every invoice.
- Buttons appear only for what the person may do; the server decides in the end.

## Credit notes (part C)

A credit note takes goods back and credits the customer. It is **asked for** by someone with `credit_notes.create` and **approved** by someone with `credit_notes.approve` (managers). Only an issued invoice can be credited.

- **Amounts**: a line is credited in proportion to the share returned, rounded half up, for the price after the discount and for each part of the tax (CGST and SGST, or IGST), so the credit mirrors the invoice. Crediting everything that is left on a line takes exactly what is left, so many small credits always add back to the line to the paisa. Credit notes carry no round-off. A line that was given free cannot be credited.
- **No over-crediting**: for each invoice line, what is credited plus what is waiting for a decision can never be more than what was sold. Requests for the same invoice take turns (the invoice is locked), and the database refuses an over-credit even if the application did not. A rejected request releases its goods.
- **Approving**: takes the next gap-free credit note number for the branch **at that moment**, so a rejected or failed request never uses one, and puts the returned goods into the **Returned** stock state (`SALE_RETURN`), where they wait to be inspected and moved to Available, Damaged or Quarantine by a normal stock adjustment. A returned serial unit moves from Sold to Returned and its battery warranty is taken back. The invoice's customer is told through the `credit_note.approved` outbox event. Nobody approves a request they asked for, except a Super Admin.
- **Rejecting**: needs a reason. An approver may reject any request, and a person may withdraw one of their own. Nothing moves.
- **After the decision** the credit note and its lines never change: the database refuses it. An invoice with a waiting or approved credit note cannot be cancelled.
- Fitted batteries sold with a vehicle are not returned with it; return them as their own line if they are on the invoice, or adjust them in stock.
- `GET /invoices/:id/returnable` says what can still be credited on each line.

| Method and path                                                              | Permission                           |
| ---------------------------------------------------------------------------- | ------------------------------------ |
| `GET /credit-notes`, `GET /credit-notes/:id`, `GET /invoices/:id/returnable` | `invoices.view`                      |
| `POST /credit-notes`                                                         | `credit_notes.create`                |
| `POST /credit-notes/:id/approve`                                             | `credit_notes.approve`               |
| `POST /credit-notes/:id/reject`                                              | an approver, or the person who asked |

**Screens**: the Sales page has an **Invoices** tab and a **Credit notes** tab. An issued invoice shows **Raise credit note** (for people who may ask), which lists each line with what was sold, what is already credited and a box for how many to credit, and a reason. A credit note opens with its lines, tax and total, and Approve and Reject while it waits.

**Migration 13 (`20261007001300_credit_notes`)**: a status, tax columns and decision details on credit notes (the number is now optional until approval), the `credit_note_lines` table, and the guards above.

## Still to come after this module

- Payments, outstanding amounts and the credit applied to a customer's account are module 4.8.
- A printable PDF of a credit note is not built; the invoice PDF is.

## Payments

Payments against an invoice are handled by module 4.8 (see `PAYMENTS.md`). An invoice with live payments cannot be cancelled; a payment that has been reversed no longer counts.

## Brokers

A draft invoice may name a broker; commission is worked out when it is issued, lowered by approved credit notes and taken back if the invoice is cancelled. See `BROKERS.md`.

## Quotations

An invoice can be made from an accepted quotation (`POST /invoices/from-quotation`) and keeps its quoted prices. When it is issued, the quotation's advances are applied and the order must be paid for, unless a manager delivers it on credit with a reason. See `QUOTATIONS.md`.

## Exchanges

A vehicle sold on an invoice can be exchanged for another (module 4.12). While an exchange is pending or approved, neither the delivery invoice nor the invoice that sold the old vehicle can be cancelled, and the old vehicle cannot be credited. See `EXCHANGES.md`.

## Credit notes: batteries and PDF

Approving a credit note for a vehicle also returns the **batteries fitted in it**, as returned goods with their warranty cleared, traced to the credit note (`SALE_RETURN`). `GET /credit-notes/:id/pdf` gives the credit note as a PDF (same permission as reading it). A waiting or rejected credit note says on the page that it is not valid, and a non-GST one carries no GSTIN.

## Sale history filters (chunk 3)

The invoice list can be filtered by group (a top-level item category, with everything under it), by product category, and by broker. The filters combine with status, kind, customer, branch and dates. A group or category filter keeps the invoices that sold at least one item from it.

## The printed invoice (chunk 6)

The invoice PDF and the invoice dialog's print view follow the business's own printed invoice: a ruled frame, the company name, proprietor, GSTIN and address at the top, the buyer and a date / invoice number / vehicle number box, a table of Sl, Description, HSN/SAC, Quantity, Rate and Amount, the total in words, the GST rows (C.G.S.T, S.G.S.T or I.G.S.T, one pair per rate), the round off and the total, then the customer's signature and the company's. Amounts use Indian digit grouping. Credit notes and receipts use the same frame and heading. The heading comes from Settings, Company (name, proprietor, tagline, address, GSTIN, phone, invoice terms).

## GST on the bill, HSN and invoice numbers (chunk 7)

- The biller chooses the kind of invoice. On a GST invoice each line carries a GST rate and an HSN code, starting from the item's own and changed on the bill if needed; the rate must be one of the GST rates. A bill without GST charges no tax whatever the item says.
- To issue a GST invoice to a buyer **with a GSTIN**, every line needs an HSN code (4 to 8 digits). Without a GSTIN it is optional. A draft can be saved without it. A code that is not in the list yet is added to it.
- An invoice number is the prefix, a dash and the date and time of issue in India time: `ME-111120261123` is 11 November 2026 at 11:23. The prefix is the setting Company > Invoice number prefix (default ME). If two invoices fall in the same minute the second takes the next free minute. These numbers are unique but not consecutive.

## Details under an item (2026-12-10)

To print an item the way the business's handwritten invoice does (colour, motor, controller, tyres, rim, battery and its serial numbers), each invoice line has an optional **Details** box. One row per line, at most 12 rows and 90 characters a row (1000 characters in all). Blank rows are dropped.

- `Motor - 1800W | 4` shows `4` in the Quantity column beside that row.
- A row starting with `>` is printed with an arrow, for serial numbers.
- A row that is just `@serial` marks where the chassis (`CH No-`) or serial (`S/N-`) number of the line goes. Without it, that number comes after the details.
- Under the name, with the details, the amount is printed on the first row; the line's own quantity sits beside the chassis or serial number. The Rate column is printed only when the quantity is more than one.
- The details are kept with the invoice (`invoice_lines.details`, migration `20261210000100_invoice_line_details`), copied when an invoice is cancelled and reissued, shown in the invoice dialog and printed in the PDF. They are free text and are not translated.
- A bullet (•) in the company address (Settings, Company) is printed as a bullet. "Place of supply" is printed under the buyer only for a sale to another state; "Page 1 of 1" is not printed on a one-page invoice.

## Logo and product pictures on the invoice (2026-12-10)

- The company logo (Settings > Company, the same image as the sidebar; PNG or JPEG; until one is set, the Moyna Enterprise EV Showroom logo in `packages/contracts/src/default-logo.ts`) is printed at the top left of the invoice, credit note and receipt, and the company name, proprietor, GSTIN and address move right to make room. With no logo the heading stays as before.
- Real product photos are printed faintly (70% visibility) in the empty part of the item table, under the last item, and above the signatures in the print view. Put .png or .jpg photos (up to four, in file-name order, ideally under 150 KB on a white or transparent background) in `apps/api/assets/products/` for the PDF and `apps/web/src/assets/products/` for the print view (three are there now: e-rickshaw, battery, motor, cut out of the Saampark artwork; replace them with your own photos any time). With no photos there, nothing is printed.
- The PDF builder embeds the logo itself (`pdf-image.ts`; JPEG as is, PNG decoded and shrunk to at most 320 px, transparency kept). A logo it cannot read is skipped and the document is still made.

## Selling price limits (2026-12-16)

- Each item has an **original price** (the real cost, Super Admin only), a **minimum selling price** and a **maximum price** (both before GST). Only a Super Admin can set them. Admin and staff see the minimum and maximum in the item list and under the price box on an invoice line, and never see the original price.
- **No sale below the minimum.** An invoice (draft, preview, issue, reissue, from a quotation) is refused when a line's price per unit, after the line discount, is under the item's minimum selling price. Nobody can override it, a Super Admin included. An item with no minimum has no limit.
- The maximum price is shown as a guide and is not enforced. The minimum cannot be above the maximum (checked on the form, in the API and by the database).
- Migration `20261216000100_item_price_limits` adds `items.min_selling_price` and `items.max_price`.

## Passwords (2026-12-16)

- A password needs at least **8 characters** (it was 12). The other rules are unchanged: not a common password, no simple repeats or sequences, not the username or email name, different from the current one.
- A **Super Admin can type the password** when creating a user and when resetting one, instead of using the generated temporary one. The box is optional; empty means "make one". A tick box says whether the person must choose their own password at the next sign-in (ticked by default). Admins cannot type a password for someone; they still get a generated one.
- API: `POST /users` takes optional `password` and `mustChangePassword`; `POST /auth/users/:id/reset-password` takes the same.
