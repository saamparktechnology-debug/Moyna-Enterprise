-- Outside trade-in: the customer gives a vehicle we did not sell (bought from another company, so there is no invoice of ours
-- for it) as part payment for a vehicle on one of our issued invoices. It is requested, then approved or rejected. Its value
-- is paid in as a trade-in credit applied to that invoice. On approval the vehicle goes where the request said: into stock for
-- resale (as a returned unit, to be looked over and made available by a stock adjustment), dismantled into parts that are added
-- to stock, or scrapped. A trade-in above the approval limit needs a Super Admin. The terms of one never change.

ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'TRADE_IN';

CREATE TABLE "outside_trade_ins" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "trade_in_no" text NOT NULL,
  "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "invoice_id" uuid NOT NULL,
  "vehicle_description" text NOT NULL,
  "source_name" text NOT NULL,
  "source_invoice_no" text,
  "serial_no" text NOT NULL,
  "chassis_no" text,
  "vehicle_item_id" uuid,
  "valuation_amount" numeric(14,2) NOT NULL,
  "disposition" text NOT NULL,
  "reason" text NOT NULL,
  "decided_by" uuid,
  "decided_at" timestamp(3),
  "decision_note" text,
  "trade_in_payment_id" uuid,
  "serial_unit_id" uuid,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "outside_trade_ins_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "outside_trade_ins_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "outside_trade_ins_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "outside_trade_ins_vehicle_item_id_fkey" FOREIGN KEY ("vehicle_item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "outside_trade_ins_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "outside_trade_ins_trade_in_payment_id_fkey" FOREIGN KEY ("trade_in_payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "outside_trade_ins_serial_unit_id_fkey" FOREIGN KEY ("serial_unit_id") REFERENCES "serial_units"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "chk_outside_trade_ins_disposition" CHECK (disposition IN ('RESALE', 'PARTS', 'SCRAP')),
  CONSTRAINT "chk_outside_trade_ins_valuation" CHECK (valuation_amount > 0),
  CONSTRAINT "chk_outside_trade_ins_description" CHECK (char_length(btrim(vehicle_description)) BETWEEN 2 AND 120),
  CONSTRAINT "chk_outside_trade_ins_source" CHECK (char_length(btrim(source_name)) BETWEEN 2 AND 120),
  CONSTRAINT "chk_outside_trade_ins_source_invoice" CHECK (source_invoice_no IS NULL OR char_length(btrim(source_invoice_no)) BETWEEN 1 AND 60),
  CONSTRAINT "chk_outside_trade_ins_serial" CHECK (char_length(btrim(serial_no)) BETWEEN 2 AND 60),
  CONSTRAINT "chk_outside_trade_ins_chassis" CHECK (chassis_no IS NULL OR char_length(btrim(chassis_no)) BETWEEN 2 AND 60),
  CONSTRAINT "chk_outside_trade_ins_reason" CHECK (btrim(reason) <> ''),
  CONSTRAINT "chk_outside_trade_ins_decision_note" CHECK (decision_note IS NULL OR btrim(decision_note) <> ''),
  CONSTRAINT "chk_outside_trade_ins_resale_item" CHECK (disposition <> 'RESALE' OR vehicle_item_id IS NOT NULL),
  CONSTRAINT "chk_outside_trade_ins_decided_pair" CHECK ((status IN ('APPROVED', 'REJECTED')) = (decided_at IS NOT NULL))
);
CREATE UNIQUE INDEX "outside_trade_ins_branch_id_trade_in_no_key" ON "outside_trade_ins" ("branch_id", "trade_in_no");
CREATE INDEX "outside_trade_ins_branch_id_created_at_idx" ON "outside_trade_ins" ("branch_id", "created_at");
CREATE INDEX "outside_trade_ins_branch_id_status_idx" ON "outside_trade_ins" ("branch_id", "status");
CREATE INDEX "outside_trade_ins_invoice_id_idx" ON "outside_trade_ins" ("invoice_id");
CREATE INDEX "outside_trade_ins_vehicle_item_id_idx" ON "outside_trade_ins" ("vehicle_item_id");
CREATE INDEX "outside_trade_ins_decided_by_idx" ON "outside_trade_ins" ("decided_by");
CREATE INDEX "outside_trade_ins_trade_in_payment_id_idx" ON "outside_trade_ins" ("trade_in_payment_id");
CREATE INDEX "outside_trade_ins_serial_unit_id_idx" ON "outside_trade_ins" ("serial_unit_id");
-- The same vehicle is in one open trade-in at a time.
CREATE UNIQUE INDEX "outside_trade_ins_serial_open_key" ON "outside_trade_ins" (lower(btrim("serial_no"))) WHERE status IN ('PENDING', 'APPROVED');
CREATE TRIGGER "outside_trade_ins_row_version" BEFORE UPDATE ON "outside_trade_ins" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

