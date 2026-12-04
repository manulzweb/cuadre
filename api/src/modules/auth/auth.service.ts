// src/modules/auth/auth.service.ts
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  AUTH_COOKIE_PATH,
  AUTH_CHANNEL_COOKIES,
  AUTH_CHANNEL_HEADER,
  type AuthChannel,
  CSRF_HEADER_NAME,
} from '../../common/constants/cookie.constant.js';
import { CSRF_TOKEN_TTL_MS } from '../../common/constants/auth.constant.js';

export interface CsrfTokenResponse {
  csrfToken: string;
  expiresAt: string;
}

export interface RefreshRateLimitContext {
  channel: AuthChannel;
  token: string;
  ip: string;
}

@Injectable()
export class AuthService {
  getChannel(req: Request): AuthChannel {
    const channel = req.headers[AUTH_CHANNEL_HEADER];
    if (channel === 'pos' || channel === 'platform') return channel;
    throw new BadRequestException({
      code: 'AUTH_CHANNEL_INVALID',
      message: 'x-auth-channel debe ser pos o platform',
    });
  }

  issueCsrfToken(channel: AuthChannel, res: Response): CsrfTokenResponse {
    const csrfToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + CSRF_TOKEN_TTL_MS);
    res.setHeader('Cache-Control', 'no-store');
    res.cookie(AUTH_CHANNEL_COOKIES[channel].csrf, csrfToken, {
      ...this.baseCookieOptions(channel),
      maxAge: CSRF_TOKEN_TTL_MS,
    });

    return {
      csrfToken,
      expiresAt: expiresAt.toISOString(),
    };
  }

  getRefreshRateLimitContext(req: Request, channel: AuthChannel): RefreshRateLimitContext {
    const cookie = req.cookies?.[AUTH_CHANNEL_COOKIES[channel].refresh];
    const token = typeof cookie === 'string' ? cookie : 'anonymous';
    const ip = req.ip || req.socket.remoteAddress || 'unknown';

    return { channel, token, ip };
  }

  assertCsrf(req: Request, channel: AuthChannel): void {
    const cookieToken = req.cookies?.[AUTH_CHANNEL_COOKIES[channel].csrf];
    const headerValue = req.headers[CSRF_HEADER_NAME];
    const headerToken = Array.isArray(headerValue) ? headerValue[0] : headerValue;

    if (
      typeof cookieToken !== 'string' ||
      typeof headerToken !== 'string' ||
      Buffer.byteLength(cookieToken) !== Buffer.byteLength(headerToken) ||
      !timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'AUTH_CSRF_INVALID',
        message: 'Token CSRF inválido o ausente',
      });
    }
  }

  setRefreshCookie(res: Response, channel: AuthChannel, token: string, maxAge: number): void {
    res.cookie(AUTH_CHANNEL_COOKIES[channel].refresh, token, {
      ...this.baseCookieOptions(channel),
      maxAge,
    });
  }

  clearRefreshCookie(res: Response, channel: AuthChannel): void {
    res.clearCookie(AUTH_CHANNEL_COOKIES[channel].refresh, this.baseCookieOptions(channel));
  }

  clearAuthCookies(res: Response, channel: AuthChannel): void {
    const { refresh, csrf } = AUTH_CHANNEL_COOKIES[channel];
    const options = this.baseCookieOptions(channel);
    res.clearCookie(refresh, options);
    res.clearCookie(csrf, options);
  }

  private baseCookieOptions(channel: AuthChannel): CookieOptions {
    return {
      sameSite: AUTH_CHANNEL_COOKIES[channel].sameSite,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      path: AUTH_COOKIE_PATH,
    };
  }
}
