-- Messaging upgrades: delivery read/delivered timestamps, 2-way inbox threads, message templates,
-- quick replies, and per-branch WhatsApp Cloud API settings.

ALTER TABLE "message_deliveries"
  ADD COLUMN IF NOT EXISTS "delivered_at" timestamp(3),
  ADD COLUMN IF NOT EXISTS "read_at" timestamp(3);

CREATE INDEX IF NOT EXISTS "message_deliveries_provider_message_id_idx"
  ON "message_deliveries" ("provider_message_id");

CREATE TABLE "message_threads" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "customer_id" uuid,
  "phone" text NOT NULL,
  "contact_name" text NOT NULL,
  "status" text NOT NULL DEFAULT 'OPEN',
  "unread_count" integer NOT NULL DEFAULT 0,
  "assigned_user_id" uuid,
  "last_inbound_at" timestamp(3),
  "last_message_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_message_preview" text,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "message_threads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "message_threads_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "message_threads_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "chk_message_threads_status" CHECK (status IN ('OPEN', 'PENDING', 'CLOSED')),
  CONSTRAINT "chk_message_threads_unread" CHECK (unread_count >= 0)
);
CREATE UNIQUE INDEX "message_threads_branch_id_phone_key" ON "message_threads" ("branch_id", "phone");
CREATE INDEX "message_threads_branch_id_last_message_at_idx" ON "message_threads" ("branch_id", "last_message_at");
CREATE INDEX "message_threads_branch_id_status_idx" ON "message_threads" ("branch_id", "status");
CREATE INDEX "message_threads_customer_id_idx" ON "message_threads" ("customer_id");
CREATE TRIGGER "message_threads_row_version" BEFORE UPDATE ON "message_threads" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

CREATE TABLE "thread_messages" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "thread_id" uuid NOT NULL,
  "customer_id" uuid,
  "direction" text NOT NULL,
  "channel" text NOT NULL DEFAULT 'WHATSAPP',
  "kind" text NOT NULL DEFAULT 'TEXT',
  "body" text NOT NULL,
  "template_name" text,
  "media_url" text,
  "file_name" text,
  "status" text NOT NULL DEFAULT 'SENT',
  "provider_message_id" text,
  "error" text,
  "sent_by" uuid,
  "sent_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "delivered_at" timestamp(3),
  "read_at" timestamp(3),
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "thread_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "thread_messages_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "thread_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "message_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "thread_messages_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "chk_thread_messages_direction" CHECK (direction IN ('INBOUND', 'OUTBOUND')),
  CONSTRAINT "chk_thread_messages_channel" CHECK (channel IN ('WHATSAPP', 'EMAIL')),
  CONSTRAINT "chk_thread_messages_kind" CHECK (kind IN ('TEXT', 'TEMPLATE', 'DOCUMENT', 'IMAGE', 'AUDIO', 'VIDEO')),
  CONSTRAINT "chk_thread_messages_status" CHECK (status IN ('PENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED'))
);
CREATE INDEX "thread_messages_thread_id_created_at_idx" ON "thread_messages" ("thread_id", "created_at");
CREATE INDEX "thread_messages_branch_id_created_at_idx" ON "thread_messages" ("branch_id", "created_at");
CREATE INDEX "thread_messages_provider_message_id_idx" ON "thread_messages" ("provider_message_id");
CREATE TRIGGER "thread_messages_row_version" BEFORE UPDATE ON "thread_messages" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

CREATE TABLE "message_templates" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "name" text NOT NULL,
  "purpose" text NOT NULL DEFAULT 'GENERAL',
  "category" text NOT NULL DEFAULT 'UTILITY',
  "language" text NOT NULL DEFAULT 'en',
  "header_text" text,
  "body" text NOT NULL,
  "footer_text" text,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "is_default" boolean NOT NULL DEFAULT false,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "message_templates_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chk_message_templates_purpose" CHECK (purpose IN ('GENERAL', 'INVOICE', 'RECEIPT', 'REMINDER')),
  CONSTRAINT "chk_message_templates_category" CHECK (category IN ('UTILITY', 'MARKETING', 'AUTHENTICATION')),
  CONSTRAINT "chk_message_templates_status" CHECK (status IN ('DRAFT', 'APPROVED', 'PENDING', 'REJECTED'))
);
CREATE UNIQUE INDEX "message_templates_branch_id_name_language_key" ON "message_templates" ("branch_id", "name", "language");
CREATE INDEX "message_templates_branch_id_purpose_idx" ON "message_templates" ("branch_id", "purpose");
CREATE TRIGGER "message_templates_row_version" BEFORE UPDATE ON "message_templates" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

CREATE TABLE "quick_replies" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "title" text NOT NULL,
  "shortcut" text,
  "body" text NOT NULL,
  "category" text NOT NULL DEFAULT 'General',
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "quick_replies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "quick_replies_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "quick_replies_branch_id_title_idx" ON "quick_replies" ("branch_id", "title");
CREATE TRIGGER "quick_replies_row_version" BEFORE UPDATE ON "quick_replies" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

CREATE TABLE "messaging_settings" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "branch_id" uuid NOT NULL,
  "whatsapp_enabled" boolean NOT NULL DEFAULT false,
  "phone_number_id" text,
  "waba_id" text,
  "access_token" text,
  "app_secret" text,
  "verify_token" text,
  "country_code" text NOT NULL DEFAULT '91',
  "template_language" text NOT NULL DEFAULT 'en',
  "default_template_name" text,
  "invoice_template_name" text,
  "receipt_template_name" text,
  "reminder_template_name" text,
  "created_by" uuid,
  "updated_by" uuid,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "messaging_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "messaging_settings_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "messaging_settings_branch_id_key" ON "messaging_settings" ("branch_id");
CREATE TRIGGER "messaging_settings_row_version" BEFORE UPDATE ON "messaging_settings" FOR EACH ROW EXECUTE FUNCTION bump_row_version();

-- Row-level security & role grants matching existing tables
ALTER TABLE "message_threads" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "message_threads_branch_scope" ON "message_threads" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));

ALTER TABLE "thread_messages" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "thread_messages_branch_scope" ON "thread_messages" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));

ALTER TABLE "message_templates" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "message_templates_branch_scope" ON "message_templates" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));

ALTER TABLE "quick_replies" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "quick_replies_branch_scope" ON "quick_replies" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));

ALTER TABLE "messaging_settings" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "messaging_settings_branch_scope" ON "messaging_settings" USING (app_branch_allowed(branch_id)) WITH CHECK (app_branch_allowed(branch_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON "message_threads", "thread_messages", "message_templates", "quick_replies", "messaging_settings" TO erp_app;
