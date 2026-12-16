import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const LoginRequestSchema = z.object({
  username: z.string().trim().min(1, 'Enter your username').max(64),
  password: z.string().min(1, 'Enter your password').max(PASSWORD_MAX_LENGTH),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const NewPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`);

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(PASSWORD_MAX_LENGTH),
  newPassword: NewPasswordSchema,
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const SessionBranchSchema = z.object({ id: z.string(), code: z.string(), name: z.string() });

export const SessionUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  fullName: z.string(),
  email: z.string(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
  branches: z.array(SessionBranchSchema),
  isSuperAdmin: z.boolean(),
  mustChangePassword: z.boolean(),
});
export type SessionUser = z.infer<typeof SessionUserSchema>;

export const SessionResponseSchema = z.object({
  user: SessionUserSchema,
  csrfToken: z.string(),
  expiresAt: z.string(),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

/** Sent instead of a session when the account must also enter a code that was sent to its phone. */
export const OTP_LENGTH = 6;

export const OtpChallengeResponseSchema = z.object({
  otpRequired: z.literal(true),
  challengeId: z.uuid(),
  /** The number the code went to, with the middle hidden, for example +91 ******3210. */
  phoneHint: z.string(),
  expiresInSeconds: z.number().int().positive(),
  resendAfterSeconds: z.number().int().nonnegative(),
});
export type OtpChallengeResponse = z.infer<typeof OtpChallengeResponseSchema>;

/** A password-only account gets its session straight away; a Super Admin gets a code to enter first. */
export const LoginResponseSchema = z.union([SessionResponseSchema, OtpChallengeResponseSchema]);
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const VerifyLoginOtpRequestSchema = z.object({
  challengeId: z.uuid(),
  otp: z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `Enter the ${OTP_LENGTH}-digit code`),
});
export type VerifyLoginOtpRequest = z.infer<typeof VerifyLoginOtpRequestSchema>;

export const ResendLoginOtpRequestSchema = z.object({ challengeId: z.uuid() });
export type ResendLoginOtpRequest = z.infer<typeof ResendLoginOtpRequestSchema>;

/**
 * A reset. With no `password` the server makes a temporary one. A Super Admin may type the new password instead;
 * `mustChangePassword` says whether the person has to choose their own at the next sign-in (the default).
 */
export const ResetPasswordRequestSchema = z.object({
  password: NewPasswordSchema.optional(),
  mustChangePassword: z.boolean().default(true),
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const ResetPasswordResponseSchema = z.object({ temporaryPassword: z.string() });
export type ResetPasswordResponse = z.infer<typeof ResetPasswordResponseSchema>;

export const OkResponseSchema = z.object({ ok: z.literal(true) });
export type OkResponse = z.infer<typeof OkResponseSchema>;

/** The demo accounts that the "Demo Super Admin / Admin / Staff" buttons open. Only a server started with DEMO_MODE=true allows them. */
export const DEMO_ROLES = ['SUPER_ADMIN', 'ADMIN', 'STAFF'] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

export const DEMO_ACCOUNTS: Record<DemoRole, { username: string; label: string }> = {
  SUPER_ADMIN: { username: 'demo.superadmin', label: 'Demo Super Admin' },
  ADMIN: { username: 'demo.admin', label: 'Demo Admin' },
  STAFF: { username: 'demo.staff', label: 'Demo Staff' },
};

export const DemoLoginRequestSchema = z.object({ role: z.enum(DEMO_ROLES) });
export type DemoLoginRequest = z.infer<typeof DemoLoginRequestSchema>;

export const DemoStatusSchema = z.object({ enabled: z.boolean() });
export type DemoStatus = z.infer<typeof DemoStatusSchema>;
