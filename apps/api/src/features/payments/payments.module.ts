//apps/api/src/features/payments/payments.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { MessagingModule } from '../messaging/messaging.module.js';
import { DueFollowupController } from './due-followup.controller.js';
import { DueFollowupService } from './due-followup.service.js';
import { DuesController } from './dues.controller.js';
import { DuesService } from './dues.service.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { RefundsController } from './refunds.controller.js';
import { RefundsService } from './refunds.service.js';

@Module({
  imports: [forwardRef(() => MessagingModule)],
  controllers: [PaymentsController, DuesController, DueFollowupController, RefundsController],
  providers: [PaymentsService, DuesService, DueFollowupService, RefundsService],
  exports: [PaymentsService, DuesService, RefundsService],
})
export class PaymentsModule {}
