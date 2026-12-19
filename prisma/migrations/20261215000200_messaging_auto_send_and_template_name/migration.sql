-- Add template_name on campaigns, Meta approval tracking on templates, and auto-send PDF/due toggles on settings.

ALTER TABLE "message_campaigns"
  ADD COLUMN IF NOT EXISTS "template_name" text;

ALTER TABLE "message_templates"
  ADD COLUMN IF NOT EXISTS "meta_template_id" text,
  ADD COLUMN IF NOT EXISTS "rejection_reason" text;

ALTER TABLE "messaging_settings"
  ADD COLUMN IF NOT EXISTS "auto_send_invoice_pdf" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "auto_send_receipt_pdf" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "auto_send_due_reminder" boolean NOT NULL DEFAULT false;
