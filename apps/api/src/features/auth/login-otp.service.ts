import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { OTP_LENGTH } from '@erp/contracts';
import type { OtpChallengeResponse } from '@erp/contracts';
import type { LoginOtpChallenge, User } from '@prisma/client';
import { APP_CONFIG } from '../../common/config/config.module.js';
import type { Env } from '../../common/config/env.js';
import { BusinessRuleError, TooManyRequestsError } from '../../common/errors/domain-errors.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  OTP_ABSOLUTE_MS,
  OTP_HOURLY_LIMIT,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_RESENDS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
} from './auth.constants.js';
import { OTP_SENDER, OtpDeliveryError, maskPhone, toInternationalPhone } from './otp-sender.js';
import type { OtpSender } from './otp-sender.js';

export type OtpCheck =
  | { kind: 'ok'; challenge: LoginOtpChallenge; user: User }
  /** The challenge is unknown, used, expired, out of attempts, or its user is no longer active. */
  | { kind: 'invalid' }
  | { kind: 'wrong'; user: User; attemptsLeft: number };

const HOUR_MS = 3_600_000;

@Injectable()
export class LoginOtpService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OTP_SENDER) private readonly sender: OtpSender,
    @Inject(APP_CONFIG) private readonly env: Env,
  ) {}

  /** Makes a new pending sign-in for the user and sends the code. Any earlier pending one stops working. */
  async start(user: User, ipAddress: string | undefined): Promise<OtpChallengeResponse> {
    const phones = this.phonesFor();
    if (this.sender.sendsRealMessages) {
      const recent = await this.prisma.loginOtpChallenge.count({
        where: { userId: user.id, createdAt: { gt: new Date(Date.now() - HOUR_MS) } },
      });
      if (recent >= OTP_HOURLY_LIMIT)
        throw new TooManyRequestsError('Too many sign-in codes were requested. Try again later.');
    }
    const id = randomUUID();
    const code = this.newCode();
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.loginOtpChallenge.updateMany({
        where: { userId: user.id, consumedAt: null },
        data: { consumedAt: now },
      }),
      this.prisma.loginOtpChallenge.create({
        data: {
          id,
          userId: user.id,
          codeHash: this.hash(id, code),
          expiresAt: new Date(now.getTime() + OTP_TTL_MS),
          lastSentAt: now,
          ipAddress: ipAddress ?? null,
        },
      }),
    ]);
    try {
      await this.sendAll(phones, code, user.username);
    } catch (error) {
      await this.prisma.loginOtpChallenge.updateMany({
        where: { id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      throw this.deliveryFailure(error);
    }
    return this.describe(id, phones, now);
  }

  /** Sends a fresh code for a pending sign-in, at most {@link OTP_MAX_RESENDS} times and not more often than the cooldown. */
  async resend(
    challengeId: string,
  ): Promise<{ user: User; response: OtpChallengeResponse } | null> {
    const challenge = await this.prisma.loginOtpChallenge.findUnique({
      where: { id: challengeId },
      include: { user: true },
    });
    const now = Date.now();
    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.user.status !== 'ACTIVE' ||
      challenge.attempts >= OTP_MAX_ATTEMPTS ||
      challenge.createdAt.getTime() + OTP_ABSOLUTE_MS <= now
    )
      return null;
    if (challenge.user.lockedUntil && challenge.user.lockedUntil.getTime() > now)
      throw new TooManyRequestsError('Too many failed sign-in attempts. Try again later.');
    const wait = challenge.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_MS - now;
    if (wait > 0)
      throw new TooManyRequestsError(
        `Wait ${Math.ceil(wait / 1000)} seconds before asking for another code.`,
      );
    if (challenge.resendCount >= OTP_MAX_RESENDS)
      throw new TooManyRequestsError('Too many codes were requested. Sign in again.');

    const phones = this.phonesFor();
    const code = this.newCode();
    const sentAt = new Date(now);
    // The conditional update is what stops two quick clicks from sending two codes.
    const moved = await this.prisma.loginOtpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, resendCount: challenge.resendCount },
      data: {
        codeHash: this.hash(challenge.id, code),
        expiresAt: new Date(now + OTP_TTL_MS),
        lastSentAt: sentAt,
        resendCount: { increment: 1 },
      },
    });
    if (moved.count !== 1) return null;
    try {
      await this.sendAll(phones, code, challenge.user.username);
    } catch (error) {
      throw this.deliveryFailure(error);
    }
    return { user: challenge.user, response: this.describe(challenge.id, phones, sentAt) };
  }

  /** Looks the code up. A wrong code is counted against the challenge; a right one is not yet used up. */
  async check(challengeId: string, code: string): Promise<OtpCheck> {
    const challenge = await this.prisma.loginOtpChallenge.findUnique({
      where: { id: challengeId },
      include: { user: true },
    });
    const now = Date.now();
    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.user.status !== 'ACTIVE' ||
      challenge.expiresAt.getTime() <= now ||
      challenge.attempts >= OTP_MAX_ATTEMPTS
    )
      return { kind: 'invalid' };
    const { user, ...row } = challenge;
    if (this.matches(challenge.codeHash, this.hash(challenge.id, code)))
      return { kind: 'ok', challenge: row, user };
    const updated = await this.prisma.loginOtpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    return { kind: 'wrong', user, attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - updated.attempts) };
  }

  /** Removes pending sign-ins that ended more than a day ago. Cheap, so it runs with each new sign-in. */
  async tidy(): Promise<void> {
    await this.prisma.loginOtpChallenge.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 24 * HOUR_MS) } },
    });
  }

  private describe(challengeId: string, phones: string[], sentAt: Date): OtpChallengeResponse {
    return {
      otpRequired: true,
      challengeId,
      phoneHint: phones.length > 0 ? phones.map(maskPhone).join(' & ') : 'your registered number',
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      resendAfterSeconds: Math.max(
        0,
        Math.ceil((sentAt.getTime() + OTP_RESEND_COOLDOWN_MS - Date.now()) / 1000),
      ),
    };
  }

  /** Where the code goes. A real SMS needs at least one number; development and tests can do without. */
  private phonesFor(): string[] {
    const configured = this.env.SUPER_ADMIN_OTP_PHONE;
    if (!configured) {
      if (this.sender.sendsRealMessages)
        throw new BusinessRuleError(
          'Super Admin sign-in needs a phone number for the code. Set SUPER_ADMIN_OTP_PHONE on the server.',
        );
      return [];
    }
    const list = configured
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => toInternationalPhone(item, this.env.OTP_COUNTRY_CODE));
    return [...new Set(list)];
  }

  private async sendAll(phones: string[], code: string, username: string): Promise<void> {
    if (phones.length === 0) {
      await this.sender.send({ phone: '', code, username });
      return;
    }
    await Promise.all(phones.map((phone) => this.sender.send({ phone, code, username })));
  }

  private newCode(): string {
    return (
      this.env.OTP_FIXED_CODE ?? String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0')
    );
  }

  private hash(challengeId: string, code: string): string {
    return createHmac('sha256', this.env.SESSION_SECRET)
      .update(`login-otp:${challengeId}:${code}`)
      .digest('hex');
  }

  private matches(stored: string, candidate: string): boolean {
    const a = Buffer.from(stored, 'hex');
    const b = Buffer.from(candidate, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private deliveryFailure(error: unknown): BusinessRuleError {
    return new BusinessRuleError(
      error instanceof OtpDeliveryError
        ? 'The sign-in code could not be sent by SMS. Try again in a moment.'
        : 'The sign-in code could not be sent. Try again in a moment.',
    );
  }
}
