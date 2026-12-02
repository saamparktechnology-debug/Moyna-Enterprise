import { Logger } from '@nestjs/common';
import type { Env } from '../../common/config/env.js';

/** Sends the one-time sign-in code to a phone. */
export interface OtpSender {
  /** True when the code really leaves the server as an SMS. Tests and development do not. */
  readonly sendsRealMessages: boolean;
  /** `phone` is in international form with a leading +, for example +919876543210. */
  send(input: { phone: string; code: string; username: string }): Promise<void>;
}

export const OTP_SENDER = Symbol('OTP_SENDER');

export class OtpDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OtpDeliveryError';
  }
}

/** Turns 9876543210, 919876543210 or +919876543210 into +919876543210. */
export function toInternationalPhone(raw: string, countryCode: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 10 ? `+${countryCode}${digits}` : `+${digits}`;
}

/** +91 ******3210: enough for the person to recognise their phone, not enough to learn the number. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const tail = digits.slice(-4);
  const country = digits.length > 10 ? digits.slice(0, digits.length - 10) : '';
  return `${country ? `+${country} ` : ''}${'*'.repeat(Math.max(0, Math.min(10, digits.length) - 4))}${tail}`;
}

/** StartMessaging, non-DLT route: POST /otp/send with the code we made and the template variables. */
export class StartMessagingOtpSender implements OtpSender {
  readonly sendsRealMessages = true;
  private readonly logger = new Logger('StartMessagingOtpSender');

  constructor(
    private readonly apiUrl: string,
    private readonly apiKey: string,
    private readonly templateId: string | undefined,
    private readonly appName: string,
    private readonly timeoutMs = 10_000,
  ) {}

  async send({ phone, code }: { phone: string; code: string }): Promise<void> {
    let response: Response;
    try {
      response = await fetch(`${this.apiUrl.replace(/\/+$/, '')}/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': this.apiKey },
        body: JSON.stringify({
          phoneNumber: phone,
          ...(this.templateId ? { templateId: this.templateId } : {}),
          variables: { otp: code, appName: this.appName },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      this.logger.error(
        `SMS request failed: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      throw new OtpDeliveryError('The SMS service could not be reached');
    }
    if (!response.ok) {
      // Never log the request: it holds the code. The provider's reply does not.
      const reply = (await response.text().catch(() => '')).slice(0, 300);
      this.logger.error(`SMS service answered ${response.status}: ${reply}`);
      throw new OtpDeliveryError(`The SMS service refused the message (HTTP ${response.status})`);
    }
    const body = (await response.json().catch(() => null)) as { success?: unknown } | null;
    if (body && body.success === false) {
      this.logger.error('SMS service reported success=false');
      throw new OtpDeliveryError('The SMS service did not accept the message');
    }
  }
}

/** Development without an SMS account: the code is written to the server log, never in production. */
export class LogOtpSender implements OtpSender {
  readonly sendsRealMessages = false;
  private readonly logger = new Logger('LogOtpSender');

  send({
    phone,
    code,
    username,
  }: {
    phone: string;
    code: string;
    username: string;
  }): Promise<void> {
    this.logger.warn(`Sign-in code for ${username} (would go to ${maskPhone(phone)}): ${code}`);
    return Promise.resolve();
  }
}

/** Tests: keeps the codes in memory so a test can read the last one. */
export class FakeOtpSender implements OtpSender {
  readonly sendsRealMessages = false;
  readonly sent: { phone: string; code: string; username: string }[] = [];
  /** Errors to throw, one for each coming call. */
  failures: Error[] = [];

  send(input: { phone: string; code: string; username: string }): Promise<void> {
    const failure = this.failures.shift();
    if (failure) return Promise.reject(failure);
    this.sent.push(input);
    return Promise.resolve();
  }

  lastCodeFor(username: string): string | undefined {
    const wanted = username.toLowerCase();
    return [...this.sent].reverse().find((entry) => entry.username.toLowerCase() === wanted)?.code;
  }
}

export function createOtpSender(env: Env): OtpSender {
  if (env.MESSAGING_MODE === 'fake') return new FakeOtpSender();
  if (env.STARTMESSAGING_API_KEY)
    return new StartMessagingOtpSender(
      env.STARTMESSAGING_API_URL,
      env.STARTMESSAGING_API_KEY,
      env.STARTMESSAGING_TEMPLATE_ID,
      env.STARTMESSAGING_APP_NAME,
    );
  return new LogOtpSender();
}
