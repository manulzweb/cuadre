// src/modules/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SessionStore } from './session-store.js';
import { RateLimitModule } from '../rate-limit/rate-limit.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

@Module({
  imports: [RateLimitModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, SessionStore],
  exports: [SessionStore],
})
export class AuthModule {}
