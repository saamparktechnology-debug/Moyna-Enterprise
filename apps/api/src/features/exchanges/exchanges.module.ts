import { Module } from '@nestjs/common';
import { BrokersModule } from '../brokers/brokers.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { StockModule } from '../stock/stock.module.js';
import { ExchangesController } from './exchanges.controller.js';
import { ExchangesService } from './exchanges.service.js';
import { TradeInsController } from './trade-ins.controller.js';
import { TradeInsService } from './trade-ins.service.js';

@Module({
  imports: [StockModule, PaymentsModule, BrokersModule],
  controllers: [ExchangesController, TradeInsController],
  providers: [ExchangesService, TradeInsService],
  exports: [ExchangesService, TradeInsService],
})
export class ExchangesModule {}
