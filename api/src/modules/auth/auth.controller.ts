// src/modules/auth/auth.controller.ts
import {
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  ConflictException,
  Logger,
  UnauthorizedException,
  Post,
  Req,
  Res,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { SessionStore } from './session-store.js';
import { loginLimit, refreshLimit } from '../../config/throttle.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { RateLimitService } from '../rate-limit/rate-limit.service.js';
import { AuthService, type CsrfTokenResponse } from './auth.service.js';
import { AccessTokenService } from './access-token.service.js';
import { BetterAuthIdentityProvider } from './identity-provider.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import type { LoginResponseDto } from './dto/login.dto.js';

@Controller({ path: 'auth', version: VERSION_NEUTRAL })
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  constructor(
    private readonly authService: AuthService,
    private readonly rateLimit: RateLimitService,
    private readonly sessions: SessionStore,
    private readonly accessTokens: AccessTokenService,
    private readonly identity: BetterAuthIdentityProvider,
  ) {}

  @Get('csrf')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getCsrfToken(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CsrfTokenResponse> {
    const channel = this.authService.getChannel(req);
    const { token } = this.authService.getRefreshRateLimitContext(req, channel);
    const session = await this.sessions.validateRefresh(channel, token);
    if (session.status !== 'ok') {
      this.authService.clearRefreshCookie(res, channel);
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Refresh token inválido o vencido',
      });
    }
    return this.authService.issueCsrfToken(this.authService.getChannel(req), res);
  }

  /** Exchanges an authenticated Better Auth identity session for POS tokens. */
  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponseDto> {
    const channel = this.authService.getChannel(req);
    const identity = await this.identity.fromSession(req.headers, channel);
    if (!identity) {
      throw new UnauthorizedException({
        code: 'AUTH_INVALID_IDENTITY_SESSION',
        message: 'La sesión de identidad no es válida para este canal',
      });
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const limit = await this.rateLimit.consume({
      flow: 'login',
      channel,
      identifiers: [`ip:${ip}`, `user:${identity.userId}`],
      limit: loginLimit(),
    });
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      throw new HttpException(
        { code: 'RATE_LIMITED', message: 'Demasiados inicios de sesión' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const created = await this.sessions.create(channel, identity);
    const tokens = await this.accessTokens.issue(
      channel,
      created.sid,
      identity,
      created.remainingMs,
    );
    this.authService.setRefreshCookie(
      res,
      channel,
      created.refreshToken,
      created.remainingMs,
    );
    const csrf = this.authService.issueCsrfToken(channel, res);
    res.setHeader('Cache-Control', 'no-store');
    return {
      ...tokens,
      csrfToken: csrf.csrfToken,
      csrfExpiresAt: csrf.expiresAt,
      user: {
        id: identity.userId,
        email: identity.email,
        tenantId: identity.tenantId,
        roles: identity.roles,
        permissions: identity.permissions,
      },
    };
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const channel = this.authService.getChannel(req);
    this.authService.assertCsrf(req, channel);
    const context = this.authService.getRefreshRateLimitContext(req, channel);
    const rateLimit = await this.rateLimit.consume({
      flow: 'refresh',
      channel: context.channel,
      identifiers: context.token === 'anonymous'
        ? [`ip:${context.ip}`]
        : [`token:${context.token}`, `ip:${context.ip}`],
      limit: refreshLimit(),
    });

    if (!rateLimit.allowed) {
      res.setHeader('Retry-After', String(rateLimit.retryAfterSeconds));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message: 'Demasiadas solicitudes de refresh',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const result = await this.sessions.rotate(channel, context.token);
    if (result.status === 'duplicate') {
      throw new ConflictException({
        code: 'REFRESH_TOKEN_DUPLICATE_IN_GRACE',
        message: 'Refresh token already rotated within grace window',
      });
    }
    if (result.status !== 'ok') {
      if (result.status === 'reused') this.logger.warn(`Refresh token reuse on ${channel}`);
      this.authService.clearRefreshCookie(res, channel);
      throw new UnauthorizedException({
        code: result.status === 'reused' ? 'REFRESH_TOKEN_REUSED'
          : result.status === 'expired' ? 'REFRESH_TOKEN_EXPIRED' : 'REFRESH_TOKEN_INVALID',
        message: 'Refresh token inválido o vencido',
      });
    }

    const { accessToken, expiresIn } = await this.accessTokens.issue(
      channel,
      result.sid,
      result.identity,
      result.remainingMs,
    );
    res.setHeader('Cache-Control', 'no-store');
    this.authService.setRefreshCookie(res, channel, result.refreshToken, result.remainingMs);
    return { accessToken, expiresIn };
  }

  @Post('logout')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const channel = this.authService.getChannel(req);
    this.authService.assertCsrf(req, channel);
    const { token } = this.authService.getRefreshRateLimitContext(req, channel);
    await this.sessions.revoke(channel, token);
    this.authService.clearAuthCookies(res, channel);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logoutAll(@Req() req: Request): Promise<void> {
    const user = (req as Request & { user?: AuthenticatedUser }).user;
    if (!user) {
      throw new UnauthorizedException({
        code: 'AUTH_INVALID_CREDENTIALS',
        message: 'Sesión no autenticada',
      });
    }
    await this.sessions.revokeAll(user.channel, user.id);
  }
}
