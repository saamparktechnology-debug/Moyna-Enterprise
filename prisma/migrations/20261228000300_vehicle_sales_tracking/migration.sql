-- Chunk D: Vehicle flag on items, vehicle billing details on invoices, and vehicle_sales tracking table

ALTER TABLE items
  ADD COLUMN IF NOT EXISTS is_vehicle BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS is_vehicle_sale BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS vehicle_insurance_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS vehicle_insurance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vehicle_registration_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS vehicle_registration_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vehicle_finance_type VARCHAR(20),
  ADD COLUMN IF NOT EXISTS vehicle_financier_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS vehicle_finance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vehicle_down_payment NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vehicle_emi_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vehicle_emi_tenure_months INTEGER;

CREATE TABLE IF NOT EXISTS vehicle_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  invoice_id UUID NOT NULL UNIQUE REFERENCES invoices(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id),
  item_id UUID REFERENCES items(id),
  serial_unit_id UUID REFERENCES serial_units(id),
  chassis_no VARCHAR(80),
  motor_no VARCHAR(80),
  model_name VARCHAR(160),

  insurance_required BOOLEAN NOT NULL DEFAULT true,
  insurance_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  insurance_provider VARCHAR(120),
  insurance_policy_no VARCHAR(80),
  insurance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  insurance_done_on DATE,

  registration_required BOOLEAN NOT NULL DEFAULT true,
  registration_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  registration_no VARCHAR(40),
  registration_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  registration_applied_on DATE,
  registration_done_on DATE,
  rto_office VARCHAR(120),

  finance_type VARCHAR(20) NOT NULL DEFAULT 'CASH',
  financier_name VARCHAR(120),
  loan_account_no VARCHAR(80),
  finance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  down_payment_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  emi_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  emi_tenure_months INTEGER,
  finance_disbursed BOOLEAN NOT NULL DEFAULT false,
  finance_disbursed_on DATE,

  delivery_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  delivered_on DATE,
  delivered_by UUID REFERENCES users(id),
  delivery_dues_override BOOLEAN NOT NULL DEFAULT false,
  delivery_override_reason TEXT,
  delivery_override_by UUID REFERENCES users(id),

  notes TEXT,
  row_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_by UUID
);

CREATE INDEX IF NOT EXISTS vehicle_sales_branch_delivery_idx ON vehicle_sales (branch_id, delivery_status);
CREATE INDEX IF NOT EXISTS vehicle_sales_customer_idx ON vehicle_sales (customer_id);
CREATE INDEX IF NOT EXISTS vehicle_sales_registration_no_idx ON vehicle_sales (registration_no);

ALTER TABLE vehicle_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_sales FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vehicle_sales_branch_policy ON vehicle_sales;
CREATE POLICY vehicle_sales_branch_policy ON vehicle_sales
  USING (app_branch_allowed(branch_id))
  WITH CHECK (app_branch_allowed(branch_id));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE vehicle_sales TO erp_app;
  END IF;
END $$;
