// src/modules/rate-limit/rate-limit.service.ts
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { RATE_LIMIT_WINDOW_MS } from '../../config/throttle.js';
import { RedisService } from '../../redis/redis.service.js';
import { RedisUnavailableError } from '../../redis/redis.errors.js';

export type RateLimitFlow = 'login' | 'refresh' | 'private';

export interface RateLimitCheck {
  flow: RateLimitFlow;
  channel: string;
  identifiers: string[];
  limit: number;
  windowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: Date;
}

const COUNTER_SCRIPT = `
local results = {}
for i = 1, #KEYS do
  local current = redis.call('INCR', KEYS[i])
  if current == 1 then
    redis.call('PEXPIRE', KEYS[i], ARGV[1])
  end
  local ttl = redis.call('PTTL', KEYS[i])
  results[#results + 1] = current
  results[#results + 1] = ttl
end
return results
`;

@Injectable()
export class RateLimitService {
  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  async consume(input: RateLimitCheck): Promise<RateLimitResult> {
    const windowMs = input.windowMs ?? RATE_LIMIT_WINDOW_MS;
    const prefix = this.config.get<string>('redis.keyPrefix', 'cuadre');
    const keys = input.identifiers.map((identifier) =>
      this.buildKey(prefix, input.flow, input.channel, identifier),
    );

    let response: unknown;
    try {
      response = await this.redis.eval(COUNTER_SCRIPT, keys, [windowMs]);
    } catch (error) {
      if (error instanceof RedisUnavailableError) {
        throw new ServiceUnavailableException({
          statusCode: 503,
          code: 'REDIS_UNAVAILABLE',
          message: 'Redis no está disponible',
        });
      }
      throw error;
    }

    if (!Array.isArray(response) || response.length !== keys.length * 2) {
      throw new ServiceUnavailableException({
        statusCode: 503,
        code: 'REDIS_UNAVAILABLE',
        message: 'Redis devolvió una respuesta inválida',
      });
    }

    const counters = keys.map((key, index) => ({
      key,
      count: Number(response[index * 2]),
      ttlMs: Number(response[index * 2 + 1]),
    }));

    const blocked = counters.filter((counter) => counter.count > input.limit);
    if (blocked.length > 0) {
      const retryAfterSeconds = Math.max(
        1,
        ...blocked.map((counter) => Math.ceil(counter.ttlMs / 1000)),
      );

      return {
        allowed: false,
        limit: input.limit,
        remaining: 0,
        retryAfterSeconds,
        resetAt: new Date(Date.now() + retryAfterSeconds * 1000),
      };
    }

    const maxCount = Math.max(...counters.map((counter) => counter.count));
    const minTtlMs = Math.min(...counters.map((counter) => counter.ttlMs));

    return {
      allowed: true,
      limit: input.limit,
      remaining: Math.max(0, input.limit - maxCount),
      retryAfterSeconds: Math.max(0, Math.ceil(minTtlMs / 1000)),
      resetAt: new Date(Date.now() + Math.max(0, minTtlMs)),
    };
  }

  buildKey(
    prefix: string,
    flow: RateLimitFlow,
    channel: string,
    identifier: string,
  ): string {
    const hash = createHash('sha256').update(identifier).digest('hex');
    return `${prefix}:ratelimit:${channel}:${flow}:${hash}`;
  }
}