-- The parts a dismantled vehicle gives, added to stock on approval.
CREATE TABLE "outside_trade_in_parts" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "trade_in_id" uuid NOT NULL,
  "item_id" uuid NOT NULL,
  "qty" integer NOT NULL,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "outside_trade_in_parts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "outside_trade_in_parts_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "outside_trade_in_parts_trade_in_id_fkey" FOREIGN KEY ("trade_in_id") REFERENCES "outside_trade_ins"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "outside_trade_in_parts_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chk_outside_trade_in_parts_qty" CHECK (qty BETWEEN 1 AND 10000)
);
CREATE UNIQUE INDEX "outside_trade_in_parts_trade_in_id_item_id_key" ON "outside_trade_in_parts" ("trade_in_id", "item_id");
CREATE INDEX "outside_trade_in_parts_branch_id_idx" ON "outside_trade_in_parts" ("branch_id");
CREATE INDEX "outside_trade_in_parts_item_id_idx" ON "outside_trade_in_parts" ("item_id");
CREATE TRIGGER "outside_trade_in_parts_row_version" BEFORE UPDATE ON "outside_trade_in_parts" FOR EACH ROW EXECUTE FUNCTION bump_row_version();
REVOKE UPDATE ON "outside_trade_in_parts" FROM erp_app;

-- A new trade-in is against an issued invoice of the same branch. Parts belong only to a trade-in that is dismantled.
CREATE FUNCTION outside_trade_ins_insert_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  delivery record;
BEGIN
  SELECT branch_id, status INTO delivery FROM invoices WHERE id = NEW.invoice_id;
  IF delivery.status IS DISTINCT FROM 'ISSUED' THEN
    RAISE EXCEPTION 'A trade-in is against an issued invoice' USING ERRCODE = '23514';
  END IF;
  IF delivery.branch_id <> NEW.branch_id THEN
    RAISE EXCEPTION 'A trade-in must be in the branch of the invoice' USING ERRCODE = '23514';
  END IF;
  IF NEW.status <> 'PENDING' THEN
    RAISE EXCEPTION 'A trade-in starts as pending' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "outside_trade_ins_insert_check" BEFORE INSERT ON "outside_trade_ins" FOR EACH ROW EXECUTE FUNCTION outside_trade_ins_insert_check();

CREATE FUNCTION outside_trade_in_parts_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  parent record;
BEGIN
  SELECT branch_id, disposition, status INTO parent FROM outside_trade_ins WHERE id = NEW.trade_in_id;
  IF parent.disposition IS DISTINCT FROM 'PARTS' THEN
    RAISE EXCEPTION 'Only a trade-in that is dismantled has parts' USING ERRCODE = '23514';
  END IF;
  IF parent.status <> 'PENDING' THEN
    RAISE EXCEPTION 'The parts of a decided trade-in cannot change' USING ERRCODE = '23514';
  END IF;
  IF parent.branch_id <> NEW.branch_id THEN
    RAISE EXCEPTION 'The parts must be in the branch of the trade-in' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "outside_trade_in_parts_check" BEFORE INSERT ON "outside_trade_in_parts" FOR EACH ROW EXECUTE FUNCTION outside_trade_in_parts_check();

-- The terms of a trade-in never change. Only a pending one is decided, once, and then nothing changes.
CREATE FUNCTION outside_trade_ins_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  settable text[] := ARRAY['status', 'decided_by', 'decided_at', 'decision_note', 'trade_in_payment_id', 'serial_unit_id', 'row_version', 'updated_at', 'updated_by'];
BEGIN
  IF (to_jsonb(NEW) - settable) IS DISTINCT FROM (to_jsonb(OLD) - settable) THEN
    RAISE EXCEPTION 'The terms of a trade-in cannot be changed' USING ERRCODE = '23514';
  END IF;
  IF OLD.status <> 'PENDING' THEN
    IF (to_jsonb(NEW) - ARRAY['row_version', 'updated_at', 'updated_by']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['row_version', 'updated_at', 'updated_by']) THEN
      RAISE EXCEPTION 'A decided trade-in cannot be changed' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.status NOT IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') THEN
    RAISE EXCEPTION 'A trade-in cannot move to %', NEW.status USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "outside_trade_ins_guard" BEFORE UPDATE ON "outside_trade_ins" FOR EACH ROW EXECUTE FUNCTION outside_trade_ins_guard();

ALTER TABLE "outside_trade_ins" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "outside_trade_ins_branch_scope" ON "outside_trade_ins" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));
ALTER TABLE "outside_trade_in_parts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "outside_trade_in_parts_branch_scope" ON "outside_trade_in_parts" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));

-- A separate approval limit for these, set in Settings. Unset, the exchange limit applies.
ALTER TABLE "app_settings" DROP CONSTRAINT "chk_app_settings_key_known";
ALTER TABLE "app_settings" ADD CONSTRAINT "chk_app_settings_key_known" CHECK ("key" IN (
  'company.name', 'company.address', 'company.gstin', 'company.phone', 'company.email',
  'company.full_duty_hours', 'company.weekly_off_days', 'company.pay_off_days_daily',
  'company.invoice_prefix', 'company.proprietor', 'company.tagline', 'company.invoice_terms',
  'company.logo',
  'approvals.exchange_admin_limit', 'approvals.adjustment_admin_limit', 'approvals.tradein_admin_limit'
));
