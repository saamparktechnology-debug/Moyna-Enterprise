-- Post-receipt discrepancy reporting, supplier replacement settlement, and quick-unload GRN count verification

ALTER TYPE "DiscrepancyResolution" ADD VALUE IF NOT EXISTS 'REPLACEMENT_RECEIVED';

ALTER TABLE "goods_receipts"
  ADD COLUMN IF NOT EXISTS "needs_verification" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "verified_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "verified_by" UUID REFERENCES "users"("id");

CREATE INDEX IF NOT EXISTS "goods_receipts_needs_verification_idx"
  ON "goods_receipts" ("branch_id", "needs_verification")
  WHERE "needs_verification" = true AND "verified_at" IS NULL;

ALTER TABLE "discrepancies"
  ADD COLUMN IF NOT EXISTS "is_post_receipt" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "note" TEXT,
  ADD COLUMN IF NOT EXISTS "replacement_note" TEXT,
  ADD COLUMN IF NOT EXISTS "actual_item_id" UUID REFERENCES "items"("id");

CREATE INDEX IF NOT EXISTS "discrepancies_actual_item_id_idx"
  ON "discrepancies" ("actual_item_id");
