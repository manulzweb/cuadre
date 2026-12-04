// src/modules/rate-limit/rate-limit.module.ts
import { Module } from '@nestjs/common';
import { RateLimitService } from './rate-limit.service.js';
import { PrivateRateLimitGuard } from './private-rate-limit.guard.js';

@Module({
  providers: [RateLimitService, PrivateRateLimitGuard],
  exports: [RateLimitService, PrivateRateLimitGuard],
})
export class RateLimitModule {}
