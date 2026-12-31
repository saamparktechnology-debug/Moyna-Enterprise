-- Enhanced Assembly: colour, date, time taken, manager/admin approval, labours, outside parts, missing items.
ALTER TABLE "assemblies"
  ADD COLUMN "color" text,
  ADD COLUMN "assembled_on" date,
  ADD COLUMN "time_taken_minutes" integer,
  ADD COLUMN "approval_status" text NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN "approved_by" uuid REFERENCES "users"("id"),
  ADD COLUMN "approved_at" timestamptz,
  ADD COLUMN "rejection_reason" text;

ALTER TABLE "assemblies"
  ADD CONSTRAINT "chk_assemblies_time_taken_pos" CHECK ("time_taken_minutes" IS NULL OR "time_taken_minutes" > 0),
  ADD CONSTRAINT "chk_assemblies_approval_status" CHECK ("approval_status" IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED'));

CREATE INDEX IF NOT EXISTS "assemblies_approval_status_idx" ON "assemblies"("branch_id", "approval_status");
CREATE INDEX IF NOT EXISTS "assemblies_approved_by_idx" ON "assemblies"("approved_by");

CREATE TABLE "assembly_labours" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL REFERENCES "branches"("id"),
  "assembly_id" uuid NOT NULL REFERENCES "assemblies"("id") ON DELETE CASCADE,
  "staff_id" uuid REFERENCES "staff"("id"),
  "worker_name" text NOT NULL,
  "role" text,
  "minutes_worked" integer CHECK ("minutes_worked" IS NULL OR "minutes_worked" > 0),
  "wage_amount" numeric(14, 2) CHECK ("wage_amount" IS NULL OR "wage_amount" >= 0),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "assembly_labours_assembly_idx" ON "assembly_labours"("assembly_id");
CREATE INDEX "assembly_labours_branch_idx" ON "assembly_labours"("branch_id");
CREATE INDEX "assembly_labours_staff_idx" ON "assembly_labours"("staff_id");

CREATE TABLE "assembly_outside_parts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL REFERENCES "branches"("id"),
  "assembly_id" uuid NOT NULL REFERENCES "assemblies"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "qty" numeric(14, 3) NOT NULL CHECK ("qty" > 0),
  "unit" text,
  "unit_cost" numeric(14, 2) CHECK ("unit_cost" IS NULL OR "unit_cost" >= 0),
  "vendor" text,
  "note" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "assembly_outside_parts_assembly_idx" ON "assembly_outside_parts"("assembly_id");
CREATE INDEX "assembly_outside_parts_branch_idx" ON "assembly_outside_parts"("branch_id");

CREATE TABLE "assembly_missing_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL REFERENCES "branches"("id"),
  "assembly_id" uuid NOT NULL REFERENCES "assemblies"("id") ON DELETE CASCADE,
  "item_id" uuid REFERENCES "items"("id"),
  "name" text NOT NULL,
  "qty" integer NOT NULL CHECK ("qty" > 0),
  "status" text NOT NULL DEFAULT 'MISSING' CHECK ("status" IN ('MISSING', 'ORDERED', 'RECEIVED')),
  "note" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "assembly_missing_items_assembly_idx" ON "assembly_missing_items"("assembly_id");
CREATE INDEX "assembly_missing_items_branch_idx" ON "assembly_missing_items"("branch_id");
CREATE INDEX "assembly_missing_items_item_idx" ON "assembly_missing_items"("item_id");

ALTER TABLE "assembly_labours" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "assembly_outside_parts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "assembly_missing_items" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "assembly_labours_branch" ON "assembly_labours"
  USING (app_branch_allowed("branch_id"))
  WITH CHECK (app_branch_allowed("branch_id"));

CREATE POLICY "assembly_outside_parts_branch" ON "assembly_outside_parts"
  USING (app_branch_allowed("branch_id"))
  WITH CHECK (app_branch_allowed("branch_id"));

CREATE POLICY "assembly_missing_items_branch" ON "assembly_missing_items"
  USING (app_branch_allowed("branch_id"))
  WITH CHECK (app_branch_allowed("branch_id"));

GRANT SELECT, INSERT, UPDATE, DELETE ON "assembly_labours", "assembly_outside_parts", "assembly_missing_items" TO erp_app;
