-- Super Admin sign-in: after the password is accepted, a 6-digit code is sent by SMS and must be entered.
-- One row is one pending sign-in. Only a keyed hash of the code is kept, never the code itself.
CREATE TABLE "login_otp_challenges" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL,
  "code_hash" text NOT NULL,
  "expires_at" timestamp(3) NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "resend_count" integer NOT NULL DEFAULT 0,
  "last_sent_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "consumed_at" timestamp(3),
  "ip_address" text,
  "created_at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "login_otp_challenges_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "login_otp_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_login_otp_challenges_attempts" CHECK (attempts >= 0),
  CONSTRAINT "chk_login_otp_challenges_resend_count" CHECK (resend_count >= 0)
);
CREATE INDEX "login_otp_challenges_user_id_created_at_idx" ON "login_otp_challenges" ("user_id", "created_at");
CREATE INDEX "login_otp_challenges_expires_at_idx" ON "login_otp_challenges" ("expires_at");
-- Finished sign-ins are tidied away by the application, so it may delete its own rows.
GRANT DELETE ON "login_otp_challenges" TO erp_app;
