-- Add rich media header support (IMAGE, VIDEO, DOCUMENT, TEXT, NONE) to WhatsApp templates.

ALTER TABLE "message_templates"
  ADD COLUMN IF NOT EXISTS "header_type" text NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "header_media_url" text,
  ADD COLUMN IF NOT EXISTS "header_file_name" text;
