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
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SessionStore } from './session-store.js';
import { refreshLimit } from '../../config/throttle.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { RateLimitService } from '../rate-limit/rate-limit.service.js';
import { AuthService, type CsrfTokenResponse } from './auth.service.js';

@Public()
@Controller({ path: 'auth', version: VERSION_NEUTRAL })
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  constructor(
    private readonly authService: AuthService,
    private readonly rateLimit: RateLimitService,
    private readonly sessions: SessionStore,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  @Get('csrf')
  @HttpCode(HttpStatus.OK)
  getCsrfToken(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): CsrfTokenResponse {
    return this.authService.issueCsrfToken(this.authService.getChannel(req), res);
  }

  @Post('refresh')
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

    const secret = this.config.getOrThrow<string>('JWT_SECRET');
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

    const expiresIn = Math.min(900, Math.floor(result.remainingMs / 1000));
    if (expiresIn < 1) {
      this.authService.clearRefreshCookie(res, channel);
      throw new UnauthorizedException({ code: 'REFRESH_TOKEN_EXPIRED', message: 'Sesión vencida' });
    }
    const accessToken = await this.jwt.signAsync({
      sub: result.identity.userId,
      tid: result.identity.tenantId,
      sid: result.sid,
      tokenVersion: result.identity.tokenVersion,
      channel,
      tokenType: 'ACCESS',
    }, { secret, algorithm: 'HS256', expiresIn });
    res.setHeader('Cache-Control', 'no-store');
    this.authService.setRefreshCookie(res, channel, result.refreshToken, result.remainingMs);
    return { accessToken, expiresIn };
  }

  @Post('logout')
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
}
