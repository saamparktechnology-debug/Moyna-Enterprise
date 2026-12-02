const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const IDLE_TIMEOUT_MS = 30 * MINUTE_MS;
export const ABSOLUTE_TIMEOUT_MS = 12 * HOUR_MS;
export const LAST_SEEN_REFRESH_MS = MINUTE_MS;
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * MINUTE_MS;
export const IP_FAILURE_LIMIT = 20;
export const IP_WINDOW_MS = 15 * MINUTE_MS;
export const CSRF_HEADER = 'x-csrf-token';
export const GENERIC_LOGIN_ERROR = 'Invalid username or password';

// Super Admin sign-in code (SMS one-time password).
export const OTP_TTL_MS = 5 * MINUTE_MS;
/** A pending sign-in can never be kept alive longer than this, however often a code is resent. */
export const OTP_ABSOLUTE_MS = 15 * MINUTE_MS;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 30_000;
export const OTP_MAX_RESENDS = 3;
/** Real SMS only: how many codes one account may ask for in an hour. */
export const OTP_HOURLY_LIMIT = 10;
export const GENERIC_OTP_ERROR = 'The code is not correct or has expired. Sign in again.';
