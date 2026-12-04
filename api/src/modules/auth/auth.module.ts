// src/modules/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SessionStore } from './session-store.js';
import { RateLimitModule } from '../rate-limit/rate-limit.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccessTokenService } from './access-token.service.js';
import { BetterAuthService } from './better-auth.service.js';
import { BetterAuthIdentityProvider } from './identity-provider.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';

@Module({
  imports: [RateLimitModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionStore,
    AccessTokenService,
    BetterAuthService,
    BetterAuthIdentityProvider,
    AuthGuard,
    RolesGuard,
    PermissionsGuard,
  ],
  exports: [
    SessionStore,
    AccessTokenService,
    BetterAuthService,
    AuthGuard,
    RolesGuard,
    PermissionsGuard,
  ],
})
export class AuthModule {}
