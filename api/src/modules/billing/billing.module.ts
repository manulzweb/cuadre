import { Module } from '@nestjs/common';
import { DiscountAdminGuard, DiscountController } from './discount.controller.js';
import { DiscountService } from './discount.service.js';

@Module({
  controllers: [DiscountController],
  providers: [DiscountAdminGuard, DiscountService],
})
export class BillingModule {}
