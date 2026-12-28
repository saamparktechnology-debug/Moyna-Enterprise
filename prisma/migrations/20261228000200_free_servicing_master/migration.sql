-- Free Servicing Master (`service_plans`) and per-invoice free servicing records (`invoice_free_services`).

CREATE TABLE "service_plans" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "service_count" integer NOT NULL,
  "validity_months" integer NOT NULL,
  "interval_days" integer,
  "description" text,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "service_plans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_service_plans_name" CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  CONSTRAINT "chk_service_plans_count" CHECK (service_count BETWEEN 1 AND 24),
  CONSTRAINT "chk_service_plans_validity" CHECK (validity_months BETWEEN 1 AND 60),
  CONSTRAINT "chk_service_plans_interval" CHECK (interval_days IS NULL OR interval_days BETWEEN 1 AND 365)
);

CREATE UNIQUE INDEX "service_plans_name_key" ON "service_plans" (lower(btrim("name")));
CREATE INDEX "service_plans_is_active_idx" ON "service_plans" ("is_active");
CREATE TRIGGER "service_plans_row_version" BEFORE UPDATE ON "service_plans" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

ALTER TABLE "invoices"
  ADD COLUMN "service_plan_id" uuid,
  ADD COLUMN "free_service_count" integer,
  ADD COLUMN "free_service_notes" text;

ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_service_plan_id_fkey"
  FOREIGN KEY ("service_plan_id") REFERENCES "service_plans"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "invoices_service_plan_id_idx" ON "invoices" ("service_plan_id");

CREATE TABLE "invoice_free_services" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "invoice_id" uuid NOT NULL,
  "service_plan_id" uuid,
  "service_no" integer NOT NULL,
  "plan_name" text NOT NULL,
  "due_date" date,
  "status" text NOT NULL DEFAULT 'PENDING',
  "completed_on" date,
  "completed_by" uuid,
  "notes" text,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "invoice_free_services_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "invoice_free_services_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "invoice_free_services_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "invoice_free_services_service_plan_id_fkey" FOREIGN KEY ("service_plan_id") REFERENCES "service_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "invoice_free_services_completed_by_fkey" FOREIGN KEY ("completed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "chk_invoice_free_services_no" CHECK (service_no >= 1),
  CONSTRAINT "chk_invoice_free_services_status" CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED'))
);

CREATE UNIQUE INDEX "invoice_free_services_invoice_id_service_no_key" ON "invoice_free_services" ("invoice_id", "service_no");
CREATE INDEX "invoice_free_services_branch_id_status_idx" ON "invoice_free_services" ("branch_id", "status");
CREATE INDEX "invoice_free_services_invoice_id_idx" ON "invoice_free_services" ("invoice_id");
CREATE INDEX "invoice_free_services_due_date_idx" ON "invoice_free_services" ("due_date");
CREATE TRIGGER "invoice_free_services_row_version" BEFORE UPDATE ON "invoice_free_services" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

ALTER TABLE "invoice_free_services" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "invoice_free_services_branch_scope" ON "invoice_free_services" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "service_plans", "invoice_free_services" TO erp_app;
  END IF;
END $$;
