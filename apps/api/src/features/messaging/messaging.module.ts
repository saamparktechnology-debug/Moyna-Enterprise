import { Global, Module, forwardRef } from '@nestjs/common';
import { APP_CONFIG } from '../../common/config/config.module.js';
import type { Env } from '../../common/config/env.js';
import { BillingModule } from '../billing/billing.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { AUTO_MESSAGING_HOOK } from './auto-messaging.token.js';
import { MAIL_CLIENT, WHATSAPP_CLIENT, createMailClient, createWhatsAppClient } from './clients.js';
import { MessagingController } from './messaging.controller.js';
import { MessagingService } from './messaging.service.js';
import { MessagingWorkspaceService } from './messaging-workspace.service.js';

@Global()
@Module({
  imports: [forwardRef(() => BillingModule), forwardRef(() => PaymentsModule)],
  controllers: [MessagingController],
  providers: [
    MessagingWorkspaceService,
    MessagingService,
    { provide: AUTO_MESSAGING_HOOK, useExisting: MessagingService },
    {
      provide: WHATSAPP_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (env: Env) => createWhatsAppClient(env),
    },
    { provide: MAIL_CLIENT, inject: [APP_CONFIG], useFactory: (env: Env) => createMailClient(env) },
  ],
  exports: [WHATSAPP_CLIENT, MAIL_CLIENT, MessagingService, AUTO_MESSAGING_HOOK],
})
export class MessagingModule {}
