//apps\web\src\features\auth\auth-api.ts
import {
  DemoStatusSchema,
  LoginResponseSchema,
  OkResponseSchema,
  OtpChallengeResponseSchema,
  SessionResponseSchema,
} from '@erp/contracts';
import type {
  ChangePasswordRequest,
  DemoRole,
  DemoStatus,
  LoginRequest,
  LoginResponse,
  OtpChallengeResponse,
  ResendLoginOtpRequest,
  SessionResponse,
  VerifyLoginOtpRequest,
} from '@erp/contracts';
import { api } from '@/lib/api';
import { restoreActiveBranch } from '@/features/branches/active-branch';
import { ApiError } from '@/lib/api-client';

export async function fetchSession(): Promise<SessionResponse | null> {
  try {
    const session = await api.get('/auth/session', SessionResponseSchema);
    api.setCsrfToken(session.csrfToken);
    restoreActiveBranch(session.user);
    return session;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      api.setCsrfToken(null);
      return null;
    }
    throw error;
  }
}

/** A Super Admin gets a code challenge back instead of a session: see {@link verifyLoginOtp}. */
export function isOtpChallenge(response: LoginResponse): response is OtpChallengeResponse {
  return 'otpRequired' in response;
}

export async function login(values: LoginRequest): Promise<LoginResponse> {
  const response = await api.post('/auth/login', values, LoginResponseSchema);
  if (isOtpChallenge(response)) return response;
  api.setCsrfToken(response.csrfToken);
  restoreActiveBranch(response.user);
  return response;
}

export async function verifyLoginOtp(values: VerifyLoginOtpRequest): Promise<SessionResponse> {
  const session = await api.post('/auth/login/otp/verify', values, SessionResponseSchema);
  api.setCsrfToken(session.csrfToken);
  restoreActiveBranch(session.user);
  return session;
}

export function resendLoginOtp(values: ResendLoginOtpRequest): Promise<OtpChallengeResponse> {
  return api.post('/auth/login/otp/resend', values, OtpChallengeResponseSchema);
}

export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout', {}, OkResponseSchema);
  } finally {
    api.setCsrfToken(null);
  }
}

export async function changePassword(values: ChangePasswordRequest): Promise<SessionResponse> {
  const session = await api.post('/auth/change-password', values, SessionResponseSchema);
  api.setCsrfToken(session.csrfToken);
  return session;
}

/** Demo edition: does this server show the demo sign-in buttons? Any failure means no. */
export async function fetchDemoStatus(): Promise<DemoStatus> {
  try {
    return await api.get('/auth/demo', DemoStatusSchema);
  } catch {
    return { enabled: false };
  }
}

export async function demoLogin(role: DemoRole): Promise<SessionResponse> {
  const session = await api.post('/auth/demo-login', { role }, SessionResponseSchema);
  api.setCsrfToken(session.csrfToken);
  restoreActiveBranch(session.user);
  return session;
}
