//apps\api\src\main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';
import { PrismaService } from './common/prisma/prisma.service.js';
import { seedDemo } from './demo/demo-seed.js';
import { ConfigValidationError, loadEnv } from './common/config/env.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env), {
    bufferLogs: true,
  });
  configureApp(app, env);
  await app.listen(env.API_PORT);
  if (env.DEMO_MODE && env.DEMO_SEED !== 'off') {
    try {
      const summary = await seedDemo(app.get(PrismaService), {
        baseUrl: `http://127.0.0.1:${String(env.API_PORT)}`,
        origin: env.WEB_ORIGIN,
        usersOnly: env.DEMO_SEED === 'users',
        log: (message) => process.stderr.write(`${message}\n`),
      });
      const failed = summary.steps.filter((step) => !step.ok).length;
      process.stdout.write(
        summary.skipped
          ? 'Demo data already present.\n'
          : `Demo data loaded (${String(summary.steps.length - failed)} of ${String(summary.steps.length)} steps).\n`,
      );
    } catch (error) {
      process.stderr.write(
        `Demo seeding failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }
}

bootstrap().catch((err: unknown) => {
  if (err instanceof ConfigValidationError) {
    process.stderr.write(`${err.message}\n`);
  } else {
    process.stderr.write(
      `API failed to start: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`,
    );
  }
  process.exit(1);
});
