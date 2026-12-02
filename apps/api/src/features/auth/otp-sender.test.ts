import { createServer } from 'node:http';
import type { IncomingHttpHeaders, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { loadEnv } from '../../common/config/env.js';
import {
  FakeOtpSender,
  LogOtpSender,
  OtpDeliveryError,
  StartMessagingOtpSender,
  createOtpSender,
  maskPhone,
  toInternationalPhone,
} from './otp-sender.js';

interface Seen {
  method: string | undefined;
  url: string | undefined;
  headers: IncomingHttpHeaders;
  body: unknown;
}

describe('phone numbers', () => {
  it('turns a 10-digit number into international form and leaves a full number alone', () => {
    expect(toInternationalPhone('9876543210', '91')).toBe('+919876543210');
    expect(toInternationalPhone('919876543210', '91')).toBe('+919876543210');
    expect(toInternationalPhone('+919876543210', '91')).toBe('+919876543210');
  });

  it('hides all but the last four digits', () => {
    expect(maskPhone('+919876543210')).toBe('+91 ******3210');
    expect(maskPhone('+919876543210')).not.toContain('98765');
  });
});

describe('StartMessagingOtpSender', () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.close();
    server = undefined;
  });

  /** A stand-in for api.startmessaging.com that records what it is sent and answers as told. */
  async function provider(status: number, reply: unknown): Promise<{ url: string; seen: Seen[] }> {
    const seen: Seen[] = [];
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        seen.push({
          method: request.method,
          url: request.url,
          headers: request.headers,
          body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown,
        });
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end(JSON.stringify(reply));
      });
    });
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
    return { url: `http://127.0.0.1:${(server?.address() as AddressInfo).port}`, seen };
  }

  it('posts the code, the number and the template variables to /otp/send with the API key', async () => {
    const { url, seen } = await provider(201, { success: true, statusCode: 201, data: {} });
    await new StartMessagingOtpSender(url, 'sm_live_key', 'TPL-1', 'Moyna Enterprise').send({
      phone: '+919876543210',
      code: '482913',
    });

    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe('POST');
    expect(seen[0]?.url).toBe('/otp/send');
    expect(seen[0]?.headers['x-api-key']).toBe('sm_live_key');
    expect(seen[0]?.headers['content-type']).toBe('application/json');
    expect(seen[0]?.body).toEqual({
      phoneNumber: '+919876543210',
      templateId: 'TPL-1',
      variables: { otp: '482913', appName: 'Moyna Enterprise' },
    });
  });

  it('leaves the template out when none is configured, and tolerates a trailing slash in the URL', async () => {
    const { url, seen } = await provider(201, { success: true });
    await new StartMessagingOtpSender(`${url}/`, 'k', undefined, 'App').send({
      phone: '+919876543210',
      code: '123456',
    });
    expect(seen[0]?.url).toBe('/otp/send');
    expect(seen[0]?.body).not.toHaveProperty('templateId');
  });

  it('fails with a delivery error, never echoing the code, when the provider refuses', async () => {
    const { url } = await provider(401, { success: false, message: 'bad key' });
    const failure = await new StartMessagingOtpSender(url, 'wrong', undefined, 'App')
      .send({ phone: '+919876543210', code: '654321' })
      .then(
        () => null,
        (error: unknown) => error,
      );
    expect(failure).toBeInstanceOf(OtpDeliveryError);
    expect((failure as Error).message).toContain('401');
    expect((failure as Error).message).not.toContain('654321');
  });

  it('fails when the provider says the message was not accepted, even with HTTP 200', async () => {
    const { url } = await provider(200, { success: false });
    await expect(
      new StartMessagingOtpSender(url, 'k', undefined, 'App').send({
        phone: '+919876543210',
        code: '111111',
      }),
    ).rejects.toBeInstanceOf(OtpDeliveryError);
  });

  it('fails with a delivery error when the provider cannot be reached', async () => {
    await expect(
      new StartMessagingOtpSender('http://127.0.0.1:1', 'k', undefined, 'App', 2000).send({
        phone: '+919876543210',
        code: '111111',
      }),
    ).rejects.toBeInstanceOf(OtpDeliveryError);
  });
});

describe('createOtpSender', () => {
  const base = {
    DATABASE_URL: 'postgresql://erp:x@localhost:5432/erp_dev',
    SESSION_SECRET: 'a-session-secret-that-is-long-enough-123',
  };

  it('uses the real SMS service when a key is set, the log in development, the fake in tests', () => {
    expect(createOtpSender(loadEnv({ ...base, STARTMESSAGING_API_KEY: 'k' }))).toBeInstanceOf(
      StartMessagingOtpSender,
    );
    expect(createOtpSender(loadEnv(base))).toBeInstanceOf(LogOtpSender);
    expect(createOtpSender(loadEnv({ ...base, MESSAGING_MODE: 'fake' }))).toBeInstanceOf(
      FakeOtpSender,
    );
    expect(
      createOtpSender(loadEnv({ ...base, STARTMESSAGING_API_KEY: 'k' })).sendsRealMessages,
    ).toBe(true);
    expect(createOtpSender(loadEnv(base)).sendsRealMessages).toBe(false);
  });
});
