import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AUTH_CHANNEL_HEADER } from '../../common/constants/cookie.constant.js';
import { privateLimit } from '../../config/throttle.js';
import { RateLimitService } from './rate-limit.service.js';

/**
 * Coarse protection for business routes. Authentication still owns identity;
 * this guard hashes the bearer value and IP and never stores either in Redis.
 */
@Injectable()
export class PrivateRateLimitGuard implements CanActivate {
  constructor(private readonly rateLimit: RateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    if (!request.originalUrl.startsWith('/api/v1/')) return true;

    const authorization = request.header('authorization') ?? 'anonymous';
    const requestedChannel = request.header(AUTH_CHANNEL_HEADER);
    const channel =
      requestedChannel === 'pos' || requestedChannel === 'platform'
        ? requestedChannel
        : 'api';
    const result = await this.rateLimit.consume({
      flow: 'private',
      channel,
      identifiers: [`ip:${request.ip}`, `credential:${authorization}`],
      limit: privateLimit(),
    });

    response.setHeader('RateLimit-Limit', result.limit);
    response.setHeader('RateLimit-Remaining', result.remaining);
    response.setHeader(
      'RateLimit-Reset',
      Math.ceil(result.resetAt.getTime() / 1000),
    );
    if (!result.allowed) {
      response.setHeader('Retry-After', result.retryAfterSeconds);
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'Demasiadas solicitudes',
          details: { retryAfterSeconds: result.retryAfterSeconds },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
