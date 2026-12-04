// src/modules/auth/auth.service.ts
import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  AUTH_COOKIE_PATH,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  PLATFORM_REFRESH_COOKIE,
  POS_REFRESH_COOKIE,
  REFRESH_COOKIES,
} from '../../common/constants/cookie.constant.js';
import { CSRF_TOKEN_TTL_MS } from '../../common/constants/auth.constant.js';

export interface CsrfTokenResponse {
  csrfToken: string;
  expiresAt: string;
}

export interface RefreshRateLimitContext {
  channel: 'pos' | 'platform' | 'unknown';
  token: string;
  ip: string;
}

@Injectable()
export class AuthService {
  issueCsrfToken(req: Request, res: Response): CsrfTokenResponse {
    const csrfToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + CSRF_TOKEN_TTL_MS);
    const sameSite = req.cookies?.[PLATFORM_REFRESH_COOKIE] ? 'strict' : 'lax';

    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
      ...this.baseCookieOptions(),
      sameSite,
      maxAge: CSRF_TOKEN_TTL_MS,
    });

    return {
      csrfToken,
      expiresAt: expiresAt.toISOString(),
    };
  }

  getRefreshRateLimitContext(req: Request): RefreshRateLimitContext {
    const posToken = req.cookies?.[POS_REFRESH_COOKIE];
    const platformToken = req.cookies?.[PLATFORM_REFRESH_COOKIE];
    const channel = posToken ? 'pos' : platformToken ? 'platform' : 'unknown';
    const token = posToken || platformToken || 'anonymous';
    const ip = req.ip || req.socket.remoteAddress || 'unknown';

    return { channel, token, ip };
  }

  assertCsrf(req: Request): void {
    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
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

  clearAuthCookies(res: Response): void {
    for (const cookieName of [...REFRESH_COOKIES, CSRF_COOKIE_NAME]) {
      res.clearCookie(cookieName, this.baseCookieOptions());
    }
  }

  private baseCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      path: AUTH_COOKIE_PATH,
    };
  }
}
