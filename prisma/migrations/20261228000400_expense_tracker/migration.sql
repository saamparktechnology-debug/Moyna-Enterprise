-- Chunk E: Expense Tracker & Recurring Payment Alerts

CREATE TABLE IF NOT EXISTS expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(240),
  is_active BOOLEAN NOT NULL DEFAULT true,
  row_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_by UUID
);

INSERT INTO expense_categories (name, description) VALUES
  ('Rent', 'Showroom, warehouse or workshop rent'),
  ('Electricity', 'Monthly electricity and utility bills'),
  ('Internet & Phone', 'Broadband, Wi-Fi and telephone bills'),
  ('Staff Welfare', 'Tea, snacks, refreshments and team expenses'),
  ('Maintenance', 'Repairs, servicing and upkeep of premises or tools'),
  ('Fuel & Transport', 'Delivery fuel, freight and local travel'),
  ('Insurance', 'Business, showroom or fleet insurance premiums'),
  ('Loan & EMI', 'Business loans, OD interest and recurring EMIs'),
  ('Tax & License', 'GST, trade license, municipal and compliance fees'),
  ('Miscellaneous', 'Other general operating expenses')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS recurring_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  category_id UUID NOT NULL REFERENCES expense_categories(id),
  title VARCHAR(160) NOT NULL,
  vendor_name VARCHAR(120),
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  is_variable_amount BOOLEAN NOT NULL DEFAULT false,
  payment_mode_code VARCHAR(40) REFERENCES payment_modes(code),

  frequency VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
  interval_days INTEGER,
  day_of_month INTEGER,
  start_date DATE NOT NULL,
  end_date DATE,
  next_due_date DATE NOT NULL,
  last_paid_on DATE,

  remind_days_before INTEGER NOT NULL DEFAULT 5,
  repeat_overdue_daily BOOLEAN NOT NULL DEFAULT true,
  auto_create_due BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  paused_until DATE,
  notes TEXT,

  row_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_by UUID
);

CREATE INDEX IF NOT EXISTS recurring_expenses_branch_due_idx ON recurring_expenses (branch_id, is_active, next_due_date);
CREATE INDEX IF NOT EXISTS recurring_expenses_category_idx ON recurring_expenses (category_id);

ALTER TABLE recurring_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_expenses FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recurring_expenses_branch_policy ON recurring_expenses;
CREATE POLICY recurring_expenses_branch_policy ON recurring_expenses
  USING (app_branch_allowed(branch_id))
  WITH CHECK (app_branch_allowed(branch_id));

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES branches(id),
  category_id UUID NOT NULL REFERENCES expense_categories(id),
  recurring_expense_id UUID REFERENCES recurring_expenses(id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  vendor_name VARCHAR(120),
  due_date DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'DUE',
  paid_on DATE,
  paid_amount NUMERIC(14, 2),
  payment_mode_code VARCHAR(40) REFERENCES payment_modes(code),
  reference VARCHAR(120),
  paid_by UUID REFERENCES users(id),
  skip_reason VARCHAR(300),
  is_recurring_generated BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,

  row_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  updated_by UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS expenses_recurring_due_uniq
  ON expenses (recurring_expense_id, due_date)
  WHERE recurring_expense_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS expenses_branch_status_due_idx ON expenses (branch_id, status, due_date);
CREATE INDEX IF NOT EXISTS expenses_category_idx ON expenses (category_id);

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS expenses_branch_policy ON expenses;
CREATE POLICY expenses_branch_policy ON expenses
  USING (app_branch_allowed(branch_id))
  WITH CHECK (app_branch_allowed(branch_id));

-- Worker function (SECURITY DEFINER): idempotently generates upcoming/due/overdue
-- expense rows from active recurring schedules, refreshes unpaid statuses, and
-- returns branch-level due-soon and overdue alert rows for the notification bell.
CREATE OR REPLACE FUNCTION worker_alert_expenses(p_today date)
RETURNS TABLE (
  branch_id uuid,
  recurring_expense_id uuid,
  title varchar,
  due_date date,
  amount numeric,
  is_overdue boolean,
  is_variable_amount boolean,
  repeat_overdue_daily boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 1. Materialise missing occurrences inside each schedule's reminder window (or past due)
  INSERT INTO expenses (
    branch_id, category_id, recurring_expense_id, title, vendor_name,
    due_date, amount, status, payment_mode_code, is_recurring_generated, notes
  )
  SELECT
    r.branch_id,
    r.category_id,
    r.id,
    r.title,
    r.vendor_name,
    r.next_due_date,
    r.amount,
    CASE
      WHEN r.next_due_date < p_today THEN 'OVERDUE'
      WHEN r.next_due_date = p_today THEN 'DUE'
      ELSE 'UPCOMING'
    END,
    r.payment_mode_code,
    true,
    r.notes
  FROM recurring_expenses r
  WHERE r.is_active = true
    AND r.auto_create_due = true
    AND (r.paused_until IS NULL OR r.paused_until < p_today)
    AND (r.end_date IS NULL OR r.next_due_date <= r.end_date)
    AND r.next_due_date <= p_today + r.remind_days_before
  ON CONFLICT (recurring_expense_id, due_date) WHERE recurring_expense_id IS NOT NULL
  DO NOTHING;

  -- 2. Refresh unpaid statuses based on today's IST date
  UPDATE expenses e
  SET status = CASE
    WHEN e.due_date < p_today THEN 'OVERDUE'
    WHEN e.due_date = p_today THEN 'DUE'
    ELSE 'UPCOMING'
  END,
  updated_at = now()
  WHERE e.status IN ('UPCOMING', 'DUE', 'OVERDUE')
    AND e.status <> CASE
      WHEN e.due_date < p_today THEN 'OVERDUE'
      WHEN e.due_date = p_today THEN 'DUE'
      ELSE 'UPCOMING'
    END;

  -- 3. Emit alert rows for unpaid recurring expenses due within remind_days_before or overdue
  RETURN QUERY
  SELECT
    e.branch_id,
    e.recurring_expense_id,
    e.title,
    e.due_date,
    e.amount,
    (e.due_date < p_today) AS is_overdue,
    COALESCE(r.is_variable_amount, false) AS is_variable_amount,
    COALESCE(r.repeat_overdue_daily, true) AS repeat_overdue_daily
  FROM expenses e
  LEFT JOIN recurring_expenses r ON r.id = e.recurring_expense_id
  WHERE e.status IN ('UPCOMING', 'DUE', 'OVERDUE')
    AND (
      r.id IS NULL
      OR (r.is_active = true AND (r.paused_until IS NULL OR r.paused_until < p_today))
    )
    AND (
      e.due_date < p_today
      OR e.due_date <= p_today + COALESCE(r.remind_days_before, 5)
    );
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expense_categories TO erp_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE recurring_expenses TO erp_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE expenses TO erp_app;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_worker') THEN
    GRANT EXECUTE ON FUNCTION worker_alert_expenses(date) TO erp_worker;
  END IF;
END $$;
