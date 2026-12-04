// src/modules/auth/auth.controller.ts
import {
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotImplementedException,
  Post,
  Req,
  Res,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { refreshLimit } from '../../config/throttle.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { RateLimitService } from '../rate-limit/rate-limit.service.js';
import { AuthService, type CsrfTokenResponse } from './auth.service.js';

@Public()
@Controller({ path: 'auth', version: VERSION_NEUTRAL })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly rateLimit: RateLimitService,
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
  ): Promise<never> {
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

    throw new NotImplementedException({
      statusCode: HttpStatus.NOT_IMPLEMENTED,
      code: 'AUTH_REFRESH_NOT_IMPLEMENTED',
      message: 'La rotación de refresh se implementará con Redis',
    });
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): void {
    const channel = this.authService.getChannel(req);
    this.authService.assertCsrf(req, channel);
    this.authService.clearAuthCookies(res, channel);
  }
}
