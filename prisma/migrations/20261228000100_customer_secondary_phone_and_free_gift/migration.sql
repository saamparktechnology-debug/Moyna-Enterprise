-- Chunk A: optional secondary phone on customers and free-gift flag on invoice lines.
ALTER TABLE "customers" ADD COLUMN "secondary_phone" TEXT;
ALTER TABLE "customers" ADD CONSTRAINT "chk_customers_secondary_phone_format"
  CHECK ("secondary_phone" IS NULL OR "secondary_phone" ~ '^[6-9][0-9]{9}$');
CREATE INDEX "customers_secondary_phone_idx" ON "customers" ("secondary_phone");

ALTER TABLE "invoice_lines" ADD COLUMN "is_free_gift" BOOLEAN NOT NULL DEFAULT false;
