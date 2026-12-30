-- Allow company.secondary_phone in app_settings.
ALTER TABLE "app_settings" DROP CONSTRAINT "chk_app_settings_key_known";
ALTER TABLE "app_settings" ADD CONSTRAINT "chk_app_settings_key_known" CHECK ("key" IN (
  'company.name', 'company.address', 'company.gstin', 'company.phone', 'company.secondary_phone', 'company.email',
  'company.full_duty_hours', 'company.weekly_off_days', 'company.pay_off_days_daily',
  'company.invoice_prefix', 'company.proprietor', 'company.tagline', 'company.invoice_terms',
  'company.logo',
  'approvals.exchange_admin_limit', 'approvals.adjustment_admin_limit', 'approvals.tradein_admin_limit'
));
