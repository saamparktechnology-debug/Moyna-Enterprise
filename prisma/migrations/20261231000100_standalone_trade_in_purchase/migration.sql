-- Standalone old-product cash purchase (no new invoice required) on outside_trade_ins.
ALTER TABLE "outside_trade_ins"
  ALTER COLUMN "invoice_id" DROP NOT NULL,
  ADD COLUMN "kind" text NOT NULL DEFAULT 'PART_PAYMENT',
  ADD COLUMN "seller_name" text,
  ADD COLUMN "seller_phone" text,
  ADD COLUMN "payout_mode_code" text REFERENCES "payment_modes"("code"),
  ADD COLUMN "payout_reference" text,
  ADD COLUMN "paid_out_at" timestamptz,
  ADD COLUMN "paid_out_by" uuid REFERENCES "users"("id");

ALTER TABLE "outside_trade_ins"
  ADD CONSTRAINT "chk_outside_trade_ins_kind" CHECK ("kind" IN ('PART_PAYMENT', 'CASH_PURCHASE')),
  ADD CONSTRAINT "chk_outside_trade_ins_invoice_or_cash" CHECK ("kind" = 'CASH_PURCHASE' OR "invoice_id" IS NOT NULL);

CREATE INDEX IF NOT EXISTS "outside_trade_ins_kind_idx" ON "outside_trade_ins"("branch_id", "kind");
CREATE INDEX IF NOT EXISTS "outside_trade_ins_payout_mode_idx" ON "outside_trade_ins"("payout_mode_code");
CREATE INDEX IF NOT EXISTS "outside_trade_ins_paid_out_by_idx" ON "outside_trade_ins"("paid_out_by");
