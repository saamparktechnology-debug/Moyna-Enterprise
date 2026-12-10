-- Details printed under an item on an invoice: colour, motor, controller, tyres, battery and its serial numbers.
-- Free text, one row per line; a row may end with " | 4" for the quantity shown beside it.
ALTER TABLE "invoice_lines" ADD COLUMN "details" TEXT;
ALTER TABLE "invoice_lines" ADD CONSTRAINT "chk_invoice_lines_details_length" CHECK ("details" IS NULL OR char_length("details") <= 1000);
