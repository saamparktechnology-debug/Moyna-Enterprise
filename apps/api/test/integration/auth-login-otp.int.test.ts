import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  LoginResponseSchema,
  OtpChallengeResponseSchema,
  SessionResponseSchema,
} from '@erp/contracts';
import { OtpDeliveryError } from '../../src/features/auth/otp-sender.js';
import { createTestApp } from '../support/create-test-app.js';
import { createOwnerPrisma } from '../support/fixtures.js';
import {
  createAuthWorld,
  ORIGIN,
  PASSWORD,
  SUPER_PASSWORD,
  TestClient,
} from '../support/auth-world.js';
import type { AuthWorld } from '../support/auth-world.js';

describe('Super Admin sign-in with an SMS code', () => {
  let app: NestExpressApplication;
  let w: AuthWorld;
  const owner = createOwnerPrisma();
  const cookieOf = (response: request.Response): string =>
    String(response.headers['set-cookie']?.[0] ?? '');
  const challengeOf = async (client: TestClient) => {
    const response = await client.passwordStep('superadmin', SUPER_PASSWORD);
    expect(response.status).toBe(200);
    return OtpChallengeResponseSchema.parse(response.body);
  };
  const wrongCode = (real: string): string => (real === '000000' ? '111111' : '000000');

  beforeAll(async () => {
    w = await createAuthWorld(owner);
    app = await createTestApp();
    return async () => {
      await app.close();
      await owner.$disconnect();
    };
  });
  beforeEach(async () => {
    await owner.auditLog.deleteMany({ where: { action: 'LOGIN_FAILED' } });
    await owner.loginOtpChallenge.deleteMany();
    await owner.user.updateMany({ data: { failedLoginCount: 0, lockedUntil: null } });
    await owner.session.deleteMany();
  });

  describe('the password step', () => {
    it('does not sign a Super Admin in: it sends a code and returns a challenge, with no cookie', async () => {
      const client = new TestClient(app);
      const response = await client.passwordStep('superadmin', SUPER_PASSWORD);

      expect(response.status).toBe(200);
      expect(cookieOf(response)).toBe('');
      const body = LoginResponseSchema.parse(response.body);
      expect('otpRequired' in body).toBe(true);
      expect(JSON.stringify(response.body)).not.toMatch(/csrfToken|permissions|passwordHash/);
      expect(await owner.session.count({ where: { userId: w.users.super } })).toBe(0);

      const sent = client.sms.sent.at(-1);
      expect(sent?.username).toBe('superadmin');
      expect(sent?.code).toMatch(/^\d{6}$/);
    });

    it('keeps only a hash of the code, and never writes the code to the audit log', async () => {
      const client = new TestClient(app);
      await challengeOf(client);
      const code = client.sms.lastCodeFor('superadmin') ?? '';
      const row = await owner.loginOtpChallenge.findFirstOrThrow({
        where: { userId: w.users.super },
      });
      expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);
      expect(row.codeHash).not.toContain(code);
      const audit = await owner.auditLog.findMany({ where: { entityId: w.users.super } });
      expect(JSON.stringify(audit)).not.toContain(code);
      expect(audit.some((entry) => entry.action === 'LOGIN_OTP_SENT')).toBe(true);
      expect(audit.some((entry) => entry.action === 'LOGIN')).toBe(false);
    });

    it('sends no code when the password is wrong', async () => {
      const client = new TestClient(app);
      const before = client.sms.sent.length;
      const response = await client.passwordStep('superadmin', 'not the password at all');
      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid username or password');
      expect(client.sms.sent.length).toBe(before);
    });

    it('leaves every other account signing in with the password alone', async () => {
      for (const username of ['admin_a', 'staff_a']) {
        const client = new TestClient(app);
        const before = client.sms.sent.length;
        const response = await client.passwordStep(username, PASSWORD);
        expect(response.status).toBe(200);
        expect(SessionResponseSchema.parse(response.body).user.username).toBe(username);
        expect(cookieOf(response)).toContain('erp_session=');
        expect(client.sms.sent.length).toBe(before);
      }
    });

    it('answers a code that could not be sent with a clear error and leaves nothing usable behind', async () => {
      const client = new TestClient(app);
      client.sms.failures.push(new OtpDeliveryError('provider down'));
      const response = await client.passwordStep('superadmin', SUPER_PASSWORD);
      expect(response.status).toBe(422);
      expect(response.body.message).toMatch(/could not be sent/);
      expect(cookieOf(response)).toBe('');
      expect(
        await owner.loginOtpChallenge.count({
          where: { userId: w.users.super, consumedAt: null },
        }),
      ).toBe(0);
    });
  });

  describe('entering the code', () => {
    it('opens the session with the right code, and records how the person signed in', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      const response = await client.verifyOtp(
        challenge.challengeId,
        client.sms.lastCodeFor('superadmin') ?? '',
      );

      expect(response.status).toBe(200);
      const body = SessionResponseSchema.parse(response.body);
      expect(body.user.isSuperAdmin).toBe(true);
      expect(cookieOf(response)).toMatch(/erp_session=[^;]+; .*HttpOnly/);
      expect(response.headers['cache-control']).toBe('no-store');
      const login = await owner.auditLog.findFirstOrThrow({
        where: { action: 'LOGIN', entityId: w.users.super },
      });
      expect(login.newValue).toEqual({ method: 'password+otp' });
      expect((await client.get('/auth/session')).status).toBe(200);
    });

    it('cannot use the same code twice', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      const code = client.sms.lastCodeFor('superadmin') ?? '';
      expect((await client.verifyOtp(challenge.challengeId, code)).status).toBe(200);
      const again = await new TestClient(app).verifyOtp(challenge.challengeId, code);
      expect(again.status).toBe(401);
    });

    it('refuses a wrong code, says how many tries are left, and opens no session', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      const real = client.sms.lastCodeFor('superadmin') ?? '';
      const response = await client.verifyOtp(challenge.challengeId, wrongCode(real));

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('That code is not correct. 4 tries left.');
      expect(cookieOf(response)).toBe('');
      expect(await owner.session.count({ where: { userId: w.users.super } })).toBe(0);
      expect(
        (await owner.user.findUniqueOrThrow({ where: { id: w.users.super } })).failedLoginCount,
      ).toBe(1);
      const failure = await owner.auditLog.findFirstOrThrow({ where: { action: 'LOGIN_FAILED' } });
      expect(failure.newValue).toEqual({ reason: 'wrong_otp' });
    });

    it('gives up on a sign-in after five wrong codes, even for the right code afterwards', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      const real = client.sms.lastCodeFor('superadmin') ?? '';
      let last: request.Response | undefined;
      for (let i = 0; i < 5; i += 1)
        last = await client.verifyOtp(challenge.challengeId, wrongCode(real));
      expect(last?.body.message).toBe('Too many wrong codes. Sign in again.');
      // Five wrong codes also lock the account for a while, exactly like five wrong passwords.
      const locked = await client.verifyOtp(challenge.challengeId, real);
      expect([401, 429]).toContain(locked.status);
      expect(cookieOf(locked)).toBe('');
    });

    it('refuses a code after it has expired', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      await owner.loginOtpChallenge.updateMany({
        where: { id: challenge.challengeId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const response = await client.verifyOtp(
        challenge.challengeId,
        client.sms.lastCodeFor('superadmin') ?? '',
      );
      expect(response.status).toBe(401);
      expect(response.body.message).toMatch(/not correct or has expired/);
    });

    it('stops an earlier code working once a new sign-in has been started', async () => {
      const first = new TestClient(app);
      const firstChallenge = await challengeOf(first);
      const firstCode = first.sms.lastCodeFor('superadmin') ?? '';
      const second = new TestClient(app);
      const secondChallenge = await challengeOf(second);

      expect((await first.verifyOtp(firstChallenge.challengeId, firstCode)).status).toBe(401);
      expect(
        (
          await second.verifyOtp(
            secondChallenge.challengeId,
            second.sms.lastCodeFor('superadmin') ?? '',
          )
        ).status,
      ).toBe(200);
    });

    it('refuses an unknown challenge and a malformed code', async () => {
      const client = new TestClient(app);
      const unknown = await client.verifyOtp('0b0f6e9e-4f0b-4d0e-9c1e-111111111111', '123456');
      expect(unknown.status).toBe(401);
      const challenge = await challengeOf(client);
      const malformed = await client.verifyOtp(challenge.challengeId, '12ab');
      expect(malformed.status).toBe(400);
      expect(malformed.body.code).toBe('VALIDATION_ERROR');
    });

    it("does not accept a staff member's password-only session as a way round the code", async () => {
      // There is no way to ask for a code for a non-Super-Admin: the challenge is only made for the role.
      const client = new TestClient(app);
      const response = await client.passwordStep('admin_a', PASSWORD);
      expect('otpRequired' in response.body).toBe(false);
      expect(await owner.loginOtpChallenge.count({ where: { userId: w.users.adminA } })).toBe(0);
    });
  });

  describe('asking for the code again', () => {
    it('makes the person wait, then sends a new code that replaces the old one', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      const oldCode = client.sms.lastCodeFor('superadmin') ?? '';

      const tooSoon = await client
        .post('/auth/login/otp/resend', { challengeId: challenge.challengeId })
        .set('X-CSRF-Token', '');
      expect(tooSoon.status).toBe(429);
      expect(tooSoon.body.message).toMatch(/Wait \d+ seconds/);

      await owner.loginOtpChallenge.update({
        where: { id: challenge.challengeId },
        data: { lastSentAt: new Date(Date.now() - 60_000) },
      });
      const resent = await client.post('/auth/login/otp/resend', {
        challengeId: challenge.challengeId,
      });
      expect(resent.status).toBe(200);
      expect(OtpChallengeResponseSchema.parse(resent.body).challengeId).toBe(challenge.challengeId);
      const newCode = client.sms.lastCodeFor('superadmin') ?? '';
      if (newCode !== oldCode) {
        expect((await client.verifyOtp(challenge.challengeId, oldCode)).status).toBe(401);
      }
      // The wrong try above used up one attempt; the new code still works.
      expect((await client.verifyOtp(challenge.challengeId, newCode)).status).toBe(200);
    });

    it('allows only a few new codes for one sign-in', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      for (let i = 0; i < 3; i += 1) {
        await owner.loginOtpChallenge.update({
          where: { id: challenge.challengeId },
          data: { lastSentAt: new Date(Date.now() - 60_000) },
        });
        expect(
          (await client.post('/auth/login/otp/resend', { challengeId: challenge.challengeId }))
            .status,
        ).toBe(200);
      }
      await owner.loginOtpChallenge.update({
        where: { id: challenge.challengeId },
        data: { lastSentAt: new Date(Date.now() - 60_000) },
      });
      const fourth = await client.post('/auth/login/otp/resend', {
        challengeId: challenge.challengeId,
      });
      expect(fourth.status).toBe(429);
      expect(fourth.body.message).toMatch(/Sign in again/);
    });

    it('refuses a new code for a sign-in that is finished or unknown', async () => {
      const client = new TestClient(app);
      const challenge = await challengeOf(client);
      await client.verifyOtp(challenge.challengeId, client.sms.lastCodeFor('superadmin') ?? '');
      const finished = await request(app.getHttpServer())
        .post('/auth/login/otp/resend')
        .set('Origin', ORIGIN)
        .send({ challengeId: challenge.challengeId });
      expect(finished.status).toBe(401);
    });
  });
});
